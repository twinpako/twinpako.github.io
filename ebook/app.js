/* ==========================================================================
   📖 클래식 전자책 서재 — app.js
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const todayKey = (d) => {
    const t = d || new Date();
    return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate());
  };
  const hash33 = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };
  const fmtMin = (sec) => {
    const m = Math.round(sec / 60);
    if (m < 60) return m + '분';
    return Math.floor(m / 60) + '시간 ' + (m % 60) + '분';
  };
  const LANG_LABEL = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文', es: 'Español' };
  const LANG_SHORT = { ko: 'KO', en: 'EN', ja: 'JA', zh: 'ZH', es: 'ES' };
  const TTS_LANG = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', es: 'es-ES' };

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) { return d; }
    },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; }
      catch (e) { return false; }
    },
    raw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    keys() { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); return out; },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  const KEY = {
    settings: 'eb:settings',
    prog: id => 'eb:prog:' + id,
    anno: id => 'eb:anno:' + id,
    fin: id => 'eb:fin:' + id,
    day: d => 'eb:daily:' + d,
    book: id => 'eb:book:' + id,
    hidden: id => 'eb:hide:' + id,
    hiddenPrefix: 'eb:hide:',
    last: 'eb:last',
    seen: 'eb:seen-ui',
  };

  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2000);
  }

  function reportError(e) {
    try { if (window.__EB_DEBUG) window.__EB_DEBUG(e); } catch (_) {}
    try { console.warn('[ebook]', e); } catch (_) {}
    toast('본문을 표시하는 중 문제가 생겼습니다');
  }

  /* ---------------------------------------------------------------- settings */
  const DEFAULT_SETTINGS = {
    theme: 'sepia', font: 'serif', size: 18, lh: 1.9, pg: 0.85, margin: 20,
    mode: 'page', goal: 10, uiTheme: 'light', tapDict: true,
  };
  const savedSettings = store.get(KEY.settings, null);
  let S = Object.assign({}, DEFAULT_SETTINGS, savedSettings || {});
  if (!savedSettings) {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) S.uiTheme = 'dark';
    } catch (e) {}
  }

  function applySettings() {
    const root = document.documentElement;
    root.dataset.readTheme = S.theme;
    root.dataset.uiTheme = S.theme === 'dark' ? 'dark' : 'light';
    const cs = root.style;
    cs.setProperty('--rfont', S.size + 'px');
    // 줄 높이를 정수 px 로 맞춰 컬럼 높이가 줄 높이의 정수배가 되게 한다
    const lhPx = Math.max(12, Math.round(S.size * S.lh));
    cs.setProperty('--rlh', String(lhPx / S.size));
    cs.setProperty('--rpg', S.pg + 'em');
    cs.setProperty('--rmargin', S.margin + 'px');
    cs.setProperty('--rfontfamily', S.font === 'sans' ? 'var(--sans)' : 'var(--serif)');
    const meta = document.querySelector('meta[name=color-scheme]');
    if (meta) meta.content = S.theme === 'dark' ? 'dark' : 'light';
    store.set(KEY.settings, S);
  }

  /* ---------------------------------------------------------------- library */
  const BUNDLED = (window.LIBRARY || []).map(b => ({ meta: b.meta, chapters: b.chapters, kind: 'builtin' }));
  let LOCAL = [];       // uploaded / remote stubs
  let books = [];       // all visible
  const chapterCache = {};   // id -> chapters (remote fetch)

  function loadLocal() {
    LOCAL = [];
    store.keys().forEach(k => {
      if (k && k.indexOf('eb:book:') === 0) {
        const b = store.get(k, null);
        if (b && b.meta) LOCAL.push({ meta: b.meta, chapters: b.chapters || null, kind: b.meta.remote ? 'remote' : 'upload' });
      }
    });
    const hid = hiddenIds();
    books = BUNDLED.filter(b => hid.indexOf(b.meta.id) < 0).concat(LOCAL);
  }

  /* 기본 내장 도서 중 서재에서 숨긴 것 (id 목록) */
  function hiddenIds() {
    const out = [];
    store.keys().forEach(k => {
      if (k && k.indexOf(KEY.hiddenPrefix) === 0 && store.get(k, false)) out.push(k.slice(KEY.hiddenPrefix.length));
    });
    return out;
  }
  function hiddenBuiltins() {
    const hid = hiddenIds();
    return BUNDLED.filter(b => hid.indexOf(b.meta.id) >= 0);
  }

  const findBookAny = (id) => BUNDLED.concat(LOCAL).filter(b => b.meta.id === id)[0] || null;
  const findBook = (id) => books.filter(b => b.meta.id === id)[0] || null;

  function totalChars(chapters) {
    let n = 0;
    (chapters || []).forEach(c => c.p.forEach(p => { n += p.length; }));
    return n;
  }

  function bookCharCount(b) {
    if (b.meta.chars) return b.meta.chars;
    return totalChars(b.chapters);
  }

  const COVERS = [
    ['#1f3b34', '#41705f', '#efe7d2'], ['#3a2a22', '#7b5334', '#f4e7cf'],
    ['#243447', '#4a6b90', '#e8eef6'], ['#4a2430', '#8a4b5c', '#f7e6e9'],
    ['#3d3a1f', '#7d7433', '#f5f0d8'], ['#2b2b33', '#5c5c6e', '#e9e6f2'],
    ['#402a1c', '#96603a', '#f8e9d5'], ['#1e3a3f', '#3f7e83', '#e2f1f0'],
  ];
  function coverStyle(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return COVERS[h % COVERS.length];
  }

  /* ---------------------------------------------------------------- progress / stats */
  const getProg = id => store.get(KEY.prog(id), null);
  const setProg = (id, p) => store.set(KEY.prog(id), p);
  const getAnno = id => store.get(KEY.anno(id), []);
  const setAnno = (id, a) => store.set(KEY.anno(id), a);
  const getFin = id => store.get(KEY.fin(id), null);

  function dailyAll() {
    const out = {};
    store.keys().forEach(k => {
      if (k && k.indexOf('eb:daily:') === 0) {
        const d = k.slice(9);
        const v = store.get(k, null);
        if (v) out[d] = v;
      }
    });
    return out;
  }
  function todayRec() {
    const k = todayKey();
    const v = store.get(KEY.day(k), { sec: 0, books: [], chapters: 0 });
    return v;
  }
  function addReading(sec) {
    if (!sec || sec <= 0) return;
    const k = todayKey();
    const v = store.get(KEY.day(k), { sec: 0, books: [], chapters: 0 });
    v.sec = (v.sec || 0) + sec;
    if (R.id) {
      v.books = v.books || [];
      if (v.books.indexOf(R.id) < 0) v.books.push(R.id);
    }
    store.set(KEY.day(k), v);
  }
  function streak() {
    const d = dailyAll();
    let n = 0;
    const cur = new Date();
    // allow the streak to survive until the end of today
    for (let i = 0; i < 500; i++) {
      const key = todayKey(cur);
      const rec = d[key];
      if (rec && rec.sec > 30) { n++; }
      else if (i === 0) { /* today not read yet — keep counting yesterday */ }
      else break;
      cur.setDate(cur.getDate() - 1);
    }
    return n;
  }
  function longestStreak() {
    const d = dailyAll();
    const days = Object.keys(d).filter(k => d[k] && d[k].sec > 30).sort();
    let best = 0, run = 0, prev = null;
    days.forEach(k => {
      const t = new Date(k + 'T00:00:00');
      if (prev && (t - prev) / 86400000 === 1) run++;
      else run = 1;
      prev = t;
      best = Math.max(best, run);
    });
    return best;
  }
  function totalReadSeconds() {
    const d = dailyAll();
    return Object.keys(d).reduce((a, k) => a + ((d[k] && d[k].sec) || 0), 0);
  }

  /* ---------------------------------------------------------------- cover builder */
  function coverNode(meta, cls) {
    const st = coverStyle(meta.id || meta.title || 'x');
    const c = el('div', 'cover' + (cls ? ' ' + cls : ''));
    c.style.background = 'linear-gradient(155deg,' + st[1] + ',' + st[0] + ' 78%)';
    c.style.color = st[2];
    const lang = el('div', 'cv-lang', LANG_SHORT[meta.lang] || 'BOOK');
    const t = el('div', 'cv-title', meta.title || '제목');
    const a = el('div', 'cv-author', meta.author || '');
    const bottom = el('div');
    bottom.appendChild(a);
    bottom.appendChild(el('div', 'cv-rule'));
    c.appendChild(lang);
    c.appendChild(t);
    c.appendChild(bottom);
    return c;
  }

  /* ---------------------------------------------------------------- shelf view */
  const shelfMain = $('#shelfMain');

  function renderShelf() {
    renderHero();
    renderToday();
    renderStats();
    renderGoal();
    renderChips();
    renderGrid();
    renderArrangeTip();
    $('#shelfSub').textContent = Object.keys(LANG_LABEL).length + '개 언어 · ' + books.length + '권';
  }

  /* ------------------------------------------------- 여백: 정리(편집) 모드 */
  let arrangeMode = false;

  function renderArrangeTip() {
    const tip = $('#arrangeTip');
    const btn = $('#btnArrange');
    if (btn) {
      btn.textContent = arrangeMode ? '완료' : '정리';
      btn.classList.toggle('on', arrangeMode);
    }
    if (!tip) return;
    tip.classList.toggle('hidden', !arrangeMode);
    if (arrangeMode) {
      tip.textContent = '표지의 ✕ 를 눌러 서재에서 빼세요. 직접 담은 책은 본문까지 지워지고, 기본 12권은 숨겨집니다(설정 › 숨긴 기본 도서 복원).';
    }
  }
  function setArrange(on) {
    arrangeMode = !!on;
    renderArrangeTip();
    renderGrid();
    if (arrangeMode) toast('빼려는 책의 ✕ 를 눌러 주세요');
  }

  function lastRead() {
    const last = store.get(KEY.last, null);
    if (last && findBook(last)) return findBook(last);
    let best = null;
    books.forEach(b => {
      const p = getProg(b.meta.id);
      if (p && (!best || p.ts > best.p.ts)) best = { b: b, p: p };
    });
    return best ? best.b : null;
  }

  function renderHero() {
    const slot = $('#heroSlot');
    slot.innerHTML = '';
    const b = lastRead();
    if (!b) {
      const d = el('div', 'hero');
      const cv = el('div', 'hero-cover');
      cv.appendChild(el('div', 'cv-t', 'CLASSIC\nSHELF'));
      const body = el('div', 'hero-body');
      body.appendChild(el('div', 'kicker', 'WELCOME'));
      body.appendChild(el('h3', null, '오늘, 첫 장을 펼쳐 보세요'));
      body.appendChild(el('div', 'who', '5개 언어의 클래식 명작 ' + books.length + '권이 기다립니다'));
      const pill = el('div', null);
      const p = el('span', 'pill', '📖 지금 읽기');
      p.style.background = 'rgba(212,178,94,.22)';
      p.style.color = '#f0dfb4';
      p.style.marginTop = '8px';
      p.style.display = 'inline-flex';
      pill.appendChild(p);
      body.appendChild(pill);
      d.appendChild(cv);
      d.appendChild(body);
      d.onclick = () => { if (books.length) openBook(books[0].meta.id); };
      slot.appendChild(d);
      return;
    }
    const p = getProg(b.meta.id) || { pct: 0, ch: 0 };
    const d = el('div', 'hero');
    const cv = el('div', 'hero-cover');
    const st = coverStyle(b.meta.id);
    cv.style.background = 'linear-gradient(160deg,' + st[1] + ',' + st[0] + ')';
    cv.appendChild(el('div', 'cv-t', b.meta.title));
    const body = el('div', 'hero-body');
    body.appendChild(el('div', 'kicker', 'CONTINUE READING'));
    body.appendChild(el('h3', null, b.meta.title_ko || b.meta.title));
    body.appendChild(el('div', 'who', (b.meta.author_ko || b.meta.author || '') +
      (b.meta.chapter_count ? ' · ' + b.meta.chapter_count + '장' : '')));
    const bar = el('div', 'hero-prog');
    const fill = el('i');
    fill.style.width = (p.pct || 0) + '%';
    bar.appendChild(fill);
    body.appendChild(bar);
    const meta = el('div', 'hero-meta');
    meta.appendChild(el('span', null, '진행률 ' + Math.round(p.pct || 0) + '%'));
    meta.appendChild(el('span', null, '이어 읽기 →'));
    body.appendChild(meta);
    d.appendChild(cv);
    d.appendChild(body);
    d.onclick = () => openBook(b.meta.id, { ch: p.ch || 0, page: p.page || 0 });
    slot.appendChild(d);
  }

  function featuredBook() {
    const pool = books.length ? books : BUNDLED;
    const init = window.initialData;
    if (init && init.featured) {
      const k = init.featured.key;
      const hit = pool.filter(b => b.meta.key === k || b.meta.id === k)[0];
      if (hit) return hit;
    }
    // deterministic by date over the visible shelf
    const d = new Date();
    const seed = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
    return pool[seed % pool.length];
  }

  function renderToday() {
    const slot = $('#todaySlot');
    slot.innerHTML = '';
    const b = featuredBook();
    if (!b) return;
    const card = el('div', 'today');
    const cv = coverNode(b.meta, 'mini-cover');
    cv.style.width = '56px'; cv.style.height = '80px'; cv.style.flex = '0 0 56px';
    const body = el('div', 'today-body');
    body.appendChild(el('div', 'kicker', '오늘의 추천 클래식'));
    body.appendChild(el('h3', null, b.meta.title + (b.meta.title_ko ? ' · ' + b.meta.title_ko : '')));
    body.appendChild(el('p', null, b.meta.blurb || (b.meta.author + '의 작품')));
    const row = el('div');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:9px';
    const pill = el('span', 'pill', '📖 바로 읽기');
    row.appendChild(pill);
    body.appendChild(row);
    card.appendChild(cv);
    card.appendChild(body);
    card.onclick = () => openBook(b.meta.id);
    slot.appendChild(card);
  }

  function renderStats() {
    const slot = $('#statsSlot');
    slot.innerHTML = '';
    const st = streak();
    const mins = Math.round((todayRec().sec || 0) / 60);
    const finCount = store.keys().filter(k => k && k.indexOf('eb:fin:') === 0).length;
    const items = [
      { v: st + '일', l: '연속 독서', hot: st >= 3 },
      { v: mins + '분', l: '오늘 읽은 시간' },
      { v: finCount + '권', l: '완독한 책' },
    ];
    items.forEach(it => {
      const d = el('div', 'stat' + (it.hot ? ' hot' : ''));
      d.appendChild(el('b', null, it.v));
      d.appendChild(el('span', null, it.l));
      slot.appendChild(d);
    });
  }

  function renderGoal() {
    const slot = $('#goalSlot');
    slot.innerHTML = '';
    const mins = Math.round((todayRec().sec || 0) / 60);
    const goal = S.goal || 10;
    const pct = clamp(Math.round(mins / goal * 100), 0, 100);
    const top = el('div', 'goal-top');
    top.appendChild(el('b', null, '오늘의 독서 목표 ' + goal + '분'));
    top.appendChild(el('em', null, pct >= 100 ? '달성! 🎉' : mins + ' / ' + goal + '분'));
    const bar = el('div', 'goal-bar');
    const fill = el('i');
    fill.style.width = pct + '%';
    bar.appendChild(fill);
    slot.appendChild(top);
    slot.appendChild(bar);
    slot.onclick = () => openGoalSheet();
  }

  let langFilter = 'all';
  function renderChips() {
    const box = $('#langChips');
    box.innerHTML = '';
    const counts = { all: books.length };
    books.forEach(b => { counts[b.meta.lang] = (counts[b.meta.lang] || 0) + 1; });
    const list = [['all', '전체'], ['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['zh', '中文'], ['es', 'Español'], ['up', '내가 올린 책']];
    list.forEach(([k, label]) => {
      const n = k === 'up' ? LOCAL.filter(b => b.kind === 'upload').length
        : k === 'all' ? books.length : (counts[k] || 0);
      if (k === 'up' && n === 0) return;
      if (k !== 'all' && k !== 'up' && n === 0) return;
      const c = el('button', 'chip' + (langFilter === k ? ' on' : ''), label + ' ' + n);
      c.onclick = () => { langFilter = k; renderChips(); renderGrid(); };
      box.appendChild(c);
    });
  }

  function renderGrid() {
    const grid = $('#shelfGrid');
    grid.innerHTML = '';
    const list = books.filter(b => {
      if (langFilter === 'all') return true;
      if (langFilter === 'up') return b.kind === 'upload';
      return b.meta.lang === langFilter;
    });
    list.forEach(b => {
      const p = getProg(b.meta.id);
      const fin = getFin(b.meta.id);
      const card = el('button', 'book' + (arrangeMode ? ' arrange' : ''));
      const cv = coverNode(b.meta);
      if (fin) cv.appendChild(el('span', 'book-badge', '완독'));
      card.appendChild(cv);
      card.appendChild(el('div', 'book-title', b.meta.title_ko || b.meta.title));
      card.appendChild(el('div', 'book-author', b.meta.author_ko || b.meta.author || LANG_LABEL[b.meta.lang]));
      const bar = el('div', 'book-prog');
      const fill = el('i');
      fill.style.width = (p ? p.pct : 0) + '%';
      bar.appendChild(fill);
      card.appendChild(bar);
      if (arrangeMode) {
        const x = el('span', 'book-del', '✕');
        x.setAttribute('aria-label', '서재에서 빼기');
        card.appendChild(x);
        card.onclick = (ev) => { ev.preventDefault(); askRemove(b); };
      } else {
        card.onclick = () => openBook(b.meta.id);
        card.oncontextmenu = (e) => { e.preventDefault(); bookMenu(b); };
      }
      grid.appendChild(card);
    });
    if (!list.length) {
      const e = el('div', 'empty', books.length
        ? '이 언어의 책이 아직 없습니다.\n🔍 검색으로 클래식 명작을 추가해 보세요.'
        : '서재가 비어 있습니다.\n＋ 책 추가로 첫 책을 담아 보세요.');
      e.style.gridColumn = '1 / -1';
      grid.appendChild(e);
    }
    if (!arrangeMode) {
      const add = el('button', 'book add-tile');
      add.setAttribute('aria-label', '서재에 책 추가');
      const ac = el('div', 'add-cover');
      ac.appendChild(el('i', null, '＋'));
      ac.appendChild(el('span', null, '책 추가'));
      add.appendChild(ac);
      add.appendChild(el('div', 'book-title', '내 파일 · 온라인 · 직접 쓰기'));
      add.onclick = openAddSheet;
      grid.appendChild(add);
    }
    $('#shelfCount').textContent = list.length + '권';
  }

  /* ---------------------------------------------------------------- book menu */
  function bookMenu(b) {
    const items = [];
    const builtin = b.kind === 'builtin';
    items.push({ ico: '📖', t: '읽기', s: '처음부터 펼치기', fn: () => openBook(b.meta.id, { ch: 0, page: 0 }) });
    if (getFin(b.meta.id)) items.push({ ico: '⭐', t: '완독 기록 보기', s: '별점과 감상평', fn: () => showFinishSheet(b.meta.id, true) });
    items.push({ ico: '🔖', t: '책갈피·하이라이트', s: '남긴 기록 모아 보기', fn: () => openNotesSheet(b.meta.id) });
    items.push({
      ico: '🗑', t: builtin ? '이 책 서재에서 숨기기' : '이 책 서재에서 삭제',
      s: builtin ? '설정에서 언제든 복원할 수 있습니다' : '올린 본문과 기록이 함께 지워집니다',
      fn: () => askRemove(b)
    });
    const body = el('div', 'row-list');
    items.forEach(it => {
      const row = el('button', 'row');
      row.appendChild(el('div', 'ico', it.ico));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, it.t));
      tx.appendChild(el('span', null, it.s));
      row.appendChild(tx);
      row.onclick = () => { closeSheet(); setTimeout(it.fn, 160); };
      body.appendChild(row);
    });
    openSheet(b.meta.title, body);
  }

  /* ---------------------------------------------------------------- 빼기 / 숨기기 */
  function askRemove(b, after) {
    const builtin = b.kind === 'builtin';
    const title = b.meta.title_ko && b.meta.title_ko !== b.meta.title
      ? '「' + b.meta.title_ko + ' · ' + b.meta.title + '」'
      : '「' + (b.meta.title_ko || b.meta.title) + '」';
    const msg = builtin
      ? title + '을(를) 서재에서 숨깁니다. 읽던 위치·하이라이트·메모는 그대로 남아 있고, 서재 설정의 ‘숨긴 기본 도서 복원’에서 언제든 다시 꺼낼 수 있습니다.'
      : title + '을(를) 서재에서 완전히 지웁니다. 올린 본문과 읽던 위치·하이라이트·완독 기록이 함께 사라지며 되돌릴 수 없습니다.';
    confirmSheet(builtin ? '기본 도서를 숨길까요?' : '서재에서 지울까요?', msg, () => {
      removeBook(b);
      if (typeof after === 'function') after();
    }, builtin ? '숨기기' : '삭제하기');
  }

  function removeBook(b) {
    if (b.kind === 'builtin') {
      store.set(KEY.hidden(b.meta.id), true);
      loadLocal();
      renderShelf();
      toast('서재에서 숨겼습니다 · 설정에서 복원할 수 있어요');
      return;
    }
    store.del(KEY.book(b.meta.id));
    store.del(KEY.prog(b.meta.id));
    store.del(KEY.anno(b.meta.id));
    store.del(KEY.fin(b.meta.id));
    delete chapterCache[b.meta.id];
    if (b.meta.pdf && b.meta.key && b.meta.key.indexOf('pdf:') === 0) {
      try { fetch('api/pdf-chapters?drop=1&upload_id=' + encodeURIComponent(b.meta.key.slice(4))); } catch (e) {}
    }
    loadLocal();
    renderShelf();
    toast('서재에서 지웠습니다');
  }

  function restoreBuiltin(id) {
    store.del(KEY.hidden(id));
    loadLocal();
    renderShelf();
  }

  function openRestoreSheet() {
    const list = hiddenBuiltins();
    const body = el('div');
    if (!list.length) {
      body.appendChild(el('p', 'dict-note', '숨긴 기본 도서가 없습니다. 기본 12권이 모두 서재에 있습니다.'));
      openSheet('숨긴 기본 도서', body);
      return;
    }
    body.appendChild(el('p', 'dict-note', '서재에서 숨긴 기본 내장 도서입니다. 복원을 누르면 서재에 다시 나타납니다.'));
    const rows = el('div', 'row-list');
    list.forEach(b => {
      const row = el('div', 'row');
      row.appendChild(el('div', 'ico', LANG_SHORT[b.meta.lang] || '📖'));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, b.meta.title_ko || b.meta.title));
      tx.appendChild(el('span', null, b.meta.author_ko || b.meta.author || ''));
      row.appendChild(tx);
      const btn = el('button', 'r-add', '복원');
      btn.onclick = () => {
        restoreBuiltin(b.meta.id);
        toast('복원했습니다 · ' + (b.meta.title_ko || b.meta.title));
        openRestoreSheet();
      };
      row.appendChild(btn);
      rows.appendChild(row);
    });
    body.appendChild(rows);
    const all = el('button', 'btn', '모두 복원 (' + list.length + '권)');
    all.onclick = () => {
      list.forEach(b => store.del(KEY.hidden(b.meta.id)));
      loadLocal();
      renderShelf();
      closeSheet();
      toast(list.length + '권을 모두 되살렸습니다');
    };
    body.appendChild(all);
    openSheet('숨긴 기본 도서', body);
  }

  /* ---------------------------------------------------------------- sheet */
  const layer = $('#sheetLayer');
  let sheetOpen = false;
  function openSheet(title, bodyNode, opts) {
    $('#sheetTitle').textContent = title;
    const body = $('#sheetBody');
    body.innerHTML = '';
    if (typeof bodyNode === 'string') body.appendChild(el('div', 'dict-note', bodyNode));
    else body.appendChild(bodyNode);
    layer.classList.add('open');
    sheetOpen = true;
    body.scrollTop = 0;
    if (opts && opts.after) setTimeout(opts.after, 60);
  }
  function closeSheet() {
    layer.classList.remove('open');
    sheetOpen = false;
  }
  $('#sheetClose').onclick = closeSheet;
  $('#sheetBack').onclick = closeSheet;

  function confirmSheet(title, msg, onYes, yesLabel) {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', msg));
    const yes = el('button', 'btn danger', yesLabel || '삭제하기');
    yes.onclick = () => { closeSheet(); setTimeout(onYes, 140); };
    const no = el('button', 'btn ghost', '취소');
    no.onclick = closeSheet;
    body.appendChild(yes);
    body.appendChild(no);
    openSheet(title, body);
  }

  /* ---------------------------------------------------------------- reader core */
  const R = {
    id: null, meta: null, chapters: [], ci: 0, page: 0, pages: 1,
    mode: 'page', chrome: true, sel: null, annos: [], cw: 0, gap: 44,
    finished: false, tts: { on: false, idx: -1, rate: 1.0, paused: false },
    start: 0, end: 0, windowed: false, winFwd: 5, heads: [], gstart: {}, gcount: 0,
    counted: null, remote: false, total: 1, titles: [],
  };

  const rdBody = $('#rdBody');
  const rdInner = $('#rdInner');

  async function ensureChapters(b) {
    if (b.chapters && b.chapters.length) {
      R.remote = false;
      R.total = b.chapters.length;
      return b.chapters;
    }
    if (b.meta.remote && b.meta.key) {
      R.remote = true;
      R.total = b.meta.chapter_count || 1;
      const res = await fetchText(b.meta.key, 0);
      if (!res || !res.ok) throw new Error((res && res.error) || '본문을 불러오지 못했습니다');
      R.titles = res.chapters || [];
      R.total = R.titles.length || R.total;
      const arr = [];
      arr[0] = { t: res.chapter || '1장', p: res.paras || [] };
      return arr;
    }
    return [];
  }

  async function loadChapter(i) {
    if (R.chapters[i]) return;
    if (!R.remote) throw new Error('본문이 없습니다');
    const res = await fetchText(R.meta.key, i);
    if (!res || !res.ok) throw new Error((res && res.error) || '이 장을 불러오지 못했습니다');
    R.chapters[i] = { t: res.chapter || ('제 ' + (i + 1) + '장'), p: res.paras || [] };
    if (res.chapters) R.titles = res.chapters;
    if (res.truncated) toast('이 장이 길어 앞부분만 불러왔습니다', 2600);
  }

  async function fetchText(key, ch) {
    try {
      if (key.indexOf('pdf:') === 0) {
        const r = await fetch('api/pdf-chapters?upload_id=' + encodeURIComponent(key.slice(4)) + '&ch=' + ch);
        return await r.json();
      }
      const r = await fetch('api/gutenberg/text?id=' + encodeURIComponent(key) + '&ch=' + ch);
      return await r.json();
    } catch (e) {
      return { ok: false, error: '네트워크 오류가 발생했습니다' };
    }
  }

  /* ================================================================ 리더 코어
     책 한 권을 '하나의 흐름'으로 이어 붙인다.
       · 일반 책·EPUB·TXT : 모든 장을 rdInner 에 순서대로 붙인다(끊김 없이 끝까지).
       · 초대형 책(원격 서버 책·PDF·40장 초과·50만 자 초과) : 현재 장 주변만 붙이고,
         읽어 나가며 뒤에 다음 장을 이어 붙인다(점진적 추가).
       · 페이지 모드에서도 DOM 은 하나이므로, 장이 바뀔 때 다시 그리지 않는다.
     각 장은 .ch-sec[data-c] 이고 첫머리에 .ch-head#ch-<c> 가 있다.
  */
  const CH_WINDOW = 5;

  function decideWindow() {
    const total = R.total || (R.chapters && R.chapters.length) || 1;
    const chars = R.remote ? ((R.meta && R.meta.chars) || 0) : totalChars(R.chapters);
    R.windowed = !!R.remote || total > 30 || chars > 500000;
    R.winFwd = (R.meta && R.meta.pdf) ? 10 : CH_WINDOW;
  }

  async function openBook(id, pos) {
    const b = findBook(id);
    if (!b) return;
    R.id = id; R.meta = b.meta; R.finished = !!getFin(id); R.tapped = false;
    R.remote = false; R.total = b.meta.chapter_count || (b.chapters ? b.chapters.length : 1);
    R.titles = [];
    R.start = 0; R.end = 0; R.heads = []; R.gstart = {}; R.gcount = 0; R.counted = null;
    R.ttsStop();
    const p = pos || getProg(id) || { ch: 0, page: 0 };
    R.ci = Math.max(0, p.ch || 0);
    R.page = p.page || 0;
    const wantAnchor = (p && p.para != null)
      ? { c: (p.c != null ? p.c : R.ci), p: p.para, off: p.off || 0 }
      : null;
    showView('reader');
    setChrome(true);
    R.annos = getAnno(id) || [];
    rdInner.innerHTML = '';
    rdInner.appendChild(el('div', 'para', '본문을 불러오는 중…'));
    $('#rdTitle').textContent = b.meta.title_ko || b.meta.title;
    $('#rdChapter').textContent = '';
    try {
      R.chapters = await ensureChapters(b, R.ci);
    } catch (e) {
      rdInner.innerHTML = '';
      rdInner.appendChild(el('div', 'para', '본문을 불러오지 못했습니다. ' + (e.message || '')));
      const btn = el('button', 'btn', '다시 시도');
      btn.onclick = () => openBook(id, pos);
      rdInner.appendChild(btn);
      return;
    }
    if (!R.chapters || !R.chapters.length) { toast('본문이 없습니다'); return; }
    R.total = R.total || R.chapters.length;
    R.ci = clamp(R.ci, 0, Math.max(0, R.total - 1));
    decideWindow();
    store.set(KEY.last, id);
    R.annos = getAnno(id) || [];
    applyMode();
    if (R.windowed) {
      await buildRange(Math.max(0, R.ci - 1), Math.min(R.total - 1, R.ci + R.winFwd));
    } else {
      await buildRange(0, R.total - 1);
    }
    await settle(wantAnchor, R.ci);
    R.counted = R.ci;
    updateChapterUI();
    updateProgressUI();
    savePos();
    fillAhead();
    startReadingTimer();
  }

  async function ensureChapters(b, want) {
    if (b.chapters && b.chapters.length) {
      R.remote = false;
      R.total = b.chapters.length;
      return b.chapters;
    }
    if (b.meta.remote && b.meta.key) {
      R.remote = true;
      R.total = b.meta.chapter_count || 1;
      const i = clamp(want || 0, 0, Math.max(0, R.total - 1));
      const res = await fetchText(b.meta.key, i);
      if (!res || !res.ok) throw new Error((res && res.error) || '본문을 불러오지 못했습니다');
      R.titles = res.chapters || [];
      R.total = R.titles.length || R.total;
      const arr = [];
      arr[i] = { t: res.chapter || ('제 ' + (i + 1) + '장'), p: res.paras || [] };
      if (res.truncated) toast('이 장이 길어 앞부분만 불러왔습니다', 2600);
      return arr;
    }
    return [];
  }

  async function loadChapter(i) {
    if (R.chapters[i]) return;
    if (!R.remote) throw new Error('본문이 없습니다');
    const res = await fetchText(R.meta.key, i);
    if (!res || !res.ok) throw new Error((res && res.error) || '이 장을 불러오지 못했습니다');
    R.chapters[i] = { t: res.chapter || ('제 ' + (i + 1) + '장'), p: res.paras || [] };
    if (res.chapters) R.titles = res.chapters;
    if (res.truncated) toast('이 장이 길어 앞부분만 불러왔습니다', 2600);
  }

  async function fetchText(key, ch) {
    try {
      if (key.indexOf('pdf:') === 0) {
        const r = await fetch('api/pdf-chapters?upload_id=' + encodeURIComponent(key.slice(4)) + '&ch=' + ch);
        return await r.json();
      }
      const r = await fetch('api/gutenberg/text?id=' + encodeURIComponent(key) + '&ch=' + ch);
      return await r.json();
    } catch (e) {
      return { ok: false, error: '네트워크 오류가 발생했습니다' };
    }
  }

  /* 한 장의 DOM 블록: 헤더 + 문단들 */
  function buildSection(ci) {
    const ch = R.chapters[ci];
    if (!ch) return null;
    const sec = el('div', 'ch-sec');
    sec.dataset.c = String(ci);
    const head = el('div', 'ch-head');
    head.dataset.ch = String(ci);
    head.id = 'ch-' + ci;
    const n = R.total || R.chapters.length || 1;
    const kicker = (R.meta && R.meta.pdf) ? ('PAGE ' + (ci + 1))
      : (n > 1 ? (R.meta && R.meta.lang === 'ko' ? '제 ' + (ci + 1) + ' 장' : 'CHAPTER ' + (ci + 1)) : 'CLASSIC');
    const ttl = (ch.t || '').trim();
    const selfNumbered = /chapter|chap\.|^\s*(part|book)\b|제\s*\d+\s*[장화]|^\s*第?\s*[0-9一二三四五六七八九十]+\s*[장화章話话回]/i.test(ttl);
    if (!selfNumbered) head.appendChild(el('div', 'ch-kicker', kicker));
    head.appendChild(el('h2', null, ch.t || ((R.titles && R.titles[ci]) || '')));
    head.appendChild(el('div', 'rule'));
    sec.appendChild(head);
    const paras = ch.p || [];
    if (!paras.length) {
      const p0 = el('p', 'para', '이 장에는 본문이 없습니다.');
      p0.dataset.p = '0'; p0.dataset.c = String(ci);
      sec.appendChild(p0);
      return sec;
    }
    paras.forEach((text, i) => {
      const p = el('p', 'para', text);
      p.dataset.p = String(i);
      p.dataset.c = String(ci);
      const a = annoFor(ci, i);
      if (a && a.type === 'hl' && a.color) p.classList.add('hl-' + a.color);
      if (a && a.note) {
        const dot = el('span', 'note-dot', '✎');
        dot.title = a.note;
        p.appendChild(dot);
      }
      p.setAttribute('lang', (R.meta && R.meta.lang) || 'ko');
      sec.appendChild(p);
    });
    return sec;
  }

  /* from..to 장을 이어 붙여 하나의 흐름으로 만든다 */
  async function buildRange(from, to) {
    const total = R.total || (R.chapters && R.chapters.length) || 1;
    from = clamp(from, 0, Math.max(0, total - 1));
    to = clamp(to, from, Math.max(0, total - 1));
    if (R.remote) {
      for (let i = from; i <= to; i++) {
        if (R.chapters[i]) continue;
        try { await loadChapter(i); } catch (e) { /* 이 장은 건너뛴다 */ }
      }
    }
    rdInner.innerHTML = '';
    let made = 0;
    for (let i = from; i <= to; i++) {
      const ch = R.chapters[i];
      if (!ch || !ch.p) continue;
      const sec = buildSection(i);
      if (sec) { rdInner.appendChild(sec); made++; }
    }
    if (!made) {
      rdInner.appendChild(el('div', 'para', '본문을 읽지 못했습니다. 다음 장을 불러오는 중일 수 있습니다.'));
    }
    R.start = from; R.end = to;
    collectHeads();
  }

  function collectHeads() {
    R.heads = [];
    R.gstart = {};
    R.gcount = 0;
    const secs = $$('.ch-sec', rdInner);
    secs.forEach(sec => {
      const c = parseInt(sec.dataset.c, 10);
      if (isNaN(c)) return;
      const head = sec.querySelector('.ch-head');
      if (head) R.heads.push({ c: c, el: head });
      R.gstart[c] = R.gcount;
      R.gcount += sec.querySelectorAll('.para[data-p]').length;
    });
  }

  /* 새 흐름을 그린 뒤: 페이지를 계산하고 원하는 자리로 옮긴다 */
  function settle(anchor, wantCh) {
    return new Promise(resolve => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            paginate();
            if (R.mode === 'page') {
              const pg = anchor ? pageOfAnchor(anchor) : pageOfChapter(wantCh);
              goPage(pg, true);
            } else {
              if (anchor) scrollToAnchor(anchor);
              else scrollToChapter(wantCh);
            }
            updateProgressUI();
            updateChapterUI();
          } catch (e) { reportError(e); }
          resolve();
        }, 30);
      });
    });
  }

  function pageOfChapter(ci) {
    const head = document.getElementById('ch-' + ci);
    return head ? pageOfHead(head) : 0;
  }

  function scrollToChapter(ci) {
    const head = document.getElementById('ch-' + ci);
    if (!head) return;
    try { head.scrollIntoView({ block: 'start' }); } catch (e) {}
    const m = readerMetrics();
    rdBody.scrollTop = Math.max(0, rdBody.scrollTop - m.padT - 4);
    updateChapterUI();
  }

  function pageOfHead(el) {
    if (!el) return 0;
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const pitch = (R.cw || 0) + (R.gap || 0);
    if (pitch <= 0) return 0;
    const k = (el.getBoundingClientRect().left + 1 - bodyR.left - m.padL) / pitch;
    return clamp(Math.round(k), 0, Math.max(0, (R.pages || 1) - 1));
  }

  function chapterAtPage(p) {
    if (!R.heads.length) return R.ci || 0;
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const pitch = (R.cw || 0) + (R.gap || 0);
    if (pitch <= 0) return R.ci || 0;
    let cur = R.heads[0].c;
    for (let i = 0; i < R.heads.length; i++) {
      const r = R.heads[i].el.getBoundingClientRect();
      const k = (r.left - bodyR.left - m.padL) / pitch;
      if (k <= p + 0.02) cur = R.heads[i].c; else break;
    }
    return cur;
  }

  function chapterAtScroll() {
    if (!R.heads.length) return R.ci || 0;
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    let cur = R.heads[0].c;
    for (let i = 0; i < R.heads.length; i++) {
      const r = R.heads[i].el.getBoundingClientRect();
      if (r.top - bodyR.top <= m.padT + 12) cur = R.heads[i].c; else break;
    }
    return cur;
  }

  /* 뒤에 다음 장을 하나 더 붙인다 (초대형 책) */
  let appending = false;
  async function appendNext() {
    if (!R.windowed || appending) return false;
    const total = R.total || 1;
    if (R.end >= total - 1) return false;
    appending = true;
    const ci = R.end + 1;
    try {
      if (!R.chapters[ci]) {
        if (!R.remote) return false;
        try { await loadChapter(ci); } catch (e) { return false; }
      }
      if (!R.chapters[ci] || !R.chapters[ci].p) return false;
      const sec = buildSection(ci);
      if (!sec) return false;
      rdInner.appendChild(sec);
      R.end = ci;
      collectHeads();
      const keep = R.page;
      if (R.mode === 'page') { paginate(); goPage(keep, true); }
      else updateProgressUI();
      return true;
    } finally {
      appending = false;
    }
  }

  /* 화면이 비지 않도록 미리 몇 장 붙여 둔다 */
  async function fillAhead() {
    if (!R.windowed) return;
    for (let k = 0; k < 4; k++) {
      if (R.mode === 'page') {
        if (R.pages - 1 - R.page > 3) break;
      } else if (rdBody.scrollHeight > rdBody.clientHeight * 2.2) break;
      if (!(await appendNext())) break;
    }
    updateChapterUI();
    updateProgressUI();
  }

  function maybeExtend() {
    if (!R.windowed || appending) return;
    if (R.end >= (R.total || 1) - 1) return;
    if (R.mode === 'page') {
      if (R.page >= R.pages - 2) appendNext();
    } else {
      const rest = rdBody.scrollHeight - rdBody.scrollTop - rdBody.clientHeight;
      if (rest < rdBody.clientHeight * 1.2) appendNext();
    }
  }

  async function rebuildBackward() {
    if (!R.windowed || R.start <= 0) { toast('첫 장입니다'); return; }
    const to = R.start - 1;
    const from = Math.max(0, to - R.winFwd);
    await buildRange(from, to);
    await settle(null, to);
    if (R.mode === 'page') goPage(Math.max(0, R.pages - 1), true);
    updateChapterUI();
    updateProgressUI();
    savePos();
  }

  /* 목차에서 장으로 이동 */
  async function gotoChapter(ci) {
    const total = R.total || (R.chapters && R.chapters.length) || 1;
    ci = clamp(ci, 0, Math.max(0, total - 1));
    if (R.windowed && (ci < R.start || ci > R.end)) {
      R.ci = ci;
      await buildRange(Math.max(0, ci - 1), Math.min(total - 1, ci + R.winFwd));
      await settle(null, ci);
    } else if (document.getElementById('ch-' + ci)) {
      R.ci = ci;
      if (R.mode === 'page') goPage(pageOfChapter(ci), true);
      else scrollToChapter(ci);
      updateChapterUI();
      updateProgressUI();
    } else {
      R.ci = ci;
      await buildRange(Math.max(0, ci - 1), Math.min(total - 1, ci + R.winFwd));
      await settle(null, ci);
    }
    R.counted = ci;
    savePos();
  }

  function chapterCharsBefore(ci) {
    if (R.remote) return 0;
    let n = 0;
    for (let i = 0; i < ci && i < R.chapters.length; i++) {
      const c = R.chapters[i];
      if (c && c.p) n += c.p.reduce((a, p) => a + p.length, 0);
    }
    return n;
  }

  function renderChapterSafe(ci) {
    const p = gotoChapter(ci);
    if (p && p.catch) p.catch(reportError);
    return p;
  }

  function annoFor(ci, pi) {
    return R.annos.filter(a => a.c === ci && a.p === pi && a.type !== 'bm')[0] || null;
  }

  function applyMode() {
    R.mode = S.mode === 'scroll' ? 'scroll' : 'page';
    rdBody.classList.toggle('mode-page', R.mode === 'page');
    rdBody.classList.toggle('mode-scroll', R.mode === 'scroll');
    rdBody.style.transform = '';
    rdBody.style.height = '';
    R.page = clamp(R.page || 0, 0, Math.max(0, (R.pages || 1) - 1));
    const arrows = R.mode === 'scroll' ? 'none' : '';
    if ($('#rdPrev')) $('#rdPrev').style.display = arrows;
    if ($('#rdNext')) $('#rdNext').style.display = arrows;
  }

  /* ---------------- 레이아웃 기하: 페이지 컬럼을 '정확한 정수 폭'으로 고정한다 ---------------- */
  function readerMetrics() {
    const cs = getComputedStyle(rdBody);
    return {
      padL: parseFloat(cs.paddingLeft) || 0,
      padR: parseFloat(cs.paddingRight) || 0,
      padT: parseFloat(cs.paddingTop) || 0,
      padB: parseFloat(cs.paddingBottom) || 0,
    };
  }

  function paginate() {
    if (R.mode !== 'page') {
      rdBody.style.transform = '';
      rdBody.style.height = '';
      return;
    }
    rdBody.style.height = '';
    const m = readerMetrics();
    const vw = rdBody.clientWidth;
    const vh = rdBody.clientHeight;
    if (vw <= 0 || vh <= 0) return;
    const w = Math.max(80, Math.round(vw - m.padL - m.padR));
    const gap = Math.min(60, Math.max(24, Math.round(w * 0.09)));
    R.cw = w; R.gap = gap; R.pitch = w + gap;
    rdBody.style.setProperty('--colw', w + 'px');
    rdBody.style.setProperty('--colgap', gap + 'px');

    const cs = getComputedStyle(rdBody);
    const lh = parseFloat(cs.lineHeight) || 0;
    const avail = vh - m.padT - m.padB;
    if (lh > 4 && avail > lh * 1.5) {
      const lines = Math.max(1, Math.floor((avail + 0.5) / lh));
      rdBody.style.height = Math.min(vh, Math.round(m.padT + lines * lh + m.padB)) + 'px';
    }

    const flow = rdBody.scrollWidth - m.padL - m.padR;
    R.pages = Math.max(1, Math.round((flow + gap) / R.pitch));
    R.page = clamp(R.page || 0, 0, R.pages - 1);
    applyPageOffset();
    updateProgressUI();
  }

  function applyPageOffset() {
    const x = -R.page * (R.cw + R.gap);
    rdBody.style.transform = 'translateX(' + x + 'px)';
  }

  function goPage(n, silent) {
    if (R.mode !== 'page') return;
    R.page = clamp(n, 0, Math.max(0, R.pages - 1));
    applyPageOffset();
    updateProgressUI();
    updateChapterUI();
    if (R.tts.on && !R.tts.paused) highlightTts();
    if (!silent) { savePosSoon(); maybeExtend(); }
  }

  /* ---------------- 읽던 자리(장 + 문단 + 글자 위치) 보존 ---------------- */
  function findPara(c, p) {
    return rdInner.querySelector('.para[data-c="' + c + '"][data-p="' + p + '"]');
  }
  function paraNode(c, p) { return findPara(c, p); }

  function nodeOffsetIn(para, node, off) {
    const tw = document.createTreeWalker(para, NodeFilter.SHOW_TEXT);
    let n, acc = 0;
    while ((n = tw.nextNode())) {
      if (n === node) return acc + (off || 0);
      acc += n.textContent.length;
    }
    return 0;
  }

  function rangeAt(a) {
    if (!a) return null;
    const p = paraNode(a.c, a.p);
    if (!p) return null;
    const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let n, left = Math.max(0, a.off || 0), last = null;
    while ((n = tw.nextNode())) {
      last = n;
      if (left <= n.textContent.length) {
        const r = document.createRange();
        r.setStart(n, left);
        r.collapse(true);
        return r;
      }
      left -= n.textContent.length;
    }
    if (!last) return null;
    const r = document.createRange();
    r.setStart(last, last.textContent.length);
    r.collapse(true);
    return r;
  }

  function rectAt(a) {
    const r = rangeAt(a);
    if (!r) return null;
    const list = r.getClientRects();
    return list && list.length ? list[0] : null;
  }

  function probePoint() {
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const cs = getComputedStyle(rdBody);
    const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.6) || 26;
    return { x: bodyR.left + m.padL + 2, y: bodyR.top + m.padT + Math.min(24, Math.max(8, lh * 0.45)) };
  }

  function currentAnchor() {
    if (!R.id || !rdInner.querySelector('.para[data-c]')) return null;
    if (R.mode === 'page') return pageTopAnchor();
    const pt = probePoint();
    return caretAnchorAt(pt.x, pt.y) || firstParaAnchor();
  }

  function chapterParaText(c, p) {
    const ch = R.chapters[c];
    return (ch && ch.p && ch.p[p]) || '';
  }

  /* 보이는 컬럼의 왼쪽(본문 상자 기준 상대 좌표) */
  function visibleColumnLeft(m) {
    const pitch = (R.cw || 0) + (R.gap || 0);
    return m.padL + (R.mode === 'page' ? (R.page || 0) * pitch : 0);
  }

  function advanceIntoPage(a, topY) {
    if (!a) return a;
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const visLeft = visibleColumnLeft(m);
    let cur = a;
    for (let k = 0; k < 160; k++) {
      const r = rectAt(cur);
      if (!r) return cur;
      const x = r.left - bodyR.left;
      if (r.top >= topY - 0.6 && x >= visLeft - 0.6 && x <= visLeft + (R.cw || 400)) return cur;
      const text = chapterParaText(cur.c, cur.p);
      if (cur.off < text.length) cur = { c: cur.c, p: cur.p, off: cur.off + 1 };
      else if (paraNode(cur.c, cur.p + 1)) cur = { c: cur.c, p: cur.p + 1, off: 0 };
      else return cur;
    }
    return cur;
  }

  function caretAnchorAt(x, y) {
    try {
      let range = null;
      if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(x, y);
      else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(x, y);
        if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); }
      }
      if (!range || !range.startContainer) return null;
      const node = range.startContainer;
      const elem = node.nodeType === 3 ? node.parentNode : node;
      const para = elem && elem.closest ? elem.closest('.para[data-p]') : null;
      if (!para) return null;
      const pi = parseInt(para.dataset.p, 10) || 0;
      const ci = para.dataset.c != null ? parseInt(para.dataset.c, 10) : (R.ci || 0);
      return { c: ci, p: pi, off: nodeOffsetIn(para, node, range.startOffset) };
    } catch (e) { return null; }
  }

  function pageTopAnchor() {
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const cs = getComputedStyle(rdBody);
    const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 18) * 1.6;
    const topY = bodyR.top + m.padT + 1;
    const a = caretAnchorAt(bodyR.left + m.padL + 2, topY + Math.min(20, lh * 0.5)) || firstParaAnchor();
    return advanceIntoPage(a, topY);
  }

  function firstParaAnchor() {
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const top = bodyR.top + m.padT + 1;
    const width = R.mode === 'page' ? (R.cw || (rdBody.clientWidth - m.padL - m.padR))
      : (rdBody.clientWidth - m.padL - m.padR);
    const visLeft = visibleColumnLeft(m);
    const left = visLeft - 1, right = visLeft + width + 2;
    let best = null, bestTop = Infinity;
    $$('.para[data-p]', rdInner).forEach(p => {
      const pi = parseInt(p.dataset.p, 10);
      const ci = parseInt(p.dataset.c, 10);
      if (isNaN(pi) || isNaN(ci)) return;
      const r = rectAt({ c: ci, p: pi, off: 0 });
      if (!r) return;
      const rx = r.left - bodyR.left;
      if (rx < left || rx > right) return;
      if (r.top < top - 1 || r.top > bodyR.top + rdBody.clientHeight) return;
      if (r.top < bestTop) { bestTop = r.top; best = { c: ci, p: pi }; }
    });
    if (!best) return null;
    return { c: best.c, p: best.p, off: 0 };
  }

  function clampAnchor(a) {
    if (!a) return null;
    const ch = R.chapters[a.c];
    if (!ch || !ch.p) return { c: a.c || 0, p: 0, off: 0 };
    const pi = clamp(a.p || 0, 0, Math.max(0, ch.p.length - 1));
    const len = (ch.p[pi] || '').length;
    return { c: a.c, p: pi, off: clamp(a.off || 0, 0, len) };
  }

  function giOf(a) {
    if (!a) return 0;
    const base = (R.gstart && R.gstart[a.c] != null) ? R.gstart[a.c] : 0;
    return base + (a.p || 0);
  }

  /* 그 자리가 지금 몇 페이지인지 (페이지 모드) */
  function pageOfAnchor(a) {
    a = clampAnchor(a);
    if (!a || R.mode !== 'page' || !R.pages) return 0;
    const savedT = rdBody.style.transition;
    rdBody.style.transition = 'none';
    let P = 0;
    try {
      const rect = rectAt(a);
      if (rect) {
        const m = readerMetrics();
        const bodyR = rdBody.getBoundingClientRect();
        const pitch = (R.cw || 0) + (R.gap || 0);
        if (pitch > 0) {
          P = clamp(Math.floor((rect.left - bodyR.left - m.padL + 1) / pitch), 0, R.pages - 1);
        }
      }
      const after = (top, ref) => {
        if (!top) return false;
        const gt = giOf(top), gr = giOf(ref);
        if (gt !== gr) return gt > gr;
        return (top.off || 0) > (ref.off || 0) + 6;
      };
      const notAfter = (top, ref) => {
        if (!top) return false;
        const gt = giOf(top), gr = giOf(ref);
        if (gt !== gr) return gt < gr;
        return (top.off || 0) <= (ref.off || 0) + 1;
      };
      const rootEl = document.documentElement;
      rootEl.classList.add('hit-through');
      try {
        let guard = 0;
        while (guard++ < 8 && P > 0) {
          const top = pageTopAnchorAt(P);
          if (!after(top, a)) break;
          P--;
        }
        guard = 0;
        while (guard++ < 8 && P < R.pages - 1) {
          const top = pageTopAnchorAt(P + 1);
          if (!notAfter(top, a)) break;
          P++;
        }
      } finally {
        rootEl.classList.remove('hit-through');
      }
    } catch (e) { /* 추정 실패 → 계산된 페이지 */ }
    rdBody.style.transition = savedT || '';
    return P;
  }

  function pageTopAnchorAt(p) {
    const keep = R.page;
    R.page = clamp(p, 0, Math.max(0, R.pages - 1));
    rdBody.style.transform = 'translateX(' + (-R.page * (R.cw + R.gap)) + 'px)';
    const a = pageTopAnchor();
    R.page = keep;
    rdBody.style.transform = 'translateX(' + (-R.page * (R.cw + R.gap)) + 'px)';
    return a;
  }

  function scrollToAnchor(a) {
    a = clampAnchor(a);
    if (!a) return;
    const rect = rectAt(a);
    if (!rect) return;
    const m = readerMetrics();
    const bodyR = rdBody.getBoundingClientRect();
    const target = rect.top - (bodyR.top + m.padT);
    rdBody.scrollTop = Math.max(0, rdBody.scrollTop + target);
  }

  function nextPage() {
    if (R.mode === 'scroll') {
      rdBody.scrollBy({ top: rdBody.clientHeight * 0.85, behavior: 'smooth' });
      return;
    }
    if (R.page < R.pages - 1) { goPage(R.page + 1); return; }
    if (R.windowed && R.end < (R.total || 1) - 1) {
      appendNext().then(ok => { if (ok && R.page < R.pages - 1) goPage(R.page + 1); });
      return;
    }
    toast('마지막 장입니다');
  }
  function prevPage() {
    if (R.mode === 'scroll') {
      rdBody.scrollBy({ top: -rdBody.clientHeight * 0.85, behavior: 'smooth' });
      return;
    }
    if (R.page > 0) goPage(R.page - 1);
    else if (R.windowed && R.start > 0) rebuildBackward();
    else toast('첫 장입니다');
  }

  function chapterFraction() {
    if (R.mode === 'page') return R.pages > 1 ? R.page / (R.pages - 1) : 0;
    const max = rdBody.scrollHeight - rdBody.clientHeight;
    return max > 0 ? clamp(rdBody.scrollTop / max, 0, 1) : 0;
  }

  function overallPct() {
    const total = R.total || (R.chapters && R.chapters.length) || 1;
    if (R.mode === 'page') {
      if (!R.windowed) return clamp(((R.page + 1) / Math.max(1, R.pages)) * 100, 0, 100);
      const frac = R.pages > 1 ? R.page / Math.max(1, R.pages - 1) : 0;
      const span = Math.max(1, R.end - R.start + 1);
      return clamp(((R.start + frac * span) / total) * 100, 0, 100);
    }
    const max = rdBody.scrollHeight - rdBody.clientHeight;
    const frac = max > 0 ? clamp(rdBody.scrollTop / max, 0, 1) : 0;
    if (!R.windowed) return frac * 100;
    const span = Math.max(1, R.end - R.start + 1);
    return clamp(((R.start + frac * span) / total) * 100, 0, 100);
  }

  function updateProgressUI() {
    const pct = overallPct();
    $('#rdProgFill').style.width = pct.toFixed(1) + '%';
    $('#rdPct').textContent = Math.round(pct) + '%';
    $('#rdPageLabel').textContent = R.mode === 'page'
      ? (R.page + 1) + ' / ' + (R.pages || 1)
      : '스크롤 ' + Math.round(chapterFraction() * 100) + '%';
  }

  /* 지금 화면 위치의 장을 제목·진행률에 반영하고, 넘어선 장을 기록한다 */
  function updateChapterUI() {
    if (!R.id) return;
    const ci = R.mode === 'page' ? chapterAtPage(R.page) : chapterAtScroll();
    if (ci != null) R.ci = ci;
    const total = R.total || (R.chapters && R.chapters.length) || 1;
    const ch = (R.chapters && R.chapters[R.ci]) || {};
    const title = ch.t || ((R.titles && R.titles[R.ci]) || ('제 ' + (R.ci + 1) + '장'));
    $('#rdChapter').textContent = title;
    const unit = (R.meta && R.meta.pdf) ? '쪽' : '장';
    $('#rdChapInfo').textContent = (total > 1 ? (R.ci + 1) + '/' + total + unit : '한 편의 글')
      + ((R.meta && R.meta.author) ? ' · ' + (R.meta.author_ko || R.meta.author) : '');
    updateBookmarkIcon();
    if (R.counted == null) R.counted = R.ci;
    else if (R.ci > R.counted) {
      const rec = todayRec();
      rec.chapters = (rec.chapters || 0) + (R.ci - R.counted);
      store.set(KEY.day(todayKey()), rec);
      R.counted = R.ci;
    }
  }

  let saveTimer = null;
  function savePosSoon() { savePos(); }
  function savePos() {
    if (!R.id) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const prev = getProg(R.id) || {};
      const a = currentAnchor();
      setProg(R.id, {
        ch: R.ci, page: R.mode === 'page' ? R.page : 0,
        c: a ? a.c : (prev.c != null ? prev.c : R.ci),
        para: a ? a.p : (prev.para == null ? null : prev.para),
        off: a ? a.off : 0,
        pct: overallPct(), ts: Date.now(),
        total: R.total || (R.chapters && R.chapters.length) || 1,
      });
      if (prev.pct === undefined) renderShelf();
    }, 400);
  }

  function setChrome(on) {
    R.chrome = on;
    $('#rdTop').classList.toggle('hide', !on);
    $('#rdBot').classList.toggle('hide', !on);
    const fl = $('#rdFloatBack');
    if (fl) fl.classList.toggle('hidden', !!on);
    if (!on) { clearSel(); }
  }
  function toggleChrome() { setChrome(!R.chrome); }

  /* ---------------------------------------------------------------- selection & annotations */
  function selectPara(pNode) {
    clearSel();
    R.sel = pNode;
    pNode.classList.add('sel');
    const bar = $('#selBar');
    bar.classList.remove('hidden');
    bar.dataset.idx = pNode.dataset.p;
    $('#rdBot').classList.add('hide');
  }
  function clearSel() {
    if (R.sel) R.sel.classList.remove('sel');
    R.sel = null;
    $('#selBar').classList.add('hidden');
    if (R.chrome) $('#rdBot').classList.remove('hide');
  }

  function selChapter(node) {
    const c = node && node.dataset && node.dataset.c != null ? parseInt(node.dataset.c, 10) : NaN;
    return isNaN(c) ? (R.ci || 0) : c;
  }

  /* 주석(형광펜·메모)을 다시 그리지 않고 그 자리에서만 갱신한다 (읽던 자리 유지) */
  function refreshAnnotations() {
    $$('.para[data-c]', rdInner).forEach(p => {
      const c = parseInt(p.dataset.c, 10);
      const pi = parseInt(p.dataset.p, 10);
      if (isNaN(c) || isNaN(pi)) return;
      p.classList.remove('hl-yellow', 'hl-pink', 'hl-green', 'hl-blue');
      const a = annoFor(c, pi);
      if (a && a.type === 'hl' && a.color) p.classList.add('hl-' + a.color);
      let dot = p.querySelector('.note-dot');
      if (a && a.note) {
        if (!dot) { dot = el('span', 'note-dot', '✎'); p.appendChild(dot); }
        dot.title = a.note;
      } else if (dot) {
        dot.parentNode.removeChild(dot);
      }
    });
  }

  function setHighlight(color) {
    if (!R.sel) return;
    const pi = parseInt(R.sel.dataset.p, 10);
    const ci = selChapter(R.sel);
    const existing = annoFor(ci, pi);
    const keepNote = existing && existing.note ? existing.note : '';
    const quote = R.sel.textContent.slice(0, 90);
    R.annos = R.annos.filter(a => !(a.c === ci && a.p === pi));
    const same = existing && existing.color === color;
    if (!same) {
      R.annos.push({ type: 'hl', color: color, c: ci, p: pi, ts: Date.now(), quote: quote, note: keepNote });
      R.sel.classList.remove('hl-yellow', 'hl-pink', 'hl-green', 'hl-blue');
      R.sel.classList.add('hl-' + color);
      toast(keepNote ? '형광펜을 바꿨습니다 (메모 유지)' : '형광펜을 남겼습니다');
    } else if (keepNote) {
      R.annos.push({ type: 'hl', color: color, c: ci, p: pi, ts: Date.now(), quote: quote, note: keepNote });
      R.sel.classList.remove('hl-yellow', 'hl-pink', 'hl-green', 'hl-blue');
      toast('형광펜은 지우고 메모만 남겼습니다');
    } else {
      R.sel.classList.remove('hl-yellow', 'hl-pink', 'hl-green', 'hl-blue');
      toast('형광펜을 지웠습니다');
    }
    setAnno(R.id, R.annos);
    clearSel();
    if (keepNote) refreshAnnotations();
  }

  function addNote() {
    if (!R.sel) return;
    const pi = parseInt(R.sel.dataset.p, 10);
    const ci = selChapter(R.sel);
    const existing = annoFor(ci, pi);
    const body = el('div');
    body.appendChild(el('p', 'dict-note', R.sel.textContent.slice(0, 120)));
    const ta = el('textarea', 'review');
    ta.placeholder = '이 문장에 남길 생각을 적어 보세요.';
    ta.value = (existing && existing.note) || '';
    body.appendChild(ta);
    const save = el('button', 'btn', '메모 저장');
    save.onclick = () => {
      const txt = ta.value.trim();
      R.annos = R.annos.filter(a => !(a.c === ci && a.p === pi));
      if (txt) {
        R.annos.push({
          type: 'hl', color: (existing && existing.color) || 'yellow', c: ci, p: pi,
          ts: Date.now(), quote: R.sel.textContent.slice(0, 90), note: txt,
        });
      } else if (existing && existing.color) {
        R.annos.push({ type: 'hl', color: existing.color, c: ci, p: pi, ts: Date.now(), quote: existing.quote, note: '' });
      }
      setAnno(R.id, R.annos);
      closeSheet();
      refreshAnnotations();
      toast(txt ? '메모를 남겼습니다' : '메모를 지웠습니다');
    };
    body.appendChild(save);
    openSheet('메모 쓰기', body, {
      after: () => { ta.focus(); ta.style.height = '110px'; },
    });
  }

  /* 책갈피는 '장 + 문단' 자리로 남긴다 — 글자 크기가 바뀌어도 같은 자리로 돌아온다 */
  function bmSpotOn() {
    const a = currentAnchor();
    if (!a) return null;
    return { c: a.c, p: a.p, off: a.off || 0 };
  }
  function toggleBookmark() {
    const inChapter = R.annos.filter(a => a.type === 'bm' && a.c === R.ci);
    if (inChapter.length) {
      R.annos = R.annos.filter(a => !(a.type === 'bm' && a.c === R.ci));
      toast('책갈피를 지웠습니다');
    } else {
      const spot = bmSpotOn();
      const ci = spot ? spot.c : R.ci;
      R.annos.push({
        type: 'bm', c: ci, page: R.mode === 'page' ? R.page : 0, ts: Date.now(),
        p: spot ? spot.p : 0, off: spot ? spot.off : 0,
        quote: (R.chapters[ci] && R.chapters[ci].t) || '',
      });
      toast('책갈피를 꽂았습니다');
    }
    setAnno(R.id, R.annos);
    updateBookmarkIcon();
  }
  function updateBookmarkIcon() {
    const has = R.annos.some(a => a.type === 'bm' && a.c === R.ci);
    $('#rdBookmark').textContent = has ? '🔖' : '🏷️';
    $('#rdBookmark').style.opacity = has ? '1' : '.6';
  }

  /* ---------------------------------------------------------------- TTS */
  /* 전체 낭독 엔진 — 기본은 백엔드 api/tts 가 만들어 주는 MP3 를 <audio> 로 재생한다.
     (안드로이드 웹뷰에서 window.speechSynthesis 가 무음이 되는 문제를 피한다)
     기기의 음성합성은 서버 낭독이 안 될 때만 쓰는 예비 수단.
     문장 조각(≤110자)·문단·장을 넘려 책 끝까지 이어 읽는다. */
  const speech = window.speechSynthesis;
  function ttsVoices() { return speech ? speech.getVoices() : []; }
  function pickVoice(lang) {
    const want = String(lang || '').replace('_', '-').toLowerCase();
    const base = want.split('-')[0];
    const vs = ttsVoices();
    let hit = vs.filter(v => (v.lang || '').replace('_', '-').toLowerCase() === want)[0];
    if (!hit) hit = vs.filter(v => (v.lang || '').replace('_', '-').toLowerCase().indexOf(base) === 0)[0];
    if (!hit) hit = vs.filter(v => new RegExp('^' + base, 'i').test(v.name || ''))[0];
    return hit || null;
  }

  // 긴 문장을 말이 끊기지 않는 크기(기본 110자)로 나눈다. 문장 부호를 우선 존중.
  // (한국어 110자 ≈ MP3 145KB — 백엔드 응답 한도 192KB 안에 들어온다)
  function splitChunks(text, maxLen) {
    const cap = maxLen || 110;
    const src = String(text || '').replace(/\s+/g, ' ').trim();
    if (!src) return [];
    const parts = src.match(/[^.!?。！？…；;]+[.!?。！？…；;]*["'’”」』）)]*/g) || [src];
    const merged = [];
    let cur = '';
    parts.forEach(raw => {
      const p = raw.trim();
      if (!p) return;
      if (cur && cur.length + 1 + p.length > cap) { merged.push(cur); cur = p; }
      else cur = cur ? cur + ' ' + p : p;
    });
    if (cur) merged.push(cur);
    const out = [];
    merged.forEach(c => {
      let rest = c;
      while (rest.length > cap) {
        let cut = rest.lastIndexOf(' ', cap);
        if (cut < Math.floor(cap * 0.6)) cut = cap;      // 공백이 너무 앞이면 그냥 자름
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) out.push(rest);
    });
    return out;
  }

  const TTS = R.tts;
  let ttsToken = 0;
  let ttsWatch = null;

  /* 서버 MP3 낭독 */
  const ttsAudio = new Audio();
  ttsAudio.preload = 'auto';
  let ttsPre = null, ttsPreUrl = '';
  let ttsUseSynth = false;   // api/tts 가 실패한 뒤에는 기기 음성합성으로
  let wordAudio = null;

  const TTS_CODE = { ko: 'ko', en: 'en', ja: 'ja', zh: 'zh-CN', es: 'es' };
  function ttsLangOf() { const l = (R.meta && R.meta.lang) || 'en'; return TTS_CODE[l] || l; }
  function ttsUrl(text, lang) {
    return 'api/tts?lang=' + encodeURIComponent(lang || ttsLangOf()) + '&q=' + encodeURIComponent(String(text || '').slice(0, 120));
  }
  function ttsLabel(text) {
    const t = $('#ttsText');
    if (t) t.textContent = String(text || '').slice(0, 80);
  }
  function ttsShowBar() {
    const bar = $('#ttsBar');
    if (bar) bar.classList.remove('hidden');
    $('#ttsPlay').textContent = TTS.paused ? '▶' : '⏸';
    const tool = $('#rdTtsBtn');
    if (tool) tool.classList.add('on');
  }
  function ttsHideBar() {
    const bar = $('#ttsBar');
    if (bar) bar.classList.add('hidden');
    const tool = $('#rdTtsBtn');
    if (tool) tool.classList.remove('on');
  }
  function ttsProgress() {
    const total = R.total || R.chapters.length || 1;
    const ch = R.chapters[TTS.ci];
    const n = ch ? ch.p.length : 0;
    const unit = (R.meta && R.meta.pdf) ? '쪽' : '장';
    $('#ttsWhere').textContent = (total > 1 ? (TTS.ci + 1) + unit : '본문') +
      ' · ' + Math.max(1, TTS.pi + 1) + '/' + Math.max(1, n) + '문단';
    $('#ttsSpd').textContent = TTS.rate.toFixed(1) + 'x';
  }

  /* 화면에 보이는 첫 문단(이어 읽기 시작 지점) */
  function ttsCurrentPara() {
    if (R.sel && R.sel.dataset && R.sel.dataset.p != null) {
      const k = parseInt(R.sel.dataset.p, 10);
      if (!isNaN(k)) return { c: selChapter(R.sel), p: k };
    }
    const a = currentAnchor();
    return a ? { c: a.c, p: a.p } : { c: R.ci || 0, p: 0 };
  }

  function ttsClearHighlight() { $$('.tts-now').forEach(e => e.classList.remove('tts-now')); }

  /* 읽는 문단을 화면에 보이게 (페이지 자동 넘김 / 스크롤 자동 이동) */
  function ttsReveal(pi) {
    ttsClearHighlight();
    const p = paraNode(TTS.ci, pi);
    if (!p) return;
    p.classList.add('tts-now');
    if (R.mode === 'page') {
      const m = readerMetrics();
      const bodyR = rdBody.getBoundingClientRect();
      const step = (R.cw || 0) + (R.gap || 0);
      if (step <= 0) return;
      const pageX = r => clamp(Math.floor((r.left - bodyR.left - m.padL + 1) / step), 0, R.pages - 1);
      const head = rectAt({ c: TTS.ci, p: pi, off: 0 });
      if (!head) return;
      let page = pageX(head);
      const len = chapterParaText(TTS.ci, pi).length;
      const tail = rectAt({ c: TTS.ci, p: pi, off: Math.max(0, len - 1) }) || head;
      const lastPage = pageX(tail);
      if (page < R.page && lastPage >= R.page) page = R.page;   // 페이지에 걸친 문단은 그대로
      if (page !== R.page) goPage(page, true);
    } else {
      const r = p.getBoundingClientRect();
      const bodyR = rdBody.getBoundingClientRect();
      if (r.top < bodyR.top + 36 || r.bottom > bodyR.bottom - 36) {
        try { p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { rdBody.scrollTop = Math.max(0, p.offsetTop - 80); }
      }
    }
  }

  /* 문단 → 문장 조각 → 다음 문단 → 다음 장 → 책 끝 */
  function ttsPlayChunk() {
    if (!TTS.on || TTS.paused) return;
    const text = TTS.chunks[TTS.si];
    if (!text) { ttsAdvancePara(); return; }
    const myToken = ++ttsToken;
    ttsLabel(text);
    if (ttsUseSynth) { ttsSpeakSynth(text, myToken); return; }

    const url = ttsUrl(text);
    if (ttsAudio.getAttribute('src') !== url) ttsAudio.src = url;
    ttsAudio.playbackRate = TTS.rate;
    ttsAudio.onended = () => { if (myToken === ttsToken) ttsAdvanceChunk(myToken); };
    ttsAudio.onerror = () => {
      if (myToken !== ttsToken || !TTS.on || TTS.paused) return;
      ttsUseSynth = true;                       // 서버 낭독 불가 → 기기 음성으로
      ttsSpeakSynth(text, myToken);
    };
    clearTimeout(ttsWatch);
    ttsWatch = setTimeout(() => {               // 시작이 너무 늦으면 조각을 건너뛰지 않고 음성합성으로
      if (myToken !== ttsToken || !TTS.on || TTS.paused) return;
      if (ttsAudio.currentTime > 0) { ttsArmAudioWatch(myToken); return; }
      ttsUseSynth = true;
      ttsSpeakSynth(text, myToken);
    }, 11000);

    let pr = null;
    try { pr = ttsAudio.play(); } catch (e) { pr = null; }
    if (pr && pr.then) {
      pr.then(() => { if (myToken === ttsToken) ttsArmAudioWatch(myToken); })
        .catch((err) => {
          if (myToken !== ttsToken) return;
          if (err && err.name === 'NotAllowedError') {
            toast('낭독은 화면을 한 번 누른 뒤 시작할 수 있어요');
            R.ttsStop();
            return;
          }
          ttsUseSynth = true;
          ttsSpeakSynth(text, myToken);
        });
    }
    ttsPrefetch();
  }

  /* 재생이 멈춰 있는지 감시 (멈추면 다음 조각으로) */
  function ttsArmAudioWatch(myToken) {
    clearTimeout(ttsWatch);
    let last = -1, stalls = 0;
    const tick = () => {
      if (myToken !== ttsToken || !TTS.on || TTS.paused) return;
      if (ttsAudio.ended) { ttsAdvanceChunk(myToken); return; }
      const t = ttsAudio.currentTime;
      if (t > last + 0.01) { last = t; stalls = 0; } else { stalls++; }
      if (stalls >= 3) { ttsAdvanceChunk(myToken); return; }
      ttsWatch = setTimeout(tick, 2000);
    };
    ttsWatch = setTimeout(tick, 3000);
  }

  /* 다음 조각을 미리 받아 두어 문장 사이 끊김을 줄인다 */
  function ttsPrefetch() {
    if (ttsUseSynth) return;
    const next = TTS.chunks[TTS.si + 1];
    if (!next) return;
    const url = ttsUrl(next);
    if (ttsPreUrl === url) return;
    const a = new Audio();
    a.preload = 'auto';
    a.src = url;
    ttsPre = a; ttsPreUrl = url;
    try { a.load(); } catch (e) {}
  }

  /* 서버 낭독이 안 될 때만: 기기 음성합성 */
  function ttsSpeakSynth(text, myToken) {
    if (!speech) { toast('낭독을 재생하지 못했습니다'); R.ttsStop(); return; }
    let u;
    try { u = new SpeechSynthesisUtterance(text); } catch (e) {
      toast('이 기기에서는 낭독을 지원하지 않습니다');
      R.ttsStop();
      return;
    }
    u.lang = TTS_LANG[(R.meta && R.meta.lang) || 'en'] || 'en-US';
    u.rate = TTS.rate;
    u.pitch = 1;
    const v = pickVoice(u.lang);
    if (v) u.voice = v;
    u.onend = () => ttsAdvanceChunk(myToken);
    u.onerror = () => { if (myToken === ttsToken && TTS.on && !TTS.paused) ttsAdvanceChunk(myToken); };
    clearTimeout(ttsWatch);
    ttsWatch = setTimeout(() => {
      if (myToken === ttsToken && TTS.on && !TTS.paused) ttsAdvanceChunk(myToken);
    }, Math.max(6000, (text.length || 0) * 150 + 2500));
    try { speech.speak(u); } catch (e) { R.ttsStop(); }
  }

  function ttsAdvanceChunk(myToken) {
    if (!TTS.on || TTS.paused || myToken !== ttsToken) return;
    ttsToken++;
    clearTimeout(ttsWatch);
    TTS.si++;
    if (!TTS.chunks || TTS.si >= TTS.chunks.length) ttsAdvancePara();
    else ttsPlayChunk();
  }

  function ttsClearAudio() {
    clearTimeout(ttsWatch);
    try { ttsAudio.onended = null; ttsAudio.onerror = null; ttsAudio.pause(); } catch (e) {}
    try { ttsAudio.removeAttribute('src'); ttsAudio.load(); } catch (e) {}
    ttsPre = null; ttsPreUrl = '';
  }

  async function ttsAdvancePara() {
    if (!TTS.on) return;
    const ch = R.chapters[TTS.ci];
    const pi = TTS.pi + 1;
    if (!ch || pi >= ch.p.length) { ttsNextChapter(); return; }
    TTS.pi = pi;
    TTS.si = 0;
    TTS.chunks = splitChunks(ch.p[pi], 110);
    if (!TTS.chunks.length) { ttsAdvancePara(); return; }
    ttsProgress();
    ttsReveal(pi);
    ttsPlayChunk();
  }

  /* 낭독·점프가 가리키는 장을 화면 흐름에 올려 둔다 */
  async function ensureRendered(ci) {
    if (document.getElementById('ch-' + ci)) return true;
    if (!R.chapters[ci]) {
      try { await loadChapter(ci); } catch (e) { return false; }
    }
    if (R.windowed && ci === R.end + 1) return await appendNext();
    await gotoChapter(ci);
    return !!document.getElementById('ch-' + ci);
  }

  async function ttsNextChapter() {
    if (!TTS.on) return;
    const total = R.total || R.chapters.length || 1;
    let next = TTS.ci + 1;
    while (next < total) {
      if (!R.chapters[next]) {
        toast('다음 장을 불러오는 중…');
        try { await loadChapter(next); }
        catch (e) { toast('다음 장을 불러오지 못해 낭독을 멈춥니다'); R.ttsStop(); return; }
      }
      const c = R.chapters[next];
      if (!TTS.on) return;
      if (c && c.p && c.p.length) break;
      next++;
    }
    if (next >= total) { toast('책의 끝까지 다 읽었습니다'); R.ttsStop(); return; }
    TTS.ci = next; TTS.pi = -1; TTS.si = 0; TTS.chunks = [];
    try { await ensureRendered(next); } catch (e) { reportError(e); R.ttsStop(); return; }
    await new Promise(r => setTimeout(r, 90));
    if (!TTS.on) return;
    ttsAdvancePara();
  }

  /* from 이 시작 문단. 지정하지 않으면 지금 화면의 첫 문단부터 책 끝까지. */
  R.ttsStart = function (fromPara, fromChapter) {
    if (!R.chapters.length) { toast('본문이 없습니다'); return; }
    ttsClearAudio();
    ttsToken++;
    try { if (speech) speech.cancel(); } catch (e) {}
    const spot = ttsCurrentPara();
    const ci = (fromChapter == null) ? spot.c : fromChapter;
    const para = (fromPara == null) ? spot.p : fromPara;
    TTS.on = true; TTS.paused = false;
    TTS.ci = ci; TTS.pi = Math.max(-1, (para || 0) - 1);
    TTS.si = 0; TTS.chunks = [];
    ttsShowBar();
    ttsProgress();
    ttsLabel('읽는 중…');
    if (!R.chapters[ci] || !document.getElementById('ch-' + ci)) {
      // 아직 흐름에 없는 장이면 불러온 뒤 그 문단부터 시작
      ensureRendered(ci).then(ok => {
        if (!TTS.on) return;
        if (!ok) { toast('이 장을 불러오지 못해 낭독을 시작할 수 없습니다'); R.ttsStop(); return; }
        R.ci = ci;
        ttsAdvancePara();
      }).catch(() => { toast('이 장을 불러오지 못해 낭독을 시작할 수 없습니다'); R.ttsStop(); });
      return;
    }
    R.ci = ci;
    ttsAdvancePara();
  };

  R.ttsStop = function () {
    const wasOn = TTS.on;
    TTS.on = false; TTS.paused = false;
    TTS.pi = -1; TTS.si = 0; TTS.chunks = [];
    ttsToken++;
    ttsClearAudio();
    try { if (speech) speech.cancel(); } catch (e) {}
    ttsHideBar();
    ttsClearHighlight();
    if (wasOn) { /* 자리 저장은 유지 */ }
  };

  function ttsTogglePause() {
    if (!TTS.on) { R.ttsStart(); return; }
    if (!TTS.paused) {
      TTS.paused = true;
      clearTimeout(ttsWatch);
      if (ttsUseSynth) { try { speech.cancel(); } catch (e) {} }
      else { try { ttsAudio.pause(); } catch (e) {} }
      $('#ttsPlay').textContent = '▶';
      ttsLabel('일시정지 · ▶ 를 누르면 이어 읽습니다');
    } else {
      TTS.paused = false;
      $('#ttsPlay').textContent = '⏸';
      if (!ttsUseSynth && ttsAudio.getAttribute('src') && ttsAudio.currentTime > 0 && !ttsAudio.ended) {
        const myToken = ttsToken;
        if (TTS.chunks && TTS.chunks[TTS.si]) ttsLabel(TTS.chunks[TTS.si]);
        const pr = ttsAudio.play();
        if (pr && pr.then) pr.then(() => { if (myToken === ttsToken) ttsArmAudioWatch(myToken); }).catch(() => ttsPlayChunk());
        else ttsArmAudioWatch(myToken);
      } else {
        ttsPlayChunk();
      }
    }
  }

  async function ttsJump(delta) {
    if (!TTS.on) { R.ttsStart(); return; }
    TTS.paused = false;
    $('#ttsPlay').textContent = '⏸';
    ttsToken++;
    ttsClearAudio();
    try { if (speech) speech.cancel(); } catch (e) {}
    if (delta > 0) {
      ttsAdvancePara();
      return;
    }
    let ci = TTS.ci;
    let target = TTS.pi - 1;
    while (target < 0 && ci > 0) {
      ci--;
      if (!R.chapters[ci]) {
        try { await loadChapter(ci); } catch (e) { break; }
      }
      const c = R.chapters[ci];
      target = c && c.p.length ? c.p.length - 1 : -1;
    }
    if (target < 0) target = 0;
    if (ci !== TTS.ci) {
      TTS.ci = ci; TTS.pi = -1; TTS.si = 0; TTS.chunks = [];
      try { await ensureRendered(ci); } catch (e) { reportError(e); }
      await new Promise(r => setTimeout(r, 70));
      if (!TTS.on) return;
    }
    TTS.pi = target - 1;
    TTS.si = 0; TTS.chunks = [];
    ttsAdvancePara();
  }

  function ttsStepRate() {
    const rates = [0.8, 1.0, 1.2, 1.5];
    const i = rates.indexOf(TTS.rate);
    TTS.rate = rates[(i + 1) % rates.length];
    ttsProgress();
    if (!ttsUseSynth) ttsAudio.playbackRate = TTS.rate;   // 재생 중이면 바로 반영
    if (TTS.on && !TTS.paused && ttsUseSynth) {
      const myToken = ++ttsToken;
      try { speech.cancel(); } catch (e) {}
      ttsSpeakSynth(TTS.chunks[TTS.si] || '', myToken);
    }
  }

  /* 사전 단어 발음 듣기 — api/tts MP3 우선, 안 되면 기기 음성 */
  function speakWord(word, lang) {
    const text = String(word || '').trim();
    if (!text) return;
    if (TTS.on && !TTS.paused) ttsTogglePause();
    if (wordAudio) { try { wordAudio.pause(); } catch (e) {} }
    const code = TTS_CODE[lang] || lang || 'en';
    const a = new Audio(ttsUrl(text, code));
    a.playbackRate = 0.9;
    wordAudio = a;
    a.onerror = () => synthSpeakWord(text, lang);
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => synthSpeakWord(text, lang));
  }

  function synthSpeakWord(text, lang) {
    if (!speech) { toast('이 기기에서는 발음을 들려줄 수 없습니다'); return; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = TTS_LANG[lang] || 'en-US';
      u.rate = 0.9;
      const v = pickVoice(u.lang);
      if (v) u.voice = v;
      speech.cancel();
      speech.speak(u);
    } catch (e) { toast('발음을 재생하지 못했습니다'); }
  }

  function highlightTts() { if (TTS.on && TTS.pi >= 0) ttsReveal(TTS.pi); }


  /* ---------------------------------------------------------------- tap router */
  let touch = null;
  let longPress = null;
  function cancelLongPress() {
    if (longPress && longPress.timer) clearTimeout(longPress.timer);
    longPress = null;
  }
  function startLongPress(e) {
    cancelLongPress();
    if (!tapDictOn()) return;
    const pt = e.touches && e.touches[0];
    if (!pt) return;
    const x = pt.clientX, y = pt.clientY;
    longPress = {
      x: x, y: y, fired: false,
      timer: setTimeout(() => {
        if (!longPress) return;
        const target = document.elementFromPoint(x, y);
        const para = target && target.closest ? target.closest('.para') : null;
        if (!para) return;
        longPress.fired = true;
        if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
        setChrome(true);
        selectPara(para);
        toast('문단을 골랐습니다 · 색으로 표시하거나 메모를 남기세요', 2600);
      }, 520),
    };
  }
  rdBody.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { cancelLongPress(); return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    startLongPress(e);
  }, { passive: true });
  rdBody.addEventListener('touchmove', (e) => {
    if (!longPress) return;
    const pt = e.touches && e.touches[0];
    if (!pt) return;
    if (Math.abs(pt.clientX - longPress.x) > 10 || Math.abs(pt.clientY - longPress.y) > 10) cancelLongPress();
  }, { passive: true });
  rdBody.addEventListener('touchcancel', cancelLongPress, { passive: true });
  rdBody.addEventListener('touchend', (e) => {
    const fired = longPress && longPress.fired;
    cancelLongPress();
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    const dt = Date.now() - touch.t;
    touch = null;
    if (fired) return;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 700) {
      if (dx < 0) nextPage(); else prevPage();
      return;
    }
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 400) onPaperTap(t.clientX, t.clientY, e.target);
  }, { passive: true });

  rdBody.addEventListener('click', (e) => {
    if (e.detail === 0) return;
    if (window.matchMedia('(pointer:fine)').matches) onPaperTap(e.clientX, e.clientY, e.target);
  });

  rdBody.addEventListener('dblclick', (e) => {
    const para = e.target && e.target.closest ? e.target.closest('.para') : null;
    if (!para) return;
    e.preventDefault();
    selectPara(para);
  });

  function hasTextSelection() {
    const s = window.getSelection();
    return s && s.toString().trim().length > 0;
  }

  function onPaperTap(x, y, target) {
    if (hasTextSelection() && R.sel == null) return;
    const para = target && target.closest ? target.closest('.para') : null;
    if (R.sel) {
      if (para === R.sel) { clearSel(); return; }
      clearSel();
      return;
    }
    // any tap while the bars are hidden brings them back — never a dead end
    if (!R.chrome) { setChrome(true); return; }
    const rect = rdBody.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const relX = x - rect.left;
    R.tapped = true;
    if (R.mode === 'page') {
      if (relX < w * 0.14) { prevPage(); return; }
      if (relX > w * 0.86) { nextPage(); return; }
    }
    // 단어를 직접 콕 집어 누르면 바로 사전이 열린다 (기본 켜짐 · 설정에서 끌 수 있음)
    if (tapDictOn()) {
      const w2 = wordAtPoint(x, y);
      if (w2) { hideWordBar(); clearTextSelection(); openDict(w2); return; }
    }
    if (para) { selectPara(para); return; }
    setChrome(false);
  }

  function tapDictOn() { return S.tapDict !== false; }

  function clearTextSelection() {
    try { const s = window.getSelection(); if (s) s.removeAllRanges(); } catch (e) {}
  }

  /* 누른 자리의 단어를 찾는다: 캐럿 위치 → 문단 텍스트 → 단어 */
  function wordAtPoint(x, y) {
    let node = null, offset = 0;
    try {
      if (document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(x, y);
        if (r) { node = r.startContainer; offset = r.startOffset; }
      } else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(x, y);
        if (pos) { node = pos.offsetNode; offset = pos.offset; }
      }
    } catch (e) { return null; }
    if (!node || node.nodeType !== 3) return null;
    const host = node.parentElement;
    const para = host && host.closest ? host.closest('.para') : null;
    if (!para) return null;
    const text = node.textContent || '';
    if (!text) return null;
    const isHan = ch => /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/.test(ch || '');
    const isWord = ch => /[0-9A-Za-z\u00c0-\u024f\uac00-\ud7a3'\u2019\-]/.test(ch || '');
    let i = Math.min(Math.max(offset, 0), text.length - 1);
    if (!isWord(text[i]) && !isHan(text[i])) {
      if (i > 0 && (isWord(text[i - 1]) || isHan(text[i - 1]))) i--;
      else return null;
    }
    if (isHan(text[i])) {
      let s = i, e = i;
      while (s > 0 && isHan(text[s - 1])) s--;
      while (e < text.length - 1 && isHan(text[e + 1])) e++;
      if (e - s <= 3) return text.slice(s, e + 1).trim() || null;
      // 띄어쓰기가 없는 긴 문장: 누른 글자부터, 다음 글자까지 한자면 두 글자
      const HAN = /[\u3400-\u4dbf\u4e00-\u9fff]/;
      let end = i;
      if (HAN.test(text[i]) && HAN.test(text[i + 1] || '')) end = i + 1;
      return text.slice(i, end + 1).trim() || null;
    }
    let s = i, e = i;
    while (s > 0 && isWord(text[s - 1])) s--;
    while (e < text.length - 1 && isWord(text[e + 1])) e++;
    const w = text.slice(s, e + 1).replace(/^[\u2018\u2019'\-]+|[\u2018\u2019'\-]+$/g, '');
    return w.length >= 1 ? w : null;
  }

  /* word selection → dictionary */
  document.addEventListener('selectionchange', () => {
    const s = window.getSelection();
    const txt = s ? s.toString().trim() : '';
    if (txt && txt.length < 60 && $('#vReader').classList.contains('hidden') === false) {
      // show dictionary shortcut after the selection settles
      clearTimeout(window.__selT);
      window.__selT = setTimeout(() => {
        if (!hasTextSelection()) return;
        showWordBar(txt);
      }, 420);
    } else {
      hideWordBar();
    }
  });

  let wordBar = null;
  function showWordBar(word) {
    if (!wordBar) {
      wordBar = el('div', 'sel-bar');
      wordBar.style.cursor = 'pointer';
      const label = el('div', 'tt');
      const b = el('b', null, '📖 ‘' + word.slice(0, 18) + '’ 사전 보기');
      b.style.cssText = 'font-size:12.5px;flex:1;color:var(--accent)';
      wordBar.appendChild(b);
      const close = el('button', 'act close', '✕');
      close.onclick = (e) => { e.stopPropagation(); hideWordBar(); };
      wordBar.appendChild(close);
      wordBar.onclick = () => { openDict(word); hideWordBar(); };
      $('#vReader').appendChild(wordBar);
    }
    wordBar.querySelector('b').textContent = '📖 ‘' + word.slice(0, 18) + '’ 사전 보기';
    wordBar.classList.remove('hidden');
    wordBar.dataset.word = word;
  }
  function hideWordBar() { if (wordBar) wordBar.classList.add('hidden'); }

  /* ---------------------------------------------------------------- reader buttons */
  $('#rdPrev').onclick = () => prevPage();
  $('#rdNext').onclick = () => nextPage();
  $('#rdBack').onclick = () => { leaveReader(); };
  $('#rdFloatBack').onclick = (e) => { e.stopPropagation(); leaveReader(); };
  $('#rdDictTop').onclick = () => openDict('');
  $('#rdDictBtn').onclick = () => openDict('');
  $('#rdTocBtn').onclick = () => openToc();
  // 상단의 책 제목·장 이름을 눌러도 목차가 열린다
  const rdTitlesEl = $('.rd-titles');
  if (rdTitlesEl) { rdTitlesEl.style.cursor = 'pointer'; rdTitlesEl.onclick = () => openToc(); }
  $('#rdSettingsBtn').onclick = () => openSettingsSheet();
  $('#rdTtsBtn').onclick = () => {
    if (TTS.on) { ttsTogglePause(); return; }
    R.ttsStart();          // 지금 화면 첫 문단부터 책 끝까지
  };
  $('#rdBookmark').onclick = () => toggleBookmark();
  $('#rdMore').onclick = () => openReaderMenu();
  $('#ttsPlay').onclick = () => ttsTogglePause();
  $('#ttsPrev').onclick = () => ttsJump(-1);
  $('#ttsNext').onclick = () => ttsJump(1);
  $('#ttsStop').onclick = () => R.ttsStop();
  $('#ttsSpd').onclick = () => ttsStepRate();

  $$('#selBar [data-hl]').forEach(b => {
    b.onclick = () => setHighlight(b.dataset.hl);
  });
  $$('#selBar [data-pact]').forEach(b => {
    b.onclick = () => {
      const act = b.dataset.pact;
      if (act === 'close') { clearSel(); return; }
      if (act === 'note') { addNote(); return; }
      if (act === 'dict') {
        openDict('', R.sel);
        return;
      }
      if (act === 'tts') {
        const idx = R.sel ? parseInt(R.sel.dataset.p, 10) : 0;
        clearSel();
        R.ttsStart(idx);
      }
    };
  });

  function guessWord(pNode) {
    const sel = window.getSelection();
    if (sel && sel.toString().trim()) return sel.toString().trim().split(/\s+/)[0];
    const t = (pNode ? pNode.textContent : '').trim();
    const lang = (R.meta && R.meta.lang) || 'en';
    if ((lang === 'zh' || lang === 'ja') && !/\s/.test(t)) {
      const m = t.match(/[\u4e00-\u9fff\u3040-\u30ff]{1,4}/);
      return m ? m[0] : t.slice(0, 4);
    }
    const words = t.split(/\s+/).filter(w => w.length > 1 && /[A-Za-z가-힣\u4e00-\u9fff\u3040-\u30ffáéíóúñü]/.test(w));
    return words[0] || t.slice(0, 12);
  }

  function leaveReader() {
    R.ttsStop();
    savePos();
    flushReading();
    showView('shelf');
    renderShelf();
  }

  function openReaderMenu() {
    const body = el('div', 'row-list');
    const cur = findBookAny(R.id) || { meta: R.meta, kind: 'builtin' };
    const builtin = !R.meta.upload && !R.meta.remote;
    const rows = [
      { ico: '←', t: '서재로 돌아가기', s: '읽던 자리는 그대로 저장됩니다', fn: () => leaveReader() },
      { ico: '☰', t: '목차', s: (R.total || R.chapters.length) + '개 장', fn: () => openToc() },
      { ico: '📖', t: '단어 사전', s: '지금 문단 단어를 눌러 뜻 보기', fn: () => openDict('') },
      { ico: '🎨', t: '읽기 설정', s: '테마 · 글자 · 보기 방식', fn: () => openSettingsSheet() },
      { ico: '🔖', t: '책갈피 · 하이라이트', s: '남긴 기록 모아 보기', fn: () => openNotesSheet(R.id) },
      { ico: '🎧', t: '본문 듣기 (책 끝까지)', s: '지금 위치부터 이어서 끝까지 읽어 줍니다', fn: () => R.ttsStart() },
      { ico: '🙈', t: '위아래 메뉴 숨기기', s: '본문에만 집중하기', fn: () => setChrome(false) },
      { ico: R.finished ? '⭐' : '✅', t: R.finished ? '완독 기록 보기' : '완독 기록하기', s: '별점과 감상평 남기기', fn: () => showFinishSheet(R.id, R.finished) },
      {
        ico: '🗑', t: builtin ? '이 책 서재에서 숨기기' : '이 책 서재에서 삭제',
        s: builtin ? '설정에서 언제든 복원할 수 있습니다' : '본문과 읽기 기록이 함께 지워집니다',
        fn: () => {
          const id = R.id;
          const book = cur.kind ? cur : { meta: R.meta, kind: builtin ? 'builtin' : 'upload' };
          if (!book.kind) book.kind = builtin ? 'builtin' : 'upload';
          askRemove(book, () => { if (!findBook(id)) leaveReader(); });
        }
      },
    ];
    rows.forEach(r => {
      const row = el('button', 'row');
      row.appendChild(el('div', 'ico', r.ico));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, r.t));
      tx.appendChild(el('span', null, r.s));
      row.appendChild(tx);
      row.appendChild(el('div', 'chev', '›'));
      row.onclick = () => { closeSheet(); setTimeout(r.fn, 150); };
      body.appendChild(row);
    });
    openSheet(R.meta.title_ko || R.meta.title, body);
  }

  /* ---------------------------------------------------------------- TOC */
  function openToc() {
    const body = el('div', 'row-list');
    const n = R.total || R.chapters.length;
    if (n > 200) {
      const box = el('div', 'search-box');
      box.style.padding = '0 0 8px';
      const inp = el('input');
      inp.type = 'number';
      inp.min = '1'; inp.max = String(n);
      inp.placeholder = '장 번호 (1~' + n + ')';
      const go = el('button', null, '이동');
      const jump = () => {
        const k = parseInt(inp.value, 10);
        if (!k || k < 1 || k > n) { toast('1~' + n + ' 사이 번호를 넣어 주세요'); return; }
        closeSheet();
        setTimeout(() => renderChapterSafe(k - 1), 140);
      };
      go.onclick = jump;
      inp.onkeydown = (e) => { if (e.key === 'Enter') jump(); };
      box.appendChild(inp); box.appendChild(go);
      body.appendChild(box);
    }
    for (let i = 0; i < n; i++) {
      const c = R.chapters[i];
      const title = (c && c.t) || (R.titles && R.titles[i]) || ('제 ' + (i + 1) + '장');
      const row = el('button', 'row');
      if (i === R.ci) row.style.background = 'rgba(34,96,79,.08)';
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, title));
      tx.appendChild(el('span', null, c ? (c.p.length + '문단 · ' + c.p.reduce((a, p) => a + p.length, 0) + '자') : '눌러서 불러오기'));
      row.appendChild(tx);
      if (i === R.ci) row.appendChild(el('div', 'chev', '읽는 중'));
      row.onclick = () => { closeSheet(); setTimeout(() => renderChapterSafe(i), 140); };
      body.appendChild(row);
    }
    openSheet('목차', body);
  }

  /* ---------------------------------------------------------------- notes sheet */
  function openNotesSheet(id) {
    const annos = getAnno(id);
    const body = el('div');
    const bm = annos.filter(a => a.type === 'bm');
    const hls = annos.filter(a => a.type === 'hl');
    if (!annos.length) {
      body.appendChild(el('div', 'empty', '아직 남긴 기록이 없습니다.\n본문을 눌러 형광펜·메모를 남겨 보세요.'));
      openSheet('책갈피 · 하이라이트', body);
      return;
    }
    if (bm.length) {
      const t = el('h4', null, '책갈피 ' + bm.length);
      t.style.cssText = 'font-size:12px;color:var(--ui-sub);margin:4px 0 6px';
      body.appendChild(t);
      bm.sort((a, b) => a.c - b.c).forEach(a => {
        const row = el('button', 'row');
        row.appendChild(el('div', 'ico', '🔖'));
        const tx = el('div', 'txt');
        const bn = (R.chapters[a.c] && R.chapters[a.c].t) || ('제 ' + (a.c + 1) + '장');
        tx.appendChild(el('b', null, bn));
        tx.appendChild(el('span', null, a.quote || ''));
        row.appendChild(tx);
        row.onclick = () => { closeSheet(); setTimeout(() => jumpTo(a), 150); };
        body.appendChild(row);
      });
    }
    if (hls.length) {
      const t = el('h4', null, '하이라이트 · 메모 ' + hls.length);
      t.style.cssText = 'font-size:12px;color:var(--ui-sub);margin:14px 0 6px';
      body.appendChild(t);
      hls.forEach(a => {
        const row = el('button', 'row');
        const sw = el('div', 'ico');
        sw.style.cssText = 'width:14px;height:24px;border-radius:4px;background:var(--hl-' + a.color + ')';
        row.appendChild(sw);
        const tx = el('div', 'txt');
        tx.appendChild(el('b', null, a.note ? '메모 · ' + a.quote.slice(0, 26) : a.quote.slice(0, 34)));
        tx.appendChild(el('span', null, a.note || ((R.chapters[a.c] && R.chapters[a.c].t) || ('제 ' + (a.c + 1) + '장'))));
        row.appendChild(tx);
        row.onclick = () => { closeSheet(); setTimeout(() => jumpTo(a), 150); };
        body.appendChild(row);
      });
    }
    openSheet('책갈피 · 하이라이트', body);
  }

  /* 책갈피·하이라이트·메모가 남긴 '장 + 문단' 자리로 간다 */
  function jumpTo(a) {
    if (!R.id) return;
    const pi = (a.p != null ? a.p : (a.para != null ? a.para : 0));
    const anchor = { c: a.c, p: pi, off: a.off || 0 };
    if (R.windowed && (a.c < R.start || a.c > R.end)) {
      gotoChapter(a.c).then(() => {
        if (R.mode === 'page') goPage(pageOfAnchor(anchor), false);
        else scrollToAnchor(anchor);
        updateProgressUI(); updateChapterUI();
      });
    } else if (document.getElementById('ch-' + a.c)) {
      if (R.mode === 'page') goPage(pageOfAnchor(anchor), false);
      else scrollToAnchor(anchor);
      updateProgressUI(); updateChapterUI(); savePos();
    } else {
      renderChapterSafe(a.c);
    }
    closeSheet();
  }

  /* ---------------------------------------------------------------- finish sheet */
  function showFinishSheet(id, readOnly) {
    const b = findBook(id);
    if (!b) { toast('서재에서 찾을 수 없는 책입니다'); return; }
    const fin = getFin(id) || { stars: 0, review: '', date: todayKey() };
    const body = el('div');
    const info = el('div');
    info.style.cssText = 'display:flex;gap:12px;align-items:center;margin-bottom:6px';
    const cv = coverNode(b.meta);
    cv.style.cssText += 'width:52px;height:74px;flex:0 0 52px';
    const tx = el('div');
    tx.appendChild(el('h3', null, b.meta.title_ko || b.meta.title));
    tx.style.fontFamily = 'var(--serif)';
    tx.appendChild(el('p', null, b.meta.author_ko || b.meta.author || ''));
    info.appendChild(cv);
    info.appendChild(tx);
    body.appendChild(info);

    const rate = el('div', 'rate');
    let stars = fin.stars || 0;
    for (let i = 1; i <= 5; i++) {
      const s = el('span', i <= stars ? 'on' : '', '★');
      s.onclick = () => {
        stars = i;
        $$('.rate span', body).forEach((n, ix) => n.classList.toggle('on', ix < stars));
      };
      rate.appendChild(s);
    }
    body.appendChild(el('label', null, '별점')).style.cssText = 'font-size:11.5px;color:var(--ui-sub);font-weight:700;display:block;margin-top:12px';
    body.appendChild(rate);

    const ta = el('textarea', 'review');
    ta.placeholder = '가장 인상 깊었던 문장, 이 책이 남긴 생각…';
    ta.value = fin.review || '';
    ta.style.marginTop = '10px';
    body.appendChild(ta);

    if (!readOnly) {
      const save = el('button', 'btn', '완독 기록장에 남기기');
      save.onclick = () => {
        const rec = {
          stars: stars, review: ta.value.trim(), date: fin.date || todayKey(),
          ts: Date.now(), meta: {
            id: b.meta.id, title: b.meta.title, title_ko: b.meta.title_ko, author: b.meta.author,
            author_ko: b.meta.author_ko, lang: b.meta.lang, chars: b.meta.chars,
          },
          highlights: getAnno(id).filter(a => a.type === 'hl').slice(0, 30),
          readSec: (todayRec().sec || 0),
        };
        store.set(KEY.fin(id), rec);
        setProg(id, Object.assign({}, getProg(id) || {}, { pct: 100, ch: (R.total || R.chapters.length) - 1, page: 0, ts: Date.now() }));
        R.finished = true;
        closeSheet();
        toast('완독 기록을 남겼습니다 🎉');
        renderShelf();
        renderLog();
      };
      body.appendChild(save);
      const del = el('button', 'btn ghost', fin.review || fin.stars ? '기록 지우기' : '닫기');
      del.onclick = () => {
        if (fin.review || fin.stars) {
          store.del(KEY.fin(id));
          closeSheet();
          toast('기록을 지웠습니다');
          renderShelf(); renderLog();
        } else closeSheet();
      };
      body.appendChild(del);
    } else {
      const meta = el('p', 'dict-note', '완독일 ' + (fin.date || '') + ' · ' + (fin.highlights ? fin.highlights.length : 0) + '개의 하이라이트');
      body.appendChild(meta);
      const again = el('button', 'btn', '다시 읽기');
      again.onclick = () => { closeSheet(); setTimeout(() => openBook(id, { ch: 0, page: 0 }), 150); };
      body.appendChild(again);
    }
    openSheet(readOnly ? '완독 기록' : '완독 기록하기', body);
  }

  /* ---------------------------------------------------------------- settings sheet */
  function openSettingsSheet() {
    const body = el('div');
    // 시트가 화면을 덮기 전에 '지금 읽던 자리'를 잡아 둔다
    window.__rpAnchor = currentAnchor();

    // theme
    const f1 = el('div', 'field');
    f1.appendChild(el('label', null, '테마 (시력 보호)'));
    const sw = el('div', 'swatches');
    [['white', '화이트', '#fdfdfb', '#23241f'], ['sepia', '세피아', '#f5ead3', '#4b3b28'],
     ['amber', '앰버', '#f1e0bd', '#3a2c14'], ['dark', '다크', '#14161a', '#cbc9c1']].forEach(([k, name, bg, fg]) => {
      const b = el('button', 'swatch' + (S.theme === k ? ' on' : ''));
      const i = el('i');
      i.style.background = bg;
      i.style.color = fg;
      i.textContent = '가나다';
      b.appendChild(i);
      b.appendChild(el('span', null, name));
      b.onclick = () => { noteAnchor(); S.theme = k; applySettings(); $$('.swatch', body).forEach(x => x.classList.remove('on')); b.classList.add('on'); repaginateLater(); };
      sw.appendChild(b);
    });
    f1.appendChild(sw);
    body.appendChild(f1);

    // mode
    const f2 = el('div', 'field');
    f2.appendChild(el('label', null, '보기 방식'));
    const seg = el('div', 'seg');
    [['page', '📄 페이지 넘김'], ['scroll', '📜 스크롤']].forEach(([k, label]) => {
      const b = el('button', S.mode === k ? 'on' : '', label);
      b.onclick = () => {
        if (S.mode === k) return;
        const a = window.__rpAnchor || currentAnchor();   // 시트를 열 때 잡아 둔 자리
        S.mode = k;
        store.set(KEY.settings, S);
        $$('button', seg).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        applyMode();
        if (!R.id) return;
        if (k === 'page') {
          paginate();
          goPage(a ? pageOfAnchor(a) : 0, true);
        } else {
          rdBody.scrollTop = 0;
          if (a) requestAnimationFrame(() => { scrollToAnchor(a); updateProgressUI(); });
        }
        updateProgressUI();
        updateChapterUI();
        savePos();
      };
      seg.appendChild(b);
    });
    f2.appendChild(seg);
    body.appendChild(f2);

    // sliders
    const sliders = [
      ['size', '글자 크기', 14, 28, 1, 'px', v => v + 'px'],
      ['lh', '줄 간격', 1.4, 2.3, 0.05, '', v => v.toFixed(2)],
      ['pg', '문단 간격', 0, 1.6, 0.1, 'em', v => v.toFixed(1) + 'em'],
      ['margin', '여백', 12, 34, 2, 'px', v => v + 'px'],
    ];
    sliders.forEach(([key, label, min, max, step, unit, fmt]) => {
      const f = el('div', 'field');
      f.appendChild(el('label', null, label));
      const row = el('div', 'range-row');
      const input = el('input');
      input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = S[key];
      const out = el('output', null, fmt(parseFloat(S[key])));
      input.oninput = () => {
        noteAnchor();
        S[key] = parseFloat(input.value);
        out.textContent = fmt(S[key]);
        applySettings();
        clearTimeout(window.__rp);
        window.__rp = setTimeout(() => repaginate(window.__rpAnchor), 160);
      };
      row.appendChild(input);
      row.appendChild(out);
      f.appendChild(row);
      body.appendChild(f);
    });

    // font
    const f3 = el('div', 'field');
    f3.appendChild(el('label', null, '글꼴'));
    const fs = el('div', 'seg');
    [['serif', '명조 (Hahmlet)'], ['sans', '고딕 (Pretendard)']].forEach(([k, label]) => {
      const b = el('button', S.font === k ? 'on' : '', label);
      b.style.fontFamily = k === 'serif' ? 'var(--serif)' : 'var(--sans)';
      b.onclick = () => {
        noteAnchor();
        S.font = k; applySettings();
        $$('button', fs).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        repaginateLater();
      };
      fs.appendChild(b);
    });
    f3.appendChild(fs);
    body.appendChild(f3);

    // 단어 즉시 사전
    const fTap = el('div', 'field');
    fTap.appendChild(el('label', null, '본문 단어 탭 → 즉시 사전'));
    const ts = el('div', 'seg');
    [['on', '켜기 (권장)'], ['off', '끄기 · 문단 고르기']].forEach(([k, label]) => {
      const on = k === 'on';
      const b = el('button', tapDictOn() === on ? 'on' : '', label);
      b.onclick = () => {
        S.tapDict = on;
        store.set(KEY.settings, S);
        $$('button', ts).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        toast(on ? '단어를 누르면 바로 사전이 열립니다' : '단어 탭은 문단 고르기로 동작합니다', 2200);
      };
      ts.appendChild(b);
    });
    fTap.appendChild(ts);
    fTap.appendChild(el('p', 'dict-note', '켜 두면 단어를 한 번 누를 때 바로 사전이 열리고, 문단을 길게 누르면 색 표시·메모 메뉴가 나옵니다. 끄면 예전처럼 문단을 눌러 메뉴를 띄웁니다.'));
    body.appendChild(fTap);

    // goal
    const f4 = el('div', 'field');
    f4.appendChild(el('label', null, '하루 독서 목표'));
    const gs = el('div', 'seg');
    [10, 20, 30, 60].forEach(g => {
      const b = el('button', S.goal === g ? 'on' : '', g + '분');
      b.onclick = () => {
        S.goal = g; applySettings();
        $$('button', gs).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        renderShelf();
      };
      gs.appendChild(b);
    });
    f4.appendChild(gs);
    body.appendChild(f4);

    const done = el('button', 'btn', '완료');
    done.onclick = () => { closeSheet(); window.__rpAnchor = null; if (R.id) repaginate(); };
    body.appendChild(done);
    openSheet('읽기 설정', body);
  }

  /* 설정 시트에서 무언가를 바꾸기 '전'의 읽던 자리를 한 번만 잡아 둔다. */
  function noteAnchor() {
    if (!R.id) return;
    if (!window.__rpAnchor) window.__rpAnchor = currentAnchor();
  }

  function repaginate(anchor) {
    if (!R.id) return;
    const a = anchor || window.__rpAnchor || currentAnchor();
    if (R.mode === 'page') {
      paginate();
      goPage(a ? pageOfAnchor(a) : R.page, true);
    } else {
      if (a) scrollToAnchor(a);
      updateProgressUI();
    }
    updateChapterUI();
    savePos();
  }
  function repaginateLater() {
    clearTimeout(window.__rp);
    noteAnchor();
    window.__rp = setTimeout(() => repaginate(window.__rpAnchor), 120);
  }

  function openGoalSheet() {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', '하루에 몇 분을 읽고 싶으세요? 목표는 서재 첫 화면의 게이지로 표시됩니다.'));
    const seg = el('div', 'seg');
    [5, 10, 20, 30, 60].forEach(g => {
      const b = el('button', S.goal === g ? 'on' : '', g + '분');
      b.onclick = () => { S.goal = g; applySettings(); closeSheet(); renderShelf(); toast('목표를 ' + g + '분으로 정했습니다'); };
      seg.appendChild(b);
    });
    body.appendChild(seg);
    const more = el('button', 'btn ghost', '읽기 설정 열기');
    more.onclick = () => { closeSheet(); setTimeout(openSettingsSheet, 150); };
    body.appendChild(more);
    openSheet('오늘의 독서 목표', body);
  }

  /* ---------------------------------------------------------------- dictionary */
  let dictLangOverride = null;

  const STOP_WORDS = new Set(('a an the and or but if of to in on at by for with from as is are was were be been being ' +
    'it its this that these those he she they them his her their you your i me my we our not no so than then there ' +
    'here what which who whom when where why how all any both each few more most other some such only own same too ' +
    'very can will just should would could must shall may might upon yet also thus till until whose thee thou thy hath ' +
    'did does do done have has had having about into over after before again further once out up down off above below ' +
    'between during through against because while says said like one two').split(/\s+/));

  function cleanWord(w) {
    return (w || '').split(/\s+/)[0]
      .replace(/^[^\w\u4e00-\u9fff\u3040-\u30ff\u00c0-\u00ff]+|[^\w\u4e00-\u9fff\u3040-\u30ff\u00c0-\u00ff]+$/g, '')
      .slice(0, 40);
  }

  // the words of one paragraph, as tappable chips (CJK gets short chunks)
  function wordsFromPara(text, lang) {
    const out = [], seen = {};
    const push = (w) => {
      w = (w || '').trim();
      if (!w || seen[w]) return;
      seen[w] = 1; out.push(w);
    };
    if (lang === 'zh' || lang === 'ja') {
      text.split(/[\u3001\u3002\uff0c\uff0e,.!?\uff01\uff1f\u300d\u300f\uff1b;\uff1a:\uff08\uff09()\u300c\u300e\u3008\u3009\s]+/).forEach(seg => {
        seg = seg.replace(/[^\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff]/g, '');
        if (!seg) return;
        if (seg.length <= 3) { push(seg); return; }
        for (let i = 0; i + 2 <= seg.length; i += 2) push(seg.slice(i, i + 2));
      });
    } else {
      text.split(/\s+/).forEach(raw => {
        const w = raw.replace(/^[^0-9A-Za-z\u00c0-\u00ff\uac00-\ud7a3'\u2019-]+|[^0-9A-Za-z\u00c0-\u00ff\uac00-\ud7a3'\u2019-]+$/g, '').toLowerCase();
        if (w.length < 2 || STOP_WORDS.has(w)) return;
        push(w);
      });
    }
    return out.slice(0, 90);
  }

  function openDict(word, paraNode) {
    dictLangOverride = null;
    word = cleanWord(word);
    const bookLang = (R.meta && R.meta.lang) || 'en';
    let lang = dictLangOverride || bookLang;
    const paraText = paraNode ? (paraNode.textContent || '').replace(/\s+/g, ' ').trim() : '';

    const body = el('div');
    const box = el('div', 'search-box');
    box.style.padding = '0';
    const inp = el('input');
    inp.type = 'text';
    inp.placeholder = '뜻을 볼 단어를 입력하세요';
    inp.value = word || '';
    inp.setAttribute('autocapitalize', 'off');
    inp.setAttribute('autocorrect', 'off');
    inp.setAttribute('spellcheck', 'false');
    const go = el('button', null, '찾기');
    box.appendChild(inp);
    box.appendChild(go);
    body.appendChild(box);

    const langRow = el('div', 'seg');
    langRow.style.marginTop = '10px';
    [['en', 'EN'], ['ko', 'KO'], ['ja', 'JA'], ['zh', 'ZH'], ['es', 'ES']].forEach(([k, l]) => {
      const b = el('button', lang === k ? 'on' : '', l);
      b.style.minWidth = '46px';
      b.onclick = () => {
        dictLangOverride = k;
        lang = k;
        $$('button', langRow).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        drawChips(k);
        if (inp.value.trim()) lookup();
      };
      langRow.appendChild(b);
    });
    body.appendChild(langRow);

    let chipsBox = null;
    if (paraText) {
      const wrap = el('div');
      const tip = el('p', 'dict-note', '아래 단어를 누르면 바로 뜻과 발음을 찾아 줍니다.');
      tip.style.marginTop = '12px';
      wrap.appendChild(tip);
      wrap.appendChild(el('div', 'wpara', paraText));
      chipsBox = el('div', 'wchips');
      wrap.appendChild(chipsBox);
      body.appendChild(wrap);
    }

    const out = el('div');
    out.style.marginTop = '12px';
    body.appendChild(out);

    function drawChips(cur) {
      if (!chipsBox) return;
      chipsBox.innerHTML = '';
      const words = wordsFromPara(paraText, cur);
      if (!words.length) {
        chipsBox.appendChild(el('span', 'dict-note', '이 문단에서는 단어를 나누지 못했습니다. 위에 직접 입력해 보세요.'));
        return;
      }
      words.forEach(w => {
        const b = el('button', 'wchip', w);
        b.onclick = () => {
          inp.value = w;
          $$('.wchip', chipsBox).forEach(x => x.classList.remove('on'));
          b.classList.add('on');
          lookup(w);
        };
        chipsBox.appendChild(b);
      });
    }

    async function lookup(wArg) {
      const w = (typeof wArg === 'string' && wArg.trim()) ? wArg.trim() : inp.value.trim();
      if (!w) { inp.focus(); return; }
      const cur = dictLangOverride || bookLang;
      out.innerHTML = '';
      out.appendChild(el('p', 'dict-note', '찾는 중…'));
      let d = null;
      try {
        const r = await fetch('api/dict?word=' + encodeURIComponent(w) + '&lang=' + cur);
        d = await r.json();
      } catch (e) { d = { ok: false, note: '사전 서버에 연결하지 못했습니다.' }; }
      renderDict(out, d, w, cur);
      try { out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }

    drawChips(lang);
    go.onclick = () => lookup();
    inp.onkeydown = (e) => { if (e.key === 'Enter') lookup(); };
    openSheet(paraText ? '📖 문단 단어 사전' : '📖 즉석 단어 사전', body,
      { after: () => { if (!word) inp.focus(); } });
    if (word) lookup(word);
  }

  function renderDict(out, d, word, lang) {
    out.innerHTML = '';
    const head = el('div', 'dict-word');
    const shown = (d && d.word) || word;
    head.appendChild(el('b', null, shown));
    if (d && d.phonetic) head.appendChild(el('span', null, d.phonetic));
    head.appendChild(el('span', null, LANG_LABEL[lang] || lang));
    const spk = el('button', 'dict-speak', '🔊 발음 듣기');
    spk.onclick = () => {
      spk.classList.add('on');
      setTimeout(() => spk.classList.remove('on'), 1400);
      speakWord(shown, lang);
    };
    head.appendChild(spk);
    out.appendChild(head);
    if (d && d.korean) out.appendChild(el('div', 'dict-ko', '🇰🇷 ' + d.korean));
    else if (d && d.mini) out.appendChild(el('div', 'dict-ko', '🇰🇷 ' + d.mini));
    if (d && d.meanings && d.meanings.length) {
      d.meanings.forEach(m => {
        const sec = el('div', 'dict-sec');
        if (m.pos) sec.appendChild(el('div', 'pos', m.pos));
        const ol = el('ol');
        (m.defs || []).forEach(x => ol.appendChild(el('li', null, x)));
        sec.appendChild(ol);
        out.appendChild(sec);
      });
    }
    if (d && d.note) out.appendChild(el('p', 'dict-note', d.note));
    if (d && d.source) {
      const s = el('p', 'dict-note', '출처: ' + d.source + ' · ' + new Date().toLocaleDateString('ko-KR'));
      out.appendChild(s);
    }
    const links = el('div', 'dict-links');
    ((d && d.links) || []).forEach(l => {
      const a = el('a', null, l.name + ' ↗');
      a.href = l.url;
      a.target = '_blank';
      a.rel = 'noopener';
      links.appendChild(a);
    });
    if (links.children.length) out.appendChild(links);
    const hint = el('p', 'dict-note', '💡 본문 단어를 한 번 누르면 바로 사전이 열립니다. 문단을 길게 누르면 색 표시·메모 메뉴가 나오고, 본문을 끌어 선택한 뒤 ‘사전 보기’를 눌러도 됩니다.');
    out.appendChild(hint);
  }

  /* ---------------------------------------------------------------- search sheet */
  function openSearchSheet(startTab) {
    const body = el('div');
    const box = el('div', 'search-box');
    box.style.padding = '0';
    const inp = el('input');
    inp.type = 'search';
    inp.placeholder = '제목·작가, 또는 온라인 공공 도서관 검색';
    const go = el('button', null, '검색');
    box.appendChild(inp); box.appendChild(go);
    body.appendChild(box);

    const tabs = el('div', 'seg');
    tabs.style.marginTop = '10px';
    let mode = startTab === 'web' ? 'web' : 'local';
    const tLocal = el('button', mode === 'local' ? 'on' : '', '내 서재');
    const tWeb = el('button', mode === 'web' ? 'on' : '', '온라인 클래식');
    tabs.appendChild(tLocal); tabs.appendChild(tWeb);
    body.appendChild(tabs);

    const out = el('div');
    out.style.marginTop = '8px';
    body.appendChild(out);

    tLocal.onclick = () => { mode = 'local'; tLocal.classList.add('on'); tWeb.classList.remove('on'); run(); };
    tWeb.onclick = () => { mode = 'web'; tWeb.classList.add('on'); tLocal.classList.remove('on'); run(); };
    go.onclick = run;
    inp.onkeydown = (e) => { if (e.key === 'Enter') run(); };

    function run() {
      const q = inp.value.trim().toLowerCase();
      out.innerHTML = '';
      if (mode === 'local') {
        const hits = books.filter(b => !q || [b.meta.title, b.meta.title_ko, b.meta.author, b.meta.author_ko]
          .filter(Boolean).join(' ').toLowerCase().indexOf(q) >= 0);
        if (!hits.length) { out.appendChild(el('div', 'empty', '서재에 없는 책입니다. ‘온라인 클래식’에서 찾아보세요.')); return; }
        hits.forEach(b => out.appendChild(resultRow(b.meta, true)));
        return;
      }
      if (!q) { out.appendChild(el('div', 'empty', '작품 제목이나 작가 이름을 입력하세요.\n예) 羅生門, 孔乙己, Quijote, Sherlock')); return; }
      out.appendChild(el('p', 'dict-note', '공공 도서관(위키문헌 · 구텐베르크 · Standard Ebooks · Internet Archive)에서 찾는 중…'));
      fetch('api/gutenberg/search?q=' + encodeURIComponent(q) + '&lang=' + (langFilter !== 'all' && langFilter !== 'up' ? langFilter : ''))
        .then(r => r.json())
        .then(d => {
          out.innerHTML = '';
          if (!d.items || !d.items.length) {
            out.appendChild(el('div', 'empty', (d.note || '결과가 없습니다.') + '\n영어 제목으로도 검색해 보세요.'));
            return;
          }
          d.items.forEach(it => out.appendChild(resultRow(it, false)));
        })
        .catch(() => { out.innerHTML = ''; out.appendChild(el('div', 'empty', '검색 서버에 연결하지 못했습니다.')); });
    }

    function resultRow(meta, local) {
      const row = el('div', 'result');
      const ic = el('div', 'r-ico', LANG_SHORT[meta.lang] || '📖');
      const st = coverStyle(meta.id || meta.title || 'x');
      ic.style.background = 'linear-gradient(155deg,' + st[1] + ',' + st[0] + ')';
      const tx = el('div', 'r-txt');
      tx.appendChild(el('b', null, (meta.title_ko || meta.title) + (meta.title_ko && meta.title_ko !== meta.title ? ' · ' + meta.title : '')));
      const line = el('span');
      if (meta.source && !local) {
        const src = meta.source;
        let cls = '';
        if (/standard\s*ebooks/i.test(src)) cls = 'se';
        else if (/internet\s*archive/i.test(src)) cls = 'ia';
        else if (/wikisource|위키문헌/i.test(src)) cls = 'ws';
        else if (/아오조라|aozora/i.test(src)) cls = 'az';
        else if (/gutenberg/i.test(src)) cls = 'pg';
        line.appendChild(el('span', 'r-src ' + cls, src));
      }
      line.appendChild(document.createTextNode([meta.author_ko || meta.author, local ? '내 서재' : ''].filter(Boolean).join(' · ')));
      tx.appendChild(line);
      if (meta.snippet) tx.appendChild(el('em', null, meta.snippet));
      const add = el('button', 'r-add', local ? '읽기' : '추가');
      add.onclick = async () => {
        if (local) { closeSheet(); setTimeout(() => openBook(meta.id), 150); return; }
        add.disabled = true;
        add.textContent = '…';
        const ok = await addRemoteBook(meta);
        if (ok) { add.textContent = '담김'; setTimeout(() => { closeSheet(); }, 300); }
        else { add.disabled = false; add.textContent = '다시'; }
      };
      row.appendChild(ic); row.appendChild(tx); row.appendChild(add);
      return row;
    }

    openSheet('책 찾기', body, { after: () => inp.focus() });
    run();
  }

  async function addRemoteBook(item) {
    const id = 'r' + hash33(item.key);
    if (findBook(id)) { toast('이미 서재에 있습니다'); return true; }
    toast('본문을 확인하는 중…');
    const first = await fetchText(item.key, 0);
    if (!first || !first.ok) {
      toast((first && first.error) || '본문을 가져오지 못했습니다');
      return false;
    }
    const meta = {
      id: id, lang: first.lang || item.lang || 'en', title: first.title || item.title,
      author: first.author || item.author || '', title_ko: item.ko || '', year: '',
      blurb: item.snippet || '온라인 공공 도서관에서 가져온 작품', genre: 'classic',
      chars: first.total_chars || 0, chapter_count: (first.chapters || []).length || 1,
      key: item.key, remote: true, source: item.source || 'Wikisource',
    };
    const rec = { meta: meta, chapters: null };
    if (!store.set(KEY.book(id), rec)) { toast('저장 공간이 부족합니다'); return false; }
    chapterCache[id] = null;
    delete chapterCache[id];
    loadLocal();
    renderShelf();
    toast('서재에 담았습니다 · ' + meta.title);
    return true;
  }

  /* ---------------------------------------------------------------- add a book */
  function openAddSheet() {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', '서재에 책을 담는 세 가지 방법입니다. 담은 책은 서재에서 바로 펼쳐 읽을 수 있어요.'));
    const list = el('div', 'row-list');
    [
      { ico: '📂', t: '내 폰 파일 올리기', s: 'TXT · EPUB — 고르는 즉시 담깁니다', fn: () => openImportSheet(true) },
      { ico: '🔍', t: '온라인 고전 명작 찾아 담기', s: '위키문헌 · 구텐베르크에서 검색', fn: () => openSearchSheet('web') },
      { ico: '✍️', t: '직접 글 붙여넣어 책 만들기', s: '제목·저자·본문을 넣어 나만의 책', fn: () => openPasteSheet() },
    ].forEach(r => {
      const row = el('button', 'row');
      row.appendChild(el('div', 'ico', r.ico));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, r.t));
      tx.appendChild(el('span', null, r.s));
      row.appendChild(tx);
      row.appendChild(el('div', 'chev', '›'));
      row.onclick = r.fn;
      list.appendChild(row);
    });
    body.appendChild(list);
    if (hiddenBuiltins().length) {
      const back = el('button', 'btn ghost', '↩︎ 숨깁 기본 도서 복원 (' + hiddenBuiltins().length + '권)');
      back.onclick = openRestoreSheet;
      body.appendChild(back);
    }
    openSheet('책 추가', body);
  }

  /* 직접 글을 붙여넣어 책 만들기 */
  function openPasteSheet() {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', '원고를 붙여넣으면 문단과 장을 자동으로 나누어 책으로 묶습니다. 서재와 이 기기에만 저장됩니다.'));

    const fTitle = el('div', 'field');
    fTitle.appendChild(el('label', null, '제목'));
    const ti = el('input', 'tf');
    ti.type = 'text';
    ti.placeholder = '예) 할머니가 남긴 편지';
    ti.setAttribute('maxlength', '120');
    fTitle.appendChild(ti);
    body.appendChild(fTitle);

    const fAuthor = el('div', 'field');
    fAuthor.appendChild(el('label', null, '작가 (비우면 ‘내가 쓴 책’)'));
    const au = el('input', 'tf');
    au.type = 'text';
    au.placeholder = '예) 홍길동';
    au.setAttribute('maxlength', '80');
    fAuthor.appendChild(au);
    body.appendChild(fAuthor);

    let lang = 'ko';
    const fLang = el('div', 'field');
    fLang.appendChild(el('label', null, '언어'));
    const seg = el('div', 'seg');
    [['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['zh', '中文'], ['es', 'Español']].forEach(([k, label]) => {
      const b = el('button', lang === k ? 'on' : '', label);
      b.onclick = () => {
        lang = k;
        $$('button', seg).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
      };
      seg.appendChild(b);
    });
    fLang.appendChild(seg);
    body.appendChild(fLang);

    const fText = el('div', 'field');
    fText.appendChild(el('label', null, '본문 (빈 줄로 문단을 나눕니다)'));
    const ta = el('textarea', 'tf');
    ta.placeholder = '여기에 글을 붙여넣으세요…';
    ta.setAttribute('maxlength', '400000');
    fText.appendChild(ta);
    const count = el('p', 'dict-note');
    count.style.marginTop = '6px';
    const upd = () => { count.textContent = ta.value.length.toLocaleString() + '자'; };
    ta.addEventListener('input', upd);
    upd();
    fText.appendChild(count);
    body.appendChild(fText);

    const save = el('button', 'btn', '이 책을 서재에 담기');
    save.onclick = () => {
      const title = ti.value.trim();
      const text = ta.value.replace(/\r\n/g, '\n').trim();
      if (title.length < 1) { toast('제목을 적어 주세요'); ti.focus(); return; }
      if (text.length < 20) { toast('본문을 20자 이상 붙여넣어 주세요'); ta.focus(); return; }
      const chapters = splitPlainText(text, title);
      if (!chapters.length || !chapters.some(c => c.p.length)) { toast('본문을 읽지 못했습니다'); return; }
      const id = 'pa' + Date.now().toString(36);
      const chars = totalChars(chapters);
      const meta = {
        id: id, lang: lang, title: title, author: au.value.trim() || '내가 쓴 책',
        title_ko: lang === 'ko' ? title : '',
        blurb: chapters.length + '장 · ' + chars.toLocaleString() + '자 · 직접 담은 책',
        genre: 'upload', chars: chars, chapter_count: chapters.length, upload: true,
      };
      const ok = store.set(KEY.book(id), { meta: meta, chapters: chapters });
      if (!ok) { toast('저장 공간이 부족합니다. 본문을 조금 줄여 주세요.'); return; }
      loadLocal();
      renderShelf();
      closeSheet();
      toast('서재에 담았습니다 · ' + title);
      setTimeout(() => openBook(id), 260);
    };
    body.appendChild(save);

    openSheet('책 직접 만들기', body, { after: () => { try { ti.focus(); } catch (e) {} } });
  }

  /* ---------------------------------------------------------------- import sheet */
  function openImportSheet(autoPick) {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', '휴대폰에 있는 TXT · EPUB 파일을 서재에 담습니다. 파일은 기기 안에서 바로 풀려 서버로 전송되지 않습니다. 하이라이트·책갈피·낭독·시력 보호 설정이 그대로 적용됩니다.'));

    const pick = el('label', 'btn', '📂 파일 선택하기');
    pick.setAttribute('for', 'fileInput');
    pick.style.display = 'block';
    const input = el('input');
    input.type = 'file';
    input.accept = '.txt,.epub,.pdf,text/plain,application/epub+zip,application/pdf';
    input.id = 'fileInput';
    input.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;overflow:hidden';
    body.appendChild(input);
    body.appendChild(pick);

    const status = el('div', 'dict-note');
    status.style.marginTop = '14px';
    const statusLabel = el('div');
    const bar = el('div', 'uploadbar');
    const fill = el('i');
    bar.appendChild(fill);
    bar.style.display = 'none';
    status.appendChild(statusLabel);
    status.appendChild(bar);
    body.appendChild(status);

    function say(msg, pct) {
      statusLabel.textContent = msg;
      if (pct == null) { bar.style.display = 'none'; return; }
      bar.style.display = 'block';
      fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + '%';
    }

    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      say(f.name + ' (' + Math.round(f.size / 1024) + 'KB) 처리 중…');
      try {
        const book = await importFile(f, say);
        if (!book) { say('본문을 찾지 못했습니다.'); return; }
        const id = 'up' + Date.now().toString(36);
        const chapCount = book.total_chapters || (book.chapters ? book.chapters.length : 1);
        const meta = {
          id: id, lang: book.lang, title: book.title, author: book.author || '내가 올린 책',
          title_ko: book.title,
          blurb: (book.pages ? book.pages + '쪽 · ' : '') + chapCount + '장 · ' + book.chars + '자',
          genre: 'upload', chars: book.chars, chapter_count: chapCount, upload: true,
        };
        if (book.remote) { meta.remote = true; meta.pdf = true; meta.key = book.key; }
        const ok = store.set(KEY.book(id), { meta: meta, chapters: book.chapters || null });
        if (!ok) { say('저장 공간이 부족합니다. 더 작은 파일을 권장합니다.'); return; }
        loadLocal(); renderShelf();
        closeSheet();
        toast('서재에 담았습니다 · ' + meta.title);
        setTimeout(() => openBook(id), 300);
      } catch (e) {
        say('가져오지 못했습니다: ' + (e.message || e));
      }
    };
    openSheet('내 책 불러오기', body);
    // 같은 탭 동작 안에서 파일 선택창을 바로 연다 (아이폰도 허용)
    if (autoPick) {
      try { input.click(); } catch (e) { try { pick.click(); } catch (e2) {} }
    }
  }

  function guessLang(text) {
    if (/[가-힣]/.test(text)) return 'ko';
    if (/[\u3040-\u30ff]/.test(text)) return 'ja';
    if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
    if (/[áéíóúñ¿¡]/i.test(text) && !/[\u4e00-\u9fff]/.test(text)) return 'es';
    return 'en';
  }

  function splitPlainText(text, title) {
    text = text.replace(/\r\n/g, '\n');
    const blocks = text.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
    const chapters = [];
    let cur = { t: title, p: [] };
    const headRe = /^(제\s*\d+\s*[장화]|CHAPTER\s+[IVXLC\d]+|Chapter\s+\d+|[0-9]{1,3}\.\s|\d+\s*화)/i;
    blocks.forEach(b => {
      const firstLine = b.split('\n')[0];
      if (blocks.length > 6 && firstLine.length < 60 && headRe.test(firstLine) && b.length < 200) {
        if (cur.p.length) chapters.push(cur);
        cur = { t: firstLine, p: [] };
        const rest = b.slice(firstLine.length).trim();
        if (rest) cur.p.push(rest.replace(/\n+/g, ' '));
      } else {
        const lines = b.split('\n').map(l => l.trim()).filter(Boolean);
        let acc = '';
        lines.forEach(line => {
          if (!acc) { acc = line; return; }
          if (/[.?!…"”’\)\]]$/.test(acc) && acc.length > 25) {
            cur.p.push(acc);
            acc = line;
          } else {
            acc += ' ' + line;
          }
        });
        if (acc) cur.p.push(acc);
      }
    });
    if (cur.p.length) chapters.push(cur);
    if (!chapters.length) chapters.push({ t: title, p: blocks });
    return chapters;
  }

  async function importFile(file, say) {
    const name = file.name.replace(/\.[^.]+$/, '');
    const ext = (file.name.split('.').pop() || '').toLowerCase();

    if (ext === 'txt') {
      const buf = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.indexOf('\ufffd') >= 0) {
        try { text = new TextDecoder('euc-kr').decode(buf); } catch (e) {}
      }
      const chapters = splitPlainText(text, name);
      return { title: name, lang: guessLang(text.slice(0, 4000)), chapters: chapters, chars: text.length };
    }

    if (ext === 'epub') {
      say('EPUB을 앱 안에서 풀어 보는 중…');
      try {
        const res = await parseEpubClient(file);
        const chapters = (res && res.chapters) || res;
        const chars = totalChars(chapters);
        const sample = chapters[0] ? chapters[0].p.join(' ').slice(0, 2000) : '';
        let lang = (res && res.lang || '').slice(0, 2);
        if (!LANG_LABEL[lang]) lang = guessLang(sample);
        return { title: (res && res.title) || name, author: (res && res.author) || '',
          lang: lang, chapters: chapters, chars: chars };
      } catch (e) {
        if (e && e.code === 'DRM') throw e;
        throw new Error('EPUB을 풀지 못했습니다(' + ((e && e.message) || '오류') + ')');
      }
    }

    // PDF 본문 추출은 서버 기능이라 정적(웹) 판에서는 지원하지 않는다
    if (ext === 'pdf') throw new Error('웹 버전에서는 PDF를 담을 수 없습니다. EPUB·TXT 파일을 올려 주세요.');
    throw new Error('웹 버전에서는 ' + (ext || '이') + ' 형식을 담을 수 없습니다. EPUB·TXT 파일을 올려 주세요.');
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const s = String(fr.result || '');
        const i = s.indexOf(',');
        resolve(i >= 0 ? s.slice(i + 1) : s);
      };
      fr.onerror = () => reject(new Error('파일을 읽지 못했습니다'));
      fr.readAsDataURL(blob);
    });
  }

  // PDF/EPUB → 135 KB base64 slices (parallel upload) → POST api/pdf-chunk → first batch of text back
  async function uploadPdf(file, name, say) {
    const CHUNK = 135 * 1024;
    const MAX_PARTS = 5000;
    const CONCURRENCY = 10;
    const buf = await file.arrayBuffer();
    const total = Math.max(1, Math.ceil(buf.byteLength / CHUNK));
    if (total > MAX_PARTS) throw new Error('500MB가 넘는 파일은 아직 담을 수 없습니다.');
    const uploadId = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    say('PDF 조각을 빠르게 보내는 중… 0%', 0);

    async function sendSlice(i) {
      const start = i * CHUNK;
      const end = Math.min(buf.byteLength, start + CHUNK);
      const b64 = await blobToBase64(new Blob([buf.slice(start, end)]));
      const r = await fetch('api/pdf-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upload_id: uploadId, idx: i, total: total, data: b64, name: file.name }),
      });
      let d = null;
      try { d = await r.json(); } catch (e) { d = null; }
      if (!d || !d.ok) throw new Error((d && (d.message || d.error)) || 'PDF를 보내지 못했습니다.');
      return d;
    }

    let doneCount = 0;
    if (total > 1) {
      let nextIdx = 0;
      const lastPre = total - 1;
      async function worker() {
        while (true) {
          const i = nextIdx++;
          if (i >= lastPre) break;
          await sendSlice(i);
          doneCount++;
          const pct = (doneCount / total) * 100;
          say('PDF 빠르게 보내는 중… ' + Math.round(pct) + '% (' + doneCount + '/' + total + ')', pct);
        }
      }
      const workers = [];
      for (let w = 0; w < Math.min(CONCURRENCY, lastPre); w++) workers.push(worker());
      await Promise.all(workers);
    }

    say('본문 추출 중… 99%', 99);
    const res = await sendSlice(total - 1);
    if (!res || !res.ok || !res.done) throw new Error('PDF를 다 보냈지만 본문을 받지 못했습니다.');
    say('PDF ' + res.pages + '쪽에서 글자를 뽑았습니다 (' + res.total_chapters + '장)', 100);

    const sample = (res.chapters || []).map(c => c.p.join(' ')).join(' ').slice(0, 3000);
    const lang = guessLang(sample);
    const chapters = (res.chapters || []).map(c => ({ t: c.t, p: c.p }));
    const totalCh = res.total_chapters || chapters.length;

    // small enough to keep whole → offline book; big one → read pages from the server
    const keepLocal = (res.chars || 0) <= 900000;
    if (keepLocal) {
      let more = !!res.more;
      let guard = 0;
      while (more && guard++ < 40) {
        say('본문을 마지막까지 받는 중… ' + chapters.length + ' / ' + totalCh + '장', 100 * chapters.length / Math.max(1, totalCh));
        const r = await fetch('api/pdf-chapters?upload_id=' + encodeURIComponent(res.upload_id) + '&offset=' + chapters.length);
        const nd = await r.json().catch(() => null);
        if (!nd || !nd.ok) break;
        (nd.chapters || []).forEach(c => chapters.push({ t: c.t, p: c.p }));
        more = !nd.done;
      }
    }
    return {
      title: res.title || name, lang: lang,
      chapters: keepLocal ? chapters : null,
      chars: res.chars || totalChars(chapters),
      pages: res.pages, total_chapters: totalCh,
      remote: !keepLocal, key: keepLocal ? '' : ('pdf:' + res.upload_id),
    };
  }

  async function sendToServer(file, status) {
    const say = typeof status === 'function' ? status : (m) => { if (status) status.textContent = m; };
    if (file.size > 180 * 1024) {
      const baseName = file.name.replace(/\.[^.]+$/, '') || '내 책';
      return await uploadPdf(file, baseName, say);
    }
    say('서버에서 본문을 추출하는 중…');
    const fd = new FormData();
    fd.append('file', file);
    const r = await fetch('api/parse-ebook', { method: 'POST', body: fd });
    const d = await r.json();
    if (!d.ok) throw new Error(d.message || d.error || '변환 실패');
    const sample = d.chapters[0] ? d.chapters[0].paras.join(' ').slice(0, 2000) : '';
    return {
      title: d.title, lang: guessLang(sample),
      chapters: d.chapters.map(c => ({ t: c.title, p: c.paras })), chars: d.chars,
    };
  }

  /* --- EPUB in the browser via File.slice — ZIP 을 직접 읽어 메모리를 아끼고,
         경로·목차·본문 추출을 최대한 너그럽게 처리한다 --- */
  async function parseEpubClient(file) {
    const tailStart = Math.max(0, file.size - 66000);
    const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
    const tailDv = new DataView(tailBuf);
    let eocd = -1;
    for (let i = tailBuf.byteLength - 22; i >= 0; i--) {
      if (tailDv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 구조를 찾지 못했습니다');
    let count = tailDv.getUint16(eocd + 10, true);
    let cdSize = tailDv.getUint32(eocd + 12, true);
    let cdOffset = tailDv.getUint32(eocd + 16, true);
    const eocdAbs = tailStart + eocd;
    // ZIP64: 값이 넘치면 ZIP64 EOCD 레코드를 찾아 읽는다
    if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      try {
        const back = Math.min(eocdAbs, 4096);
        const z64 = await file.slice(eocdAbs - back, eocdAbs).arrayBuffer();
        const zv = new DataView(z64);
        for (let i = z64.byteLength - 56; i >= 0; i--) {
          if (zv.getUint32(i, true) === 0x07064b50) {
            const zOff = Number(zv.getBigUint64(i + 8, true));
            const rec = await file.slice(zOff, zOff + 56).arrayBuffer();
            const rv = new DataView(rec);
            if (rv.getUint32(0, true) === 0x06064b50) {
              count = Number(rv.getBigUint64(32, true));
              cdSize = Number(rv.getBigUint64(40, true));
              cdOffset = Number(rv.getBigUint64(48, true));
            }
            break;
          }
        }
      } catch (e) { /* ZIP64 가 아니면 그대로 진행 */ }
    }
    const cdBuf = await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
    const cdU8 = new Uint8Array(cdBuf);
    const cdDv = new DataView(cdBuf);

    function decodeZipName(bytes, flags) {
      let name = '';
      if (flags & 0x800) {
        name = new TextDecoder('utf-8').decode(bytes);
      } else {
        name = new TextDecoder('utf-8').decode(bytes);
        if (name.indexOf('\ufffd') >= 0) {
          try {
            const alt = new TextDecoder('euc-kr').decode(bytes);
            if (alt.indexOf('\ufffd') < 0) name = alt;
          } catch (e) {}
        }
      }
      return name.replace(/\\/g, '/');
    }

    const entries = [];
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cdBuf.byteLength; i++) {
      if (cdDv.getUint32(p, true) !== 0x02014b50) break;
      const flags = cdDv.getUint16(p + 8, true);
      const method = cdDv.getUint16(p + 10, true);
      const compSize = cdDv.getUint32(p + 20, true);
      const uncompSize = cdDv.getUint32(p + 24, true);
      const nameLen = cdDv.getUint16(p + 28, true);
      const extraLen = cdDv.getUint16(p + 30, true);
      const cmtLen = cdDv.getUint16(p + 32, true);
      const localOff = cdDv.getUint32(p + 42, true);
      const name = decodeZipName(cdU8.subarray(p + 46, p + 46 + nameLen), flags);
      if (name) {
        entries.push({ name: name, flags: flags, method: method, compSize: compSize,
          uncompSize: uncompSize, localOff: localOff });
      }
      p += 46 + nameLen + extraLen + cmtLen;
    }
    if (!entries.length) throw new Error('ZIP 항목을 읽지 못했습니다');

    /* ---------- 경로 정규화: 대소문자·URL 인코딩·선행 / · .. 모두 너그럽게 ---------- */
    function normKey(path) {
      if (path == null) return '';
      let s = String(path).replace(/\\/g, '/').trim();
      for (let k = 0; k < 2; k++) {
        try {
          const d = decodeURIComponent(s);
          if (d === s) break;
          s = d;
        } catch (e) { break; }
      }
      s = s.replace(/[?#].*$/, '');
      const out = [];
      s.split('/').forEach(seg => {
        if (!seg || seg === '.') return;
        if (seg === '..') { out.pop(); return; }
        out.push(seg);
      });
      return out.join('/');
    }
    const dirOf = (path) => {
      const k = normKey(path);
      return k.indexOf('/') >= 0 ? k.slice(0, k.lastIndexOf('/') + 1) : '';
    };
    const byName = {};
    const lowerMap = {};
    const baseMap = {};
    entries.forEach(e => {
      byName[e.name] = e;
      const k = normKey(e.name).toLowerCase();
      if (k && !(k in lowerMap)) lowerMap[k] = e.name;
      const b = k.split('/').pop();
      if (b && !(b in baseMap)) baseMap[b] = e.name;
    });
    function entryFor(path) {
      if (!path) return null;
      const key = normKey(path);
      if (!key) return null;
      if (byName[key]) return byName[key];
      if (lowerMap[key.toLowerCase()]) return byName[lowerMap[key.toLowerCase()]];
      const b = key.split('/').pop().toLowerCase();
      if (baseMap[b]) return byName[baseMap[b]];
      return null;
    }

    const localOffsets = entries.map(e => e.localOff).sort((a, b) => a - b);
    function decodeText(bytes) {
      let t = new TextDecoder('utf-8').decode(bytes);
      const bad = (t.match(/\ufffd/g) || []).length;
      if (bad > 2 && bad > t.length * 0.001) {
        const encs = ['euc-kr', 'windows-1252'];
        for (let i = 0; i < encs.length; i++) {
          try {
            const alt = new TextDecoder(encs[i]).decode(bytes);
            if ((alt.match(/\ufffd/g) || []).length < bad) return alt;
          } catch (e) {}
        }
      }
      return t;
    }

    async function readEntry(entry) {
      const e = (typeof entry === 'string') ? entryFor(entry) : entry;
      if (!e) return null;
      const hasDD = !!(e.flags & 8);
      if (!e.uncompSize && !e.compSize && !hasDD) return '';
      const lp = e.localOff;
      const hdrBuf = await file.slice(lp, lp + 30).arrayBuffer();
      if (hdrBuf.byteLength < 30) return null;
      const hdrDv = new DataView(hdrBuf);
      if (hdrDv.getUint32(0, true) !== 0x04034b50) return null;
      const nl = hdrDv.getUint16(26, true);
      const el2 = hdrDv.getUint16(28, true);
      const dataStart = lp + 30 + nl + el2;
      let dataEnd;
      if (e.compSize > 0 && e.compSize !== 0xffffffff) {
        dataEnd = dataStart + e.compSize;
      } else {
        // Data Descriptor(flag & 8): 다음 항목 시작(또는 중앙 디렉터리)까지가 이 데이터
        const next = localOffsets.filter(o => o > lp)[0];
        dataEnd = Math.min(next || cdOffset || file.size, cdOffset || file.size);
        if (hasDD || (hdrDv.getUint16(6, true) & 8)) {
          const tailLen = Math.min(28, dataEnd - dataStart);
          if (tailLen >= 12) {
            const tb = await file.slice(dataEnd - tailLen, dataEnd).arrayBuffer();
            const td = new DataView(tb);
            for (let k = tailLen - 16; k >= 0; k--) {
              if (td.getUint32(k, true) === 0x08074b50) { dataEnd = dataEnd - tailLen + k; break; }
            }
          }
        }
      }
      if (dataEnd <= dataStart) return '';

      async function inflate(end) {
        const blob = file.slice(dataStart, end);
        if (e.method === 0) return decodeText(new Uint8Array(await blob.arrayBuffer()));
        if (e.method !== 8) throw new Error('지원하지 않는 압축 방식');
        if (typeof DecompressionStream === 'undefined') throw new Error('NO_INFLATE');
        const ds = new DecompressionStream('deflate-raw');
        const stream = blob.stream().pipeThrough(ds);
        const out = await new Response(stream).arrayBuffer();
        return decodeText(new Uint8Array(out));
      }
      // 압축 크기를 모를 때는 끝에 남은 Data Descriptor(12/16바이트)를 빼고도 시도한다
      const ends = [dataEnd];
      if (!(e.compSize > 0 && e.compSize !== 0xffffffff)) {
        ends.push(dataEnd - 12, dataEnd - 16);
      }
      let lastErr = null;
      for (let i = 0; i < ends.length; i++) {
        if (ends[i] <= dataStart) continue;
        try { return await inflate(ends[i]); } catch (err) { lastErr = err; }
      }
      if (lastErr && lastErr.message === 'NO_INFLATE') throw lastErr;
      return '';
    }

    /* ---------- DRM ---------- */
    const encEntry = entryFor('META-INF/encryption.xml');
    if (encEntry) {
      const encXml = await readEntry(encEntry).catch(() => '');
      if (encXml && /<EncryptedData/i.test(encXml)) {
        const drmErr = new Error('이 EPUB은 DRM(암호화)이 걸려 있어 읽을 수 없습니다.');
        drmErr.code = 'DRM';
        throw drmErr;
      }
    }

    /* ---------- container.xml → OPF ---------- */
    const container = await readEntry('META-INF/container.xml').catch(() => null);
    let opfPath = null;
    if (container) {
      const m = container.match(/full-path\s*=\s*["']([^"']+\.opf)["']/i);
      if (m) opfPath = m[1];
    }
    if (!opfPath) { const any = Object.keys(byName).filter(n => /\.opf$/i.test(n))[0]; if (any) opfPath = any; }
    if (!opfPath) throw new Error('EPUB 목차 파일이 없습니다');
    const opfEntry = entryFor(opfPath);
    if (!opfEntry) throw new Error('EPUB 목차 파일을 열지 못했습니다');
    const opf = (await readEntry(opfEntry)) || '';
    const baseDir = dirOf(opfEntry.name);

    const attr = (tag, name) => {
      const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*["\']([^"\']*)["\']', 'i'));
      return m ? m[1] : '';
    };
    const manifest = {};
    (opf.match(/<item\b[^>]*>/gi) || []).forEach(tag => {
      const id = attr(tag, 'id');
      const href = attr(tag, 'href');
      if (!id || !href) return;
      manifest[id] = {
        href: href,
        path: normKey(baseDir + '/' + href),
        props: attr(tag, 'properties').toLowerCase(),
        type: attr(tag, 'media-type').toLowerCase(),
      };
    });
    const order = [];
    (opf.match(/<itemref\b[^>]*>/gi) || []).forEach(tag => {
      const id = attr(tag, 'idref');
      if (id && manifest[id]) order.push(manifest[id]);
    });
    const isDoc = (it) => {
      if (it.type && /xhtml|html|xml/.test(it.type)) return true;
      return /\.x?html?$/i.test(it.href) || /\.xhtml$/i.test(it.path);
    };
    const docs = [];
    order.forEach(it => {
      if (!isDoc(it)) return;
      if (/\b(nav|cover)\b/.test(it.props)) return;
      if (!entryFor(it.path)) return;
      docs.push(it.path);
    });
    if (!docs.length) {
      entries.forEach(e => {
        if (/\.x?html?$/i.test(e.name) && !/(^|\/)(nav|toc)\.x?html?$/i.test(e.name)) docs.push(normKey(e.name));
      });
    }
    if (!docs.length) throw new Error('EPUB 본문 파일이 없습니다');

    /* ---------- 목차: toc.ncx / nav.xhtml ---------- */
    const tocList = [];
    function parseNcx(xml, base) {
      const out = [];
      try {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const navs = doc.getElementsByTagName('navPoint');
        for (let i = 0; i < navs.length; i++) {
          const np = navs[i];
          const label = np.getElementsByTagName('text')[0];
          const content = np.getElementsByTagName('content')[0];
          const src = content ? (content.getAttribute('src') || '') : '';
          const title = label ? (label.textContent || '').replace(/\s+/g, ' ').trim() : '';
          if (!src) continue;
          out.push({ path: normKey(base + '/' + src.split('#')[0]), title: title });
        }
      } catch (e) {}
      return out;
    }
    function parseNav(html, base) {
      const out = [];
      try {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const navs = doc.querySelectorAll('nav');
        let nav = null;
        for (let i = 0; i < navs.length; i++) {
          const t = (navs[i].getAttribute('epub:type') || navs[i].getAttribute('type') || navs[i].getAttribute('role') || '').toLowerCase();
          if (t.indexOf('toc') >= 0) { nav = navs[i]; break; }
        }
        if (!nav && navs.length) nav = navs[0];
        if (!nav) return out;
        const links = nav.querySelectorAll('a[href]');
        for (let i = 0; i < links.length; i++) {
          const href = links[i].getAttribute('href') || '';
          if (!href || href.charAt(0) === '#') continue;
          const title = (links[i].textContent || '').replace(/\s+/g, ' ').trim();
          if (!title) continue;
          out.push({ path: normKey(base + '/' + href.split('#')[0]), title: title });
        }
      } catch (e) {}
      return out;
    }
    const ncxEntry = entries.filter(e => /\.ncx$/i.test(e.name))[0];
    if (ncxEntry) {
      const xml = await readEntry(ncxEntry).catch(() => null);
      if (xml) tocList.push.apply(tocList, parseNcx(xml, dirOf(ncxEntry.name)));
    }
    const navItem = Object.keys(manifest).map(k => manifest[k]).filter(it => /\bnav\b/.test(it.props))[0]
      || Object.keys(manifest).map(k => manifest[k]).filter(it => /(^|\/)(nav|toc)\.x?html?$/i.test(it.path))[0];
    if (navItem) {
      const nh = await readEntry(entryFor(navItem.path)).catch(() => null);
      if (nh) tocList.push.apply(tocList, parseNav(nh, dirOf(navItem.path)));
    }
    const tocMap = {};
    const tocBaseMap = {};
    tocList.forEach(it => {
      const title = (it.title || '').trim();
      if (!title) return;
      const k = normKey(it.path).toLowerCase();
      if (k && !tocMap[k]) tocMap[k] = title;
      const b = k.split('/').pop();
      if (b && !tocBaseMap[b]) tocBaseMap[b] = title;
    });
    function tocTitleFor(path) {
      const k = normKey(path).toLowerCase();
      return tocMap[k] || tocBaseMap[k.split('/').pop()] || '';
    }

    /* ---------- 본문 추출 ---------- */
    const SKIP_TAGS = { script: 1, style: 1, head: 1, title: 1, nav: 1, svg: 1, math: 1,
      template: 1, rt: 1, rp: 1, noscript: 1, iframe: 1, object: 1, video: 1, audio: 1,
      source: 1, map: 1, area: 1 };
    const BLOCK_TAGS = { p: 1, div: 1, section: 1, article: 1, aside: 1, header: 1, footer: 1,
      main: 1, blockquote: 1, li: 1, ul: 1, ol: 1, dl: 1, dd: 1, dt: 1, pre: 1, figure: 1,
      figcaption: 1, table: 1, thead: 1, tbody: 1, tr: 1, td: 1, th: 1, center: 1, form: 1 };

    function pushText(blocks, kind, raw) {
      const t = String(raw || '').replace(/\u00a0/g, ' ').replace(/[ \t\r\f\v]+/g, ' ');
      const lines = t.split('\n').map(s => s.trim()).filter(Boolean);
      if (!lines.length) return;
      // <br> 로 나뉜 줄: 긴 줄이 문장부호 없이 끝나면 이어지는 줄로 보고 붙인다
      const merged = [];
      for (let i = 0; i < lines.length; i++) {
        const s = lines[i];
        if (!merged.length) { merged.push(s); continue; }
        const prev = merged[merged.length - 1];
        const softEnd = !/[.!?。！？…"'”’」』)\]\u300d\u300f]$/.test(prev);
        if (softEnd && prev.length > 60) merged[merged.length - 1] = prev + (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]$/.test(prev) ? '' : ' ') + s;
        else merged.push(s);
      }
      merged.forEach(s => blocks.push({ k: kind, t: s }));
    }

    // 제목 안의 그림 설명(caption)은 제목 글자에서 뺀다
    function headingText(h) {
      let out = '';
      const walkH = (node) => {
        for (let c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) { out += c.nodeValue; continue; }
          if (c.nodeType !== 1) continue;
          const tg = (c.tagName || '').toLowerCase();
          if (SKIP_TAGS[tg]) continue;
          const cls = (c.getAttribute && (c.getAttribute('class') || '')).toLowerCase();
          if (/(^|[\s_-])(caption|figcaption)/.test(cls)) continue;
          if (tg === 'br') { out += ' '; continue; }
          walkH(c);
        }
      };
      walkH(h);
      return out.replace(/\s+/g, ' ').trim();
    }

    function blocksOf(doc) {
      const blocks = [];
      let buf = '';
      const flush = () => {
        const t = buf;
        buf = '';
        if (!t.trim()) return;
        pushText(blocks, 'p', t);
      };
      const walk = (node) => {
        for (let n = node.firstChild; n; n = n.nextSibling) {
          if (n.nodeType === 3) { buf += n.nodeValue; continue; }
          if (n.nodeType !== 1) continue;
          const tag = (n.tagName || '').toLowerCase();
          if (SKIP_TAGS[tag]) continue;
          if (n.getAttribute) {
            const role = (n.getAttribute('role') || '').toLowerCase();
            if (role === 'doc-toc' || role === 'navigation') continue;
            const cls = (n.getAttribute('class') || '').toLowerCase();
            if (/(^|\s)(toc|pagebreak|pagenum|nav)(\s|$)/.test(cls)) continue;
          }
          if (tag === 'br') { buf += '\n'; continue; }
          if (tag === 'hr') { flush(); continue; }
          if (/^h[1-6]$/.test(tag)) {
            flush();
            const t = headingText(n);
            if (t) blocks.push({ k: 'h', lvl: parseInt(tag.charAt(1), 10), t: t });
            continue;
          }
          if (BLOCK_TAGS[tag]) {
            flush();
            walk(n);
            flush();
            continue;
          }
          walk(n);
        }
      };
      if (doc.body) walk(doc.body);
      flush();
      return blocks;
    }

    function docTitle(opfBookTitle, doc, blocks, path) {
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        if (b.k !== 'h' || b.lvl > 3) continue;
        const t = b.t;
        if (!t || t.length > 120) continue;
        if (opfBookTitle && t === opfBookTitle) continue;
        return { title: t, index: i };
      }
      const fromToc = tocTitleFor(path);
      if (fromToc) return { title: fromToc, index: -1 };
      const tn = doc.querySelector('title');
      const tt = tn ? (tn.textContent || '').replace(/\s+/g, ' ').trim() : '';
      if (tt && (!opfBookTitle || tt !== opfBookTitle)) return { title: tt, index: -1 };
      return { title: '', index: -1 };
    }

    let opfTitle = '';
    const tm = opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    if (tm) opfTitle = tm[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    let opfAuthor = '';
    const am = opf.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (am) opfAuthor = am[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    let opfLang = '';
    const lm = opf.match(/<dc:language[^>]*>([\s\S]*?)<\/dc:language>/i);
    if (lm) opfLang = lm[1].replace(/<[^>]+>/g, '').trim().slice(0, 5).toLowerCase();

    const rawDocs = new Array(docs.length);
    for (let i = 0; i < docs.length; i += 10) {
      await Promise.all(docs.slice(i, i + 10).map(async (path, off) => {
        const ent = entryFor(path);
        rawDocs[i + off] = ent ? await readEntry(ent).catch(() => null) : null;
      }));
    }

    const chapters = [];
    for (let i = 0; i < rawDocs.length; i++) {
      const raw = rawDocs[i];
      if (!raw || !raw.trim()) continue;
      let doc = null;
      try { doc = new DOMParser().parseFromString(raw, 'text/html'); } catch (e) { doc = null; }
      if (!doc || !doc.body) continue;
      const blocks = blocksOf(doc);
      if (!blocks.length) continue;
      const chars = blocks.reduce((a, b) => a + b.t.length, 0);
      if (chars < 2) continue;
      const info = docTitle(opfTitle, doc, blocks, docs[i]);
      const heads = blocks.filter(b => b.k === 'h' && b.lvl <= 2);
      const splitDoc = heads.length >= 2 && chars > 6000;
      if (splitDoc) {
        let cur = null;
        blocks.forEach((b, bi) => {
          if (b.k === 'h' && b.lvl <= 2 && b.t.length <= 120) {
            cur = { t: b.t, p: [] };
            chapters.push(cur);
          } else {
            if (!cur) { cur = { t: info.index === bi ? '' : (info.title || ''), p: [] }; chapters.push(cur); }
            cur.p.push(b.t);
          }
        });
      } else {
        const ps = [];
        blocks.forEach((b, bi) => {
          if (bi === info.index) return;            // 장 제목으로 쓴 머리글은 본문에서 뺀다
          ps.push(b.t);
        });
        if (ps.length) chapters.push({ t: info.title || ('장 ' + (chapters.length + 1)), p: ps });
      }
    }

    // 짧은 조각(제목만 있는 장, 판권 등)은 앞 장에 합쳐 글자가 사라지지 않게 한다
    const merged = [];
    chapters.forEach(c => {
      const n = c.p.reduce((a, x) => a + x.length, 0);
      if (merged.length && n < 20) {
        const prev = merged[merged.length - 1];
        if (c.t && c.t !== prev.t) prev.p.push(c.t);
        c.p.forEach(x => { if (x) prev.p.push(x); });
      } else if (merged.length && c.t && c.t === merged[merged.length - 1].t) {
        // 한 장이 여러 파일로 나뉜 경우(같은 제목이 이어짐) → 한 장으로 잇는다
        c.p.forEach(x => { if (x) merged[merged.length - 1].p.push(x); });
      } else {
        merged.push(c);
      }
    });
    const real = merged.filter(c => c.p.reduce((a, x) => a + x.length, 0) > 0);
    if (!real.length) throw new Error('본문을 찾지 못했습니다');
    return { chapters: real, title: opfTitle, author: opfAuthor, lang: opfLang };
  }

  /* ---------------------------------------------------------------- log view */
  function renderLog() {
    const main = $('#logMain');
    main.innerHTML = '';
    const finKeys = store.keys().filter(k => k && k.indexOf('eb:fin:') === 0);
    const fins = finKeys.map(k => store.get(k, null)).filter(Boolean)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const st = streak(), best = longestStreak();
    const hero = el('div', 'log-hero');
    hero.appendChild(el('div', 'kicker', 'MY READING'));
    hero.appendChild(el('h2', null, fins.length ? '완독 ' + fins.length + '권의 기록' : '첫 완독을 기다리는 중'));
    hero.appendChild(el('p', null, '매일 조금씩, 클래식과 함께한 시간이 쌓입니다.'));
    const nums = el('div', 'log-nums');
    [['연속', st + '일'], ['최장', best + '일'], ['총 시간', fmtMin(totalReadSeconds())]].forEach(([l, v]) => {
      const d = el('div', 'log-num');
      d.appendChild(el('b', null, v));
      d.appendChild(el('span', null, l));
      nums.appendChild(d);
    });
    hero.appendChild(nums);

    // 14-day chart
    const chart = el('div', 'chart');
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(todayKey(d));
    }
    const all = dailyAll();
    const maxSec = Math.max(60, ...days.map(k => (all[k] && all[k].sec) || 0));
    days.forEach((k, i) => {
      const sec = (all[k] && all[k].sec) || 0;
      const bar = el('div', 'cbar' + (i === 13 ? ' today' : ''));
      const fill = el('i');
      fill.style.height = Math.max(3, Math.round(sec / maxSec * 100)) + '%';
      bar.appendChild(fill);
      bar.appendChild(el('em', null, i === 13 ? '오늘' : k.slice(8)));
      bar.title = k + ' · ' + Math.round(sec / 60) + '분';
      chart.appendChild(bar);
    });
    hero.appendChild(chart);
    main.appendChild(hero);

    main.appendChild(el('div', 'section-title')).appendChild(el('h2', null, '완독 기록장'));
    if (!fins.length) {
      const e = el('div', 'empty', '아직 완독한 책이 없습니다.\n책을 끝까지 읽고 ‘완독 기록하기’를 눌러 보세요.');
      main.appendChild(e);
    } else {
      fins.forEach(f => {
        const meta = f.meta || {};
        const card = el('div', 'fin-card');
        const cv = coverNode({ id: meta.id || meta.title, title: meta.title, author: meta.author, lang: meta.lang }, 'mini-cover');
        cv.style.width = '46px'; cv.style.height = '66px'; cv.style.flex = '0 0 46px';
        card.appendChild(cv);
        const body = el('div', 'fin-body');
        body.appendChild(el('h4', null, meta.title_ko || meta.title || '제목'));
        body.appendChild(el('div', 'au', (meta.author_ko || meta.author || '') + ' · ' + (f.date || '')));
        const stars = el('div', 'stars', '★★★★★'.slice(0, f.stars || 0) + '☆☆☆☆☆'.slice(0, 5 - (f.stars || 0)));
        body.appendChild(stars);
        if (f.review) body.appendChild(el('p', null, f.review));
        const acts = el('div');
        acts.style.cssText = 'display:flex;gap:8px;margin-top:9px';
        const again = el('button', 'r-add', '다시 읽기');
        again.onclick = () => openBook(meta.id, { ch: 0, page: 0 });
        const more = el('button', 'r-add', '기록');
        more.style.background = 'rgba(128,128,128,.12)';
        more.style.color = 'var(--ui-ink)';
        more.onclick = () => showFinishSheet(meta.id, true);
        acts.appendChild(again); acts.appendChild(more);
        body.appendChild(acts);
        card.appendChild(body);
        main.appendChild(card);
      });
    }

    // daily table
    main.appendChild(el('div', 'section-title')).appendChild(el('h2', null, '일일 독서 기록'));
    const list = Object.keys(all).sort().reverse().slice(0, 14);
    if (!list.length) {
      main.appendChild(el('div', 'empty', '오늘부터 기록이 쌓입니다.'));
    } else {
      const wrap = el('div');
      list.forEach(k => {
        const row = el('div', 'row');
        row.appendChild(el('div', 'ico', '📅'));
        const tx = el('div', 'txt');
        tx.appendChild(el('b', null, k));
        const books = (all[k].books || []).map(id => {
          const b = findBook(id);
          return b ? (b.meta.title_ko || b.meta.title) : null;
        }).filter(Boolean);
        tx.appendChild(el('span', null, Math.round((all[k].sec || 0) / 60) + '분' + (books.length ? ' · ' + books.join(', ') : '')));
        row.appendChild(tx);
        wrap.appendChild(row);
      });
      main.appendChild(wrap);
    }
    $('#logSub').textContent = '완독 ' + fins.length + '권 · 연속 ' + st + '일';
  }

  /* ---------------------------------------------------------------- reading timer */
  let timer = null, acc = 0;
  function startReadingTimer() {
    stopReadingTimer();
    acc = 0;
    timer = setInterval(() => {
      if (document.hidden || !R.id) return;
      acc += 5;
      if (acc >= 15) { addReading(acc); acc = 0; }
    }, 5000);
  }
  function stopReadingTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  function flushReading() {
    if (acc > 0) { addReading(acc); acc = 0; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushReading();
  });

  /* ---------------------------------------------------------------- navigation */
  function showView(name) {
    $('#vShelf').classList.toggle('hidden', name !== 'shelf');
    $('#vLog').classList.toggle('hidden', name !== 'log');
    $('#vReader').classList.toggle('hidden', name !== 'reader');
    if (name !== 'reader') { stopReadingTimer(); flushReading(); R.ttsStop(); }
  }

  $$('.tab').forEach(t => {
    t.onclick = () => {
      const tab = t.dataset.tab;
      $$('.tab').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
      if (tab === 'shelf') { showView('shelf'); renderShelf(); }
      else { showView('log'); renderLog(); }
    };
  });

  $('#btnSearch').onclick = openSearchSheet;
  $('#btnShelfMore').onclick = () => {
    const body = el('div', 'row-list');
    const rows = [
      { ico: '🎨', t: '읽기 설정', s: '테마 · 글자 크기 · 보기 방식', fn: openSettingsSheet },
      { ico: '📂', t: '내 책 불러오기', s: 'TXT · EPUB', fn: openImportSheet },
      { ico: '🔍', t: '클래식 검색', s: '공공 도서관에서 찾아 담기', fn: openSearchSheet },
      { ico: '📖', t: '단어 사전', s: '언어별 즉석 사전', fn: () => openDict('') },
      { ico: '🎯', t: '독서 목표', s: '하루 ' + (S.goal || 10) + '분', fn: openGoalSheet },
      { ico: 'ℹ️', t: '이 서재에 대하여', s: '퍼블릭 도메인 작품 ' + BUNDLED.length + '권 수록', fn: () => openAbout() },
    ];
    const hidn = hiddenBuiltins().length;
    if (hidn) {
      rows.splice(rows.length - 1, 0, {
        ico: '↩️', t: '숨긴 기본 도서 복원', s: hidn + '권 숨김 · 눌러서 되살리기', fn: openRestoreSheet,
      });
    }
    rows.forEach(r => {
      const row = el('button', 'row');
      row.appendChild(el('div', 'ico', r.ico));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, r.t));
      tx.appendChild(el('span', null, r.s));
      row.appendChild(tx);
      row.appendChild(el('div', 'chev', '›'));
      row.onclick = () => { closeSheet(); setTimeout(r.fn, 150); };
      body.appendChild(row);
    });
    openSheet('서재 설정', body);
  };
  $('#btnLogGoal').onclick = openGoalSheet;
  $('#btnAddBook').onclick = openAddSheet;
  $('#btnArrange').onclick = () => setArrange(!arrangeMode);

  function openAbout() {
    const body = el('div');
    body.appendChild(el('p', 'dict-note', '이 서재는 저작권이 만료된 퍼블릭 도메인 작품을 담고 있습니다. 원문은 위키문헌(Wikisource), 아오조라 문고, Standard Ebooks, Project Gutenberg, Internet Archive에서 가져왔습니다.'));
    const ul = el('div', 'row-list');
    BUNDLED.forEach(b => {
      const row = el('div', 'row');
      row.appendChild(el('div', 'ico', LANG_SHORT[b.meta.lang] || '📖'));
      const tx = el('div', 'txt');
      tx.appendChild(el('b', null, (b.meta.title_ko ? b.meta.title_ko + ' · ' : '') + b.meta.title));
      tx.appendChild(el('span', null, (b.meta.author_ko || b.meta.author) + ' · ' + b.meta.year));
      row.appendChild(tx);
      ul.appendChild(row);
    });
    body.appendChild(ul);
    body.appendChild(el('p', 'dict-note', '읽은 위치·하이라이트·메모·완독 기록은 이 기기의 서재에 저장됩니다.'));
    openSheet('이 서재에 대하여', body);
  }

  /* ---------------------------------------------------------------- keyboard */
  document.addEventListener('keydown', (e) => {
    if ($('#vReader').classList.contains('hidden')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { nextPage(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { prevPage(); e.preventDefault(); }
    else if (e.key === 'Escape') { if (R.chrome) leaveReader(); else setChrome(true); }
  });

  window.addEventListener('resize', () => {
    if (R.id) {
      clearTimeout(window.__rs);
      window.__rs = setTimeout(() => {
        const a = currentAnchor();
        if (R.mode === 'page') {
          paginate();
          goPage(a ? pageOfAnchor(a) : R.page, true);
        } else if (a) {
          scrollToAnchor(a);
        }
        updateProgressUI();
        updateChapterUI();
      }, 220);
    }
    if (!$('#vLog').classList.contains('hidden')) renderLog();
  });

  // scroll mode: position, chapter title, progress, and keeping chapters coming
  let scrollTick = null;
  rdBody.addEventListener('scroll', () => {
    if (R.mode === 'scroll' && R.id) {
      if (scrollTick) return;
      scrollTick = requestAnimationFrame(() => {
        scrollTick = null;
        updateProgressUI();
        updateChapterUI();
        maybeExtend();
      });
      clearTimeout(window.__sp);
      window.__sp = setTimeout(savePos, 600);
    }
  }, { passive: true });

  /* ---------------------------------------------------------------- init */
  function firstRunHint() {
    if (store.get(KEY.seen, false)) return;
    store.set(KEY.seen, true);
    setTimeout(() => toast('책을 누르면 바로 읽을 수 있어요. 본문을 한 번 누르면 메뉴가 나타납니다.', 4200), 900);
  }

  async function init() {
    applySettings();
    loadLocal();
    if (!BUNDLED.length) {
      // data.js missing: still show a message rather than an empty screen
      $('#shelfMain').innerHTML = '<div class="empty">서재 데이터를 불러오지 못했습니다.</div>';
      return;
    }
    renderShelf();
    renderLog();
    try {
      if (!window.initialData) {
        const r = await fetch('api/load');
        const d = await r.json();
        window.initialData = d;
        renderToday();
      }
    } catch (e) { /* offline is fine */ }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (R.id && R.mode === 'page') repaginate(); });
    }
    firstRunHint();
  }

  /* 테스트용 읽기 전용 창구 — 앱 동작에는 쓰이지 않는다 */
  window.__EBOOK = {
    R: R, S: S, currentAnchor: currentAnchor, chapterAtPage: chapterAtPage,
    pageOfAnchor: pageOfAnchor, pageOfChapter: pageOfChapter, findPara: findPara,
    openBook: openBook, gotoChapter: gotoChapter, ttsReveal: ttsReveal,
  };

  init();
})();
