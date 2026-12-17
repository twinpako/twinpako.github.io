/* 말통 통역기 1.0.4 — 화면 쪽 코드
 *
 * 폰 기능(마이크·음성인식·TTS·번역 요청·사진 읽기·설정)은 안드로이드 다리가 맡고,
 * 이 파일은 화면·대화·번역문 해석을 맡는다.
 *   AndroidPrefs   설정 저장(SharedPreferences)
 *   AndroidSpeech  녹음·음성인식  → window.__mt.on* 콜백
 *   AndroidTTS     읽어 주기
 *   AndroidNet     번역·무료 OCR 요청 → window.__mt.onHttp
 *   AndroidVision  사진 속 글자 읽기(Gemini) → window.__mt.onVision
 *   AndroidClip    복사
 *   AndroidApp     버전·음성인식/카메라 여부
 * 다리가 없으면(브라우저에서 열었을 때) fetch 로 대신해 화면을 시험할 수 있다.
 *
 * 통역 방향은 늘 자동이다 — 들어온 문장이 한국어면 상대 언어로, 그 밖의 언어면
 * sl=auto 로 한국어로. 언어를 미리 고르지 않아도 된다.
 */
(function () {
  'use strict';

  var VERSION = '1.0.4';

  var LANGS = [
    { c: 'en', t: 'en-US', n: '영어', nn: 'English', f: '🇺🇸' },
    { c: 'ja', t: 'ja-JP', n: '일본어', nn: '日本語', f: '🇯🇵' },
    { c: 'zh-CN', t: 'zh-CN', n: '중국어', nn: '中文', f: '🇨🇳' },
    { c: 'th', t: 'th-TH', n: '태국어', nn: 'ไทย', f: '🇹🇭' },
    { c: 'vi', t: 'vi-VN', n: '베트남어', nn: 'Tiếng Việt', f: '🇻🇳' },
    { c: 'es', t: 'es-ES', n: '스페인어', nn: 'Español', f: '🇪🇸' },
    { c: 'fr', t: 'fr-FR', n: '프랑스어', nn: 'Français', f: '🇫🇷' },
    { c: 'de', t: 'de-DE', n: '독일어', nn: 'Deutsch', f: '🇩🇪' },
    { c: 'id', t: 'id-ID', n: '인도네시아어', nn: 'Bahasa Indonesia', f: '🇮🇩' },
    { c: 'it', t: 'it-IT', n: '이탈리아어', nn: 'Italiano', f: '🇮🇹' },
    { c: 'ru', t: 'ru-RU', n: '러시아어', nn: 'Русский', f: '🇷🇺' },
    { c: 'pt', t: 'pt-PT', n: '포르투갈어', nn: 'Português', f: '🇵🇹' },
    { c: 'ar', t: 'ar-SA', n: '아랍어', nn: 'العربية', f: '🇸🇦' }
  ];
  var KO = { c: 'ko', t: 'ko-KR', n: '한국어', nn: '한국어', f: '🇰🇷' };

  var PHRASES = [
    { e: '🚻', s: '화장실', full: '화장실이 어디예요?' },
    { e: '🧾', s: '계산서', full: '계산서 주세요.' },
    { e: '🧭', s: '길 묻기', full: '길을 잃었어요. 도와주실 수 있나요?' },
    { e: '📷', s: '사진 부탁', full: '사진 한 장 찍어 주시겠어요?' },
    { e: '🥜', s: '알레르기', full: '땅콩 알레르기가 있어요. 이 음식에 땅콩이 들어갔나요?' },
    { e: '💧', s: '물', full: '물 한 병 주세요.' },
    { e: '🚕', s: '택시', full: '공항까지 얼마예요?' },
    { e: '💳', s: '카드', full: '카드로 계산할 수 있나요?' },
    { e: '🙏', s: '고마워요', full: '감사합니다. 정말 친절하시네요.' },
    { e: '🆘', s: '도움', full: '통역해 주실 수 있나요? 한국어가 필요해요.' }
  ];

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  /* ────────────────────────── 폰 기능 다리 ────────────────────────── */
  var hasPrefs = typeof window.AndroidPrefs !== 'undefined';
  var hasSpeech = typeof window.AndroidSpeech !== 'undefined';
  var hasNet = typeof window.AndroidNet !== 'undefined';
  var hasTts = typeof window.AndroidTTS !== 'undefined';
  var hasClip = typeof window.AndroidClip !== 'undefined';
  var hasApp = typeof window.AndroidApp !== 'undefined';
  var hasVision = typeof window.AndroidVision !== 'undefined';

  var store = {
    cache: {},
    load: function () {
      if (hasPrefs) {
        try { this.cache = JSON.parse(window.AndroidPrefs.all() || '{}') || {}; } catch (e) { this.cache = {}; }
      } else {
        try { this.cache = JSON.parse(localStorage.getItem('maltong') || '{}') || {}; } catch (e) { this.cache = {}; }
      }
    },
    get: function (k, d) {
      var v = this.cache[k];
      return (v === undefined || v === null || v === '') ? d : v;
    },
    set: function (k, v) {
      this.cache[k] = String(v);
      if (hasPrefs) { try { window.AndroidPrefs.set(k, String(v)); } catch (e) { } }
      else { try { localStorage.setItem('maltong', JSON.stringify(this.cache)); } catch (e) { } }
    },
    remove: function (k) {
      delete this.cache[k];
      if (hasPrefs) { try { window.AndroidPrefs.remove(k); } catch (e) { } }
      else { try { localStorage.setItem('maltong', JSON.stringify(this.cache)); } catch (e) { } }
    }
  };

  store.load();

  var S = {
    target: store.get('target', 'en'),
    rate: parseFloat(store.get('rate', '1')) || 1,
    autoSpeak: store.get('autoSpeak', '1') === '1',
    volKeys: store.get('volKeys', '1') === '1',
    showBasic: store.get('showBasic', '1') === '1',
    showDetail: store.get('showDetail', '1') === '1',
    geminiKey: store.get('geminiKey', ''),
    engineMode: (function () {
      var m = String(store.get('engineMode', 'auto') || 'auto');
      return (m === 'gemini' || m === 'builtin') ? m : 'auto';
    })()
  };
  if (!LANGS.some(function (l) { return l.c === S.target; })) S.target = 'en';

  var msgs = [];
  try { msgs = JSON.parse(store.get('history', '[]')) || []; } catch (e) { msgs = []; }

  /* ────────────────────────── 통역 엔진 모드 ──────────────────────────
   *   auto    : Gemini 키가 살아 있으면 Gemini, 아니면 기본 탑재
   *   gemini  : Gemini 먼저, 응답이 없으면 기본 탑재로 조용히 이어서
   *   builtin : Gemini 를 아예 부르지 않고 폰 안(음성인식·무료 번역·OCR)에서만
   * 어느 모드에서든 "안 된다 / 키가 없다 / 한도를 다 썼다"는 경고창·토스트를
   * 띄우지 않는다. 상황은 작은 상태 줄(engineNote·engineNow)로만 알린다. */
  var MODES = {
    auto: { e: '⚡', n: '자동', d: 'Gemini 가 되면 Gemini, 안 되면 기본 탑재로 조용히 이어서 통역합니다.' },
    gemini: { e: '✨', n: '제미나이', d: 'Gemini 를 먼저 씁니다. 응답이 없으면 경고 없이 기본 탑재로 이어서 통역합니다.' },
    builtin: { e: '📦', n: '기본 탑재', d: 'Gemini 를 부르지 않고 폰 안 음성인식·무료 번역·폰 안 OCR 만 씁니다.' }
  };
  var gem = { downUntil: 0, why: '', checkedAt: 0, ok: false };   /* Gemini 가 쉬는 동안 */
  var COOLDOWN = { quota: 10 * 60000, bad_key: 30 * 60000, network: 60000, other: 3 * 60000 };

  function modeInfo(m) { return MODES[m] || MODES.auto; }
  function geminiUsable() { return !!S.geminiKey && Date.now() >= gem.downUntil; }
  function cooldownFor(why) {
    var w = String(why || '');
    if (/quota|429/.test(w)) return COOLDOWN.quota;
    if (/bad_key|401|403|no_key/.test(w)) return COOLDOWN.bad_key;
    if (/network|timeout|Timeout|offline|http_5|HTTP 5/i.test(w)) return COOLDOWN.network;
    return COOLDOWN.other;
  }
  function markGeminiDown(why, ms) {
    gem.why = String(why || 'error');
    gem.downUntil = Date.now() + (ms || cooldownFor(why));
    gem.ok = false;
    refreshModeUI();
  }
  function markGeminiUp() {
    gem.downUntil = 0;
    gem.why = '';
    gem.ok = true;
    gem.checkedAt = Date.now();
    refreshModeUI();
  }
  /** 이 요청에 Gemini 를 쓸 수 있는가 — 모드와 '쉬는 중' 상태를 함께 본다. */
  function wantsGemini() { return S.engineMode !== 'builtin' && geminiUsable(); }
  function engineFor(side) {
    if (side === 'me' && sttAvailable()) return 'stt';     /* 내 말은 늘 한국어 인식이 빠르다 */
    return wantsGemini() ? 'gemini' : 'stt';
  }

  /* ────────────────────────── 언어 도우미 ────────────────────────── */
  function langByCode(code) {
    if (!code) return null;
    var c = String(code).trim();
    if (/^ko/i.test(c)) return KO;
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].c === c) return LANGS[i];
    var b = c.split(/[-_]/)[0].toLowerCase();
    for (var j = 0; j < LANGS.length; j++) if (LANGS[j].c.split('-')[0] === b) return LANGS[j];
    return { c: b, t: c, n: c.toUpperCase(), nn: c.toUpperCase(), f: '🌐' };
  }
  function nameOf(code) { var l = langByCode(code); return l ? l.n : (code || '—'); }
  /** 안드로이드는 국기 이모지를 그리지 못하므로 언어 코드 배지(EN·JP…)를 쓴다. */
  function codeOf(code) {
    var c = String(code || '').split(/[-_]/)[0].toUpperCase();
    return c || '—';
  }
  function flagOf(code) { var l = langByCode(code); return l ? l.f : '🌐'; }
  function tagOf(code) { var l = langByCode(code); return l ? l.t : code; }
  function targetLang() { return langByCode(S.target) || LANGS[0]; }
  function isKorean(t) { return /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/.test(t || ''); }

  /** 글자 모양으로 언어를 짐작한다(번역 API 가 감지를 못 했을 때만).
   *  라틴 글자는 발음 기호(베트남어·독일어·스페인어·프랑스어·포르투갈어)로 구분한다. */
  function guessLang(text) {
    var t = text || '';
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(t)) return 'ko';
    if (/[\u3040-\u30ff]/.test(t)) return 'ja';
    if (/[\u0e00-\u0e7f]/.test(t)) return 'th';
    if (/[\u0400-\u04ff]/.test(t)) return 'ru';
    if (/[\u0600-\u06ff\u0750-\u077f]/.test(t)) return 'ar';
    if (/[\u4e00-\u9fff]/.test(t)) return 'zh-CN';
    if (/[\u0103\u0111\u01a1\u01b0\u1ea1-\u1ef9]/i.test(t)) return 'vi';
    if (/[\u00df]/i.test(t) || /[\u00e4\u00f6\u00fc]/i.test(t)) return 'de';
    if (/[\u00f1\u00bf\u00a1]/i.test(t)) return 'es';
    if (/[\u00e3\u00f5]/i.test(t)) return 'pt';
    if (/[\u00e7\u0153\u00e0\u00e8\u00ea\u00eb\u00ee\u00ef\u00f4\u00fb\u00f9]/i.test(t)) return 'fr';
    return 'en';
  }

  /** 구글 번역 응답([[["번역","원문",...]],null,"en",...])에서 번역문과 감지 언어를 뽑는다. */
  function parseGoogle(raw) {
    try {
      var j = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!j || !Array.isArray(j) || !Array.isArray(j[0])) return null;
      var out = '';
      for (var i = 0; i < j[0].length; i++) {
        var seg = j[0][i];
        if (seg && typeof seg[0] === 'string') out += seg[0];
      }
      out = out.replace(/\s+$/, '').replace(/^\s+/, '');
      var detected = (typeof j[2] === 'string') ? j[2] : '';
      if (!out) return null;
      return { text: out, detected: detected };
    } catch (e) {
      return null;
    }
  }

  function cleanMyMemory(t, original) {
    var s = String(t || '');
    s = s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    if (!s || /^PLEASE SELECT TWO DISTINCT LANGUAGES/i.test(s)
      || /MYMEMORY WARNING/i.test(s) || s === original) return '';
    return s;
  }

  /* ────────────────────────── 통신 ────────────────────────── */
  var httpSeq = 0, httpWait = {};

  function b64ToText(b64) {
    var bin = atob(b64), n = bin.length, bytes = new Uint8Array(n), i;
    for (i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
    if (window.TextDecoder) {
      try { return new TextDecoder('utf-8').decode(bytes); } catch (e) { }
    }
    var s = '';
    for (i = 0; i < n; i++) s += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }

  function httpCall(method, url, form) {
    if (!hasNet) {
      var opt = method === 'POST'
        ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8' }, body: form || '' }
        : { cache: 'no-store' };
      return fetch(url, opt).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      });
    }
    return new Promise(function (resolve, reject) {
      var id = 'h' + (++httpSeq);
      httpWait[id] = { resolve: resolve, reject: reject };
      try {
        if (method === 'POST') window.AndroidNet.post(id, url, form || '');
        else window.AndroidNet.get(id, url);
      } catch (e) { delete httpWait[id]; reject(e); return; }
      setTimeout(function () {
        if (httpWait[id]) { delete httpWait[id]; reject(new Error('timeout')); }
      }, 32000);
    });
  }

  function httpGet(url) { return httpCall('GET', url); }
  function httpPost(url, form) { return httpCall('POST', url, form); }

  /** 한국어 ⇄ 상대 언어. 실패하면 MyMemory 로 한 번 더 시도한다. */
  function translate(text, sl, tl) {
    var q = encodeURIComponent(text);
    var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=' +
      encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl) + '&dt=t&q=' + q;
    return httpGet(url).then(function (raw) {
      var p = parseGoogle(raw);
      if (p && p.text) return { ok: true, text: p.text, detected: p.detected || '', engine: 'google' };
      throw new Error('parse');
    }).catch(function (e1) {
      var src = sl === 'auto' ? guessLang(text) : sl;
      var u2 = 'https://api.mymemory.translated.net/get?q=' + q + '&langpair=' +
        encodeURIComponent(src) + '%7C' + encodeURIComponent(tl);
      return httpGet(u2).then(function (raw2) {
        var j = JSON.parse(raw2);
        var t = j && j.responseData && j.responseData.translatedText;
        var c = cleanMyMemory(t, text);
        if (!c) throw new Error('mymemory');
        return { ok: true, text: c, detected: src, engine: 'mymemory' };
      }).catch(function () {
        return { ok: false, error: (e1 && e1.message) || 'translate_failed' };
      });
    });
  }

  /* ────────────────────────── 읽어 주기·복사 ────────────────────────── */
  function speak(text, code) {
    if (!text) return;
    if (hasTts) {
      try { window.AndroidTTS.speak(text, tagOf(code), S.rate); } catch (e) { }
      return;
    }
    if (window.speechSynthesis) {
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = tagOf(code);
        u.rate = S.rate;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch (e) { }
    }
  }

  function copyText(t) {
    if (!t) return;
    if (hasClip) { try { window.AndroidClip.copy(t); toast('복사했어요'); return; } catch (e) { } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { toast('복사했어요'); }).catch(function () { toast('복사하지 못했어요'); });
    } else {
      toast('복사하지 못했어요');
    }
  }

  /* ────────────────────────── 작은 도우미 ────────────────────────── */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function hhmm(ts) {
    var d = new Date(ts || Date.now());
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ────────────────────────── 탭 ────────────────────────── */
  var tab = 'voice';
  function setTab(name) {
    tab = name === 'photo' ? 'photo' : 'voice';
    $('#tabVoice').setAttribute('aria-selected', tab === 'voice' ? 'true' : 'false');
    $('#tabPhoto').setAttribute('aria-selected', tab === 'photo' ? 'true' : 'false');
    $('#viewVoice').hidden = tab !== 'voice';
    $('#viewPhoto').hidden = tab !== 'photo';
    $('#mirrorBtn').hidden = tab === 'photo';
    if (tab === 'photo') layoutPhoto();
  }

  /* ────────────────────────── 언어 칩 ────────────────────────── */
  function buildLangbar() {
    var bar = $('#langbar');
    bar.textContent = '';
    LANGS.forEach(function (l) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-lang', l.c);
      b.setAttribute('data-testid', 'lang-' + l.c);
      b.setAttribute('aria-selected', l.c === S.target ? 'true' : 'false');
      var f = document.createElement('span');
      f.className = 'fl';
      f.textContent = codeOf(l.c);
      b.appendChild(f);
      b.appendChild(document.createTextNode(l.n));
      b.addEventListener('click', function () { pickLang(l.c); });
      bar.appendChild(b);
    });
  }

  function pickLang(code) {
    S.target = code;
    store.set('target', code);
    var nodes = $('#langbar').querySelectorAll('.lang');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-selected', nodes[i].getAttribute('data-lang') === code ? 'true' : 'false');
    }
    updateDockLabels();
    $('#dirSeg').querySelector('[data-dir="f2k"]').textContent = '외국어 → 한국어';
    $('#dirSeg').querySelector('[data-dir="k2f"]').textContent = '한국어 → ' + targetLang().n;
    renderQuick();
    ensurePhrases();
    if (mirror.on) renderMirrorIdle();
    var sel = $('#langbar').querySelector('[aria-selected="true"]');
    if (sel && sel.scrollIntoView) { try { sel.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { } }
  }

  function updateDockLabels() {
    var tl = targetLang();
    $('#mSub').textContent = '한국어 → ' + tl.n;
    $('#oSub').textContent = wantsGemini() ? '제미나이로 듣고 한국어로' : '듣고 한국어로';
    $('#keyhint').textContent = S.volKeys ? '볼륨 ↑ 내 말 · 볼륨 ↓ 상대방 말' : '볼륨 버튼은 원래대로 동작합니다';
  }

  /* ────────────────────────── 대화 ────────────────────────── */
  function msgEl(m) {
    var el = document.createElement('div');
    el.className = 'msg ' + (m.dir === 'me' ? 'me' : 'other');
    el.setAttribute('data-testid', 'msg');
    el.setAttribute('data-dir', m.dir);

    var flag = document.createElement('span');
    flag.className = 'flag';
    flag.textContent = codeOf(m.dir === 'me' ? m.dstLang : m.srcLang);
    el.appendChild(flag);

    var bub = document.createElement('div');
    bub.className = 'bubble';

    var top = document.createElement('div');
    top.className = 'mtop';
    var badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = m.dir === 'me' ? nameOf(m.dstLang) : nameOf(m.srcLang);
    top.appendChild(badge);
    if (m.engine === 'gemini') {
      var gb = document.createElement('span');
      gb.className = 'badge';
      gb.style.background = '#e6ecf7';
      gb.style.color = '#2b4b7a';
      gb.textContent = '제미나이';
      top.appendChild(gb);
    }
    var tm = document.createElement('span');
    tm.className = 'time';
    tm.textContent = hhmm(m.at);
    top.appendChild(tm);
    bub.appendChild(top);

    var dst = document.createElement('p');
    dst.className = 'dst';
    dst.setAttribute('dir', 'auto');
    dst.setAttribute('data-testid', 'msg-dst');
    dst.textContent = m.dst || '';
    bub.appendChild(dst);

    var src = document.createElement('p');
    src.className = 'src';
    src.setAttribute('dir', 'auto');
    src.textContent = m.src || '';
    bub.appendChild(src);

    var acts = document.createElement('div');
    acts.className = 'acts';
    var sp = document.createElement('button');
    sp.type = 'button';
    sp.textContent = '🔊 다시 듣기';
    sp.addEventListener('click', function () { speak(m.dst, m.dstLang); });
    acts.appendChild(sp);
    var cp = document.createElement('button');
    cp.type = 'button';
    cp.textContent = '📋 복사';
    cp.addEventListener('click', function () { copyText(m.dst); });
    acts.appendChild(cp);
    bub.appendChild(acts);

    var off = document.createElement('p');
    off.className = 'offnote';
    off.textContent = '표시가 꺼져 있어요';
    bub.appendChild(off);

    el.appendChild(bub);
    return el;
  }

  function renderList() {
    var list = $('#list');
    list.textContent = '';
    msgs.forEach(function (m) { list.appendChild(msgEl(m)); });
    $('#empty').hidden = msgs.length > 0;
  }

  function scrollBottom() {
    var st = $('#stage');
    if (st) st.scrollTop = st.scrollHeight;
  }

  function saveHistory() {
    try { store.set('history', JSON.stringify(msgs.slice(-80))); } catch (e) { }
  }

  function addMessage(m) {
    m.at = m.at || Date.now();
    msgs.push(m);
    if (msgs.length > 80) msgs = msgs.slice(-80);
    saveHistory();
    renderList();
    renderMirror(m);
    scrollBottom();
    updateHistCount();
  }

  function updateHistCount() {
    var el = $('#histCount');
    if (el) el.textContent = '저장된 대화 ' + msgs.length + '개';
  }

  /* ────────────── 마주보기(상대방 화면) ────────────── */
  var mirror = { on: false, text: '', lang: '' };

  function renderMirror(m) {
    if (!m) return;
    var foreign, lang, small;
    if (m.dir === 'me') { foreign = m.dst; lang = m.dstLang; small = m.src; }
    else { foreign = m.src; lang = m.srcLang; small = m.dst; }
    mirror.text = foreign || '';
    mirror.lang = lang || S.target;
    var mt = $('#mText');
    mt.textContent = mirror.text || '';
    mt.setAttribute('dir', 'auto');
    mt.classList.toggle('ko', String(lang || '').indexOf('ko') === 0);
    $('#mFlag').textContent = codeOf(lang || S.target);
    $('#mName').textContent = nameOf(lang || S.target);
    $('#mSmall').textContent = small || '';
  }

  function renderMirrorIdle() {
    var tl = targetLang();
    $('#mFlag').textContent = codeOf(tl.c);
    $('#mName').textContent = tl.n;
    if (!mirror.text) {
      $('#mText').textContent = '상대방에게 보여 줄 통역이 여기에 크게 나옵니다.';
      $('#mText').classList.remove('ko');
      $('#mSmall').textContent = '';
    } else {
      renderMirror(msgs[msgs.length - 1]);
    }
  }

  function setMirror(on) {
    mirror.on = !!on;
    $('#mirrorBtn').setAttribute('aria-pressed', mirror.on ? 'true' : 'false');
    if (tab === 'voice') {
      $('#stage').hidden = mirror.on;
      $('#mirror').hidden = !mirror.on;
    }
    $('#textrow') && ($('#textrow').hidden = mirror.on);
    $('#quick').hidden = mirror.on;
    if (mirror.on) renderMirrorIdle();
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { }
  }

  /* ────────────────────────── 여행 회화 (양쪽 언어 함께) ────────────────────────── */
  var phraseCache = {};          /* { 'en': { '화장실이 어디예요?': 'Where is the toilet?' } } */
  var phraseSeq = 0;

  function loadPhraseCache(lang) {
    if (phraseCache[lang]) return phraseCache[lang];
    var o = {};
    try { o = JSON.parse(store.get('phrases.' + lang, '{}')) || {}; } catch (e) { o = {}; }
    phraseCache[lang] = o;
    return o;
  }

  function phraseForeign(full) {
    var c = loadPhraseCache(S.target);
    return c[full] || '';
  }

  function buildQuick() {
    var box = $('#quick');
    box.textContent = '';
    PHRASES.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-testid', 'quick-' + i);
      b.title = p.full;
      var k = document.createElement('span');
      k.className = 'qk';
      k.textContent = p.e + ' ' + p.s;
      var s = document.createElement('span');
      s.className = 'qs';
      s.textContent = p.full;
      var f = document.createElement('span');
      f.className = 'qf';
      f.setAttribute('data-testid', 'quick-foreign-' + i);
      b.appendChild(k);
      b.appendChild(s);
      b.appendChild(f);
      b.addEventListener('click', function () { usePhrase(p); });
      box.appendChild(b);
    });
    renderQuick();
  }

  function renderQuick() {
    var box = $('#quick');
    if (!box) return;
    var kids = box.children;
    for (var i = 0; i < PHRASES.length && i < kids.length; i++) {
      var f = kids[i].querySelector('.qf');
      var v = phraseForeign(PHRASES[i].full);
      f.textContent = v || '…';
      f.classList.toggle('pending', !v);
    }
  }

  /** 고른 언어로 회화 예문을 한 번씩 옮겨 저장해 둔다(다음부터는 저장된 것을 바로 씀). */
  function ensurePhrases() {
    var lang = S.target;
    var seq = ++phraseSeq;
    var todo = PHRASES.filter(function (p) { return !phraseForeign(p.full); });
    if (!todo.length) { renderQuick(); return; }
    var i = 0;
    function step() {
      if (seq !== phraseSeq) return;                 /* 언어가 바뀌었으면 멈춘다 */
      if (i >= todo.length) { return; }
      var p = todo[i++];
      translate(p.full, 'ko', lang).then(function (tr) {
        if (seq !== phraseSeq) return;
        if (tr.ok) {
          var c = loadPhraseCache(lang);
          c[p.full] = tr.text;
          store.set('phrases.' + lang, JSON.stringify(c));
          renderQuick();
          step();
        } else {
          /* 연결이 안 되면 여기서 멈추고, 칩은 '…' 로 둔다 */
          renderQuick();
        }
      });
    }
    step();
    step();                                           /* 두 개씩 나란히 */
  }

  function usePhrase(p) {
    if (rec.busy || rec.active || rec.waiting) { toast('지금은 통역 중이에요'); return; }
    var known = phraseForeign(p.full);
    var tl = S.target;
    if (known) {
      addMessage({ dir: 'me', src: p.full, srcLang: 'ko', dst: known, dstLang: tl, engine: 'phrase' });
      speak(known, tl);
      return;
    }
    rec.busy = true;
    lastReq = { side: 'me', engine: 'stt' };
    refreshRecUI();
    translate(p.full, 'ko', tl).then(function (tr) {
      rec.busy = false;
      refreshRecUI();
      if (!tr.ok) { toast('인터넷이 없어 번역하지 못했어요. 연결되면 바로 통역됩니다.'); return; }
      var c = loadPhraseCache(tl);
      c[p.full] = tr.text;
      store.set('phrases.' + tl, JSON.stringify(c));
      renderQuick();
      addMessage({ dir: 'me', src: p.full, srcLang: 'ko', dst: tr.text, dstLang: tl, engine: 'phrase' });
      speak(tr.text, tl);
    });
  }

  /* ────────────────────────── 녹음 상태 ────────────────────────── */
  var rec = { active: false, waiting: false, busy: false, side: null, engine: 'stt', t0: 0, timer: null, fallback: false };
  var lastReq = { side: 'other', engine: 'stt' };

  var WAVE = [0.5, 0.85, 1, 0.7, 0.95, 0.6, 0.8, 1, 0.55];

  function buildWave() {
    var w = $('#wave');
    w.textContent = '';
    for (var i = 0; i < WAVE.length; i++) w.appendChild(document.createElement('i'));
  }

  function setWave(v) {
    var bars = $('#wave').children;
    for (var i = 0; i < bars.length; i++) {
      var hgt = 4 + Math.round(Math.min(1, Math.max(0, v)) * 15 * WAVE[i]);
      bars[i].style.height = hgt + 'px';
    }
  }

  function elapsed() {
    if (!rec.t0) return '0:00';
    var s = Math.floor((Date.now() - rec.t0) / 1000);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function updateLive() { $('#liveTm').textContent = elapsed(); }

  function refreshRecUI() {
    var bo = $('#btnOther'), bm = $('#btnMe');
    var stO = rec.active && rec.side === 'other' ? 'rec' : (rec.waiting && rec.side === 'other' ? 'wait' : (rec.busy ? 'busy' : 'idle'));
    var stM = rec.active && rec.side === 'me' ? 'rec' : (rec.waiting && rec.side === 'me' ? 'wait' : (rec.busy ? 'busy' : 'idle'));
    bo.setAttribute('data-state', stO);
    bm.setAttribute('data-state', stM);

    $('#live').hidden = !(rec.active || rec.waiting);
    $('#liveWho').textContent = rec.side === 'me' ? '내 말 녹음 중' : '상대방 말 듣는 중';
    if (rec.waiting) $('#liveWho').textContent = rec.fallback ? '기본 탑재로 다시 듣는 중' : '마이크를 여는 중';
    $('#oTitle').textContent = rec.active && rec.side === 'other' ? '듣는 중 — 눌러서 마침'
      : (rec.busy && lastReq.side === 'other' ? '통역하는 중…' : '상대방 말 듣기');
    $('#mTitle').textContent = rec.active && rec.side === 'me' ? '녹음 중 — 눌러서 마침'
      : (rec.busy && lastReq.side === 'me' ? '통역하는 중…' : '내가 말하기');
    if (!rec.active) setWave(0);
  }

  function beginTimer() {
    rec.t0 = Date.now();
    clearInterval(rec.timer);
    rec.timer = setInterval(updateLive, 250);
    updateLive();
  }

  function endTimer() {
    clearInterval(rec.timer);
    rec.timer = null;
    rec.t0 = 0;
  }

  function sttAvailable() {
    if (hasApp) { try { return window.AndroidApp.sttAvailable() === 'true'; } catch (e) { } }
    return true;
  }

  function geminiPrompt(side) {
    var tl = targetLang();
    if (side === 'other') {
      return '너는 여행지에서 쓰는 실시간 통역기다. 첨부한 녹음은 상대방이 말한 소리다. ' +
        '여행지에서 고른 언어는 ' + tl.n + '(' + tl.c + ') 이지만 실제로 다른 언어일 수 있으니 소리를 듣고 스스로 판별하라. ' +
        '다음 형식의 JSON 하나만 출력하고 다른 말은 절대 쓰지 마라: ' +
        '{"language":"말한 언어의 ISO 639-1 코드(en, ja, zh-CN, th, vi, es, fr, de, id, it, ru, pt, ar, ko 중 하나)",' +
        '"transcript":"들은 말을 원어 그대로 받아쓴 문장","korean":"자연스럽고 정확한 한국어 번역"}. ' +
        '알아듣지 못했으면 transcript 를 빈 문자열로, korean 에 "다시 말씀해 주세요." 를 넣어라.';
    }
    return '너는 여행지에서 쓰는 실시간 통역기다. 첨부한 녹음은 한국어로 말한 소리다. ' +
      '다음 형식의 JSON 하나만 출력하고 다른 말은 절대 쓰지 마라: ' +
      '{"language":"ko","transcript":"한국어 발화 그대로",' +
      '"translated":"' + tl.nn + '로 옮긴 자연스러운 번역"}. ' +
      '의미를 정확히 살리고, 여행에서 바로 쓸 수 있는 짧고 자연스러운 문장으로 옮겨라.';
  }

  /** 녹음을 시작한다. opt.engine 으로 엔진을 고정할 수 있고,
   *  opt.fallback 이면 Gemini 실패 뒤 기본 탑재로 이어 듣는 중이라는 뜻이다. */
  function startSide(side, opt) {
    opt = opt || {};
    if (rec.busy) return;
    if (rec.active || rec.waiting) { stopSide(); return; }
    rec.engine = opt.engine || engineFor(side);
    rec.fallback = !!opt.fallback;
    rec.side = side;
    lastReq = { side: side, engine: rec.engine };
    $('#livePart').textContent = '';

    if (!hasSpeech) {                       /* 브라우저 시험용 */
      rec.active = true;
      beginTimer();
      refreshRecUI();
      setWave(0.35);
      return;
    }
    var res = null;
    try { res = window.AndroidSpeech.start(side, S.target, rec.engine, geminiPrompt(side)); } catch (e) { res = null; }
    var r = null;
    try { r = res ? JSON.parse(res) : null; } catch (e) { r = null; }
    if (r && r.ok === false) {
      if (r.reason === 'permission') {
        rec.waiting = true;
        refreshRecUI();
        toast('마이크 권한을 허용해 주세요');
        return;
      }
      if (r.reason === 'busy') { toast('아직 처리 중이에요. 잠깐만 기다려 주세요.'); return; }
      if (r.reason === 'noservice') {
        /* 폰에 음성인식이 없으면 — Gemini 가 되면 조용히 그쪽으로, 아니면 글자 입력 안내만 */
        if (S.engineMode !== 'builtin' && geminiUsable()) {
          startSide(side, { engine: 'gemini', fallback: true });
          return;
        }
        noteEngine('이 폰에는 음성인식이 없어요 — 글자로 입력하면 바로 통역됩니다');
        return;
      }
      if (r.reason === 'no_key') {
        /* 키가 비어 있었음 — 알리지 않고 기본 탑재로 이어 간다 */
        markGeminiDown('no_key');
        if (sttAvailable()) { startSide(side, { engine: 'stt', fallback: true }); return; }
        noteEngine('글자로 입력하면 바로 통역됩니다');
        return;
      }
      toast('녹음을 시작하지 못했어요');
      return;
    }
    rec.waiting = true;                      /* onStarted 가 올 때까지 대기 */
    refreshRecUI();
  }

  function stopSide() {
    if (rec.waiting && !rec.active) {        /* 시작 전이면 그냥 취소 */
      rec.waiting = false;
      if (hasSpeech) { try { window.AndroidSpeech.cancel(); } catch (e) { } }
      refreshRecUI();
      return;
    }
    if (!rec.active) return;
    var side = rec.side;
    rec.active = false;
    endTimer();
    if (hasSpeech) {
      try { window.AndroidSpeech.stop(); } catch (e) { }
      rec.busy = true;
      refreshRecUI();
      setTimeout(function () { if (rec.busy) { rec.busy = false; refreshRecUI(); } }, 22000);
    } else {
      devFinish(side);
    }
    refreshRecUI();
  }

  function cancelAll() {
    rec.active = false;
    rec.waiting = false;
    rec.busy = false;
    rec.fallback = false;
    endTimer();
    setWave(0);
    refreshRecUI();
  }

  /** Gemini 가 응답하지 않을 때 — 경고 없이 기본 탑재(폰 음성인식)로 이어 듣는다. */
  function continueWithBuiltin(side) {
    if (document.hidden || tab !== 'voice') return;
    if (sttAvailable()) {
      noteEngine('기본 탑재 모드로 이어서 듣습니다 — 한 번 더 말씀해 주세요');
      setTimeout(function () { startSide(side, { engine: 'stt', fallback: true }); }, 90);
      return;
    }
    noteEngine('Gemini 응답이 없어 글자로 입력하면 바로 통역됩니다');
  }

  /** 녹음 버튼 하나의 조작을 붙인다. 톡(짧게) = 시작/마침, 길게 누름 = 떼면 마침. */
  function pressStart(side) {
    if (rec.busy) { toast('지금은 통역 중이에요'); return; }
    if (rec.active || rec.waiting) {
      if (rec.side === side) { stopSide(); return; }
      stopSide();
      setTimeout(function () { startSide(side); }, 320);
      return;
    }
    startSide(side);
  }

  function wireTalkBtn(el, side) {
    var t0 = 0, holding = false;
    el.addEventListener('pointerdown', function (e) {
      if (e && e.button > 0) return;
      t0 = Date.now();
      holding = true;
      pressStart(side);
    });
    el.addEventListener('pointerup', function () {
      if (!holding) return;
      holding = false;
      if (Date.now() - t0 > 400 && rec.active && rec.side === side) stopSide();
    });
    el.addEventListener('pointercancel', function () { holding = false; });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('click', function (e) {
      if (e && e.detail === 0) pressStart(side);   /* 키보드·보조기기 */
    });
  }

  /* ────────────────────────── 결과 처리 ────────────────────────── */
  function failEnd(message) {
    rec.active = false;
    rec.waiting = false;
    rec.busy = false;
    endTimer();
    setWave(0);
    refreshRecUI();
    if (message) toast(message);
  }

  /** 어떤 언어든 → 한국어. 이미 한국어면 상대 언어로. */
  function receiveForeign(text, hint, engine) {
    rec.busy = true;
    refreshRecUI();
    translate(text, 'auto', 'ko').then(function (tr) {
      var detected = (tr.ok && tr.detected) ? tr.detected : (hint || guessLang(text));
      if (!tr.ok) {
        rec.busy = false;
        refreshRecUI();
        toast('인터넷이 없어 번역하지 못했어요. 연결되면 바로 통역됩니다.');
        addMessage({ dir: 'other', src: text, srcLang: detected, dst: text, dstLang: detected, engine: 'raw' });
        return;
      }
      if (String(detected).indexOf('ko') === 0) {
        /* 들은 말이 사실 한국어였다 → 상대 언어로 옮겨 준다 */
        translate(text, 'ko', S.target).then(function (tr2) {
          rec.busy = false;
          refreshRecUI();
          if (!tr2.ok) { toast('인터넷이 없어 번역하지 못했어요.'); return; }
          addMessage({ dir: 'me', src: text, srcLang: 'ko', dst: tr2.text, dstLang: S.target, engine: engine });
          if (S.autoSpeak) speak(tr2.text, S.target);
        });
        return;
      }
      rec.busy = false;
      refreshRecUI();
      addMessage({ dir: 'other', src: text, srcLang: detected, dst: tr.text, dstLang: 'ko', engine: engine });
      if (S.autoSpeak) speak(tr.text, 'ko');
    });
  }

  function receiveMine(text, engine) {
    rec.busy = true;
    refreshRecUI();
    translate(text, 'ko', S.target).then(function (tr) {
      rec.busy = false;
      refreshRecUI();
      if (!tr.ok) {
        toast('인터넷이 없어 번역하지 못했어요. 연결되면 바로 통역됩니다.');
        return;
      }
      addMessage({ dir: 'me', src: text, srcLang: 'ko', dst: tr.text, dstLang: S.target, engine: engine });
      if (S.autoSpeak) speak(tr.text, S.target);
    });
  }

  /** 글자로 통역 — 한국어면 상대 언어로, 그 밖의 언어면 무조건 한국어로. */
  function submitText() {
    var t = ($('#txtInput').value || '').trim();
    if (!t) return;
    if (rec.busy || rec.active || rec.waiting) { toast('지금은 통역 중이에요'); return; }
    $('#txtInput').value = '';
    if (isKorean(t)) {
      receiveMine(t, 'text');
      return;
    }
    /* 붙여 넣은 외국어 — 언어를 고르지 않아도 sl=auto 로 한국어가 된다 */
    rec.busy = true;
    lastReq = { side: 'other', engine: 'stt' };
    refreshRecUI();
    translate(t, 'auto', 'ko').then(function (tr) {
      rec.busy = false;
      refreshRecUI();
      if (!tr.ok) { toast('인터넷이 없어 번역하지 못했어요. 연결되면 바로 통역됩니다.'); return; }
      var detected = tr.detected || guessLang(t);
      if (String(detected).indexOf('ko') === 0) {
        receiveMine(t, 'text');
        return;
      }
      addMessage({ dir: 'other', src: t, srcLang: detected, dst: tr.text, dstLang: 'ko', engine: 'text' });
      speak(tr.text, 'ko');
    });
  }

  /* ────────────────────────── 사진으로 통역 ────────────────────────── */
  var photo = {
    img: null, rect: { w: 0, h: 0 }, bbox: null, strokes: [], drawing: false,
    dir: 'f2k', busy: false, last: null, crop: null
  };

  function setStatus(msg) {
    $('#pstatus').textContent = msg || '';
  }

  function layoutPhoto() {
    var pwrap = $('#pwrap');
    if ($('#viewPhoto').hidden || !photo.img || pwrap.hidden) return;
    var box = $('#pstage');
    var availW = Math.max(80, box.clientWidth - 24);
    var availH = Math.max(80, box.clientHeight - 18);
    var iw = photo.img.naturalWidth || photo.img.width;
    var ih = photo.img.naturalHeight || photo.img.height;
    var s = Math.min(availW / iw, availH / ih);
    var w = Math.max(40, Math.round(iw * s));
    var h = Math.max(40, Math.round(ih * s));
    pwrap.style.width = w + 'px';
    pwrap.style.height = h + 'px';
    photo.rect = { w: w, h: h };
    var cv = $('#psel');
    var dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    var ctx = cv.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawSel();
  }

  function redrawSel() {
    var cv = $('#psel');
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    var w = photo.rect.w, h = photo.rect.h;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 26;
    ctx.strokeStyle = 'rgba(255,150,60,0.34)';
    photo.strokes.forEach(function (st) {
      if (st.length === 1) {
        ctx.beginPath();
        ctx.arc(st[0].x, st[0].y, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,150,60,0.34)';
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(st[0].x, st[0].y);
      for (var i = 1; i < st.length; i++) ctx.lineTo(st[i].x, st[i].y);
      ctx.stroke();
    });
    if (photo.bbox) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(226,84,12,0.95)';
      ctx.strokeRect(photo.bbox.x, photo.bbox.y, photo.bbox.w, photo.bbox.h);
      ctx.restore();
    }
  }

  function canvasPoint(e) {
    var cv = $('#psel');
    var r = cv.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(photo.rect.w, (e.clientX - r.left))),
      y: Math.max(0, Math.min(photo.rect.h, (e.clientY - r.top)))
    };
  }

  function extendBox(pt) {
    var b = photo.bbox;
    if (!b) { photo.bbox = { x: pt.x, y: pt.y, w: 0, h: 0 }; return; }
    var x2 = Math.max(b.x + b.w, pt.x), y2 = Math.max(b.y + b.h, pt.y);
    b.x = Math.min(b.x, pt.x);
    b.y = Math.min(b.y, pt.y);
    b.w = x2 - b.x;
    b.h = y2 - b.y;
  }

  function onDown(e) {
    if (photo.busy || !photo.img) return;
    e.preventDefault();
    try { $('#psel').setPointerCapture(e.pointerId); } catch (err) { }
    photo.drawing = true;
    photo.strokes = [[canvasPoint(e)]];
    photo.bbox = null;
    extendBox(photo.strokes[0][0]);
    redrawSel();
  }

  function onMove(e) {
    if (!photo.drawing) return;
    e.preventDefault();
    var pt = canvasPoint(e);
    var st = photo.strokes[photo.strokes.length - 1];
    var last = st[st.length - 1];
    if (Math.abs(pt.x - last.x) + Math.abs(pt.y - last.y) < 2) return;
    st.push(pt);
    extendBox(pt);
    redrawSel();
  }

  function onUp(e) {
    if (!photo.drawing) return;
    photo.drawing = false;
    try { $('#psel').releasePointerCapture(e.pointerId); } catch (err) { }
    var b = photo.bbox;
    if (!b) return;
    if (b.w < 10 || b.h < 10) {
      /* 톡 누른 경우 — 그 자리 한 줄만큼 넉넉히 잡는다 */
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      var bw = Math.min(photo.rect.w, Math.max(120, photo.rect.w * 0.55));
      var bh = Math.min(photo.rect.h, 46);
      b = {
        x: Math.max(0, Math.min(photo.rect.w - bw, cx - bw / 2)),
        y: Math.max(0, Math.min(photo.rect.h - bh, cy - bh / 2)),
        w: bw, h: bh
      };
      photo.bbox = b;
      redrawSel();
    }
    runPhoto(b);
  }

  function cropData(bbox) {
    var img = photo.img;
    var scale = (img.naturalWidth || img.width) / Math.max(1, photo.rect.w);
    var pad = 6;
    var sx = Math.max(0, (bbox.x - pad) * scale);
    var sy = Math.max(0, (bbox.y - pad) * scale);
    var sw = Math.min((img.naturalWidth || img.width) - sx, (bbox.w + pad * 2) * scale);
    var sh = Math.min((img.naturalHeight || img.height) - sy, (bbox.h + pad * 2) * scale);
    if (sw < 4 || sh < 4) return null;
    var out = Math.min(1, 1400 / Math.max(sw, sh));
    var cw = Math.max(2, Math.round(sw * out)), ch = Math.max(2, Math.round(sh * out));
    var c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    var cx = c.getContext('2d');
    cx.fillStyle = '#ffffff';
    cx.fillRect(0, 0, cw, ch);
    cx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    return { dataUrl: c.toDataURL('image/jpeg', 0.85), w: cw, h: ch };
  }

  function geminiPhotoPrompt(dir) {
    var tl = targetLang();
    if (dir === 'f2k') {
      return '이 사진은 여행지에서 찍은 사진이고, 표시된 부분의 글자를 읽어야 한다. ' +
        '언어는 스스로 판별하라(베트남어, 중국어·한자, 러시아어, 스페인어, 아랍어, 일본어, 태국어, 프랑스어, 독일어 등 무엇이든). ' +
        '글자를 정확히 읽고 자연스러운 한국어로 옮겨라. 다음 형식의 JSON 하나만 출력하라: ' +
        '{"language":"글자의 언어 ISO 639-1 코드","text":"사진 속 글자 그대로(줄바꿈은 \\n)","translation":"자연스러운 한국어 번역"}. ' +
        '글자가 없으면 text 를 빈 문자열로, translation 도 빈 문자열로 두어라.';
    }
    return '이 사진은 여행지에서 찍은 사진이고, 표시된 부분의 한국어 글자를 읽어 ' + tl.nn + '(' + tl.c + ')로 옮겨야 한다. ' +
      '다음 형식의 JSON 하나만 출력하라: ' +
      '{"language":"ko","text":"사진 속 한국어 글자 그대로","translation":"' + tl.nn + '로 옮긴 자연스러운 번역"}. ' +
      '글자가 없으면 text 를 빈 문자열로 두어라.';
  }

  var visionSeq = 0, visionWait = {};

  function visionAnalyze(prompt, dataUrl) {
    var b64 = String(dataUrl).replace(/^data:image\/[a-z]+;base64,/, '');
    if (!hasVision) return Promise.reject(new Error('no_vision'));
    return new Promise(function (resolve, reject) {
      var id = 'v' + (++visionSeq);
      visionWait[id] = { resolve: resolve, reject: reject };
      try { window.AndroidVision.analyze(id, prompt, b64); } catch (e) { delete visionWait[id]; reject(e); return; }
      setTimeout(function () {
        if (visionWait[id]) { delete visionWait[id]; reject(new Error('timeout')); }
      }, 65000);
    });
  }

  function ocrLangFor(code) {
    var map = {
      ko: 'kor', en: 'eng', ja: 'jpn', 'zh-CN': 'chi_sim', zh: 'chi_sim', th: 'tha', vi: 'vie',
      es: 'spa', fr: 'fra', de: 'deu', id: 'ind', ind: 'ind', it: 'ita', ru: 'rus', pt: 'por', ar: 'ara'
    };
    return map[code] || 'eng';
  }

  /** 폰 안 OCR — Tesseract.js (무료·무제한, 키 없이).
   *  코어·워커·기본 학습데이터(eng·kor)는 앱 안에 들어 있고, 나머지 언어는 처음 쓸 때만
   *  인터넷에서 받아 폰(IndexedDB)에 저장해 두므로 다음부터는 바로 읽는다. */
  var APPBASE = (function () {
    try { return new URL('.', window.location.href).href; } catch (e) { return ''; }
  })();
  var ocrWorkers = {};          /* { kor: worker } — 언어별로 만들어 둔다 */
  var ocrOrder = [];
  var ocrProgress = 0;

  function ocrWorker(lang) {
    if (ocrWorkers[lang]) return Promise.resolve(ocrWorkers[lang]);
    if (typeof window.Tesseract === 'undefined') return Promise.reject(new Error('ocr_missing'));
    function options(blob) {
      return {
        workerPath: APPBASE + 'vendor/worker_ocr.js',
        corePath: APPBASE + 'vendor/',
        langPath: APPBASE + 'vendor/lang/',
        gzip: true,
        cacheMethod: 'write',
        workerBlobURL: !!blob,
        logger: function (m) {
          if (m && m.status === 'recognizing text') {
            ocrProgress = 0.35 + (m.progress || 0) * 0.65;
          } else if (m && m.status && m.progress >= 0 && m.progress < 1) {
            ocrProgress = 0.35 * (m.progress || 0);
          }
          if (photo.busy && ocrProgress > 0) setStatus('글자를 읽는 중… ' + Math.round(Math.min(1, ocrProgress) * 100) + '%');
        }
      };
    }
    var p = window.Tesseract.createWorker(lang, 1, options(false)).catch(function () {
      return window.Tesseract.createWorker(lang, 1, options(true));   /* 워커를 blob 으로 */
    });
    return p.then(function (w) {
      ocrWorkers[lang] = w;
      ocrOrder.push(lang);
      while (ocrOrder.length > 3) {            /* 너무 많이 들고 있지 않는다 */
        var old = ocrOrder.shift();
        var ow = ocrWorkers[old];
        delete ocrWorkers[old];
        try { if (ow) ow.terminate(); } catch (e) { }
      }
      return w;
    });
  }

  function cleanOcr(text) {
    return String(text || '')
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0; })
      .join('\n')
      .trim();
  }

  /** 잘라 낸 사진을 글자 읽기에 좋게 만든다 — 회색조 + 명암 펼치기 + 작으면 키우기. */
  function enhanceForOcr(dataUrl) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        try {
          var scale = Math.min(2.2, Math.max(1, 1000 / Math.max(1, im.width)));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.width * scale));
          c.height = Math.max(1, Math.round(im.height * scale));
          var ctx = c.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(im, 0, 0, c.width, c.height);
          var d = ctx.getImageData(0, 0, c.width, c.height);
          var px = d.data;
          var lo = 255, hi = 0, g = new Uint8ClampedArray(px.length / 4), i, j, v;
          for (i = 0, j = 0; i < px.length; i += 4, j++) {
            v = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
            g[j] = v;
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          var span = Math.max(1, hi - lo);
          for (i = 0, j = 0; i < px.length; i += 4, j++) {
            v = Math.max(0, Math.min(255, ((g[j] - lo) * 255) / span));
            px[i] = px[i + 1] = px[i + 2] = v;
          }
          ctx.putImageData(d, 0, 0);
          resolve(c.toDataURL('image/png'));
        } catch (e) {
          resolve(dataUrl);
        }
      };
      im.onerror = function () { resolve(dataUrl); };
      im.src = dataUrl;
    });
  }

  /** 고른 언어로 먼저 읽고, 글자가 없으면 다음 언어로 한 번 더 시도한다. */
  function tessRead(dataUrl, langs) {
    var list = [];
    langs.forEach(function (l) { if (l && list.indexOf(l) < 0) list.push(l); });
    var i = 0;
    function attempt() {
      if (i >= list.length) return Promise.reject(new Error('empty'));
      var lang = list[i++];
      return ocrWorker(lang).then(function (w) {
        if (w) {
          try { w.setParameters({ tessedit_pageseg_mode: '6' }); } catch (e) { }
        }
        return w.recognize(dataUrl);
      }).then(function (r) {
        var t = cleanOcr(r && r.data ? r.data.text : '');
        if (t) return t;
        return attempt();
      }).catch(function (e) {
        var msg = String((e && e.message) || e);
        if (msg.indexOf('ocr_missing') >= 0) throw e;
        if (/TesseractCore|WebAssembly|wasm|not found on the server|core/i.test(msg)) throw new Error('ocr_core');
        if (msg.indexOf('lang_missing') >= 0 || /Failed to fetch|NetworkError|traineddata/i.test(msg)) throw new Error('ocr_network');
        return attempt();
      });
    }
    return attempt();
  }

  function runPhoto(bbox) {
    var crop = cropData(bbox);
    if (!crop) { setStatus('조금 더 크게 문질러 주세요'); return; }
    photo.busy = true;
    photo.crop = { w: crop.w, h: crop.h };
    ocrProgress = 0;
    var dir = photo.dir;

    if (wantsGemini()) {
      setStatus('사진을 읽는 중… (제미나이)');
      visionAnalyze(geminiPhotoPrompt(dir), crop.dataUrl).then(function (raw) {
        var obj = null;
        try { obj = parseGeminiText(raw); } catch (e) { obj = null; }
        if (!obj || (!obj.text && !obj.translation)) throw new Error('empty');
        markGeminiUp();
        finishPhoto({
          dir: dir,
          lang: obj.language || (dir === 'f2k' ? guessLang(obj.text || '') : 'ko'),
          src: String(obj.text || '').trim(),
          dst: String(obj.translation || '').trim(),
          engine: 'gemini'
        });
      }).catch(function (e) {
        var why = String((e && e.message) || e);
        if (why === 'empty') { failPhoto('글자를 찾지 못했어요. 글자 위를 조금 더 크게 문질러 보세요.'); return; }
        if (why !== 'no_vision') markGeminiDown(why);       /* 키·한도·연결 문제 → 잠시 쉼 */
        /* 경고 없이 같은 사진을 폰 안 OCR 로 다시 읽는다 */
        setStatus('폰 안에서 읽는 중…');
        photoOcr(crop, dir);
      });
      return;
    }

    photoOcr(crop, dir);
  }

  /** 기본 탑재 — 폰 안 OCR(Tesseract) → 무료 번역. 키 없이·Gemini 가 안 될 때. */
  function photoOcr(crop, dir) {
    setStatus('글자를 읽는 중… (폰 안 OCR)');
    var hint = dir === 'f2k' ? S.target : 'ko';
    var langs = dir === 'f2k' ? [ocrLangFor(hint), 'eng'] : ['kor'];
    enhanceForOcr(crop.dataUrl).then(function (img) {
      return tessRead(img, langs);
    }).then(function (text) {
      setStatus('번역하는 중…');
      return translate(text, dir === 'f2k' ? 'auto' : 'ko', dir === 'f2k' ? 'ko' : S.target)
        .then(function (tr) {
          if (!tr.ok) throw new Error('translate');
          finishPhoto({
            dir: dir,
            lang: dir === 'f2k' ? (tr.detected || guessLang(text)) : 'ko',
            src: text,
            dst: tr.text,
            engine: 'tesseract'
          });
        });
    }).catch(function (e) {
      var msg = String((e && e.message) || e);
      if (/empty/.test(msg)) failPhoto('글자를 찾지 못했어요. 글자 위를 조금 더 크게 문질러 보세요.');
      else if (msg === 'translate') failPhoto('인터넷이 없어 번역하지 못했어요. 연결되면 바로 통역됩니다.');
      else if (msg === 'ocr_missing' || msg === 'ocr_core')
        failPhoto('이 폰에서는 사진 글자 읽기를 쓸 수 없어요.');
      else if (msg === 'ocr_network')
        failPhoto('이 언어의 글자 읽기 데이터를 받지 못했어요. 연결되면 다시 시도합니다.');
      else failPhoto('사진 글자를 읽지 못했어요. 표시를 다시 해 보세요.');
    });
  }

  function finishPhoto(r) {
    photo.busy = false;
    photo.last = r;
    $('#presult').hidden = false;
    $('#prText').textContent = r.dst;
    $('#prSrc').textContent = r.src;
    $('#prLang').textContent = nameOf(r.dir === 'f2k' ? r.lang : 'ko') + (r.engine === 'gemini' ? ' · 제미나이' : ' · 폰 안 OCR');
    $('#prTime').textContent = hhmm();
    setStatus(r.engine === 'gemini' ? '제미나이로 읽었어요' : '폰 안에서 읽었어요 — 무료·무제한');
    speak(r.dst, r.dir === 'f2k' ? 'ko' : S.target);
  }

  function failPhoto(msg) {
    photo.busy = false;
    setStatus(msg || '');      /* 경고창·토스트 대신 상태 줄로만 알린다 */
  }

  /** 사진(data URL)을 화면에 올리고 문지르기 캔버스를 준비한다. */
  function setPhotoDataUrl(url, cb) {
    var img = new Image();
    img.onload = function () {
      photo.img = img;
      photo.strokes = [];
      photo.bbox = null;
      photo.last = null;
      photo.crop = null;
      $('#pempty').hidden = true;
      $('#pwrap').hidden = false;
      $('#pimg').src = String(url);
      $('#btnChange').hidden = false;
      $('#btnRetry').hidden = false;
      $('#presult').hidden = true;
      setStatus('손가락으로 문지르세요');
      layoutPhoto();
      if (cb) cb();
    };
    img.onerror = function () { toast('사진을 열지 못했어요. 다른 사진을 골라 주세요.'); };
    img.src = String(url);
  }

  function setPhotoFile(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () { setPhotoDataUrl(String(r.result)); };
    r.onerror = function () { toast('사진을 읽지 못했어요.'); };
    r.readAsDataURL(file);
  }

  function resetSelection() {
    photo.strokes = [];
    photo.bbox = null;
    redrawSel();
    $('#presult').hidden = true;
    setStatus('손가락으로 문지르세요');
  }

  function pickPhoto(capture) {
    var input = capture ? $('#fileCam') : $('#fileGal');
    if (!input) return;
    try { input.value = ''; } catch (e) { }
    input.click();
  }

  /* ────────────────────────── 화면 표시(기본·상세) ────────────────────────── */
  /** 기본 표시 = 번역 결과(큰 글씨), 상세 표시 = 원문·언어·시각·버튼.
   *  둘은 따로 켜고 끌 수 있고, 고른 상태는 store(폰 안 저장소/localStorage)에 남는다. */
  function applyView() {
    var b = !!S.showBasic, d = !!S.showDetail;
    document.body.classList.toggle('no-basic', !b);
    document.body.classList.toggle('no-detail', !d);
    var hint = $('#viewHint');
    if (hint) hint.hidden = (b || d);
    var bs = [$('#swBasic'), $('#swBasic2')];
    for (var i = 0; i < bs.length; i++) if (bs[i]) bs[i].setAttribute('aria-checked', b ? 'true' : 'false');
    var ds = [$('#swDetail'), $('#swDetail2')];
    for (var j = 0; j < ds.length; j++) if (ds[j]) ds[j].setAttribute('aria-checked', d ? 'true' : 'false');
  }

  function toggleView(which) {
    if (which === 'basic') S.showBasic = !S.showBasic;
    else S.showDetail = !S.showDetail;
    store.set(which === 'basic' ? 'showBasic' : 'showDetail',
      (which === 'basic' ? S.showBasic : S.showDetail) ? '1' : '0');
    applyView();
    toast((which === 'basic' ? '기본 표시 ' : '상세 표시 ') +
      ((which === 'basic' ? S.showBasic : S.showDetail) ? '켜짐' : '꺼짐'));
  }

  function setViewPop(open) {
    var p = $('#viewPop');
    if (!p) return;
    p.hidden = !open;
    var b = $('#viewBtn');
    if (b) {
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.setAttribute('aria-pressed', open ? 'true' : 'false');
    }
  }

  /* ────────────────────────── 설정 ────────────────────────── */
  function openSettings() {
    setViewPop(false);
    syncSettings();
    $('#backdrop').hidden = false;
    $('#sheet').hidden = false;
  }
  function closeSettings() {
    $('#backdrop').hidden = true;
    $('#sheet').hidden = true;
  }

  function syncSettings() {
    var hasKey = !!S.geminiKey;
    $('#ocrDesc').textContent = '폰 안 OCR(Tesseract) 14개 언어 — 무료·무제한, 키 없이 동작합니다.' +
      (hasKey ? ' (제미나이를 쓸 수 있으면 그쪽이 먼저 읽습니다)' : '');
    $('#keyInput').value = '';
    $('#keyInput').placeholder = hasKey ? '키가 저장되어 있어요 (새 키를 넣으면 바뀝니다)' : 'Gemini API 키 (AIza…) — 선택';
    $('#swAuto').setAttribute('aria-checked', S.autoSpeak ? 'true' : 'false');
    $('#swVol').setAttribute('aria-checked', S.volKeys ? 'true' : 'false');
    $('#speed').value = String(S.rate);
    $('#speedLb').textContent = S.rate.toFixed(1) + 'x';
    applyView();
    updateHistCount();
    updateDockLabels();
    refreshModeUI();
  }

  /* ── 통역 엔진 모드 화면 ──────────────────────────────────────── */
  var noteTimer = null;
  function noteEngine(msg, ms) {
    var el = $('#engineNote');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
    clearTimeout(noteTimer);
    if (msg) noteTimer = setTimeout(function () { el.hidden = true; el.textContent = ''; }, ms || 5000);
  }

  function refreshModeUI() {
    var info = modeInfo(S.engineMode);
    var em = $('#modeEmoji'), lb = $('#modeLabel'), btn = $('#modeBtn');
    if (em) em.textContent = info.e;
    if (lb) lb.textContent = info.n;
    if (btn) {
      btn.title = info.d;
      btn.classList.toggle('on', wantsGemini());
    }
    var opts = document.querySelectorAll('#modePop [data-mode], #modeSeg [data-mode]');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-mode') === S.engineMode;
      opts[i].setAttribute('aria-checked', on ? 'true' : 'false');
      var ck = opts[i].querySelector('.mo-ck');
      if (ck) ck.textContent = on ? '✓' : '';
    }
    var chip = $('#engineChip'), name = $('#engineName'), desc = $('#engineDesc'), now = $('#engineNow');
    var live = wantsGemini();
    if (chip) {
      chip.textContent = live ? '제미나이' : '기본';
      chip.classList.toggle('on', live);
    }
    if (name) name.textContent = live ? '제미나이 모드 (Gemini)' : '기본 탑재 모드';
    if (desc) desc.textContent = live
      ? '상대방 말을 녹음 소리로, 사진을 문지른 부분 그대로 Gemini 가 판독해 옮깁니다. 응답이 없으면 기본 탑재로 이어서 통역합니다.'
      : '폰의 음성인식 + 무료 번역 + 폰 안 OCR 로 통역합니다. 경고 없이 바로 이어 쓸 수 있습니다.';
    if (now) {
      var why = gem.why;
      var reason = /quota|429/.test(why) ? 'Gemini 무료 한도를 다 써서'
        : /bad_key|401|403|no_key/.test(why) ? 'Gemini 키가 막혀서'
          : 'Gemini 응답이 없어서';
      now.textContent =
        S.engineMode === 'builtin' ? '지금: 기본 탑재 — Gemini 를 부르지 않습니다.'
          : !S.geminiKey ? '지금: 기본 탑재 — Gemini 키가 없습니다. 키를 넣으면 자동으로 씁니다.'
            : live ? '지금: 제미나이 사용 가능 — 응답이 없으면 기본 탑재로 조용히 이어서 통역합니다.'
              : '지금: 기본 탑재로 동작 중 — ' + reason + ' 잠시 이어서 통역합니다.';
    }
    updateDockLabels();
  }

  function setMode(m, quiet) {
    var next = (m === 'gemini' || m === 'builtin') ? m : 'auto';
    if (next === S.engineMode) { refreshModeUI(); return; }
    S.engineMode = next;
    store.set('engineMode', next);
    refreshModeUI();
    if (next === 'builtin') {
      gem.downUntil = 0;
      gem.why = '';
      if (!quiet) noteEngine('기본 탑재 모드 — Gemini 없이 폰 안에서 통역합니다');
      return;
    }
    if (next === 'gemini') { gem.downUntil = 0; gem.why = ''; }   /* 다시 한 번 기회를 준다 */
    if (!quiet) noteEngine(modeInfo(next).e + ' ' + modeInfo(next).n + ' 모드로 바꿨어요');
    probeGemini();
  }

  /** 키가 살아 있는지 조용히 확인한다(모델 목록만 — 사용량을 쓰지 않는다). */
  var probeSeq = 0;
  function probeGemini(cb) {
    if (!S.geminiKey || S.engineMode === 'builtin') { refreshModeUI(); if (cb) cb(false); return; }
    var seq = ++probeSeq;
    var url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=' +
      encodeURIComponent(S.geminiKey);
    httpGet(url).then(function (raw) {
      if (seq !== probeSeq) return;
      var ok = false;
      try { var j = JSON.parse(raw); ok = !!(j && (j.models || !j.error)); } catch (e) { ok = false; }
      if (ok) markGeminiUp(); else markGeminiDown('bad_key');
      if (cb) cb(ok);
    }).catch(function (e) {
      if (seq !== probeSeq) return;
      var m = String((e && e.message) || e);
      var code = (m.match(/HTTP (\d{3})/) || [])[1] || '';
      if (code === '400' || code === '401' || code === '403') markGeminiDown('bad_key');
      else if (code === '429') markGeminiDown('quota');
      else markGeminiDown('network');
      if (cb) cb(false);
    });
  }

  function setModePop(open) {
    var p = $('#modePop');
    if (!p) return;
    p.hidden = !open;
    var b = $('#modeBtn');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) setViewPop(false);
  }

  function wireMode() {
    var btn = $('#modeBtn');
    if (btn) btn.addEventListener('click', function (e) {
      e.stopPropagation();
      setModePop($('#modePop').hidden);
    });
    var opts = document.querySelectorAll('#modePop [data-mode], #modeSeg [data-mode]');
    Array.prototype.forEach.call(opts, function (b) {
      b.addEventListener('click', function () {
        setMode(b.getAttribute('data-mode'));
        setModePop(false);
      });
    });
  }

  function wireSettings() {
    $('#setBtn').addEventListener('click', openSettings);
    $('#closeSet').addEventListener('click', closeSettings);
    $('#backdrop').addEventListener('click', closeSettings);

    $('#swBasic').addEventListener('click', function () { toggleView('basic'); });
    $('#swDetail').addEventListener('click', function () { toggleView('detail'); });
    $('#swBasic2').addEventListener('click', function () { toggleView('basic'); });
    $('#swDetail2').addEventListener('click', function () { toggleView('detail'); });
    $('#viewBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      setViewPop($('#viewPop').hidden);
    });
    document.addEventListener('click', function (e) {
      var p = $('#viewPop'), b = $('#viewBtn');
      if (p && !p.hidden && !p.contains(e.target) && !(b && b.contains(e.target))) setViewPop(false);
      var mp = $('#modePop'), mb = $('#modeBtn');
      if (mp && !mp.hidden && !mp.contains(e.target) && !(mb && mb.contains(e.target))) setModePop(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { setViewPop(false); setModePop(false); }
    });

    $('#keySave').addEventListener('click', function () {
      var v = ($('#keyInput').value || '').trim();
      if (v.length < 12) { toast('키를 붙여 넣어 주세요 (AIza… 로 시작합니다)'); return; }
      S.geminiKey = v;
      store.set('geminiKey', v);
      gem.downUntil = 0;
      gem.why = '';
      if (S.engineMode === 'builtin') S.engineMode = 'auto', store.set('engineMode', 'auto');
      $('#keyInput').value = '';
      refreshModeUI();
      probeGemini(function (ok) {
        noteEngine(ok ? '키를 저장했어요 — 제미나이로 통역합니다' : '키를 저장했어요 — 지금은 기본 탑재로 통역합니다', 6000);
      });
    });
    $('#keyClear').addEventListener('click', function () {
      S.geminiKey = '';
      store.remove('geminiKey');
      gem.downUntil = 0;
      gem.why = '';
      refreshModeUI();
      noteEngine('키를 지웠어요 — 기본 탑재로 통역합니다');
    });
    $('#swAuto').addEventListener('click', function () {
      S.autoSpeak = !S.autoSpeak;
      store.set('autoSpeak', S.autoSpeak ? '1' : '0');
      syncSettings();
    });
    $('#swVol').addEventListener('click', function () {
      S.volKeys = !S.volKeys;
      store.set('volKeys', S.volKeys ? '1' : '0');
      syncSettings();
    });
    $('#speed').addEventListener('input', function () {
      var v = parseFloat($('#speed').value) || 1;
      S.rate = Math.round(v * 10) / 10;
      $('#speedLb').textContent = S.rate.toFixed(1) + 'x';
      store.set('rate', String(S.rate));
    });
    $('#clearHist').addEventListener('click', function () {
      msgs = [];
      saveHistory();
      renderList();
      mirror.text = '';
      renderMirrorIdle();
      updateHistCount();
      toast('대화를 지웠어요');
    });
  }

  /* ────────────────────────── 안드로이드 → 화면 콜백 ────────────────────────── */
  window.__mt = {
    onStarted: function () {
      rec.waiting = false;
      rec.active = true;
      rec.busy = false;
      beginTimer();
      refreshRecUI();
      setWave(0.25);
    },
    onStartFailed: function (reason, message) {
      if (rec.fallback) { cancelAll(); return; }        /* 조용한 대체 중 실패 — 알리지 않는다 */
      failEnd(message || '녹음을 시작하지 못했어요');
    },
    onLevel: function (v) { if (rec.active) setWave(v); },
    onSpeechStart: function () { },
    onPartial: function (text) { if (text) $('#livePart').textContent = text; },
    onAutoStop: function () { if (rec.active) { noteEngine('1분이 지나 저절로 멈췄어요'); stopSide(); } },
    onStt: function (o) {
      if (!o) return;
      if (o.ok === false) {
        /* Gemini 실패 뒤 자동으로 열어 둔 마이크에서 아무 말도 못 들은 경우 — 조용히 끝낸다 */
        if (rec.fallback) { cancelAll(); return; }
        failEnd(o.message || '말을 알아듣지 못했어요. 다시 눌러 주세요.');
        return;
      }
      rec.fallback = false;
      var text = String(o.text || '').trim();
      rec.active = false;
      rec.waiting = false;
      endTimer();
      if (!text) { failEnd('말을 알아듣지 못했어요. 다시 눌러 주세요.'); return; }
      if (o.mode === 'me') receiveMine(text, 'stt');
      else receiveForeign(text, o.hint || '', 'stt');
    },
    onGemini: function (ok, status, bodyB64, seconds, error, model) {
      rec.active = false;
      rec.waiting = false;
      endTimer();
      var side = lastReq.side;
      if (!ok) {
        /* 키 없음·한도 초과·403·500·오프라인 — 알리지 않고 기본 탑재로 이어 간다. */
        rec.busy = false;
        refreshRecUI();
        markGeminiDown(error || ('http_' + status));
        continueWithBuiltin(side);
        return;
      }
      markGeminiUp();
      var obj = null;
      try { obj = parseGeminiText(b64ToText(bodyB64)); } catch (e) { obj = null; }
      rec.busy = false;
      if (!obj) {
        refreshRecUI();
        markGeminiDown('parse', 60000);
        continueWithBuiltin(side);
        return;
      }
      if (side === 'me') {
        var tr = obj.translated || '';
        if (!tr) { refreshRecUI(); noteEngine('다시 한 번 말씀해 주세요'); return; }
        addMessage({ dir: 'me', src: obj.transcript || '', srcLang: 'ko', dst: tr, dstLang: S.target, engine: 'gemini' });
        if (S.autoSpeak) speak(tr, S.target);
      } else {
        var src = String(obj.transcript || '').trim();
        var ko = String(obj.korean || '').trim();
        if (!src && !ko) { refreshRecUI(); noteEngine('다시 한 번 말씀해 달라고 해 보세요'); return; }
        var detected = obj.language || guessLang(src);
        addMessage({ dir: 'other', src: src, srcLang: detected, dst: ko || src, dstLang: 'ko', engine: 'gemini' });
        if (S.autoSpeak && ko) speak(ko, 'ko');
      }
    },
    onVision: function (id, ok, status, bodyB64, error, model) {
      var w = visionWait[id];
      if (!w) return;
      delete visionWait[id];
      if (!ok) { w.reject(new Error(error || ('HTTP ' + status))); return; }
      try { w.resolve(b64ToText(bodyB64)); } catch (e) { w.reject(e); }
    },
    onHttp: function (id, ok, status, b64, err) {
      var w = httpWait[id];
      if (!w) return;
      delete httpWait[id];
      if (!ok) { w.reject(new Error('HTTP ' + status + (err ? ' ' + err : ''))); return; }
      try { w.resolve(b64ToText(b64)); } catch (e) { w.reject(e); }
    },
    onTtsMissing: function (tag) {
      toast('이 폰에 ' + nameOf(tag) + ' 목소리가 없어 글자로만 보여 줍니다.');
    },
    onCameraReady: function (granted) {
      if (granted) {
        /* 권한을 받은 직후에는 웹 입력 클릭이 막히므로 네이티브 카메라를 연다 */
        try { window.AndroidApp.takePhoto(); return; } catch (e) { }
        pickPhoto(true);
        return;
      }
      /* 거절됐을 때 프로그램으로 파일 고르기 창을 여는 것은 막히므로 안내만 한다 */
      toast('카메라 권한이 없어요. 폰 설정 > 앱 > 말통 통역기 > 권한에서 켜거나 앨범에서 골라 주세요');
      setStatus('카메라 권한이 없어요 — [🖼️ 앨범에서 고르기]를 눌러 주세요');
    },
    onPhotoData: function (dataUrl) {
      if (!dataUrl) return;
      setTab('photo');
      setPhotoDataUrl(dataUrl);
    },
    onPhotoFailed: function (reason) {
      var why = String(reason || '');
      if (why === 'nocam' || why === 'nocamapp') {
        toast('카메라를 열지 못했어요. 앨범에서 사진을 골라 주세요.');
        setStatus('카메라를 열지 못했어요 — 앨범에서 골라 주세요');
        return;
      }
      toast('사진을 찍지 못했어요. 앨범에서 골라 주세요.');
      setStatus('사진을 가져오지 못했어요');
    },
    onVolume: function (which) {
      if (!S.volKeys) return;
      if (rec.busy || tab !== 'voice') return;
      var side = which === 'up' ? 'me' : 'other';
      if (rec.active || rec.waiting) {
        if (rec.side === side) stopSide();
        else { stopSide(); setTimeout(function () { startSide(side); }, 320); }
        return;
      }
      startSide(side);
    },
    onBack: function () {
      if (!$('#modePop').hidden) { setModePop(false); return '1'; }
      if (!$('#viewPop').hidden) { setViewPop(false); return '1'; }
      if (!$('#sheet').hidden) { closeSettings(); return '1'; }
      if (mirror.on) { setMirror(false); return '1'; }
      if (tab === 'photo') { setTab('voice'); return '1'; }
      return '0';
    },
    onAppPause: function () { if (rec.active || rec.waiting) cancelAll(); }
  };

  /** Gemini 응답 본문 → {language, text|transcript, translation|korean|translated} */
  function parseGeminiText(raw) {
    var j = JSON.parse(raw);
    var parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    if (!parts || !parts.length) throw new Error('no parts');
    var t = '';
    for (var i = 0; i < parts.length; i++) if (parts[i] && parts[i].text) t += parts[i].text;
    return JSON.parse(unwrapJson(t));
  }

  function unwrapJson(t) {
    var s = String(t || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
    return s;
  }

  /* ────────────────────────── 브라우저 시험용 가짜 엔진 ────────────────────────── */
  var DEV = {
    other: { en: 'Where is the toilet?', ja: 'トイレはどこですか？', 'zh-CN': '洗手间在哪里？', vi: 'Nhà vệ sinh ở đâu?', ar: 'أين الحمام؟' },
    me: '화장실이 어디예요?'
  };
  function devFinish(side) {
    rec.busy = true;
    refreshRecUI();
    setTimeout(function () {
      rec.busy = false;
      if (side === 'me') receiveMine(DEV.me, 'stt');
      else receiveForeign(DEV.other[S.target] || DEV.other.en, '', 'stt');
    }, 260);
  }

  /* ────────────────────────── 시작 ────────────────────────── */
  function init() {
    buildLangbar();
    buildQuick();
    buildWave();
    renderList();
    updateDockLabels();
    updateHistCount();
    syncSettings();
    wireSettings();
    wireMode();
    refreshModeUI();
    probeGemini();
    if (msgs.length) renderMirror(msgs[msgs.length - 1]);
    scrollBottom();
    ensurePhrases();

    /* 말로 통역 — 짧게 톡 누르면 시작/마침, 길게 누르고 있으면 떼는 순간 마침 */
    wireTalkBtn($('#btnOther'), 'other');
    wireTalkBtn($('#btnMe'), 'me');
    $('#mirrorBtn').addEventListener('click', function () { setMirror(!mirror.on); });
    $('#mSpeak').addEventListener('click', function () { if (mirror.text) speak(mirror.text, mirror.lang); });
    $('#txtGo').addEventListener('click', submitText);
    $('#txtInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submitText(); }
    });

    /* 탭 */
    $('#tabVoice').addEventListener('click', function () { setTab('voice'); });
    $('#tabPhoto').addEventListener('click', function () { setTab('photo'); });

    /* 사진으로 통역 */
    $('#dirSeg').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        photo.dir = b.getAttribute('data-dir');
        $('#dirSeg').querySelectorAll('button').forEach(function (x) {
          x.setAttribute('aria-selected', x === b ? 'true' : 'false');
        });
        if (photo.bbox) { redrawSel(); }
      });
    });
    $('#btnCam').addEventListener('click', function () {
      /* [📷 카메라 촬영] — 앱 안에서는 네이티브가 CAMERA 권한을 먼저 받고 카메라 앱을 연다.
         브라우저(폰 다리가 없음)에서만 <input capture> 로 대신한다. */
      if (hasApp) {
        var hw = false;
        try { hw = window.AndroidApp.cameraAvailable() === 'true'; } catch (e) { hw = false; }
        if (hw) {
          try { window.AndroidApp.takePhoto(); return; } catch (e) { }
        }
        toast('카메라를 열 수 없어 앨범에서 골라 주세요');
        setStatus('카메라를 열 수 없어요 — [🖼️ 앨범에서 고르기]를 눌러 주세요');
        return;
      }
      pickPhoto(true);
    });
    $('#btnGal').addEventListener('click', function () { pickPhoto(false); });
    $('#btnChange').addEventListener('click', function () { pickPhoto(false); });
    $('#btnRetry').addEventListener('click', resetSelection);
    $('#fileCam').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) setPhotoFile(f);
    });
    $('#fileGal').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) setPhotoFile(f);
    });
    $('#prSpeak').addEventListener('click', function () {
      if (photo.last) speak(photo.last.dst, photo.last.dir === 'f2k' ? 'ko' : S.target);
    });
    $('#prCopy').addEventListener('click', function () { if (photo.last) copyText(photo.last.dst); });

    var cv = $('#psel');
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', function (e) {
      photo.drawing = false;
      try { cv.releasePointerCapture(e.pointerId); } catch (err) { }
    });
    window.addEventListener('resize', function () { layoutPhoto(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) cancelAll(); });
    window.addEventListener('pagehide', cancelAll);
  }

  /* 시험용 손잡이 */
  window.MT = {
    version: VERSION,
    LANGS: LANGS,
    PHRASES: PHRASES,
    parseGoogle: parseGoogle,
    guessLang: guessLang,
    parseGeminiText: parseGeminiText,
    ocrLangFor: ocrLangFor,
    ocrEngine: function () { return wantsGemini() ? 'gemini' : 'tesseract'; },
    mode: function () { return S.engineMode; },
    setMode: setMode,
    engineFor: engineFor,
    probe: probeGemini,
    gemini: function () {
      return { key: !!S.geminiKey, usable: geminiUsable(), why: gem.why, downUntil: gem.downUntil, ok: gem.ok };
    },
    state: function () {
      return {
        tab: tab, target: S.target, msgs: msgs.length, mirror: mirror.on,
        rec: { active: rec.active, side: rec.side, busy: rec.busy, engine: rec.engine, fallback: rec.fallback },
        photo: { dir: photo.dir, has: !!photo.img, bbox: photo.bbox, busy: photo.busy, last: photo.last, crop: photo.crop },
        key: !!S.geminiKey, volKeys: S.volKeys, view: { basic: S.showBasic, detail: S.showDetail },
        mode: S.engineMode, gem: { usable: geminiUsable(), why: gem.why }, phrases: Msafe(),
        note: (function () { var n = $('#engineNote'); return n && !n.hidden ? n.textContent : ''; })()
      };
    },
    setPhotoFromDataUrl: setPhotoDataUrl
  };

  function Msafe() {
    var c = loadPhraseCache(S.target);
    var out = {};
    PHRASES.forEach(function (p) { out[p.s] = c[p.full] || ''; });
    return out;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
