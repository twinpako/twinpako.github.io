/**
 * APK assets 검증 — 실제 크로미움에서 안드로이드 브릿지를 흉내 내고 앱 화면을 그대로 돌린다.
 *
 *   NODE_PATH=/workspace/test/node_modules node test/app_test.js
 *
 * 확인하는 것
 *  · 단어장 로드(3만 표제어) · 단어 검색 · 내장 사전 검색(영한/일한/한중)
 *  · 학습 진도 저장(localStorage) 및 새로고침 뒤 유지
 *  · 발음(AndroidBridge TextToSpeech 경로) · 뒤로가기 2단 · 텍스트 선택(PROCESS_TEXT) 검색
 *  · 콘솔 오류 0건
 */
const puppeteer = require('puppeteer');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8815);
const ASSETS = '/workspace/work/vocab-apk/assets';
const SHOTS = '/workspace/test/shots-vocab';
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png'
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let url = decodeURIComponent((req.url || '/').split('?')[0]);
      if (url === '/' ) url = '/index.html';
      let file;
      if (url.startsWith('/api/')) {
        if (url === '/api/load') file = path.join(ASSETS, 'api-load.json');
        else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end('{"ok":false}');
          return;
        }
      } else {
        file = path.join(ASSETS, url.replace(/^\/+/, ''));
      }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (detail ? ' — ' + detail : ''));
}

(async () => {
  const server = await serve();
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const where = (m.location && m.location() && m.location().url) || '';
    const text = (m.text() || '') + ' @' + where;
    if (/favicon/.test(where)) return;
    errors.push('console: ' + text);
  });
  page.on('requestfailed', (r) => {
    if (!/favicon/.test(r.url())) errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText));
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push('http ' + r.status() + ': ' + r.url());
  });

  // 안드로이드 브릿지 흉내 — 발음은 실제 기기 TextToSpeech 가 받아 주는 것과 같은 모양으로 응답
  await page.evaluateOnNewDocument(() => {
    window.__native = { spoken: [], stopped: 0, logs: [] };
    window.AndroidBridge = {
      speak(text, lang, rate, id) {
        window.__native.spoken.push({ text: text, lang: lang, rate: rate, id: id });
        setTimeout(() => { if (window.__vsSpeakDone) window.__vsSpeakDone(id); }, 60);
        return true;
      },
      stopSpeak() { window.__native.stopped++; },
      isOfflineApp() { return true; },
      appVersion() { return '1.0-test'; },
      log(m) { window.__native.logs.push(String(m)); }
    };
  });

  const base = 'http://127.0.0.1:' + PORT + '/index.html';
  await page.goto(base, { waitUntil: 'load', timeout: 120000 });

  // ---------------------------------------------------------------- 1. 로드
  await page.waitForFunction(() => typeof WORDLIST !== "undefined" && WORDLIST.length > 1000, { timeout: 120000 });
  await page.waitForFunction(() => document.querySelectorAll('.wordgrid button').length >= 10, { timeout: 60000 });
  const boot = await page.evaluate(() => ({
    words: WORDLIST.length,
    en: wordCount('en'), zh: wordCount('zh'), ja: wordCount('ja'), es: wordCount('es'),
    cards: document.querySelectorAll('.wordgrid button').length,
    dicts: (SERVER.dicts || []).length,
    dictTotal: SERVER.dict_total,
    head: (document.querySelector('.study-hero h2') || {}).textContent || ''
  }));
  check('표제어 3만 개 로드', boot.words > 30000, boot.words + '개');
  check('언어별 단어 수(영/중/일/스)', boot.en > 10000 && boot.zh > 9000 && boot.ja > 6000 && boot.es > 2800,
    `${boot.en}/${boot.zh}/${boot.ja}/${boot.es}`);
  check('단어 카드 렌더', boot.cards >= 10, boot.cards + '장');
  check('api/load 오프라인 응답(사전 7종)', boot.dicts === 7 && boot.dictTotal === 283741, boot.dicts + '종 ' + boot.dictTotal + '어');
  await page.screenshot({ path: path.join(SHOTS, '01-study.png') });

  // ------------------------------------------------------- 2. 단어장 안 사전
  await page.click('#searchInput');
  await page.type('#searchInput', 'apple', { delay: 40 });
  await page.waitForFunction(() => {
    const badge = document.querySelector('#dictBox .dict-badge');
    if (!badge || /찾는 중/.test(badge.textContent)) return false;
    return !!document.querySelector('#dictBox .dict-means li') || !!document.querySelector('#dictBox .dict-note');
  }, { timeout: 30000 });
  const box = await page.evaluate(() => ({
    badge: (document.querySelector('#dictBox .dict-badge') || {}).textContent || '',
    word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '',
    means: Array.from(document.querySelectorAll('#dictBox .dict-means li')).map(li => li.textContent).slice(0, 2),
    note: (document.querySelector('#dictBox .dict-note') || {}).textContent || '',
    addBtn: !!document.querySelector('#dictBox [data-act="dict-add"]')
  }));
  check('단어장 검색 → 내장 사전 카드', box.word.toLowerCase().indexOf('apple') >= 0 && box.means.length > 0,
    box.word + ' / ' + box.means.join(' | '));
  check('출처 표기 내장 사전', /내장 사전/.test(box.badge), box.badge.trim());
  check('사전 항목을 단어장에 담기 버튼', box.addBtn);
  await page.screenshot({ path: path.join(SHOTS, '02-search-dict.png') });

  // 단어장에 없는 영어 표제어 → 실사전(영한 8만)에서 찾기
  await page.evaluate(() => { const i = document.getElementById('searchInput'); i.value = 'zymurgy'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => {
    const c = document.querySelector('#dictBox .dictcard .dict-hw b');
    return c && !/zymurgy/i.test(c.textContent) && c.textContent.trim().length > 0;
  }, { timeout: 60000 }).catch(() => {});
  const big = await page.evaluate(() => ({
    word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '',
    means: Array.from(document.querySelectorAll('#dictBox .dict-means li')).map(li => li.textContent).slice(0, 2),
    badge: (document.querySelector('#dictBox .dict-badge') || {}).textContent || '',
    ex: (document.querySelector('#dictBox .dict-ex') || {}).textContent || ''
  }));
  check('실사전(영한) 보강 검색', big.means.length > 0 || /zymurgy/i.test(big.word), big.word + ' / ' + big.means.join(' | '));
  console.log('    (참고) zymurgy 카드:', big.badge.trim(), '|', big.word, '|', big.ex.replace(/\s+/g, ' ').slice(0, 60));

  // 검색 지우기
  await page.click('[data-act="clear-search"]');
  await sleep(300);

  // ------------------------------------------------------------- 3. 실사전 탭
  await page.click('#bottomNav [data-view="dict"]');
  await page.waitForFunction(() => document.getElementById('dictSearch'), { timeout: 30000 });
  await page.click('#dictSearch');
  await page.type('#dictSearch', 'apple', { delay: 40 });
  await page.waitForFunction(() => document.querySelectorAll('.dictrow').length > 0, { timeout: 120000 });
  const dictTab = await page.evaluate(() => ({
    rows: document.querySelectorAll('.dictrow').length,
    first: (document.querySelector('.dictrow .dw') || {}).textContent || '',
    name: (document.querySelector('.ds-name .t') || {}).textContent || ''
  }));
  check('실사전 탭 검색(영한 8만어)', dictTab.rows > 0, dictTab.name + ' · ' + dictTab.rows + '건 · 첫 항목 ' + dictTab.first);
  await page.click('.dictrow');
  await page.waitForFunction(() => document.querySelector('.dent .dh'), { timeout: 30000 });
  const entry = await page.evaluate(() => ({
    head: (document.querySelector('.dent .dh') || {}).textContent || '',
    body: document.querySelectorAll('.dent .dline').length,
    bodyText: (document.querySelector('.dent .dsec') || {}).textContent || ''
  }));
  check('사전 항목 본문 열림', entry.head.length > 0 && entry.body > 0, entry.head + ' · 본문 ' + entry.body + '줄');
  check('사전 본문 실제 내용', /사과|과일|apple/i.test(entry.bodyText), entry.bodyText.replace(/\s+/g, ' ').slice(0, 70));
  await page.screenshot({ path: path.join(SHOTS, '03-dict-entry.png') });

  // --------------------------------------------------------- 4. 발음(TTS 브릿지)
  await page.evaluate(() => { window.__native.spoken = []; });
  await page.click('.dent [data-act="speak-text"]');
  await sleep(400);
  const spoken = await page.evaluate(() => window.__native.spoken.slice());
  check('발음 → AndroidBridge.speak 호출', spoken.length > 0 && spoken[0].lang.indexOf('en') === 0,
    spoken.length ? spoken[0].text + ' (' + spoken[0].lang + ')' : '없음');
  const afterSpeak = await page.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  check('발음 완료 콜백(오류 안내 없음)', !/재생하지 못했어요|설치돼 있지 않아요/.test(afterSpeak), afterSpeak.slice(0, 40));

  // ------------------------------------------------------------ 5. 뒤로가기
  const back1 = await page.evaluate(() => window.__vsBack());
  const sheetClosed = await page.evaluate(() => document.getElementById('sheetWrap').hidden);
  check('뒤로가기 1단 — 사전 항목 닫힘', back1 === 'handled' && sheetClosed, back1 + ' / sheet hidden=' + sheetClosed);
  const back2 = await page.evaluate(() => window.__vsBack());
  check('뒤로가기 2단 — 단어장으로', back2 === 'handled', back2 + ' (view=' + await page.evaluate(() => S.view) + ')');
  const back3 = await page.evaluate(() => window.__vsBack());
  check('뒤로가기 3단 — 앱 내리기', back3 === 'exit', back3);

  // ---------------------------------------------------- 6. 학습 진도 저장
  await page.waitForFunction(() => document.querySelectorAll('.wordgrid button').length > 0, { timeout: 60000 });
  await page.click('[data-act="start-review"][data-kind="new"]');
  await page.waitForFunction(() => document.querySelector('[data-act="reveal"]'), { timeout: 30000 });
  await page.click('[data-act="reveal"]');
  await page.waitForFunction(() => document.querySelector('.srs-btn.good'), { timeout: 30000 });
  const reviewWord = await page.evaluate(() => (document.querySelector('.rv-word') || {}).textContent || '');
  await page.click('.srs-btn.good');
  await sleep(400);
  const saved = await page.evaluate(() => ({
    prog: Object.keys(localStorage).filter(k => k.indexOf('vs.p.') === 0).length,
    day: Object.keys(localStorage).filter(k => k.indexOf('vs.day.') === 0).length,
    sample: Object.keys(localStorage).filter(k => k.indexOf('vs.p.') === 0)[0] || ''
  }));
  check('복습 답변 → 진도 저장', saved.prog > 0 && saved.day > 0, '진도 ' + saved.prog + '건 · 일별 ' + saved.day + '건');
  const progKey = saved.sample;
  await page.screenshot({ path: path.join(SHOTS, '04-review.png') });
  await page.click('[data-act="exit-review"]');
  await sleep(300);

  // ------------------------------------------------------- 7. 새로고침 후 유지
  const beforeReload = await page.evaluate((k) => localStorage.getItem(k), progKey);
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => typeof WORDLIST !== "undefined" && WORDLIST.length > 1000, { timeout: 120000 });
  const afterReload = await page.evaluate((k) => ({ raw: localStorage.getItem(k), keys: Object.keys(localStorage).filter(x => x.indexOf('vs.p.') === 0).length }), progKey);
  check('새로고침 뒤 진도 유지', beforeReload && afterReload.raw === beforeReload && afterReload.keys > 0,
    progKey + ' → ' + String(afterReload.raw).slice(0, 60));

  // ------------------------------------------- 8. 텍스트 선택(PROCESS_TEXT) 검색
  await page.evaluate(() => window.__vsSearch('ubiquitous'));
  await page.waitForFunction(() => S.q === 'ubiquitous', { timeout: 30000 });
  await page.waitForFunction(() => {
    const b = document.querySelector('#dictBox .dict-hw b');
    return b && b.textContent.trim().length > 0;
  }, { timeout: 30000 }).catch(() => {});
  const proc = await page.evaluate(() => ({
    q: S.q,
    word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '',
    card: !!document.querySelector('#dictBox .dictcard')
  }));
  check('텍스트 선택 검색(영어)', proc.q === 'ubiquitous' && proc.card, proc.q + ' → ' + proc.word);

  await page.evaluate(() => window.__vsSearch('学生'));
  await page.waitForFunction(() => S.lang === 'zh', { timeout: 30000 }).catch(() => {});
  const procZh = await page.evaluate(() => ({ lang: S.lang, q: S.q, word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '', has: !!document.querySelector('#dictBox .dictcard') }));
  check('텍스트 선택 검색(중국어 → 중국어 모드)', procZh.lang === 'zh' && procZh.q === '学生', procZh.lang + ' / ' + procZh.q + ' / ' + procZh.word);

  await page.evaluate(() => window.__vsSearch('たべる'));
  await page.waitForFunction(() => S.lang === 'ja', { timeout: 30000 }).catch(() => {});
  const procJa = await page.evaluate(() => ({ lang: S.lang, q: S.q, word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '' }));
  check('텍스트 선택 검색(일본어 → 일본어 모드)', procJa.lang === 'ja' && procJa.q === 'たべる', procJa.lang + ' / ' + procJa.q + ' / ' + procJa.word);

  await page.evaluate(() => window.__vsSearch('학생'));
  await sleep(1200);
  const procKo = await page.evaluate(() => ({ q: S.q, word: (document.querySelector('#dictBox .dict-hw b') || {}).textContent || '', means: Array.from(document.querySelectorAll('#dictBox .dict-means li')).slice(0, 2).map(x => x.textContent) }));
  check('텍스트 선택 검색(한국어 뜻 → 일본어 표제어)', procKo.q === '학생' && procKo.word.length > 0, procKo.word + ' / ' + procKo.means.join(' | '));
  await page.screenshot({ path: path.join(SHOTS, '05-process-text.png') });

  // ------------------------------------------------------- 9. 능률 한영사전 안내
  await page.evaluate(() => { if (typeof nrOpen === 'function') nrOpen(); });
  await sleep(300);
  await page.evaluate(() => { const n = document.getElementById('nrStage'); if (n) { NR.q = '사랑'; NR.items = []; NR.last = ''; nrSearch(true); } });
  await sleep(1200);
  const nr = await page.evaluate(() => ({
    on: NR.on,
    msg: (document.querySelector('.nrf-empty b') || {}).textContent || '',
    empty: !!document.querySelector('.nrf-empty')
  }));
  check('능률 한영사전 오프라인 안내', nr.on && nr.empty && /오프라인/.test(nr.msg), nr.msg.slice(0, 60));
  await page.screenshot({ path: path.join(SHOTS, '06-neungryul-offline.png') });
  await page.evaluate(() => { if (typeof nrClose === 'function') nrClose(); });

  // ------------------------------------------------------------ 10. 콘솔 오류
  check('콘솔 오류 0건', errors.length === 0, errors.slice(0, 4).join(' | '));

  await browser.close();
  server.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 통과');
  fs.writeFileSync('/workspace/test/shots-vocab/report.json', JSON.stringify(results, null, 2));
  if (failed.length) process.exit(1);
})().catch((e) => {
  console.error('테스트 실패:', e);
  process.exit(2);
});
