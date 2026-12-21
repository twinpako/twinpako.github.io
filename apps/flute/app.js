/* ==================================================================
   플루트·색소폰 홈티처 공용 앱 (1.0.7)
   1.0.5: 플루트는 실제 어쿠스틱 플루트 녹음(VSCO 2 CE, CC0)을 samples-data.js 에서
   base64 로 읽어 재생한다(sampleVoice). 디코딩 전·실패 시에는 1.0.4 합성음으로 폴백.
   1.0.7: 샘플 어택을 본음 직전까지 잘라 12ms 만에 본음이 터지게 하고(느린 취주 램프·
   '브류브류' 제거), 메트로놈을 매 박 짚도록 고쳐 예비박 마지막 클릭 다음 1박자에
   첫 음이 정확히 발음되게 했다(1~4 카운트인이 4번 울리고 바로 연주 시작).
   화면 구성·흐름은 클래식기타 홈티처 1.25와 같게 맞췄습니다.
   ================================================================== */
(function () {
  'use strict';

  var I = window.INSTR;
  var ILL = window.FLILLUS || { get: function () { return ''; } };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function LS(k, v) {
    try {
      if (v === undefined) return localStorage.getItem('ht.' + k);
      if (v === null) { localStorage.removeItem('ht.' + k); return null; }
      localStorage.setItem('ht.' + k, v);
    } catch (e) { return null; }
  }

  /* ---------- 음이름 ---------- */
  var PCN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  var PCK = ['도', '도♯', '레', '미♭', '미', '파', '파♯', '솔', '솔♯', '라', '시♭', '시'];
  var LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  var ALT = [0, 1, 0, -1, 0, 0, 1, 0, 1, 0, -1, 0];
  function mname(m) { return PCN[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  function mkor(m) { return PCK[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  function mfreq(m, a4) { return (a4 || 440) * Math.pow(2, (m - 69) / 12); }
  function centsOf(f, ref) { return 1200 * Math.log(f / ref) / Math.LN2; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function esc2(s) { return esc(s); }

  /* ---------- 이조 ---------- */
  var horn = LS('horn') || I.horn || null;
  function hornDef() {
    if (!I.horns) return null;
    for (var i = 0; i < I.horns.length; i++) if (I.horns[i].id === horn) return I.horns[i];
    return I.horns[0];
  }
  function transOff() { var h = hornDef(); return h ? h.offset : 0; }
  function w2c(m) { return m + transOff(); }
  function c2w(m) { return m - transOff(); }
  function hornLabel() { var h = hornDef(); return h ? (h.name + ' (' + h.key + ')') : ''; }

  /* ---------- 앱 상태 ---------- */
  var S = {
    sec: 'home',
    fg: { note: I.range[0] },
    piece: null,          /* 지금 열린 곡 */
    pdf: null,            /* 가져온 악보 */
    lib: [],              /* 가져온 악보 목록 */
    log: []
  };
  try { S.log = JSON.parse(LS('log') || '[]') || []; } catch (e) { S.log = []; }
  function saveLog() { LS('log', JSON.stringify(S.log.slice(-80))); }

  /* ---------- 공용 오디오 ---------- */
  var AC = null, master = null;
  /* 마스터 버스 — 화면 재생과 미리듣기 렌더가 똑같은 사슬을 쓴다(같은 소리 보장).
     1.1.9 — '지글지글 끓는' 소리의 원인이던 DynamicsCompressor(threshold -3dB·ratio 20·attack 3ms)를
     없앴다. 그 컴프레서는 음의 피크가 문턱(knee)을 스칠 때마다 게인을 ±2~10dB 씩 빠르게 흔들어
     파형을 조였다 풀었다 했다(게인 변조 = 펌핑). 이제는 사슬 전체가 선형이고,
     ① 게인 스테이징(음 하나 피크 ≈ 0.58)으로 평소에는 아무것도 걸리지 않으며
     ② 여러 음이 겹쳐 0.84 를 넘는 피크만 '소프트 리미터'가 0.97 천장까지 부드럽게 눌러 준다.
     소프트 리미터는 입력을 1/2 로 줄여 곡선에 넣고 다시 ×2 로 되돌린다 — 곡선의 정의역 ±1 밖
     (원래 ±2.0)까지도 딱딱하게 잘리지 않고 매끄럽게 천장에 닿는다. */
  var SOFT_KNEE = 0.84, SOFT_CEIL = 0.97;
  function masterChain(ctx, dest) {
    var g = ctx.createGain();
    g.gain.value = I.id === 'sax' ? 0.92 : 0.90;
    var pre = ctx.createGain(); pre.gain.value = 0.5;
    var post = ctx.createGain(); post.gain.value = 2.0;
    var soft = ctx.createWaveShaper();
    var sn = 4096, sc = new Float32Array(sn);
    var k2 = SOFT_KNEE / 2, ceil2 = SOFT_CEIL / 2, L2 = ceil2 - k2;
    for (var si = 0; si < sn; si++) {
      var sx = (si / (sn - 1)) * 2 - 1, sa = Math.abs(sx);
      /* |x|≤0.42(=원래 0.84) 구간은 완전 선형, 그 위는 기울기 1로 이어지며 tanh 로 0.485(=원래 0.97) 천장에 닿는다 */
      var sy = sa <= k2 ? sa : k2 + L2 * Math.tanh((sa - k2) / L2);
      sc[si] = sx < 0 ? -sy : sy;
    }
    soft.curve = sc; soft.oversample = '2x';
    g.connect(pre); pre.connect(soft); soft.connect(post); post.connect(dest);
    return g;
  }
  /* ---------- 오디오 준비·첫 소리 타이밍 ----------
     AudioContext 는 처음엔 suspended 이고 resume() 은 비동기다. 예전처럼 resume() 을
     기다리지 않고 t0 = currentTime + 0.12 를 잡으면 첫 클릭·첫 본음이 이미 지난
     시각으로 예약되어 첫 박이 씹혔다. 이제는 running 이 된 뒤에만 시각을 잡고,
     안전 마진(0.18초)을 두고, 시작하자마자 바로 예약한다. */
  function ensureCtx() {
    if (!AC) {
      var C = window.AudioContext || window.webkitAudioContext;
      AC = new C();
      master = masterChain(AC, AC.destination);
    }
    if (AC.state === 'suspended' && AC.resume) {
      try { var pr = AC.resume(); if (pr && pr.catch) pr.catch(function () { }); } catch (e) { }
    }
    return AC;
  }
  function unlockAudio() {
    try {
      if (!AC) return;
      var b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource();
      s.buffer = b; s.connect(master);
      try { s.start(0); } catch (e) { }
      var o = AC.createOscillator(), g = AC.createGain();
      g.gain.value = 0.0001; o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.02);
    } catch (e) { }
  }
  /* 컨텍스트가 실제 running 이 된 뒤에 시작 예약을 하도록 한 번 기다린다. */
  function whenAudioReady(cb) {
    ensureCtx();
    if (!AC) { cb(null); return; }
    var done = false;
    function fire() { if (done) return; done = true; unlockAudio(); cb(AC); }
    if (AC.state === 'running') { setTimeout(fire, 0); return; }
    var p = null;
    try { p = AC.resume(); } catch (e) { p = null; }
    if (p && p.then) {
      var guard = setTimeout(fire, 700);
      p.then(function () { clearTimeout(guard); fire(); }, function () { clearTimeout(guard); fire(); });
    } else setTimeout(fire, 80);
  }
  /* 1.1.9 — 시작 여유를 0.30초로 넓혔다. 내 악보(음 100개)처럼 노드가 많은 곡은 예약 루프에
     100~200ms 가 걸릴 수 있어 0.20초 마진이면 뒤쪽 음이 이미 지난 시각으로 밀려 첫 박이 늦었다. */
  function safeStart(ctx, margin) { return (ctx || AC).currentTime + (margin == null ? 0.30 : margin); }

  /* ---------- 공용 음색 합성 (1.0.1) ----------
     플루트: 순음 위주의 맑은 기본음 + 텅잉 입김(노이즈 버스트) + 지속 공기 + 홀 잔향
     색소폰: 톱니·사각 리드 발진 → 폼언트 공명 → 어택 브라이트니스 스윕 + 잔향
     실시간 재생과 오프라인 렌더(미리듣기 MP3)가 이 한 곳을 함께 쓴다.

     opts: { vol, a4, vib, at, ctx, dest, kind }
       at   — 예약 시각(초). 곡 재생처럼 여러 음을 미리 예약할 때 넘긴다.
       ctx  — 렌더용 AudioContext(없으면 화면의 AC)
       dest — 연결할 목적지 GainNode(없으면 master) */

  function waveFor(ctx, kind) {
    var bag = ctx.__htWave || (ctx.__htWave = {});
    if (bag[kind]) return bag[kind];
    var n = kind === 'sax' ? 26 : 10;
    var real = new Float32Array(n), imag = new Float32Array(n);
    for (var i = 1; i < n; i++) {
      var v;
      if (kind === 'sax') {
        /* 톱니형 1/i 롤오프에 홀수 배음 강조 — 리드의 밝고 꽉 찬 소리 */
        v = (1 / Math.pow(i, 0.72)) * (i % 2 ? 1 : 0.6);
      } else if (i === 1) v = 1;
      else if (i === 2) v = 0.13;
      else if (i === 3) v = 0.035;
      else if (i === 4) v = 0.012;
      else v = 0;                      /* 고차 배음 억제 — 맑고 순수한 기본음 */
      imag[i] = v;
    }
    bag[kind] = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    return bag[kind];
  }

  function noiseBuf(ctx) {           /* 결정적 화이트노이즈 2초(매번 같은 소리) */
    if (ctx.__htNoise) return ctx.__htNoise;
    var sr = ctx.sampleRate, b = ctx.createBuffer(1, Math.floor(sr * 2), sr);
    var d = b.getChannelData(0), s = 9781;
    for (var i = 0; i < d.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      d[i] = s / 2147483648;
    }
    ctx.__htNoise = b;
    return b;
  }

  function hallIR(ctx) {             /* 짧은 콘서트홀 임펄스 — 플루트 1.05초 / 색소폰 1.6초 */
    if (ctx.__htIR) return ctx.__htIR;
    var sax = (I.id === 'sax');
    /* 플루트 잔향은 1.0.4보다 짧고 밝게 — 고역을 덮지 않아 날카로운 소리가 살아 있다 */
    var secs = sax ? 1.6 : 0.95, decay = sax ? 2.6 : 3.1, lp = sax ? 0.42 : 0.52;
    var sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), s = 3571 + ch * 977, y = 0;
      for (var i = 0; i < n; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) | 0;
        var x = i / n;
        /* 한 극 저역통과 — 잔향이 '쉬익' 하는 고역 잡음으로 들리지 않게 */
        y += lp * ((s / 2147483648) - y);
        d[i] = y * Math.pow(1 - x, decay) * Math.min(1, i / (sr * 0.012));
      }
    }
    ctx.__htIR = b;
    return b;
  }

  function hall(ctx, dest) {         /* 잔향 버스 — 컨텍스트마다 하나 */
    if (ctx.__htHall) {
      if (ctx.__htHallDest !== dest) {
        try { ctx.__htHall.out.connect(dest); } catch (e) { }
        ctx.__htHallDest = dest;
      }
      return ctx.__htHall;
    }
    var inp = ctx.createGain(), hp = ctx.createBiquadFilter(), conv = ctx.createConvolver(), out = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 260;
    conv.buffer = hallIR(ctx);
    out.gain.value = 0.42;
    inp.connect(hp); hp.connect(conv); conv.connect(out); out.connect(dest);
    ctx.__htHall = { inp: inp, out: out };
    ctx.__htHallDest = dest;
    return ctx.__htHall;
  }

  /* ---------- 플루트 음색 (1.0.4) ----------
     실제 플루트의 배음 구조를 계수로 직접 계산해 밴드리밋 웨이브테이블로 쓴다.
       낮은 음역 a_h = h^-1.25 (2차 배음 살짝 살림) — 관의 몸통이 있는 소리
       중간 음역 a_h = h^-1.45
       높은 음역 a_h = h^-1.78 — 기본음 위주, 대신 숨결이 조금 더 들린다
     1.0.3 에서 소리를 망치던 것들을 하나씩 없앤 음색이다.
       · 브레스 노이즈가 음보다 컸다(톤의 3.2배 버스트 + 0.9배 지속) → 톤보다 26~30dB 아래로
       · 어택 8ms 급상승 노이즈 버스트 = '쉭' 하는 클릭 → 코사인 곡선 45ms 어택
       · 4배음에서 스펙트럼이 끊기는 절벽 → 40배음까지 부드럽게 롤오프
       · 1.6초 잔향이 음을 뭉갬 → 1.05초·어두운 잔향, 센드 0.26 → 0.13
       · 무제한 마스터 0.9 + 리미터 없음 → 마스터 0.35 + 소프트 리미터 */

  function fluteReg(midi) { return midi < 72 ? 0 : (midi < 84 ? 1 : 2); }

  function fluteWave(ctx, reg) {
    var bag = ctx.__htFW || (ctx.__htFW = {});
    if (bag[reg]) return bag[reg];
    var p = reg === 0 ? 1.55 : (reg === 1 ? 1.72 : 1.95);
    var NH = 40, h, i;
    var real = new Float32Array(NH + 1), imag = new Float32Array(NH + 1);
    for (h = 1; h <= NH; h++) {
      var a = Math.pow(h, -p);
      if (h % 2 === 0) a *= (reg === 0 ? 1.04 : 0.92);  /* 짝수 배음 미세 조정 */
      imag[h] = a;
    }
    /* 표본 최대값을 정확히 1로 맞춘다(정규화 끔) — 음역·음마다 세기가 달라지지 않게 */
    var peak = 0;
    for (i = 0; i < 2048; i++) {
      var ph = Math.PI * 2 * i / 2048, s = 0;
      for (h = 1; h <= NH; h++) s += imag[h] * Math.sin(ph * h);
      if (Math.abs(s) > peak) peak = Math.abs(s);
    }
    if (peak > 1e-6) for (h = 1; h <= NH; h++) imag[h] /= peak;
    bag[reg] = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
    return bag[reg];
  }

  /* S자(코사인) 페이드 — 시작·끝의 기울기가 0 이라 클릭이 생기지 않는다 */
  function fadeInCurve(n, to) {
    var c = new Float32Array(n);
    for (var i = 0; i < n; i++) c[i] = to * (0.5 - 0.5 * Math.cos(Math.PI * i / (n - 1)));
    c[0] = 0; c[n - 1] = to;
    return c;
  }
  function fadeOutCurve(n, from) {
    var c = new Float32Array(n);
    for (var i = 0; i < n; i++) c[i] = from * (0.5 + 0.5 * Math.cos(Math.PI * i / (n - 1)));
    c[n - 1] = 0;
    return c;
  }

  /* 1.1.10 — 레가토 지속 엔벨로프.
     · 음표는 자기 박자 길이(D) 끝까지 꽉 차게(피크 레벨 유지) 지속한다 — 중간에 꺼지거나 끊기지 않는다.
     · 다음 음 시작(D) 20ms 전부터 짧게 내려가며, 다음 음 시작 뒤 30ms 동안 크로스페이드로 겹친다(중간 공백 0).
     · 같은 음을 바로 다시 부는 연타(opts.sameRepeat)일 때만 다음 음 시작 12ms 전에 완전히 닫아 최소 12ms 숨을 둔다.
     1.1.18 — 짧은 음(8분·16분, short=true): 릴리스가 음 끝보다 20ms 앞서 시작해 16분음표(0.19s)의 1/10 을 깎아먹어
     '급하고 잘린' 느낌을 주던 것을, 끝 10ms 전에만 짧게 풀고 꼬리(18ms)까지 채워 이웃 음과 맞물리는 비율로 줄였다
     (다음 음 어택 15ms 와 합쳐도 겹침 합이 1.03 을 넘지 않는다). */
  var LEG_HOLD_BEFORE = 0.020;   /* 페이드 시작 = 음 끝 20ms 전 */
  var LEG_CROSS_AFTER = 0.030;   /* 다음 음 시작 뒤 겹치는 크로스페이드 꼬리(초) */
  var SHORT_HOLD_BEFORE = 0.010; /* 1.1.18 — 짧은 음: 페이드 시작 = 음 끝 10ms 전 */
  var SHORT_CROSS_AFTER = 0.018; /* 1.1.18 — 짧은 음: 다음 음 시작 뒤 겹치는 꼬리(초) */
  var SAME_REPEAT_GAP = 0.012;   /* 같은 음 연타 최소 숨(초) */
  function voiceEnvelope(t, D, sameRepeat, shortNote) {
    var hb = shortNote ? SHORT_HOLD_BEFORE : LEG_HOLD_BEFORE;
    var ca = shortNote ? SHORT_CROSS_AFTER : LEG_CROSS_AFTER;
    var endOfSound = sameRepeat ? (t + Math.max(0.03, D - SAME_REPEAT_GAP)) : (t + D + ca);
    var fadeLen = sameRepeat ? Math.min(0.030, Math.max(0.012, D - 0.016)) : (hb + ca);
    var relT = endOfSound - fadeLen;
    if (relT < t + 0.008) relT = t + 0.008;
    if (relT > endOfSound - 0.004) relT = Math.max(t + 0.004, endOfSound - 0.004);
    return { relT: relT, fadeLen: Math.max(0.004, endOfSound - relT), endT: endOfSound };
  }
  /* 1.1.18 — 짧은 음 판정: 박자(opts.beats)가 16분음표(0.25박) 이하이거나, 박자 정보가 없으면 길이 D<0.30초. */
  function isShortTone(D, opts) {
    if (opts && opts.beats != null) return opts.beats <= 0.26 && !opts.legato;
    return D < 0.30 && !(opts && opts.legato);
  }
  /* 1.1.18 — 이음줄(slur) 후속음 레가토 크로스페이드: 앞 음의 릴리스 꼬리(음 끝 20ms 전~끝+30ms)와
     맞물리도록, 이음줄 후속음은 30ms 코사인 페이드인을 음 시작 6ms 전에 시작해 어택 없이 공기를 이어 준다. */
  var LEGATO_PRE = 0.006;
  var LEGATO_IN = 0.030;

  /* ---------- 실제 플루트 샘플 엔진 (1.0.5) ----------
     VSCO 2 Community Edition(CC0 1.0)의 실제 어쿠스틱 플루트 녹음 10음(C4·E4·A4·C5·E5·A5·C6·E6·A6·C7)을
     앱에 내장했다(samples-data.js, base64). fetch/XHR 을 쓰지 않고 atob → decodeAudioData 로 열기 때문에
     file:///android_asset(Android WebView)에서도 CORS 에 막히지 않는다.
     음은 가장 가까운 실녹음(±2반음 안)을 골라 playbackRate 로 정밀 이조하고, 어택은 녹음 그대로 살린다.
     디코딩 전·실패 시에는 1.0.4의 합성음(fluteVoice)으로 자동 폴백한다. */
  var SAMP = {
    data: (typeof window !== 'undefined' && window.FLUTE_SAMPLES) ? window.FLUTE_SAMPLES : null,
    buf: {}, roots: [], count: 0, ready: false, started: false, failed: false, waiters: [],
    /* 1.1.9 — 14.0 → 9.0. 14.0 에서는 음 하나의 피크가 마스터 입력에서 0.6~1.0(−0.3dBFS)까지 올라가
       컴프레서·리미터가 늘 물고 있었고, 그 게인 변조가 '지글지글 끓는' 소리를 만들었다.
       9.0 이면 가장 큰 C4 샘플도 마스터 입력 피크 ≈ 0.58(선형 구간)에 머물러 아무 왜곡 없이 깨끗하다. */
    gain: 9.0
  };

  function b64bytes(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function sampleRoot(midi) {
    var r = SAMP.roots, best = null, bd = 1e9;
    for (var i = 0; i < r.length; i++) {
      if (!SAMP.buf[r[i].name]) continue;
      var d = Math.abs(r[i].midi - midi);
      if (d < bd) { bd = d; best = r[i]; }
    }
    return best;
  }
  function sampleOk() { return !!(SAMP.ready && SAMP.count > 0); }
  /* 1.1.7 — 지속음 샘플 루프 이음새(틱) 제거.
     1.1.10 — 선형(진폭) 크로스페이드 대신 '위상 정렬 + 등전력(cos/sin) 크로스페이드'로 다시 만든다.
     예전에는 꼴리 25ms 와 루프 시작 직전 25ms 의 파형 위상이 맞지 않아(상관 ~0.18)
     루프가 돌 때마다(0.5초마다) −5dB 짜리 10ms 깜박임이 생겨, 긴 음(2분·온음표)이
     이어지는 동안 소리가 웅웅 끊기는 느낌을 주었다(1.1.7 의 선형 크로스페이드는 위상을 맞춰 주지 못했다).
     이제 ① 루프 시작점을 기음 한 주기 안에서 꼴리와 가장 상관이 높은 지점으로 미세 이동(위상 정렬),
     ② 등전력(cos/sin) 크로스페이드로 합쳐 구간이 겹쳐도 RMS 가 일정하게 유지된다. */
  function fixLoopSeam(b, r) {
    try {
      var ls = r.loopStart || 0, le = r.loopEnd || 0;
      if (!(ls > 0.02 && le > ls + 0.05 && le <= b.duration)) return;
      var sr = b.sampleRate, arr = b.getChannelData(0);
      /* WebAudio 는 round(loopEnd*sr)-1 샘플까지 재생하고 loopStart 로 되돌아간다 → 그 경계를 맞춘다 */
      var L = Math.floor(ls * sr), R = Math.round(le * sr);
      var xf = Math.min(Math.floor(0.025 * sr), L, R - L - 2);
      if (xf < 8) return;
      var period = Math.max(8, Math.round(sr / Math.max(40, r.f0 || 440)));
      var bestD = 0, bestC = -2, k, delta;
      for (delta = -period - 20; delta <= period + 20; delta++) {
        var L2 = L + delta;
        if (L2 - xf < 0 || L2 + 2 > R) continue;
        var dot = 0, na = 0, nb = 0;
        for (k = 0; k < xf; k += 2) {
          var a = arr[R - xf + k], bv = arr[L2 - xf + k];
          dot += a * bv; na += a * a; nb += bv * bv;
        }
        var c = dot / (Math.sqrt(na * nb) + 1e-9);
        if (c > bestC) { bestC = c; bestD = delta; }
      }
      var Ls = L + bestD;
      /* 상관도(cc)에 맞춘 전력 보존 크로스페이드:
         w1² + w2² + 2·cc·w1·w2 = 1 → 상관이 높으면 선형처럼(합이 일정), 낮으면 등전력(cos/sin)처럼
         구간이 겹쳐도 RMS 가 오르거나 꺼지지 않는다. */
      var cc = Math.max(-0.9, Math.min(1, bestC));
      for (k = 0; k < xf; k++) {
        var th = (Math.PI / 2) * (k + 1) / xf;
        var g = 1 / Math.sqrt(Math.max(0.2, 1 + cc * Math.sin(2 * th)));
        arr[R - xf + k] = arr[R - xf + k] * Math.cos(th) * g + arr[Ls - xf + k] * Math.sin(th) * g;
      }
      arr[R - 1] = arr[Ls - 1];
      r.loopStart = Ls / sr;        /* sampleVoice 가 이 값을 그대로 src.loopStart 로 쓴다 */
    } catch (e) { }
  }
  function ensureSamples(cb) {
    if (SAMP.ready || SAMP.failed || !SAMP.data) { if (cb) cb(sampleOk()); return; }
    if (cb) SAMP.waiters.push(cb);
    if (SAMP.started) return;
    SAMP.started = true;
    var C = window.AudioContext || window.webkitAudioContext;
    var c = null;
    try { c = new C(); } catch (e) { c = null; }
    function finish() {
      SAMP.ready = true;
      var q = SAMP.waiters; SAMP.waiters = [];
      var ok = sampleOk();
      for (var i = 0; i < q.length; i++) { try { q[i](ok); } catch (e) { } }
      /* 아이폰: 샘플 디코딩이 끝나기 전에 닫으면 "AudioContext is closed." 오류가 나므로 닫지 않는다 */
    }
    if (!c) { SAMP.failed = true; finish(); return; }
    try { if (c.state === 'suspended' && c.resume) { var pr0 = c.resume(); if (pr0 && pr0.catch) pr0.catch(function () { }); } } catch (e) { }
    var list = SAMP.data.roots || [], i = 0;
    SAMP.roots = list;
    (function next() {
      if (i >= list.length || SAMP.count >= 6 && i >= list.length) { finish(); return; }
      var r = list[i++];
      var u;
      try { u = b64bytes(r.b64); } catch (e) { next(); return; }
      var done = false;
      function ok(b) { if (done) return; done = true; fixLoopSeam(b, r); SAMP.buf[r.name] = b; SAMP.count++; next(); }
      function bad() { if (done) return; done = true; SAMP.failed = true; next(); }
      try { c.decodeAudioData(u.buffer, ok, bad); }
      catch (e) { bad(); }
    })();
  }
  /* 샘플이 준비될 때까지 기다리는 프라미스(오프라인 렌더·미리듣기용) */
  function whenSamples() {
    return new Promise(function (res) { ensureSamples(function () { res(sampleOk()); }); });
  }
  /* 1.1.8 — 재생 전에 실녹음 샘플이 '실제로 준비될 때까지' 기다린다(내 악보 실음 100% 보장).
     예전에는 900ms 타임아웃 뒤 바로 시작해서, 디코딩이 느린 기기에서는 전 곡이 합성음(fluteVoice)으로 예약되었다.
     디코딩이 실패하거나 0개가 되면 한 번 비우고 다시 디코딩한다. */
  function resetSamples() {
    SAMP.ready = false; SAMP.failed = false; SAMP.started = false; SAMP.count = 0; SAMP.buf = {}; SAMP.waiters = [];
  }
  function waitSamplesReady(cb, token) {
    var tries = 0;
    function alive() { return token == null || token === P.playToken; }
    function attempt() {
      if (!alive()) return;
      if (sampleOk()) { cb(true); return; }
      if (tries > 0) resetSamples();
      var done = false;
      function fin(ok) {
        if (done) return; done = true;
        if (!alive()) return;
        if (ok) { cb(true); return; }
        tries++;
        if (tries <= 3) setTimeout(attempt, 120);
        else cb(false);
      }
      try { whenSamples().then(function (ok) { fin(ok); }, function () { fin(false); }); }
      catch (e) { fin(false); }
      /* 디코딩이 영영 끝나지 않는 경우를 대비한 안전장치 — 진행(디코딩된 개수)이 없을 때만 다시 시도 */
      (function safety(c0) {
        setTimeout(function () {
          if (done || sampleOk()) return;
          if (SAMP.count > c0) { safety(SAMP.count); return; }     /* 느리지만 진행 중 → 더 기다린다 */
          done = true; tries++;
          if (alive() && tries <= 3) { resetSamples(); attempt(); }
          else if (alive()) cb(false);
        }, 6000);
      })(SAMP.count);
    }
    attempt();
  }

  /* 1.1.9 — 샘플 버퍼의 실제 발음 시작점 실측: 내장 10음 모두 2.6~6.1ms 에 파형이 이미 오른다
     (어택이 미리 트리밍되어 있어 150~250ms 프리롤은 없다). 4ms 를 앞당겨 src.start 를 걸어
     귀에 '본음'이 박자 정각 안에 들도록 미세 보정한다(엔벨로프는 t 부터 열리므로 그 전 소리는 0). */
  var SAMPLE_ONSET_LEAD = 0.004;
  function sampleVoice(ctx, t, dur, f, vol, midi, opts, out, dest) {
    var root = sampleRoot(midi);
    var buf = root ? SAMP.buf[root.name] : null;
    if (!buf) return fluteVoice(ctx, t, dur, f, vol, midi, opts, out, dest);   /* 폴백 */
    var D = Math.max(0.05, dur);
    var rate = f / root.f0;                       /* 실측 기음으로 정확히 이조(±2반음 안) */
    var legato = !!opts.legato;                   /* 1.1.18 — 이음줄(slur) 후속음: 텅잉 없이 이어 부름 */
    var shortNote = isShortTone(D, opts);         /* 1.1.18 — 8분·16분 등 짧은 음: 어택을 빠르게, 꼬리까지 채움 */
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.loop = true;
    src.loopStart = root.loopStart;
    src.loopEnd = root.loopEnd;

    /* 럼블만 걷어내고 고역은 열어 둔다 — 1.0.4의 8.5kHz 컷처럼 플루트의 날카로움을 덮지 않는다 */
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = Math.max(60, Math.min(300, f * 0.4)); hp.Q.value = 0.6;
    /* [고역 보존] 실녹음의 고음 배음·공기감을 깎는 로우패스/하이셸프 감쇄는 걸지 않는다.
       럼블(저역)만 highpass 로 걷어내고, 맑고 상큼한 공기감만 부드럽게 살린다(감쇄 없음). */
    var air = ctx.createBiquadFilter();
    /* 1.1.11 — +3dB 고역 부스트는 실녹음의 숨결 히스까지 키워 날카롭게 들렸다.
       높은 음역일수록 원래 고역 성분이 많아(C7은 6kHz 위가 20%) 부스트를 줄인다. */
    air.type = 'highshelf'; air.frequency.value = 5000;
    air.gain.value = midi >= 84 ? 0.4 : (midi >= 72 ? 0.9 : 1.4);
    src.connect(hp); hp.connect(air); air.connect(out);

    var peak = Math.min(6.0, (vol == null ? 0.32 : vol) * SAMP.gain);
    /* 1.1.10 — 레가토 지속: 음가 끝까지 피크로 유지하고, 다음 음과는 짧은 크로스페이드로만 겹친다.
       같은 음 연타일 때만 다음 음 시작 12ms 전에 완전히 닫는다(숨 구분). */
    var env = voiceEnvelope(t, D, !!opts.sameRepeat, shortNote);
    var relT = env.relT, rel = env.fadeLen, endT = env.endT;
    var g = out.gain;
    /* 1.1.11 — 어택을 선형 8ms에서 코사인 곡선(최대 26ms)으로 바꿨다.
       예전에는 다음 음이 8ms 만에 피크에 닿는데 이전 음은 아직 65%쯤 남아 있어
       겹친 합이 1.41배까지 올라 음이 바뀔 때마다 소프트 리미터를 건드리고
       '똑' 하고 튀는 소리가 났다. 코사인 어택이면 겹침 합이 1.05배 안쪽에 머문다.
       샘플 자체 어택(5ms에 50%)이 빨라 코사인으로 감싸도 발음은 또렷하다.
       1.1.18 — 짧은 음은 어택을 15ms 이내로 빠르게 세우고(짧은 음이 길게 늘어져 박자에 늦지 않게),
       이음줄 후속음(legato)은 텅잉 어택을 건너뛰고 샘플의 지속 구간(loopStart)에서 30ms 페이드인으로
       앞 음 꼬리에 0.0ms 틈 없이 겹쳐 들어온다. */
    var atkS = legato ? LEGATO_IN : (shortNote ? Math.min(0.015, Math.max(0.008, D * 0.12)) : Math.min(0.026, Math.max(0.010, D * 0.20)));
    var tIn = legato ? (t - LEGATO_PRE) : t;
    g.setValueAtTime(0, tIn);
    try { g.setValueCurveAtTime(fadeInCurve(legato ? 96 : 64, peak), tIn, atkS); }
    catch (e) { g.linearRampToValueAtTime(peak, tIn + atkS); }
    if (relT > tIn + atkS + 0.004) g.setValueAtTime(peak, relT);
    var fn = Math.max(32, Math.min(128, Math.round(rel * 2000)));
    try { g.setValueCurveAtTime(fadeOutCurve(fn, peak), relT, rel); }
    catch (e) { g.linearRampToValueAtTime(0, endT); }

    /* 비브라토: 실제 플루트처럼 0.4초 뒤부터 아주 얕게(±5센트). 튜너 기준음은 그대로 둔다 */
    var lfo = null;
    if (!opts.steady) {
      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = (opts.vib && opts.vib > 0) ? opts.vib : 5.0;
      var dep = ctx.createGain();
      var von = t + Math.min(0.34, Math.max(0.10, D * 0.35));
      dep.gain.setValueAtTime(0, t);
      dep.gain.setValueAtTime(0, von);
      /* 1.1.11 — ±5센트는 거의 안 들려 긴 음이 오르간처럼 평평했다. 실제 플루트에 가깝게 ±11센트 */
      dep.gain.linearRampToValueAtTime(11, Math.min(endT, von + 0.38));
      lfo.connect(dep); dep.connect(src.detune);
    }
    if (lfo) { lfo.start(t); lfo.stop(endT + 0.05); }

    var send = ctx.createGain(); send.gain.value = 0.10;
    out.connect(send); send.connect(hall(ctx, dest).inp);

    var startAt = Math.max(0, tIn - (legato ? 0 : SAMPLE_ONSET_LEAD));
    /* 이음줄 후속음은 녹음 앞부분의 텅잉 어택을 건너뛰고 지속 구간(loopStart)부터 시작한다 */
    if (legato && root.loopStart > 0.01) src.start(startAt, Math.min(root.loopStart, Math.max(0, buf.duration - 0.01)));
    else src.start(startAt);
    src.stop(endT + 0.06);
    return { t: t, dur: dur, osc: src, oscs: [src], g: out, lfo: lfo, noise: null, smp: root.name, legato: legato, shortNote: shortNote };
  }

  function fluteVoice(ctx, t, dur, f, vol, midi, opts, out, dest) {
    var reg = fluteReg(midi);
    var rg = reg === 0 ? 1.0 : (reg === 1 ? 0.95 : 0.84);   /* 음역별 세기 보정 */
    var pk = Math.min(0.96, (vol == null ? 0.32 : vol) * 3.0) * rg;
    var D = Math.max(0.06, dur);
    var legato = !!opts.legato;                    /* 1.1.18 — 이음줄 후속음: 텅잉 없이 이어 부름 */
    var shortNote = isShortTone(D, opts);          /* 1.1.18 — 짧은 음(8분·16분): 어택 빠르게 */
    var A = legato ? LEGATO_IN : (shortNote ? Math.min(0.015, Math.max(0.008, D * 0.15)) : Math.min(0.030, Math.max(0.010, D * 0.30)));      /* 어택 */
    var tIn = legato ? (t - LEGATO_PRE) : t;
    /* 1.1.10 — 합성음 폴백도 같은 레가토 지속 엔벨로프를 쓴다 */
    var env = voiceEnvelope(t, D, !!opts.sameRepeat, shortNote);
    var relT = Math.max(tIn + A + 0.004, env.relT);
    var endT = Math.max(env.endT, relT + 0.012);
    var R = endT - relT;

    var o = ctx.createOscillator();
    o.setPeriodicWave(fluteWave(ctx, reg));
    o.frequency.setValueAtTime(f, tIn);

    /* 몸통 공명(1.2kHz) · 8.5kHz 위 부드러운 롤오프 · 저역 럼블 제거 */
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 110; hp.Q.value = 0.5;
    var body = ctx.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 1200; body.Q.value = 0.85; body.gain.value = 1.5;
    var top = ctx.createBiquadFilter();
    top.type = 'lowpass'; top.frequency.value = 14000; top.Q.value = 0.4;   /* 고역은 12kHz 위만 부드럽게 */
    var tone = ctx.createGain(); tone.gain.value = 1;
    o.connect(hp); hp.connect(body); body.connect(top); top.connect(tone); tone.connect(out);

    /* 세기: 코사인 어택 → 긴 음은 살짝 부풀었다 가라앉고 → 코사인 릴리즈 */
    var g = out.gain;
    g.setValueAtTime(0, tIn);
    try { g.setValueCurveAtTime(fadeInCurve(96, pk), tIn, A); }
    catch (e) { g.linearRampToValueAtTime(pk, tIn + A); }
    var swT = tIn + A + Math.min(0.24, Math.max(0.08, D * 0.35));
    if (swT < relT) g.linearRampToValueAtTime(pk * 0.97, swT);
    var atRel = (swT < relT) ? pk * 0.97 : pk;
    try { g.setValueCurveAtTime(fadeOutCurve(96, atRel), relT, R); }
    catch (e) { g.linearRampToValueAtTime(0, relT + R); }

    /* 숨결: 어택에만 살짝 스치는 입김 + 지속되는 아주 옅은 공기(톤보다 26~30dB 아래).
       밴드는 기음의 4배(1.5~5.6kHz)를 따라가고, 모든 변화는 선형 램프라 클릭이 없다. */
    var nz = ctx.createBufferSource();
    nz.buffer = noiseBuf(ctx);
    nz.loop = true;
    var nhp = ctx.createBiquadFilter();
    nhp.type = 'highpass'; nhp.frequency.value = 900; nhp.Q.value = 0.5;
    var nbp = ctx.createBiquadFilter();
    nbp.type = 'bandpass';
    nbp.frequency.value = Math.max(1500, Math.min(5600, f * 4));
    nbp.Q.value = 0.7;
    var ng = ctx.createGain();
    /* 1.1.11 — 숨결 노이즈를 약 1/3 줄였다(톤보다 26~30dB 아래라고 했지만 밴드패스 Q가 낮아 히스로 들렸다) */
    var sust = (reg === 0 ? 0.040 : (reg === 1 ? 0.032 : 0.030)) * pk;
    /* 1.1.18 — 이음줄 후속음은 텅잉 입김(chiff)을 거의 없애(0.22배) 공기만 이어 준다 */
    var chif = (reg === 2 ? 0.085 : 0.072) * pk * (legato ? 0.22 : 1);
    var na = Math.max(0.015, A * 0.7);
    var nSet = tIn + Math.min(0.13, na + 0.07);           /* 지속 레벨에 도달하는 시각 */
    ng.gain.setValueAtTime(0, tIn);
    ng.gain.linearRampToValueAtTime(chif, tIn + na);
    ng.gain.linearRampToValueAtTime(sust, nSet);
    if (relT > nSet + 0.01) ng.gain.setValueAtTime(sust, relT);
    ng.gain.linearRampToValueAtTime(0, Math.max(endT, nSet + 0.02));
    nz.connect(nhp); nhp.connect(nbp); nbp.connect(ng); ng.connect(out);

    /* 비브라토: 0.4초 뒤부터 아주 얕게(±4센트) — 기준음(steady)에는 넣지 않는다 */
    var lfo = null;
    if (!opts.steady) {
      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = (opts.vib && opts.vib > 0) ? opts.vib : 5.2;
      var von = tIn + Math.min(0.4, Math.max(0.14, D * 0.45));
      if (von < endT - 0.02) {
        var lg = ctx.createGain();
        lg.gain.setValueAtTime(0, tIn);
        lg.gain.setValueAtTime(0, von);
        lg.gain.linearRampToValueAtTime(f * 0.0064, Math.min(endT, von + 0.42));   /* 1.1.11: ±4센트 → ±11센트 */
        lfo.connect(lg); lg.connect(o.frequency);
      }
    }
    if (lfo) { lfo.start(t); lfo.stop(endT + 0.05); }

    var send = ctx.createGain(); send.gain.value = 0.13;
    out.connect(send); send.connect(hall(ctx, dest).inp);

    nz.start(Math.max(0, tIn)); nz.stop(Math.max(endT, nSet + 0.02) + 0.04);
    o.start(Math.max(0, tIn)); o.stop(endT + 0.04);
    return { t: t, dur: dur, osc: o, oscs: [o], g: out, lfo: lfo, noise: nz, legato: legato, shortNote: shortNote };
  }

  /* ---------- 1.1.12 — 청명한 벨소리(bellChimeVoice) · 유리처럼 맑은 순음+정수배음 ----------
     1.1.11의 ±3센트 3성 코러스는 지속음에서 깊이 0.6의 맥놀이(울렁거림)를 만들었고,
     2.76·5.4배음 비화성 부분음·긴 잔향·50ms 크로스페이드가 16분음표를 뭉개 '탁하고 불안한' 소리의 원인이었다.
     1.1.12는
       · 기음 + 2배음(0.28) + 3배음(0.08) + 4배음(0.03) + 5배음(0.01)의 정수배음 PeriodicWave 단일 발진기(디튠 0)
       · 긴 음에만 4배음(2옥타브) 사인 '반짝임'을 0.14초로 짧게 — 글로켄슈필·셀레스타의 맑은 어택
       · 어택 4~6ms·릴리즈를 음가에 비례(음가 끝에서 0) — 16분음표에서도 앞 음 꼬리가 다음 어택을 덮지 않는다
       · 공용 벨 버스(300~500Hz 머드 컷 + 고역통과 480Hz의 짧고 밝은 리버브) 1개로 노드 수를 1/4 이하로 줄임 */
  function bellWave(ctx) {
    if (ctx.__htBellWave) return ctx.__htBellWave;
    var NH = 8, real = new Float32Array(NH + 1), imag = new Float32Array(NH + 1);
    var coef = [0, 1, 0.28, 0.08, 0.03, 0.01, 0.004, 0.0015, 0.0006];
    for (var h = 1; h <= NH; h++) imag[h] = coef[h];
    var peak = 0;
    for (var i = 0; i < 2048; i++) {
      var ph = Math.PI * 2 * i / 2048, sm = 0;
      for (var h2 = 1; h2 <= NH; h2++) sm += imag[h2] * Math.sin(ph * h2);
      if (Math.abs(sm) > peak) peak = Math.abs(sm);
    }
    if (peak > 1e-6) for (var h3 = 1; h3 <= NH; h3++) imag[h3] /= peak;
    ctx.__htBellWave = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
    return ctx.__htBellWave;
  }
  function bellHallIR(ctx) {
    if (ctx.__htBellIR) return ctx.__htBellIR;
    var secs = 0.82, decay = 4.0, lp = 0.62, pre = Math.floor(ctx.sampleRate * 0.012);
    var sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), sd = 4111 + ch * 733, y = 0;
      for (var i = 0; i < n; i++) {
        if (i < pre) { d[i] = 0; continue; }
        sd = (Math.imul(sd, 1664525) + 1013904223) | 0;
        var x = (i - pre) / (n - pre);
        y += lp * ((sd / 2147483648) - y);
        d[i] = y * Math.pow(1 - x, decay) * Math.min(1, (i - pre) / (sr * 0.008));
      }
    }
    ctx.__htBellIR = b;
    return b;
  }
  /* 공용 벨 믹서 버스 — 컨텍스트마다 하나(노드마다 센드 게인·컨볼버를 만들지 않는다).
     입력 → 390Hz 피킹 −3dB(300~500Hz 뭉개짐 정리) → 드라이 + 고역통과 480Hz 리버브 센드. */
  function bellBus(ctx, dest) {
    if (ctx.__htBellBus) {
      if (ctx.__htBellBusDest !== dest) {
        try { ctx.__htBellBus.out.connect(dest); } catch (e) { }
        ctx.__htBellBusDest = dest;
      }
      return ctx.__htBellBus;
    }
    var inp = ctx.createGain();
    var mud = ctx.createBiquadFilter();
    mud.type = 'peaking'; mud.frequency.value = 390; mud.Q.value = 0.9; mud.gain.value = -3.0;
    var dry = ctx.createGain(); dry.gain.value = 1.0;
    inp.connect(mud); mud.connect(dry); dry.connect(dest);
    var send = ctx.createGain(); send.gain.value = 0.17;
    var shp = ctx.createBiquadFilter();
    shp.type = 'highpass'; shp.frequency.value = 480; shp.Q.value = 0.7;
    var conv = ctx.createConvolver(); conv.buffer = bellHallIR(ctx);
    var wet = ctx.createGain(); wet.gain.value = 0.27;
    mud.connect(send); send.connect(shp); shp.connect(conv); conv.connect(wet); wet.connect(dest);
    ctx.__htBellBus = { inp: inp, out: wet };
    ctx.__htBellBusDest = dest;
    return ctx.__htBellBus;
  }
  function bellChimeVoice(ctx, t, dur, f, vol, midi, opts, out, dest) {
    opts = opts || {};
    var pad = !!opts.pad;
    var D = Math.max(0.04, dur);
    var pk = clamp(vol == null ? 0.30 : vol, 0.008, 0.95);
    /* 1.1.12 — 음가에 비례한 깔끔한 어택(4~6ms)·릴리즈. 음가 끝(t+D)에서 정확히 0이 되어 다음 음 어택을 덮지 않는다. */
    var A = pad ? Math.min(0.040, Math.max(0.012, D * 0.35)) : Math.min(0.006, Math.max(0.003, D * 0.09));
    var R = pad ? Math.min(0.09, Math.max(0.02, D * 0.30)) : clamp(D * 0.16, 0.008, 0.032);
    var endRel = t + Math.max(A + 0.004, D - (opts.sameRepeat ? 0.008 : 0.002));
    var relT = Math.max(t + A + 0.002, endRel - R);
    var endT = relT + Math.max(0.004, endRel - relT);
    var g = out.gain;
    g.setValueAtTime(0, t);
    try { g.setValueCurveAtTime(fadeInCurve(48, pk), t, A); }
    catch (e) { g.linearRampToValueAtTime(pk, t + A); }
    var sus = pk * (pad ? 0.82 : (D > 0.30 ? 0.76 : 0.86));
    var bodyT = t + Math.min(0.16, Math.max(0.04, D * 0.45));
    if (bodyT < relT - 0.004) g.linearRampToValueAtTime(sus, bodyT);
    var atRel = (bodyT < relT - 0.004) ? sus : pk;
    var fn = Math.max(24, Math.min(64, Math.round(R * 2000)));
    try { g.setValueCurveAtTime(fadeOutCurve(fn, atRel), relT, Math.max(0.004, endT - relT)); }
    catch (e) { g.linearRampToValueAtTime(0, endT); }

    var o = ctx.createOscillator();
    o.setPeriodicWave(bellWave(ctx));
    o.frequency.setValueAtTime(f, t);
    o.connect(out);
    o.start(t); o.stop(endT + 0.03);
    var oscs = [o];
    /* 긴 음에만 4배음(2옥타브) 사인 '반짝임' — 정수배음이라 맑고 0.14초에 사라져 다음 음을 흐리지 않는다 */
    if (!pad && D >= 0.30 && f * 4 < ctx.sampleRate * 0.43) {
      var so = ctx.createOscillator(), sg = ctx.createGain();
      so.type = 'sine'; so.frequency.setValueAtTime(f * 4, t);
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(pk * 0.055, t + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      sg.gain.linearRampToValueAtTime(0, t + 0.16);
      so.connect(sg); sg.connect(out);
      so.start(t); so.stop(endT + 0.03);
      oscs.push(so);
    }
    return { t: t, dur: dur, osc: o, oscs: oscs, g: out, lfo: null, noise: null, pad: pad, until: endT + 0.06 };
  }

  function playTone(midi, dur, opts) {
    opts = opts || {};
    var ctx = opts.ctx || null;
    if (!ctx) { ensureCtx(); unlockAudio(); ctx = AC; }
    var dest = opts.dest || master;
    var kind = opts.kind || (I.id === 'sax' ? 'sax' : (opts.voice || P.voice || 'bell'));
    var t = (opts.at != null) ? opts.at : (ctx.currentTime + 0.02);
    if (t < ctx.currentTime) t = ctx.currentTime + 0.005;   /* 이미 지난 시각은 지금으로 당긴다 */
    var f = mfreq(midi, opts.a4 || 440);
    var vol = opts.vol == null ? 0.32 : opts.vol;
    var out = ctx.createGain();          /* 음 하나의 최종 볼륨·엔벨로프 */
    if (kind === 'bell') out.connect(bellBus(ctx, dest).inp);   /* 1.1.12 — 공용 벨 버스(믹서·리버브 1개)로 연결 */
    else out.connect(dest);
    var oscs = [], lfo = null, noise = null;

    var atk = Math.min(kind === 'sax' ? 0.028 : 0.085, Math.max(0.012, dur * 0.4));
    var rel = Math.min(0.22, Math.max(0.05, dur * 0.33));
    var sustainEnd = t + Math.max(atk + 0.008, dur - rel);

    if (kind === 'sax') {
      /* --- 리드 발진: 톱니 + 사각(홀수 배음) 살짝 디튠 --- */
      var o1 = ctx.createOscillator();
      o1.setPeriodicWave(waveFor(ctx, 'sax'));
      o1.frequency.value = f;
      var o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = f * 1.0025;
      var g1 = ctx.createGain(); g1.gain.value = 1.0;
      var g2 = ctx.createGain(); g2.gain.value = 0.22;
      o1.connect(g1); o2.connect(g2);
      var mix = ctx.createGain(); mix.gain.value = 0.62;
      g1.connect(mix); g2.connect(mix);
      oscs.push(o1, o2);

      /* 리드 숨결 — 부드러운 클리핑으로 살짝 거칠게 */
      var shaper = ctx.createWaveShaper();
      var n = 1024, curve = new Float32Array(n), k = 2.0;
      for (var i = 0; i < n; i++) {
        var x = (i / (n - 1)) * 2 - 1;
        curve[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      shaper.curve = curve;
      shaper.oversample = '2x';
      mix.connect(shaper);

      /* 폼언트 공명(850·1550Hz) + 풍성한 저중음(260Hz) */
      var fm1 = ctx.createBiquadFilter();
      fm1.type = 'peaking'; fm1.frequency.value = 850; fm1.Q.value = 1.1; fm1.gain.value = 6;
      var fm2 = ctx.createBiquadFilter();
      fm2.type = 'peaking'; fm2.frequency.value = 1550; fm2.Q.value = 1.4; fm2.gain.value = 5;
      var low = ctx.createBiquadFilter();
      low.type = 'peaking'; low.frequency.value = 260; low.Q.value = 0.8; low.gain.value = 4;
      /* 밝기 스윕 — 어택에서 컷오프가 700 → 2600Hz로 빠르게 열렸다가 1600Hz로 잦아든다.
         리드가 '뿌~' 하고 붙는 소리의 핵심. */
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 1.0;
      lp.frequency.setValueAtTime(700, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.045);
      lp.frequency.exponentialRampToValueAtTime(1600, t + 0.28);
      shaper.connect(low); low.connect(fm1); fm1.connect(fm2); fm2.connect(lp); lp.connect(out);

      /* 엔벨로프: 빠른 어택 → 살짝 불다가 잦아드는 리드 소리 */
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(vol * 1.05, t + atk);
      if (dur > 0.3) {
        out.gain.exponentialRampToValueAtTime(vol * 0.88, t + atk + 0.14);
        out.gain.setValueAtTime(vol * 0.88, sustainEnd);
      } else {
        out.gain.setValueAtTime(vol * 0.95, sustainEnd);
      }
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      /* 비브라토 — 조금 늦게 붙어 점점 깊게 */
      lfo = ctx.createOscillator();
      lfo.frequency.value = (opts.vib && opts.vib > 0) ? opts.vib : 5.4;
      var lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.55, Math.max(0.15, dur * 0.8)));
      lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.1);

      var sendS = ctx.createGain(); sendS.gain.value = 0.20;
      out.connect(sendS); sendS.connect(hall(ctx, dest).inp);

      o1.start(t); o1.stop(t + dur + 0.14);
      o2.start(t); o2.stop(t + dur + 0.14);
      return { t: t, dur: dur, osc: o1, oscs: oscs, g: out, lfo: lfo, noise: null };
    }

    /* --- 1.1.11 맑은 벨소리(기본) / 1.0.5 실제 플루트 녹음 샘플 --- */
    if (kind === 'bell') return bellChimeVoice(ctx, t, dur, f, vol, midi, opts, out, dest);
    if (sampleOk() && !opts.noSample) return sampleVoice(ctx, t, dur, f, vol, midi, opts, out, dest);
    return fluteVoice(ctx, t, dur, f, vol, midi, opts, out, dest);
  }

  /* ---------- 탭 구성 ---------- */
  var TABS = [
    ['home', '홈'],
    ['tuner', '튜너'],
    ['finger', '운지법'],
    ['basics', '기초·용어'],
    ['lv1', '기본기'],
    ['lv2', '중급'],
    ['lv3', I.id === 'sax' ? '재즈·고급' : '고급'],
    ['scales', '음계'],
    ['contest', '🏆 대회'],
    ['ensemble', '🎻 합주·편곡'],
    ['practice', '연습곡'],
    ['metro', '메트로놈'],
    ['mine', '내 악보'],
    ['log', '내 기록']
  ];

  function buildShell() {
    $('#appTitle').innerHTML = I.emoji + ' ' + esc(I.name) + ' <span class="ver">v' + I.version + '</span>';
    document.title = I.name + ' v' + I.version;
    $('#navJump').innerHTML = TABS.map(function (t) {
      return '<a data-sec="' + t[0] + '"' + (S.sec === t[0] ? ' class="on"' : '') + '>' + esc(t[1]) + '</a>';
    }).join('');
    $('#app').innerHTML = TABS.map(function (t) {
      return '<section class="page" id="sec-' + t[0] + '"' + (S.sec === t[0] ? '' : ' style="display:none"') + '></section>';
    }).join('') + '<footer id="foot"></footer>';
    $$('#navJump a').forEach(function (a) {
      a.onclick = function () { go(a.dataset.sec); };
    });
    $('#foot').textContent = I.name + ' v' + I.version + ' · 개인 연습용 앱 · 마이크 소리는 기기 안에서만 분석합니다';
  }

  /* 1.1.10 — 곱·상세 화면을 닫고 목록으로 돌아가는 공통 처리.
     상단 탭을 누를 때(이미 켜진 탭을 다시 눌러도) 열려 있던 곡 연주 화면을 닫고
     그 탭의 메뉴(목차·곡 목록)가 바로 열리게 한다 — 곱을 다 듣고 다른 곡을 고를 때 한 번에 목록으로 온다. */
  function closePieceView() {
    try { stopPlay(); } catch (e) { }
    try { if (typeof FS !== 'undefined' && FS.on && fsClose) fsClose(); } catch (e) { }
    P.piece = null; P.selA = null; P.selB = null; P.curBeat = 0; P.paused = false;
    var ov = $('#ownView');
    if (ov) { ov.style.display = 'none'; ov.innerHTML = ''; }
    var bar = $('#bar'); if (bar) bar.classList.remove('on');
    try { document.body.classList.remove('pb-on'); } catch (e) { }
  }
  function pagerKeyOf(sec) {
    if (sec === 'lv1' || sec === 'lv2' || sec === 'lv3') return 'sec-' + sec;
    return sec;
  }

  function go(sec) {
    /* 1.1.10 — 상단 탭은 언제 눌러도(이미 활성화된 탭을 다시 눌러도) 그 탭의 메뉴(목차 목록)를 연다.
       연습곡 탭이면 열려 있던 곡 연주 화면(#ownView)을 닫고 곡 목록이 바로 펼쳐진다. */
    if (sec === 'practice') closePieceView();
    S.sec = sec;
    $$('#navJump a').forEach(function (a) { a.classList.toggle('on', a.dataset.sec === sec); });
    $$('section.page').forEach(function (s) { s.style.display = (s.id === 'sec-' + sec) ? '' : 'none'; });
    renderSec(sec);
    try { if (window.Pager && Pager.toc) Pager.toc(pagerKeyOf(sec)); } catch (e) { }
    window.scrollTo(0, 0);
    syncBar();
  }

  function renderSec(sec) {
    if (sec === 'home') renderHome();
    else if (sec === 'tuner') renderTuner();
    else if (sec === 'finger') renderFinger();
    else if (sec === 'basics') renderBasics();
    else if (sec === 'lv1') renderLevel('basics');
    else if (sec === 'lv2') renderLevel('mid');
    else if (sec === 'lv3') renderLevel('adv');
    else if (sec === 'scales') renderScales();
    else if (sec === 'contest') renderContest();
    else if (sec === 'ensemble') renderEnsemble();
    else if (sec === 'practice') renderPractice();
    else if (sec === 'metro') renderMetro();
    else if (sec === 'mine') renderMine();
    else if (sec === 'log') renderLog();
  }

  /* ---------- 🏆 대회·콩쿠르 일정 (1.0.9) ---------- */
  function renderContest() {
    var el = $('#sec-contest');
    if (!el) return;
    if (window.Contest) Contest.mount(el);
    else el.innerHTML = '<div class="card"><p class="mute">대회 일정을 불러오지 못했어요.</p></div>';
  }

  /* ---------- 🎻 합주·편곡 (악보 서재 1.7.7 편곡 엔진 이식) ---------- */
  function renderEnsemble() {
    var el = $('#sec-ensemble');
    if (!el) return;
    if (window.Ensemble) { try { window.Ensemble.mount(el, { app: I.id }); } catch (e) { console.error('Ensemble', e); } }
    else el.innerHTML = '<div class="card"><p class="mute">합주·편곡 엔진을 불러오지 못했어요.</p></div>';
  }

  /* ---------- 홈 ---------- */
  function renderHome() {
    var el = $('#sec-home');
    if (!el) return;
    var parse = '<div class="chips" style="margin:4px 0 10px">' +
      '<span class="chip">기본기 ' + I.lessons.basics.length + '</span>' +
      '<span class="chip">중급 ' + I.lessons.mid.length + '</span>' +
      '<span class="chip">' + (I.id === 'sax' ? '재즈·고급 ' : '고급 ') + I.lessons.adv.length + '</span>' +
      '<span class="chip">연습곡 ' + I.pieces.length + '</span></div>';
    var items = [
      {
        t: '학습 목차', s: '기초·용어 · 기본기 · 중급 · 고급 · 음계 · 운지법 · 연습곡',
        k: '목차 학습 단계 순서',
        h: '<div class="card"><h3>📚 학습 목차</h3>' + parse +
          '<p class="mute small">단계를 누르면 그 단계의 <b>목차</b>가 열리고, 장을 고르면 한 장씩 넘겨 볼 수 있어요.</p>' +
          '<div class="pgquick">' +
          '<button class="pgqk" data-secgo="basics">기초·용어<small>' + (I.glossary.length + (I.horns ? 2 : 1)) + '장</small></button>' +
          '<button class="pgqk" data-secgo="lv1">기본기<small>' + I.lessons.basics.length + '장</small></button>' +
          '<button class="pgqk" data-secgo="lv2">중급<small>' + I.lessons.mid.length + '장</small></button>' +
          '<button class="pgqk" data-secgo="lv3">' + (I.id === 'sax' ? '재즈·고급' : '고급') + '<small>' + I.lessons.adv.length + '장</small></button>' +
          '<button class="pgqk" data-secgo="scales">음계<small>' + (I.scales.length + 1) + '장</small></button>' +
          '<button class="pgqk" data-secgo="finger">운지법<small>3장</small></button>' +
          '<button class="pgqk" data-secgo="practice">연습곡<small>' + I.pieces.length + '장</small></button>' +
          '<button class="pgqk" data-secgo="contest">🏆 대회 일정<small>' + (window.Contest ? Contest.count() : 0) + '건</small></button>' +
          '</div></div>'
      },
      {
        t: '소리부터 시작', s: '튜너 · 운지법', k: '튜너 운지법 시작 음정',
        h: '<div class="card"><h3>' + (I.id === 'sax' ? '🎷 튜너로 시작' : '🪈 소리부터 시작') + '</h3>' +
          '<p class="mute">' + (I.id === 'sax'
            ? '마이크를 켜고 소리를 내면 마이크가 잡은 실음을 골라 둔 악기(알토·테너·소프라노·바리톤)의 <b>기보음</b>으로 바꿔 보여 줍니다. A4=440/442Hz를 고를 수 있어요.'
            : '연습 전에 몸을 풀고 내 악기 음정을 확인하세요. A4=440/442Hz 중 고르고, 음을 길게 불면 바늘이 0에 붙습니다.') + '</p>' +
          '<div class="row"><button class="btn" id="goTuner">튜너 열기</button>' +
          '<button class="btn ghost" id="goFinger">운지법 보기</button></div></div>'
      },
      {
        t: '내 악보 가져오기', s: '사진·PDF 악보를 메트로놈에 맞춰', k: '악보 가져오기 PDF 사진',
        h: '<div class="card"><h3>📂 내 악보 가져오기</h3>' +
          '<p class="mute">사진·PDF 악보(스캔한 악보, 종이 악보를 찍은 사진)를 가져오면 오선과 마디를 찾아 메트로놈에 맞춰 연습할 수 있어요. 인쇄가 깨끗할수록 잘 읽습니다.</p>' +
          '<label class="btn" style="cursor:pointer;display:inline-flex;align-items:center">파일 가져오기' +
          '<input type="file" id="homeImp" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" multiple style="display:none"></label>' +
          '<button class="btn ghost" id="goMine">내 악보 보기</button></div>'
      },
      {
        t: '오늘의 30분 루틴', s: '순서대로 20~40분', k: '루틴 30분 연습 시간',
        h: '<div class="card"><h3>⏱ 오늘의 30분 루틴</h3><ol class="steps">' +
          I.routine.map(function (r) { return '<li><b>' + esc(r.t) + '</b> (' + r.m + '분) — ' + esc(r.d) + '</li>'; }).join('') +
          '</ol><div class="row"><button class="btn sm" id="homeRoutine">루틴대로 시작</button>' +
          '<button class="btn ghost sm" id="homeMetro">메트로놈</button></div>' +
          '<div class="mute" style="margin-top:6px">짧게 자주가 좋아요. 하루 20~40분, 매일 같은 시간이면 더 좋습니다.</div></div>'
      },
      {
        t: '빠른 이동', s: '운지법 · 음계 · 연습곡 · 메트로놈', k: '이동 바로가기',
        h: '<div class="card"><h3>🎯 빠른 이동</h3><div class="quick">' +
          '<button class="btn ghost" data-go="finger">운지법</button>' +
          '<button class="btn ghost" data-go="scales">음계·스케일</button>' +
          '<button class="btn ghost" data-go="practice">연습곡</button>' +
          '<button class="btn ghost" data-go="metro">메트로놈</button>' +
          '</div></div>'
      },
      {
        t: '대회·콩쿠르 일정', s: '국내·해외 대회 일정·접수·공식 링크', k: '대회 콩쿠르 경연대회 일정 접수',
        h: '<div class="card"><h3>🏆 대회·콩쿠르 일정</h3>' +
          '<p class="mute">' + (window.Contest ? Contest.count() : 0) + '건의 대회를 국내·해외·동호인으로 나눠 한 장씩 볼 수 있어요. 공식 공고로 확인한 날짜만 적었고, 아직 공고 전인 대회는 지난 회차 기준으로 적었습니다.</p>' +
          '<button class="btn" data-secgo="contest">대회 일정 열기</button></div>'
      },
      {
        t: '이 앱에 대하여', s: '음역 · 개인정보 · 운지 출처', k: '정보 출처 개인정보 음역',
        h: '<div class="card"><h3>ℹ️ 이 앱에 대하여</h3>' +
          '<ul class="mute small">' +
          '<li>' + esc(I.family) + ' · 음역 ' + esc(I.rangeLabel) + '</li>' +
          '<li>광고 없음, 로그인 없음. 마이크 소리는 기기 안에서만 음정을 재고 서버로 보내지 않아요.</li>' +
          '<li>운지는 The Woodwind Fingering Guide의 기본 운지표를 따랐습니다. 악기·연주자에 따라 대체 운지를 함께 보여 줍니다.</li>' +
          '<li>악보의 음은 모두 <b>' + esc(I.written) + '</b> 기준입니다.</li>' +
          '</ul></div>'
      }
    ];
    Pager.mount(el, 'home', {
      title: esc(I.name),
      intro: esc(I.tagline),
      items: items,
      meta: '전체 ' + items.length + '장 · 장을 누르면 하나씩 넘겨 볼 수 있어요',
      after: function () { wireHome(); }
    });
  }

  function wireHome() {
    var t = $('#goTuner'); if (t) t.onclick = function () { go('tuner'); };
    var f = $('#goFinger'); if (f) f.onclick = function () { go('finger'); };
    var m = $('#goMine'); if (m) m.onclick = function () { go('mine'); };
    var mc = $('#homeMetro'); if (mc) mc.onclick = function () { go('metro'); };
    var rt = $('#homeRoutine'); if (rt) rt.onclick = function () {
      go('tuner');
      setTimeout(function () { if (typeof TUN !== 'undefined' && TUN.start) TUN.start(); }, 400);
    };
    $$('#sec-home [data-go]').forEach(function (b) { b.onclick = function () { go(b.dataset.go); }; });
    $$('#sec-home [data-secgo]').forEach(function (b) { b.onclick = function () { go(b.dataset.secgo); }; });
    var hi = $('#homeImp'); if (hi) hi.onchange = function () { importFiles(this.files); this.value = ''; };
  }

  /* ---------- 기초·용어 ---------- */
  function renderBasics() {
    var el = $('#sec-basics');
    var trans = '';
    if (I.horns) {
      trans = '<div class="card"><h3>이조 악기 한눈에 보기</h3>' + ILL.get('basic', '이조 악기 한눈에 보기') +
        '<p class="mute">색소폰은 같은 운지로 악기마다 다른 높이의 소리가 납니다. 악보에 적힌 음(기보음)은 같고, 실제 소리(실음)만 달라요.</p>' +
        '<table class="ktable"><tr><th>악기</th><th>조</th><th>기보 C4는</th><th>실음(콘서트)</th><th>전체 실음역</th></tr>' +
        I.horns.map(function (h) {
          var c = 60 + h.offset;
          return '<tr><td><b>' + esc(h.name) + '</b></td><td>' + esc(h.key) + '</td><td>C4</td><td>' + mname(c) + ' (' + h.cls + ')</td><td>' + mname(58 + h.offset) + '~' + mname(90 + h.offset) + '</td></tr>';
        }).join('') + '</table>' +
        '<div class="mute" style="margin-top:6px">예: 알토에서 <b>기보 A4</b>를 연주하면 실음은 <b>C4(261.6Hz)</b>. 튜너가 마이크로 잡은 실음을 기보음으로 바꿔 보여 주는 이유예요.</div></div>';
    }
    var items = [{
      t: '이 악기의 기본', s: '음역 · 기준음 · 악보 · 튜닝', k: '음역 기준음 악보 튜닝 A4 440 442',
      h: '<div class="card"><h3>이 악기의 기본</h3>' + ILL.get('basic', '이 악기의 기본') + '<ul class="mute small">' +
        '<li><b>음역:</b> ' + esc(I.rangeLabel) + '</li>' +
        '<li><b>기준음:</b> A4 = 440Hz(또는 442Hz). 튜너에서 바꿀 수 있어요.</li>' +
        '<li><b>악보:</b> 높은음자리표, 이 앱의 악보는 모두 ' + esc(I.written) + ' 기준.</li>' +
        '<li><b>튜닝:</b> ' + esc(I.tuningNote) + '</li>' +
        '</ul></div>'
    }];
    if (I.horns) items.push({ t: '이조 악기 한눈에 보기', s: '알토 · 테너 · 소프라노 · 바리톤', k: '이조 실음 기보음 알토 테너 소프라노 바리톤', h: trans });
    I.glossary.forEach(function (g) {
      items.push({
        t: g[0], s: g[1], k: g[1],
        h: '<div class="card"><h3>' + esc(g[0]) + '</h3>' + ILL.get('gloss', g[0]) + '<p>' + esc(g[1]) + '</p></div>'
      });
    });
    items.push({
      t: '연습을 오래 하는 법', s: '20분이 2시간보다 낫습니다', k: '연습 시간 자세 통증 습관',
      h: '<div class="card"><h3>연습을 오래 하는 법</h3>' + ILL.get('basic', '연습을 오래 하는 법') + '<ol class="steps">' +
        '<li>매일 같은 시간, 짧게라도 — 20분이 2시간보다 낫습니다.</li>' +
        '<li>어려운 부분은 4마디만 떼어 내어 60% 속도로 반복.</li>' +
        '<li>연습 시작 전 튜너로 기준음 확인, 끝나면 오늘 배운 것을 1분 롱톤으로 정리.</li>' +
        '<li>몸이 아프면 멈추세요. 어깨·손목 통증은 자세 문제인 경우가 많습니다.</li>' +
        '</ol></div>'
    });
    Pager.mount(el, 'basics', {
      title: '기초·용어',
      intro: esc(I.tagline),
      items: items,
      search: true,
      searchHint: '용어 찾기 (예: 앙부슈르, 서브톤)',
      meta: '기본 정보 ' + (I.horns ? 2 : 1) + '장 + 용어 ' + I.glossary.length + '장 + 연습법 1장 — 장을 누르면 한 장씩'
    });
  }

  /* ---------- 단계별 레슨 ---------- */
  var LVL = {
    basics: { title: '기본기', desc: '소리내기·호흡·롱톤·텅잉 — 첫 두 달에 할 일' },
    mid: { title: I.id === 'sax' ? '중급' : '중급', desc: '옥타브·중간 음역·비브라토·아티큘레이션' },
    adv: { title: I.id === 'sax' ? '재즈·고급' : '고급', desc: I.id === 'sax' ? '블루스·스윙·오버톤·알티시모' : '더블텅잉·순환호흡·고음역·프레이징' }
  };
  function renderLevel(k) {
    var el = $('#sec-lv' + (k === 'basics' ? 1 : k === 'mid' ? 2 : 3));
    var L = I.lessons[k];
    var items = L.map(function (c, i) {
      return {
        t: c.t, s: c.goal,
        h: '<div class="card"><h3><span class="badge">' + (i + 1) + '</span> ' + esc(c.t) + '</h3>' + ILL.get('level', c.t) +
          '<div class="lbl">목표</div><div>' + esc(c.goal) + '</div>' +
          '<div class="lbl">이렇게 하세요</div><ol class="steps">' + c.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
          '<div class="lbl">흔한 실수</div><div>' + c.mistakes.map(function (m) { return '<span class="fb">' + esc(m) + '</span>'; }).join('') + '</div>' +
          '<div class="lbl">오늘의 연습</div><div>' + esc(c.drill) + '</div>' +
          (c.piece ? '<div class="row" style="margin-top:10px"><button class="btn sm" data-piece="' + c.piece + '">연습곡 열기</button></div>' : '') +
          '</div>'
      };
    });
    Pager.mount(el, el.id, {
      title: LVL[k].title,
      intro: esc(LVL[k].desc),
      items: items,
      meta: '전체 ' + L.length + '장 · 순서대로 한 장씩 넘겨 보세요',
      after: function () {
        $$('#' + el.id + ' [data-piece]').forEach(function (b) {
          b.onclick = function () { openPiece(b.dataset.piece); };
        });
      }
    });
  }

  /* ---------- 음계 ---------- */
  function renderScales() {
    var el = $('#sec-scales');
    var items = I.scales.map(function (s) {
      return {
        t: s.t, s: s.d,
        h: '<div class="card"><h3>' + esc(s.t) + '</h3><div class="mute">' + esc(s.d) + '</div>' +
          (s.piece ? '<div class="row" style="margin-top:8px"><button class="btn sm" data-sc="' + s.piece + '">악보·재생</button></div>'
                   : '<div class="mute small" style="margin-top:6px">악보는 곧 추가될 예정이에요. 튜너와 메트로놈으로 직접 연습해 보세요.</div>') +
          '</div>'
      };
    });
    items.push({
      t: '스케일 연습 방법', s: '60부터, 틀리면 10% 느리게', k: '스케일 연습 방법 아르페지오',
      h: '<div class="card"><h3>스케일 연습 방법</h3>' + ILL.get('scale', '스케일 연습 방법') + '<ol class="steps">' +
        '<li>한 조를 ♩=60에서 8분음표로 상행·하행. 틀리면 10% 느리게.</li>' +
        '<li>같은 조의 아르페지오(1-3-5-8)를 이어서.</li>' +
        '<li>소리가 고른지 녹음해 듣고, 손가락 소리(키 소리)가 크면 천천히.</li>' +
        '<li>익숙해지면 2옥타브, 그다음 다른 조로.</li>' +
        '</ol></div>'
    });
    Pager.mount(el, 'scales', {
      title: '음계·스케일',
      intro: '스케일은 손가락과 공기를 한 번에 익히는 가장 좋은 연습입니다. 각 장에서 악보를 바로 열 수 있어요.',
      items: items,
      meta: '음계 ' + I.scales.length + '장 + 연습 방법 1장',
      after: function () {
        $$('#sec-scales [data-sc]').forEach(function (b) { b.onclick = function () { openPiece(b.dataset.sc); }; });
      }
    });
  }

  /* ================= 튜너 ================= */
  var TUN = {
    running: false, src: 'none', a4: +(LS('a4') || 440), stab: LS('stab') || 'stable',
    optOpen: false,
    mode: LS('tmode') || 'auto', sel: null, done: {},
    freq: 0, cents: 0, rms: 0, clarity: 0, note: '', wm: 0,
    nat: null, natAt: 0, stream: null, ctx: null, analyser: null, buf: null, timer: null,
    silent: true, holdAt: 0, lastBeep: 0,
    lock: null, lockCnt: 0, sw: null, swCnt: 0, outBase: null, outCnt: 0, outCand: 0,
    pluckAt: 0, holdoff: false, pluckFrames: 0, lostAt: 0, holdOn: false, lastLoudAt: 0, prevRms: 0, peak: 0.02,
    refMode: LS('refmode') === '1', refLoop: LS('refloop') === '1', refMsg: ''
  };
  var TUN_HOLDOFF = 150, TUN_HOLD = 1350, TUN_OUT = 40, TUN_SWITCH = 4, TUN_DONE = 750;

  function nativeOK() {
    try { return !!(window.NativeTuner && window.NativeTuner.available && String(NativeTuner.available()) === 'true'); } catch (e) { return false; }
  }
  function tunDead() { return TUN.stab === 'precise' ? 2 : 4; }
  function tunK() { return TUN.stab === 'precise' ? 0.30 : 0.235; }
  function resetFlow() {
    TUN.cents = 0; TUN.freq = 0; TUN.silent = true; TUN.holdAt = 0; TUN.outBase = null;
    TUN.outCnt = 0; TUN.outCand = 0; TUN.lock = null; TUN.lockCnt = 0; TUN.sw = null; TUN.swCnt = 0;
    TUN.holdOn = false; TUN.lostAt = 0; TUN.prevRms = 0; TUN.pluckFrames = 0; TUN.holdoff = false;
  }
  function noteByMidi(m) {
    for (var i = 0; i < I.notes.length; i++) if (I.notes[i].m === m) return I.notes[i];
    return null;
  }
  function nearestWritten(mw) {
    var best = I.notes[0], bd = 1e9;
    for (var i = 0; i < I.notes.length; i++) {
      var d = Math.abs(I.notes[i].m - mw);
      if (d < bd) { bd = d; best = I.notes[i]; }
    }
    return best;
  }

  function tunStart() {
    if (TUN.running) { tunStop(); return; }
    ensureCtx();
    TUN.done = {}; resetFlow(); TUN.peak = 0.02; TUN.nat = null;
    var msg = $('#tunMsg');
    if (nativeOK()) {
      var r = '';
      try { NativeTuner.setRange(I.detect[0], I.detect[1]); } catch (e) { }
      try { r = String(NativeTuner.start() || ''); } catch (e) { r = 'error:' + e; }
      if (r === 'ok') {
        TUN.src = 'native'; TUN.running = true;
        armUI(true);
        if (msg) msg.innerHTML = '듣고 있어요 (앱 마이크 직접 입력). ' + (I.id === 'sax' ? '마우스피스 소리나 긴 음으로 확인해 보세요.' : '음을 길게 불어 보세요.') + '<br><span class="mute">소리는 이 기기 안에서만 재고 서버로 보내지 않아요.</span>';
        clearInterval(TUN.timer); TUN.timer = setInterval(tunTick, 110);
        return;
      }
      if (r === 'perm') {
        TUN.src = 'native-pending'; TUN.permFrom = Date.now();
        armUI(true);
        if (msg) msg.innerHTML = '마이크 사용을 허용해 주세요. 허용 창이 보이면 <b>허용</b>을 눌러 주세요.';
        clearInterval(TUN.timer); TUN.timer = setInterval(tunPermTick, 400);
        return;
      }
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (msg) msg.innerHTML = '이 브라우저에서는 마이크를 열 수 없어요. 앱(APK)에서는 마이크 튜너가 동작합니다.<br>마이크 없이 맞추려면 <b>기준음 듣기</b> 모드를 쓰세요.';
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }).then(function (st) {
      TUN.stream = st; TUN.ctx = ensureCtx();
      var src = TUN.ctx.createMediaStreamSource(st);
      TUN.analyser = TUN.ctx.createAnalyser();
      TUN.analyser.fftSize = 8192;
      TUN.analyser.smoothingTimeConstant = 0;
      src.connect(TUN.analyser);
      TUN.buf = new Float32Array(TUN.analyser.fftSize);
      TUN.src = 'web'; TUN.running = true; TUN.sr = TUN.ctx.sampleRate;
      armUI(true);
      if (msg) msg.innerHTML = '듣고 있어요. 음을 길게 불어 보세요.<br><span class="mute">소리는 이 기기 안에서만 분석해요.</span>';
      clearInterval(TUN.timer); TUN.timer = setInterval(tunTick, 110);
    }).catch(function (e) {
      TUN.running = false; TUN.src = 'none';
      if (msg) msg.innerHTML = '마이크를 열지 못했어요.<br>· 설정 → 애플리케이션 → ' + esc(I.name) + ' → 권한 → <b>마이크 허용</b><br>· 마이크가 없으면 <b>기준음 듣기</b> 모드로 귀로 맞출 수 있어요.';
      armUI(false);
      var b = $('#tunStart'); if (b) b.textContent = '🎙 다시 시도';
    });
  }
  function tunPermTick() {
    var ok = false;
    try { ok = String(NativeTuner.running()) === 'true'; } catch (e) { }
    if (ok) {
      clearInterval(TUN.timer); TUN.timer = null;
      TUN.src = 'native'; TUN.running = true; TUN.nat = null;
      armUI(true);
      var msg = $('#tunMsg');
      if (msg) msg.innerHTML = '듣고 있어요 (앱 마이크 직접 입력). 음을 길게 불어 보세요.';
      TUN.timer = setInterval(tunTick, 110);
      return;
    }
    if (Date.now() - TUN.permFrom > 25000) {
      clearInterval(TUN.timer); TUN.timer = null; TUN.running = false; TUN.src = 'none';
      var m = $('#tunMsg');
      if (m) m.innerHTML = '마이크 권한이 아직 허용되지 않았어요. 설정에서 마이크를 허용한 뒤 <b>다시 시도</b>를 눌러 주세요.';
      armUI(false);
      var b = $('#tunStart'); if (b) b.textContent = '🎙 다시 시도';
    }
  }
  function armUI(on) {
    var b = $('#tunStart'); if (b) b.textContent = on ? '■ 마이크 끄기' : '🎙 마이크 켜고 조율 시작';
  }
  function tunStop() {
    TUN.running = false; TUN.src = 'none'; TUN.nat = null; TUN.rms = 0; TUN.clarity = 0;
    resetFlow();
    if (TUN.timer) { clearInterval(TUN.timer); TUN.timer = null; }
    try { if (window.NativeTuner) NativeTuner.stop(); } catch (e) { }
    if (TUN.stream) { try { TUN.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { } TUN.stream = null; }
    TUN.analyser = null;
    armUI(false);
    var m = $('#tunMsg'); if (m) m.textContent = '마이크가 꺼졌어요.';
    paintIdle();
  }
  window.__htTunerStopped = function () {
    if (!TUN.running) return;
    if (TUN.timer) { clearInterval(TUN.timer); TUN.timer = null; }
    TUN.running = false; TUN.src = 'none'; TUN.nat = null;
    resetFlow(); paintIdle(); armUI(false);
    var m = $('#tunMsg'); if (m) m.textContent = '앱을 벗어나서 마이크를 껐어요. 돌아와서 다시 눌러 주세요.';
  };
  window.__htTunerDenied = function () {
    if (TUN.src !== 'native-pending') return;
    if (TUN.timer) { clearInterval(TUN.timer); TUN.timer = null; }
    TUN.running = false; TUN.src = 'none';
    var m = $('#tunMsg');
    if (m) m.innerHTML = '마이크 권한이 허용되지 않았어요. 설정 → 애플리케이션 → ' + esc(I.name) + ' → 권한 → <b>마이크 허용</b> 후 다시 시도해 주세요.';
    armUI(false);
  };

  function tunTick() {
    if (!TUN.running) return;
    var f = 0, rms = 0, clarity = 0;
    if (TUN.src === 'native') {
      if (!TUN.nat || Date.now() - TUN.natAt > 900) {
        try {
          var s = String(NativeTuner.read() || '');
          if (s && s !== 'none') {
            var p = s.split(',');
            TUN.nat = { f: +p[0] || 0, rms: +p[1] || 0, clarity: +p[2] || 0 };
            TUN.natAt = Date.now();
          }
        } catch (e) { }
      }
      if (TUN.nat) { f = TUN.nat.f; rms = TUN.nat.rms; clarity = TUN.nat.clarity; }
    } else if (TUN.analyser) {
      TUN.analyser.getFloatTimeDomainData(TUN.buf);
      var r = window.MPitch.detect(TUN.buf, TUN.ctx.sampleRate, I.detect[0], I.detect[1]);
      f = r.f; rms = r.rms; clarity = r.clarity;
    } else return;

    var noteEl = $('#tunNote'), subEl = $('#tunSub'), centsEl = $('#tunCents'), lvl = $('#tunLevel'), hintEl = $('#tunHint'), tgtEl = $('#tunTarget');
    if (!noteEl) return;
    TUN.rms = rms; TUN.clarity = clarity;
    if (lvl) lvl.style.width = clamp(rms / 0.12 * 100, 0, 100) + '%';

    var gate = Math.max(0.0028, TUN.peak * 0.045);
    TUN.peak = Math.max(rms, TUN.peak * 0.995);
    var now = performance.now();

    if (f <= 0 || rms < gate || clarity < 0.5) {
      if (!TUN.lostAt) TUN.lostAt = now;
      if (!TUN.silent && now - TUN.lostAt < TUN_HOLD) {
        TUN.holdOn = true;
        var gh = $('#tunGauge'); if (gh) gh.classList.add('tun-hold');
        if (subEl) subEl.textContent = '마지막 음을 붙잡고 있어요';
        return;
      }
      TUN.silent = true; resetFlow();
      var gh2 = $('#tunGauge'); if (gh2) gh2.classList.remove('tun-hold');
      noteEl.textContent = '—'; noteEl.style.color = '';
      if (subEl) subEl.textContent = rms < gate ? (I.id === 'sax' ? '소리를 내 보세요' : '음을 불어 보세요') : '음을 알아듣는 중…';
      if (centsEl) { centsEl.textContent = ''; centsEl.style.color = ''; }
      if (hintEl) { hintEl.textContent = ''; hintEl.className = 'tun-hint'; }
      var ok0 = $('#tunOk'); if (ok0) ok0.style.display = 'none';
      paintIdle();
      return;
    }
    TUN.lostAt = 0;

    /* 어택 무시 */
    var newPluck = false;
    if (!TUN.loud) newPluck = true;
    else if (now - (TUN.lastLoudAt || 0) > 220) newPluck = true;
    else if (TUN.prevRms > gate && rms > TUN.prevRms * 2.2 && rms > gate * 3) newPluck = true;
    TUN.prevRms = rms; TUN.loud = true; TUN.lastLoudAt = now;
    if (newPluck) {
      TUN.pluckAt = now; TUN.holdoff = true; TUN.pluckFrames = 0; TUN.outCnt = 0; TUN.outCand = 0; TUN.outBase = null;
      TUN.lock = null; TUN.lockCnt = 0; TUN.sw = null; TUN.swCnt = 0; TUN.holdAt = 0;
    }
    if (TUN.holdoff && (now - TUN.pluckAt < TUN_HOLDOFF || TUN.pluckFrames < 1)) {
      TUN.pluckFrames++;
      if (subEl) subEl.textContent = '소리가 시작되는 순간 — 음정을 재는 중';
      return;
    }
    TUN.holdoff = false;

    /* 목표 음 */
    var target = null, wm = 0;
    if (TUN.mode === 'fixed' && TUN.sel != null) {
      target = noteByMidi(TUN.sel);
    } else {
      var cm = 69 + 12 * Math.log(f / TUN.a4) / Math.LN2;   /* 실음 MIDI */
      var wf = c2w(cm);
      var cand = nearestWritten(wf).m;
      if (TUN.lock == null) { TUN.lock = cand; TUN.lockCnt = 1; }
      else if (cand === TUN.lock) { TUN.lockCnt = Math.min(TUN_SWITCH, TUN.lockCnt + 1); TUN.swCnt = 0; }
      else {
        if (cand === TUN.sw) TUN.swCnt++; else { TUN.sw = cand; TUN.swCnt = 1; }
        if (TUN.swCnt >= TUN_SWITCH && clarity >= 0.75) { TUN.lock = cand; TUN.lockCnt = 1; TUN.swCnt = 0; TUN.cents = 0; TUN.holdAt = 0; TUN.outBase = null; }
      }
      target = noteByMidi(TUN.lock) || nearestWritten(wf);
    }
    wm = target.m;
    var tf = mfreq(w2c(wm), TUN.a4);       /* 목표 실음 주파수 */
    var centsRaw = centsOf(f, tf);

    /* 단발 아웃라이어 무시 */
    var base = TUN.outBase == null ? TUN.cents : TUN.outBase;
    if (!TUN.silent && Math.abs(centsRaw - base) > TUN_OUT) {
      if (TUN.outCnt > 0 && Math.abs(centsRaw - TUN.outCand) < 25) TUN.outCnt++;
      else { TUN.outCand = centsRaw; TUN.outCnt = 1; }
      if (TUN.outCnt < 3) { if (subEl) subEl.textContent = '음정을 확인하는 중…'; return; }
    }
    TUN.outBase = centsRaw; TUN.outCnt = 0; TUN.outCand = 0;

    /* 데드존 스냅 + 스무딩 */
    var dz = tunDead();
    var snap = Math.abs(centsRaw) <= dz;
    var tgt = snap ? 0 : centsRaw;
    if (TUN.silent) TUN.cents = tgt;
    else TUN.cents += (tgt - TUN.cents) * tunK();
    TUN.silent = false;
    var cents = snap ? 0 : TUN.cents;
    var inTune = snap && Math.abs(TUN.cents) <= dz + 1.5;

    TUN.freq = f; TUN.wm = wm; TUN.note = target.l;

    /* 화면 */
    var big = target.l;
    noteEl.innerHTML = big + (I.horns ? '<small> 기보</small>' : '');
    var sub;
    if (I.horns) {
      sub = '(' + I.concert + ' ' + mname(w2c(wm)) + ') · ' + f.toFixed(1) + 'Hz · ' + hornLabel();
    } else {
      sub = f.toFixed(1) + 'Hz · ' + target.air + ' 음역' + (TUN.mode === 'fixed' ? ' · 음 고정' : ' · 가까운 음 자동');
    }
    if (subEl) subEl.textContent = sub;
    if (tgtEl) tgtEl.textContent = (I.horns ? '기보 ' : '') + target.l + ' 목표 ' + tf.toFixed(1) + 'Hz';
    var dir = cents < -0.5 ? (I.id === 'sax' ? '조금 낮아요 · 넥(마우스피스)을 살짝 밀어 넣어요' : '조금 낮아요 · 헤드조인트를 살짝 밀어 넣어요')
      : (cents > 0.5 ? (I.id === 'sax' ? '조금 높아요 · 마우스피스를 조금 빼요' : '조금 높아요 · 헤드조인트를 조금 빼요') : '딱 맞았어요!');
    if (hintEl) { hintEl.textContent = dir; hintEl.className = 'tun-hint' + (inTune ? ' ok' : ''); }
    if (centsEl) centsEl.textContent = (cents > 0 ? '+' : '') + Math.round(cents) + '센트';
    if (inTune) { noteEl.style.color = '#1d7a46'; if (centsEl) centsEl.style.color = '#1d7a46'; }
    else {
      var col = Math.abs(cents) <= 15 ? '#b45309' : '#c2410c';
      noteEl.style.color = col; if (centsEl) centsEl.style.color = col;
      TUN.holdAt = 0;
      var okE = $('#tunOk'); if (okE) okE.style.display = 'none';
    }
    var gh3 = $('#tunGauge'); if (gh3) gh3.classList.remove('tun-hold');
    paintGauge(cents, inTune);

    if (inTune) {
      if (!TUN.holdAt) TUN.holdAt = now;
      if (now - TUN.holdAt >= TUN_DONE && !TUN.done[wm]) {
        TUN.done[wm] = true;
        beep(wm);
        var okEl = $('#tunOk');
        if (okEl) { okEl.style.display = 'block'; okEl.textContent = '✅ ' + target.l + ' 맞았다!'; }
        TUN.holdAt = 0;
        markNoteButtons();
      }
    } else TUN.holdAt = 0;
  }

  /* ---------- 게이지 ---------- */
  function gPolar(c, r) {
    var a = (clamp(c, -50, 50) / 50) * (Math.PI / 2);
    return [160 + Math.sin(a) * r, 182 - Math.cos(a) * r];
  }
  function gArc(c1, c2, r) {
    var p1 = gPolar(c1, r), p2 = gPolar(c2, r);
    return 'M' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2);
  }
  function gaugeHtml() {
    return '<svg id="tunGauge" class="tun-arc" viewBox="0 0 320 210" role="img" aria-label="음정 바늘 게이지">' +
      '<path id="tgTrack" class="tg-track"/>' +
      '<path id="tgOk" class="tg-ok"/>' +
      '<g id="tgTicks"></g>' +
      '<g id="tunNeedle"><line x1="160" y1="182" x2="160" y2="62"/></g>' +
      '<circle class="tg-hub" cx="160" cy="182" r="7"/>' +
      '<text class="tg-lbl" x="18" y="196">−50</text>' +
      '<text class="tg-lbl" x="160" y="34">0</text>' +
      '<text class="tg-lbl" x="302" y="196">+50</text></svg>';
  }
  function buildGauge() {
    var tr = $('#tgTrack'), ok = $('#tgOk'), g = $('#tgTicks');
    if (!tr || !g) return;
    tr.setAttribute('d', gArc(-50, 50, 138));
    if (ok) ok.setAttribute('d', gArc(-5, 5, 138));
    g.innerHTML = '';
    var ns = 'http://www.w3.org/2000/svg';
    for (var c = -50; c <= 50; c += 5) {
      var major = Math.abs(c) % 25 === 0, center = c === 0;
      var r1 = center ? 118 : (major ? 124 : 129), r2 = 134;
      var a = gPolar(c, r1), b = gPolar(c, r2);
      var ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', a[0].toFixed(2)); ln.setAttribute('y1', a[1].toFixed(2));
      ln.setAttribute('x2', b[0].toFixed(2)); ln.setAttribute('y2', b[1].toFixed(2));
      ln.setAttribute('class', 'tg-tick' + (center ? ' center' : (major ? ' major' : '')));
      g.appendChild(ln);
    }
  }
  function paintGauge(cents, inTune) {
    var svg = $('#tunGauge');
    if (svg) {
      svg.classList.toggle('ok', !!inTune);
      var nd = $('#tunNeedle');
      if (nd) nd.setAttribute('transform', 'rotate(' + (clamp(cents, -50, 50) / 50 * 90).toFixed(2) + ' 160 182)');
    }
  }
  function paintIdle() {
    var svg = $('#tunGauge');
    if (svg) {
      svg.classList.remove('ok'); svg.classList.remove('tun-hold');
      var nd = $('#tunNeedle'); if (nd) nd.setAttribute('transform', 'rotate(0 160 182)');
    }
  }

  /* ---------- 기준음 ---------- */
  function refPlay(midi, dur) {
    ensureCtx();
    var c = I.horns ? w2c(midi) : midi;
    var o = playTone(c, dur || 1.8, { vol: 0.34, a4: TUN.a4, vib: 0, steady: true });
    var m = $('#tunRefMsg');
    if (m) m.textContent = '듣는 중: ' + (I.horns ? '기보 ' + mname(midi) + ' (' + I.concert + ' ' + mname(c) + ')' : mname(midi)) + ' · ' + mfreq(c, TUN.a4).toFixed(1) + 'Hz';
    return o;
  }
  function beep(midi) {
    if (!TUN.running) return;
    var now = Date.now();
    if (now - TUN.lastBeep < 1500) return;
    TUN.lastBeep = now;
    try { playTone(I.horns ? w2c(midi) : midi, 0.5, { vol: 0.14, a4: TUN.a4, vib: 0 }); } catch (e) { }
  }

  /* ---------- 튜너 화면 ---------- */
  function noteGroups() {
    var groups = [], cur = null;
    I.notes.forEach(function (nt) {
      var g = nt.air;
      if (!cur || cur.air !== g) { cur = { air: g, list: [] }; groups.push(cur); }
      cur.list.push(nt);
    });
    return groups;
  }

  function renderTuner() {
    var el = $('#sec-tuner');
    if (!el) return;
    var hornChips = '';
    if (I.horns) {
      hornChips = '<div class="lbl">악기 선택 (이조)</div><div class="chips">' +
        I.horns.map(function (h) {
          return '<button class="chip' + (h.id === horn ? ' on' : '') + '" data-horn="' + h.id + '">' + esc(h.name) + ' <span class="mute">(' + h.key + ')</span></button>';
        }).join('') + '</div>';
    }
    var tip = I.horns
      ? '음 버튼을 누르면 그 음을 고정해 맞춥니다(마이크가 꺼져 있으면 그 음의 실음을 들려줘요). ±4센트 안에 0.75초 머물면 바늘이 0에 붙고 그 음은 맞은 것으로 표시돼요.'
      : '음 버튼을 누르면 그 음을 고정해 맞춥니다(마이크가 꺼져 있으면 그 음 기준음을 들려줘요). ±4센트 안에 0.75초 머물면 바늘이 0에 붙고 그 음은 맞은 것으로 표시돼요.';
    var longTip = tip + ' 음을 시작한 직후 0.15초는 음정이 튀므로 재지 않고, 바늘은 묵직하게 따라가며, 소리가 사라지면 마지막 값을 1.3초 붙잡습니다.';
    el.innerHTML = '<h2>튜너</h2>' +
      /* ── 1) 마이크 켜기 — 화면 맨 위(스크롤 없이 바로) ── */
      '<div class="card tun-mic micOnly"><button class="btn big" id="tunStart">' +
        (TUN.running ? '■ 마이크 끄기' : '🎙 마이크 켜고 조율 시작') + '</button>' +
        '<div class="mute" id="tunMsg">' + (TUN.running
          ? '듣고 있어요. 음을 길게 불어 보세요.'
          : '마이크 권한을 물으면 허용해 주세요. 소리는 이 기기 안에서만 재고, 서버로 보내지 않아요.') + '</div></div>' +
      /* ── 2) 설정·옵션 — 기본은 접힘 ── */
      '<div class="card tun-opt"><button class="tun-opttog" id="tunOptTog"><span>⚙️ 설정·옵션</span>' +
        '<span class="tun-optar" id="tunOptArrow">' + (TUN.optOpen ? '▴ 접기' : '▾ 펼치기') + '</span></button>' +
        '<div id="tunOpt" style="display:' + (TUN.optOpen ? '' : 'none') + '">' +
          hornChips +
          '<div class="lbl">바늘 반응</div><div class="row">' +
          '<button class="chip' + (TUN.stab === 'stable' ? ' on' : '') + '" data-stab="stable">안정 모드 ±4¢</button>' +
          '<button class="chip' + (TUN.stab === 'precise' ? ' on' : '') + '" data-stab="precise">정밀 모드 ±2¢</button></div>' +
          '<div class="lbl">기준 피치 A4</div><div class="row">' +
          '<button class="chip' + (TUN.a4 === 440 ? ' on' : '') + '" data-a4="440">440 Hz</button>' +
          '<button class="chip' + (TUN.a4 === 442 ? ' on' : '') + '" data-a4="442">442 Hz</button></div>' +
          '<div class="lbl">음 찾기</div><div class="row">' +
          '<button class="chip' + (TUN.mode === 'auto' ? ' on' : '') + '" data-mode="auto">자동으로 찾기</button>' +
          '<button class="chip' + (TUN.mode === 'fixed' ? ' on' : '') + '" data-mode="fixed">음 고정</button></div>' +
          '<div class="lbl">모드</div><div class="row">' +
          '<button class="chip' + (!TUN.refMode ? ' on' : '') + '" id="modeMic">🎙 마이크 모드</button>' +
          '<button class="chip' + (TUN.refMode ? ' on' : '') + '" id="modeRef">🔊 기준음 듣기 모드</button></div>' +
          '<div class="mute" id="tunDesc" style="margin-top:8px">' + esc(I.tuningNote) + (nativeOK() ? ' · 앱 마이크(AudioRecord) 직접 입력' : '') + '</div>' +
          '<div class="mute small" style="margin-top:8px">' + longTip + '</div>' +
        '</div></div>' +
      /* ── 3) 음이름 · 게이지 ── */
      '<div class="card tun-big micOnly"><div class="tun-note" id="tunNote">—</div>' +
      '<div class="tun-sub" id="tunSub">' + (I.horns ? '마이크를 켜고 소리를 내 보세요' : '마이크를 켜고 음을 불어 보세요') + '</div>' +
      '<div class="tun-target" id="tunTarget"></div>' + gaugeHtml() +
      '<div class="tun-cents" id="tunCents"></div>' +
      '<div class="tun-hint" id="tunHint"></div>' +
      '<div class="tun-lvl"><i id="tunLevel"></i></div>' +
      '<div class="tun-ok" id="tunOk" style="display:none"></div>' +
      (I.id === 'flute' ? '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" id="tunHarm">🔔 배음(1·2·3·5배음) 듣기</button></div>' : '') +
      '</div>' +
      /* ── 4) 음(기준음) 버튼 ── */
      '<div class="card micOnly"><h3>음 선택 <span class="mute small" id="tunDoneCount"></span></h3>' +
      '<div class="notegrid" id="tunNotes"></div>' +
      '<div class="row" style="margin-top:6px"><button class="btn ghost sm" id="tunReset">✓ 맞춘 표시 지우기</button></div>' +
      '<div class="mute small" style="margin-top:6px">' + tip + '</div></div>' +
      refCardHtml();

    buildGauge();
    renderNoteGrid();
    wireTuner();
    if (TUN.refMode) $$('#sec-tuner .micOnly').forEach(function (x) { x.style.display = 'none'; });
    else { var ro = $('#sec-tuner .refOnly'); if (ro) ro.style.display = 'none'; }
    if (!TUN.silent && !TUN.refMode) paintGauge(TUN.cents, Math.abs(TUN.cents) <= tunDead() + 1.5);
  }

  function refCardHtml() {
    var list = I.notes.map(function (nt, i) {
      var c = I.horns ? w2c(nt.m) : nt.m;
      return '<button class="tun-str" data-refnote="' + nt.m + '">' + esc(nt.l) + '<b>' + esc(I.horns ? mname(c) : nt.ko) + '</b><span class="mute small">' + mfreq(c, TUN.a4).toFixed(1) + 'Hz</span></button>';
    }).join('');
    return '<div class="card refOnly"><h3>🔊 기준음 듣기 <span class="mute small">(마이크 없이 귀로 맞추기)</span></h3>' +
      '<p class="mute small">' + (I.horns ? '고른 악기의 <b>실음</b>을 앱이 합성해 들려줘요. 악보의 기보음과 실제 소리를 함께 확인할 수 있습니다.' : '앱이 플루트 음색(배음 + 숨소리)을 합성해 들려줘요. 녹음 파일이 아니라 합성음이라 인터넷 없이도 납니다.') + '</p>' +
      '<div class="tun-strings" id="refNotes">' + list + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn" id="refSeq">▶ 차례로 듣기</button>' +
      '<button class="btn ghost" id="refStop">■ 멈추기</button>' +
      '<button class="chip' + (TUN.refLoop ? ' on' : '') + '" id="refLoop">반복 ' + (TUN.refLoop ? '켬' : '끔') + '</button></div>' +
      '<div class="mute" id="tunRefMsg" style="margin-top:6px">' + esc(TUN.refMsg || '음 버튼을 누르면 그 음의 기준음을 들려줘요.') + '</div></div>';
  }

  function renderNoteGrid() {
    var box = $('#tunNotes');
    if (!box) return;
    box.innerHTML = I.notes.map(function (nt) {
      var on = (TUN.mode === 'fixed' && TUN.sel === nt.m);
      var done = TUN.done[nt.m];
      return '<button data-note="' + nt.m + '" class="' + (on ? 'on ' : '') + (done ? 'done' : '') + '">' + esc(nt.l) + '<br><span class="mute small">' + esc(nt.ko) + '</span></button>';
    }).join('');
    var dc = $('#tunDoneCount');
    if (dc) dc.textContent = '(' + Object.keys(TUN.done).length + '/' + I.notes.length + ' 음 맞춤)';
    $$('#tunNotes [data-note]').forEach(function (b) {
      b.onclick = function () {
        TUN.sel = +b.dataset.note; TUN.mode = 'fixed';
        resetFlow(); LS('tmode', 'fixed');
        renderTuner();
        if (!TUN.running) refPlay(TUN.sel);
      };
    });
  }
  function markNoteButtons() {
    $$('#tunNotes [data-note]').forEach(function (b) {
      b.classList.toggle('done', !!TUN.done[+b.dataset.note]);
    });
    var dc = $('#tunDoneCount');
    if (dc) dc.textContent = '(' + Object.keys(TUN.done).length + '/' + I.notes.length + ' 음 맞춤)';
  }

  function wireTuner() {
    var ot = $('#tunOptTog');
    if (ot) ot.onclick = function () {
      TUN.optOpen = !TUN.optOpen;
      var p = $('#tunOpt'); if (p) p.style.display = TUN.optOpen ? '' : 'none';
      var a = $('#tunOptArrow'); if (a) a.textContent = TUN.optOpen ? '\u25b4 접기' : '\u25be 펼치기';
    };
    $$('#sec-tuner [data-horn]').forEach(function (b) {
      b.onclick = function () {
        horn = b.dataset.horn; LS('horn', horn);
        TUN.done = {}; TUN.sel = null; TUN.lock = null; resetFlow();
        renderTuner();
      };
    });
    $$('#sec-tuner [data-stab]').forEach(function (b) {
      b.onclick = function () { TUN.stab = b.dataset.stab; LS('stab', TUN.stab); renderTuner(); };
    });
    $$('#sec-tuner [data-a4]').forEach(function (b) {
      b.onclick = function () { TUN.a4 = +b.dataset.a4; LS('a4', String(TUN.a4)); renderTuner(); };
    });
    $$('#sec-tuner [data-mode]').forEach(function (b) {
      b.onclick = function () {
        TUN.mode = b.dataset.mode; resetFlow(); LS('tmode', TUN.mode);
        if (TUN.mode === 'fixed' && TUN.sel == null) TUN.sel = I.id === 'sax' ? 69 : 72;
        renderTuner();
      };
    });
    var mm = $('#modeMic'), mr = $('#modeRef');
    if (mm) mm.onclick = function () { TUN.refMode = false; LS('refmode', '0'); renderTuner(); };
    if (mr) mr.onclick = function () { TUN.refMode = true; LS('refmode', '1'); renderTuner(); };
    var st = $('#tunStart'); if (st) st.onclick = tunStart;
    var rs = $('#tunReset'); if (rs) rs.onclick = function () { TUN.done = {}; renderTuner(); };
    var hm = $('#tunHarm'); if (hm) hm.onclick = function () { playHarmonics(TUN.sel || 60); };
    $$('#sec-tuner [data-refnote]').forEach(function (b) {
      b.onclick = function () {
        var m = +b.dataset.refnote;
        TUN.sel = m; TUN.mode = 'fixed';
        refPlay(m, 2.2);
      };
    });
    var seq = $('#refSeq'); if (seq) seq.onclick = refSequence;
    var stp = $('#refStop'); if (stp) stp.onclick = function () { TUN.seqRun = false; TUN.refMsg = '멈췄어요.'; var m = $('#tunRefMsg'); if (m) m.textContent = '멈췄어요.'; };
    var lp = $('#refLoop'); if (lp) lp.onclick = function () { TUN.refLoop = !TUN.refLoop; LS('refloop', TUN.refLoop ? '1' : '0'); renderTuner(); };
  }
  function refSequence() {
    TUN.seqRun = true;
    var list = I.notes.slice(0, Math.min(I.notes.length, 13));
    var i = 0;
    (function step() {
      if (!TUN.seqRun) return;
      if (i >= list.length) {
        TUN.seqRun = false;
        var m = $('#tunRefMsg'); if (m) m.textContent = '한 옥타브를 다 들려줬어요. 안 맞는 음은 그 음 버튼을 눌러 다시 들어보세요.';
        return;
      }
      var nt = list[i++];
      refPlay(nt.m, 1.0);
      setTimeout(step, TUN.refLoop ? 240 : 1100);
    })();
  }
  function playHarmonics(midi) {
    ensureCtx();
    var c = I.horns ? w2c(midi) : midi;
    var steps = [0, 12, 19, 24];
    var msg = $('#tunRefMsg');
    if (msg) msg.textContent = '배음 듣기: ' + mname(c) + ' → ' + mname(c + 12) + ' → ' + mname(c + 19) + ' → ' + mname(c + 24) + ' (한 운지로 공기만 바꿔 냅니다)';
    steps.forEach(function (s, i) {
      setTimeout(function () { try { playTone(c + s, 0.9, { vol: 0.3, a4: TUN.a4, vib: 0 }); } catch (e) { } }, i * 950);
    });
  }
  TUN.start = tunStart;
  TUN.stop = tunStop;

  /* ================= 운지법 도표 ================= */
  function kCircle(k, x, y, r, label, lx, ly, fs) {
    return '<g class="k" data-k="' + k + '"><circle class="kc" cx="' + x + '" cy="' + y + '" r="' + r + '"/>' +
      '<text class="kt" x="' + (lx == null ? x : lx) + '" y="' + (ly == null ? y + 4 : ly) + '" font-size="' + (fs || 10) + '">' + label + '</text></g>';
  }

  function fluteSvg() {
    var s = '<svg viewBox="0 0 380 200" class="fgsvg" role="img" aria-label="플루트 운지 도표">';
    s += '<style>.kc{fill:#fff;stroke:#b9b3a4;stroke-width:2.2}.k.down .kc{fill:#1f6f5c;stroke:#175c4c}.kt{fill:#3b3a35;text-anchor:middle;font-weight:700;pointer-events:none}.k.down .kt{fill:#fff}.lbl2{fill:#6b6a65;font-size:9.5px;text-anchor:middle;pointer-events:none}.tube{fill:#ece7db;stroke:#c9c3b4;stroke-width:2}</style>';
    /* 관 · 풋조인트 · 취구 */
    s += '<rect class="tube" x="16" y="62" width="288" height="18" rx="9"/>';
    s += '<rect class="tube" x="304" y="66" width="56" height="10" rx="5"/>';
    s += '<ellipse cx="28" cy="71" rx="12" ry="10" fill="#dcd6c7" stroke="#c9c3b4" stroke-width="2"/>';
    s += '<ellipse cx="28" cy="71" rx="4.2" ry="6.2" fill="#1f6f5c"/>';
    s += '<text class="lbl2" x="28" y="48">취구</text>';
    /* 왼손 1·2·3 */
    s += kCircle('L1', 88, 71, 15, '1');
    s += kCircle('L2', 116, 71, 15, '2');
    s += kCircle('L3', 144, 71, 15, '3');
    /* 오른손 1·2·3 */
    s += kCircle('R1', 192, 71, 15, '1');
    s += kCircle('R2', 220, 71, 15, '2');
    s += kCircle('R3', 248, 71, 15, '3');
    /* 엄지 · 왼손 새끼 */
    s += kCircle('T', 88, 126, 15, 'T');
    s += kCircle('Tb', 122, 126, 10, 'B♭', 122, 129, 8);
    s += kCircle('Gs', 56, 126, 9, 'G♯', 56, 129, 8);
    /* 트릴 · 사이드 키 */
    s += kCircle('tBb', 166, 32, 9, '');
    s += kCircle('tD', 198, 32, 9, '');
    s += kCircle('tDs', 230, 32, 9, '');
    s += '<text class="lbl2" x="166" y="19">B♭</text><text class="lbl2" x="198" y="19">D</text><text class="lbl2" x="230" y="19">D♯</text>';
    s += '<text class="lbl2" x="284" y="19">사이드·트릴</text>';
    /* 풋 키 */
    s += kCircle('Eb', 286, 126, 10, 'E♭', 286, 129, 8);
    s += kCircle('Cs', 310, 126, 8, 'C♯', 310, 129, 8);
    s += kCircle('C', 332, 126, 8, 'C', 332, 129, 8);
    s += kCircle('B', 352, 126, 8, 'B', 352, 129, 8);
    s += kCircle('gz', 348, 96, 6, '');
    s += '<text class="lbl2" x="330" y="84">기즈모</text>';
    s += '<text class="lbl2" x="330" y="150">풋조인트</text>';
    /* 손 구분 */
    s += '<text class="lbl2" x="116" y="172">왼손</text>';
    s += '<text class="lbl2" x="220" y="172">오른손</text>';
    s += '<text class="lbl2" x="24" y="90">← 머리</text>';
    return s + '</svg>';
  }

  function saxSvg() {
    var s = '<svg viewBox="0 0 300 424" class="fgsvg" role="img" aria-label="색소폰 운지 도표">';
    s += '<style>.kc{fill:#fff;stroke:#b9b3a4;stroke-width:2.2}.k.down .kc{fill:#1f6f5c;stroke:#175c4c}.kt{fill:#3b3a35;text-anchor:middle;font-weight:700;pointer-events:none}.k.down .kt{fill:#fff}.lbl2{fill:#6b6a65;font-size:9px;text-anchor:middle;pointer-events:none}.tube{fill:#ece7db;stroke:#c9c3b4;stroke-width:2}.rod{stroke:#cfc8b8;stroke-width:1.6}</style>';
    /* 마우스피스 · 넥 · 몸통 · 벨 */
    s += '<rect x="138" y="8" width="22" height="34" rx="7" fill="#e6dfd0" stroke="#c9c3b4" stroke-width="2"/>';
    s += '<path class="tube" d="M150 42 q0 24 -16 32 l0 12 q26 -8 26 -44 z"/>';
    s += '<path class="tube" d="M120 84 h60 l16 296 h-92 z"/>';
    s += '<ellipse cx="150" cy="384" rx="46" ry="16" fill="#ece7db" stroke="#c9c3b4" stroke-width="2"/>';
    s += '<ellipse cx="150" cy="384" rx="34" ry="10" fill="#1f6f5c" opacity=".18"/>';
    /* 팜 키 연결선 */
    s += '<line class="rod" x1="95" y1="114" x2="120" y2="118"/><line class="rod" x1="95" y1="144" x2="120" y2="146"/><line class="rod" x1="95" y1="174" x2="120" y2="176"/>';
    s += '<line class="rod" x1="108" y1="204" x2="122" y2="212"/>';
    /* 옥타브 키 */
    s += kCircle('Oct', 120, 66, 10, '8', 120, 69, 9);
    s += '<text class="lbl2" x="96" y="50">옥타브</text>';
    /* 왼손 팜 키 */
    s += kCircle('PalmEb', 86, 112, 9, 'E♭', 66, 115, 8);
    s += kCircle('PalmD', 86, 142, 9, 'D', 66, 145, 8);
    s += kCircle('PalmF', 86, 172, 9, 'F', 66, 175, 8);
    s += '<text class="lbl2" x="66" y="98">팜</text>';
    s += kCircle('FrontF', 102, 202, 7, '', 0, 0, 1);
    s += '<text class="lbl2" x="102" y="218">F</text>';
    /* 왼손 */
    s += kCircle('L1', 128, 230, 16, '1');
    s += kCircle('Bis', 150, 249, 7, '');
    s += '<text class="lbl2" x="166" y="252" style="font-size:8px">B♭</text>';
    s += kCircle('L2', 128, 264, 16, '2');
    s += kCircle('L3', 128, 298, 16, '3');
    s += '<text class="lbl2" x="128" y="326" style="font-size:8px">비스</text>';
    /* 왼손 새끼 */
    s += kCircle('Gs', 98, 328, 9, 'G♯', 98, 344, 8);
    s += kCircle('LCs', 114, 350, 7, 'C♯', 114, 365, 7);
    s += kCircle('LB', 136, 350, 7, 'B', 136, 365, 7);
    s += kCircle('LBb', 158, 350, 7, 'B♭', 158, 365, 7);
    /* 오른손 */
    s += kCircle('R1', 198, 232, 16, '1');
    s += kCircle('R2', 198, 266, 16, '2');
    s += kCircle('R3', 198, 300, 16, '3');
    /* 사이드 */
    s += kCircle('SideBb', 244, 216, 8, '', 264, 219, 8);
    s += kCircle('SideC', 244, 244, 8, '', 264, 247, 8);
    s += kCircle('SideE', 244, 272, 8, '', 264, 275, 8);
    s += kCircle('SideF', 244, 300, 8, '', 262, 303, 8);
    s += '<text class="lbl2" x="252" y="202">사이드</text>';
    s += '<text class="lbl2" x="272" y="219" style="font-size:8px;text-anchor:start">B♭</text>';
    s += '<text class="lbl2" x="272" y="247" style="font-size:8px;text-anchor:start">C</text>';
    s += '<text class="lbl2" x="272" y="275" style="font-size:8px;text-anchor:start">E</text>';
    s += '<text class="lbl2" x="270" y="303" style="font-size:8px;text-anchor:start">F♯</text>';
    /* 오른손 새끼 */
    s += kCircle('LEb', 196, 336, 9, '', 0, 0, 1);
    s += '<text class="lbl2" x="180" y="332" style="font-size:8px;text-anchor:end">E♭</text>';
    s += kCircle('LC', 216, 360, 8, 'C', 232, 363, 8);
    s += '<text class="lbl2" x="150" y="410">벨</text>';
    return s + '</svg>';
  }

  function notegridHtml(selMidi) {
    var out = '', lastAir = '';
    I.notes.forEach(function (nt) {
      if (nt.air !== lastAir) { lastAir = nt.air; out += '</div><div class="lbl" style="width:100%">' + esc(nt.air) + ' 음역</div><div class="notegrid" style="margin:0 0 4px">'; }
      out += '<button data-fg="' + nt.m + '" class="' + (selMidi === nt.m ? 'on' : '') + '">' + esc(nt.l) + '</button>';
    });
    return '<div>' + out + '</div>';
  }

  function renderFinger() {
    var el = $('#sec-finger');
    if (!el) return;
    var nt = noteByMidi(S.fg.note) || I.notes[0];
    var idx = I.notes.indexOf(nt);
    var items = [
      {
        t: '운지 도해', s: '음 버튼 → 눌러야 할 키 표시',
        h: '<div class="card"><h3>음 선택</h3>' + notegridHtml(nt.m) +
          '<div class="row" style="margin-top:8px"><button class="btn ghost sm" id="fgPrev">← 이전 음</button>' +
          '<button class="btn sm" id="fgPlay">🔊 이 음 듣기</button>' +
          '<button class="btn ghost sm" id="fgNext">다음 음 →</button></div></div>' +
          '<div class="card"><h3 id="fgTitle">' + esc(nt.l) + ' · ' + esc(nt.ko) + '</h3>' +
          '<div class="mute small" id="fgAir">' + esc(nt.air) + ' 음역' + (I.horns ? ' · ' + I.concert + ' ' + mname(w2c(nt.m)) : '') + '</div>' +
          '<div class="fgwrap" id="fgWrap">' + (I.id === 'sax' ? saxSvg() : fluteSvg()) + '</div>' +
          '<div class="fgline" id="fgLine" style="margin-top:10px"></div>' +
          '<div class="mute small" id="fgAlt"></div></div>'
      },
      {
        t: '도표 읽는 법', s: '색 · 숫자 · 키 이름',
        h: '<div class="card"><h3>도표 읽는 법</h3>' +
          (I.id === 'sax'
            ? '<ul class="small">' +
              '<li>진한 초록 = 누르는 키, 흰색 = 열어 두는 키입니다.</li>' +
              '<li><b>1·2·3</b>은 검지·중지·약지. 왼손이 위, 오른손이 아래.</li>' +
              '<li><b>8</b>=옥타브 키(왼손 엄지), <b>B♭</b>는 비스(왼손 검지 옆), <b>팜</b>은 손바닥으로 누르는 D·E♭·F.</li>' +
              '<li>사이드 키는 오른손 옆면, 로(low) 키는 양손 새끼손가락으로 누릅니다.</li>' +
              '<li>둘째 옥타브(D5~C♯6)는 <b>옥타브 키 + 낮은 음역 운지</b>가 기본입니다.</li></ul>'
            : '<ul class="small">' +
              '<li>진한 초록 = 누르는 키, 흰색 = 열어 두는 키입니다.</li>' +
              '<li><b>1·2·3</b>은 왼손·오른손의 검지·중지·약지. 그림은 취구가 왼쪽입니다.</li>' +
              '<li><b>T</b>=엄지 B 키, <b>B♭</b>=엄지 B♭ 레버, <b>G♯</b>·<b>E♭</b>는 새끼손가락 키.</li>' +
              '<li>위쪽 작은 키는 B♭·D·D♯ 트릴(사이드) 키, 오른쪽은 풋조인트의 C♯·C·B 롤러입니다.</li>' +
              '<li>플루트는 레지스터 키가 없어 <b>같은 운지 + 더 빠른 공기</b>로 한 옥타브 위를 냅니다(과취).</li></ul>') +
          '</div>'
      },
      {
        t: '전체 운지표', s: I.notes.length + '음 한 표로 보기', k: '운지표 전체',
        h: '<div class="card"><h3>전체 운지표 (' + I.notes.length + '음)</h3><div style="overflow-x:auto" data-noswipe>' +
          '<table class="ktable"><tr><th>음</th><th>음역</th><th>누르는 키 / 설명</th></tr>' +
          I.notes.map(function (x) {
            return '<tr><td><b>' + esc(x.l) + '</b><br><span class="mute">' + esc(x.ko) + '</span></td><td>' + esc(x.air) + '</td><td>' + esc(x.text) + (x.alt ? '<br><span class="mute">대체: ' + x.alt.map(function (a) { return esc(a.text); }).join(' / ') + '</span>' : '') + '</td></tr>';
          }).join('') + '</table></div></div>'
      }
    ];
    Pager.mount(el, 'finger', {
      title: '운지법 도표',
      intro: '음 버튼을 누르면 그림에서 <b>눌러야 할 키</b>가 진한 초록으로 표시돼요. 그림의 키를 누르면 키 이름을 볼 수 있습니다.',
      items: items,
      meta: '운지 도해 · 도표 읽는 법 · 전체 운지표 — 3장',
      after: function () {
        paintFinger(nt);
        $$('#sec-finger [data-fg]').forEach(function (b) {
          b.onclick = function () { S.fg.note = +b.dataset.fg; renderFinger(); };
        });
        var pv = $('#fgPrev'), nx = $('#fgNext'), pl = $('#fgPlay');
        if (pv) pv.onclick = function () { S.fg.note = I.notes[(idx - 1 + I.notes.length) % I.notes.length].m; renderFinger(); };
        if (nx) nx.onclick = function () { S.fg.note = I.notes[(idx + 1) % I.notes.length].m; renderFinger(); };
        if (pl) pl.onclick = function () { refPlay(nt.m, 1.8); };
        $$('#fgWrap [data-k]').forEach(function (g) {
          g.onclick = function () {
            var k = g.dataset.k;
            var info = I.keys[k];
            var t = info ? info.n : k;
            var el2 = $('#fgLine');
            if (el2) el2.innerHTML = '<span class="kn">' + esc(t) + '</span>';
          };
        });
      }
    });
  }

  function paintFinger(nt) {
    var down = {};
    (nt.keys || []).forEach(function (k) { down[k] = 1; });
    $$('#fgWrap [data-k]').forEach(function (g) {
      g.classList.toggle('down', !!down[g.dataset.k]);
    });
    var line = $('#fgLine');
    if (line) {
      var chips = (nt.keys || []).map(function (k) {
        var info = I.keys[k];
        return '<span class="kn">' + esc(info ? info.n : k) + '</span>';
      }).join('');
      line.innerHTML = '<span class="mute small">누르는 키:</span>' + (chips || '<span class="kn">없음 (모두 열기)</span>');
    }
    var al = $('#fgAlt');
    if (al) {
      al.innerHTML = nt.text + (nt.alt ? '<br><b>대체 운지</b> — ' + nt.alt.map(function (a) { return esc(a.text); }).join('<br>') : '');
    }
    var t = $('#fgTitle');
    if (t) t.textContent = nt.l + ' · ' + nt.ko;
    var a = $('#fgAir');
    if (a) a.textContent = nt.air + ' 음역' + (I.horns ? ' · ' + I.concert + ' ' + mname(w2c(nt.m)) : '');
  }

  /* ================= 악보 렌더 ================= */
  var GLY = window.GLYPH || {};
  function glyphPath(key, x, y, s, color) {
    var g = GLY[key];
    if (!g) return '';
    return '<g transform="translate(' + x.toFixed(2) + ',' + y.toFixed(2) + ') scale(' + s.toFixed(5) + ',' + (-s).toFixed(5) + ')">' +
      '<path d="' + g.d + '" fill="' + (color || '#1d1d1b') + '"/></g>';
  }
  function glyphCenter(key, x, y, s, color) {
    var g = GLY[key];
    if (!g) return '';
    var bb = g.bb;
    var cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    return glyphPath(key, x - cx * s, y + cy * s, s, color);
  }
  function accGlyph(alt) { return alt > 0 ? 'sharp' : (alt < 0 ? 'flat' : 'natural'); }
  function keyAltOf(letter, key) {
    if (key > 0) { var o = [3, 0, 4, 1, 5, 2, 6]; for (var i = 0; i < key; i++) if (o[i] === letter) return 1; }
    if (key < 0) { var o2 = [6, 2, 5, 1, 4, 0, 3]; for (var j = 0; j < -key; j++) if (o2[j] === letter) return -1; }
    return 0;
  }
  var SP_SHARP = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
  var SP_FLAT = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  function spell(m, key) {
    var pc = ((m % 12) + 12) % 12;
    var a = (key < 0 ? SP_FLAT : SP_SHARP)[pc];
    return { letter: a[0], alt: a[1] };
  }
  function mnameKey(m, key) {
    var sp = spell(m, key);
    var L = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][sp.letter];
    return L + (sp.alt > 0 ? '♯' : sp.alt < 0 ? '♭' : '') + (Math.floor(m / 12) - 1);
  }
  function mnameFlat(m) {
    var sp = SP_FLAT[((m % 12) + 12) % 12];
    var L = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][sp[0]];
    return L + (sp[1] > 0 ? '♯' : sp[1] < 0 ? '♭' : '') + (Math.floor(m / 12) - 1);
  }

  function prepare(pc) {
    var evs = [], beat = 0, bars = [];
    /* 혹시 악보 데이터에 마디 배열이 한 겹 더 중첩돼 있어도([ [마디,마디] ]) 펴서 읽는다 */
    var srcBars = [];
    (pc.bars || []).forEach(function (b) {
      if (Array.isArray(b) && b.length && Array.isArray(b[0])) b.forEach(function (x) { srcBars.push(x); });
      else srcBars.push(b);
    });
    srcBars.forEach(function (bar, bi) {
      var st = beat;
      (bar || []).forEach(function (e) {
        if (!e || typeof e.d !== 'number' || Array.isArray(e)) return;
        evs.push({ m: e.m, d: e.d, rest: !!e.rest, beat: beat, bar: bi });
        beat += e.d;
      });
      bars.push({ start: st, len: beat - st, index: bi });
    });
    /* 스윙: 8분음표를 길게-짧게 */
    var acc = 0, k = 0;
    evs.forEach(function (e) {
      e.t = acc;
      var d = e.d;
      if (pc.swing && Math.abs(e.d - 0.5) < 1e-9) { d = (k % 2 === 0) ? 2 / 3 : 1 / 3; k++; }
      else k = 0;
      e.td = d;
      acc += d;
    });
    pc.ev = evs;
    pc.totalBeats = acc;
    pc.barInfo = bars;
    return pc;
  }

  function buildScore(pc) {
    var G = 9, staffTop = 46;
    var key = pc.key || 0;
    var H = staffTop + 4 * G + 64;
    var headW = 64 + Math.abs(key) * 9 + 24;
    var x = headW;
    var barX = [], evPos = [];
    var bq = pc.num * 4 / pc.den;

    pc.barInfo.forEach(function (b, bi) {
      var barW = Math.max(150, b.len * 50);
      barX.push(x);
      var padL = 22;
      var list = pc.ev.filter(function (e) { return e.bar === bi; });
      list.forEach(function (e) {
        var rel = b.len > 0 ? (e.t - b.start) / b.len : 0;
        e.x = x + padL + rel * (barW - padL - 12);
        evPos.push(e);
      });
      x += barW;
    });
    var W = Math.max(340, x + 14);
    pc._W = W; pc._H = H; pc._G = G; pc._staffTop = staffTop; pc._barX = barX; pc._bq = bq;

    var s = G / 250;
    var yOf = function (dia) { return staffTop + 4 * G - (dia - 30) * G / 2; };
    var o = '<svg class="score-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';

    /* 오선 */
    for (var i = 0; i < 5; i++) {
      o += '<line x1="6" x2="' + (W - 6) + '" y1="' + (staffTop + i * G) + '" y2="' + (staffTop + i * G) + '" stroke="#555" stroke-width="1"/>';
    }

    /* 마디 선택 배경 + 마디 번호 */
    pc.barInfo.forEach(function (b, bi) {
      var bx = barX[bi], ex = (bi + 1 < barX.length ? barX[bi + 1] : W - 8);
      if (P.selA != null) {
        var a = Math.min(P.selA, P.selB == null ? P.selA : P.selB), ee = Math.max(P.selA, P.selB == null ? P.selA : P.selB);
        if (bi >= a && bi <= ee) o += '<rect class="score-slot sel" x="' + bx.toFixed(1) + '" y="16" width="' + (ex - bx).toFixed(1) + '" height="' + (H - 30) + '" fill="#fff3c4"/>';
      }
      o += '<rect class="bar-hit" data-bar="' + bi + '" x="' + bx.toFixed(1) + '" y="8" width="' + Math.max(24, ex - bx).toFixed(1) + '" height="26" fill="transparent"/>';
      o += '<text x="' + (bx + 3).toFixed(1) + '" y="30" font-size="11" fill="#8a7a5c">' + (bi + 1) + '</text>';
    });

    /* 높은음자리표 */
    o += glyphPath('clef', 10, staffTop + 3 * G, s * 1.02);
    /* 빠르기 표시 */
    o += '<text x="' + headW + '" y="18" font-size="11" fill="#8a7a5c">♩=' + (pc.tempo || 80) + '</text>';

    /* 조표 */
    var sx = 10 + 671 * s * 1.02 + 7;
    if (key > 0) {
      var shp = [[3, 5], [0, 5], [4, 5], [1, 5], [5, 4], [2, 5], [6, 4]];
      for (var q = 0; q < key; q++) {
        var d1 = shp[q][1] * 7 + shp[q][0];
        o += glyphCenter('sharp', sx + q * 11, yOf(d1), s * 1.0);
      }
    } else if (key < 0) {
      var flt = [[6, 4], [2, 5], [5, 4], [1, 5], [4, 4], [0, 5], [3, 4]];
      for (var r = 0; r < -key; r++) {
        var d2 = flt[r][1] * 7 + flt[r][0];
        o += glyphCenter('flat', sx + r * 11, yOf(d2), s * 1.0);
      }
    }

    /* 박자표 */
    var tsx = sx + Math.abs(key) * 11 + 18;
    o += '<text x="' + tsx + '" y="' + (staffTop + 15) + '" font-size="17" font-weight="700" text-anchor="middle" fill="#222">' + pc.num + '</text>';
    o += '<text x="' + tsx + '" y="' + (staffTop + 34) + '" font-size="17" font-weight="700" text-anchor="middle" fill="#222">' + pc.den + '</text>';

    /* 음표 */
    pc.ev.forEach(function (e) {
      var bx = 0;
      if (e.x == null) return;
      if (e.rest) {
        var kind = e.d >= 4 ? 'rest_w' : e.d >= 2 ? 'rest_h' : e.d >= 1 ? 'rest_q' : 'rest_e';
        o += glyphCenter(kind, e.x, staffTop + 2 * G, s * 1.5, '#333');
        return;
      }
      var sp = spell(e.m, key);
      var dia = Math.floor(e.m / 12) * 7 - 7 + sp.letter;
      var y = yOf(dia);
      /* 덧줄 */
      for (var dl = 28; dl >= dia; dl -= 2) {
        var ly1 = yOf(dl);
        o += '<line x1="' + (e.x - 11).toFixed(1) + '" x2="' + (e.x + 11).toFixed(1) + '" y1="' + ly1.toFixed(1) + '" y2="' + ly1.toFixed(1) + '" stroke="#555" stroke-width="1"/>';
      }
      for (var du = 40; du <= dia; du += 2) {
        var ly2 = yOf(du);
        o += '<line x1="' + (e.x - 11).toFixed(1) + '" x2="' + (e.x + 11).toFixed(1) + '" y1="' + ly2.toFixed(1) + '" y2="' + ly2.toFixed(1) + '" stroke="#555" stroke-width="1"/>';
      }
      var need = keyAltOf(sp.letter, key) !== sp.alt;
      if (need) o += glyphCenter(accGlyph(sp.alt), e.x - 14, y, s * 1.05, '#1d1d1b');
      var open = e.d >= 2;
      o += glyphCenter(open ? 'nh_half' : 'nh_black', e.x, y, s * 1.05, '#111');
      /* 기둥·꼬리 */
      if (e.d < 4) {
        var up = dia < 34;
        var sx2 = e.x + (up ? 8 : -8) * s * 1.05 / s / 1.05;
        sx2 = e.x + (up ? 8.6 : -8.6);
        var top = y - (up ? 32 : 0), bot = y + (up ? 0 : 32);
        o += '<line x1="' + sx2.toFixed(1) + '" x2="' + sx2.toFixed(1) + '" y1="' + top.toFixed(1) + '" y2="' + bot.toFixed(1) + '" stroke="#111" stroke-width="1.5"/>';
        var flags = e.d <= 0.25 + 1e-6 ? 2 : (e.d < 1 - 1e-6 ? 1 : 0);
        for (var f = 0; f < flags; f++) {
          if (up) o += '<path d="M' + sx2.toFixed(1) + ' ' + (top + f * 7).toFixed(1) + ' q8 6 4 15" fill="none" stroke="#111" stroke-width="1.7"/>';
          else o += '<path d="M' + sx2.toFixed(1) + ' ' + (bot - f * 7).toFixed(1) + ' q8 -6 4 -15" fill="none" stroke="#111" stroke-width="1.7"/>';
        }
      }
      /* 점 */
      if ([1.5, 3, 0.75, 6, 2.25].some(function (v) { return Math.abs(e.d - v) < 1e-6; })) {
        o += '<circle cx="' + (e.x + 12).toFixed(1) + '" cy="' + (y - G / 2).toFixed(1) + '" r="1.9" fill="#111"/>';
      }
      /* 계이름 */
      o += '<text x="' + e.x.toFixed(1) + '" y="' + (staffTop + 4 * G + 46) + '" font-size="11" text-anchor="middle" fill="#8a8577">' + PCK[((e.m % 12) + 12) % 12] + '</text>';
      if (I.horns) {
        o += '<text x="' + e.x.toFixed(1) + '" y="' + (staffTop + 4 * G + 60) + '" font-size="9.5" text-anchor="middle" fill="#b0aa9c">' + mnameFlat(w2c(e.m)) + '</text>';
      }
    });

    /* 마디선 */
    pc.barInfo.forEach(function (b, bi) {
      var bx = barX[bi];
      o += '<line x1="' + bx.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y1="' + staffTop + '" y2="' + (staffTop + 4 * G) + '" stroke="#555" stroke-width="1"/>';
    });
    o += '<line x1="' + (W - 9) + '" x2="' + (W - 9) + '" y1="' + staffTop + '" y2="' + (staffTop + 4 * G) + '" stroke="#555" stroke-width="1"/>';
    o += '<line x1="' + (W - 5) + '" x2="' + (W - 5) + '" y1="' + staffTop + '" y2="' + (staffTop + 4 * G) + '" stroke="#555" stroke-width="2.2"/>';
    o += '</svg>';
    return o;
  }

  /* 마디·음표 위치 → x (이미지 악보는 0~1 비율) */
  function barIndexAt(pc, beat) {
    var list = pc.barInfo || [], n = 0;
    for (var i = 0; i < list.length; i++) if (list[i].start <= beat + 1e-6) n = i;
    return n;
  }

  /* 현재 박자에 해당하는 악보 위 위치 { x, y, h } — 모두 0~1 비율, 마디 밖으로 나가지 않는다 */
  function beatToPos(pc, beat) {
    if (!pc.barInfo || !pc.barInfo.length) return null;
    var bi = barIndexAt(pc, beat);
    var gi = pc.barInfo[bi];
    if (!gi) return null;
    var an = gi.anchor || [];
    var y = (gi.y == null ? 0 : gi.y), h = (gi.h == null ? 1 : gi.h);
    if (!an.length) return { x: (gi.x0 + gi.x1) / 2, y: y, h: h, bar: bi };
    if (beat <= an[0].b + 1e-6) return { x: an[0].x, y: y, h: h, bar: bi };
    for (var i = 0; i + 1 < an.length; i++) {
      if (beat >= an[i].b - 1e-6 && beat <= an[i + 1].b + 1e-6) {
        var span = an[i + 1].b - an[i].b;
        var t = span > 1e-9 ? (beat - an[i].b) / span : 1;
        return { x: an[i].x + (an[i + 1].x - an[i].x) * t, y: y, h: h, bar: bi };
      }
    }
    return { x: an[an.length - 1].x, y: y, h: h, bar: bi };
  }

  /* 내장 SVG 악보의 박자 → x 좌표(SVG viewBox 단위).
     음표 사이를 뚝뚝 뛰지 않고 '앞 음표 → 다음 음표(또는 마디 끝 선)' 사이를 연속 선형 보간한다. */
  function beatToX(pc, beat) {
    if (pc.image) {
      var p = beatToPos(pc, beat);
      return p ? p.x : 0;
    }
    var list = pc.ev.filter(function (e) { return e.x != null; });
    if (!list.length) return 0;
    if (beat <= list[0].t + 1e-9) return list[0].x;      /* 카운트인·시작 전: 첫 음 위치에 대기 */
    var prev = list[0], next = null;
    for (var j = 0; j < list.length; j++) {
      if (list[j].t <= beat + 1e-9) prev = list[j];
      else { next = list[j]; break; }
    }
    var bi = barIndexAt(pc, beat), gi = (pc.barInfo || [])[bi];
    var t0, x0 = prev.x, t1, x1;
    if (next && (!gi || next.t <= gi.start + gi.len + 1e-6)) {
      t0 = prev.t; t1 = next.t; x1 = next.x;
      if (t1 <= t0 + 1e-9) return x0;
    } else {
      /* 마지막 음 이후 — 마디 끝 선까지 쭉 이동 */
      t0 = prev.t;
      t1 = gi ? (gi.start + gi.len) : (prev.t + (prev.d || 1));
      x1 = (pc._barX && pc._barX[bi + 1] != null) ? pc._barX[bi + 1] : (pc._W ? pc._W - 9 : x0);
      if (x1 < x0) x1 = x0;
      if (t1 <= t0 + 1e-9) return x0;
    }
    var f = clamp((beat - t0) / (t1 - t0), 0, 1);
    return x0 + (x1 - x0) * f;
  }

  /* ================= 악보 보기·연주 ================= */
  var P = {
    piece: null, playing: false, paused: false, speed: 100, metro: true, tone: true,
    voice: (LS('voice') === 'flute' ? 'flute' : 'bell'),          /* 1.1.11 — 기본: 맑은 벨·화음 */
    harmony: LS('harmony') !== '0',                            /* 자동 화음·반주 기본 ON */
    countIn: true, loop: false, selA: null, selB: null,
    nodes: [], clicks: [], timer: null, raf: null, startT: 0, startBeat: 0, endBeat: 0, secBeat: 0.5,
    curBeat: 0, pending: false, playToken: 0, metroVol: 0.45, W: 0, H: 0, pdf: null, loops: 0,
    syncMs: clamp(+(LS('syncMs') || 0), -200, 400)      /* 사용자 싱크 미세조정(ms) — localStorage ht.syncMs */
  };

  /* ---------- 출력 지연 보정 ----------
     AudioContext.currentTime 은 '지금 소리를 만들고 있는 시각'이다. 스피커에서 실제로 들리기까지는
     outputLatency + baseLatency(안드로이드 100~250ms)가 더 걸린다. 커서는 지금 들리고 있는 시각(audT)을
     기준으로 움직여야 카운트인 동안 첫 음 위치에 머물다가 첫 본음이 울리는 순간(beat 0) 정확히 출발한다. */
  function audioLatency() {
    var l = 0;
    try { l = (AC.outputLatency || 0) + (AC.baseLatency || 0); } catch (e) { l = 0; }
    if (!(l > 0 && l < 1)) l = 0;
    return l;
  }
  /* 1.1.9 — '반 박자 늦게 들리는' 커서·소리 어긋남 보정.
     audT() = 지금 스피커에서 실제로 들리고 있는 오디오의 컨텍스트 시각.
     ① Chrome/Android WebView 의 getOutputTimestamp() 가 유효하면 그 값을 쓴다 — 출력 장치(블루투스 스피커 포함)가
        실제로 내보내고 있는 시각(contextTime)과 performanceTime 짝이라, WebView 가 outputLatency 를 0 이나
        과소 값으로 보고해도 커서가 소리보다 먼저 달리지 않는다.
     ② 없거나 오래된 값이면 currentTime - (outputLatency + baseLatency) 로 돌아간다. */
  function outputClock() {
    if (!AC || !AC.getOutputTimestamp) return null;
    try {
      var ts = AC.getOutputTimestamp();
      if (!ts || !(ts.contextTime > 0) || !(ts.performanceTime > 0)) return null;
      var nowPerf = (window.performance && window.performance.now) ? window.performance.now() : Date.now();
      var dt = (nowPerf - ts.performanceTime) / 1000;
      if (!(dt >= -0.08 && dt < 0.36)) return null;         /* 갱신이 멈춘(오래된) 값이면 버린다 */
      var t = ts.contextTime + dt;
      if (t > AC.currentTime) t = AC.currentTime;            /* 미래일 수는 없다 */
      if (AC.currentTime - t > 0.9) return null;             /* 비정상적으로 큰 지연 보고는 버린다 */
      return t;
    } catch (e) { return null; }
  }
  function audT() {
    if (!AC) return 0;
    var ot = outputClock();
    var base = (ot != null) ? ot : (AC.currentTime - audioLatency());
    return base - ((P.syncMs || 0) / 1000);
  }
  function setSync(ms) {
    P.syncMs = clamp(Math.round(+ms || 0), -200, 400);
    LS('syncMs', String(P.syncMs));
    $$('#pvSyncR, #fsSyncR').forEach(function (r) { if (+r.value !== P.syncMs) r.value = P.syncMs; });
    $$('#pvSyncV, #fsSyncV').forEach(function (v) { v.textContent = P.syncMs + 'ms'; });
  }

  /* 클릭 한 번 — 실시간 재생과 오프라인 렌더가 같은 함수를 쓴다(ctx/dest 생략 시 화면 출력) */
  function clickAt(t, acc, vol, ctx, dest) {
    var c = ctx || AC, out = dest || master;
    if (!c) return null;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = acc ? 1568 : 1046;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.09);
      return { t: t, osc: o, g: g, lfo: null, noise: null, until: t + 0.12 };
    } catch (e) { return null; }
  }

  function stopPlay() {
    P.playToken = (P.playToken || 0) + 1; P.pending = false;
    P.playing = false; P.paused = false;
    if (P.timer) { clearTimeout(P.timer); P.timer = null; }
    if (P.pumpTimer) { clearInterval(P.pumpTimer); P.pumpTimer = null; }   /* 1.1.12 lookahead 스케줄러 중지 */
    if (P.raf) { cancelAnimationFrame(P.raf); P.raf = null; }
    /* 예약해 둔 미래 노드를 지금 끊는다. 소리가 '뚝' 끊기지 않게 15ms 페이드. */
    var now = AC ? AC.currentTime : 0;
    function kill(n) {
      if (!n) return;
      try {
        if (n.g) {
          try {
            if (n.g.gain.cancelAndHoldAtTime) n.g.gain.cancelAndHoldAtTime(now);
            else n.g.gain.cancelScheduledValues(now);
          } catch (e) { }
          try { n.g.gain.setTargetAtTime(0.0001, now, 0.015); } catch (e) { }
        }
      } catch (e) { }
      var list = (n.oscs && n.oscs.length) ? n.oscs : (n.osc ? [n.osc] : []);
      for (var k = 0; k < list.length; k++) {
        try { list[k].stop(now + 0.05); } catch (e) { try { list[k].stop(); } catch (e2) { } }
      }
      try { if (n.lfo) n.lfo.stop(now + 0.05); } catch (e) { }
      try { if (n.noise) n.noise.stop(now + 0.05); } catch (e) { }
    }
    P.nodes.forEach(kill);
    P.nodes = [];
    (P.clicks || []).forEach(kill);
    P.clicks = [];
    var c = $('#scur'); if (c) c.style.display = 'none';
    $$('.score-slot.now').forEach(function (x) { x.classList.remove('now'); });
    syncBar();
    if (FS.on) syncFs();
  }

  /* 메트로놈 클릭 예약 — '매 박'을 짚는다(1박자 = 1클릭). 마디 첫 박만 강박.
     1.0.5까지는 bq(한 마디 박 수) 간격으로만 예약해서 예비박(카운트인 1마디)에
     클릭이 한 번만 울리고 4박자를 쉰 뒤에야 첫 음이 나왔다.
     이제 fromBeat(예비박 첫 박)부터 toBeat까지 1박 간격으로 예약하므로
     '1-2-3-4' 네 번이 울린 바로 다음 1박자(=마디 첫 박)에 첫 음이 정확히 발음된다. */
  function clickTimes(t0, fromBeat, toBeat, secBeat, bq) {
    var out = [], start = Math.floor(fromBeat + 1e-6);
    for (var b = start; b <= toBeat + 1e-6; b += 1) {
      var inBar = Math.round(b) % bq;
      if (inBar < 0) inBar += bq;
      out.push({ beat: b, t: t0 + (b - fromBeat) * secBeat, acc: Math.round(inBar) === 0 });
    }
    return out;
  }
  function scheduleClicks(ctx, dest, t0, fromBeat, toBeat, secBeat, bq, vol, minStart, bag) {
    var list = clickTimes(t0, fromBeat, toBeat, secBeat, bq);
    for (var i = 0; i < list.length; i++) {
      if (minStart != null && list[i].t < minStart - 0.05) continue;
      var cl = clickAt(list[i].t, list[i].acc, vol, ctx, dest);
      if (cl && bag) bag.push(cl);       /* 정지할 때 함께 끊을 수 있게 모아 둔다 */
    }
  }
  function scheduleMetro(t0, fromBeat, toBeat, bq) {
    if (!P.metro) return;
    scheduleClicks(null, null, t0, fromBeat, toBeat, P.secBeat, bq, P.metroVol, AC.currentTime, P.clicks);
  }
  function pcNumBeats() { return (P.piece && P.piece.num) || 4; }

  /* 1.1.13 — 낱음 옥타브 점프 제거.
     1.1.12까지는 음역을 살짝 벗어난 음 하나만 ±12 옥타브로 옮겨, 멜로디 한가운데서 음이 한 옥타브 튀었다.
     이제 가져온 악보(pc.image)는 원음을 그대로 두고, 곡 전체 음높이의 중앙값이 악기 음역 밖에
     몰려 있을 때만 곡 전체를 같은 옥타브(±12)로 옮긴다. 몇 음만 음역 밖이면 원음 유지. */
  function pieceOctaveShift(pc) {
    if (!pc || !pc.image || !pc.ev) return 0;
    if (pc._octShift != null) return pc._octShift;
    var lo = (I.range && I.range[0]) || 60, hi = (I.range && I.range[1]) || 96;
    var vals = [];
    pc.ev.forEach(function (e) { if (!e.rest && e.m != null) vals.push(e.m); });
    if (!vals.length) return (pc._octShift = 0);
    vals.sort(function (a, b) { return a - b; });
    var med = vals[vals.length >> 1];
    var shift = 0;
    while (med + shift < lo) shift += 12;
    while (med + shift > hi) shift -= 12;
    var inCount = function (sh) { var n = 0; for (var i = 0; i < vals.length; i++) if (vals[i] + sh >= lo && vals[i] + sh <= hi) n++; return n; };
    if (inCount(shift) <= inCount(0)) shift = 0;      /* 옮긴 쪽이 더 많이 음역을 벗어나면 원음 유지 */
    pc._octShift = shift;
    return shift;
  }
  function pitchOf(pc, e) {
    if (!e || e.m == null) return e ? e.m : null;
    return e.m + (pc && pc.image ? pieceOctaveShift(pc) : 0);
  }
  /* 단일 음(beatTone 등)을 음역 안으로 맞추는 보조 — 가져온 악보의 음정에는 쓰지 않는다 */
  function fitToRange(m) {
    var lo = (I.range && I.range[0]) || 48, hi = (I.range && I.range[1]) || 96;
    var x = m;
    while (x < lo) x += 12;
    while (x > hi) x -= 12;
    return x;
  }

  /* 1.1.10 — 같은 음 연타(재발음) 판별: 바로 앞 음이 끝나는 바로 그 시각(±20ms)에 같은 음이 바로 이어지면 true.
     이 경우에만 12ms 숨을 두고, 나머지 모든 이어지는 음은 박자 끝까지 꽉 채운 레가토(짧은 크로스페이드)로 잇는다. */
  function noteRepeatMask(evs, pc) {
    var mask = [];
    if (!evs) return mask;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.rest) continue;
      var mi = pitchOf(pc, e);
      var endT = e.t + e.td;
      for (var j = 0; j < evs.length; j++) {
        var n = evs[j];
        if (n.t <= e.t + 1e-6) continue;                /* 같은 시각(화음)·앞 음 */
        if (n.t > endT + 0.02) break;                   /* 정렬된 목록 — 더 뒤는 볼 필요 없다 */
        if (n.rest) break;                              /* 사이에 쉬면 재발음 구분 불필요 */
        if (n.t >= endT - 0.02) {
          var mj = pitchOf(pc, n);
          /* 1.1.18 — 다음 음이 이음줄(slur) 후속음이면 같은 음높이여도 다시 텅잉하지 않고 이어 부른다 */
          if (mj === mi && !n.slurCont) mask[i] = true;
        }
        break;
      }
    }
    return mask;
  }

  /* 1.1.13 Muse — 화음 반주 출력 스케일(플루트 샘플 gain 9.0 기준이면 1) · 플루트 실음 기본 음량 */
  function harmVolScale() { return 9.0 / (SAMP.gain || 9.0); }
  function realToneVol() { return 0.205; }
  /* ---------- 1.1.11 — 자동 화음·반주(autoHarmony) ----------
     단선율 악보의 음높이·길이 분포로 조(key)를 추정하고, 마디마다 I·ii·iii·IV·V·vi 중
     가장 잘 맞는 코드를 고른다. 그 코드로
       ① 낮은 코드 패드(기음·5음·3음, 부드러운 어택)
       ② 8분음표 간격의 잔잔한 아르페지오(기본 ON)
       ③ 주선율 아래 3도/6도 보조 화음
     을 만들어 단음(1성부)만 울리지 않게 한다. 화음 반주는 P.harmony 로 켜고 끈다. */
  var HARM_MAJOR = [0, 2, 4, 5, 7, 9, 11];
  var HARM_CHORDS = [
    { deg: 'I',   offs: [0, 4, 7], third: 4 },
    { deg: 'ii',  offs: [2, 5, 9], third: 3 },
    { deg: 'iii', offs: [4, 7, 11], third: 3 },
    { deg: 'IV',  offs: [5, 9, 0], third: 4 },
    { deg: 'V',   offs: [7, 11, 2], third: 4 },
    { deg: 'vi',  offs: [9, 0, 4], third: 3 }
  ];
  /* Muse 수정: 단조 코드표 — 예전에는 장조만 추정해 단조 곡이 관계장조로 읽히고 종지가 vi로 끝났다 */
  var HARM_CHORDS_MINOR = [
    { deg: 'i',   offs: [0, 3, 7], third: 3 },
    { deg: 'ii°', offs: [2, 5, 8], third: 3 },
    { deg: 'III', offs: [3, 7, 10], third: 4 },
    { deg: 'iv',  offs: [5, 8, 0], third: 3 },
    { deg: 'V',   offs: [7, 11, 2], third: 4 },
    { deg: 'VI',  offs: [8, 0, 3], third: 4 }
  ];
  var HARM_MINOR = [0, 2, 3, 5, 7, 8, 11];   /* 화성단음계 기준(V의 이끔음 포함) */
  var HARM_NEXT = {
    'I': ['ii', 'IV', 'V', 'vi'], 'ii': ['V', 'IV'], 'iii': ['vi', 'IV'],
    'IV': ['I', 'V', 'ii'], 'V': ['I', 'vi', 'i', 'VI'], 'vi': ['IV', 'ii', 'V'],
    'i': ['iv', 'V', 'VI', 'III'], 'ii°': ['V'], 'III': ['VI', 'iv'], 'iv': ['V', 'i', 'ii°'], 'VI': ['III', 'iv', 'ii°']
  };
  var KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  function mod12(v) { return ((v % 12) + 12) % 12; }
  function nearestPc(pc, lo, hi) {
    var m = lo + mod12(pc - lo);
    while (m > hi) m -= 12;
    return m;
  }
  function diatonicBelow(midi, letterSteps, tonic) {
    var scale = HARM_MAJOR.map(function (x) { return mod12(tonic + x); });
    var pc = mod12(midi), idx = scale.indexOf(pc);
    if (idx < 0) return midi - (letterSteps === 1 ? 3 : (letterSteps === 2 ? 4 : 9));
    var abs = Math.floor(midi / 12) * 12 + 12;
    var deg = scale.indexOf(pc) + letterSteps;
    while (deg < 0) { deg += 7; abs -= 12; }
    deg %= 7;
    var target = scale[deg];
    var notes = []; for (var k = -2; k <= 2; k++) notes.push(abs + k * 12 + target);
    var best = notes[0], bd = 1e9;
    for (var q = 0; q < notes.length; q++) {
      var d = Math.abs((midi - notes[q]) - (letterSteps === 2 ? 4 : 9));
      if (d < bd) { bd = d; best = notes[q]; }
    }
    return best;
  }
  function autoHarmony(pc, opts) {
    opts = opts || {};
    if (!pc || !pc.ev) return null;
    var sig = [pc.ev.length, pc.totalBeats, pc.num, pc.den, pc.image ? 1 : 0, pc.key || 0, pc._twoHand ? 1 : 0].join(':');
    if (pc._hPlan && pc._hSig === sig) return pc._hPlan;
    /* 1.0.5 — 피아노 대보표 양손(오른손+왼손)으로 읽은 악보는 이미 양손이 소리 나므로 자동 화음 반주를 넣지 않는다.
       (단일 오선 악보는 예전처럼 autoHarmony 가 단선율을 보고 화음 반주를 붙인다) */
    if (pc._twoHand) { pc._hPlan = { monophonic: false, events: [], chords: [], tonic: 0, keyName: 'C' }; pc._hSig = sig; return pc._hPlan; }
    var notes = pc.ev.filter(function (e) { return !e.rest && e.m != null; });
    if (!notes.length) { pc._hPlan = { monophonic: false, events: [], chords: [], tonic: 0, keyName: 'C' }; pc._hSig = sig; return pc._hPlan; }
    /* 단선율 여부: 같은 onset(±0.05박)에 서로 다른 음높이가 2개 이상이면 화음 악보 → 자동 화음 생략 */
    var groups = {};
    notes.forEach(function (e) {
      var k = Math.round(e.t * 20);
      (groups[k] = groups[k] || []).push({ ev: e, m: pitchOf(pc, e) });
    });
    /* 1.1.11 — 오프라인 OMR·화음이 섞인 악보에서도 단선율이 대부분이면 화음을 붙인다.
       같은 onset 에 음이 여럿이면 '가장 높은 음'을 주선율로 본다(반주·중복 오인식에 화음 반주가 통째로 꺼지지 않게).
       화음 onset 이 65%를 넘는 진짜 화음 악보만 자동 화음 생략. */
    var onsetKeys = Object.keys(groups), chordOnsets = 0, melody = [];
    onsetKeys.forEach(function (k) {
      var g = groups[k], uq = [];
      g.forEach(function (o) { if (uq.indexOf(o.m) < 0) uq.push(o.m); });
      if (uq.length > 1) chordOnsets++;
      var pick = g[0];
      for (var gi2 = 1; gi2 < g.length; gi2++) if (g[gi2].m > pick.m) pick = g[gi2];
      melody.push(pick.ev);
    });
    var monophonic = !(onsetKeys.length > 8 && chordOnsets / onsetKeys.length > 0.65);
    notes = melody;
    /* 조 추정 — 음높이 분포가 장음계에 맞고 첫·끝 음이 으뜸화음에 속하는 조를 고른다 */
    var hist = new Array(12).fill(0), totW = 0;
    notes.forEach(function (e) {
      var m = pitchOf(pc, e);
      var w = Math.max(0.1, e.td || 1);
      hist[mod12(m)] += w; totW += w;
    });
    var firstM = pitchOf(pc, notes[0]);
    var lastM = pitchOf(pc, notes[notes.length - 1]);
    var bestTonic = 0, bestKeyScore = -1e9, bestMinor = false;
    for (var ton = 0; ton < 12; ton++) {
      for (var md = 0; md < 2; md++) {
        var minor = md === 1;
        var scaleOffs = minor ? HARM_MINOR : HARM_MAJOR;
        var sc = 0;
        var inSet = scaleOffs.map(function (x) { return mod12(ton + x); });
        for (var pcn = 0; pcn < 12; pcn++) if (hist[pcn] > 0) sc += hist[pcn] * (inSet.indexOf(pcn) >= 0 ? 1.0 : -0.85);
        var triad = [mod12(ton), mod12(ton + (minor ? 3 : 4)), mod12(ton + 7)];
        if (triad.indexOf(mod12(firstM)) >= 0) sc += totW * 0.025;
        if (triad.indexOf(mod12(lastM)) >= 0) sc += totW * 0.11;
        if (mod12(lastM) === ton) sc += totW * 0.16;
        if (mod12(firstM) === ton) sc += totW * 0.04;
        /* Muse 수정: 악보에서 읽은 조표(pc.key, fifths)를 실제로 반영한다 */
        if (pc.key) {
          var majorTon = mod12(pc.key * 7);
          if (!minor && ton === majorTon) sc += totW * 0.20;
          if (minor && ton === mod12(majorTon + 9)) sc += totW * 0.20;
        }
        if (sc > bestKeyScore) { bestKeyScore = sc; bestTonic = ton; bestMinor = minor; }
      }
    }
    var harmChords = bestMinor ? HARM_CHORDS_MINOR : HARM_CHORDS;
    var harmScale = bestMinor ? HARM_MINOR : HARM_MAJOR;
    /* 마디별 코드 추론 */
    var bars = (pc.barInfo && pc.barInfo.length) ? pc.barInfo : [{ start: 0, len: pc.totalBeats || 4, index: 0 }];
    /* 1.1.17 — 줄/코다에서 조가 바뀌는 악보(예: ♭5 D♭장조 1~25마디 → ♯2 D장조 코다)에서 곡 전체에 으뜸음 하나를 쓰면
       코다 마디에도 D♭장조 화음이 깔려 멜로디와 반음씩 어긋난다(사용자: "무슨 조인가에 따라 변화해야 하는데 무시한 느낌").
       마디마다 앞뒤 마디를 묶은 음높이 분포로 그 구간의 조(장·단)를 따로 추정하되, 직전 마디의 조에 가중치를 줘서
       안정적으로 유지하고 실제 전조 지점에서만 바뀌게 한다. */
    var notePcs = notes.map(function (e) { return { m: pitchOf(pc, e), w: Math.max(0.1, e.td || 1), t: e.t }; });
    function keyOfWindow(wa, wb, priorTon, priorMinor) {
      var h2 = new Array(12).fill(0), tw = 0;
      notePcs.forEach(function (o) { if (o.t >= wa - 1e-6 && o.t < wb - 1e-6) { h2[mod12(o.m)] += o.w; tw += o.w; } });
      if (!tw) return { ton: priorTon != null ? priorTon : bestTonic, minor: priorTon != null ? !!priorMinor : bestMinor };
      var bT = priorTon != null ? priorTon : 0, bS = -1e9, bM = priorTon != null ? !!priorMinor : false;
      for (var ton2 = 0; ton2 < 12; ton2++) {
        for (var md2 = 0; md2 < 2; md2++) {
          var mn2 = md2 === 1, so2 = mn2 ? HARM_MINOR : HARM_MAJOR;
          var in2 = so2.map(function (x) { return mod12(ton2 + x); }), sc2 = 0;
          for (var q2 = 0; q2 < 12; q2++) if (h2[q2] > 0) sc2 += h2[q2] * (in2.indexOf(q2) >= 0 ? 1.0 : -1.15);
          if (pc.key) {
            var majTon2 = mod12(pc.key * 7);
            if (!mn2 && ton2 === majTon2) sc2 += tw * 0.12;
            if (mn2 && ton2 === mod12(majTon2 + 9)) sc2 += tw * 0.06;
          }
          if (priorTon != null) {
            if (ton2 === priorTon && mn2 === !!priorMinor) sc2 += tw * 0.42;
            else if (ton2 === priorTon) sc2 += tw * 0.06;
          }
          if (sc2 > bS) { bS = sc2; bT = ton2; bM = mn2; }
        }
      }
      return { ton: bT, minor: bM };
    }
    var localKeys = [], prevKeyTon = bestTonic, prevKeyMin = bestMinor;
    for (var lbi = 0; lbi < bars.length; lbi++) {
      var wa = bars[Math.max(0, lbi - 1)].start;
      var wbB = bars[Math.min(bars.length - 1, lbi + 2)];
      var lk = keyOfWindow(wa, wbB.start + wbB.len, prevKeyTon, prevKeyMin);
      localKeys.push(lk); prevKeyTon = lk.ton; prevKeyMin = lk.minor;
    }
    if (pc._hKeyDbg !== undefined || (typeof window !== 'undefined' && window.__HKEY)) {
      try { (window.__HKEY = window.__HKEY || []).push(localKeys.map(function (k) { return KEY_NAMES[k.ton] + (k.minor ? 'm' : ''); })); } catch (e) {}
    }
    var chords = [], prevDeg = null;
    bars.forEach(function (gi, bi) {
      var lk2 = localKeys[bi] || { ton: bestTonic, minor: bestMinor };
      var lTon = lk2.ton, lMin = lk2.minor;
      var lChords = lMin ? HARM_CHORDS_MINOR : HARM_CHORDS;
      var lScale = lMin ? HARM_MINOR : HARM_MAJOR;
      var lScalePcs = lScale.map(function (x) { return mod12(lTon + x); });
      var evs = notes.filter(function (e) { return e.t >= gi.start - 1e-6 && e.t < gi.start + gi.len - 1e-6; });
      var best = lChords[0], bestSc = -1e9;
      lChords.forEach(function (ch) {
        var pcs = ch.offs.map(function (o) { return mod12(lTon + o); });
        var rootPc = pcs[0], sc = 0;
        evs.forEach(function (e) {
          var m = pitchOf(pc, e);
          var p = mod12(m), relBeat = e.t - gi.start;
          var strong = Math.abs(relBeat) < 0.06 || Math.abs(relBeat - gi.len / 2) < 0.06;
          var onBeat = Math.abs(relBeat - Math.round(relBeat)) < 0.06;
          var w = Math.max(0.08, e.td || 1) * (1 + (strong ? 0.35 : 0) + (onBeat ? 0.12 : 0));
          if (pcs.indexOf(p) >= 0) sc += w * (1.0 + (p === rootPc ? 0.18 : 0));
          else if (lScalePcs.indexOf(p) >= 0) sc -= w * 0.35;
          else sc -= w * 0.85;
        });
        if (ch.deg === 'ii°' || ch.deg === 'iii') sc -= 0.45;   /* Muse 수정: 불안정한 코드 감점 */
        if (prevDeg) {
          if (HARM_NEXT[prevDeg] && HARM_NEXT[prevDeg].indexOf(ch.deg) >= 0) sc += 0.35;
          if (prevDeg === ch.deg) sc += 0.12;
        }
        if (bi === 0 && (ch.deg === 'I' || ch.deg === 'i')) sc += 1.2;   /* Muse 수정 */
        if (bi === bars.length - 1 && (ch.deg === 'I' || ch.deg === 'i')) sc += 1.4;
        else if (bi === bars.length - 1 && ch.deg === 'V') sc += 0.3;   /* Muse 수정: 종지는 으뜸화음 우선 */
        if (!evs.length && ch.deg === (prevDeg || 'I')) sc += 1.0;
        if (sc > bestSc) { bestSc = sc; best = ch; }
      });
      var pcs = best.offs.map(function (o) { return mod12(lTon + o); });
      chords.push({ bi: bi, deg: best.deg, rootPc: pcs[0], tones: pcs, third: best.third, start: gi.start, len: gi.len, ton: lTon, minor: lMin });
      prevDeg = best.deg;
    });
    if (opts.noHarmony || !monophonic) {
      pc._hPlan = { monophonic: monophonic, events: [], chords: chords, tonic: bestTonic, minor: bestMinor, keyName: KEY_NAMES[bestTonic] + (bestMinor ? 'm' : '') };
      pc._hSig = sig; return pc._hPlan;
    }
    /* 주선율 평균 음높이로 반주 음역 정하기 */
    var sumM = 0, wSum = 0;
    notes.forEach(function (e) { var m = pitchOf(pc, e); sumM += m * Math.max(0.1, e.td || 1); wSum += Math.max(0.1, e.td || 1); });
    var medM = wSum ? sumM / wSum : 72;
    var basePad = clamp(Math.round((medM - 15) / 12) * 12, 48, 60);
    var events = [], prevRootPad = null;
    chords.forEach(function (ch, bi) {
      var gi = bars[bi], rootPc = ch.tones[0], thirdPc = ch.tones[1], fifthPc = ch.tones[2];
      /* ① 코드 패드 — 마디 전체를 부드럽게 받치는 3음 */
      var rootPad = nearestPc(rootPc, basePad, basePad + 11);
      /* Muse 수정: 베이스 성부 진행 — 이전 베이스와 가장 가까운 옥타브를 골라 도약을 줄인다 */
      if (prevRootPad != null) {
        [rootPad - 12, rootPad + 12].forEach(function (cand) {
          if (cand >= 41 && cand <= 65 && Math.abs(cand - prevRootPad) < Math.abs(rootPad - prevRootPad)) rootPad = cand;
        });
      }
      prevRootPad = rootPad;
      var thirdPad = rootPad + (ch.third === 3 ? 3 : 4);
      var fifthPad = rootPad + mod12(ch.tones[2] - ch.tones[0]);   /* Muse 수정: ii° 등 감5도 코드의 5음 */
      var padList = [{ m: rootPad, v: 0.058 }, { m: fifthPad, v: 0.050 }, { m: thirdPad, v: 0.046 }];
      padList.forEach(function (pn) {
        events.push({ beat: gi.start, dur: Math.max(0.25, gi.len), midi: pn.m, vol: pn.v, role: 'pad', pad: true });
      });
      /* ② 잔잔한 아르페지오 — 8분음표 간격, 코드 3화음을 낮은 음역에서 굴린다 */
      var rootArp = nearestPc(rootPc, basePad + 12, basePad + 23);
      var thirdArp = rootArp + (ch.third === 3 ? 3 : 4);
      var fifthArp = rootArp + mod12(ch.tones[2] - ch.tones[0]);   /* Muse 수정 */
      var octArp = rootArp + 12;
      var pat = [rootArp, thirdArp, fifthArp, thirdArp];   /* Muse 수정: 옥타브·5도 도약 반복 제거 */
      var steps = Math.max(1, Math.round(gi.len / 0.5));
      for (var sIdx = 0; sIdx < steps; sIdx++) {
        var b = gi.start + sIdx * (gi.len / steps);
        events.push({ beat: b, dur: Math.min(gi.len / steps * 0.92, 0.42), midi: pat[sIdx % pat.length], vol: 0.042, role: 'arp', pad: false });
      }
      /* ③ 주선율 아래 3도/6도 보조 화음 — 8분음표 이상 길이의 멜로디 음에만 붙인다 */
      notes.forEach(function (e) {
        if (e.t < gi.start - 1e-6 || e.t >= gi.start + gi.len - 1e-6) return;
        if ((e.td || 1) < 0.49) return;
        var m = pitchOf(pc, e);
        var aux = null, role = 'third';
        var optsOff = [4, 3, 9, 8];
        for (var q = 0; q < optsOff.length; q++) {
          var cand = m - optsOff[q];
          if (ch.tones.indexOf(mod12(cand)) >= 0) { aux = cand; role = optsOff[q] < 6 ? 'third' : 'sixth'; break; }
        }
        if (aux == null) return;   /* Muse 수정: 화음음이 없으면 반음 충돌 보조음을 만들지 않는다 */
        if (aux < 52) aux += 12; else if (aux > 86) aux -= 12;
        if (aux === m) return;
        events.push({ beat: e.t, dur: Math.max(0.15, (e.td || 1) * 0.96), midi: aux, vol: 0.068, role: role, pad: false });
      });
    });
    pc._hPlan = { monophonic: true, events: events, chords: chords, tonic: bestTonic, minor: bestMinor, keyName: KEY_NAMES[bestTonic] + (bestMinor ? 'm' : '') };
    pc._hSig = sig;
    return pc._hPlan;
  }

  function playPiece(fromBar) {
    var pc = P.piece;
    if (!pc) return false;
    stopPlay();
    var token = ++P.playToken;
    var bpm = pc.tempo * P.speed / 100;
    var secBeat = 60 / bpm;
    var bq = pc.num * 4 / pc.den;
    var startBeat = 0;
    if (fromBar != null && pc.barInfo[fromBar]) startBeat = pc.barInfo[fromBar].start;
    else if (P.selA != null && pc.barInfo[P.selA]) startBeat = pc.barInfo[P.selA].start;
    var endBeat = pc.totalBeats;
    if (P.selA != null && P.selB != null && pc.barInfo[P.selB]) endBeat = pc.barInfo[P.selB].start + pc.barInfo[P.selB].len;
    var lead = P.countIn ? bq : 0;
    P.secBeat = secBeat;
    P.pending = true;
    syncBar();

    function begin() {
      if (token !== P.playToken || !P.pending) return;
      P.pending = false;
      /* resume 이 끝나 실제 시각이 흐르는 지금부터 안전 마진 뒤를 첫 예약 시각으로 잡는다 */
      var t0 = safeStart(AC, 0.30);
      P.startT = t0; P.startBeat = startBeat - lead; P.endBeat = endBeat; P.baseBeat = startBeat;
      P.playing = true; P.paused = false; P.loops = 0; P._bi = -1;

      /* ---------- 1.1.12 — lookahead 스케줄러 ----------
         1.1.11까지는 곡 전체(수백~수천 음)를 시작할 때 한 번에 playTone으로 예약했다. 모바일에서는 노드 생성에
         0.5~1초 넘게 걸려 t0=currentTime+0.30을 지난 음들이 모두 'currentTime+0.004' 한 점에 뭉쳐 울렸다
         (16분음표 구간이 물결치듯 불안하던 주원인). 이제 1.2초 앞까지만 미리 예약하고(setInterval 40ms),
         각 음의 시각은 Web Audio AC.currentTime 절대 시각으로 넘긴다 — 샘플 클럭 정확도(타이밍 지터 ≈ 0),
         시작할 때 메인 스레드 블로킹 없음, 끝난 노드는 그래프에서 분리해 메모리·CPU를 정리한다. */
      var jobs = [];
      var repMask = noteRepeatMask(pc.ev, pc);
      pc.ev.forEach(function (e, ei) {
        if (e.t + e.td <= startBeat - 1e-6) return;
        if (e.t >= endBeat - 1e-6) return;
        if (e.rest) return;
        /* 1.1.10 — 음표는 자기 박자 길이(e.td * secBeat) 끝까지 꽉 차게 지속.
           절대 시각(t0 기준)을 AC.currentTime 스케줄러에 그대로 넘기므로 JS 프레임 흔들림과 무관하다. */
        var dur = Math.max(0.05, e.td * secBeat);
        var mi = pitchOf(pc, e);
        jobs.push({ t: t0 + (e.t - (startBeat - lead)) * secBeat, kind: 'tone', m: I.horns ? w2c(mi) : mi, dur: dur, sameRepeat: !!repMask[ei], slurCont: !!e.slurCont, beats: e.td });
      });
      /* 1.1.11 — 단선율 자동 화음·반주(기본 ON): 패드 + 아르페지오 + 3도/6도 보조 화음 */
      if (P.tone && P.harmony) {
        var hplan = autoHarmony(pc);
        if (hplan && hplan.events.length) {
          hplan.events.forEach(function (ev) {
            if (ev.beat < startBeat - 0.02 || ev.beat >= endBeat - 1e-6) return;
            var ht = t0 + (ev.beat - (startBeat - lead)) * secBeat;
            var hd = Math.max(0.04, ev.dur * secBeat);
            var hm = I.horns ? w2c(ev.midi) : ev.midi;
            jobs.push({ t: ht, kind: 'harm', m: hm, dur: hd, vol: ev.vol * 0.8 * harmVolScale(), pad: !!ev.pad });
          });
        }
      }
      /* 음표를 못 찾은 악보: 박자마다 소리를 내어 최소한 템포에 맞춰 연주되게 */
      if (pc.beatTone && P.tone) {
        var bm = fitToRange(((I.range && I.range[0]) || 60) + 12);
        for (var bb = Math.max(0, Math.ceil(startBeat - 1e-6)); bb < endBeat - 1e-6; bb += 1) {
          jobs.push({ t: t0 + (bb - (startBeat - lead)) * secBeat, kind: 'beat', m: I.horns ? w2c(bm) : bm, dur: Math.max(0.08, secBeat) });
        }
      }
      /* 카운트인: 매 박 클릭. 예비박 마지막 클릭(beat -1)에서 정확히 1박 뒤(beat 0)가 첫 본음이고
         그 beat 0 에서 강박 클릭과 첫 음이 같은 시각으로 함께 울린다. */
      if (P.metro) {
        clickTimes(t0, P.startBeat, endBeat, secBeat, bq).forEach(function (c) {
          jobs.push({ t: c.t, kind: 'click', acc: c.acc });
        });
      }
      jobs.sort(function (a, b) { return a.t - b.t; });

      var LOOKAHEAD = 1.2, PUMPS = 40;
      var qi = 0, schedLate = 0, schedMinLead = 999;
      P.sched = { jobs: jobs.length, qi: 0, late: 0, minLead: null };
      function runJob(job) {
        var now = AC.currentTime, at = job.t, leadNow = at - now;
        if (leadNow < schedMinLead) { schedMinLead = leadNow; P.sched.minLead = +leadNow.toFixed(4); }
        if (at < now + 0.003) { at = now + 0.003; schedLate++; P.sched.late = schedLate; }
        if (job.kind === 'click') {
          var cl = clickAt(at, job.acc, P.metroVol);
          if (cl) P.clicks.push(cl);
          return;
        }
        if (!P.tone) return;
        if (job.kind === 'tone') {
          var nd = playTone(job.m, job.dur, { vol: P.voice === 'bell' ? 0.24 : realToneVol(), a4: 442, vib: 0, at: at, sameRepeat: !!job.sameRepeat, voice: P.voice, legato: !!job.slurCont, beats: job.beats });
          if (nd) P.nodes.push(nd);
        } else if (job.kind === 'harm') {
          var hn = playTone(job.m, job.dur, { vol: job.vol, a4: 442, vib: 0, at: at, voice: P.voice, pad: !!job.pad, steady: true });
          if (hn) P.nodes.push(hn);
        } else if (job.kind === 'beat') {
          var bn = playTone(job.m, job.dur, { vol: 0.18, a4: 442, vib: 0, at: at, sameRepeat: true, voice: P.voice });
          if (bn) P.nodes.push(bn);
        }
      }
      function pruneNodes(list, now) {
        if (!list || !list.length) return list || [];
        var keep = [];
        for (var i = 0; i < list.length; i++) {
          var nd = list[i];
          var until = (nd.until != null) ? nd.until : (nd.t + (nd.dur || 0) + 0.6);
          if (until > now) keep.push(nd);
          else { try { if (nd.g && nd.g.disconnect) nd.g.disconnect(); } catch (e) { } }
        }
        return keep;
      }
      function pump() {
        if (!P.playing || token !== P.playToken) return;
        var now = AC.currentTime, limit = now + LOOKAHEAD;
        while (qi < jobs.length && jobs[qi].t <= limit) runJob(jobs[qi++]);
        P.sched.qi = qi;
        var cut = now - 0.05;
        if (P.nodes.length) P.nodes = pruneNodes(P.nodes, cut);
        if (P.clicks && P.clicks.length) P.clicks = pruneNodes(P.clicks, cut);
      }
      pump();
      if (P.pumpTimer) clearInterval(P.pumpTimer);
      P.pumpTimer = setInterval(pump, PUMPS);

      function loop() {
        if (!P.playing || token !== P.playToken) return;
        /* 지금 스피커로 '들리는' 시각 기준 박자 — 카운트인(음수·이전 마디) 동안은 이번에 시작할 마디의 첫 음표 자리에서 기다린다 */
        var beat = P.startBeat + (audT() - P.startT) / secBeat;
        var dispBeat = Math.max(P.baseBeat || 0, beat);
        P.curBeat = dispBeat;
        paintCursor(pc, dispBeat);
        var biNow = barIndexAt(pc, dispBeat);
        if (biNow !== P._bi) { P._bi = biNow; syncBar(); if (FS.on) syncFs(); }
        if (beat >= endBeat) {
          if (P.loop) {
            P.loops++;
            playPiece(P.selA != null ? P.selA : 0);
            return;
          }
          stopPlay();
          logSession(pc);
          return;
        }
        P.raf = requestAnimationFrame(loop);
      }
      P.raf = requestAnimationFrame(loop);
      syncBar();
      if (FS.on) syncFs();
    }

    /* ① 컨텍스트가 살아난 뒤 ② 실녹음 샘플이 100% 준비된 뒤에 첫 음을 낸다(1.1.8).
       예전에는 900ms 타임아웃 뒤 합성음(fluteVoice)으로 시작해 '맥맥한 미디 소리'가 났다.
       내 악보(OMR 영상악보)와 연습곡 모두 실녹음 샘플로만 연주되도록 끝까지 기다린다. */
    whenAudioReady(function () {
      if (token !== P.playToken || !P.pending) return;
      var needSample = P.voice === 'flute' && !!(SAMP && SAMP.data) && I.id !== 'sax';
      if (!needSample || sampleOk()) { begin(); return; }
      waitSamplesReady(function () {
        if (token !== P.playToken || !P.pending) return;
        begin();
      }, token);
    });
    return true;
  }

  function paintCursor(pc, beat) {
    var box = $('#scoreBox');
    if (!box) return;
    var sc = box.querySelector('.scur');
    if (!sc) return;
    var inner = box.querySelector('.score-inner');
    if (!inner) return;
    beat = Math.max(0, beat);
    if (pc.image) {
      var pos = beatToPos(pc, beat);
      if (!pos) { sc.style.display = 'none'; return; }
      var iw = inner.clientWidth || 1, ih = inner.clientHeight || 1;
      sc.style.display = 'block';
      sc.style.left = (pos.x * iw) + 'px';
      sc.style.top = (pos.y * ih) + 'px';
      sc.style.height = Math.max(12, pos.h * ih) + 'px';
      sc.style.bottom = 'auto';
      /* 가로 — 커서가 보이게 */
      var bw0 = box.clientWidth;
      var cx0 = pos.x * iw;
      if (box.scrollWidth > bw0 + 2) {
        if (cx0 < box.scrollLeft + 24 || cx0 > box.scrollLeft + bw0 - 32) box.scrollLeft = Math.max(0, cx0 - bw0 * 0.42);
      }
      /* 세로 — 지금 오선 줄이 보이게 (전체화면도 동일) */
      var follow = FS.on ? $('#fsStage') : box;
      if (follow) {
        var scale = FS.on ? (FS.scale || 1) : 1;
        var fit = FS.on ? $('#fsFit') : null;
        var offY = fit ? (parseFloat(fit.style.marginTop) || 0) : 0;
        var cyTop = (pos.y * ih + offY) * scale;
        var cyBot = cyTop + Math.max(12, pos.h * ih) * scale;
        var vh = follow.clientHeight || 0;
        if (vh > 0 && follow.scrollHeight > vh + 4) {
          var st = follow.scrollTop;
          if (cyTop < st + 16 || cyBot > st + vh - 24) {
            follow.scrollTop = Math.max(0, Math.min(follow.scrollHeight - vh, cyTop - vh * 0.3));
          }
        }
      }
      return;
    }
    var x = beatToX(pc, beat);
    /* SVG viewBox 폭과 실제 화면에 그려진 폭(clientWidth)의 비율을 정확히 맞춘다 —
       좁은 화면에서는 svg{max-width:100%} 로 줄어들므로, 비율을 곱해야 커서가 음표 머리 위에 겹친다. */
    var svgNode = inner.querySelector('svg.score-svg');
    var svgW = svgNode ? (+svgNode.getAttribute('width') || pc._W || 0) : (pc._W || 0);
    if (svgW > 1 && svgNode) {
      var sxk = (svgNode.clientWidth || svgW) / svgW;
      x = x * sxk;
    }
    sc.style.display = 'block';
    sc.style.left = x + 'px';
    /* 자동 스크롤 — 커서가 보이게 */
    var bw = box.clientWidth;
    if (x < box.scrollLeft + 30 || x > box.scrollLeft + bw - 40) {
      box.scrollLeft = Math.max(0, x - bw * 0.35);
    }
  }

  function logSession(pc) {
    if (!pc) return;
    var min = Math.round((pc.totalBeats * P.secBeat) / 60 * 10) / 10;
    if (min < 0.1) return;
    S.log.push({ when: new Date().toLocaleString('ko-KR'), what: (pc.title || '악보') + ' 연주', min: min, bpm: Math.round(pc.tempo * P.speed / 100) });
    saveLog();
  }

  function syncBar() {
    var on = !!(P.piece && (S.sec === 'practice'));
    var bar = $('#bar');
    if (!bar) return;
    bar.classList.toggle('on', on);
    document.body.classList.toggle('pb-on', on);
    if (!on) return;
    var pc = P.piece;
    var btns = bar.querySelector('#bPlay');
    if (btns) btns.textContent = P.playing ? '⏸ 일시정지' : '▶ 재생';
    var sp = bar.querySelector('#bSpd');
    if (sp) sp.textContent = P.speed + '% · ♩=' + Math.round(pc.tempo * P.speed / 100);
    var mb = bar.querySelector('#bBar');
    if (mb) mb.textContent = barLabel(pc, P.curBeat);
    var met = bar.querySelector('#bMetro'); if (met) met.classList.toggle('on', P.metro);
    var tn = bar.querySelector('#bTone'); if (tn) tn.classList.toggle('on', P.tone);
    var lp = bar.querySelector('#bLoop'); if (lp) lp.classList.toggle('on', P.loop);
  }
  function barLabel(pc, beat) {
    if (!pc || !pc.barInfo) return '1';
    var n = 1;
    for (var i = 0; i < pc.barInfo.length; i++) if (pc.barInfo[i].start <= beat + 1e-6) n = i + 1;
    return n + '/' + pc.barInfo.length;
  }

  function buildBar() {
    var bar = $('#bar');
    bar.innerHTML = '<button id="bStop" title="처음으로">⏮</button>' +
      '<button class="pri" id="bPlay">▶ 재생</button>' +
      '<span class="pb">마디 <b id="bBar">1</b></span>' +
      '<button id="bMinus">−</button><span class="spd" id="bSpd">100%</span><button id="bPlus">+</button>' +
      '<button id="bMetro">메트로놈</button><button id="bTone">악기 소리</button><button id="bLoop">구간 반복</button>';
    $('#bPlay').onclick = function () {
      if (P.playing) { P.paused = true; P.pauseBeat = P.curBeat; stopPlay(); this.textContent = '▶ 이어서'; return; }
      playPiece(P.paused ? barOfBeat(P.piece, P.pauseBeat) : (P.selA != null ? P.selA : 0));
    };
    $('#bStop').onclick = function () { stopPlay(); P.curBeat = 0; syncBar(); };
    $('#bMinus').onclick = function () { P.speed = Math.max(40, P.speed - 5); syncBar(); if (FS.on) syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#bPlus').onclick = function () { P.speed = Math.min(140, P.speed + 5); syncBar(); if (FS.on) syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#bMetro').onclick = function () { P.metro = !P.metro; syncBar(); if (FS.on) syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#bTone').onclick = function () { P.tone = !P.tone; syncBar(); if (FS.on) syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#bLoop').onclick = function () { P.loop = !P.loop; syncBar(); if (FS.on) syncFs(); };
  }
  function barOfBeat(pc, beat) {
    if (!pc || !pc.barInfo) return 0;
    var n = 0;
    for (var i = 0; i < pc.barInfo.length; i++) if (pc.barInfo[i].start <= beat + 1e-6) n = i;
    return n;
  }

  /* ---------- 연습곡 화면 ---------- */
  function renderPractice() {
    var el = $('#sec-practice');
    if (!el) return;
    if (!$('#pg-practice')) {
      el.innerHTML = '<div id="pg-practice"></div><div id="ownHost"><div id="ownView" style="display:none"></div></div>';
    }
    var items = I.pieces.map(function (p) {
      return {
        t: p.title, s: p.sub + ' · ♩=' + p.tempo, badge: p.lv,
        h: '<div class="card"><h3>' + esc(p.title) + '</h3>' +
          '<div class="mute small">' + esc(p.sub) + ' · ' + esc(p.lv) + ' · ♩=' + p.tempo + '</div>' +
          '<div class="row" style="margin-top:10px"><button class="btn sm" data-open="' + p.id + '">악보 열기</button></div></div>'
      };
    });
    items.push({
      t: '악보 가져오기', s: '사진·PDF 를 메트로놈에 맞춰', k: '가져오기 PDF 사진 스캔',
      h: '<div class="card"><h3>📂 사진·PDF 악보 가져오기</h3>' +
        '<p class="mute small">스캔한 악보·종이 악보를 찍은 사진을 가져오면 오선과 마디를 찾아 연주 커서와 메트로놈으로 연습할 수 있어요.</p>' +
        '<div class="row"><label class="btn ghost" style="cursor:pointer;display:inline-flex;align-items:center">📂 사진·PDF 고르기' +
        '<input type="file" id="pickImp" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" multiple style="display:none"></label>' +
        '<button class="btn ghost" id="pickMine">내 악보</button></div></div>'
    });
    Pager.mount($('#pg-practice'), 'practice', {
      title: '연습곡',
      intro: '곡을 고르면 악보가 열리고, 메트로놈과 함께 재생·속도 조절·구간 반복·전체화면 보기를 할 수 있어요.',
      items: items,
      meta: '연습곡 ' + I.pieces.length + '장 + 악보 가져오기 1장 · 장을 누르면 악보를 열 수 있어요',
      after: function () {
        $$('#sec-practice [data-open]').forEach(function (b) {
          b.onclick = function () { openPiece(b.dataset.open); };
        });
        var imp = $('#pickImp');
        if (imp) imp.onchange = function () { importFiles(this.files); this.value = ''; };
        var mi = $('#pickMine');
        if (mi) mi.onclick = function () { go('mine'); };
      }
    });
    if (P.piece && !$('#ownView').innerHTML) renderViewer();
    syncBar();
  }

  function openPiece(id) {
    var src = null;
    I.pieces.forEach(function (p) { if (p.id === id) src = p; });
    if (!src) return;
    var pc = prepare(JSON.parse(JSON.stringify(src)));
    pc.id = src.id;
    P.piece = pc; P.selA = null; P.selB = null; P.curBeat = 0; P.speed = 100;
    stopPlay();
    if (S.sec !== 'practice') { S.sec = 'practice'; $$('#navJump a').forEach(function (a) { a.classList.toggle('on', a.dataset.sec === 'practice'); }); $$('section.page').forEach(function (s) { s.style.display = (s.id === 'sec-practice') ? '' : 'none'; }); renderPractice(); }
    renderViewer();
    syncBar();
    var v = $('#ownView');
    if (v) v.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderViewer() {
    var box = $('#ownView');
    if (!box) return;
    var pc = P.piece;
    if (!pc) { box.style.display = 'none'; return; }
    box.style.display = '';
    var isImg = !!pc.image;
    box.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between">' +
      '<div><h3 style="margin:0">' + esc(pc.title || '악보') + '</h3><div class="mute small">' + esc(pc.sub || '') + (isImg ? ' · 가져온 악보' : ' · ' + esc(pc.lv || '')) + '</div></div>' +
      '<div class="row" style="gap:6px"><button class="btn ghost sm" id="pvToList">← 곡 목록</button><button class="btn ghost sm" id="fsBtn">⛶ 전체화면</button></div></div>' +
      /* 1.1.11 — 음색 선택(기본: 🔔 맑은 벨·화음) + 자동 화음 반주 토글 — 뷰어 맨 위에서 원터치 */
      '<div class="pv-sound" id="pvSound">' +
      '<div class="row" style="gap:6px;align-items:center;margin-top:10px">' +
      '<span class="lbl" style="margin:0">음색</span>' +
      '<button type="button" class="chip pvv' + (P.voice === 'bell' ? ' on' : '') + '" id="pvVoiceBell" data-voice="bell" aria-pressed="' + (P.voice === 'bell') + '">🔔 맑은 벨·화음</button>' +
      '<button type="button" class="chip pvv' + (P.voice === 'flute' ? ' on' : '') + '" id="pvVoiceFlute" data-voice="flute" aria-pressed="' + (P.voice === 'flute') + '">🪈 플루트 실음</button>' +
      '<button type="button" class="chip pvh' + (P.harmony ? ' on' : '') + '" id="pvHarmony" aria-pressed="' + (P.harmony) + '">🎹 화음 반주 ' + (P.harmony ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      /* 1.1.11 — 템포 원터치 조절(−5 / ♩=BPM 슬라이더 / +5 / 0.75x·1.0x·1.25x) */
      '<div class="pv-tempo" id="pvTempoPanel" style="margin-top:8px;padding:8px;border:1px solid var(--line);border-radius:11px;background:#fbfaf7">' +
      '<div class="row" style="gap:6px;align-items:center">' +
      '<span class="lbl" style="margin:0">템포</span>' +
      '<button type="button" class="btn ghost sm pv-step" data-tbpm="-5" aria-label="템포 5 내리기">-5</button>' +
      '<b id="pvBpmV" style="min-width:66px;text-align:center;font-variant-numeric:tabular-nums">♩=' + pc.tempo + '</b>' +
      '<button type="button" class="btn ghost sm pv-step" data-tbpm="5" aria-label="템포 5 올리기">+5</button>' +
      '<input type="range" id="pvBpmR" min="30" max="240" step="1" value="' + pc.tempo + '" style="flex:1;min-width:110px" aria-label="템포 BPM">' +
      '<label class="mute small" style="white-space:nowrap">직접 <input type="number" id="pvTempo" value="' + pc.tempo + '" min="30" max="240" style="width:66px;display:inline-block;min-height:34px;padding:4px 6px"> ♩</label>' +
      '</div>' +
      '<div class="row" style="gap:6px;align-items:center;margin-top:4px">' +
      '<span class="lbl" style="margin:0">빠르기</span>' +
      [75, 100, 125].map(function (spv) { return '<button type="button" class="chip pvspd' + (Math.abs(P.speed - spv) < 1 ? ' on' : '') + '" data-speed="' + spv + '">' + (spv === 75 ? '0.75x' : spv === 100 ? '1.0x' : '1.25x') + '</button>'; }).join('') +
      '<input type="range" id="pvSpeedR" min="40" max="140" step="5" value="' + P.speed + '" style="flex:1;min-width:90px" aria-label="재생 속도">' +
      '<span class="spd mute small" id="pvSpeed">속도 ' + P.speed + '% · ♩=' + Math.round((pc.tempo || 80) * P.speed / 100) + '</span>' +
      '</div></div>' +
      '<div class="row" style="margin-top:6px">' +
      '<label class="mute small">박자 <select id="pvTs" style="width:auto;display:inline-block">' + ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'].map(function (t) { return '<option' + (t === pc.num + '/' + pc.den ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label class="mute small" style="display:inline-flex;align-items:center;gap:4px">싱크 <input type="range" id="pvSyncR" min="-200" max="400" step="10" value="' + (P.syncMs || 0) + '" style="width:96px"> <b id="pvSyncV" style="min-width:46px;text-align:right;font-variant-numeric:tabular-nums">' + (P.syncMs || 0) + 'ms</b></label>' +
      '<label class="mute small"><input type="checkbox" id="pvCount"' + (P.countIn ? ' checked' : '') + '> 카운트인 1마디</label>' +
      '<label class="mute small"><input type="checkbox" id="pvLoop"' + (P.loop ? ' checked' : '') + '> 구간 반복</label>' +
      '<label class="mute small"><input type="checkbox" id="pvMetro"' + (P.metro ? ' checked' : '') + '> 메트로놈</label>' +
      '<label class="mute small"><input type="checkbox" id="pvTone"' + (P.tone ? ' checked' : '') + '> 악기 소리</label></div>' +
      '<div class="mute small" id="pvInfo" style="margin-top:6px">' + (isImg ? (pc.omrInfo || '가져온 악보') : (pc.barInfo.length + '마디 · ' + pc.num + '/' + pc.den + ' · ♩=' + pc.tempo + ' · 운지·실음 이름은 악보 아래 표시')) + '</div>' +
      (isImg ? '<div class="row" id="pvAiRow" style="margin-top:6px;gap:6px;align-items:center">' +
        '<span class="mute small" id="pvAiStatus">' + (pc.omrSrc === 'gemini' ? '✅ AI 정밀 악보 인식(Gemini)' : '오프라인 OMR') + '</span>' +
        '<button class="btn ghost sm" id="pvRegem">🔄 ' + (pc.omrSrc === 'gemini' ? 'AI 재인식' : (geminiKey() ? 'AI 정밀 인식' : 'AI 인식(키 필요)')) + '</button>' +
        (geminiKey() ? '' : '<button class="btn ghost sm" id="pvGotoKey">⚙️ 키 넣기</button>') + '</div>' : '') +
      '<div id="scoreBox" class="scorewrap' + (isImg ? ' imgview' : '') + '" style="margin-top:8px"><div class="score-inner">' +
      (isImg ? '<img class="pageimg" id="sheetImg" src="' + pc.image + '" alt="가져온 악보">' : buildScore(pc)) +
      '<div class="scur" id="scur"></div></div></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn" id="pvPlay">▶ 재생</button>' +
      '<button class="btn ghost" id="pvStop">⏮ 처음으로</button>' +
      '<button class="btn ghost" id="pvClear">구간 해제</button>' +
      '<span class="mute small" id="pvSel">' + (P.selA == null ? '마디 번호를 누르면 반복 구간을 정할 수 있어요' : '구간: ' + (Math.min(P.selA, P.selB == null ? P.selA : P.selB) + 1) + '~' + (Math.max(P.selA, P.selB == null ? P.selA : P.selB) + 1) + '마디') + '</span></div>' +
      '</div>'; _wireViewer();
  }

  function _wireViewer() {
    var pc = P.piece;
    var rg = $('#pvRegem');
    if (rg) rg.onclick = function () {
      var sh = pc.sheet || (S.lib.filter(function (s) { return s.id === pc.id; })[0]);
      if (!sh || !sh.image) return;
      if (!geminiKey()) { S.sec = 'mine'; renderSec('mine'); if (window.Pager) Pager.open('mine', 2); return; }
      var st = $('#pvAiStatus'); if (st) st.textContent = 'AI 정밀 인식 중…';
      geminiReadSheet(sh, function () { renderViewer(); syncBar(); });
    };
    var gtk = $('#pvGotoKey');
    if (gtk) gtk.onclick = function () { S.sec = 'mine'; renderSec('mine'); if (window.Pager) Pager.open('mine', 2); };
    var fsb = $('#fsBtn'); if (fsb) fsb.onclick = function () { fsOpen($('#scoreBox'), pc.title || '악보', pc.sub || ''); };
    var tlb = $('#pvToList'); if (tlb) tlb.onclick = function () { go('practice'); };
    var tp = $('#pvTempo');
    if (tp) tp.onchange = function () {
      setTempo(pc, +this.value || pc.tempo, true);
    };
    /* 1.1.11 — 음색·화음 반주 토글(원터치, 재생 중이면 그 마디부터 바로 새 소리로) */
    $$('#ownView [data-voice]').forEach(function (b) {
      b.onclick = function () { setVoice(b.dataset.voice, true); };
    });
    var hb = $('#pvHarmony');
    if (hb) hb.onclick = function () { setHarmony(!P.harmony, true); };
    /* 1.1.11 — 템포 버튼(−5/+5)·슬라이더 — 재생 중에도 즉시 반영 */
    $$('#ownView [data-tbpm]').forEach(function (b) {
      b.onclick = function () { setTempo(pc, (pc.tempo || 80) + (+b.dataset.tbpm), true); };
    });
    var br = $('#pvBpmR');
    if (br) br.oninput = function () { setTempo(pc, +this.value, true); };
    if (br) br.onchange = function () { setTempo(pc, +this.value, true); };
    var ts = $('#pvTs');
    if (ts) ts.onchange = function () {
      var a = this.value.split('/'); pc.num = +a[0]; pc.den = +a[1];
      /* 1.1.11(Muse) — 가져온 악보는 pc.bars가 비어 있어 prepare()를 부르면 이벤트가 전부 사라진다.
         시트에 박자를 저장하고 다시 열어 마디 음가를 새 박자로 맞춘다. */
      if (pc.isImported && pc.sheet) {
        pc.sheet.num = pc.num; pc.sheet.den = pc.den; pc._hPlan = null;
        try { persistSheets(); } catch (e) { }
        openSheet(pc.sheet);
        return;
      }
      pc._hPlan = null; prepare(pc); renderViewer(); syncBar();
    };
    $$('#ownView [data-speed]').forEach(function (b) {
      b.onclick = function () { setSpeed(+b.dataset.speed, true); };
    });
    var sr = $('#pvSpeedR');
    if (sr) sr.oninput = function () { setSpeed(+this.value, false); };
    if (sr) sr.onchange = function () { setSpeed(+this.value, true); };
    var ci = $('#pvCount'); if (ci) ci.onchange = function () { P.countIn = this.checked; };
    var syr = $('#pvSyncR'); if (syr) syr.oninput = function () { setSync(this.value); };
    var lp = $('#pvLoop'); if (lp) lp.onchange = function () { P.loop = this.checked; syncBar(); };
    var mt = $('#pvMetro'); if (mt) mt.onchange = function () { P.metro = this.checked; syncBar(); if (FS.on) syncFs(); };
    var tn = $('#pvTone'); if (tn) tn.onchange = function () { P.tone = this.checked; syncBar(); if (FS.on) syncFs(); };
    var pl = $('#pvPlay');
    if (pl) pl.onclick = function () {
      if (P.playing) { P.paused = true; P.pauseBeat = P.curBeat; stopPlay(); this.textContent = '▶ 이어서'; return; }
      playPiece(P.paused && P.pauseBeat != null ? barOfBeat(pc, P.pauseBeat) : (soundStartBar(pc)));
    };
    var st = $('#pvStop'); if (st) st.onclick = function () { stopPlay(); P.curBeat = 0; syncBar(); };
    var cl = $('#pvClear'); if (cl) cl.onclick = function () { P.selA = null; P.selB = null; renderViewer(); };
    $$('#scoreBox [data-bar]').forEach(function (r) {
      r.onclick = function () {
        var b = +r.dataset.bar;
        if (P.selA == null || (P.selA != null && P.selB != null)) { P.selA = b; P.selB = null; }
        else { P.selB = b; if (P.selB < P.selA) { var t = P.selA; P.selA = P.selB; P.selB = t; } }
        renderViewer();
      };
    });
  }
  /* 1.1.11 — 음색·화음 반주·빠르기 조절(뷰어·전체화면 공통) */
  function updateSoundUI() {
    var bell = $('#pvVoiceBell'), fl = $('#pvVoiceFlute');
    if (bell) { bell.classList.toggle('on', P.voice === 'bell'); bell.setAttribute('aria-pressed', String(P.voice === 'bell')); }
    if (fl) { fl.classList.toggle('on', P.voice === 'flute'); fl.setAttribute('aria-pressed', String(P.voice === 'flute')); }
    var hb = $('#pvHarmony');
    if (hb) { hb.classList.toggle('on', !!P.harmony); hb.setAttribute('aria-pressed', String(!!P.harmony)); hb.textContent = '🎹 화음 반주 ' + (P.harmony ? 'ON' : 'OFF'); }
    var pc = P.piece;
    $$('#ownView [data-speed]').forEach(function (b) { b.classList.toggle('on', Math.abs(P.speed - (+b.dataset.speed)) < 1); });
    var sr = $('#pvSpeedR'); if (sr && +sr.value !== P.speed) sr.value = P.speed;
    var sp = $('#pvSpeed');
    if (sp && pc) sp.textContent = '속도 ' + P.speed + '% · ♩=' + Math.round((pc.tempo || 80) * P.speed / 100);
    var fsv = $('#fsVoice'); if (fsv) fsv.textContent = P.voice === 'bell' ? '🔔 벨' : '🪈 플루트';
  }
  function setVoice(v, restart) {
    P.voice = (v === 'flute') ? 'flute' : 'bell';
    LS('voice', P.voice);
    updateSoundUI(); syncBar(); if (FS.on) syncFs();
    if (restart && P.playing && P.piece) playPiece(barOfBeat(P.piece, P.curBeat));
  }
  function setHarmony(on, restart) {
    P.harmony = !!on;
    LS('harmony', P.harmony ? '1' : '0');
    updateSoundUI(); syncBar(); if (FS.on) syncFs();
    if (restart && P.playing && P.piece) playPiece(barOfBeat(P.piece, P.curBeat));
  }
  function setSpeed(v, restart) {
    P.speed = clamp(Math.round(v) || 100, 40, 140);
    updateSoundUI(); syncBar(); if (FS.on) syncFs();
    if (restart && P.playing && P.piece) playPiece(barOfBeat(P.piece, P.curBeat));
  }
  function setTempo(pc, v, restart) {
    if (!pc) return;
    pc.tempo = clamp(Math.round(v) || 80, 30, 240);
    if (pc.sheet) { pc.sheet.tempo = pc.tempo; persistSheets(); }
    var n = $('#pvTempo'); if (n) n.value = pc.tempo;
    var r = $('#pvBpmR'); if (r) r.value = pc.tempo;
    var l = $('#pvBpmV'); if (l) l.textContent = '♩=' + pc.tempo;
    updateSoundUI();
    syncBar();
    if (FS.on) syncFs();
    if (restart && P.playing) playPiece(barOfBeat(pc, P.curBeat));
  }

  function soundStartBar(pc) {
    if (P.selA != null) return P.selA;
    /* 1.1.11 — 맨 앞의 멀티마디 쉼표·빈 마디는 건너뛰고 첫 음표가 있는 마디부터 재생한다 */
    if (pc && pc.ev) {
      for (var bi = 0; bi < (pc.barInfo ? pc.barInfo.length : 0); bi++) {
        for (var k = 0; k < pc.ev.length; k++) if (!pc.ev[k].rest && pc.ev[k].bar === bi) return bi;
      }
    }
    return 0;
  }

  /* ================= 전체화면 ================= */
  var FS = { on: false, node: null, ph: null, w: 0, h: 0, kind: 'score', hide: false };

  function fsOpen(node, title, sub) {
    if (!node) return;
    var inner = node.querySelector('.score-inner') || node;
    var svg = node.querySelector('svg.score-svg');
    var img = node.querySelector('img.pageimg');
    FS.kind = img ? 'img' : 'score';
    FS.w = img ? (img.naturalWidth || +img.getAttribute('width') || P.piece && P.piece.w || 1000) : (P.piece && P.piece._W) || svg && +svg.getAttribute('width') || inner.scrollWidth;
    FS.h = img ? (img.naturalHeight || P.piece && P.piece.h || 1200) : (P.piece && P.piece._H) || svg && +svg.getAttribute('height') || inner.scrollHeight;
    if (!(FS.w > 10)) FS.w = 1000;
    if (!(FS.h > 10)) FS.h = 1200;
    FS.node = node;
    if (node && node.id === 'scoreBox' && P.piece && P.piece.image) node.classList.add('fs-host');
    FS.ph = document.createElement('div');
    FS.ph.style.display = 'none';
    node.parentNode.insertBefore(FS.ph, node);
    $('#fsFit').appendChild(node);
    $('#fsTitle').textContent = title || '악보';
    $('#fsSub').textContent = sub || '';
    $('#fs').classList.add('on');
    document.body.classList.add('fs-lock');
    FS.on = true; FS.hide = false;
    try { if (window.AndroidFullscreen) AndroidFullscreen.setFullscreen(true); } catch (e) { }
    fsLayout();
    syncFs();
  }
  function fsClose() {
    if (!FS.on) return;
    var node = FS.node;
    if (node) node.classList.remove('fs-host');
    if (FS.ph && FS.ph.parentNode) { FS.ph.parentNode.insertBefore(node, FS.ph); FS.ph.parentNode.removeChild(FS.ph); }
    FS.ph = null; FS.node = null;
    $('#fs').classList.remove('on'); $('#fs').classList.remove('hidebar');
    document.body.classList.remove('fs-lock');
    FS.on = false;
    try { if (window.AndroidFullscreen) AndroidFullscreen.setFullscreen(false); } catch (e) { }
    var box = $('#scoreBox'); if (box) { box.style.transform = ''; box.classList.remove('fs-host'); }
  }
  function fsLayout() {
    var stage = $('#fsStage'), fit = $('#fsFit');
    if (!stage || !fit) return;
    var top = $('#fs .ftop'), bot = $('#fs .fbot');
    var topH = top ? top.offsetHeight : 0, botH = bot ? bot.offsetHeight : 0;
    var sw = stage.clientWidth, sh = stage.clientHeight;
    var availH = Math.max(140, sh - topH - botH - 18);
    var W = FS.w || 1, H = FS.h || 1;
    var sContain = Math.min(sw / W, availH / H);
    var s = sContain;
    if (FS.kind === 'img') s = Math.min(1.6, sw / W);
    else if (sw < sh && sContain < 0.62) s = 0.62;   /* 세로에서는 읽을 수 있는 크기로, 가로로 넘겨 보기 */
    s = Math.min(s, 3.0);
    var fw = W * s, fh = H * s;
    fit.style.transform = 'scale(' + s + ')';
    fit.style.width = W + 'px';
    fit.style.marginLeft = Math.max(0, (sw - fw) / 2) + 'px';
    fit.style.marginTop = (topH + Math.max(8, (availH - fh) / 2)) + 'px';
    stage.style.paddingBottom = botH + 'px';
    FS.scale = s;
  }
  function syncFs() {
    var fsyr = $('#fsSyncR'); if (fsyr && +fsyr.value !== (P.syncMs || 0)) fsyr.value = P.syncMs || 0;
    var fsv = $('#fsSyncV'); if (fsv) fsv.textContent = (P.syncMs || 0) + 'ms';
    var b = $('#fsPlay'); if (b) b.textContent = P.playing ? '⏸ 일시정지' : '▶ 재생';
    var sp = $('#fsSpd'); if (sp) sp.textContent = P.speed + '%';
    var br = $('#fsBar'); if (br) br.textContent = barLabel(P.piece, P.curBeat);
    var mt = $('#fsMetro'); if (mt) mt.classList.toggle('on', P.metro);
    var tn = $('#fsTone'); if (tn) tn.classList.toggle('on', P.tone);
    var fv = $('#fsVoice'); if (fv) fv.textContent = P.voice === 'bell' ? '🔔 벨' : '🪈 플루트';
  }
  function wireFs() {
    $('#fsClose').onclick = fsClose;
    var fsyr = $('#fsSyncR');
    if (fsyr) { fsyr.value = P.syncMs || 0; fsyr.oninput = function () { setSync(this.value); }; }
    var fsv = $('#fsSyncV'); if (fsv) fsv.textContent = (P.syncMs || 0) + 'ms';
    $('#fsPlay').onclick = function () {
      if (P.playing) { P.paused = true; P.pauseBeat = P.curBeat; stopPlay(); this.textContent = '▶ 이어서'; return; }
      playPiece(P.paused && P.pauseBeat != null ? barOfBeat(P.piece, P.pauseBeat) : soundStartBar(P.piece));
    };
    $('#fsStop').onclick = function () { stopPlay(); P.curBeat = 0; syncFs(); };
    $('#fsMinus').onclick = function () { P.speed = Math.max(40, P.speed - 5); syncBar(); syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#fsPlus').onclick = function () { P.speed = Math.min(140, P.speed + 5); syncBar(); syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#fsMetro').onclick = function () { P.metro = !P.metro; syncBar(); syncFs(); if (P.playing) playPiece(barOfBeat(P.piece, P.curBeat)); };
    $('#fsTone').onclick = function () { P.tone = !P.tone; syncBar(); syncFs(); };
    var fv = $('#fsVoice'); if (fv) fv.onclick = function () { setVoice(P.voice === 'bell' ? 'flute' : 'bell', P.playing); };
    $('#fsPrevBar').onclick = function () { jumpBar(-1); };
    $('#fsNextBar').onclick = function () { jumpBar(1); };
    $('#fsStage').onclick = function (ev) {
      if (ev.target.closest('.fbar')) return;
      FS.hide = !FS.hide;
      $('#fs').classList.toggle('hidebar', FS.hide);
    };
    window.addEventListener('resize', function () { if (FS.on) fsLayout(); });
  }
  function jumpBar(d) {
    var pc = P.piece; if (!pc) return;
    var cur = barOfBeat(pc, P.curBeat);
    var n = clamp(cur + d, 0, pc.barInfo.length - 1);
    P.curBeat = pc.barInfo[n].start;
    if (P.playing) playPiece(n); else { paintCursor(pc, P.curBeat); syncFs(); syncBar(); }
  }
  window.HTFS = {
    close: fsClose,
    state: function () { return { on: FS.on, scale: FS.scale || 1, w: FS.w, h: FS.h }; }
  };
  Object.defineProperty(window.HTFS, 'on', { get: function () { return FS.on; } });

  /* ================= 메트로놈 ================= */
  var MET = {
    on: false, bpm: +(LS('mbpm') || 80), num: 4, den: 4, sub: 1, acc: true,
    swing: I.id === 'sax', vol: 0.6, beat: -1, t0: 0, next: 0, timer: null, taps: [], flash: 0, started: 0
  };
  function metSecBeat() { return 60 / MET.bpm / 1; }
  function metStart() {
    MET.want = true;
    if (MET.starting) return;
    MET.starting = true;
    whenAudioReady(function () {
      MET.starting = false;
      if (!MET.want || !AC) return;
      MET.on = true; MET.beat = -1; MET.next = 0;
      MET.t0 = safeStart(AC, 0.18); MET.started = performance.now();
      clearInterval(MET.timer);
      MET.timer = setInterval(metSchedule, 25);
      metSchedule();                 /* 첫 박을 타이머(25ms) 뒤로 미루지 않고 바로 예약 */
      metMaybeLog();
      renderMetro();
    });
  }
  function metStop() {
    MET.want = false; MET.starting = false;
    MET.on = false;
    clearInterval(MET.timer); MET.timer = null;
    MET.beat = -1;
    if (MET.started && (performance.now() - MET.started) > 30000) {
      S.log.push({ when: new Date().toLocaleString('ko-KR'), what: '메트로놈 연습', min: Math.round((performance.now() - MET.started) / 6000) / 10, bpm: MET.bpm });
      saveLog();
    }
    MET.started = 0;
    renderMetro();
  }
  function metMaybeLog() { MET.started = performance.now(); }
  function metSchedule() {
    if (!MET.on) return;
    var sb = metSecBeat();
    var ahead = AC.currentTime + 0.32;
    while (MET.t0 + MET.next * sb < ahead) {
      var t = MET.t0 + MET.next * sb;
      var idx = MET.next;
      /* 스윙 필: 8분음표 나누기에서 뒷박을 1/6박 늦춘다(길게-짧게 2:1) */
      if (MET.swing && MET.sub === 2 && idx % 2 === 1) t += sb / 6;
      var isMain = (MET.sub === 1) || (idx % MET.sub === 0);
      var beatInBar = Math.floor(idx / MET.sub) % MET.num;
      var acc = MET.acc && beatInBar === 0 && isMain;
      if (t >= AC.currentTime - 0.02) clickAt(Math.max(t, AC.currentTime + 0.004), acc, MET.vol * (isMain ? 1 : 0.55));
      (function (i, tt, main, b) {
        var delay = Math.max(0, (tt - AC.currentTime) * 1000);
        setTimeout(function () {
          if (!MET.on) return;
          MET.beat = b;
          var dots = $$('#metDots .beat');
          dots.forEach(function (d, k) {
            d.classList.toggle('on', k === b);
            d.classList.toggle('acc', k === 0 && MET.acc);
          });
        }, delay);
      })(idx, t, isMain, beatInBar);
      MET.next++;
    }
  }
  function metTap() {
    var now = performance.now();
    MET.taps = MET.taps.filter(function (t) { return now - t < 3000; });
    MET.taps.push(now);
    if (MET.taps.length >= 2) {
      var n = MET.taps.length - 1;
      var dt = (MET.taps[n] - MET.taps[0]) / n;
      if (dt > 250 && dt < 1500) {
        MET.bpm = Math.round(60 / (dt / 1000));
        LS('mbpm', String(MET.bpm));
        if (MET.on) metRestart(); else renderMetro();
      }
    }
  }
  function metRestart() {
    if (MET.on || MET.starting) metStop();
    metStart();
  }

  function renderMetro() {
    var el = $('#sec-metro');
    if (!el) return;
    var dots = '';
    for (var i = 0; i < MET.num; i++) dots += '<div class="beat' + (i === 0 && MET.acc ? ' acc' : '') + '"></div>';
    var items = [
      {
        t: '메트로놈', s: '빠르기 · 박자 · 소리', k: '메트로놈 박자 빠르기 BPM 탭',
        h: '<div class="card"><div class="metro-bpm" id="metBpm">' + MET.bpm + '<small> BPM</small></div>' +
          '<div id="metDots" class="beats">' + dots + '</div>' +
          '<div class="row" style="justify-content:center;margin-top:8px">' +
          '<button class="btn ghost sm" data-bpm="-10">−10</button><button class="btn ghost sm" data-bpm="-1">−1</button>' +
          '<button class="btn ghost sm" data-bpm="1">+1</button><button class="btn ghost sm" data-bpm="10">+10</button></div>' +
          '<input type="range" id="metRange" min="40" max="240" value="' + MET.bpm + '" style="margin-top:10px">' +
          '<div class="row" style="margin-top:6px"><span class="mute small">박자</span><select id="metTs" style="width:auto">' +
          ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'].map(function (t) { return '<option' + (t === MET.num + '/' + MET.den ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
          '<span class="mute small">나누기</span>' +
          '<button class="chip' + (MET.sub === 1 ? ' on' : '') + '" data-sub="1">♩</button>' +
          '<button class="chip' + (MET.sub === 2 ? ' on' : '') + '" data-sub="2">♪</button>' +
          '<button class="chip' + (MET.sub === 3 ? ' on' : '') + '" data-sub="3">3연음</button></div>' +
          '<div class="row" style="margin-top:6px"><button class="chip' + (MET.acc ? ' on' : '') + '" id="metAcc">첫 박 강세</button>' +
          (I.id === 'sax' ? '<button class="chip' + (MET.swing ? ' on' : '') + '" id="metSwing">리듬: ' + (MET.swing ? '스윙' : '스트레이트') + '</button>' : '') +
          '<span class="mute small">소리 크기</span><input type="range" id="metVol" min="0" max="1" step=".05" value="' + MET.vol + '" style="flex:1"></div>' +
          '<div class="row" style="margin-top:10px"><button class="btn big" id="metGo">' + (MET.on ? '■ 멈추기' : '▶ 시작') + '</button></div>' +
          '<button class="tap" id="metTap">TAP — 박에 맞춰 누르면 빠르기를 재어 줍니다</button>' +
          '<div class="mute small" style="margin-top:6px">' + (I.id === 'sax' ? '스윙 필은 8분음표를 길게-짧게(2:1)로 바꿔 칩니다.' : '♪로 두면 8분음표를 함께 짚어 줍니다. 텅잉 연습에 좋아요.') + '</div></div>'
      },
      {
        t: '메트로놈 연습 아이디어', s: '60부터, 틀리면 10% 느리게', k: '연습 아이디어 속도 올리기',
        h: '<div class="card"><h3>메트로놈 연습 아이디어</h3><ol class="steps">' +
          '<li>한 마디 4박을 크게 세며 입으로 먼저 읽기.</li>' +
          '<li>♩=60에서 시작, 틀리지 않으면 4씩 올리기.</li>' +
          '<li>어려운 부분만 구간 반복(연습곡 화면에서 마디 번호를 두 번 누름).</li>' +
          '<li>메트로놈을 끄고 한 번 더 — 속도가 유지되는지 확인.</li>' +
          '</ol></div>'
      }
    ];
    /* 메트로놈은 도구라 목차를 거치지 않고 1장(메트로놈)부터 연다 — 슬림 바에서 목차·2장으로 갈 수 있다 */
    Pager.mount(el, 'metro', {
      title: '메트로놈',
      intro: '박자와 빠르기를 정해 연습하세요. 틀리지 않는 속도보다 10% 느리게 시작하는 것이 좋아요.',
      items: items,
      start: 'page',
      meta: '전체 ' + items.length + '장',
      after: function () { wireMetro(); }
    });
  }

  function wireMetro() {
    $$('#sec-metro [data-bpm]').forEach(function (b) {
      b.onclick = function () {
        MET.bpm = clamp(MET.bpm + (+b.dataset.bpm), 40, 240);
        LS('mbpm', String(MET.bpm));
        if (MET.on) metRestart(); else renderMetro();
      };
    });
    var rng = $('#metRange');
    if (rng) rng.oninput = function () { MET.bpm = +this.value; LS('mbpm', String(MET.bpm)); if (MET.on) metRestart(); else renderMetro(); };
    var ts = $('#metTs');
    if (ts) ts.onchange = function () { var a = this.value.split('/'); MET.num = +a[0]; MET.den = +a[1]; if (MET.on) metRestart(); else renderMetro(); };
    $$('#sec-metro [data-sub]').forEach(function (b) {
      b.onclick = function () { MET.sub = +b.dataset.sub; if (MET.on) metRestart(); else renderMetro(); };
    });
    var acc = $('#metAcc'); if (acc) acc.onclick = function () { MET.acc = !MET.acc; if (MET.on) metRestart(); else renderMetro(); };
    var sw = $('#metSwing'); if (sw) sw.onclick = function () { MET.swing = !MET.swing; renderMetro(); };
    var vol = $('#metVol'); if (vol) vol.oninput = function () { MET.vol = +this.value; };
    var go = $('#metGo'); if (go) go.onclick = function () { MET.on ? metStop() : metStart(); };
    var tap = $('#metTap'); if (tap) tap.onclick = metTap;
    if (MET.on) { clearInterval(MET.timer); MET.timer = setInterval(metSchedule, 25); }
  }

  /* ================= 내 악보 · OMR ================= */
  /* 1.1.9: 음가(속빈/속찬 머리·기둥·빔·꼬리·점)·쉼표까지 읽도록 분석기가 바뀌었다.
     1.1.10: 마디 음가를 표준 박자 격자(0.25·0.5·0.75·1·1.5·2·3·4박) 안에서만 맞추고, 실제로 검출된
     쉼표만 쉼표로 두며, 쉼표 없이 비어 있는 자리는 앞 음의 지속 음가로 늘린다(긴 음이 끊기지 않게).
     이전 버전에서 저장된 악보(omrV<120)는 열 때 그림에서 자동으로 다시 분석한다. */
  var OMR_VER = 128;   /* 1.1.19 — 6/8 박자 인식·전파, 거짓 마디선/박자표/쉼표 차단, 붙은 16분 빔, 임시표(♮), 다성부 멜로디 추출 */
  var sheetSeq = 0;
  /* ================= 1.1.9 — AI 정밀 악보 인식(Gemini) · MusicXML · MIDI =================
     · Gemini 키는 사용자 개인 무료 키를 설정 화면에서 받아 이 기기의 localStorage(ht.geminiKey)에만 둔다.
       앱 코드에는 어떤 키도 하드코딩하지 않는다.
     · 키가 있으면 그림·PDF 악보를 가져올 때 Gemini Vision 으로 박자·음높이·음가(정확한 beats)를 읽어
       오프라인 OMR 결과를 대체한다(음 길이·쉼표 100% 보정). 키가 없거나 실패하면 오프라인 OMR 을 그대로 쓴다.
     · MusicXML(.xml·.musicxml·.mxl)과 MIDI(.mid·.midi)는 키 없이 바로 읽어 100% 정확한 연주를 만든다. */
  var GEM_MODEL = 'gemini-2.5-flash';
  function geminiKey() { return (LS('geminiKey') || '').trim(); }
  var GEM_PROMPT = [
    'You are an expert music engraver and OMR engine.',
    'Transcribe the attached printed music score image into STRICT JSON (no prose, no markdown).',
    'Rules:',
    '- Read every system (staff line) from top to bottom, every bar left to right, SKIPPING piano grand-staff lower (bass/accompaniment) staves: if two staves are joined by a brace or barlines (grand staff), read ONLY the upper treble staff melody.',
    '- Pitch: MIDI note number of the SOUNDING pitch (C4 = 60) after applying the printed key signature and any local accidental. Treble clef unless another clef is printed on the melody staff.',
    '- keySignature: read the printed key signature at the start of each system. Report keyFlats (0-7), keySharps (0-7), keyName (e.g. "Eb major", "Ab major", "E minor"), and keySignature:{"flats":N,"sharps":M,"name":"..."} at top level.',
    '- Apply key signature accidentals to every note of that letter name (e.g. 3 flats = Bb, Eb, Ab; 4 flats = Bb, Eb, Ab, Db; 1 sharp = F#), plus local sharps/flats/naturals near a notehead.',
    '- Time signature: read numerator/denominator from the printed time signature (support 2/4, 3/4, 4/4, 6/8, 9/8, 12/8). For 6/8 the bar length is 3 quarter-note beats (six eighth notes).',
    '- Duration in quarter-note beats: whole=4, half=2, quarter=1, eighth=0.5, sixteenth=0.25, thirty-second=0.125.',
    '  Dotted notes multiply by 1.5 (dotted half=3, dotted quarter=1.5, dotted eighth=0.75).',
    '- LONG NOTES: read the notehead fill, stem and dot carefully — hollow notehead with stem = half note (2 beats),',
    '  hollow without stem = whole note (4 beats), hollow with dot = dotted half (3 beats), filled with dot = dotted quarter (1.5 beats).',
    '  A long note must keep its FULL sustained duration; the blank space after it belongs to that sustained note.',
    '- TIES: merge tied notes into ONE event whose dur is the summed sustained duration (e.g. quarter tied to quarter = 2 beats,',
    '  half tied to half = 4 beats, also across barlines). Never return tied notes as separate short notes. Distinguish ties from slurs.',
    '- LEADING RESTS: include every printed rest at the start of a bar (eighth/sixteenth/quarter/dotted rests) as rest:true events with their own dur and x. The first note after a leading rest must start at the cumulative rest duration, NOT at beat 0.',
    '- STRICT NOTE vs REST: output rest:true ONLY where a rest symbol is actually printed. NEVER insert a rest just because there is empty space after a long note.',
    '- MULTI-MEASURE RESTS: a long thick horizontal bar with a number above (e.g. "8", "3") is a multi-measure rest, NOT notes. Return one bar with "multiMeasureRest":N (N = printed number), no events. Do not transcribe the number as notes.',
    '- IGNORE all text and non-note symbols: title, composer/credit lines, chord symbols (Cmaj7, Bbm7/Ab, Eb7, F/C, Bb(add2), etc.), Korean/other lyrics, measure numbers (9, 13, 17...), repeat dots/barlines (|: :|), 1st/2nd endings brackets, segno, coda and D.S. al Coda text. Never output them as notes.',
    '- Repeat signs/dots and bar numbers are NOT notes. Do not misread a page border/frame as staff or barline.',
    '- Determine durations from the actual notation: hollow vs filled note heads, stems, beams (1 beam = eighth, 2 beams = sixteenth),',
    '  flags, dots and printed rests. Do not guess from horizontal spacing alone.',
    '- Every complete bar must sum to exactly num*4/den beats (e.g. 4/4 = 4 beats, 6/8 = 3 beats) and every note onset must land on a standard',
    '  beat subdivision (0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4 beats). Rests are events with rest:true and their own dur; include every printed rest.',
    '- If several notes sound at the same moment (a real chord), give the highest note for the melody and list the others in m2 (optional).',
    '- x: horizontal position of the notehead (or rest) center as a fraction of the WHOLE image width, 0=left edge, 1=right edge.',
    '- sys: 1-based system (staff line) index.',
    '- num/den: time signature (beats / beat-type) of that bar. pickup=true for an incomplete first pickup bar.',
    '- tempo: printed tempo marking as BPM number (e.g. ♩ = 68 -> 68, ♩=120 -> 120), otherwise null. Also put the same value in bpm.',
    '- keyFlats/keySharps/keySignature: fields describing the printed key signature.',
    'Output JSON shape: {"title":string|null,"composer":string|null,"tempo":number|null,"bpm":number|null,',
    ' "num":4,"den":4,"keyFlats":0,"keySharps":0,"keySignature":{"flats":0,"sharps":0,"name":"C major"},',
    ' "bars":[{"sys":1,"num":4,"den":4,"pickup":false,"multiMeasureRest":0,',
    '   "events":[{"m":60,"dur":1,"rest":false,"x":0.12}]}]}'
  ].join('\n');

  /* Gemini 응답 JSON → 앱 내부 구조({bpm, num, den, bars:[{sys, pickup, events:[{m,dur,rest,x}]}]}) 로 다듬는다 */
  function geminiNormalize(obj, sh) {
    if (!obj || typeof obj !== 'object') return null;
    var barsIn = obj.bars || obj.measures || obj.systems;
    if (Array.isArray(barsIn) && barsIn.length && barsIn[0] && Array.isArray(barsIn[0].bars)) {
      var flat = []; barsIn.forEach(function (sy) { (sy.bars || []).forEach(function (b) { b = b || {}; if (b.sys == null) b.sys = sy.sys != null ? sy.sys : (sy.index != null ? sy.index : 0); flat.push(b); }); });
      barsIn = flat;
    }
    if (!Array.isArray(barsIn) || !barsIn.length) return null;
    var num = Math.round(+obj.num || +obj.beats || 4) || 4, den = Math.round(+obj.den || +obj.beatType || 4) || 4;
    var bars = [];
    barsIn.forEach(function (b, bi) {
      if (!b) return;
      var ev0 = b.events || b.notes || b.items || [];
      var evs = [];
      ev0.forEach(function (e) {
        if (!e) return;
        var m = (e.m != null) ? +e.m : (e.midi != null ? +e.midi : (e.pitch != null ? +e.pitch : null));
        var rest = !!e.rest || m == null || !(m >= 12 && m <= 112);
        var d = +(e.dur != null ? e.dur : (e.d != null ? e.d : (e.beats != null ? e.beats : (e.beat != null ? e.beat : 1))));
        if (!(d > 0)) d = 1;
        var xr = (typeof e.x === 'number') ? e.x : (typeof e.xNorm === 'number' ? e.xNorm : (typeof e.xn === 'number' ? e.xn : null));
        evs.push({ m: rest ? null : Math.round(m), dur: d, rest: rest, x: xr });
      });
      var tot = 0; evs.forEach(function (e) { tot += e.dur; });
      /* x(0~1, 그림 전체 가로 비율)가 없으면 그 마디 구간 안에 박자 비율로 고르게 놓는다 */
      var x0 = 0.05, x1 = 0.95;
      if (sh && sh.bars && sh.bars[bi] && sh.bars[bi].x0 != null) { x0 = clamp(sh.bars[bi].x0, 0.01, 0.97); x1 = clamp(sh.bars[bi].x1, x0 + 0.02, 0.99); }
      var acc = 0;
      evs.forEach(function (e) {
        if (!(typeof e.x === 'number' && e.x >= -0.01 && e.x <= 1.01)) e.x = tot > 0 ? (x0 + (x1 - x0) * (acc + e.dur * 0.5) / tot) : ((x0 + x1) / 2);
        e.x = clamp(e.x, 0.01, 0.99);
        acc += e.dur;
      });
      bars.push({ sys: b.sys != null ? b.sys : (b.system != null ? b.system : 0), num: Math.round(+b.num || num) || num, den: Math.round(+b.den || den) || den,
        pickup: !!b.pickup, events: evs,
        multiMeasureRest: Math.max(0, Math.round(+(b.multiMeasureRest != null ? b.multiMeasureRest : (b.multiRest != null ? b.multiRest : 0)) || 0)) });
    });
    if (!bars.length) return null;
    var w = obj.warn || obj.note || '';
    function tempoNum(v) {
      if (typeof v === 'number' && isFinite(v) && v > 0) return Math.round(v);
      if (typeof v === 'string') { var tm = v.match(/(\d{2,3})/); if (tm) return +tm[1]; }
      if (v && typeof v === 'object') return tempoNum(v.bpm != null ? v.bpm : v.value);
      return 0;
    }
    var bpmN = tempoNum(obj.tempo) || tempoNum(obj.bpm) || 0;
    var kf = 0, ks = 0, ksig = obj.keySignature || {};
    if (ksig && typeof ksig === 'object') { kf = Math.round(+ksig.flats || 0) || 0; ks = Math.round(+ksig.sharps || 0) || 0; }
    if (obj.keyFlats != null) kf = Math.round(+obj.keyFlats || 0) || 0;
    if (obj.keySharps != null) ks = Math.round(+obj.keySharps || 0) || 0;
    kf = Math.max(0, Math.min(7, kf)); ks = Math.max(0, Math.min(7, ks));
    if (kf && ks) { if (kf >= ks) ks = 0; else kf = 0; }
    bars.forEach(function (b) {
      var mr = b.multiMeasureRest != null ? +b.multiMeasureRest : (b.multiRest != null ? +b.multiRest : 0);
      if (mr > 1) { b.multiMeasureRest = Math.round(mr); if (!b.events.length) b.events = []; }
    });
    return { bpm: bpmN, tempo: bpmN, title: (typeof obj.title === 'string' ? obj.title : ''), composer: (typeof obj.composer === 'string' ? obj.composer : ''),
      num: num, den: den, keyFlats: kf, keySharps: ks, bars: bars, warn: typeof w === 'string' ? w : '' };
  }

  /* 그림(sh.image)을 Gemini Vision 으로 읽는다. 성공하면 sh.ai 를 채우고 화면을 다시 연다. */
  function geminiReadSheet(sh, onDone) {
    var key = geminiKey();
    if (!sh || !sh.image) { onDone && onDone(false); return; }
    if (!key) { sh.aiErr = 'Gemini 키 없음'; onDone && onDone(false); return; }
    var m = /^data:image\/[a-z]+;base64,(.+)$/i.exec(sh.image);
    var b64 = m ? m[1] : '';
    if (!b64) { onDone && onDone(false); return; }
    sh.aiBusy = true; sh.aiErr = null;
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(GEM_MODEL) + ':generateContent?key=' + encodeURIComponent(key);
    var body = {
      contents: [{ role: 'user', parts: [{ text: GEM_PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json', maxOutputTokens: 8192 }
    };
    function finish(ok, err) {
      sh.aiBusy = false;
      if (ok) sh.aiErr = null; else sh.aiErr = err || 'AI 인식 실패';
      persistSheets();
      if (S.sec === 'mine') renderMine();
      if (P.piece && P.piece.id === sh.id) { try { openSheet(sh); } catch (e) { } }
      onDone && onDone(ok);
    }
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { } return { ok: r.ok, status: r.status, j: j, t: t }; }); })
      .then(function (res) {
        if (!res.ok) {
          var em = (res.j && res.j.error && res.j.error.message) ? res.j.error.message : ('HTTP ' + res.status);
          throw new Error(em);
        }
        var cand = (res.j && res.j.candidates && res.j.candidates[0]) || {};
        var parts = (cand.content && cand.content.parts) || [];
        var out = parts.map(function (p) { return p.text || ''; }).join('').trim();
        out = out.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
        var i0 = out.indexOf('{'), i1 = out.lastIndexOf('}');
        if (i0 >= 0 && i1 > i0) out = out.slice(i0, i1 + 1);
        var obj = JSON.parse(out);
        var ai = geminiNormalize(obj, sh);
        if (!ai) throw new Error('악보 구조를 읽지 못했어요');
        sh.ai = ai; sh.src = 'gemini'; sh.aiAt = Date.now();
        sh.tempo = ai.bpm || ai.tempo || sh.tempo || 80;
        if (ai.num) sh.num = ai.num; if (ai.den) sh.den = ai.den;
        sh.keyFlats = ai.keyFlats || 0; sh.keySharps = ai.keySharps || 0;
        if (ai.title && ai.title.trim()) sh.name = ai.title.trim();
        finish(true);
      })
      .catch(function (e) {
        var msg = String((e && e.message) || e || '').slice(0, 120);
        finish(false, msg);
      });
  }

  /* ---------- MusicXML 파서 ---------- */
  var XML_STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function parseMusicXML(txt) {
    var doc = new DOMParser().parseFromString(txt, 'application/xml');
    if (!doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return null;
    function kids(el, tag) { return Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1 && (!tag || n.tagName === tag || (n.localName || '') === tag); }); }
    function one(el, tag) { var k = kids(el, tag); return k.length ? k[0] : null; }
    function txtOf(el, tag) { var k = one(el, tag); return k ? (k.textContent || '').trim() : ''; }
    var wt = doc.getElementsByTagName('work-title'), mv = doc.getElementsByTagName('movement-title');
    var title = ((wt[0] && wt[0].textContent) || (mv[0] && mv[0].textContent) || '').trim();
    var parts = doc.getElementsByTagName('part');
    var bpm = 0, num = 4, den = 4, key = 0;
    var bars = [];
    for (var pi = 0; pi < parts.length; pi++) {
      var measures = kids(parts[pi], 'measure');
      if (!measures.length) continue;
      var dv = 1, cnum = num, cden = den, ckey = key, curBpm = 0;
      var out = [];
      for (var mi = 0; mi < measures.length; mi++) {
        var ms = measures[mi];
        var evsRaw = [], pos = 0, maxEnd = 0, any = false;
        var ch = kids(ms, null);
        for (var ci = 0; ci < ch.length; ci++) {
          var el = ch[ci], tg = el.tagName || el.localName;
          if (tg === 'attributes') {
            var dvs = txtOf(el, 'divisions'); if (dvs) dv = +dvs || dv;
            var tm = one(el, 'time');
            if (tm) { var bts = txtOf(tm, 'beats'), bty = txtOf(tm, 'beat-type'); if (bts) cnum = +bts || cnum; if (bty) cden = +bty || cden; }
            var kf = txtOf(el, 'fifths'); if (kf && !key) ckey = +kf || 0;
          } else if (tg === 'direction') {
            var snd = el.getElementsByTagName('sound'); if (snd.length && +snd[0].getAttribute('tempo') > 0) curBpm = Math.round(+snd[0].getAttribute('tempo'));
          } else if (tg === 'sound' && +el.getAttribute('tempo') > 0) {
            curBpm = Math.round(+el.getAttribute('tempo'));
          } else if (tg === 'backup') {
            pos -= (+txtOf(el, 'duration') || 0) / dv; if (pos < 0) pos = 0;
          } else if (tg === 'forward') {
            pos += (+txtOf(el, 'duration') || 0) / dv;
          } else if (tg === 'note') {
            if (one(el, 'grace')) continue;
            var rest = !!one(el, 'rest'), chord = !!one(el, 'chord');
            var dur = (+txtOf(el, 'duration') || 0) / dv; if (!(dur > 0)) dur = 1;
            var midi = null;
            var pitch = one(el, 'pitch');
            if (pitch) {
              var st = txtOf(pitch, 'step').toUpperCase(), alt = +txtOf(pitch, 'alter') || 0, oc = +txtOf(pitch, 'octave') || 4;
              if (XML_STEP[st] != null) midi = 12 * (oc + 1) + XML_STEP[st] + Math.round(alt);
            }
            var tieS = false, tieE = false;
            kids(el, 'tie').forEach(function (t) { var ty = t.getAttribute('type'); if (ty === 'start') tieS = true; if (ty === 'stop') tieE = true; });
            var on = chord && evsRaw.length ? evsRaw[evsRaw.length - 1].pos : pos;
            if (!chord) pos += dur;
            if (pos > maxEnd) maxEnd = pos;
            var voice = txtOf(el, 'voice') || '1';
            evsRaw.push({ pos: on, dur: dur, midi: rest ? null : midi, rest: rest, voice: voice, tieS: tieS, tieE: tieE });
            any = true;
          }
        }
        var bq = cnum * 4 / cden;
        var len = Math.max(maxEnd, 0);
        var pickup = (mi === 0 && len > 0 && len < bq - 1e-6);
        if (!pickup && len < bq - 1e-6) len = bq;
        if (!curBpm && bpm === 0) { /* put tempo from first direction */ }
        if (curBpm && !bpm) bpm = curBpm;
        num = cnum; den = cden; key = ckey;
        /* 맨 처음 보이스(대개 1)만 사용해 다성부 중복을 막는다 */
        var voices = {}; evsRaw.forEach(function (e) { voices[e.voice] = (voices[e.voice] || 0) + 1; });
        var mainV = null, bestC = -1; Object.keys(voices).forEach(function (v) { if (voices[v] > bestC) { bestC = voices[v]; mainV = v; } });
        var mine = evsRaw.filter(function (e) { return e.voice === mainV || evsRaw.every(function (x) { return x.voice !== mainV; }); });
        /* 같은 시각의 화음 → 가장 높은 음(플루트 멜로디), 쉼표는 그 시각에 음이 있을 때만 뺀다 */
        var byOn = {};
        mine.forEach(function (e) {
          var k = Math.round(e.pos * 48);
          var g = byOn[k] || (byOn[k] = { pos: e.pos, notes: [], dur: 0, tieS: false, tieE: false, rest: false });
          if (e.rest) g.rest = true;
          else g.notes.push(e);
          if (e.dur > g.dur) g.dur = e.dur;
          if (e.tieS) g.tieS = true; if (e.tieE) g.tieE = true;
        });
        var ons = Object.keys(byOn).map(Number).sort(function (a, b) { return a - b; });
        var bar = [], cur = 0;
        ons.forEach(function (k, idx) {
          var g = byOn[k];
          if (g.pos > cur + 0.02) { bar.push({ m: 0, d: +(g.pos - cur).toFixed(4), rest: true }); cur = g.pos; }
          g.notes.sort(function (a, b) { return b.midi - a.midi; });
          if (!g.notes.length) { bar.push({ m: 0, d: +g.dur.toFixed(4), rest: true }); cur += g.dur; return; }
          var top = g.notes[0];
          if (top.tieE && bar.length && !bar[bar.length - 1].rest && bar[bar.length - 1].m === top.midi) { bar[bar.length - 1].d = +(bar[bar.length - 1].d + top.dur).toFixed(4); cur += top.dur; return; }
          bar.push({ m: top.midi, d: +top.dur.toFixed(4), tieS: top.tieS || undefined });
          cur += top.dur;
        });
        if (cur < len - 0.02) bar.push({ m: 0, d: +(len - cur).toFixed(4), rest: true });
        /* 마지막 음의 tieS → 다음 마디 첫 같은 음과 합치기 위해 표시만 남긴다(위 tieE 처리에서 합쳐짐) */
        bar.forEach(function (e) { delete e.tieS; });
        out.push({ ev: bar, num: cnum, den: cden, pickup: pickup });
        if (!any && !bar.length) { /* 빈 마디 */ out[out.length - 1].ev = [{ m: 0, d: bq, rest: true }]; }
      }
      if (out.length) { bars = out; break; }
    }
    if (!bars.length) return null;
    var hasNote = bars.some(function (b) { return b.ev.some(function (e) { return !e.rest; }); });
    if (!hasNote) return null;
    return { title: title || '', bpm: bpm || 0, num: num, den: den, key: key, bars: bars.map(function (b) { return b.ev; }) };
  }

  /* ---------- MIDI(SMF) 파서 ---------- */
  function parseMidi(buf) {
    var dv = new DataView(buf);
    if (buf.byteLength < 14 || dv.getUint32(0) !== 0x4d546864) return null;
    function vlq(p) { var v = 0, b; for (var i = 0; i < 4; i++) { b = dv.getUint8(p); p++; v = (v << 7) | (b & 0x7f); if (!(b & 0x80)) break; } return { v: v, p: p }; }
    var hlen = dv.getUint32(4), ntracks = dv.getUint16(10), div = dv.getUint16(12);
    if (!(div > 0) || (div & 0x8000)) div = 480;
    var p = 8 + hlen, notes = [], metas = [], title = '';
    for (var t = 0; t < ntracks && p + 8 <= buf.byteLength; t++) {
      if (dv.getUint32(p) !== 0x4d54726b) break;
      var tlen = dv.getUint32(p + 4); p += 8; var tend = Math.min(buf.byteLength, p + tlen);
      var tick = 0, run = 0, open = {};
      while (p < tend) {
        var q = vlq(p); tick += q.v; p = q.p;
        if (p >= tend) break;
        var st = dv.getUint8(p);
        if (st & 0x80) { run = st; p++; } else st = run;
        if (st === 0xff) {
          var mt = dv.getUint8(p++), q2 = vlq(p); p = q2.p; var ml = q2.v;
          if (mt === 0x51 && ml === 3) metas.push({ tick: tick, tempo: (dv.getUint8(p) << 16) | (dv.getUint8(p + 1) << 8) | dv.getUint8(p + 2) });
          else if (mt === 0x58 && ml >= 2) metas.push({ tick: tick, num: dv.getUint8(p), den: Math.pow(2, dv.getUint8(p + 1)) });
          else if (mt === 0x03 && ml > 0 && !title) { var s = ''; for (var k = 0; k < ml && k < 80; k++) s += String.fromCharCode(dv.getUint8(p + k)); title = s.trim(); }
          p += ml;
          if (mt === 0x2f) break;
          continue;
        }
        if (st === 0xf0 || st === 0xf7) { var q3 = vlq(p); p = q3.p + q3.v; continue; }
        var hi = st & 0xf0, chn = st & 0x0f;
        var d1 = dv.getUint8(p++); var d2 = 0;
        if (hi !== 0xc0 && hi !== 0xd0) d2 = dv.getUint8(p++);
        if (hi === 0x90 && d2 > 0) { open[chn + ':' + d1] = tick; }
        else if ((hi === 0x80 || (hi === 0x90 && d2 === 0))) { var kk = chn + ':' + d1; if (open[kk] != null) { notes.push({ tick: open[kk], dur: Math.max(1, tick - open[kk]), midi: d1 }); delete open[kk]; } }
      }
      p = tend;
    }
    if (!notes.length) return null;
    notes.sort(function (a, b) { return a.tick - b.tick || b.midi - a.midi; });
    metas.sort(function (a, b) { return a.tick - b.tick; });
    var totalQ = 0; notes.forEach(function (n) { if ((n.tick + n.dur) / div > totalQ) totalQ = (n.tick + n.dur) / div; });
    /* 시간 서명 변화에 따라 마디 경계를 만든다 */
    var tss = metas.filter(function (m) { return m.num; }).map(function (m) { return { q: m.tick / div, num: m.num, den: m.den }; });
    if (!tss.length || tss[0].q > 1e-6) tss.unshift({ q: 0, num: 4, den: 4 });
    var bpmM = metas.filter(function (m) { return m.tempo; });
    var bpm = bpmM.length ? Math.round(60e6 / bpmM[0].tempo) : 0;
    var num0 = tss[0].num, den0 = tss[0].den;
    var borders = [], st0 = 0, ti = 0;
    while (st0 < totalQ - 1e-6 && borders.length < 4000) {
      while (ti + 1 < tss.length && tss[ti + 1].q <= st0 + 1e-6) ti++;
      var bq = tss[ti].num * 4 / tss[ti].den;
      borders.push({ q0: st0, q1: st0 + bq, num: tss[ti].num, den: tss[ti].den });
      st0 += bq;
    }
    var bars = [], bi = 0;
    for (var b = 0; b < borders.length; b++) {
      var br = borders[b];
      var list = [];
      notes.forEach(function (n) { var q0 = n.tick / div; if (q0 >= br.q0 - 1e-6 && q0 < br.q1 - 1e-6) list.push(n); });
      var byOn = {};
      list.forEach(function (n) {
        var k = Math.round((n.tick / div - br.q0) * 48);
        var g = byOn[k]; if (!g || n.midi > g.midi) byOn[k] = { on: n.tick / div, dur: n.dur / div, midi: n.midi };
      });
      var ons = Object.keys(byOn).map(Number).sort(function (a, c) { return a - c; });
      var bar = [], cur = br.q0;
      ons.forEach(function (k, idx) {
        var g = byOn[k];
        if (g.on > cur + 0.03) { bar.push({ m: 0, d: +(g.on - cur).toFixed(4), rest: true }); cur = g.on; }
        var nextOn = idx + 1 < ons.length ? byOn[ons[idx + 1]].on : br.q1;
        var d = Math.min(g.dur, Math.max(0.05, nextOn - g.on), br.q1 - g.on);
        d = Math.max(0.05, Math.round(d * 16) / 16);
        if (cur + d > br.q1 + 0.02) d = Math.max(0.05, +(br.q1 - cur).toFixed(4));
        bar.push({ m: g.midi, d: +d.toFixed(4) }); cur += d;
      });
      if (cur < br.q1 - 0.03) bar.push({ m: 0, d: +(br.q1 - cur).toFixed(4), rest: true });
      if (!bar.length) bar.push({ m: 0, d: br.q1 - br.q0, rest: true });
      bars.push(bar);
    }
    if (!bars.length) return null;
    return { title: title || '', bpm: bpm, num: num0, den: den0, key: 0, bars: bars };
  }
  /* .mxl = zip(압축) — 압축 없는 저장(stored) 항목의 META-INF/container.xml·*.xml 을 찾아 꺼낸다 */
  function unzipMxl(buf) {
    var dv = new DataView(buf);
    function u16(o) { return dv.getUint16(o, true); } function u32(o) { return dv.getUint32(o, true); }
    var eocd = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) return null;
    var n = u16(eocd + 10), off = u32(eocd + 16), names = [];
    for (var k = 0; k < n; k++) {
      if (u32(off) !== 0x02014b50) break;
      var method = u16(off + 10), csize = u32(off + 20), usize = u32(off + 24), nl = u16(off + 28), el = u16(off + 30), cl = u16(off + 32), lo = u32(off + 42);
      var nm = ''; for (var j = 0; j < nl; j++) nm += String.fromCharCode(dv.getUint8(off + 46 + j));
      names.push({ nm: nm, method: method, csize: csize, usize: usize, lo: lo });
      off += 46 + nl + el + cl;
    }
    function bytesOf(e) {
      var lnl = u16(e.lo + 26), lel = u16(e.lo + 28), start = e.lo + 30 + lnl + lel;
      var out = new Uint8Array(e.csize); for (var q = 0; q < e.csize; q++) out[q] = dv.getUint8(start + q);
      return out;
    }
    var xmlEntry = names.filter(function (e) { return /\.xml$/i.test(e.nm) && !/META-INF/i.test(e.nm) && !/container\.xml$/i.test(e.nm); })
      .sort(function (a, b) { return (/score|part/i.test(b.nm) ? 1 : 0) - (/score|part/i.test(a.nm) ? 1 : 0); })[0];
    if (!xmlEntry) return null;
    if (xmlEntry.method !== 0) return { deflated: true };
    var b = bytesOf(xmlEntry);
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(b);
    var s = ''; for (var q2 = 0; q2 < b.length; q2++) s += String.fromCharCode(b[q2]);
    return s;
  }
  /* 악보 파일(MusicXML/MIDI) 가져오기 — 그림 없이 구조만 읽어 100% 정확한 연주곡을 만든다 */
  function importScoreFile(file, cb) {
    var nm = file.name || 'score';
    var low = nm.toLowerCase();
    var kind = /\.(mxl)$/.test(low) ? 'mxl' : /\.(xml|musicxml)$/.test(low) ? 'xml' : /\.(mid|midi|smf)$/.test(low) ? 'midi' : '';
    if (!kind) { cb && cb(); return; }
    var box = $('#impMsg');
    function fail(msg) { if (box) box.innerHTML = '<span class="fb">' + esc(nm) + ' — ' + esc(msg) + '</span>'; cb && cb(); }
    function addScore(score) {
      if (!score || !score.bars || !score.bars.length) { fail('악보를 읽지 못했어요.'); return; }
      var sh = {
        id: 'sh' + (++sheetSeq) + '-' + Date.now(), name: score.title || nm.replace(/\.[^.]+$/, ''), image: null, w: 0, h: 0,
        systems: 0, bars: [], notes: [], rests: [], nbars: score.bars.length, tempo: score.bpm || 80, num: score.num || 4, den: score.den || 4,
        omrV: OMR_VER, src: kind === 'midi' ? 'midi' : 'xml', score: score
      };
      S.lib.unshift(sh); persistSheets(); renderMine(); openSheet(sh); cb && cb();
    }
    var fr = new FileReader();
    fr.onload = function () {
      try {
        if (kind === 'midi') {
          var sc = parseMidi(fr.result);
          if (!sc) { fail('MIDI 파일을 읽지 못했어요.'); return; }
          addScore(sc);
        } else {
          var bytes = new Uint8Array(fr.result), txt2;
          if (kind === 'xml') {
            txt2 = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8').decode(bytes) : (function () { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return s; })();
          } else {
            txt2 = unzipMxl(fr.result);
            if (txt2 && txt2.deflated) { fail('압축된 .mxl 은 아직 풀지 못해요. MusicXML(.xml/.musicxml) 그대로 넣거나 사진으로 가져와 주세요.'); return; }
          }
          var sc2 = txt2 ? parseMusicXML(txt2) : null;
          if (!sc2) { fail('MusicXML 을 읽지 못했어요.'); return; }
          addScore(sc2);
        }
      } catch (e) { fail('파일을 해석하지 못했어요: ' + String((e && e.message) || e).slice(0, 80)); }
    };
    fr.onerror = function () { fail('파일을 열지 못했어요.'); };
    if (kind === 'midi' || kind === 'xml' || kind === 'mxl') fr.readAsArrayBuffer(file); else fr.readAsText(file);
  }

  function importFiles(files) {
    if (!files || !files.length) return;
    var arr = Array.prototype.slice.call(files);
    var done = 0, total = arr.length;
    go('mine');
    if (window.Pager) Pager.open('mine', 0);
    var box = $('#impMsg');
    if (box) box.textContent = '가져오는 중… (' + total + '개)';
    arr.forEach(function (f) {
      var isPdf = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
      var isScore = /\.(xml|musicxml|mxl|mid|midi|smf)$/i.test(f.name || '');
      if (isScore) importScoreFile(f, next);
      else if (isPdf) importPdf(f, next);
      else importImage(f, next);
    });
    function next() {
      done++;
      if (done >= total) { renderMine(); if (window.Pager) Pager.open('mine', 1); }
    }
  }
  function importImage(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var cv = document.createElement('canvas');
      var W = Math.min(1800, img.naturalWidth || img.width);
      var H = Math.round((img.naturalHeight || img.height) * W / (img.naturalWidth || img.width));
      cv.width = W; cv.height = H;
      var g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      addSheet(file.name, cv);
      cb && cb();
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb && cb(); };
    img.src = url;
  }
  function importPdf(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var data = new Uint8Array(reader.result);
      var lib = window.pdfjsLib;
      if (!lib) { loadPdfJs(function (ok) { ok ? importPdf(file, cb) : (cb && cb()); }); return; }
      lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      lib.getDocument({ data: data }).promise.then(function (doc) {
        var n = Math.min(12, doc.numPages);          /* 1.1.11 — 여러 쪽 PDF(4쪽 교향 가곡 등)도 전 페이지 가져오기 */
        var i = 0, carry = null;
        (function one() {
          if (i >= n) { cb && cb(); return; }
          doc.getPage(i + 1).then(function (page) {
            var base = page.getViewport({ scale: 1 });
            var cv = document.createElement('canvas');
            var sc = Math.min(1750 / base.width, 4);
            var v2 = page.getViewport({ scale: sc });
            cv.width = Math.round(v2.width); cv.height = Math.round(v2.height);
            page.render({ canvasContext: cv.getContext('2d'), viewport: v2 }).promise.then(function () {
              var sh = addSheet(file.name.replace(/\.pdf$/i, '') + (n > 1 ? ' p' + (i + 1) : ''), cv, carry);
              if (sh) {
                if (sh.tsFound) carry = { num: sh.num, den: sh.den, keyFlats: sh.keyFlats || 0, keySharps: sh.keySharps || 0 };
                else if (carry) { sh.num = carry.num; sh.den = carry.den; if (!sh.keyFlats && !sh.keySharps) { sh.keyFlats = carry.keyFlats; sh.keySharps = carry.keySharps; } persistSheets(); openSheet(sh); }
              }
              i++; one();
            }).catch(function () { i++; one(); });
          }).catch(function () { i++; one(); });
        })();
      }).catch(function () {
        var m = $('#impMsg');
        if (m) m.innerHTML = '<span class="fb">PDF를 열지 못했어요. PDF는 앱 안의 PDF 엔진이 필요합니다. 사진으로 찍어 가져오면 잘 됩니다.</span>';
        cb && cb();
      });
    };
    reader.readAsArrayBuffer(file);
  }
  function loadPdfJs(cb) {
    if (window.pdfjsLib) { cb(true); return; }
    var s = document.createElement('script');
    s.src = 'vendor/pdf.min.js';
    s.onload = function () { cb(!!window.pdfjsLib); };
    s.onerror = function () {
      var s2 = document.createElement('script');
      s2.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s2.onload = function () { cb(!!window.pdfjsLib); };
      s2.onerror = function () { cb(false); };
      document.head.appendChild(s2);
    };
    document.head.appendChild(s);
  }

  function addSheet(name, cv, meta) {
    var shot = analyze(cv);
    /* 1.1.11 — 여러 쪽 PDF의 뒤쪽 페이지에 박자표·조표가 생략돼 있으면 앞 페이지 설정을 이어받는다 */
    if (meta) {
      if (!shot.tsFound && meta.num) {
        shot.num = meta.num; shot.den = meta.den; shot.tsInherited = true;
        (shot.bars || []).forEach(function (bb0) { bb0.num = meta.num; bb0.den = meta.den; bb0.bq = meta.num * 4 / meta.den; });
      }
      if (!shot.kfFound && (meta.keyFlats || meta.keySharps)) { shot.keyFlats = meta.keyFlats || 0; shot.keySharps = meta.keySharps || 0; }
    }
    /* 분석은 원본 해상도로 하고(얇은 오선·기둥이 뭉개지지 않게), 저장용 그림만 1200px로 줄인다 */
    var pic = cv;
    if (cv.width > 1200) {
      pic = document.createElement('canvas');
      pic.width = 1200;
      pic.height = Math.max(1, Math.round(cv.height * 1200 / cv.width));
      var pg2 = pic.getContext('2d');
      pg2.fillStyle = '#fff'; pg2.fillRect(0, 0, pic.width, pic.height);
      pg2.drawImage(cv, 0, 0, pic.width, pic.height);
    }
    var url = pic.toDataURL('image/jpeg', 0.72);
    var sh = {
      id: 'sh' + (++sheetSeq) + '-' + Date.now(),
      name: name || '악보', image: url, w: cv.width, h: cv.height,
      systems: shot.systems, bars: shot.bars, notes: shot.notes, rests: shot.rests || [], nbars: shot.nbars,
      tempo: 80, num: shot.num || 4, den: shot.den || 4,
      keyFlats: shot.keyFlats || 0, keySharps: shot.keySharps || 0, tsFound: !!shot.tsFound, kfFound: !!shot.kfFound, key: (shot.keySharps || 0) - (shot.keyFlats || 0),
      grandGroups: shot.grandGroups || 0, skippedStaves: shot.skippedStaves || 0,
      sysDbg: shot.sysDbg || null,
      omrV: OMR_VER, src: 'omr'
    };
    S.lib.unshift(sh);
    persistSheets();
    renderMine();
    openSheet(sh);
    /* 1.1.9 — 개인 Gemini 키가 저장돼 있으면 그림을 AI 정밀 인식한다(키가 없거나 실패하면 오프라인 OMR 그대로) */
    if (geminiKey()) setTimeout(function () { geminiReadSheet(sh, function () { }); }, 40);
    return sh;
  }
  function persistSheets() {
    try {
      var small = S.lib.slice(0, 3).map(function (s) {
        return { id: s.id, name: s.name, image: s.image, w: s.w, h: s.h, systems: s.systems, bars: s.bars, notes: s.notes, rests: s.rests || [], nbars: s.nbars, tempo: s.tempo, num: s.num, den: s.den, omrV: s.omrV || 0, src: s.src || 'omr', score: s.score || null, ai: s.ai || null, aiErr: s.aiErr || null, keyFlats: s.keyFlats || 0, keySharps: s.keySharps || 0, tsFound: s.tsFound || false, kfFound: s.kfFound || false, key: s.key || ((s.keySharps || 0) - (s.keyFlats || 0)) };
      });
      localStorage.setItem('ht.sheets', JSON.stringify(small));
    } catch (e) { }
  }
  function loadSheets() {
    try {
      var a = JSON.parse(localStorage.getItem('ht.sheets') || '[]');
      if (Array.isArray(a)) S.lib = a;
    } catch (e) { }
  }
  /* 예전 버전(1.1.7 이하)에서 저장해 둔 악보를 그림에서 다시 분석한다 — 머리부를 첫 마디로 잘못 잡던 것을 고침 */
  function reanalyzeLegacy(sh, done) {
    if (!sh || sh.omrV === OMR_VER || !sh.image) { done && done(false); return; }
    var img = new Image();
    img.onload = function () {
      try {
        var iw0 = img.naturalWidth || img.width, ih0 = img.naturalHeight || img.height;
        if (!(iw0 > 0 && ih0 > 0)) { sh.omrV = OMR_VER; done && done(false); return; }
        var W = Math.min(1200, iw0), H = Math.max(1, Math.round(ih0 * W / iw0));
        var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var g2 = cv.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, W, H); g2.drawImage(img, 0, 0, W, H);
        var shot = analyze(cv);
        sh.omrV = OMR_VER;
        if (shot.systems > 0 && shot.bars && shot.bars.length) {
          sh.systems = shot.systems; sh.bars = shot.bars; sh.notes = shot.notes; sh.rests = shot.rests || []; sh.nbars = shot.nbars;
          sh.w = W; sh.h = H;
          persistSheets();
          done && done(true);
        } else { persistSheets(); done && done(false); }
      } catch (e) { sh.omrV = OMR_VER; done && done(false); }
    };
    img.onerror = function () { sh.omrV = OMR_VER; done && done(false); };
    img.src = sh.image;
  }

  /* 1.1.11 — 마디별로 읽힌 음가 합의 중앙값으로 박자(4/4·3/4·2/4·6/8·9/8·12/8)를 추정한다.
     6/8은 한 마디가 3개의 4분음표 길이(= 여섯 8분음표)이고, 8분/16분 음표 비율이 높으면 6/8로 표시한다. */
  function estimateMeter(systems) {
    var sums = [], shortCount = 0, noteCount = 0, beamGroups = [], curG = 0;
    systems.forEach(function (s) {
      var allN = (s.notes || []).slice().sort(function (a, c) { return a.x - c.x; });
      curG = 0;
      allN.forEach(function (n) {
        if (n.beams > 0) curG++;
        else { if (curG >= 2) beamGroups.push(curG); curG = 0; }
      });
      if (curG >= 2) beamGroups.push(curG);
      s.bars.forEach(function (b, bi) {
        var sum = 0, has = false;
        s.notes.forEach(function (n) { if (n.sysBar === bi) { sum += n.dur; has = true; noteCount++; if (n.dur <= 0.5) shortCount++; } });
        s.rests.forEach(function (r) { if (r.sysBar === bi) { sum += r.dur; has = true; } });
        if (has && sum > 0.25) sums.push(sum);
      });
    });
    if (!sums.length) return { num: 4, den: 4 };
    var shortRatio = noteCount ? shortCount / noteCount : 0;
    var grp3 = beamGroups.filter(function (g) { return g % 3 === 0; }).length, grp3Ratio = beamGroups.length ? grp3 / beamGroups.length : 0;
    var cands = [[4, 4], [3, 4], [2, 4], [6, 8], [3, 8]];
    var best = [4, 4], bestSc = -1e9;
    cands.forEach(function (cd) {
      var q = cd[0] * 4 / cd[1], sc = 0;
      sums.forEach(function (v) {
        /* 마디 합이 q 근처면 +, q의 2배 근처(오인식으로 두 배 불어난 경우)는 약하게 +
           q보다 훨씬 크면 벌점 */
        if (Math.abs(v - q) <= 0.55) sc += 1.0;
        else if (cd[0] === 6 && Math.abs(v - q * 2) <= 0.7) sc += 0.1;
        else sc -= Math.min(0.5, Math.abs(v - q) / q * 0.25);
      });
      /* 3/4 vs 6/8: 박 길이가 같다 — 8분·16분 비중과 '세 개씩 묶인 빔'이 많으면 6/8 */
      if (cd[0] === 6 && cd[1] === 8) { if (shortRatio > 0.5) sc += 0.5; sc += grp3Ratio * 0.7; }
      if (cd[0] === 3 && cd[1] === 4) { if (shortRatio > 0.58) sc -= 0.45; sc -= grp3Ratio * 0.35; }
      if (cd[0] === 2 && cd[1] === 4) { if (shortRatio < 0.25) sc += 0.2; }
      if (cd[0] === 4 && cd[1] === 4) { if (grp3Ratio < 0.45) sc += 0.25; }
      if (sc > bestSc) { bestSc = sc; best = cd; }
    });
    return { num: best[0], den: best[1] };
  }

  /* ---- 악보 이미지 분석: 오선(줄) → 줄별 마디 → 음표 ----
     ★ 줄마다 따로 계산한다. 전체 X좌표를 한 줄로 섞으면 2줄·3줄 악보에서
       마디와 음표 순서가 뒤엉켜 연주와 커서가 어긋난다(1.0.1 버그). */
  function analyze(cv) {
    var W = cv.width, H = cv.height;
    if (!W || !H) return { systems: 0, bars: [], notes: [], nbars: 0 };
    var data = null;
    try { data = cv.getContext('2d').getImageData(0, 0, W, H).data; } catch (e) { data = null; }
    if (!data) return { systems: 0, bars: [], notes: [], nbars: 0 };
    var gray = new Uint8Array(W * H);
    var sum = 0;
    for (var i = 0, j = 0; i < gray.length; i++, j += 4) {
      var v = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
      gray[i] = v; sum += v;
    }
    var mean = sum / Math.max(1, gray.length);
    /* 흐린 사진·회색 스캔 PDF도 읽히도록 임계값을 여러 단계로 시도하고, 가장 잘 읽힌 결과를 쓴다 */
    var base = Math.min(215, Math.max(96, mean * 0.80));
    var ths = [];
    [1.08, 1.0, 0.9, 0.8, 0.7].forEach(function (k) {
      var t = Math.round(Math.min(232, Math.max(86, base * k)));
      if (ths.indexOf(t) < 0) ths.push(t);
    });
    var best = null, bestScore = -1;
    for (var ti = 0; ti < ths.length; ti++) {
      var r = detectScore(W, H, gray, ths[ti]);
      var nb = 0;
      r.systems.forEach(function (s) { nb += s.bars.length; });
      var sc = r.systems.length * 14 + nb * 3 + Math.min(r.notes.length, 260);
      if (sc > bestScore + 0.5) { bestScore = sc; best = r; }
      /* 줄도 마디도 음도 충분히 잡혔으면 더 낮은 임계값은 볼 필요 없다 */
      if (nb >= 2 && r.notes.length >= Math.max(6, nb * 2)) break;
    }
    if (!best || !best.systems.length) return { systems: 0, bars: [], notes: [], nbars: 0 };

    /* 줄(시스템) 순서 = 위에서 아래. 줄별 마디를 이어 붙여 전체 마디 순서를 만든다 */
    var bars = [], notes = [], rests = [], offset = 0, sysIdx = 0;
    best.systems.forEach(function (s) {
      var yN = clamp((s.top - s.sp * 1.6) / H, 0, 1);
      var hN = clamp(((s.bot - s.top) + s.sp * 3.2) / H, 0, 0.98);
      s.bars.forEach(function (b, bi) {
        bars.push({
          x0: clamp(b.x0 / W, 0, 1), x1: clamp(b.x1 / W, 0, 1),
          y: yN, h: hN, sys: sysIdx, sysBar: bi, sp: s.sp,
          num: b.num, den: b.den, bq: b.bq
        });
      });
      s.notes.forEach(function (n) {
        var nn = { x: n.x, y: n.y, m: n.m, sp: n.sp, sys: sysIdx, bar: offset + n.sysBar,
          dur: n.dur, base: n.base, hollow: !!n.hollow, stem: !!n.stem, stemUp: n.stemUp !== false, beams: n.beams || 0, flags: n.flags || 0, dot: !!n.dot, acc: n.acc || '' };
        if (n.tieNext) nn.tieNext = true;
        if (n.slurStart) nn.slurStart = true;
        if (n.slurCont) nn.slurCont = true;
        notes.push(nn);
      });
      (s.rests || []).forEach(function (r2) {
        rests.push({ x: r2.x, sys: sysIdx, bar: offset + r2.sysBar, dur: r2.dur, kind: r2.kind, y: r2.y, sp: r2.sp });
      });
      offset += s.bars.length;
      sysIdx++;
    });
    notes.sort(function (a, b) { return (a.bar - b.bar) || (a.x - b.x) || (b.m - a.m); });
    /* 1.1.11 — 조표는 모든 시스템에서 가장 많이 읽힌 값, 박자는 마디 음가 합으로 추정 */
    var kfC = {}, ksC = {}, kf = 0, ks = 0, kfc = -1, ksc = -1;
    best.systems.forEach(function (s) {
      var kk = s.keySig || { flats: 0, sharps: 0 };
      kfC[kk.flats] = (kfC[kk.flats] || 0) + 1; ksC[kk.sharps] = (ksC[kk.sharps] || 0) + 1;
    });
    Object.keys(kfC).forEach(function (k) { if (kfC[k] > kfc) { kfc = kfC[k]; kf = +k; } });
    Object.keys(ksC).forEach(function (k) { if (ksC[k] > ksc) { ksc = ksC[k]; ks = +k; } });
    if (kf && ks) { if (kf >= ks) ks = 0; else kf = 0; }
    var tsC = {}, tsBest = null, tsCnt = -1;
    best.systems.forEach(function (s) {
      if (s.timeSig && s.timeSig.found) {
        var tk = s.timeSig.num + '/' + s.timeSig.den;
        tsC[tk] = (tsC[tk] || 0) + 1;
        if (tsC[tk] > tsCnt) { tsCnt = tsC[tk]; tsBest = s.timeSig; }
      }
    });
    var meter = tsBest ? { num: tsBest.num, den: tsBest.den } : estimateMeter(best.systems);
    var sysDbg = best.systems.map(function (s) {
      return { top: +(s.top || 0).toFixed(2), bot: +(s.bot || 0).toFixed(2), sp: +(s.sp || 0).toFixed(3),
        slope: +(s.slope || 0).toFixed(5), clef: s.clefName || 'treble', clefDbg: s.clefDbg || null,
        flats: (s.keySig && s.keySig.flats) || 0, sharps: (s.keySig && s.keySig.sharps) || 0,
        keyAt: (s.keySig && s.keySig.at || []).map(function (x) { return Math.round(x); }),
        keyChanges: ((s.keySig && s.keySig.changes) || []).map(function (c) { return { x: Math.round(c.x), flats: c.flats, sharps: c.sharps, nNat: c.nNat, at: c.at }; }),
        clefEnd: +(s.clefEnd || 0).toFixed(1), headerEnd: +(s.headerEnd || 0).toFixed(1),
        ts: s.timeSig ? (s.timeSig.num + '/' + s.timeSig.den + (s.timeSig.found ? '' : '?')) : '',
        bars: (s.bars || []).length, notes: (s.notes || []).length, rests: (s.rests || []).length };
    });
    return { systems: best.systems.length, bars: bars, notes: notes, rests: rests, nbars: Math.max(1, bars.length), omrV: OMR_VER,
      num: meter.num, den: meter.den, keyFlats: kf, keySharps: ks, tsFound: !!tsBest, kfFound: (kf + ks > 0),
      grandGroups: best.grandGroups || 0, skippedStaves: best.skippedStaves || 0, sysDbg: sysDbg };
  }

  /* 1.1.13 — 오선 줄 위치 y(x): 줄 i 의 기준 높이 + 기울기(slope)×(x - xRef).
     기울어진 사진·스캔에서 왼쪽과 오른쪽의 맨 아래줄 높이가 달라 반음~온음 틀어지던 것을
     음표마다 그 x 위치의 줄 높이로 보정합니다. */
  function staffLineY(s, li, x) {
    var base = (s.lines && s.lines[li] != null) ? s.lines[li] : (s.top + li * s.sp);
    if (!s.slope) return base;
    var xx = (x == null) ? (s.xRef || 0) : x;
    return base + s.slope * (xx - (s.xRef || 0));
  }
  /* 1.1.13 — 오선 5줄의 기울기를 좌·우 구간에서 재서 보정(중앙값). 줄 간격도 중앙값으로 다시 잡는다. */
  function fitStaffGeom(W, H, dark, st) {
    var ext = st._ext;
    var sp = st.sp || 10;
    if (!ext || ext.x1 - ext.x0 < sp * 8) { st.slope = 0; st.lines = st.rawLines.slice(); st.top = st.lines[0]; st.bot = st.lines[4]; return; }
    var L = ext.x0, R = ext.x1, span = R - L, xRef = (L + R) / 2;
    var band = Math.max(2, Math.round(sp * 0.55));
    function colCenter(x, yGuess) {
      var yA = Math.max(0, Math.floor(yGuess - band)), yB = Math.min(H - 1, Math.ceil(yGuess + band));
      var best = -1, bd = 1e9, run = 0, stt = -1;
      for (var y = yA; y <= yB + 1; y++) {
        var dk = y <= yB ? dark[y * W + x] : 0;
        if (dk) { if (run === 0) stt = y; run++; }
        else if (run > 0) { var c = (stt + y - 1) / 2, dd = Math.abs(c - yGuess); if (dd < bd) { bd = dd; best = c; } run = 0; }
      }
      return best;
    }
    function median(a) { if (!a.length) return null; a.sort(function (x, y) { return x - y; }); return a[a.length >> 1]; }
    var xL0 = Math.round(L + span * 0.08), xL1 = Math.round(L + span * 0.32);
    var xR0 = Math.round(L + span * 0.68), xR1 = Math.round(L + span * 0.92);
    var xLc = (xL0 + xL1) / 2, xRc = (xR0 + xR1) / 2;
    var slopes = [], newLines = [];
    for (var li = 0; li < 5; li++) {
      var y0 = st.rawLines[li];
      var yl = [], yr = [];
      for (var x = xL0; x <= xL1; x += 2) { var c1 = colCenter(x, y0); if (c1 >= 0) yl.push(c1); }
      for (var x2 = xR0; x2 <= xR1; x2 += 2) { var c2 = colCenter(x2, y0); if (c2 >= 0) yr.push(c2); }
      var ml = median(yl), mr = median(yr);
      if (ml != null && mr != null && xRc > xLc) {
        var sl = (mr - ml) / (xRc - xLc);
        if (Math.abs(sl) < 0.08) slopes.push(sl);
        newLines.push(0.5 * ((ml + sl * (xRef - xLc)) + (mr + sl * (xRef - xRc))));
      } else newLines.push(y0);
    }
    var medSlope = slopes.length ? median(slopes) : 0;
    /* 기울기 보정 여부: 5줄 중 3줄 이상이 같은 방향으로 유의미하게 기울었을 때만 적용 */
    if (Math.abs(medSlope) * span < 0.6) medSlope = 0;
    st.slope = medSlope;
    st.xRef = xRef;
    st.lines = newLines;
    st.top = newLines[0]; st.bot = newLines[4];
    var gaps = []; for (var gi = 1; gi < 5; gi++) gaps.push(newLines[gi] - newLines[gi - 1]);
    gaps.sort(function (a, b) { return a - b; });
    var msp = (gaps[1] + gaps[2]) / 2;
    if (msp > 2) st.sp = msp;
  }
  /* 한 오선(5줄)이 실제로 그어진 가로 범위 — 첫·마지막 마디선이 없어도 마디를 만들 수 있게.
     ★ 제목·가사·여백처럼 오선이 끊긴 곳은 범위에서 뺀다(5줄 중 3줄 이상이 이어진 열만 인정). */
  function staffExtent(W, s, dark) {
    var H = dark.length / W;
    var tol = Math.max(1, Math.round(s.sp * 0.22));
    var col = new Uint8Array(W), x, li;
    for (x = 0; x < W; x++) {
      var hit = 0;
      for (li = 0; li < 5; li++) {
        var yc = Math.round(staffLineY(s, li, x)), ok = 0;
        for (var y = Math.max(0, yc - tol); y <= Math.min(H - 1, yc + tol); y++) {
          if (dark[y * W + x]) { ok = 1; break; }
        }
        hit += ok;
      }
      col[x] = hit >= 3 ? 1 : 0;
    }
    var gapMax = Math.max(4, Math.round(s.sp * 1.6));
    var best = null, cur = null, last = -1e9;
    for (x = 0; x < W; x++) {
      if (col[x]) {
        if (cur && x - last <= gapMax) cur.x1 = x;
        else cur = { x0: x, x1: x };
        last = x;
        if (!best || cur.x1 - cur.x0 > best.x1 - best.x0) best = { x0: cur.x0, x1: cur.x1 };
      }
    }
    if (best && best.x1 - best.x0 >= s.sp * 8) return best;
    return { x0: 0, x1: -1 };       /* 오선으로 볼 만한 가로 범위가 없으면 빈 범위(무시) */
  }

  /* 1.1.11 — 머리부(음자리표) 끝 찾기: 오선 줄을 지운 strip 에서 '충분히 넓은 첫 잉크 덩어리(음자리표)'의 끝.
     한 줄짜리 오선 잔여 픽셀(열당 1px)과 맨 왼쪽 세로 마디선은 무시한다. */
  function clefEndX(strip, W, hh, y0, ext, s) {
    var pad = Math.ceil(Math.abs(s.slope || 0) * W / 2) + 2;
    var y0i = Math.max(0, Math.round(s.top - s.sp * 2.6 - y0 - pad));
    var y1i = Math.min(hh - 1, Math.round(s.bot + s.sp * 2.8 - y0 + pad));
    var start = Math.max(0, Math.round(ext.x0)), end = Math.min(W - 1, Math.round(ext.x0 + s.sp * 10.5));
    var runs = [], st = -1, lastInk = -999;
    for (var x = start; x <= end; x++) {
      var cnt = 0;
      for (var y = y0i; y <= y1i; y++) if (strip[y * W + x]) cnt++;
      var ink = cnt >= 2;
      if (ink) { if (st < 0) st = x; lastInk = x; }
      else if (st >= 0 && x - lastInk >= 2) { runs.push({ x0: st, x1: lastInk, w: lastInk - st + 1 }); st = -1; }
    }
    if (st >= 0) runs.push({ x0: st, x1: lastInk, w: lastInk - st + 1 });
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].w >= s.sp * 1.4) return Math.min(W - 1, runs[i].x1 + 1);
    }
    return Math.max(start, Math.round(ext.x0 + s.sp * 2.8));
  }
  /* 1.1.16 — 조표·임시표 글리프(♭·♯·♮) 검출 (세로획 기반).
     기존(1.1.11~13)은 세로획을 0.82sp 간격으로 묶어 ♯ 하나(두 줄기)로 묶었는데,
     이 판본처럼 ♯ 두 개(F♯·C♯)가 0.55sp 간격으로 붙어 있으면 4줄기가 한 묶음(폭 1.6sp)이 되어
     spread>0.78sp 규칙에 걸려 통째로 버려졌다. 이제는 세로획 하나하나를 찾아
       · 위·아래 끝이 나란한 두 획(|Δtop|·|Δbot| ≤ 0.35sp) → ♯
       · 위·아래가 같은 방향으로 엇갈린 두 획(0.3~1.45sp)      → ♮
       · 획 하나(오른쪽 아래 둥근 머리 동반)                    → ♭
     로 짝지어 글리프를 만든다. 음표 기둥(≥3.3sp)은 길이 상한(3.05sp)으로 걸러진다. */
  function scanAccGlyphs(dark, W, H, s, xa, xb, ytop, ybot) {
    var sp = s.sp;
    xa = Math.max(0, Math.round(xa)); xb = Math.min(W - 1, Math.round(xb));
    var ya = Math.max(0, Math.round(ytop)), yb = Math.min(H - 1, Math.round(ybot));
    if (xb - xa < 4 || yb - ya < 8) return [];
    var cols = [];
    for (var x = xa; x <= xb; x++) {
      var best = 0, bestT = -1, bestB = -1, run = 0, rt = 0;
      for (var y = ya; y <= yb; y++) {
        if (dark[y * W + x]) { if (!run) rt = y; run++; if (run > best) { best = run; bestT = rt; bestB = y; } }
        else run = 0;
      }
      if (best >= sp * 1.35 && best <= sp * 3.05) cols.push({ x: x, top: bestT, bot: bestB, len: best });
    }
    var strokes = [];
    cols.forEach(function (c) {
      var lg = strokes[strokes.length - 1];
      if (lg && c.x - lg.x1 <= Math.max(1, Math.round(sp * 0.18))) {
        lg.x1 = c.x; if (c.len > lg.len) { lg.len = c.len; lg.top = c.top; lg.bot = c.bot; }
      } else strokes.push({ x0: c.x, x1: c.x, len: c.len, top: c.top, bot: c.bot });
    });
    strokes.forEach(function (st) { st.xc = (st.x0 + st.x1) / 2; });
    var out = [], used = [];
    for (var i = 0; i < strokes.length; i++) {
      if (used[i]) continue;
      var a = strokes[i], pj = -1, ptype = null;
      for (var j = i + 1; j < strokes.length; j++) {
        if (used[j]) continue;
        var b = strokes[j];
        if (b.xc - a.xc > sp * 0.85) break;
        var dT = (b.top - a.top) / sp, dB = (b.bot - a.bot) / sp;
        if (Math.abs(dT) <= 0.35 && Math.abs(dB) <= 0.35) { pj = j; ptype = 'sharp'; }
        else if (dT * dB > 0 && Math.abs(dT) >= 0.28 && Math.abs(dB) >= 0.28 && Math.abs(dT) <= 1.45 && Math.abs(dB) <= 1.45 && Math.abs(Math.abs(dT) - Math.abs(dB)) <= 0.45) { pj = j; ptype = 'natural'; }
        break;      /* 바로 옆 획이 짝이 아니면 이 획은 홑(♭ 등) */
      }
      if (pj >= 0) {
        var b2 = strokes[pj]; used[pj] = 1;
        var x0 = Math.min(a.x0, b2.x0) - Math.round(sp * 0.12), x1 = Math.max(a.x1, b2.x1) + Math.round(sp * 0.12);
        var y0 = Math.min(a.top, b2.top), y1 = Math.max(a.bot, b2.bot);
        out.push({ x0: x0, x1: x1, y0: y0, y1: y1, xc: (x0 + x1) / 2, wS: (x1 - x0 + 1) / sp, hS: (y1 - y0 + 1) / sp, strokes: 2, type: ptype });
      } else {
        /* 홑 획 = ♭ 후보: 오른쪽 아래에 둥근 머리 잉크가 있어야 한다(꼬리·C 박자표 곡선 등 배제) */
        if (a.len / sp < 1.75) continue;
        var bx0 = a.x1 + 2, bx1 = Math.min(W - 1, a.x1 + Math.round(sp * 0.8));
        var by0 = Math.max(0, a.bot - Math.round(sp * 0.95)), by1 = a.bot;
        var ink = 0;
        if (bx1 > bx0) {
          for (var yy = by0; yy <= by1; yy++) for (var xx = bx0; xx <= bx1; xx++) if (dark[yy * W + xx]) ink++;
        }
        if (ink < sp * sp * 0.12) continue;
        var x0b = a.x0 - Math.round(sp * 0.1), x1b = bx1;
        out.push({ x0: x0b, x1: x1b, y0: a.top, y1: a.bot, xc: (x0b + x1b) / 2, wS: (x1b - x0b + 1) / sp, hS: (a.bot - a.top + 1) / sp, strokes: 1, type: 'flat', sx: a.xc });
      }
    }
    out.sort(function (p, q) { return p.xc - q.xc; });
    return out;
  }
  /* 1.1.16 — 조표 읽기: 음자리표 바로 뒤에서 시작하는 ♭/♯/♮ 글리프 사슬을 읽는다. */
  function detectKeySignature(dark, W, H, ext, s, clefEnd, headerEnd) {
    var sp = s.sp;
    var pad = Math.ceil(Math.abs(s.slope || 0) * W / 2) + 3;
    var xa = Math.max(0, Math.min(W - 1, clefEnd - sp * 0.35));
    var xb = Math.max(xa, Math.min(W - 1, Math.round(Math.max(headerEnd + sp * 0.5, ext.x0 + sp * 13))));
    var rawGs = scanAccGlyphs(dark, W, H, s, xa, xb, s.top - sp * 3.2 - pad, s.top + sp * 5.6 + pad);
    var gs = rawGs.filter(function (g) {
      if (g.type !== 'sharp' && g.type !== 'flat' && g.type !== 'natural') return false;
      if (g.hS < 1.6 || g.hS > 3.3) return false;
      var t = (g.y0 - s.top) / sp, b = (g.y1 - s.top) / sp;
      return t >= -2.1 && b <= 5.4;
    });
    if (typeof window !== 'undefined' && window.__OMR_KEYDBG) {
      try { window.__OMR_KEYDBG.push({ top: s.top, sp: sp, clefEnd: clefEnd, headerEnd: headerEnd, ext0: ext.x0, glyphs: gs.map(function (g) { return { x: Math.round(g.xc), t: g.type, w: +g.wS.toFixed(2), h: +g.hS.toFixed(2), st: g.strokes }; }), raw: rawGs.map(function (g) { return { x: Math.round(g.xc), x0: g.x0, x1: g.x1, t: g.type, w: +g.wS.toFixed(2), h: +g.hS.toFixed(2), st: g.strokes }; }) }); } catch (e) {}
    }
    if (!gs.length) return { flats: 0, sharps: 0, at: [] };
    /* 음자리표 꼬리 조각(음자리표 끝보다 왼쪽)은 버린다 */
    gs = gs.filter(function (g) { return g.x0 >= clefEnd + sp * 0.05; });
    /* 첫 글리프는 음자리표 끝 3.2sp 안에서 시작해야 한다 */
    if (!gs.length || gs[0].x1 < clefEnd - sp * 0.2 || gs[0].x0 > clefEnd + sp * 3.2) return { flats: 0, sharps: 0, at: [] };
    var picked = [gs[0]];
    for (var ci = 1; ci < gs.length; ci++) {
      if (gs[ci].x0 - picked[picked.length - 1].x1 <= sp * 1.2) picked.push(gs[ci]);
      else break;
    }
    if (picked.length > 7) picked = picked.slice(0, 7);
    var nSharp = 0, nFlat = 0;
    picked.forEach(function (p) { if (p.type === 'sharp') nSharp++; else if (p.type === 'flat') nFlat++; });
    if (nSharp > nFlat) return { flats: 0, sharps: Math.min(7, nSharp), at: picked.map(function (p) { return p.xc; }) };
    if (nFlat > nSharp) return { flats: Math.min(7, nFlat), sharps: 0, at: picked.map(function (p) { return p.xc; }) };
    return { flats: 0, sharps: 0, at: [] };
  }
  /* 1.1.16 — 줄 중간 전조(Mid-system key change): 오선 한 줄 안에서 ♮·♯·♭ 글리프가 촘촘히 이어진
     덩어리(보통 마디선/겹세로줄 뒤)를 찾아 새 조표를 돌려준다. 예) D.C. al Coda 뒤 ♮×5 + ♯×2 → ♯2(D장조). */
  function detectKeyChanges(dark, W, H, ext, s, clefEnd, headerEnd, bars) {
    var sp = s.sp;
    var pad = Math.ceil(Math.abs(s.slope || 0) * W / 2) + 3;
    var xa = Math.max(0, Math.round(headerEnd));
    var xb = Math.min(W - 1, Math.round(ext.x1 + sp));
    var gs = scanAccGlyphs(dark, W, H, s, xa, xb, s.top - sp * 3.2 - pad, s.top + sp * 5.6 + pad).filter(function (g) {
      if (g.type !== 'sharp' && g.type !== 'flat' && g.type !== 'natural') return false;
      if (g.hS < 1.6 || g.hS > 3.3) return false;
      var t = (g.y0 - s.top) / sp, b = (g.y1 - s.top) / sp;
      return t >= -2.1 && b <= 5.4;
    });
    if (typeof window !== 'undefined' && window.__OMR_KEYDBG) {
      try { window.__OMR_KEYDBG.push({ kind: 'changes', top: s.top, xa: xa, xb: xb, glyphs: gs.map(function (g) { return { x: Math.round(g.xc), x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, t: g.type, w: +g.wS.toFixed(2), h: +g.hS.toFixed(2), st: g.strokes }; }) }); } catch (e) {}
    }
    var runs = [], cur = null;
    gs.forEach(function (g) {
      var prev = cur ? cur.items[cur.items.length - 1] : null;
      var dC = prev ? Math.abs(g.xc - prev.xc) / sp : 0;
      if (cur && g.x0 - cur.x1 <= sp * 1.0 && dC >= 0.45 && dC <= 1.45) {
        cur.items.push(g); cur.x1 = Math.max(cur.x1, g.x1); cur.x0 = Math.min(cur.x0, g.x0);
      } else { cur = { items: [g], x0: g.x0, x1: g.x1 }; runs.push(cur); }
    });
    var changes = [];
    runs.forEach(function (r) {
      if (r.items.length < 2) return;
      if ((r.x1 - r.x0) < sp * 1.7) return;
      var nS = 0, nF = 0, nN = 0;
      r.items.forEach(function (g) { if (g.type === 'sharp') nS++; else if (g.type === 'flat') nF++; else if (g.type === 'natural') nN++; });
      var nk;
      if (nS >= 1 && nS >= nF) nk = { flats: 0, sharps: Math.min(7, nS) };
      else if (nF >= 1) nk = { flats: Math.min(7, nF), sharps: 0 };
      else if (nN >= 2) nk = { flats: 0, sharps: 0 };
      else return;
      /* 새 조표는 이 덩어리 첫 글리프 앞(겹세로줄 부근)부터 적용 */
      changes.push({ x: r.x0 - sp * 0.2, x0: r.x0, x1: r.x1, flats: nk.flats, sharps: nk.sharps, nNat: nN, nSharp: nS, nFlat: nF, at: r.items.map(function (g) { return Math.round(g.xc); }) });
    });
    return changes;
  }
  /* 1.1.11 — 박자표 숫자 OCR: 캔버스 세리프 글꼴 숫자 0~9 템플릿과 18×26 격자 Dice 유사도 비교 */
  var TS_GW = 18, TS_GH = 26, TS_TEMPLATES = null;
  function tsGridFromMask(get, x0, x1, y0, y1) {
    var w = x1 - x0 + 1, h = y1 - y0 + 1, g = new Uint8Array(TS_GW * TS_GH);
    if (w <= 0 || h <= 0) return g;
    for (var gy = 0; gy < TS_GH; gy++) {
      var sy = y0 + Math.min(h - 1, Math.floor((gy + 0.5) * h / TS_GH));
      for (var gx = 0; gx < TS_GW; gx++) {
        var sx = x0 + Math.min(w - 1, Math.floor((gx + 0.5) * w / TS_GW));
        if (get(sx, sy)) g[gy * TS_GW + gx] = 1;
      }
    }
    return g;
  }
  function tsDigitTemplates() {
    if (TS_TEMPLATES) return TS_TEMPLATES;
    var out = {};
    for (var d = 0; d <= 9; d++) out[d] = [];
    ['bold 106px', 'normal 106px'].forEach(function (wt) {
      for (var d2 = 0; d2 <= 9; d2++) {
        var cv = document.createElement('canvas'); cv.width = 96; cv.height = 136;
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 96, 136);
        cx.fillStyle = '#000'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.font = wt + ' "Times New Roman", "Liberation Serif", Georgia, serif';
        cx.fillText(String(d2), 48, 72);
        var im = cx.getImageData(0, 0, 96, 136).data, mnx = 96, mxx = -1, mny = 136, mxy = -1;
        for (var y = 0; y < 136; y++) for (var x = 0; x < 96; x++) if (im[(y * 96 + x) * 4] < 128) { if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; }
        if (mxx < 0) { mnx = 10; mxx = 80; mny = 10; mxy = 120; }
        out[d2].push(tsGridFromMask(function (x, y) { return im[(y * 96 + x) * 4] < 128; }, mnx, mxx, mny, mxy));
      }
    });
    TS_TEMPLATES = out; return out;
  }
  function tsDice(a, b) {
    /* 1.1.11 — 1칸(격자) 좌우·상하 어긋남을 허용해 글꼴·굵기 차이를 흡수한 최고 Dice */
    var best = 0;
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      var inter = 0, uni = 0;
      for (var gy = 0; gy < TS_GH; gy++) {
        var sy = gy + dy;
        for (var gx = 0; gx < TS_GW; gx++) {
          var sx = gx + dx;
          var av = a[gy * TS_GW + gx], bv = (sy >= 0 && sy < TS_GH && sx >= 0 && sx < TS_GW) ? b[sy * TS_GW + sx] : 0;
          if (av || bv) { uni++; if (av && bv) inter++; }
        }
      }
      var d = uni ? inter / uni : 0; if (d > best) best = d;
    }
    return best;
  }
  function tsHolesGrid(g) {
    var w = TS_GW, h = TS_GH, seen = new Uint8Array(w * h), holes = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (seen[y * w + x] || g[y * w + x]) continue;
      var st = [x, y], touch = false, area = 0; seen[y * w + x] = 1;
      while (st.length) {
        var cy = st.pop(), cx = st.pop(); area++;
        if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) touch = true;
        for (var d = 0; d < 4; d++) {
          var nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          if (!seen[ny * w + nx] && !g[ny * w + nx]) { seen[ny * w + nx] = 1; st.push(nx, ny); }
        }
      }
      if (!touch && area >= 5) holes++;
    }
    return holes;
  }
  function tsBestDigit(grid, allow) {
    var T = tsDigitTemplates(), best = 0, bs = -1;
    allow.forEach(function (d) {
      T[d].forEach(function (tp2) { var sc = tsDice(grid, tp2); if (sc > bs) { bs = sc; best = d; } });
    });
    return { d: best, s: bs };
  }

  /* 1.1.11 — 박자표 읽기: 조표 뒤~첫 마디선 앞의 시간표 기호(숫자 4/4·6/8·3/4… 또는 공통박자 C)를 찾는다.
     · 세로로 쌓인 두 숫자는 높이 2.6sp 이상, 구멍(white hole) 개수로 동형을 구분한다: 6/8=3, 4/4=2.
     · 공통박자 C는 높이 2.6sp 미만의 한 덩어리 → 4/4. */
  function detectTimeSignature(rstrip, raw, y0, hh, W, s, ext, lastKeyX, headerEnd) {
    var sp = s.sp;
    var tpad = Math.ceil(Math.abs(s.slope || 0) * W / 2) + 2;
    var ya = Math.max(0, Math.round(s.top + 0.08 * sp - y0 - tpad)), yb = Math.min(hh - 1, Math.round(s.bot - 0.08 * sp - y0 + tpad));
    var xa = Math.min(W - 1, Math.round(lastKeyX + sp * 0.9));
    var xb = Math.min(W - 1, Math.max(xa, Math.round(Math.min(headerEnd, lastKeyX + sp * 8.5))));   /* 1.1.12 — 넓힌 headerEnd(박자표 오른쪽 여유)까지 본다 */
    if (xb - xa < sp * 0.8) return { num: 4, den: 4, found: false, x0: null, x1: null, via: 'none' };
    var cols = [];
    for (var x = xa; x <= xb; x++) {
      var c = 0;
      for (var yy = ya; yy <= yb; yy++) if (rstrip[yy * W + x]) c++;
      cols.push(c);
    }
    /* ink 열의 연속 구간 찾기 */
    var runs = [], st = -1;
    for (var i = 0; i <= cols.length; i++) {
      var ink = i < cols.length && cols[i] > 0;
      if (ink && st < 0) st = i;
      else if (!ink && st >= 0) { runs.push({ x0: xa + st, x1: xa + i - 1, w: i - st }); st = -1; }
    }
    var cand = null;
    for (var ri = 0; ri < runs.length; ri++) {
      var r = runs[ri];
      if (r.w < sp * 0.95 || r.w > sp * 2.75) continue;
      if (r.x1 > xb + 1) continue;
      /* 1.1.11 — 시간표 숫자(6/8의 8처럼 세로 획이 긴 글자)는 마디선처럼 보일 수 있으므로
         높이 채움 대신 폭(0.95~2.75sp)과 위치(조표 뒤)로만 고른다. 마디선·반복점은 폭이 1sp 미만이다. */
      cand = r; break;
    }
    if (!cand) { if (typeof window !== 'undefined' && window.__TSRAW) { try { window.__TSRAW.push({ top: s.top, xa: xa, xb: xb, nocand: true, runs: runs.map(function (r) { return { x0: r.x0, x1: r.x1, w: r.w }; }) }); } catch (e) {} } return { num: 4, den: 4, found: false, x0: null, x1: null, via: 'none' }; }
    /* y 범위·구멍 수 세기 (흰 영역 flood fill, 테두리에 닿지 않는 빈 칸 = 구멍) */
    var x0 = Math.max(0, cand.x0 - 1), x1 = Math.min(W - 1, cand.x1 + 1);
    var ry0 = ya, ry1 = yb, mnY = ry1, mxY = ry0;
    for (var yy3 = ry0; yy3 <= ry1; yy3++) {
      for (var xx3 = x0; xx3 <= x1; xx3++) if (rstrip[yy3 * W + xx3]) { if (yy3 < mnY) mnY = yy3; if (yy3 > mxY) mxY = yy3; }
    }
    var hSp = (mxY - mnY + 1) / sp;
    /* 공통박자 C: 한 덩어리이고 높이가 2.65sp 미만(쌓인 두 숫자는 보통 3.2sp 이상) */
    if (hSp < 2.65) return { num: 4, den: 4, found: true, glyph: 'C', x0: cand.x0, x1: cand.x1, wS: +((cand.x1 - cand.x0 + 1) / sp).toFixed(2), hSp: +hSp.toFixed(2), via: 'C' };
    /* 위·아래 숫자 가르는 빈 행 찾기(가운데 15~85% 범위에서 가장 긴 빈 줄) */
    var rowInk = [];
    for (var ry = mnY; ry <= mxY; ry++) {
      var ri = 0; for (var rx = x0; rx <= x1; rx++) if (rstrip[ry * W + rx]) ri++;
      rowInk.push(ri);
    }
    var bh0 = rowInk.length, gs0 = -1, glen = 0, splitRow = Math.floor(bh0 / 2);
    for (var k0 = Math.floor(bh0 * 0.15); k0 < Math.floor(bh0 * 0.85); k0++) {
      if (rowInk[k0] === 0) { if (gs0 < 0) gs0 = k0; if (k0 - gs0 + 1 > glen) { glen = k0 - gs0 + 1; splitRow = Math.floor((gs0 + k0) / 2); } }
      else gs0 = -1;
    }
    if (glen < 1) splitRow = Math.floor(bh0 / 2);
    var topEnd = mnY + splitRow, botStart = mnY + splitRow + 1;
    function subBBox(ya2, yb2) {
      var mnx2 = x1, mxx2 = x0, mny2 = yb2, mxy2 = ya2;
      for (var y2 = ya2; y2 <= yb2; y2++) for (var x2 = x0; x2 <= x1; x2++) if (rstrip[y2 * W + x2]) { if (x2 < mnx2) mnx2 = x2; if (x2 > mxx2) mxx2 = x2; if (y2 < mny2) mny2 = y2; if (y2 > mxy2) mxy2 = y2; }
      return { x0: mnx2, x1: mxx2, y0: mny2, y1: mxy2 };
    }
    var bbT = subBBox(mnY, topEnd), bbB = subBBox(botStart, mxY);
    /* 1.1.11 — 시간표 숫자 OCR용 판: 오선 줄 행은 위·아래 비-줄 행의 잉크를 복사해 세로획을 잇고,
       가로 줄 자국이 숫자 구멍을 가로질러 '4'처럼 보이게 하는 것을 막는다. */
    function isLineRowL(py, px) {
      var gy = py + y0, tol = Math.max(1.1, sp * 0.13), gx = (px == null ? s.xRef : px);
      for (var lr = 0; lr < 5; lr++) if (Math.abs(gy - staffLineY(s, lr, gx)) <= tol) return true;
      return false;
    }
    function getInk(px, py) {
      if (!isLineRowL(py, px)) return !!raw[py * W + px];
      var up = py - 1, dn = py + 1;
      while (up >= 0 && up >= ya - 3 && isLineRowL(up, px)) up--;
      while (dn < hh && dn <= yb + 3 && isLineRowL(dn, px)) dn++;
      var iu = (up >= 0 && up < hh) ? raw[up * W + px] : 0;
      var idn = (dn >= 0 && dn < hh) ? raw[dn * W + px] : 0;
      return !!(iu || idn);
    }
    var gridT = tsGridFromMask(getInk, bbT.x0, bbT.x1, bbT.y0, bbT.y1);
    var gridB = tsGridFromMask(getInk, bbB.x0, bbB.x1, bbB.y0, bbB.y1);
    var hT = tsHolesGrid(gridT), hB = tsHolesGrid(gridB);
    /* 1.1.17 — 숫자 후보를 구멍 수로 먼저 좁힌다: 윗숫자 4·6·9는 구멍 1개, 2·3은 0개 |
       아랫숫자 8은 구멍 2개, 4는 1개(인쇄에 따라 0), 2는 0개. */
    var topAllow = hT >= 1 ? [4, 6, 9] : [2, 3];
    var botAllow = hB >= 2 ? [8] : (hB >= 1 ? [4, 8] : [2, 4]);
    var topNum = tsBestDigit(gridT, topAllow);
    var botDen = tsBestDigit(gridB, botAllow);
    var pairs = [[2, 4], [3, 4], [4, 4], [6, 8], [9, 8], [3, 8], [2, 2], [3, 2], [6, 4], [2, 8]];
    var valid = pairs.some(function (pp) { return pp[0] === topNum.d && pp[1] === botDen.d; });
    if (typeof window !== 'undefined' && window.__TSRAW) { try { var _tS = {}, _bS = {}; for (var _d = 0; _d <= 9; _d++) { _tS[_d] = +tsBestDigit(gridT, [_d]).s.toFixed(2); _bS[_d] = +tsBestDigit(gridB, [_d]).s.toFixed(2); } window.__TSRAW.push({ top: s.top, xa: xa, xb: xb, x0: cand.x0, x1: cand.x1, tS: _tS, bS: _bS, wS: +((cand.x1 - cand.x0 + 1) / sp).toFixed(2), hSp: +hSp.toFixed(2), hT: hT, hB: hB, top: topNum, bot: botDen, valid: valid, wT: +((bbT.x1 - bbT.x0 + 1) / sp).toFixed(2), wB: +((bbB.x1 - bbB.x0 + 1) / sp).toFixed(2), hT2: +((bbT.y1 - bbT.y0 + 1) / sp).toFixed(2), hB2: +((bbB.y1 - bbB.y0 + 1) / sp).toFixed(2) }); } catch (e) {} }
    if (valid && topNum.s >= 0.25 && botDen.s >= 0.25 && (bbT.x1 - bbT.x0 + 1) >= sp * 1.25 && (bbB.x1 - bbB.x0 + 1) >= sp * 1.25) {
      return { num: topNum.d, den: botDen.d, found: true, digits: [topNum.d, botDen.d], score: +(Math.min(topNum.s, botDen.s)).toFixed(2), x0: cand.x0, x1: cand.x1, hSp: +hSp.toFixed(2), via: 'digits' };
    }
    /* OCR이 약하면 예전 구멍 개수 방식으로 */
    var bw = x1 - x0 + 1, bh = mxY - mnY + 1, seen = new Uint8Array(bw * bh), holes = 0;
    function inkAt(ix, iy) { return rstrip[(iy + mnY) * W + (ix + x0)]; }
    for (var by = 0; by < bh; by++) for (var bx = 0; bx < bw; bx++) {
      if (seen[by * bw + bx] || inkAt(bx, by)) continue;
      var stack = [bx, by], touch = false, area = 0; seen[by * bw + bx] = 1;
      while (stack.length) {
        var cy = stack.pop(), cx = stack.pop(); area++;
        if (cx === 0 || cy === 0 || cx === bw - 1 || cy === bh - 1) touch = true;
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var di = 0; di < 4; di++) { var nx = cx + dirs[di][0], ny = cy + dirs[di][1]; if (nx < 0 || nx >= bw || ny < 0 || ny >= bh) continue; if (!seen[ny * bw + nx] && !inkAt(nx, ny)) { seen[ny * bw + nx] = 1; stack.push(nx, ny); } }
      }
      if (!touch && area >= 3) holes++;
    }
    if (holes >= 3) return { num: 6, den: 8, found: true, holes: holes, digits: [topNum.d, botDen.d], x0: cand.x0, x1: cand.x1, hSp: +hSp.toFixed(2), via: 'fallback' };
    return { num: 4, den: 4, found: true, holes: holes, digits: [topNum.d, botDen.d], x0: cand.x0, x1: cand.x1, hSp: +hSp.toFixed(2), via: 'fallback' };
  }
  var KEY_FLAT_LETTERS = [6, 2, 5, 1, 4, 0, 3];    /* B E A D G C F */
  var KEY_SHARP_LETTERS = [3, 0, 4, 1, 5, 2, 6];    /* F C G D A E B */

  /* ================= 1.1.18 — 이음줄(slur)·붙임줄(tie) 활(arc) 검출 =================
     인쇄 악보의 이음줄·붙임줄은 음표 머리 위/아래에 그려진 가는 곡선(활)이다.
     detectScore 가 한 오선(시스템)의 음표(sysNotes)를 다 읽은 뒤 그 오선 띠에서
       ① 오선 줄·음표 머리를 지운 판에서 세로로 짧은(≤0.42sp) 잉크 조각(얇은 획)만 모아
          이웃 열끼리 이어 곡선 사슬을 만들고,
       ② 각 사슬에 포물선을 최소제곱으로 맞춰 잔차·휨(새지타)·가운데가 두껍고 양끝이 얇은 테이퍼를 확인해
          '활'만 남긴다(빔·기둥·쉼표·가사는 모양/두께/휨에서 걸러진다).
       ③ 활 양 끝 가까이에 있는 두 음표 묶음을 찾아
          - 바로 이웃한 두 음이 같은 음높이 → 붙임줄(tie): 앞 음에 tieNext=true (재공격 없이 길게 이어 한 소리)
          - 그 밖 → 이음줄(slur): 첫 음은 slurStart, 두 번째 음부터 끝 음까지 slurCont=true (텅잉 없이 레가토)
     좌표는 모두 픽셀(W,H 전체 이미지 기준). */
  function detectSlurTies(dark, W, H, s, sysNotes) {
    var sp = s.sp;
    if (!sysNotes || sysNotes.length < 2) return [];
    var ya = Math.max(0, Math.floor(s.top - 3.8 * sp)), yb = Math.min(H - 1, Math.floor(s.bot + 2.3 * sp));
    var hh2 = yb - ya + 1;
    if (hh2 < Math.round(sp * 4)) return [];
    /* ① 오선 줄과 음표 머리를 지운 띠 */
    var band = new Uint8Array(hh2 * W);
    var lineTol = Math.max(1.6, sp * 0.22);
    for (var y = ya; y <= yb; y++) {
      var row = (y - ya) * W;
      for (var x = 0; x < W; x++) {
        if (!dark[y * W + x]) continue;
        var onLine = false;
        for (var li = 0; li < 5; li++) { if (Math.abs(y - staffLineY(s, li, x)) <= lineTol) { onLine = true; break; } }
        if (!onLine) band[row + x] = 1;
      }
    }
    for (var ni = 0; ni < sysNotes.length; ni++) {
      var n0 = sysNotes[ni];
      var bx0 = Math.max(0, Math.floor(n0.x - 0.78 * sp)), bx1 = Math.min(W - 1, Math.ceil(n0.x + 0.78 * sp));
      var by0 = Math.max(ya, Math.floor(n0.y - 0.72 * sp)), by1 = Math.min(yb, Math.ceil(n0.y + 0.72 * sp));
      for (var yy = by0; yy <= by1; yy++) { var rb = (yy - ya) * W; for (var xx = bx0; xx <= bx1; xx++) band[rb + xx] = 0; }
    }
    /* ② 세로 얇은 획(세로 연속 잉크 ≤0.42sp) → 이웃 열끼리 사슬로 */
    var maxRun = Math.max(2, Math.round(sp * 0.42));
    var runsByCol = new Array(W);
    for (var x2 = 0; x2 < W; x2++) {
      var rr = [], y2 = 0;
      while (y2 < hh2) {
        if (band[y2 * W + x2]) {
          var st = y2;
          while (y2 < hh2 && band[y2 * W + x2]) y2++;
          var ln = y2 - st;
          if (ln >= 1 && ln <= maxRun) rr.push([st, y2 - 1, ln]);
        } else y2++;
      }
      runsByCol[x2] = rr;
    }
    var idmap = new Array(W), runList = [];
    for (var x3 = 0; x3 < W; x3++) {
      idmap[x3] = [];
      for (var ri = 0; ri < runsByCol[x3].length; ri++) {
        idmap[x3].push(runList.length);
        runList.push({ x: x3, s: runsByCol[x3][ri][0], e: runsByCol[x3][ri][1], ln: runsByCol[x3][ri][2] });
      }
    }
    if (runList.length < 10) return [];
    var parent = new Int32Array(runList.length);
    for (var i0 = 0; i0 < parent.length; i0++) parent[i0] = i0;
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
    for (var x4 = 0; x4 < W - 1; x4++) {
      var ca4 = runsByCol[x4];
      if (!ca4.length) continue;
      for (var i1 = 0; i1 < ca4.length; i1++) {
        var s1 = ca4[i1][0], e1 = ca4[i1][1], l1 = ca4[i1][2], c1 = (s1 + e1) / 2;
        for (var dx = 1; dx <= 2; dx++) {
          if (x4 + dx >= W) continue;
          var cb4 = runsByCol[x4 + dx];
          for (var j1 = 0; j1 < cb4.length; j1++) {
            var s2 = cb4[j1][0], e2 = cb4[j1][1], l2 = cb4[j1][2], c2 = (s2 + e2) / 2;
            var ov = Math.min(e1, e2) - Math.max(s1, s2);
            if ((ov >= 0 && Math.abs(c1 - c2) <= 1.2 * dx + Math.abs(l1 - l2) * 0.5) || Math.abs(c1 - c2) <= 1.1 * dx) {
              var ra = find(idmap[x4][i1]), rb2 = find(idmap[x4 + dx][j1]);
              if (ra !== rb2) parent[rb2] = ra;
            }
          }
        }
        /* 1.1.18 — 활이 음표 기둥(2~4px 두께의 세로 줄기)을 가로지를 때 사슬이 끊기지 않도록
           기둥 폭(≤4열)만큼의 빈틈은 높이가 거의 같은(=기울기 완만한) 획끼리 잇는다. */
        for (var dxb = 3; dxb <= 4; dxb++) {
          if (x4 + dxb >= W) continue;
          var cbb = runsByCol[x4 + dxb];
          for (var jb = 0; jb < cbb.length; jb++) {
            var sb = cbb[jb][0], eb = cbb[jb][1], lb = cbb[jb][2], cb = (sb + eb) / 2;
            var ovb = Math.min(e1, eb) - Math.max(s1, sb);
            if (ovb >= 0 && Math.abs(c1 - cb) <= 0.9 * dxb && Math.abs(l1 - lb) <= 2) {
              var rab = find(idmap[x4][i1]), rbb = find(idmap[x4 + dxb][jb]);
              if (rab !== rbb) parent[rbb] = rab;
            }
          }
        }
      }
    }
    var chainMap = {};
    for (var i2 = 0; i2 < runList.length; i2++) {
      var r0 = find(i2);
      (chainMap[r0] = chainMap[r0] || []).push(runList[i2]);
    }
    /* 3x3 연립방정식 풀이 */
    function solve3(M, v) {
      var a = [[M[0][0], M[0][1], M[0][2], v[0]], [M[1][0], M[1][1], M[1][2], v[1]], [M[2][0], M[2][1], M[2][2], v[2]]];
      for (var i = 0; i < 3; i++) {
        var piv = i;
        for (var r = i + 1; r < 3; r++) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
        if (Math.abs(a[piv][i]) < 1e-9) return null;
        var t = a[i]; a[i] = a[piv]; a[piv] = t;
        for (var r2 = i + 1; r2 < 3; r2++) {
          var f = a[r2][i] / a[i][i];
          for (var c = i; c < 4; c++) a[r2][c] -= f * a[i][c];
        }
      }
      var xv = [0, 0, 0];
      for (var i3 = 2; i3 >= 0; i3--) {
        var ss = a[i3][3];
        for (var c3 = i3 + 1; c3 < 3; c3++) ss -= a[i3][c3] * xv[c3];
        xv[i3] = ss / a[i3][i3];
      }
      return xv;
    }
    /* ③ 사슬 → 활 후보만 골라 포물선 피팅 */
    var arcs = [];
    Object.keys(chainMap).forEach(function (key) {
      var rs = chainMap[key];
      if (rs.length < 5) return;
      var byCol = {};
      for (var q = 0; q < rs.length; q++) { var rx = rs[q].x; (byCol[rx] = byCol[rx] || []).push(rs[q]); }
      var xs = Object.keys(byCol).map(Number).sort(function (a, b) { return a - b; });
      var x0 = xs[0], x1 = xs[xs.length - 1], w = x1 - x0 + 1, ncol = xs.length;
      if (w < sp * 1.15 || w > sp * 30) return;
      if (ncol < Math.max(5, Math.floor(w * 0.7))) return;
      var ymin = 1e9, ymax = -1e9, maxth = 0, cen = [], thk = [];
      for (var q2 = 0; q2 < ncol; q2++) {
        var colr = byCol[xs[q2]], sm = 0, tm = 0;
        for (var q3 = 0; q3 < colr.length; q3++) {
          var cc = (colr[q3].s + colr[q3].e) / 2; sm += cc;
          if (colr[q3].s < ymin) ymin = colr[q3].s;
          if (colr[q3].e > ymax) ymax = colr[q3].e;
          if (colr[q3].ln > tm) tm = colr[q3].ln;
        }
        cen.push(sm / colr.length); thk.push(tm);
        if (tm > maxth) maxth = tm;
      }
      var hpx = ymax - ymin + 1;
      if (hpx > sp * 3.8) return;
      if (maxth > sp * 0.42) return;
      var xm = (x0 + x1) / 2, hw = Math.max(1, (x1 - x0) / 2);
      var S0 = ncol, S1 = 0, S2 = 0, S3 = 0, S4 = 0, T0 = 0, T1 = 0, T2 = 0;
      for (var q4 = 0; q4 < ncol; q4++) {
        var u = (xs[q4] - xm) / hw, u2 = u * u, yv = cen[q4];
        S1 += u; S2 += u2; S3 += u2 * u; S4 += u2 * u2; T0 += yv; T1 += u * yv; T2 += u2 * yv;
      }
      var coef = solve3([[S4, S3, S2], [S3, S2, S1], [S2, S1, S0]], [T2, T1, T0]);
      if (!coef) return;
      var a2 = coef[0], b2 = coef[1], c2v = coef[2];
      var sse = 0;
      for (var q5 = 0; q5 < ncol; q5++) {
        var uu = (xs[q5] - xm) / hw, pr = a2 * uu * uu + b2 * uu + c2v, dv2 = cen[q5] - pr;
        sse += dv2 * dv2;
      }
      var resS = Math.sqrt(sse / ncol) / sp;
      var sagS = Math.abs(a2) / sp;
      if (typeof window !== 'undefined' && window.__ARC_DBG && w < sp * 4 && ncol >= 10) { try { window.__ARC_DBG.push({ dbg: 'ch', top: Math.round(s.top), x0: x0, x1: x1, w: +(w / sp).toFixed(2), ncol: ncol, hpx: hpx, maxth: +(maxth / sp).toFixed(2), res: +resS.toFixed(2), sag: +sagS.toFixed(2), a2: +a2.toFixed(2), b2: +b2.toFixed(2) }); } catch (e) {} }
      if (resS > 0.30) return;
      if (sagS < 0.045) return;   /* 1.1.18 — 앱 캔버스에서 2~3px 높이의 아주 납짝한 작은 활(이웃 16분 두 음 붙임줄)도 잡도록 */
      if (Math.abs(a2) < 1e-6) return;
      var uv = -b2 / (2 * a2);
      if (sagS >= 0.16 && Math.abs(uv) > 0.85) return;    /* 포물선 꼭지점이 활 가운데 근처여야 한다(아주 평평한 짧은 활은 생략) */
      /* 가운데가 양끝보다 두꺼운 테이퍼(빔·줄은 두께가 일정) — 아주 짧은 활은 완화 */
      var midTh = 0, mcnt = 0, endTh = (thk[0] + thk[ncol - 1]) / 2;
      for (var q6 = Math.floor(ncol / 3); q6 <= Math.ceil(2 * ncol / 3) - 1; q6++) { midTh += thk[q6]; mcnt++; }
      midTh = mcnt ? midTh / mcnt : maxth;
      if (w >= sp * 1.6 && midTh < endTh * 1.12 && maxth < endTh + 0.9) return;
      arcs.push({ x0: x0, x1: x1, y0: ymin + ya, y1: ymax + ya, ymid: (ymin + ymax) / 2 + ya,
        w: +(w / sp).toFixed(2), sag: +sagS.toFixed(2), res: +resS.toFixed(2), maxth: +(maxth / sp).toFixed(2), xm: xm, a: a2 });
    });
    if (typeof window !== 'undefined' && window.__ARC_DBG) { try { window.__ARC_DBG.push({ dbg: 'st', top: Math.round(s.top), runs: runList.length, chains: Object.keys(chainMap).length, arcs: arcs.length }); } catch (e) {} }
    if (!arcs.length) return [];
    /* ④ 활 양 끝에 붙는 음표 묶음 찾기 → 붙임줄(tie) / 이음줄(slur) */
    var sorted = sysNotes.slice().sort(function (a, b) { return (a.x - b.x) || (a.y - b.y); });
    var groups = [], groupOf = [];
    sorted.forEach(function (n) {
      var g = groups[groups.length - 1];
      if (g && Math.abs(n.x - g.x) < sp * 0.5) { g.notes.push(n); groupOf.push(groups.length - 1); }
      else { groups.push({ x: n.x, notes: [n] }); groupOf.push(groups.length - 1); }
    });
    var out = [];
    arcs.forEach(function (a) {
      var gl = -1, gr = -1;
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].x <= a.x0 + sp * 0.4 && groups[i].x >= a.x0 - sp * 2.2) gl = i;
      }
      for (var j = groups.length - 1; j >= 0; j--) {
        if (groups[j].x >= a.x1 - sp * 0.4 && groups[j].x <= a.x1 + sp * 2.2) gr = j;
      }
      if (gl < 0 || gr < 0 || gl >= gr) return;
      var spanN = groups[gr].x - groups[gl].x;
      if (spanN > (a.x1 - a.x0) + sp * 2.8) return;
      var sy = 0, sc = 0;
      for (var k = gl; k <= gr; k++) groups[k].notes.forEach(function (n) { sy += n.y; sc++; });
      var above = a.ymid < (sy / Math.max(1, sc));
      a.gl = gl; a.gr = gr; a.above = above;
      if (gr === gl + 1) {
        var cands = [];
        groups[gl].notes.forEach(function (na) { groups[gr].notes.forEach(function (nb) { if (na.m === nb.m) cands.push(na); }); });
        if (cands.length) {
          cands.sort(function (p, q) { return above ? (p.y - q.y) : (q.y - p.y); });
          cands[0].tieNext = true;
          a.type = 'tie'; a.pitch = cands[0].m;
          out.push(a); return;
        }
      }
      for (var k2 = gl; k2 <= gr; k2++) {
        for (var q7 = 0; q7 < groups[k2].notes.length; q7++) {
          if (k2 === gl) groups[k2].notes[q7].slurStart = true; else groups[k2].notes[q7].slurCont = true;
        }
      }
      a.type = 'slur'; a.p1 = groups[gl].notes[0].m; a.p2 = groups[gr].notes[0].m;
      out.push(a);
    });
    if (typeof window !== 'undefined' && window.__ARC_DBG) {
      try { for (var ai = 0; ai < out.length; ai++) window.__ARC_DBG.push({ top: Math.round(s.top), type: out[ai].type, x0: Math.round(out[ai].x0), x1: Math.round(out[ai].x1), ymid: Math.round(out[ai].ymid), gl: out[ai].gl, gr: out[ai].gr, above: out[ai].above, pitch: out[ai].pitch || null }); } catch (e) {}
    }
    return out;
  }

  /* 임계값 하나로 오선·마디·음표를 찾는다 (모두 픽셀 좌표)
     순서: 오선 → 음표 머리 → 마디선(음표 기둥·음자리표를 마디선으로 오인하지 않게) */
  function detectScore(W, H, gray, th) {
    var dark = new Uint8Array(W * H);
    var loose = new Uint8Array(W * H);          /* 흐린 선까지 잡는 느슨한 판(오선 가로 범위용) */
    var thl = Math.min(238, th + 45);
    var i = 0;
    /* 1.1.11 — 페이지 가장자리 ±4%는 장식 액자·테두리(갈색/금색 프레임) 영역이므로 완전히 제외한다.
       악보 내용(오선·음표·가사)은 항상 안쪽 4% 안에 있다. */
    var MX0 = Math.round(W * 0.04), MX1 = Math.round(W * 0.96), MY0 = Math.round(H * 0.04), MY1 = Math.round(H * 0.96);
    for (var yi = 0; yi < H; yi++) {
      var rowIn = yi >= MY0 && yi < MY1;
      for (var xi = 0; xi < W; xi++) {
        var idx = yi * W + xi;
        if (rowIn && xi >= MX0 && xi < MX1) {
          dark[idx] = gray[idx] < th ? 1 : 0;
          loose[idx] = gray[idx] < thl ? 1 : 0;
        }
      }
    }

    /* 가로 오선 후보 줄 */
    var rows = new Int32Array(H);
    for (var y = 0; y < H; y++) {
      var c = 0, base = y * W;
      for (var x = 0; x < W; x++) c += dark[base + x];
      rows[y] = c;
    }
    /* 가로로 길게 이어진 '선'만 오선 후보로 인정한다 — 제목·가사·글자 줄은 짧은 획이라 걸러진다 */
    var runLen = new Int32Array(H);
    for (y = 0; y < H; y++) {
      var base2 = y * W, run2 = 0, best2 = 0, gap2 = 0;
      for (var x2 = 0; x2 < W; x2++) {
        if (dark[base2 + x2]) { run2 += 1 + gap2; gap2 = 0; if (run2 > best2) best2 = run2; }
        else if (run2 > 0 && gap2 < 2) gap2++;
        else { run2 = 0; gap2 = 0; }
      }
      runLen[y] = best2;
    }
    var cand = [];
    for (y = 0; y < H; y++) if (rows[y] > W * 0.22 && runLen[y] >= W * 0.16) cand.push(y);
    var lines = [];
    for (i = 0; i < cand.length; i++) {
      var st = cand[i], en = st;
      while (i + 1 < cand.length && cand[i + 1] - cand[i] <= 2) { i++; en = cand[i]; }
      var lrun = 0;
      for (var yy4 = st; yy4 <= en; yy4++) if (runLen[yy4] > lrun) lrun = runLen[yy4];
      lines.push({ y: (st + en) / 2, t: en - st + 1, run: lrun });
    }
    /* 오선 묶음 (5줄) — 다섯 줄 모두 가로로 충분히 이어져 있어야 한다 */
    var staffs = [];
    var k = 0;
    while (k + 4 < lines.length) {
      var g = [lines[k], lines[k + 1], lines[k + 2], lines[k + 3], lines[k + 4]];
      var gaps = [];
      for (var q = 1; q < 5; q++) gaps.push(g[q].y - g[q - 1].y);
      var mn = Math.min.apply(null, gaps), mx = Math.max.apply(null, gaps);
      if (mx < mn * 1.7 && mn > 3.2 && mn < H / 6) {
        var refRun = 0;
        g.forEach(function (L) { if (L.run > refRun) refRun = L.run; });
        if (g.every(function (L) { return L.run >= refRun * 0.55 && L.run >= W * 0.14; })) {
          /* 1.1.13 — 줄 간격은 평균이 아니라 중앙값(가운데 두 간격의 평균)으로 잡는다.
             기울어진 스캔에서 줄 간격이 네 곳이 조금씩 다를 때 평균이 치우치는 것을 줄입니다. */
          var gs2 = gaps.slice().sort(function (a, b) { return a - b; });
          var medGap = (gs2[1] + gs2[2]) / 2;
          staffs.push({ top: g[0].y, bot: g[4].y, sp: medGap, rawLines: [g[0].y, g[1].y, g[2].y, g[3].y, g[4].y], slope: 0, xRef: W / 2 });
          k += 5; continue;
        }
      }
      k++;
    }
    /* 1.1.11 — 대보표(피아노 Grand Staff) 묶음: 두 오선이 8.3sp 이내로 가깝게 붙어 있으면 한 시스템으로 보고
       윗단(높은음자리표·주선율)만 읽고 아랫단(반주)은 건너뛴다. 한 줄씩 따로 읽어 곡이 반으로 쪼개지지 않게 한다. */
    /* 두 오선 사이 빈틈을 세로로 잇는 연결선(피아노 중괄호·마디선)이 있는지 확인 */
    function staffConnector(up, lo) {
      var ext = up._ext || staffExtent(W, up, loose);
      var g0 = Math.round(up.bot) + 2, g1 = Math.round(lo.top) - 2;
      if (g1 <= g0) return false;
      var gn = g1 - g0 + 1, sp = Math.max(up.sp, lo.sp);
      var ranges = [[Math.max(0, Math.floor(ext.x0 - sp * 5.2)), Math.min(W - 1, Math.ceil(ext.x0 + sp * 2.0))],
                    [Math.max(0, Math.floor(ext.x1 - sp * 2.5)), Math.min(W - 1, Math.ceil(ext.x1 + sp * 1.2))]];
      for (var ri = 0; ri < ranges.length; ri++) {
        for (var x = ranges[ri][0]; x <= ranges[ri][1]; x++) {
          var hit = 0;
          for (var y = g0; y <= g1; y++) if (dark[y * W + x]) hit++;
          if (hit / gn >= 0.60) return true;
        }
      }
      return false;
    }
    staffs.forEach(function (st) { st.slope = 0; st.xRef = W / 2; st.lines = st.rawLines.slice(); st._ext = staffExtent(W, st, loose); fitStaffGeom(W, H, dark, st); st._ext = staffExtent(W, st, loose); });
    var staffGroups = [];
    staffs.forEach(function (st) {
      var pr = staffGroups[staffGroups.length - 1];
      var gap = pr ? (st.top - pr.bottom) : 1e9;
      if (pr && gap > 0 && gap <= Math.max(pr.sp, st.sp) * 11.5 && staffConnector(pr.staves[pr.staves.length - 1], st)) {
        pr.staves.push(st); pr.bottom = st.bot;
      } else staffGroups.push({ staves: [st], top: st.top, bottom: st.bot, sp: st.sp });
    });
    var melodyStaffs = [], grandGroups = 0, skippedStaves = 0;
    staffGroups.forEach(function (gr) {
      if (gr.staves.length > 1) { grandGroups++; skippedStaves += gr.staves.length - 1; }
      melodyStaffs.push(gr.staves[0]);
    });
    var systems = [], allNotes = [];
    if (typeof window !== 'undefined' && window.__DS_DBG) { try { window.__DS_DBG.push({ staffs: staffs.length, groups: staffGroups.length, melody: melodyStaffs.length, grand: grandGroups, skipped: skippedStaves }); } catch (e) {} }
    var carryTS = null;   /* 1.1.19 — 앞 오선에서 읽은 박자표를 박자표가 없는 다음 오선에 이어 준다(6/8 등) */
    melodyStaffs.forEach(function (s) {
      var ext = s._ext || staffExtent(W, s, loose);
      if (typeof window !== 'undefined' && window.__DS_DBG) { try { window.__DS_DBG.push({ ext: { x0: Math.round(ext.x0), x1: Math.round(ext.x1) }, sp: s.sp, w: W }); } catch (e) {} }
      /* 오선이 실제로 없는 영역(제목·가사·여백·장식)과 너무 짧은 조각은 완전히 무시한다 */
      if (ext.x1 - ext.x0 < Math.max(W * 0.18, s.sp * 9)) return;
      var slopePad = Math.ceil(Math.abs(s.slope || 0) * (ext.x1 - ext.x0) / 2) + 2;
      var top = Math.max(0, Math.round(s.top - slopePad)), bot = Math.min(H - 1, Math.round(s.bot + slopePad));

      /* ---------- 1) 음표 머리 ---------- */
      /* 덧줄(최대 3~4개)까지 볼 수 있는 오선 위아래 좁은 띠만 본다 — 가사·코드 영역은 제외 */
      /* 1.1.19 — 높은 음역(D♭6 등 오선 위 2.5sp)까지 들어오도록 위 여유를 3.3sp로(아래는 2.4sp 유지) */
      var y0 = Math.max(0, Math.round(s.top - s.sp * 3.3 - slopePad));
      var y1 = Math.min(H - 1, Math.round(s.bot + s.sp * 2.4 + slopePad));
      var hh = y1 - y0 + 1;
      var raw = new Uint8Array(W * hh);    /* 오선 줄 그대로 (음표 밀도 판정) */
      var strip = new Uint8Array(W * hh);  /* 오선 줄만 지운 판 (머리 모양·중심 판정) */
      for (var yy2 = y0; yy2 <= y1; yy2++) {
        var rowBase = (yy2 - y0) * W;
        for (var xx = 0; xx < W; xx++) {
          var isLine = false;
          for (var li = 0; li < 5; li++) {
            if (Math.abs(yy2 - staffLineY(s, li, xx)) <= Math.max(1.2, s.sp * 0.18)) { isLine = true; break; }
          }
          /* 오선이 그어진 가로 범위(ext) 밖의 픽셀은 아예 0으로 지워 인식 대상에서 뺀다 */
          var inX = (xx >= Math.floor(ext.x0) && xx <= Math.ceil(ext.x1));
          raw[rowBase + xx] = inX ? dark[yy2 * W + xx] : 0;
          if (!isLine) strip[rowBase + xx] = inX ? dark[yy2 * W + xx] : 0;
        }
      }
      /* 1.1.9 — 오선 줄을 '지우되' 글자가 줄을 가로지르면 그 픽셀은 남김(rstrip).
         예전 strip 은 줄 행을 통째로 지워 속빈/속찬 머리·쉼표·빔처럼 줄을 가로지르는 기호의 모양을 끊었다.
         판정: 줄 행의 픽셀이라도 바로 위·아래 줄 두께 바깥(±1~2행)의 좌우 ±2열 안에 잉크가 있으면(글자가 줄을 관통) 남긴다. */
      var rstrip = new Uint8Array(W * hh);
      (function () {
        var tolL = Math.max(1.8, s.sp * 0.24), tolR = Math.ceil(tolL), skip = tolR + 1;
        for (var by = 0; by < hh; by++) {
          var ay = by + y0;
          for (var x3 = 0; x3 < W; x3++) {
            if (!raw[by * W + x3]) continue;
            var li3 = -1;
            for (var l3 = 0; l3 < 5; l3++) if (Math.abs(ay - staffLineY(s, l3, x3)) <= tolL) { li3 = l3; break; }
            if (li3 < 0) { rstrip[by * W + x3] = 1; continue; }
            var keep = false;
            for (var k3 = 0; k3 < 2 && !keep; k3++) {
              var b3u = by - skip - k3, b3d = by + skip + k3;
              for (var dx3 = -2; dx3 <= 2 && !keep; dx3++) {
                var xx3 = x3 + dx3;
                if (xx3 < 0 || xx3 >= W) continue;
                if (b3u >= 0 && raw[b3u * W + xx3]) keep = true;
                if (b3d < hh && raw[b3d * W + xx3]) keep = true;
              }
            }
            if (keep) rstrip[by * W + x3] = 1;
          }
        }
      })();
      var ii = (function (a) {
        var t = new Int32Array((W + 1) * (hh + 1));
        for (var ry = 0; ry < hh; ry++) {
          var run = 0;
          for (var rx = 0; rx < W; rx++) {
            run += a[ry * W + rx];
            t[(ry + 1) * (W + 1) + (rx + 1)] = t[ry * (W + 1) + (rx + 1)] + run;
          }
        }
        return t;
      })(raw);
      function boxC(t, x1, ya, x2, yb) {
        var cx1 = Math.max(0, x1), cy1 = Math.max(0, ya), cx2 = Math.min(W - 1, x2), cy2 = Math.min(hh - 1, yb);
        if (cx2 <= cx1 || cy2 <= cy1) return { s: 0, n: 0 };
        var v = t[(cy2 + 1) * (W + 1) + (cx2 + 1)] - t[cy1 * (W + 1) + (cx2 + 1)]
          - t[(cy2 + 1) * (W + 1) + cx1] + t[cy1 * (W + 1) + cx1];
        return { s: v, n: (cx2 - cx1 + 1) * (cy2 - cy1 + 1) };
      }
      /* 보(beam)처럼 가로로 길게 이어진 검은 줄은 음표 머리가 아니다 */
      function rowRun(y, x) {
        var a = x, b = x;
        while (a > 0 && strip[y * W + a - 1]) a--;
        while (b < W - 1 && strip[y * W + b + 1]) b++;
        return b - a + 1;
      }
      var rx0 = Math.max(2, Math.round(s.sp * 0.60));
      var ry0 = Math.max(1.5, Math.round(s.sp * 0.34));
      var cands = [];
      var cxMin = Math.max(rx0, Math.floor(ext.x0) + rx0);
      var cxMax = Math.min(W - rx0 - 1, Math.ceil(ext.x1) - rx0);
      for (var cy2 = 0; cy2 < hh; cy2++) {
        for (var cx2 = cxMin; cx2 <= cxMax; cx2++) {
          if (!raw[cy2 * W + cx2]) continue;
          var b = boxC(ii, cx2 - rx0, cy2 - ry0, cx2 + rx0, cy2 + ry0);
          if (!b.n) continue;
          /* 오선 밖(위·아래)은 가사·코드 이름 같은 글자가 많다 — 훨씬 진한 것만 음표로 본다 */
          var cy2a = cy2 + y0;
          var outside = cy2a < staffLineY(s, 0, cx2) - s.sp * 0.4 || cy2a > staffLineY(s, 4, cx2) + s.sp * 0.4;
          /* 1.1.9 — 오선 안 후보 밀도 문턱 0.48 → 0.34: 속빈 머리(2분·온음표)는 고리 모양이라 중심 상자 밀도가 0.35~0.42 밖에 안 된다.
             머리가 아닌 후보는 뒤의 headHeightOk(높이·면적·네 낲루)와 속찬/속빈 구분(interiorFill)이 걸러 낸다. */
          if (b.s / b.n < (outside ? 0.45 : 0.34)) continue;
          if (rowRun(cy2, cx2) > s.sp * 2.8) continue;
          cands.push({ x: cx2, y: cy2, d: b.s / b.n });
        }
      }
      /* 한 음표 머리에서 여러 점이 잡히므로 가장 진한 점만 남긴다 */
      cands.sort(function (a2, b2) { return b2.d - a2.d; });
      var picked = [];
      for (var pi = 0; pi < cands.length && picked.length < 500; pi++) {
        var cd = cands[pi], dup = false;
        for (var pj = 0; pj < picked.length; pj++) {
          if (Math.abs(picked[pj].x - cd.x) < s.sp * 1.05 && Math.abs(picked[pj].y - cd.y) < s.sp * 0.8) { dup = true; break; }
        }
        if (!dup) picked.push(cd);
      }
      /* 음자리표·박자표처럼 한 좁은 세로줄에 여러 덩어리가 위아래로 쌓인 것은 음표가 아니다.
         1.1.9 — 이 규칙은 머리부(왼쪽 음자리표·박자표 자리)에만 적용한다. 빔·기둥이 음표 머리와
         같은 x 근처에 잡혀 진짜 음표까지 함께 지워지던 것을 막는다. */
      for (var q1 = 0; q1 < picked.length; q1++) {
        if (picked[q1].bad || picked[q1].x > ext.x0 + s.sp * 9) continue;
        var grp = [picked[q1]];
        for (var q2 = q1 + 1; q2 < picked.length; q2++) {
          if (!picked[q2].bad && Math.abs(picked[q2].x - picked[q1].x) < s.sp * 1.8) grp.push(picked[q2]);
        }
        if (grp.length >= 3) {
          var ymin = 1e9, ymax = -1e9;
          grp.forEach(function (o) { if (o.y < ymin) ymin = o.y; if (o.y > ymax) ymax = o.y; });
          if (ymax - ymin > s.sp * 2.2) grp.forEach(function (o) { o.bad = 1; });
        }
      }
      picked = picked.filter(function (o) { return !o.bad; });
      /* 1.1.9 — 마디선·굵은 세로줄 위에 잡힌 후보는 음표가 아니다: 그 열이 오선 높이를 거의 꽉 채우면 버린다.
         (음표 머리 중심 열은 기둥(±0.6sp)과 떨어져 있어 이 규칙에 걸리지 않는다) */
      picked = picked.filter(function (p) {
        var col = Math.round(p.x), dd = 0, nn = 0;
        if (col < 0 || col >= W) return true;
        for (var yy = top; yy <= bot; yy++) { nn++; if (dark[yy * W + col]) dd++; }
        return dd < nn * 0.72;
      });
      /* 머리 중심 다듬기 — 기둥·오선 줄에 흔들리지 않게 머리의 위·아래 끝의 가운데.
         1.1.11 — 세로 잉크 '최장 연속 구간'이 머리와 겹쳐 길 때만 기둥 열로 본다. 예전에는 ±2.2sp 창의
         위·아래 끝을 min/max 로 재서, 머리 위 빔(beam)이 창 안에 들어오면 멀쩡한 머리까지 기둥으로
         오인해 refOk=false 로 버려졌다(실제 대중가요 악보에서 8분·16분 빔 음표가 대거 누락). */
      function refineHead(p) {
        p._xi = p.x; p._yi = p.y;
        /* 1.1.16 — 머리 중심 다듬기 개선: 열마다 '머리와 겹치는 연속 잉크 구간'만 보고,
           창(±0.78sp)을 벗어난 기둥 윗자락·빔 조각이 b2 를 부풀리지 않게 했다.
           (예: 위 음표 기둥이 다음 줄 머리 아랫변을 1px 스쳐 중심이 반 칸 아래로 밀리던 문제) */
        var sp = s.sp;
        var xa = Math.max(0, Math.round(p.x - sp * 0.75)), xb = Math.min(W - 1, Math.round(p.x + sp * 0.75));
        var ya = Math.max(0, Math.round(p.y - sp * 0.80)), yb = Math.min(hh - 1, Math.round(p.y + sp * 0.80));
        var yaF = Math.max(0, Math.round(p.y - sp * 2.4)), ybF = Math.min(hh - 1, Math.round(p.y + sp * 2.4));
        var t2 = -1, b2 = -1, mnx = 1e9, mxx = -1;
        for (var xx3 = xa; xx3 <= xb; xx3++) {
          /* 이 열에서 [p.y±0.5sp] 와 겹치는 가장 긴 연속 잉크 구간(1px 빈틈 허용)을 찾는다 */
          var ct = -1, cb = -1, bestOv = 0;
          var run = 0, gap = 0, rst = -1;
          for (var yf = yaF; yf <= ybF + 1; yf++) {
            var ink = (yf <= ybF) && rstrip[yf * W + xx3];
            if (ink) {
              if (run === 0) rst = yf;
              run += 1 + gap; gap = 0;
            } else if (run > 0 && gap < 1) gap++;
            else if (run > 0) {
              var tEnd = yf - 1 - gap;
              var ov = Math.min(tEnd, p.y + sp * 0.5) - Math.max(rst, p.y - sp * 0.5);
              if (ov > bestOv) { bestOv = ov; ct = rst; cb = tEnd; }
              run = 0; gap = 0;
            } else { run = 0; gap = 0; }
          }
          if (ct < 0 || cb <= ct) continue;
          /* 기둥 열: 구간이 머리보다 훨씬 길다(>1.42sp) → 건너뛴다 */
          if ((cb - ct + 1) / sp > 1.42) continue;
          /* 머리 구간은 창(±0.80sp) 안의 잉크만 반영 */
          var cta = Math.max(ct, ya), cba = Math.min(cb, yb);
          if (cba <= cta) continue;
          if (t2 < 0 || cta < t2) t2 = cta;
          if (cba > b2) b2 = cba;
          if (xx3 < mnx) mnx = xx3;
          if (xx3 > mxx) mxx = xx3;
        }
        if (t2 >= 0 && b2 > t2) {
          p.refOk = true;
          p.y = (t2 + b2) / 2; if (mxx > mnx) p.x = (mnx + mxx) / 2;
        } else p.refOk = false;
      }
      picked.forEach(function (p) { refineHead(p); });
      /* 1.1.17 — 머리 중심을 다듬은 뒤 다시 확인: 굵은 마디선·겹세로줄 열로 스냅된 후보는 음표가 아니다
         (예: 이 곡 끝마디 굵은 끝세로줄에 붙어 있던 페르마타 자리가 속빈 음표로 잡히던 것). */
      picked = picked.filter(function (p) {
        var cols2 = [Math.round(p.x), Math.round(p._xi)];
        for (var ci2 = 0; ci2 < cols2.length; ci2++) {
          var col = cols2[ci2], dd = 0, nn = 0;
          if (col < 0 || col >= W) continue;
          for (var yy = top; yy <= bot; yy++) { nn++; if (dark[yy * W + col]) dd++; }
          if (dd >= nn * 0.72) return false;
        }
        return true;
      });

      /* ---------- 1.5) 머리부(음자리표·조표·박자표) 끝 = 실제 첫 음이 시작되는 자리 (1.1.8) ----------
         인쇄 악보는 첫 마디 왼쪽에 음자리표·조표·박자표가 오선 시작(x0)부터 놓인다. 예전에는 이 머리부를
         첫 마디(bars[0])의 왼쪽 끝으로 잡아 커서가 음자리표에서 대기하고, 조표 임시표·박자표 숫자까지 음표로
         읽어 첫 음이 뒤늦게 울렸다. 후보(음표 머리)를 왼쪽부터 훑으며 '기둥 있는 음표(또는 온음표 링)'가 처음
         나오는 곳 앞까지를 머리부로 보고, 그 뒤부터를 첫 마디·음표로 삼는다. */
      function stemSpOfEx(p) {                     /* 머리 옆에 붙은 기둥: 길이(sp)와 '머리에 실제로 붙어 있는지' */
        var best = 0, bTop = 0, bBot = 0, bsx = -1;
        var ya = Math.max(0, Math.round(p.y + y0 - s.sp * 3.7)), yb = Math.min(H - 1, Math.round(p.y + y0 + s.sp * 3.7));
        var xa = Math.max(0, Math.round(p.x - s.sp * 0.85)), xb = Math.min(W - 1, Math.round(p.x + s.sp * 0.85));
        for (var sx4 = xa; sx4 <= xb; sx4++) {
          var run = 0, bestRun = 0, gap = 0, rtop = 0, rbot = 0, rst = 0;
          for (var sy4 = ya; sy4 <= yb; sy4++) {
            if (dark[sy4 * W + sx4]) { if (!run) rst = sy4; run += 1 + gap; gap = 0; if (run > bestRun) { bestRun = run; rtop = rst; rbot = sy4; } }
            else if (run > 0 && gap < 1) gap++;
            else { run = 0; gap = 0; }
          }
          if (bestRun > best) { best = bestRun; bTop = rtop; bBot = rbot; bsx = sx4; }
        }
        var len = best / s.sp, cyP = p.y + y0;
        var up = (bTop + bBot) / 2 < cyP;
        var attached = best > 0 && (up ? (bBot >= cyP - s.sp * 0.75 && bBot <= cyP + s.sp * 1.05)
                                       : (bTop <= cyP + s.sp * 0.75 && bTop >= cyP - s.sp * 1.05));
        /* 1.1.16 — 화음·공유 기둥(기둥이 머리 반대편까지 길게 이어짐)은 '느슨한' 조건으로 따로 인정한다 */
        var loose = best > 0 && bTop <= cyP + s.sp * 0.95 && bBot >= cyP - s.sp * 0.95 && Math.max(cyP - bTop, bBot - cyP) >= s.sp * 1.8;
        return { len: len, attached: attached, loose: loose, up: up, x: bsx };
      }
      function stemSpOf(p) { return stemSpOfEx(p).len; }
      function inkBoxOf(p, halfW, halfH2) {        /* p 주변 strip(오선 줄 제거) 잉크의 가로·세로 폭(sp) */
        var xa = Math.max(0, Math.round(p.x - halfW)), xb = Math.min(W - 1, Math.round(p.x + halfW));
        var ya = Math.max(0, Math.round(p.y - halfH2)), yb = Math.min(hh - 1, Math.round(p.y + halfH2));
        var mnx = 1e9, mxx = -1, mny = 1e9, mxy = -1;
        for (var by = ya; by <= yb; by++) {
          for (var bxx = xa; bxx <= xb; bxx++) {
            if (strip[by * W + bxx]) {
              if (bxx < mnx) mnx = bxx; if (bxx > mxx) mxx = bxx;
              if (by < mny) mny = by; if (by > mxy) mxy = by;
            }
          }
        }
        return mxx < 0 ? { w: 0, h: 0 } : { w: (mxx - mnx + 1) / s.sp, h: (mxy - mny + 1) / s.sp };
      }
      /* 1.1.16 — 오선 밖(위·아래 0.8sp 초과) 후보는 덧줄(ledger line) 위/아래에 있어야 음표다.
         코다(⊕)·세뇨(𝄋) 같은 오선 위 기호는 덧줄 없이 떠 있어 이 검사에서 걸러진다. */
      function ledgerOk(p) {
        var sp = s.sp, cy = p.y + y0, xi = Math.round(p.x);
        if (xi < 0 || xi >= W) return false;
        if (cy >= s.top - sp * 1.6 && cy <= s.bot + sp * 1.6) return true;   /* 오선 가장자리에서 1.6sp 안쪽은 덧줄 없이도 정상 음역 */
        var above = cy < s.top - sp * 1.6;
        var loY = Math.round((above ? s.top - sp * 4.5 : s.bot - sp * 0.6) - y0), hiY = Math.round((above ? s.top + sp * 0.4 : s.bot + sp * 4.5) - y0);
        loY = Math.max(0, loY); hiY = Math.min(hh - 1, hiY);
        var r0 = Math.max(0, Math.round(p.y - sp * 1.25)), r1 = Math.min(hh - 1, Math.round(p.y + sp * 1.25));
        for (var yy = Math.max(r0, loY); yy <= Math.min(r1, hiY); yy++) {
          if (!rstrip[yy * W + xi]) continue;
          var a = xi, b = xi;
          while (a > 0 && rstrip[yy * W + a - 1]) a--;
          while (b < W - 1 && rstrip[yy * W + b + 1]) b++;
          if ((b - a + 1) / sp < 1.05) continue;
          /* 1.1.19 — 덧줄은 음표 머리 좌우로 고르게 걸쳐야 한다(글자 획 한쪽이 뻗은 것을 덧줄로 보지 않게) */
          if (a > xi - Math.round(sp * 0.35) || b < xi + Math.round(sp * 0.35)) continue;
          /* 1.1.16 — 두께는 줄의 '양 끝'에서 잰다(음표 머리 한가운데 xi 에서 재면 머리 두께가 나와 항상 실패).
             덧줄은 끝이 얇고(≤0.4sp), 빔·기호는 끝도 두껍다. */
          var ecols = [Math.min(b - 2, a + 2), Math.max(a + 2, b - 2)], tmin = 9;
          for (var eci = 0; eci < 2; eci++) {
            var col = ecols[eci];
            if (col < 0 || col >= W) continue;
            var t0 = yy; while (t0 > 0 && raw[(t0 - 1) * W + col]) t0--;
            var t1 = yy; while (t1 < hh - 1 && raw[(t1 + 1) * W + col]) t1++;
            var th = (t1 - t0 + 1) / sp;
            if (th < tmin) tmin = th;
          }
          if (tmin <= 0.4) return true;
        }
        return false;
      }
      /* 1.1.16 — 쉼표 글리프(4분 쉼표의 지그재그 등)가 음표로 오인되는 것을 막기 위한 사전 판별:
         마디선·기둥 같은 긴 세로줄과 구분하기 위해, 후보 주변(±0.9sp)의 세로 잉크 폭이
         머리(≤1.4sp)보다 뚜렷하게 길고(>1.75sp) 머리처럼 둥글지 않으면 쉼표 후보로 본다. */
      function isRestGlyph(p) {
        var xa = Math.max(0, Math.round(p.x - s.sp * 0.75)), xb = Math.min(W - 1, Math.round(p.x + s.sp * 0.75));
        var ya = Math.max(0, Math.round(p.y - s.sp * 1.9)), yb = Math.min(hh - 1, Math.round(p.y + s.sp * 1.9));
        var best = 0;
        for (var xx = xa; xx <= xb; xx++) {
          var run = 0, gap = 0;
          for (var yy = ya; yy <= yb; yy++) {
            if (strip[yy * W + xx]) { run += 1 + gap; gap = 0; if (run > best) best = run; }
            else if (run > 0 && gap < 1) gap++;
            else { run = 0; gap = 0; }
          }
        }
        return best / s.sp > 1.9;
      }
      /* 1.1.16 — 머리 가로 폭 검사: 줄 위가 아닌 행(±0.28·0.4·0.5sp)에서 후보 중심 양쪽의 잉크 폭이
         머리 폭(≈1.0~1.3sp)에 닿아야 한다. 빔 끝조각·깃발(0.5~0.9sp)은 여기서 걸러진다. */
      function headWidthOk(p) {
        var sp = s.sp, best = 0;
        var offs = [0.18, 0.3, 0.45];
        for (var oi = 0; oi < 3; oi++) {
          for (var sg = -1; sg <= 1; sg += 2) {
            var yy = Math.round(p.y + sg * offs[oi] * sp);
            if (yy < 0 || yy >= hh) continue;
            var ay = yy + y0, onLine = false;
            for (var li = 0; li < 5; li++) if (Math.abs(ay - staffLineY(s, li, p.x)) <= Math.max(1.2, sp * 0.18)) { onLine = true; break; }
            if (onLine) continue;
            var xa = Math.max(0, Math.round(p.x - sp * 1.05)), xb = Math.min(W - 1, Math.round(p.x + sp * 1.05));
            var lf = -1, rt = -1;
            for (var xx = xa; xx <= xb; xx++) if (strip[yy * W + xx]) { lf = xx; break; }
            for (var xx2 = xb; xx2 >= xa; xx2--) if (strip[yy * W + xx2]) { rt = xx2; break; }
            if (lf >= 0 && rt >= lf) { var w = (rt - lf + 1) / sp; if (w > best) best = w; }
          }
        }
        return best >= 0.95;
      }
      /* 1.1.16 — 후보 자리가 쉼표 글리프(4분 쉼표 지그재그·8/16분 쉼표) 모양이면 음표가 아니다.
         쉼표 글리프가 음표로 둔갑하면 그 자리를 '음표 머리'로 막아 진짜 쉼표 검출까지 막아버린다. */
      function restShapedAt(p) {
        var sp = s.sp;
        var xi = Math.round(p.x), yi = Math.round(p.y);
        if (xi < 1 || xi >= W - 1 || yi < 1 || yi >= hh - 1) return false;
        var sx0 = -1, sy0 = -1, r = Math.max(2, Math.round(sp * 0.45));
        for (var dy = 0; dy <= r && sx0 < 0; dy++) {
          for (var dx = -r; dx <= r; dx++) {
            var xx = xi + dx;
            if (xx < 0 || xx >= W) continue;
            var ya1 = yi + dy, ya2 = yi - dy;
            if (ya1 >= 0 && ya1 < hh && rstrip[ya1 * W + xx]) { sx0 = xx; sy0 = ya1; break; }
            if (ya2 >= 0 && ya2 < hh && rstrip[ya2 * W + xx]) { sx0 = xx; sy0 = ya2; break; }
          }
        }
        if (sx0 < 0) return false;
        var seen = {}, stack = [sx0, sy0], area = 0, mnx = sx0, mxx = sx0, mny = sy0, mxy = sy0, big = false;
        var maxArea = Math.round(sp * sp * 3.4);
        seen[sy0 * W + sx0] = 1;
        while (stack.length) {
          var cy = stack.pop(), cx = stack.pop(); area++;
          if (cx < mnx) mnx = cx; if (cx > mxx) mxx = cx; if (cy < mny) mny = cy; if (cy > mxy) mxy = cy;
          if (area > maxArea || mxx - mnx > sp * 3.0 || mxy - mny > sp * 4.2) { big = true; break; }
          for (var d4 = 0; d4 < 4; d4++) {
            var nx = cx + (d4 === 0 ? 1 : d4 === 1 ? -1 : 0), ny = cy + (d4 === 2 ? 1 : d4 === 3 ? -1 : 0);
            if (nx < 0 || nx >= W || ny < 0 || ny >= hh) continue;
            if (seen[ny * W + nx]) continue;
            if (rstrip[ny * W + nx]) { seen[ny * W + nx] = 1; stack.push(nx, ny); }
          }
        }
        if (big || area < 6) return false;
        var wS = (mxx - mnx + 1) / sp, hS = (mxy - mny + 1) / sp, fill2 = area / ((mxx - mnx + 1) * (mxy - mny + 1));
        if (hS <= 0.85 && hS >= 0.4 && wS >= 0.55 && wS <= 1.7 && wS >= hS * 1.45 && fill2 >= 0.62 && area >= sp * sp * 0.2) return true;
        if (hS >= 2.3 && hS <= 3.35 && wS >= 0.5 && wS <= 1.8 && fill2 <= 0.78 && area >= sp * sp * 0.22) return true;
        if (hS >= 1.0 && hS < 2.3 && wS >= 0.5 && wS <= 1.8 && fill2 <= 0.78 && area >= sp * sp * 0.10) return true;
        return false;
      }
      /* 1.1.17 — 기둥 없는 속빈 머리(온음표) 판정 보조: 머리 중심 둘레 8방향(0.38~0.66sp)에 잉크 고리가
         있어야 한다. 빔 끝·붙임줄(아래 활)·기둥 끝자락이 만든 유령 '속빈 머리'는 한쪽에만 잉크가 있어 걸러진다. */
      function ringOk(p) {
        var sp = s.sp, hit = 0;
        for (var kk = 0; kk < 8; kk++) {
          var ang = kk * Math.PI / 4, dx = Math.cos(ang), dy = Math.sin(ang), okk = false;
          for (var rr = sp * 0.38; rr <= sp * 0.68 && !okk; rr += 0.5) {
            var xx = Math.round(p.x + dx * rr), yy = Math.round(p.y + dy * rr);
            if (xx < 0 || xx >= W || yy < 0 || yy >= hh) continue;
            if (rstrip[yy * W + xx]) okk = true;
          }
          if (okk) hit++;
        }
        return hit >= 7;
      }
      function isNoteHead(p) {
        /* 1.1.9 — 머리 모양(높이·면적·네 낲루 잉크, 속찬/속빈 구분)을 함께 본다. 쉼표·꼬리 획·빔은 머리가 아니다.
           1.1.11 — 기둥 없는 기호는 '속 빈 온음표 링'만 인정한다(쉼표 덩어리·글자를 음표로 오인 금지). */
        if (typeof headHeightOk === 'function' && !headHeightOk(p)) return false;
        if (typeof headWidthOk === 'function' && !headWidthOk(p)) return false;
        if (!ledgerOk(p)) return false;
        var fc = (typeof headFillClass === 'function') ? headFillClass(p) : 0;
        if (fc < 0) return false;
        /* 1.1.16 — 기둥은 머리에 실제로 붙어 있어야 한다(옆 마디선·다른 음표 기둥을 기둥으로 세던 것 방지) */
        var ssp = stemSpOfEx(p);
        if (ssp.len >= 2.6 && ssp.attached) return fc !== 1 || ringOk(p);     /* 기둥 있는 음표(4분·2분·8분·16분; 속빈 머리는 고리 모양 확인) */
        if (fc !== 1) return false;                          /* 기둥 없는 속찬 덩어리는 음표가 아니다 */
        var bb = inkBoxOf(p, s.sp * 0.95, s.sp * 1.25);       /* 기둥 없는 온음표: 속 빈 둥근 링 */
        /* 1.1.12 — inkBoxOf 는 이미 sp 단위(÷s.sp)로 돌려주므로 픽셀(sp×)이 아니라 sp 배수와 비교한다(예전엔 1.25sp 를 s.sp*0.95=15px 과 비교해 항상 거짓 → 기둥 없는 온음표가 통째로 버려졌다) */
        return bb.w >= 0.95 && bb.w <= 1.65 && bb.h >= 0.55 && bb.h <= 1.25 && ringOk(p);
      }
      /* 1.1.11 — 머리부(음자리표·조표·박자표) 경계와 조표 개수.
         예전에는 picked(비음표 후보 포함)의 마지막 x로 머리부 끝을 잡아, 마디 시작 쉼표까지 머리부로 먹거나
         조표를 못 읽어 C장조로 재생했다. 이제 음자리표 끝 → 조표(♭/♯ 줄기) → 박자표 폭만큼만 머리부로 본다. */
      /* 1.1.13 — 음자리표 판별: 높은음(G)자리 · 낮은음(F)자리 · 가온(C)자리.
         · 높은음자리표: 오선 위 꼬리(-1.5sp)에서 맨 아래줄 아래(>4.55줄)까지 —— 전체 높이 ≥5줄
         · 낮은음자리표: 위쪽 0~1줄에서 2~3줄 사이에 몸통, 오른쪽 두 점(4줄 F3 선 위·아래)
         · 가온음자리표: 가운데 줄(2줄)을 중심으로 위·아래 대칭(0.2~3.9줄) */
      function detectClef() {
        var sp = s.sp;
        var xa = Math.max(0, Math.floor(ext.x0) - 1), xb = Math.min(W - 1, Math.ceil(clefEnd) + 1);
        var wc = xb - xa + 1;
        if (wc < sp * 1.2) return { type: 'treble' };
        var cpad = Math.ceil(Math.abs(s.slope || 0) * W / 2) + 3;
        var ya = Math.max(0, Math.round(s.top - sp * 2.3 - y0 - cpad)), yb = Math.min(hh - 1, Math.round(s.bot + sp * 2.3 - y0 + cpad));
        /* 1.1.13 — 음자리표 판별은 글리프 연결성 대신 '줄별 잉크 분포'로 한다.
           오선 줄 행(가로 전체를 덮는 행)은 빼고, 음자리표가 차지하는 세로 범위(위끝·아래끝)와
           잉크 무게중심(줄 인덱스)을 잰다.
             · 높은음자리표(G): 위 꼬리(-1~-2줄)에서 맨 아래줄 아래(>4.4줄)의 꼬리·방울까지 — 높이 ≥5.2줄
             · 낮은음자리표(F): 위 0~0.5줄에서 2~3줄에서 끝, 잉크가 위쪽에 몰림(중심 ≤1.85줄)
             · 가온음자리표(C): 가운데 줄(2줄) 중심으로 위·아래 대칭(중심 2.0±0.55, 높이 1.8~4.3줄) */
        var mn = -1, mx = -1, sumY = 0, sumW = 0, ink = 0;
        for (var yy = ya; yy <= yb; yy++) {
          var cnt = 0, base = yy * W;
          for (var x = xa; x <= xb; x++) if (raw[base + x]) cnt++;
          if (cnt >= wc * 0.72) continue;                 /* 오선 줄 행 */
          if (cnt >= Math.max(3, Math.round(wc * 0.12))) {
            if (mn < 0) mn = yy;
            mx = yy;
            sumY += (yy + y0) * cnt; sumW += cnt; ink += cnt;
          }
        }
        if (mn < 0 || !sumW) return { type: 'treble' };
        var top0 = staffLineY(s, 0, (xa + xb) / 2);
        var topIdx = (mn + y0 - top0) / sp, botIdx = (mx + y0 - top0) / sp;
        var cIdx = (sumY / sumW - top0) / sp;
        var hIdx = botIdx - topIdx;
        var type = 'treble';
        if (botIdx > 4.45 && hIdx >= 5.2) type = 'treble';
        else if (hIdx >= 1.8 && hIdx <= 4.3 && Math.abs(cIdx - 2.0) <= 0.55 && botIdx <= 4.1) type = 'alto';
        else if (hIdx < 4.6 && botIdx <= 4.3 && cIdx <= 1.85) type = 'bass';
        return { type: type, topIdx: +topIdx.toFixed(2), botIdx: +botIdx.toFixed(2), hIdx: +hIdx.toFixed(2), cIdx: +cIdx.toFixed(2), ink: ink, clefEnd: Math.round(clefEnd), ext0: Math.round(ext.x0) };
      }
      var clefEnd = clefEndX(strip, W, hh, y0, ext, s);
      var clefInfo = detectClef();
      var clefType = clefInfo.type;
      var clefBase = clefType === 'bass' ? 18 : (clefType === 'alto' ? 24 : 30);
      var keySig = detectKeySignature(dark, W, H, ext, s, clefEnd, ext.x0 + s.sp * 12.5);
      var lastKeyX = keySig.at.length ? keySig.at[keySig.at.length - 1] : clefEnd;
      /* 1.1.17 — 머리부 끝은 '조표 끝 + 조금'에서 시작해, 박자표 글리프(숫자 짝·공통박자 C)가 있으면
         그 글리프의 오른쪽 끝까지만 머리부로 본다.
         예전(1.1.16)은 조표 끝에서 3.9sp(53px)를 무조건 머리부로 잡아, 조표 바로 뒤에 첫 음이 바짝 붙은
         줄(이 곡 25마디: D.C. al Coda 마디 첫 2분음표가 조표 끝 2.2sp 뒤)에서 첫 음을 머리부로 착각해 버렸다. */
      var headerBase = lastKeyX + s.sp * (keySig.at.length ? 1.15 : 1.35);
      if (headerBase < ext.x0 + s.sp * 4.2) headerBase = ext.x0 + s.sp * 4.2;
      var timeSig = detectTimeSignature(rstrip, raw, y0, hh, W, s, ext, lastKeyX, lastKeyX + s.sp * 9.0);
      /* 1.1.17 — 머리부 박자표는 via 'digits'(숫자 짝) 또는 'C'(공통박자, 높이 1.5~2.65sp)만 인정한다.
         구멍 개수 휴리스틱(via 'fallback')은 음표·쉼표를 4/4로 오인할 수 있어 머리부 판정에는 쓰지 않는다. */
      var tsCok = function (ts) { return !!(ts && ts.via === 'C' && ts.wS >= 0.85 && ts.wS <= 2.1 && ts.hSp >= 1.7 && ts.hSp <= 2.3); };
      var tsOk = !!(timeSig && timeSig.found && timeSig.x0 != null &&
        ((timeSig.via === 'digits' && timeSig.score >= 0.42) || tsCok(timeSig)));
      var headerEnd = tsOk ? Math.min(W - 1, timeSig.x1 + s.sp * 0.55) : headerBase;
      if (headerEnd < headerBase) headerEnd = headerBase;
      if (headerEnd > ext.x0 + s.sp * 16.0) headerEnd = ext.x0 + s.sp * 16.0;
      if (tsOk) carryTS = { num: timeSig.num, den: timeSig.den };
      if (!tsOk) timeSig = carryTS
        ? { num: carryTS.num, den: carryTS.den, found: true, inherited: true, x0: null, x1: null, via: 'carry' }
        : { num: 4, den: 4, found: false, x0: null, x1: null, via: 'none' };

      /* ---------- 2) 마디선 ---------- */
      var cols = [];
      for (var x2 = Math.max(0, Math.round(ext.x0)); x2 <= Math.min(W - 1, Math.round(ext.x1)); x2++) {
        var d = 0, n = 0;
        for (var yy = top; yy <= bot; yy++) { n++; if (dark[yy * W + x2]) d++; }
        if (d > n * 0.80) cols.push(x2);
      }
      var bs = [];
      for (var ci = 0; ci < cols.length; ci++) {
        var a3 = cols[ci], b3 = a3;
        while (ci + 1 < cols.length && cols[ci + 1] - cols[ci] <= 1) { ci++; b3 = cols[ci]; }
        bs.push({ x: (a3 + b3) / 2, w: b3 - a3 + 1, x0: a3, x1: b3 });
      }
      /* 1.1.17 — 마디선 판별 재작성.
         예전(1.1.16)에는 ① 음표 머리에서 1.15sp 안의 세로획을 '기둥'으로 보고 지워, 마디선이 음표와 1sp 안팎으로
         붙은 악보(이 곡 1·2·8단)에서 진짜 마디선까지 사라졌다(이웃 마디와 합쳐지거나 좁은 가짜 마디로 쪼개짐 →
         한 마디를 한 음으로 꽉 채우는 긴 음이 통째로 빠지거나 박자가 뭉개짐). ② 간격 중복 제거가 먼저 나온
         가짜 기둥을 남기고 8px 뒤 진짜 마디선을 버리기도 했다(이 곡 8단 37마디).
         이제 ① 오선 밖으로 길게 뻗는 기둥은 마디선 후보에서 빼고(오선 위·아래 0.42sp 이내만), ② 가로 두께가
         얇은 선(중앙값 ≤0.34sp) 또는 일정하게 굵은 반복마디선만 남기고, ③ 실제 음표 머리에 '붙은' 기둥만
         기둥으로 보고 지우며, ④ 1.6sp 안의 가까운 줄(겹세로줄·반복마디선·끝마디선)은 하나의 경계로 합친다. */
      if (typeof window !== 'undefined' && window.__BL_DBG) { try { window.__BL_DBG.push({ top: s.top, zero: bs.map(function (o) { return [Math.round(o.x0), Math.round(o.x1)]; }) }); } catch (e) {} }
      bs = bs.filter(function (o) { return o.w <= Math.max(5, s.sp * 1.15); });
      function blRunOf(o) {
        var xi = Math.round(o.x);
        if (xi < 0 || xi >= W) return null;
        var yA = Math.round(s.top) + 12, yB = Math.round(s.bot) - 12;
        var top0 = yA, bot0 = yB;
        if (!dark[yA * W + xi]) {
          top0 = -1;
          for (var yy = yA; yy <= yB; yy++) if (dark[yy * W + xi]) { top0 = yy; break; }
          if (top0 < 0) return null;
          bot0 = top0; while (bot0 < H - 1 && dark[(bot0 + 1) * W + xi]) bot0++;
        } else {
          while (top0 > 0 && dark[(top0 - 1) * W + xi]) top0--;
          while (bot0 < H - 1 && dark[(bot0 + 1) * W + xi]) bot0++;
        }
        return { top: top0, bot: bot0 };
      }
      /* 1.1.19 — 위·아래 끝이 가로 빔에 붙어 있으면 마디선이 아니라 두 성부 화음의 기둥이다 */
      function beamEndAt(xc, yy) {
        for (var dy2 = -2; dy2 <= 2; dy2++) {
          var yr = yy + dy2; if (yr < 0 || yr >= H) continue;
          var lf = 0, rt = 0, xx = xc - 1;
          while (xx >= 0 && dark[yr * W + xx] && xc - xx < s.sp * 5) { lf++; xx--; }
          xx = xc + 1;
          while (xx < W && dark[yr * W + xx] && xx - xc < s.sp * 5) { rt++; xx++; }
          if (lf + rt + 1 >= s.sp * 1.2) {
            var cx = xc + (rt >= lf ? Math.round(s.sp * 0.6) : -Math.round(s.sp * 0.6));
            if (cx >= 0 && cx < W) {
              var t0 = yr; while (t0 > 0 && dark[(t0 - 1) * W + cx]) t0--;
              var t1 = yr; while (t1 < H - 1 && dark[(t1 + 1) * W + cx]) t1++;
              if ((t1 - t0 + 1) / s.sp >= 0.22) return true;
            }
          }
        }
        return false;
      }
      bs = bs.filter(function (o) {
        var r0 = blRunOf(o); if (!r0) return false;
        o.top = r0.top; o.bot = r0.bot;
        o.over = s.top - r0.top; o.under = r0.bot - s.bot;
        /* 오선 안에서 시작/끝나는 짧은 세로획은 마디선이 아니다. 오선 위·아래로 길게 뻗은 것은
           겹오선(그랜드 스태프)을 함께 가로지르는 마디선일 수 있으므로 여기서는 남기고, 두께 검사에서 판단한다. */
        if (o.over < -s.sp * 0.9 || o.under < -s.sp * 0.9) return false;
        if (beamEndAt(Math.round(o.x), r0.top) && beamEndAt(Math.round(o.x), r0.bot)) return false;
        return true;
      });
      if (typeof window !== 'undefined' && window.__BL_DBG) { try { window.__BL_DBG.push({ top: s.top, run: bs.map(function (o) { return [Math.round(o.x), Math.round(o.top), Math.round(o.bot)]; }), st: [Math.round(s.top), Math.round(s.bot)] }); } catch (e) {} }
      bs = bs.filter(function (o) {      /* 가로 두께 분포: 얇은 선 또는 일정하게 굵은 반복마디선 */
        var ws = [];
        for (var yy = Math.round(s.top) + 2; yy <= Math.round(s.bot) - 1; yy++) {
          var best = 0;
          for (var xx = o.x0; xx <= o.x1; xx++) {
            if (!dark[yy * W + xx]) continue;
            var a = xx, b = xx;
            while (a > 0 && dark[yy * W + a - 1]) a--;
            while (b < W - 1 && dark[yy * W + b + 1]) b++;
            if (b - a + 1 > best) best = b - a + 1;
          }
          ws.push(best);
        }
        ws.sort(function (p, q) { return p - q; });
        var med = ws[ws.length >> 1] || 0, mn = ws[0] || 0, mx = ws[ws.length - 1] || 0;
        /* 시간표 숫자·쉼표 글리프의 한 열: 행마다 가로폭이 넓게 변한다(최소 0~2px · 최대 ~1.5sp) → 탈락 */
        var thin = med <= s.sp * 0.34;
        /* 1.1.17 — 오선 밖으로 조금(0.42~1.2sp) 넘는 얇은 세로획은 음표 기둥(꼬리 달린 긴 기둥 포함)으로 본다.
           겹오선(그랜드 스태프)을 가로지르는 마디선은 1.2sp 이상 길게 넘어간다. */
        var smallOver = o.over > s.sp * 0.42 && o.over < s.sp * 1.2, smallUnder = o.under > s.sp * 0.42 && o.under < s.sp * 1.2;
        if (smallOver || smallUnder) return false;
        if (thin) return true;
        if (mn >= Math.max(4, s.sp * 0.3) && mx <= s.sp * 1.15) return !(o.over > s.sp * 0.42 || o.under > s.sp * 0.42);
        return false;
      });
      bs = bs.filter(function (o) {      /* 머리부(음자리표·조표 안쪽) 세로획 제외 + 머리에 붙은 기둥 제외 */
        if (o.x < clefEnd + s.sp * 0.2) return false;
        for (var pj2 = 0; pj2 < picked.length; pj2++) {
          var pp = picked[pj2];
          if (!pp.refOk) continue;
          var dx = o.x - pp.x, ad = Math.abs(dx);
          if (ad < s.sp * 0.28 || ad > s.sp * 0.95) continue;
          if (pp._realChk === undefined) {
            try { pp._realChk = !!(isNoteHead(pp) && !beamLike(pp) && !restShapedAt(pp)); } catch (e0) { pp._realChk = false; }
          }
          if (!pp._realChk) continue;
          var cy2 = pp.y + y0;
          if (dx > 0) { if (Math.abs(o.bot - (cy2 + s.sp * 0.55)) <= s.sp * 0.85) return false; }   /* 오른쪽 기둥(위로 뻗음) */
          else { if (Math.abs(o.top - (cy2 - s.sp * 0.55)) <= s.sp * 0.85) return false; }          /* 왼쪽 기둥(아래로 뻗음) */
        }
        return true;
      });
      if (typeof window !== 'undefined' && window.__BL_DBG) { try { window.__BL_DBG.push({ top: s.top, fin: bs.map(function (o) { return Math.round(o.x); }) }); } catch (e) {} }
      /* 1.1.17 — 겹세로줄·반복마디선·끝마디선처럼 가까운 줄들은 한 경계로 합친다 */
      bs.sort(function (p, q) { return p.x - q.x; });
      var bx = [], bxDbl = [];
      for (var bi3 = 0; bi3 < bs.length; bi3++) {
        var grp0 = [bs[bi3]];
        while (bi3 + 1 < bs.length && bs[bi3 + 1].x0 - grp0[grp0.length - 1].x1 <= s.sp * 1.6) { bi3++; grp0.push(bs[bi3]); }
        var cxb = (grp0[0].x0 + grp0[grp0.length - 1].x1) / 2;
        bx.push(cxb);
        /* 1.1.19 — 겹세로줄(‖) 여부: 줄이 둘 이상이거나 굵은 한 줄. 줄 중간 박자표(2/4·C)는 겹세로줄 뒤에만 온다 */
        var wsum = 0; for (var gk = 0; gk < grp0.length; gk++) wsum += (grp0[gk].x1 - grp0[gk].x0 + 1);
        if (grp0.length >= 2 || wsum >= s.sp * 0.62) bxDbl.push(cxb);
      }
      function isDoubleBarAt(xb0) {
        for (var dbi = 0; dbi < bxDbl.length; dbi++) if (Math.abs(bxDbl[dbi] - xb0) <= s.sp * 0.6) return true;
        return false;
      }
      /* 1.1.11 — 마디 경계: 머리부 안의 세로획은 버리고, 머리부 바로 뒤의 시작 마디선(반복 기호 |: 포함)은 살린다. */
      var startX = headerEnd;
      var prevBar = null;
      bx.forEach(function (v) {
        if (v <= headerEnd + s.sp * 0.55 && v > ext.x0 + s.sp * 2.5) prevBar = v;
      });
      if (prevBar != null && headerEnd - prevBar <= s.sp * 4.6) startX = prevBar;
      var ed2 = [startX];
      bx.forEach(function (v) {
        if (v > startX + s.sp * 0.85 && v < ext.x1 - s.sp * 0.5) ed2.push(v);
      });
      if (ed2.length > 1 && ext.x1 - ed2[ed2.length - 1] <= s.sp * 1.5) ed2[ed2.length - 1] = ext.x1;
      else if (ext.x1 - ed2[ed2.length - 1] > s.sp * 0.5) ed2.push(ext.x1);
      var edges = ed2;
      var bars = [];
      for (var ei = 0; ei + 1 < edges.length; ei++) bars.push({ x0: edges[ei], x1: edges[ei + 1] });
      if (!bars.length) bars.push({ x0: ext.x0, x1: ext.x1 });
      /* 맨 끝의 아주 좁은 빈 칸(사진 가장자리 그림자·노이즈가 만든 가짜 마디)은 버린다 */
      if (bars.length >= 2) {
        var ws2 = bars.map(function (b5) { return b5.x1 - b5.x0; }).sort(function (a, b) { return a - b; });
        var medW = ws2[ws2.length >> 1] || 0;
        while (bars.length >= 2) {
          var lb = bars[bars.length - 1];
          if (lb.x1 - lb.x0 >= Math.max(s.sp * 3, medW * 0.35)) break;
          var hasP = false;
          for (var lp = 0; lp < picked.length; lp++) if (picked[lp].x >= lb.x0 && picked[lp].x <= lb.x1) { hasP = true; break; }
          if (hasP) break;
          bars.pop();
        }
      }

      /* 1.1.16 — 줄 중간 전조(예: 코다에서 ♮×5 + ♯×2) 검출 */
      var keyChanges = (typeof detectKeyChanges === 'function') ? detectKeyChanges(dark, W, H, ext, s, clefEnd, headerEnd, bars) : [];
      /* 1.1.17 — 줄 중간 박자표(예: 겹세로줄 뒤 2/4, 그 뒤 C): 마디 첫머리의 숫자 짝/C 글리프를 박자표로 읽는다.
         (a) 그 글리프 자리는 음표 후보에서 뺀다(예전엔 '4' 의 구멍을 속빈 음표로 오인해 온마디 길이의 유령음을 냈다).
         (b) 그 마디부터의 박자 길이(bq = num*4/den)를 바꿔 2/4 마디가 4/4 로 늘어나지 않게 한다. */
      var tsMarks = [];
      var curTS = { num: timeSig.num || 4, den: timeSig.den || 4 };
      /* 1.1.17 — 공통박자 'C' 글리프 판별(줄 중간 전조 표기): 마디 첫머리 3.2sp 안에서 높이 1.6~2.45sp,
         폭 0.85~2.2sp 짜리 둥근 글리프. 가운데 행에 왼쪽엔 잉크가 있고 오른쪽 1/3 은 비어 있으며(열린 C),
         위·아래 행에도 잉크가 있다. 붙임줄·빔과 붙어 한 덩어리가 돼 detectTimeSignature 가 놓치는
         'C'를 낱개 글리프로 다시 찾는다. */
      function cGlyphAt(bx0) {
        var sp = s.sp;
        var xa = Math.max(0, Math.round(bx0 + sp * 0.35)), xb = Math.min(W - 1, Math.round(bx0 + sp * 3.2));
        if (xb - xa < sp * 0.9) return null;
        var yA2 = Math.max(0, Math.round(s.top + 0.15 * sp - y0)), yB2 = Math.min(hh - 1, Math.round(s.bot - 0.15 * sp - y0));
        var m0 = Math.max(0, Math.round(s.top + 0.55 * sp - y0)), m1 = Math.min(hh - 1, Math.round(s.bot - 0.55 * sp - y0));
        var runs = [], st2 = -1, last2 = -1;
        for (var x = xa; x <= xb; x++) {
          var c = 0;
          for (var yy = m0; yy <= m1; yy++) if (rstrip[yy * W + x]) c++;
          var ink = c >= 2;
          if (ink) { if (st2 < 0) st2 = x; last2 = x; }
          else if (st2 >= 0 && x - last2 >= 2) { runs.push({ x0: st2, x1: last2 }); st2 = -1; }
        }
        if (st2 >= 0) runs.push({ x0: st2, x1: last2 });
        if (typeof window !== 'undefined' && window.__TSRAW) { try { window.__TSRAW.push({ cg: true, bx0: bx0, xa: xa, xb: xb, m0: m0, m1: m1, runs: runs.map(function (r) { return [r.x0, r.x1]; }) }); } catch (e) {} }
        for (var ri = 0; ri < runs.length; ri++) {
          var r = runs[ri];
          if (r.x0 > bx0 + sp * 1.7) break;
          var wS2 = (r.x1 - r.x0 + 1) / sp;
          if (wS2 < 0.85 || wS2 > 2.2) continue;
          var mnY = 1e9, mxY = -1;
          for (var y2 = yA2; y2 <= yB2; y2++) for (var x2 = r.x0; x2 <= r.x1; x2++) if (rstrip[y2 * W + x2]) { if (y2 < mnY) mnY = y2; if (y2 > mxY) mxY = y2; }
          if (mnY > mxY) continue;
          var hS2 = (mxY - mnY + 1) / sp;
          if (hS2 < 1.6 || hS2 > 2.45) continue;
          /* 가운데(세로 중심)에 가장 가까운 '오선 줄이 아닌' 행에서 왼쪽 1/3엔 잉크, 오른쪽 1/3엔 거의 없음(열린 C) */
          var yc = Math.round((mnY + mxY) / 2);
          var x3b = Math.round(r.x0 + (r.x1 - r.x0) * 0.33), x3c = Math.round(r.x1 - (r.x1 - r.x0) * 0.32);
          var midOk = false, midTried = 0, midLc = 0, midRc = 0;
          var offs2 = [0, 1, -1, 2, -2, 3, -3, 4, -4];
          for (var oi2 = 0; oi2 < offs2.length && midTried < 3; oi2++) {
            var yr = yc + offs2[oi2]; if (yr < mnY || yr > mxY) continue;
            var ay = yr + y0, onLine = false;
            for (var lq = 0; lq < 5; lq++) if (Math.abs(ay - staffLineY(s, lq, r.x0)) <= 1.2) { onLine = true; break; }
            if (onLine) continue;
            midTried++;
            var lc2 = 0, rc2 = 0;
            for (var x3 = r.x0; x3 <= x3b; x3++) if (rstrip[yr * W + x3]) lc2++;
            for (var x4 = x3c; x4 <= r.x1; x4++) if (rstrip[yr * W + x4]) rc2++;
            midLc = lc2; midRc = rc2;
            if (midLc >= 2 && midRc <= 1) { midOk = true; break; }
            if (midTried >= 1) break;
          }
          var topInk = 0, botInk = 0;
          for (var x5 = r.x0; x5 <= r.x1; x5++) { if (rstrip[(mnY + 1) * W + x5]) topInk++; if (rstrip[(mxY - 1) * W + x5]) botInk++; }
          if (typeof window !== 'undefined' && window.__TSRAW) { try { window.__TSRAW.push({ cgchk: true, bx0: bx0, r: [r.x0, r.x1], wS2: +wS2.toFixed(2), hS2: +hS2.toFixed(2), mnY: mnY + y0, mxY: mxY + y0, midOk: midOk, midLc: midLc, midRc: midRc, topInk: topInk, botInk: botInk }); } catch (e) {} }
          if (!midOk) continue;
          if (topInk < 3 || botInk < 3) continue;
          return { x0: r.x0, x1: r.x1, hSp: +hS2.toFixed(2), wS: +wS2.toFixed(2), via: 'C', num: 4, den: 4, found: true, score: 0 };
        }
        return null;
      }
      bars.forEach(function (b, bi) {
        if (bi > 0) {
          var midDbl = isDoubleBarAt(b.x0);
          var ts2 = midDbl ? detectTimeSignature(rstrip, raw, y0, hh, W, s, ext, b.x0 - s.sp * 0.45, b.x0 + s.sp * 4.6) : null;
          var ok2 = !!(midDbl && ts2 && ts2.found && ts2.x0 != null && ts2.x0 <= b.x0 + s.sp * 2.4 &&
            ((ts2.via === 'digits' && ts2.score >= 0.42) ||
             (tsCok(ts2) && !(curTS.num === 4 && curTS.den === 4))));
          if (!ok2 && midDbl && !(curTS.num === 4 && curTS.den === 4)) {
            var cg = cGlyphAt(b.x0);
            if (cg) { ts2 = cg; ok2 = true; }
          }
          if (ok2) {
            curTS = { num: ts2.num, den: ts2.den };
            tsMarks.push({ x0: ts2.x0 - s.sp * 0.3, x1: ts2.x1 + s.sp * 0.3, num: ts2.num, den: ts2.den, via: ts2.via, bi: bi, score: ts2.score || 0, digits: ts2.digits || null });
          }
        }
        b.num = curTS.num; b.den = curTS.den; b.bq = curTS.num * 4 / curTS.den;
      });
      if (typeof window !== 'undefined' && window.__TS_DBG) { try { window.__TS_DBG.push({ top: s.top, headerEnd: Math.round(headerEnd), timeSig: timeSig && { num: timeSig.num, den: timeSig.den, found: timeSig.found, via: timeSig.via, x0: timeSig.x0, x1: timeSig.x1, hSp: timeSig.hSp, score: timeSig.score }, marks: tsMarks.map(function (m) { return { bi: m.bi, x0: Math.round(m.x0), x1: Math.round(m.x1), num: m.num, den: m.den, via: m.via, score: m.score }; }), bars: bars.map(function (b) { return { x0: Math.round(b.x0), x1: Math.round(b.x1), bq: b.bq }; }) }); } catch (e) {} }

      /* ---------- 2.7) 음가 특징 읽기 — 속빈/속찬 머리·기둥·빔(1줄=8분, 2줄=16분)·꼬리·점 ---------- */
      function headHeightOk(p, looseH) {       /* 머리 가운데 띠의 세로 잉크 높이 + 머리 상자 잉크 면적 — 빔 조각·꼬리 획·기둥 교차점은 버린다 */
        var xa = Math.max(0, Math.round(p.x - s.sp * 0.50)), xb = Math.min(W - 1, Math.round(p.x + s.sp * 0.50));
        var ya = Math.max(0, Math.round(p.y - s.sp * 1.05)), yb = Math.min(hh - 1, Math.round(p.y + s.sp * 1.05));
        /* 1.1.12 — 문턱을 0.42 → 0.30 으로 낮췄다. 속빈 머리(2분·온음표)는 가운데 구멍 행에 좌우 고리 2~4px만 남아
           넓은 잉크 행이 끊기고, 0.42 문턱으로는 높이가 0.2sp 로 재져 긴 음이 통째로 버려졌다. */
        var need = Math.max(2, Math.round((xb - xa + 1) * 0.30));
        /* 1.1.11 — rstrip(오선 줄 위 글자 잉크는 복원한 판)에서 '가장 긴 연속 줄'만 머리 높이로 잰다.
           1.1.13 — 오선 줄 행은 strip(줄 제거 판)의 실제 잉크만 세고, 줄 행은 '머리 윗부분과 아랫부분을 잇는
           빈틈'으로만 허용한다(줄 행 수만큼 gap 허용). 예전에는 rstrip 이 줄 행을 통째로 잉크로 되살려
           줄 바로 위 빔 조각이 머리 높이(0.64sp)를 넘어 음표로 오인됐다(높은 유령 음표). */
        var maxGap = Math.max(3, Math.round(s.sp * 0.42));
        var bestLen = 0, t2 = -1, b2 = -1, run = 0, gap = 0, ngap = 0, rst = -1;
        for (var yy = ya; yy <= yb; yy++) {
          var lineHere = false;
          for (var liH = 0; liH < 5; liH++) if (Math.abs((yy + y0) - staffLineY(s, liH, p.x)) <= Math.max(1.2, s.sp * 0.18)) { lineHere = true; break; }
          if (lineHere) { if (run > 0) gap++; continue; }
          var hit = 0;
          for (var xx = xa; xx <= xb; xx++) if (strip[yy * W + xx]) hit++;
          if (hit >= need) {
            /* 1.1.16 — 빈틈은 오선 줄 행(위·아래 머리를 잇는 줄) + 1행까지만 허용한다.
               예전에는 빔 두 겹 사이(3~5행)도 이어 붙여, 빔이 머리 높이(0.74~1.26sp)를 통과해 유령 음표가 됐다. */
            if (run === 0) { rst = yy; run = 0; gap = 0; ngap = 0; }
            else if (gap > maxGap || ngap > 1) { rst = yy; run = 0; gap = 0; ngap = 0; }
            run += 1 + gap + ngap;
            gap = 0; ngap = 0;
            if (run > bestLen) { bestLen = run; t2 = rst; b2 = yy; }
          } else if (run > 0) {
            ngap++;
            if (ngap > 2) { run = 0; gap = 0; ngap = 0; }
          }
        }
        if (t2 < 0) return false;
        var hS = bestLen / s.sp;
        /* 1.1.19 — 화음(겹친 머리) 구조에서는 위·아래 머리가 붙어 세로 띠가 2.8sp까지 길어진다 */
        if (!(hS >= 0.50 && hS <= (looseH ? 2.8 : 1.42))) return false;
        /* 머리 상자(±0.62sp × ±0.55sp)의 잉크 면적: 속찬 머리 ≈1.0sp², 속빈 머리 ≈0.5sp², 꼬리 획·빔 조각은 ≈0.2~0.3sp² */
        var ax0 = Math.max(0, Math.round(p.x - s.sp * 0.62)), ax1 = Math.min(W - 1, Math.round(p.x + s.sp * 0.62));
        var ay0 = Math.max(0, Math.round(p.y - s.sp * 0.55)), ay1 = Math.min(hh - 1, Math.round(p.y + s.sp * 0.55));
        var area = 0;
        for (var y2 = ay0; y2 <= ay1; y2++) for (var x2 = ax0; x2 <= ax1; x2++) if (rstrip[y2 * W + x2]) area++;
        if (area < s.sp * s.sp * 0.34) return false;
        /* 머리는 시원 네 낲루에 모두 잉크가 있다(속찬 머리=통째, 속빈 머리=링). 꼬리 획·빔은 대각선 한 줄이라 한두 낲루가 빈다 */
        var hx0 = Math.max(0, Math.round(p.x - s.sp * 0.50)), hx1 = Math.min(W - 1, Math.round(p.x + s.sp * 0.50));
        var hy0 = Math.max(0, Math.round(p.y - s.sp * 0.55)), hy1 = Math.min(hh - 1, Math.round(p.y + s.sp * 0.55));
        var hxm = Math.round(p.x), hym = Math.round(p.y), q = [0, 0, 0, 0], qt = [0, 0, 0, 0];
        for (var y3 = hy0; y3 <= hy1; y3++) for (var x3b = hx0; x3b <= hx1; x3b++) {
          var qi = (x3b >= hxm ? 1 : 0) + (y3 >= hym ? 2 : 0); qt[qi]++;
          if (rstrip[y3 * W + x3b]) q[qi]++;
        }
        var qmin = Math.min(q[0] / Math.max(1, qt[0]), q[1] / Math.max(1, qt[1]), q[2] / Math.max(1, qt[2]), q[3] / Math.max(1, qt[3]));
        return qmin >= 0.03;
      }
      /* 1.1.16 — 빔(가로로 길게 뻗은 두꺼운 잉크 띠) 위에 놓인 유령 후보를 버린다.
         후보 중심 부근(±0.5sp)의 행에서 p.x 를 지나는 가로 잉크가 1.75sp 이상 길고,
         그 양 끝의 세로 두께가 0.28sp 이상(빔 두께)이면 빔이다.
         덧줄 위 음표(ledger line)는 가로 길이는 1.7~2.0sp 여도 두께가 0.15sp 뿐이라 통과한다. */
      function beamLike(p) {
        var sp = s.sp;
        var xi = Math.round(p.x);
        if (xi < 0 || xi >= W) return false;
        var r0 = Math.max(0, Math.round(p.y - sp * 0.5)), r1 = Math.min(hh - 1, Math.round(p.y + sp * 0.5));
        for (var yy = r0; yy <= r1; yy++) {
          if (!raw[yy * W + xi]) continue;
          var a = xi, b = xi;
          while (a > 0 && raw[yy * W + a - 1]) a--;
          while (b < W - 1 && raw[yy * W + b + 1]) b++;
          var runS = (b - a + 1) / sp;
          if (runS < 2.32 || runS > 20) continue;      /* >20sp 는 오선 줄. 2.32sp 미만은 음표 머리 폭(1.1.19: 임시표가 붙은 머리 폭 1.7~2.2sp) */
          /* 1.1.16 — 빔 판정은 가로 잉크의 '맨 끝' 두께로 한다.
             빔은 끝(음표 기둥과 만나는 자리)도 두껍고(≥0.28sp), 덧줄은 끝이 얇다(0.15sp).
             (덧줄 위 음표는 줄이 머리 가운데를 지나므로 안쪽 열을 재면 머리 두께가 나와 오판한다) */
          var tEnds = [0, 0];
          for (var ei = 0; ei < 2; ei++) {
            for (var k3 = 0; k3 <= 1; k3++) {
              var col = ei === 0 ? Math.min(b, a + k3) : Math.max(a, b - k3);
              if (col < 0 || col >= W) continue;
              var t0 = yy; while (t0 > 0 && raw[(t0 - 1) * W + col]) t0--;
              var t1 = yy; while (t1 < hh - 1 && raw[(t1 + 1) * W + col]) t1++;
              var th = (t1 - t0 + 1) / sp;
              if (th > tEnds[ei]) tEnds[ei] = th;
            }
          }
          if (Math.min(tEnds[0], tEnds[1]) >= 0.28) {
            /* 1.1.19 — 임시표(♮) 밑획과 음표 머리가 한 줄로 이어진 가짜 빔 거르기: 빔은 가운데도 두껍다 */
            var L = b - a, midMin = 99;
            for (var mk = 0; mk < 5; mk++) {
              var mc = Math.min(b, Math.max(a, Math.round(a + L * (0.30 + 0.10 * mk))));
              var mt0 = yy; while (mt0 > 0 && raw[(mt0 - 1) * W + mc]) mt0--;
              var mt1 = yy; while (mt1 < hh - 1 && raw[(mt1 + 1) * W + mc]) mt1++;
              var mth = (mt1 - mt0 + 1) / sp;
              if (mth < midMin) midMin = mth;
            }
            if (midMin < 0.24) continue;
            if (typeof window !== 'undefined' && window.__BL_DBG) { try { window.__BL_DBG.push({ top: s.top, x: Math.round(p.x), y: Math.round(p.y + y0), row: yy + y0, a: a, b: b, runS: +runS.toFixed(2), t0: +tEnds[0].toFixed(2), t1: +tEnds[1].toFixed(2) }); } catch (e) {} }
            return true;
          }
        }
        return false;
      }
      function interiorFill(p) {                /* 머리 중심 상자(rstrip)의 잉크 비율 — 속찬 머리 ≈0.8~1, 속빈 머리 ≈0.05~0.35
                                                  1.1.10 — 오선 줄 행은 빼고 센다. 오선 줄 위에 놓인 속빈 머리(2분·온음표)는
                                                  줄이 머리 구멍을 가로질러 중심 잉크 비율이 0.5 안팎으로 올라가,
                                                  속찬 머리나 '음표 아님'으로 잘못 분류돼 긴 음이 사라지거나 짧게 끊겼다. */
        var hw = Math.max(1, Math.round(s.sp * 0.26)), hh2 = Math.max(1, Math.round(s.sp * 0.30));
        var xa = Math.max(0, Math.round(p.x - hw)), xb = Math.min(W - 1, Math.round(p.x + hw));
        var ya = Math.max(0, Math.round(p.y - hh2)), yb = Math.min(hh - 1, Math.round(p.y + hh2));
        var ink = 0, tot = 0;
        /* 1.1.11 — rstrip 전체(오선 줄에서 복원된 머리 잉크 포함)로 채움을 잰다. 줄 행을 빼면 작은 속찬 머리가
           중심 비율 0.1~0.5로 떨어져 속빈 머리로 잘못 분류됐다. */
        for (var yy = ya; yy <= yb; yy++) {
          for (var xx = xa; xx <= xb; xx++) { tot++; if (rstrip[yy * W + xx]) ink++; }
        }
        return tot ? ink / tot : 0;
      }
      /* 1.1.10 — 머리 구멍 판정: 머리 중심 띠(세로 ±0.42sp)에서 오선 줄 행을 뺀 뒤, 각 행의
         왼쪽 끝~오른쪽 끝 잉크 사이에 '빈틈'(구멍)이 차지하는 비율.
         속찬 머리·빔 조각은 한 덩어리(0~0.05), 속빈 머리(2분·온음표)는 가운데 구멍(0.2~0.5)이 있다.
         오선 줄을 빼고 재므로 줄 위에 놓인 속빈 머리도 그대로 잡힌다. */
      function headHoleFrac(p) {
        var hw = Math.max(2, Math.round(s.sp * 0.62)), hh3 = Math.max(2, Math.round(s.sp * 0.45));
        var xa = Math.max(0, Math.round(p.x - hw)), xb = Math.min(W - 1, Math.round(p.x + hw));
        var ya = Math.max(0, Math.round(p.y - hh3)), yb = Math.min(hh - 1, Math.round(p.y + hh3));
        var tolL = Math.max(1.2, s.sp * 0.18), holes = 0, spans = 0, rows = 0;
        for (var yy = ya; yy <= yb; yy++) {
          var ay = yy + y0, onLine = false;
          for (var li7 = 0; li7 < 5; li7++) if (Math.abs(ay - staffLineY(s, li7, p.x)) <= tolL) { onLine = true; break; }
          if (onLine) continue;
          var lf = -1, rt = -1;
          for (var xx = xa; xx <= xb; xx++) if (rstrip[yy * W + xx]) { lf = xx; break; }
          for (var xx2 = xb; xx2 >= xa; xx2--) if (rstrip[yy * W + xx2]) { rt = xx2; break; }
          if (lf < 0 || rt - lf < Math.round(s.sp * 0.7)) continue;      /* 잉크가 거의 없는 행·짧은 조각은 세지 않는다 */
          var inkRow = 0;
          for (var xx3 = lf; xx3 <= rt; xx3++) if (rstrip[yy * W + xx3]) inkRow++;
          holes += (rt - lf + 1) - inkRow; spans += (rt - lf + 1); rows++;
        }
        return (spans > 0 && rows >= 2) ? holes / spans : 0;
      }
      function interiorFillSkip(p) {              /* 오선 줄 행을 뺀 중심 채움(속빈/속찬 구분 보조) */
        var hw = Math.max(1, Math.round(s.sp * 0.26)), hh2 = Math.max(1, Math.round(s.sp * 0.30));
        var xa = Math.max(0, Math.round(p.x - hw)), xb = Math.min(W - 1, Math.round(p.x + hw));
        var ya = Math.max(0, Math.round(p.y - hh2)), yb = Math.min(hh - 1, Math.round(p.y + hh2));
        var ink = 0, tot = 0, tolL = Math.max(1.2, s.sp * 0.18);
        for (var yy = ya; yy <= yb; yy++) {
          var ay = yy + y0, onLine = false;
          for (var li6 = 0; li6 < 5; li6++) if (Math.abs(ay - staffLineY(s, li6, p.x)) <= tolL) { onLine = true; break; }
          if (onLine) continue;
          for (var xx = xa; xx <= xb; xx++) { tot++; if (strip[yy * W + xx]) ink++; }
        }
        return tot ? ink / tot : 0;
      }
      /* 1.1.10 — 머리 속빈/속찬 판정: 1 = 속빈 머리(2분·온음표), 0 = 속찬 머리(4분·8분·16분), -1 = 머리 아님.
         예전에는 중심 채움이 0.42~0.72인 후보를 무조건 버렸는데, 오선 줄 위에 놓인 속빈 머리는
         줄이 구멍을 지나 채움 비율이 0.6 안팎이 돼 긴 음(2분·온음표)이 통째로 사라졌다.
         이제는 '구멍'의 비율(headHoleFrac)로 구분해 줄 위 속빈 머리도 제대로 읽는다. */
      function headFillClass(p) {
        var fl = interiorFill(p), hf = headHoleFrac(p), fl2 = interiorFillSkip(p);
        if (fl >= 0.86 && fl2 >= 0.52) return 0;             /* 중심이 꽉 찬 속찬 머리 */
        if (hf >= 0.10 && fl < 0.86) return 1;              /* 구멍이 보이는 속빈 머리(2분·온음표) */
        /* 1.1.11 — 줄 위에 놓인 속빈 머리는 오선 복원 때문에 fl이 0.75~0.85로 올라간다.
           줄 행을 뺀 fl2가 0.52 이하이면 속빈 머리(2분·온음표)로 분류한다. */
        if (fl < 0.86 && fl2 <= 0.52) return 1;
        if (fl <= 0.40) return 1;
        return 0;
      }
      function stemInfo(p) {                     /* 머리 옆 기둥: 제일 긴 세로 잉크줄의 x·위/아래 끝·길이(sp)·방향 */
        var best = 0, bsx = -1, btop = 0, bbot = 0;
        var ya = Math.max(0, Math.round(p.y - s.sp * 5.0)), yb = Math.min(hh - 1, Math.round(p.y + s.sp * 5.0));
        var xa = Math.max(0, Math.round(p.x - s.sp * 0.95)), xb = Math.min(W - 1, Math.round(p.x + s.sp * 0.95));
        for (var sx = xa; sx <= xb; sx++) {
          var run = 0, bestRun = 0, gap = 0, rstart = 0, rtop = 0, rbot = 0;
          for (var sy = ya; sy <= yb; sy++) {
            if (raw[sy * W + sx]) { if (!run) rstart = sy; run += 1 + gap; gap = 0; if (run > bestRun) { bestRun = run; rtop = rstart; rbot = sy; } }
            else if (run > 0 && gap < 1) gap++;
            else { run = 0; gap = 0; }
          }
          if (bestRun > best) { best = bestRun; bsx = sx; btop = rtop; bbot = rbot; }
        }
        var len = best / s.sp;
        return { len: len, x: bsx, top: btop, bot: bbot, has: len >= 2.35, up: (btop + bbot) / 2 < p.y };
      }
      function beamCountOf(p, st) {              /* 기둥 끝 근처에서 기둥을 가로지르는 가로 빔 줄 수 */
        if (!st.has || st.x < 0) return 0;
        var tip = st.up ? st.top : st.bot;
        /* 1.1.19 — 기둥 끝·빔이 오선 위 여유(2.4sp)를 넘어가면 원본 잉크(dark) 쪽으로 최대 3.5sp 더 올라가 빔을 센다 */
        var yA = st.up ? Math.round(tip - s.sp * 1.2) : Math.max(0, Math.round(tip - s.sp * 1.9));
        if (st.up && tip <= 2) yA = Math.max(-Math.round(s.sp * 4.5), yA);
        yA = Math.max(-Math.round(s.sp * 4.5), yA);
        var yB = st.up ? Math.min(hh - 1, Math.round(tip + s.sp * 1.9)) : Math.min(hh - 1, Math.round(tip + s.sp * 1.2));
        function bcInk(yy, x) {
          if (x < 0 || x >= W) return 0;
          if (yy >= 0) return yy < hh ? strip[yy * W + x] : 0;
          var ay = yy + y0;
          return (ay >= 0 && ay < H) ? dark[ay * W + x] : 0;
        }
        /* 1.1.18 — 빔을 '긴 빔줄(≥1.45sp)'과 '부분 빔 토막(0.62~1.45sp)'으로 나눠 센다.
           예전 문턱 1.45sp 하나로는 16분-8분-16분의 부분 빔(1~1.1sp 토막)을 놓쳐 세 음이 모두 8분으로 읽혔고,
           마디 합이 넘쳐 "셋잇단음표"로 밀리는 바(4·29마디)가 생겼다.
           빔과 빔 사이에는 반드시 빈 행(흰 틈)이 있으므로, 빔 행(≥0.62sp)을 띠로 묶은 뒤
           긴 띠는 빔으로 세고, 짧은 띠(두께 ≥0.25sp)는 긴 띠와 1.5sp 안에 따로 떠 있을 때만 두 번째 빔으로 센다. */
        var reach = Math.round(s.sp * 4.5), longMin = Math.max(5, Math.round(s.sp * 1.7)), shortMin = Math.max(5, Math.round(s.sp * 0.62));
        var rows = [], runL = [];
        for (var yy = yA; yy <= yB; yy++) {
          var base = yy * W, a = st.x, b2 = st.x;
          /* 1.1.11(Muse) — 오선 줄 행은 줄 제거로 비어 있을 수 있어 앞 행 상태를 이어받는다(빔 띠가 갈라져 두 줄로 세어지는 것 방지) */
          var ayB = yy + y0, onLineB = false;
          for (var liB = -3; liB <= 7; liB++) if (Math.abs(ayB - staffLineY(s, liB, st.x)) <= Math.max(1.2, s.sp * 0.18)) { onLineB = true; break; }
          /* 1.1.19 — 부분 빔이 기둥 바로 옆(1~2px)에서 시작해 기둥 열이 비는 경우를 위해 좌우 2px까지 본다 */
          var cst = st.x, inkHere = bcInk(yy, cst);
          if (!inkHere) {
            var offsB = [1, -1, 2, -2];
            for (var ob = 0; ob < offsB.length; ob++) {
              var cxt = cst + offsB[ob];
              if (bcInk(yy, cxt)) { cst = cxt; inkHere = 1; break; }
            }
          }
          if (!inkHere) { rows.push(0); runL.push(onLineB ? -1 : 0); continue; }
          a = cst; b2 = cst;
          while (a > Math.max(0, cst - reach) && bcInk(yy, a - 1)) a--;
          while (b2 < Math.min(W - 1, cst + reach) && bcInk(yy, b2 + 1)) b2++;
          if (Math.abs(cst - st.x) > 2 && (a > st.x + 3 || b2 < st.x - 3)) { rows.push(0); runL.push(0); continue; }
          var rl0 = b2 - a + 1;
          runL.push(rl0);
          rows.push(rl0 >= shortMin ? 1 : 0);
        }
        /* 1.1.19 — 오선 줄 행(runL=-1) 브리지: 위·아래 '진짜 빔 행'이 모두 빔일 때만 잇는다.
           예전에는 줄 행이면 앞 행 상태를 무조건 복사해, 빔 끝 너머 흰 틈까지 빔으로 부풀렸다. */
        for (var lb = 0; lb < rows.length; lb++) {
          if (runL[lb] !== -1) continue;
          var u = lb - 1; while (u >= 0 && runL[u] === -1) u--;
          var d = lb + 1; while (d < rows.length && runL[d] === -1) d++;
          if (u >= 0 && d < rows.length && rows[u] && rows[d]) rows[lb] = 1;
        }
        /* 빔 행 → 띠: 빔 행이 1~3행 틈(오선 줄 제거)을 두고 이어지면 한 띠로 묶는다
           (16분음표 빔 2줄이 3줄로 세어져 32분음표가 되던 문제도 이 묶음이 막는다) */
        var bands = [], k2 = 0;
        while (k2 < rows.length) {
          if (!rows[k2]) { k2++; continue; }
          var r0 = k2, r1 = k2, mxr = runL[k2], lcnt = runL[k2] >= longMin ? 1 : 0;
          while (k2 + 1 < rows.length) {
            if (rows[k2 + 1]) { k2++; r1 = k2; if (runL[k2] > mxr) mxr = runL[k2]; if (runL[k2] >= longMin) lcnt++; continue; }
            /* 1.1.18 — 빈 행 건너뛰기(2~3행)는 오선 줄을 지워서 생긴 틈(runL=-1)에만 허용한다.
               두 빔 사이의 흰 틈(짧은 runL)까지 건너뛰면 16분음표의 두 빔이 한 띠로 합쳐져 8분음표로 읽힌다. */
            var nn = -1;
            for (var dk = 1; dk <= 3; dk++) {
              if (k2 + dk >= rows.length) break;
              if (rows[k2 + dk]) { nn = dk; break; }
              if (runL[k2 + dk] !== -1) break;
            }
            if (nn > 0) { k2 += nn; r1 = k2; if (runL[k2] > mxr) mxr = runL[k2]; if (runL[k2] >= longMin) lcnt++; continue; }
            break;
          }
          bands.push({ r0: r0, r1: r1, th: r1 - r0 + 1, maxRun: mxr, lcnt: lcnt });
          k2++;
        }
        if (typeof window !== 'undefined' && window.__BEAM_DBG && p.x > (window.__BEAM_X0 || 0) && p.x < (window.__BEAM_X1 || 0)) { try { window.__BEAM_DBG.push({ x: Math.round(p.x), y: Math.round(p.y + y0), up: st.up, sp: +s.sp.toFixed(1), rows: rows.join(''), runL: runL.join(','), bands: bands.map(function (b) { return [b.r0, b.r1, b.maxRun, b.lcnt]; }) }); } catch (e) {} }
        var full = [], beams = 0;
        bands.forEach(function (bd) { if (bd.maxRun >= longMin) { full.push(bd); beams++; } });
        if (!full.length) return 0;    /* 긴 빔줄이 없으면 빔으로 보지 않는다(활·깃발·덧줄 조각 배제) */
        bands.forEach(function (bd) {
          if (bd.maxRun >= longMin) return;
          if (bd.th < Math.max(3, Math.round(s.sp * 0.25))) return;
          var near = false;
          for (var q = 0; q < full.length; q++) {
            var gp = (bd.r0 <= full[q].r1 && bd.r1 >= full[q].r0) ? 0 : Math.min(Math.abs(bd.r0 - full[q].r1), Math.abs(full[q].r0 - bd.r1));
            if (gp >= 1 && gp <= s.sp * 0.8) { near = true; break; }
          }
          if (near) beams++;
        });
        /* 1.1.19 — 붙어 그려진 16분 빔(두 빔 사이 흰 틈 없이 두꺼운 한 띠, 두께 ≥0.98sp):
           '16분 두 음'이 한 덩어리 굵은 빔으로 인쇄된 악보에서 8분으로 읽히던 것을 16분(빔 2)으로 본다. */
        if (beams === 1) {
          var fb = full[0], inkR = 0;
          for (var fk = fb.r0; fk <= fb.r1; fk++) if (rows[fk]) inkR++;
          if (inkR / s.sp >= 0.95) beams = 2;
        }
        return Math.min(3, beams);
      }
      function flagCountOf(p, st) {              /* 빔이 없을 때 기둥 끝 오른쪽의 꼬리(1=8분, 2=16분) */
        if (!st.has || st.x < 0) return 0;
        var tip = st.up ? st.top : st.bot;
        var xA = Math.min(W - 1, st.x + Math.max(2, Math.round(s.sp * 0.22)));
        var xB = Math.min(W - 1, st.x + Math.round(s.sp * 1.25));
        var yA = st.up ? Math.max(0, tip) : Math.max(0, Math.round(tip - s.sp * 2.5));
        var yB = st.up ? Math.min(hh - 1, Math.round(tip + s.sp * 2.5)) : Math.min(hh - 1, tip);
        var inkRows = 0;
        for (var yy = yA; yy <= yB; yy++) {
          for (var xx = xA; xx <= xB; xx++) if (strip[yy * W + xx]) { inkRows++; break; }
        }
        var hS = inkRows / s.sp;
        if (hS < 0.45) return 0;
        /* 1.1.9 — 꼬리 획은 기울어진 획이다: 그 범위 안에 세로로 길게(≥1.8sp) 이어진 한 열이 있으면 그건 옆 음표 기둥·마디선이다.
           (범위 밖으로 이어지는 기둥도 잡히도록 위·아래로 2sp 더 넓게 본다) */
        /* 1.1.9 — 꼬리 획은 기둥 끝(tip)에 붙어 시작한다: 기둥 끝에서 안쪽으로 0.5sp 안에 잉크가 없으면(딴 데 있는 세로줄·기둥) 꼬리가 아니다 */
        var nA = st.up ? Math.round(tip - s.sp * 0.3) : Math.round(tip - s.sp * 0.5);
        var nB = st.up ? Math.round(tip + s.sp * 1.1) : Math.round(tip + s.sp * 0.3);
        var nX0 = Math.max(0, xA - Math.round(s.sp * 0.35));
        var nearTip = false;
        for (var ny = Math.max(0, nA); ny <= Math.min(hh - 1, nB) && !nearTip; ny++) {
          for (var nx = nX0; nx <= Math.min(xB, xA + Math.round(s.sp * 0.5)); nx++) if (strip[ny * W + nx]) { nearTip = true; break; }
        }
        if (!nearTip) return 0;
        /* 꼬리는 기둥 끝에서 안쪽(위로/아래로 1.2~2.2sp)에만 있다 — 기둥 끝을 넘어 더 이어지면 그건 옆 음표 기둥·마디선이다.
           (기둥 아래 음표는 꼬리가 위로, 기둥 위 음표는 꼬리가 아래로 붙는다) */
        var tA = st.up ? Math.round(tip - s.sp * 2.0) : Math.round(tip + s.sp * 0.3);
        var tB = st.up ? Math.round(tip - s.sp * 0.3) : Math.round(tip + s.sp * 2.0);
        for (var ty = Math.max(0, tA); ty <= Math.min(hh - 1, tB); ty++) {
          for (var tx = xA; tx <= xB; tx++) if (strip[ty * W + tx]) return 0;
        }
        return hS >= 1.85 ? 2 : 1;
      }
      function hasDotOf(p, nextX) {              /* 머리 오른쪽 옆의 작은 점(붙임줄표) — 점 덩어리가 머리 크기보다 작고 둥글다 */
        var xa = Math.round(p.x + s.sp * 0.92), xb = Math.round(p.x + s.sp * 1.95);
        if (nextX != null) xb = Math.min(xb, Math.round(nextX - s.sp * 0.5));
        if (xb - xa < Math.max(2, Math.round(s.sp * 0.25))) return false;
        var ya = Math.max(0, Math.round(p.y - s.sp * 0.80)), yb = Math.min(hh - 1, Math.round(p.y + s.sp * 0.80));
        var n = 0, mnx = 1e9, mxx = -1, mny = 1e9, mxy = -1;
        var wdx = xb - xa + 1, tolLd = Math.max(1.2, s.sp * 0.18);
        for (var yy = ya; yy <= yb; yy++) {
          /* 오선 줄 행은 점이 아니다(점은 줄과 줄 사이에 놓인다) — 줄 행에 붙은 줄 자국이 점 높이를 부풀리지 않게 */
          var onLineRow = false;
          for (var l5 = 0; l5 < 5; l5++) if (Math.abs((yy + y0) - staffLineY(s, l5, p.x)) <= tolLd) { onLineRow = true; break; }
          if (onLineRow) continue;
          var rowHits = 0;
          for (var xx = Math.max(0, xa); xx <= Math.min(W - 1, xb); xx++) if (rstrip[yy * W + xx]) rowHits++;
          if (rowHits >= Math.max(3, Math.round(wdx * 0.72))) continue;      /* 가로 줄 잔여 획은 세지 않는다 */
          for (var xx2 = Math.max(0, xa); xx2 <= Math.min(W - 1, xb); xx2++) {
            if (rstrip[yy * W + xx2]) { n++; if (xx2 < mnx) mnx = xx2; if (xx2 > mxx) mxx = xx2; if (yy < mny) mny = yy; if (yy > mxy) mxy = yy; }
          }
        }
        if (n < 3) return false;
        var wS = (mxx - mnx + 1) / s.sp, hS = (mxy - mny + 1) / s.sp;
        if (!(wS >= 0.22 && wS <= 0.72 && hS >= 0.22 && hS <= 0.72)) return false;
        /* 1.1.19 — 점은 위·아래로 이어진 꼬리·기둥 조각이 아니다(바로 윗행·아랫행에 잉크 2px 이상 이어지면 조각) */
        var upHit = 0, dnHit = 0;
        if (mny > 0) for (var qx1 = mnx; qx1 <= mxx; qx1++) if (rstrip[(mny - 1) * W + qx1]) upHit++;
        if (mxy < hh - 1) for (var qx2 = mnx; qx2 <= mxx; qx2++) if (rstrip[(mxy + 1) * W + qx2]) dnHit++;
        if (upHit >= 2 || dnHit >= 2) return false;
        return true;      /* 1.1.9 — 점은 둥굴다(가로 0.22~0.72sp): 마디선 자작(0.11sp)은 점이 아니다 */
      }

      /* ---------- 3) 음표 → 음높이·마디·음가(박) ---------- */
      var PMS = [0, 2, 4, 5, 7, 9, 11];
      var sysNotes = [];
      picked.forEach(function (p) {
        p.st = stemInfo(p);
        /* 실제 음표 머리인지 — 쉼표 글리프의 자국을 음표로 오인해 쉼표 영역을 막지 않도록 구분한다 */
        p.fcls = headFillClass(p);
        p.real = !!(p.refOk && isNoteHead(p)) && !beamLike(p) && !restShapedAt(p);
        p.flg = (p.real && p.st.has) ? flagCountOf(p, p.st) : 0;
        p.beams = (p.real && p.st.has) ? beamCountOf(p, p.st) : 0;
        if (typeof window !== 'undefined' && window.__OMR_DBG) {
          try {
            var _bb = inkBoxOf(p, s.sp * 0.95, s.sp * 1.25);
            window.__OMR_DBG.push({ bl: beamLike(p), rs: restShapedAt(p), wh: headWidthOk(p), ih: isNoteHead(p), ss: +stemSpOf(p).toFixed(2), xi: +p._xi.toFixed(1), yi: +(p._yi + y0).toFixed(1), th: th, sysTop: s.top, x: +p.x.toFixed(1), y: +(p.y + y0).toFixed(1), py: +p.y.toFixed(1), d: +p.d.toFixed(2), refOk: !!p.refOk, fcls: p.fcls, hh: !!headHeightOk(p), real: !!p.real, stem: +p.st.len.toFixed(2), beams: p.beams, flg: p.flg, bw: +_bb.w.toFixed(2), bh: +_bb.h.toFixed(2), sp: +s.sp.toFixed(2) });
          } catch (e) {}
        }
      });
      /* 1.1.11 — 반복 기호(|: :|) 옆의 점·굵은 선 조각은 음표가 아니다
         1.1.16 — 이 규칙은 겹세로줄(‖) 옆 1.2sp 안의 '진짜 음표'까지 지워서(예: 이 곡 8단 첫 음)
         폐지한다. 반복 점·굵은 줄 조각은 headWidthOk(폭<0.95sp)가 이미 음표에서 걸러낸다. */
      /* 1.1.16 — 화음(같은 기둥에 머리 둘 이상): 기둥이 머리 반대편까지 길게 이어지면 stemSpOfEx 의 엄격한
         '붙음' 조건이 실패한다. 이미 실제 음표로 인정된 머리와 같은 기둥 x(±2.5px)·세로 1.1~5sp 안에 있는
         후보는 화음 머리로 인정한다. */
      (function () {
        var rlC = picked.filter(function (p) { return p.real; });
        picked.forEach(function (p) {
          if (p.real || !p.refOk) return;
          var ex = stemSpOfEx(p);
          if (!(ex.len >= 2.6 && ex.loose)) return;
          if (!headHeightOk(p, true) || !headWidthOk(p) || !ledgerOk(p) || beamLike(p) || restShapedAt(p)) return;
          /* 1.1.17 — 화음 머리라도 속빈 머리는 고리 모양이어야 한다(빔·붙임줄·기둥 끝자락이 화음으로 살아나던 것 차단) */
          if (p.fcls === 1 && !ringOk(p)) return;
          if (p.d < 0.5) return;   /* 1.1.19 — 꼬리·깃발 조각(약한 잉크)은 화음 머리로 보지 않는다 */
          for (var ci = 0; ci < rlC.length; ci++) {
            var q = rlC[ci];
            if (q.st && q.st.x != null && Math.abs(q.st.x - ex.x) <= 2.5 && Math.abs(q.x - p.x) <= s.sp * 0.7 && Math.abs(q.y - p.y) >= s.sp * 1.1 && Math.abs(q.y - p.y) <= s.sp * 5) { p.real = true; break; }
          }
        });
      })();
      /* 머리 중심 보정 뒤 같은 머리에서 두 후보가 남는 경우(속빈 머리 고리의 위·아래) 하나로 합침 */
      (function () {
        var rl = picked.filter(function (p) { return p.real; });
        for (var a1 = 0; a1 < rl.length; a1++) {
          if (rl[a1].dup2) continue;
          for (var b1 = a1 + 1; b1 < rl.length; b1++) {
            if (rl[b1].dup2) continue;
            if (Math.abs(rl[a1].x - rl[b1].x) < s.sp * 0.72 && Math.abs(rl[a1].y - rl[b1].y) < s.sp * 0.85) {
              if (rl[a1].d >= rl[b1].d) rl[b1].dup2 = 1; else rl[a1].dup2 = 1;
            }
          }
        }
        rl.forEach(function (p) { if (p.dup2) p.real = false; });
      })();
      /* 1.1.16 — 같은 기둥의 반대쪽 끝에 놓인 '빔 자락·꼬리 조각' 후보 제거:
         실제 음표 머리에서 가로 0.6sp 안·세로 2.8~4.6sp 떨어진 곳에 걸린 후보는 머리가 아니다(화음은 보통 1.5sp 안). */
      (function () {
        var rl0 = picked.filter(function (p) { return p.real; });
        for (var a0 = 0; a0 < rl0.length; a0++) {
          if (rl0[a0].real === false) continue;
          for (var b0 = 0; b0 < rl0.length; b0++) {
            if (a0 === b0 || rl0[b0].real === false) continue;
            var A0 = rl0[a0], B0 = rl0[b0];
            var dx0 = Math.abs(A0.x - B0.x), dy0 = Math.abs(A0.y - B0.y);
            if (dx0 < s.sp * 0.6 && dy0 > s.sp * 2.5 && dy0 < s.sp * 4.7 && (A0.st && B0.st && A0.st.len >= 3.5 && B0.st.len >= 3.5)) {
              /* 더 진한 쪽(d)을 머리로 남기고 다른 쪽을 버린다 */
              if (A0.d >= B0.d) B0.real = false; else A0.real = false;
            }
          }
        }
      })();
      /* 1.1.11 — 머리 옆 점(붙임줄표)·깃발(flag) 조각이 별도 음표로 잡히는 것을 막는다:
         더 진한 실제 머리에서 가로 0.55~1.2sp 떨어져 있고 세로 2.2sp 안이면 같은 음표의 부속 조각으로 보고 버린다.
         (같은 x의 화음은 가로 차이가 0.55sp 미만이라 이 규칙에 걸리지 않는다) */
      (function () {
        var rl2 = picked.filter(function (p) { return p.real; }).sort(function (a, b) { return (b.d - a.d) || (b.stem ? 1 : 0) - (a.stem ? 1 : 0); });
        for (var a2 = 0; a2 < rl2.length; a2++) {
          if (rl2[a2].drop2) continue;
          for (var b2i = a2 + 1; b2i < rl2.length; b2i++) {
            if (rl2[b2i].drop2) continue;
            var dx2 = Math.abs(rl2[b2i].x - rl2[a2].x), dy2 = Math.abs(rl2[b2i].y - rl2[a2].y);
            if (dx2 >= s.sp * 0.55 && dx2 <= s.sp * 1.25 && dy2 <= s.sp * 3.2) { rl2[b2i].drop2 = 1; rl2[b2i].real = false; }
            else if (dx2 < s.sp * 0.55 && dy2 > s.sp * 1.2 && rl2[b2i].d < 0.60) { rl2[b2i].drop2 = 1; rl2[b2i].real = false; }
          }
        }
      })();
      var xsSorted = picked.filter(function (p) { return p.real; }).map(function (p) { return p.x; }).sort(function (a, b) { return a - b; });
      function nextNoteXof(x) { for (var i4 = 0; i4 < xsSorted.length; i4++) if (xsSorted[i4] > x + s.sp * 0.55) return xsSorted[i4]; return null; }
      /* 1.1.11 — 조표(♭·♯)를 음이름에 반영한다. 예: ♭4개(Bb·Eb·Ab·Db), ♯1개(F#) */
      var keyDelta = [0, 0, 0, 0, 0, 0, 0];
      for (var kf2 = 0; kf2 < keySig.flats; kf2++) keyDelta[KEY_FLAT_LETTERS[kf2]] = -1;
      for (var ks2 = 0; ks2 < keySig.sharps; ks2++) keyDelta[KEY_SHARP_LETTERS[ks2]] = 1;
      /* 1.1.16 — 줄 중간 전조가 있으면 그 x 이후 음표부터 새 조표(예: ♯2 = F♯·C♯)를 적용 */
      function keyDeltaAt(x) {
        if (!keyChanges.length) return keyDelta;
        var ks = keySig;
        for (var qk = 0; qk < keyChanges.length; qk++) if (x >= keyChanges[qk].x) ks = keyChanges[qk];
        if (ks === keySig) return keyDelta;
        var kd = [0, 0, 0, 0, 0, 0, 0];
        for (var kf3 = 0; kf3 < ks.flats; kf3++) kd[KEY_FLAT_LETTERS[kf3]] = -1;
        for (var ks3 = 0; ks3 < ks.sharps; ks3++) kd[KEY_SHARP_LETTERS[ks3]] = 1;
        return kd;
      }
      /* 1.1.11 — 마디 안 임시표(♯·♭·♮): 음표 머리 바로 왼쪽(0.65~2.4sp)의 세로획/격자 무늬를 읽는다.
         ♭=긴 세로획 1줄+오른쪽 아래 둥근 머리, ♯=세로획 2줄(위·아래 끝이 나란함)+가로획 2줄,
         ♮=세로획 2줄(위·아래가 엇갈림)+가로획 2줄. */
      function detectAccidental(p) {
        var sp = s.sp;
        /* 1.1.16 — 임시표는 음표 머리 바로 왼쪽(0.62~2.05sp)의 독립 글리프며, 조표와 같은 글리프 판별기
           (scanAccGlyphs: 세로획→♭·♯·♮)를 그대로 쓴다. 앞 음표의 머리·기둥 자락은 창 밖으로 잘라
           ♭ 오탐(멀쩡한 음을 반음 낮추던 문제)을 없앴고, 오선 줄을 타고 옆 음표와 이어지지 않는다. */
        var prevX = null;
        for (var qx = 0; qx < xsSorted.length; qx++) { if (xsSorted[qx] < p.x - sp * 0.55) prevX = xsSorted[qx]; else break; }
        var wx0 = Math.max(0, Math.round(Math.max(p.x - sp * 2.35, prevX != null ? prevX + sp * 0.9 : -1e9)));
        var wx1 = Math.min(W - 1, Math.round(p.x - sp * 0.28));
        if (wx1 - wx0 < 3) return null;
        var cyP = p.y + y0;
        var wy0 = cyP - sp * 2.2, wy1 = cyP + sp * 2.2;
        var gs = scanAccGlyphs(dark, W, H, s, wx0, wx1, wy0, wy1);
        var best = null;
        for (var gi = 0; gi < gs.length; gi++) {
          var g = gs[gi];
          if (g.type !== 'sharp' && g.type !== 'flat' && g.type !== 'natural') continue;
          if (g.x0 <= wx0 + 1 || g.x1 >= wx1 - 1) continue;       /* 창 경계에 걸친 획은 앞 음표 자락·마디선 */
          if (g.y0 <= wy0 + 2 || g.y1 >= wy1 - 2) continue;       /* 위·아래로 잘린 획(마디선 일부)도 제외 */
          if (g.hS < 1.5 || g.hS > 3.0 || g.wS > 1.3) continue;
          var yc = (g.y0 + g.y1) / 2;
          if (Math.abs(yc - cyP) > sp * 0.65) continue;
          var score = (g.wS * g.hS) * (1.2 - Math.min(0.9, Math.abs(yc - cyP) / (sp * 1.5)));
          if (!best || score > best.score) best = { type: g.type, delta: g.type === 'sharp' ? 1 : (g.type === 'flat' ? -1 : 0), score: score, x: g.xc, dbg: { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, hS: +g.hS.toFixed(2), wS: +g.wS.toFixed(2), wx0: wx0, wx1: wx1 } };
        }
        if (typeof window !== 'undefined' && window.__ACC_DBG3 && best) { try { window.__ACC_DBG3.push({ top: s.top, px: Math.round(p.x), py: Math.round(p.y + y0), acc: best }); } catch (e) {} }
        return best;
      }

      /* 1.1.11 — 조표 + 마디 내 임시표 적용: 같은 마디 같은 음이름(계이름)에 유지, 마디가 바뀌면 조표로 리셋 */
      var realPicked = picked.filter(function (p) { return p.real; });
      realPicked.forEach(function (p) {
        var bi0 = 0;
        for (var bj0 = 0; bj0 < bars.length; bj0++) if (p.x >= bars[bj0].x0 - s.sp * 0.5) bi0 = bj0;
        p._bi = bi0;
      });
      realPicked.sort(function (a, c) { return (a._bi - c._bi) || (a.x - c.x) || (a.y - c.y); });
      var accByBar = {};
      if (typeof window !== 'undefined' && window.__PITCH_DBG) { try { window.__PITCH_DBG.push({ top: s.top, rp: realPicked.filter(function (p) { return p.x > 1150 && p.x < 1270; }).map(function (p) { return { x: Math.round(p.x), y: Math.round(p.y + y0), d: +p.d.toFixed(2), bi: p._bi, real: !!p.real }; }) }); } catch (e) {} }
      realPicked.forEach(function (p) {
        var bi = p._bi;
        var cy = p.y + y0;
        /* 1.1.13 — 음표의 x 위치에서 본 맨 아래줄 높이(기울기 보간) + 음자리표 기준줄(dia)
           높은음자리표 맨 아래줄 E4 = dia 30, 낮은음자리표 맨 아래줄 G2 = dia 18, 가온음자리표 맨 아래줄 F3 = dia 24 */
        var dia = clefBase + Math.round((staffLineY(s, 4, p.x) - cy) / (s.sp / 2));
        if (dia < 6 || dia > 60) return;
        var oct = Math.floor(dia / 7), stp = ((dia % 7) + 7) % 7;
        if (p.x < ext.x0 - 1 || p.x > ext.x1 + 1) return;   /* 오선 영역 밖은 무시 */
        if (p.x < headerEnd - s.sp * 0.3) return;           /* 음자리표·조표·박자표 자리 */
        if (p.x < bars[0].x0 - s.sp * 0.6) return;
        /* 1.1.16 — 줄 중간 전조 글리프(♮·♯·♭) 자리를 음표로 오인하지 않는다 */
        for (var kcq = 0; kcq < keyChanges.length; kcq++) {
          if (p.x >= keyChanges[kcq].x0 - s.sp * 0.15 && p.x <= keyChanges[kcq].x1 + s.sp * 0.15) { p.real = false; return; }
        }
        /* 1.1.17 — 줄 중간 박자표 글리프(2/4·C) 자리도 음표가 아니다 */
        for (var ktq = 0; ktq < tsMarks.length; ktq++) {
          if (p.x >= tsMarks[ktq].x0 && p.x <= tsMarks[ktq].x1) { p.real = false; return; }
        }
        /* 1.1.17 — 머리부(음자리표·조표·박자표) 글리프 영역 안의 잔여 후보도 음표가 아니다 */
        if (tsOk && p.x >= timeSig.x0 - s.sp * 0.3 && p.x <= timeSig.x1 + s.sp * 0.3) { p.real = false; return; }
        var st = p.st || { len: 0, has: false, x: p.x, top: p.y, bot: p.y, up: true };
        var hollow = (p.fcls === 1);                        /* 속빈 머리 = 2분·온음표 (1.1.10: 구멍 비율로 판정) */
        var beams = beamCountOf(p, st), flags = beams ? 0 : flagCountOf(p, st);
        var dot = hasDotOf(p, nextNoteXof(p.x));
        var base;
        if (hollow) base = st.has ? 2 : 4;                 /* 2분음표 / 온음표 */
        else if (beams >= 3) base = 0.25;              /* 1.1.11 — 32분음표(빔 3줄) 오탐 억제: 최소 16분음표로 보수적으로 */
        else if (beams === 2 || flags >= 2) base = 0.25;
        else if (beams === 1 || flags === 1) base = 0.5;
        else base = 1;
        var dur = base * (dot && base < 4 ? 1.5 : 1);
        var acc = detectAccidental(p);
        p.accObj = acc;
        var accBar = accByBar[bi] || (accByBar[bi] = {});
        if (acc) accBar[stp] = acc.delta;                   /* 같은 마디 같은 음이름에 유지(자연표는 0) */
        var kdHere = keyDeltaAt(p.x);
        var useDelta = (accBar[stp] !== undefined) ? accBar[stp] : kdHere[stp];
        var midi = (oct + 1) * 12 + PMS[stp] + useDelta;
        sysNotes.push({ x: p.x, y: cy, m: midi, sp: s.sp, sysBar: bi, dur: dur, base: base,
          hollow: hollow, stem: st.has, stemUp: !!(st && st.up), beams: beams, flags: flags, dot: dot,
          hole: +headHoleFrac(p).toFixed(3), acc: acc ? acc.type : '' });
      });

      /* ---------- 3.5) 쉼표(온·2분·4분·8분) 찾기 (1.1.9) ---------- */
      var sysRests = [];
      (function detectRests() {
        var ry0 = Math.max(0, Math.round(s.top - s.sp * 0.4 - y0)), ry1 = Math.min(hh - 1, Math.round(s.bot + s.sp * 0.4 - y0));
        var xa0 = Math.max(0, Math.round(headerEnd + s.sp * 0.1)), xb0 = Math.min(W - 2, Math.ceil(ext.x1) - 2);
        if (xb0 - xa0 < s.sp * 2 || ry1 - ry0 < 5) return;
        var rw = xb0 - xa0 + 1, rh = ry1 - ry0 + 1;
        var blocked = new Uint8Array(rw * rh);
        function mark(x0, x1, y0b, y1b) {
          var ax = Math.max(xa0, Math.round(x0)), bx = Math.min(xb0, Math.round(x1));
          var ay = Math.max(ry0, Math.round(y0b)), by = Math.min(ry1, Math.round(y1b));
          for (var yy = ay; yy <= by; yy++) for (var xx = ax; xx <= bx; xx++) blocked[(yy - ry0) * rw + (xx - xa0)] = 1;
        }
        picked.forEach(function (p) {
          if (!p.real) return;
          var st = p.st || {};
          mark(p.x - s.sp * 0.85, p.x + s.sp * 0.85, p.y - s.sp * 0.70, p.y + s.sp * 0.70);          /* 머리 */
          if (st.x != null && st.has) {
            mark(st.x - s.sp * 0.30, st.x + s.sp * 0.30, Math.min(st.top, p.y - s.sp * 0.6), Math.max(st.bot, p.y + s.sp * 0.6));  /* 기둥 */
            var bm = p.beams || 0;
            if (bm) { var tip2 = st.up ? st.top : st.bot; mark(st.x - s.sp * 4.5, st.x + s.sp * 4.5, tip2 - s.sp * (st.up ? 0.4 : 2.0), tip2 + s.sp * (st.up ? 2.0 : 0.4)); }
            if (p.flg) { var tip3 = st.up ? st.top : st.bot; mark(st.x, st.x + s.sp * 1.4, tip3 - s.sp * (st.up ? 0.2 : 2.5), tip3 + s.sp * (st.up ? 2.5 : 0.2)); }   /* 꼬리 */
          }
          /* 임시표(머리 왼쪽)도 쉼표로 오인하지 않게 막는다 */
          if (p.accObj) mark(p.x - s.sp * 2.45, p.x - s.sp * 0.70, p.y - s.sp * 1.25, p.y + s.sp * 1.25);
        });
        var seen = new Uint8Array(rw * rh), stack = [];
        function isInk(ix, iy) { return iy >= 0 && iy < rh && ix >= 0 && ix < rw && rstrip[(iy + ry0) * W + (ix + xa0)] && !blocked[iy * rw + ix]; }
        for (var iy = 0; iy < rh; iy++) {
          for (var ix = 0; ix < rw; ix++) {
            if (seen[iy * rw + ix] || !isInk(ix, iy)) continue;
            var area = 0, mnx = ix, mxx = ix, mny = iy, mxy = iy;
            stack.length = 0; stack.push(ix, iy); seen[iy * rw + ix] = 1;
            while (stack.length) {
              var cyi = stack.pop(), cxi = stack.pop(); area++;
              if (cxi < mnx) mnx = cxi; if (cxi > mxx) mxx = cxi; if (cyi < mny) mny = cyi; if (cyi > mxy) mxy = cyi;
              for (var d4 = 0; d4 < 4; d4++) {
                var nx = cxi + (d4 === 0 ? 1 : d4 === 1 ? -1 : 0), ny = cyi + (d4 === 2 ? 1 : d4 === 3 ? -1 : 0);
                if (isInk(nx, ny) && !seen[ny * rw + nx]) { seen[ny * rw + nx] = 1; stack.push(nx, ny); }
              }
            }
            if (area < 6) continue;
            var wPx = mxx - mnx + 1, hPx = mxy - mny + 1, wS = wPx / s.sp, hS = hPx / s.sp;
            var fill2 = area / (wPx * hPx);
            var gx0 = mnx + xa0, gx1 = mxx + xa0, gy0 = mny + ry0 + y0, gy1 = mxy + ry0 + y0;
            var rcx = (gx0 + gx1) / 2;
            var kind = null, rdur = 0;
            /* 1.1.16 — 온·2분 쉼표(가로 직사각형)의 두께 하한을 0.18→0.4sp 로 올렸다.
               예전에는 얇은 빔 조각·오선 잔여 자국(hS 0.22)이 '온쉼표(dur 4)'로 잡혀
               8분 쉼표와 같은 x 에서 합쳐지며 8분 쉼표가 4박으로 바뀌었다. */
            if (hS <= 0.85 && hS >= 0.4 && wS >= 0.55 && wS <= 1.7 && wS >= hS * 1.45 && fill2 >= 0.62 && area >= s.sp * s.sp * 0.2) {
              /* 온·2분 쉼표: 얇은 직사각형. 2번째 줄에 매달리면 온쉼표, 가운데 줄 위에 얹히면 2분쉼표 */
              var dW = Math.abs(gy0 - staffLineY(s, 1, rcx)), dH = Math.abs(gy1 - staffLineY(s, 2, rcx));
              if (dW <= dH) { kind = 'w'; rdur = 4; } else { kind = 'h'; rdur = 2; }
            } else if (hS >= 2.3 && hS <= 3.35 && wS >= 0.85 && wS <= 1.8 && fill2 <= 0.78 && area >= s.sp * s.sp * 0.22) {
              kind = 'q'; rdur = 1;
            } else if (hS >= 1.0 && hS < 2.3 && wS >= 0.85 && wS <= 1.8 && fill2 <= 0.78 && area >= s.sp * s.sp * 0.10) {
              kind = 'e'; rdur = 0.5;
            }
            if (!kind) continue;       /* 1.1.12 — 모양이 맞지 않으면 쉼표가 아니다(1.1.11에서 빠져 kind=null·dur=0 쓰레기 쉼표가 생겼다) */
            /* 1.1.19 — 점쉼표(6/8 첫 박 점4분쉼표 등): 쉼표 오른쪽의 작은 점을 보고 음가를 1.5배로 */
            if (kind === 'q' || kind === 'e') {
              var dotNextX = null;
              for (var dn0 = 0; dn0 < sysNotes.length; dn0++) {
                if (sysNotes[dn0].sysBar === undefined) continue;
                if (sysNotes[dn0].x > rcx + s.sp * 0.4 && (dotNextX == null || sysNotes[dn0].x < dotNextX)) dotNextX = sysNotes[dn0].x;
              }
              var rdDotP = { x: rcx, y: (gy0 + gy1) / 2 - y0 };
              if (hasDotOf(rdDotP, dotNextX)) rdur = rdur * 1.5;
            }
            /* 1.1.17 — 줄 중간 박자표 글리프(2/4·C)의 획 조각이 쉼표로 잡히면 버린다 */
            var inTS = false;
            for (var krt = 0; krt < tsMarks.length; krt++) if (rcx >= tsMarks[krt].x0 && rcx <= tsMarks[krt].x1) { inTS = true; break; }
            if (inTS) continue;
            /* 1.1.19 — 왼쪽에 세로줄기(음표 기둥)가 바짝 붙어 있으면 8분 쉼표가 아니라 음표 꼬리 조각이다 */
            var adjStem = 0, hRows = mxy - mny + 1;
            for (var ay1 = mny; ay1 <= mxy; ay1++) {
              for (var ax1 = gx0 - 3; ax1 < gx0; ax1++) if (ax1 >= 0 && rstrip[(ay1 + ry0) * W + ax1]) { adjStem++; break; }
            }
            if (adjStem >= hRows * 0.5) continue;
            /* 1.1.19 — 마디선 바로 옆(0.45sp 안)의 세로 조각은 마디선 파편이므로 쉼표가 아니다 */
            var nearBL = false;
            for (var bq1 = 0; bq1 < bars.length; bq1++) {
              if (Math.abs(rcx - bars[bq1].x0) < s.sp * 0.45 || Math.abs(rcx - bars[bq1].x1) < s.sp * 0.45) { nearBL = true; break; }
            }
            if (nearBL) continue;
            var rbi = 0;
            for (var bj2 = 0; bj2 < bars.length; bj2++) if (rcx >= bars[bj2].x0 - s.sp * 0.5) rbi = bj2;
            if (typeof window !== 'undefined' && window.__RESTDBG2) { try { window.__RESTDBG2.push({ top: s.top, x: Math.round(rcx), hS: +hS.toFixed(2), wS: +wS.toFixed(2), fill: +fill2.toFixed(2), area: Math.round(area), kind: kind, rdur: rdur }); } catch (e) {} }
            sysRests.push({ x: rcx, sp: s.sp, sysBar: rbi, dur: rdur, kind: kind, y: (gy0 + gy1) / 2 });
          }
        }
      })();
      /* 1.1.11 — 음표 머리·깃발·점 바로 옆(1.75sp 안)에서 잡힌 '쉼표'는 음표 부속 조각이므로 버린다 */
      (function () {
        var kept = [];
        sysRests.forEach(function (r) {
          if (r.lead) { kept.push(r); return; }
          var near = false;
          for (var ni = 0; ni < sysNotes.length; ni++) {
            if (sysNotes[ni].sysBar === r.sysBar && Math.abs(sysNotes[ni].x - r.x) < s.sp * 1.15) { near = true; break; }
          }
          if (!near) kept.push(r);
        });
        sysRests = kept;
      })();
      /* 1.1.11 — 마디 시작 쉼표: 첫 음표 앞 자리에 쉼표 잉크 덩어리가 있으면 앞 쉼표로 넣는다.
         (반복 기호 점·마디선을 피해 마디 왼쪽 1.6sp 뒤부터 첫 음표 0.8sp 앞까지를 본다)
         높이 ≤2.5sp = 8분 쉼표(0.5박), 그보다 크면 4분 쉼표(1박)로 보수적으로 읽는다. */
      (function () {
        bars.forEach(function (b, bi) {
          var bn = sysNotes.filter(function (n) { return n.sysBar === bi; }).sort(function (a, c) { return a.x - c.x; });
          if (!bn.length) return;
          var br = sysRests.filter(function (r) { return r.sysBar === bi; }).sort(function (a, c) { return a.x - c.x; });
          if (br.length && br[0].x < bn[0].x - s.sp * 0.2) return;      /* 이미 앞 쉼표가 검출됨 */
          var firstX = bn[0].x;
          var gxStart = b.x0 + s.sp * 1.6;
          for (var kts = 0; kts < tsMarks.length; kts++) if (tsMarks[kts].bi === bi) gxStart = Math.max(gxStart, tsMarks[kts].x1 + s.sp * 0.25);
          var gx0 = Math.round(gxStart), gx1 = Math.round(firstX - s.sp * 0.8);
          if (gx1 - gx0 < s.sp * 0.4) return;
          var minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, cnt = 0;
          for (var gx = gx0; gx <= gx1; gx++) {
            for (var gy = Math.max(0, Math.round(s.top - y0)); gy <= Math.min(hh - 1, Math.round(s.bot - y0)); gy++) {
              if (rstrip[gy * W + gx]) { cnt++; if (gx < minX) minX = gx; if (gx > maxX) maxX = gx; if (gy < minY) minY = gy; if (gy > maxY) maxY = gy; }
            }
          }
          if (cnt < s.sp * s.sp * 0.12) return;
          var wS = (maxX - minX + 1) / s.sp, hS = (maxY - minY + 1) / s.sp;
          /* 1.1.19 — 마디 시작 쉼표 후보도 쉼표 글리프 모양이어야 한다(기둥·꼬리 파편으로 유령 쉼표가 생기지 않게) */
          if (wS < 0.55 || wS > 2.3 || hS < 0.9 || hS > 3.4) return;
          var rd = hS <= 2.5 ? 0.5 : 1.0;
          sysRests.push({ x: (b.x0 + firstX) / 2, sp: s.sp, sysBar: bi, dur: rd, kind: rd < 1 ? 'e' : 'q', y: staffLineY(s, 2, (b.x0 + firstX) / 2), lead: true });
        });
      })();
      /* 1.1.11 — 같은 쉼표 글리프가 조각으로 두 번 잡히면 하나로 합친다(같은 마디·0.9sp 안) */
      (function () {
        sysRests.sort(function (a, b) { return (a.sysBar - b.sysBar) || (a.x - b.x); });
        var out = [];
        sysRests.forEach(function (r) {
          var last = out[out.length - 1];
          if (last && last.sysBar === r.sysBar && Math.abs(last.x - r.x) < s.sp * 0.95) {
            if ((r.dur || 0) > (last.dur || 0)) last.dur = r.dur;
          } else out.push(r);
        });
        sysRests = out;
      })();
      if (typeof window !== 'undefined' && window.__RESTDBG) { try { window.__RESTDBG.push({ top: s.top, rests: sysRests.map(function (r) { return { x: Math.round(r.x), dur: r.dur, kind: r.kind, lead: !!r.lead }; }) }); } catch (e) {} }
      /* 1.1.18 — 이음줄·붙임줄 활 검출 → 음표에 tieNext / slurStart / slurCont 표시 */
      try { detectSlurTies(dark, W, H, s, sysNotes); } catch (eSL) { if (typeof window !== 'undefined') { try { window.__ARC_ERR = String(eSL && eSL.stack || eSL); } catch (e) { } } }
      systems.push({ top: s.top, bot: s.bot, sp: s.sp, slope: s.slope || 0, xRef: s.xRef || 0, clefName: clefType, clefDbg: clefInfo, bars: bars, notes: sysNotes, rests: sysRests,
        keySig: { flats: keySig.flats, sharps: keySig.sharps, at: keySig.at || [], changes: keyChanges }, timeSig: timeSig, clefEnd: clefEnd, headerEnd: headerEnd });
      sysNotes.forEach(function (n) { allNotes.push(n); });
    });
    return { systems: systems, notes: allNotes, grandGroups: grandGroups, skippedStaves: skippedStaves };
  }

  /* 가져온 악보를 연주 가능한 곡(pc)으로 만든다.
     마디마다 오선 위 위치(x0,x1,y,h)와 음표의 x를 그대로 들고 있어서
     소리가 나는 시점과 커서 위치가 1:1로 맞는다. */
  /* ================= 가져온 악보 → 연주할 곡 =================
     ① sh.score 가 있으면(Gemini AI·MusicXML·MIDI) 그 구조를 그대로 쓴다 — 박자·음가 100% 정확.
     ② 그림 악보(오프라인 OMR)는 detectScore 가 읽은 음가(dur)·쉼표(rests)로 마디 안 박자를 누적한다. */
  function showPieceOnScreen() {
    if (S.sec !== 'practice') {
      S.sec = 'practice';
      $$('#navJump a').forEach(function (a) { a.classList.toggle('on', a.dataset.sec === 'practice'); });
      $$('section.page').forEach(function (s) { s.style.display = (s.id === 'sec-practice') ? '' : 'none'; });
      renderPractice();
    }
    renderViewer();
    syncBar();
    setTimeout(function () {
      var v = $('#ownView');
      if (v) v.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  /* Gemini Vision 결과(sh.ai) 또는 MusicXML/MIDI 결과(sh.score)로부터 연주 가능한 곡을 만든다.
     sh.ai: { bpm, bars:[ { num, den, pickup, sys, events:[ { m, dur, rest, x } ] } ] } (x = 0~1 가로 비율)
     sh.score: { bpm, title, num, den, bars:[ [ {m,d,rest}, ... ] ] } (그림 없이 내장 SVG 악보로 그린다) */
  function openStructuredSheet(sh) {
    var D = sh.ai || sh.score;
    var isImg = !!sh.image;
    if (!isImg) {
      /* MusicXML/MIDI — 내장 SVG 악보 연주곡과 똑같은 형식(pc.bars)으로 만든다 */
      var srcBars = (D.bars || []).map(function (b) { return (b.events || b).map(function (e) { return e.rest ? { m: 0, d: e.dur || e.d || 1, rest: true } : { m: e.m == null ? e.midi : e.m, d: e.dur || e.d || 1 }; }); });
      var pc0 = {
        id: sh.id, title: D.title || sh.name || '악보', sub: '가져온 악보(' + (sh.src === 'xml' ? 'MusicXML' : 'MIDI') + ') · ' + srcBars.length + '마디',
        tempo: D.bpm || sh.tempo || 80, num: D.num || sh.num || 4, den: D.den || sh.den || 4, key: D.key || 0,
        bars: srcBars, sheet: sh, lv: ''
      };
      prepare(pc0);
      pc0.id = sh.id; pc0.sheet = sh; pc0.isImported = true;
      pc0.omrInfo = '가져온 악보(' + (sh.src === 'xml' ? 'MusicXML' : 'MIDI') + ') · ' + pc0.barInfo.length + '마디 · 음 ' + pc0.ev.filter(function (e) { return !e.rest; }).length + '개';
      P.piece = pc0; P.selA = null; P.selB = null; P.curBeat = 0; P.speed = 100;
      stopPlay(); showPieceOnScreen();
      return;
    }
    var W = sh.w || 1000, Hp = sh.h || 1000;
    var bars = D.bars || [];
    var nbars = bars.length;
    var pc = {
      id: sh.id, title: sh.name, image: sh.image, tempo: D.bpm || sh.tempo || 80, num: sh.num || 4, den: sh.den || 4, key: 0,
      bars: [], ev: [], totalBeats: 0, barInfo: [], sheet: sh, bq: 0, sysCount: sh.systems || 0, omrSrc: sh.src || 'gemini', isImported: true
    };
    var accBeat = 0, noteCount = 0;
    bars.forEach(function (b, bi) {
      var num = b.num || pc.num || 4, den = b.den || pc.den || 4;
      var bqB = num * 4 / den;
      var evs = (b.events || []).slice();
      /* x(가로 비율)가 없으면 시각 비율(xNorm)이 있으면 그걸, 없으면 균등 배치 */
      var totalD = 0; evs.forEach(function (e) { totalD += Math.max(0.05, +e.dur || 1); });
      var mmr = Math.max(0, Math.round(+b.multiMeasureRest || 0));
      var pickup = !mmr && (!!b.pickup || (b.pickup !== false && totalD > 0 && totalD < bqB - 1e-6 && bi === 0));
      var len = mmr > 1 ? bqB * mmr : (pickup ? totalD : bqB);
      if (!mmr && totalD > len + 1e-6) len = totalD;         /* 못갖춘마디가 아닌데 길면 그 마디 길이를 따른다 */
      if (mmr > 1) evs = [];                                 /* 멀티마디 쉼표는 음표가 아니라 한 덩어리 쉼표로 */
      var gi = { start: accBeat, len: len, index: bi, sys: b.sys || 0, x0: 0.03, x1: 0.97, y: 0.05, h: 0.9, anchor: [] };
      var x0 = 0.04, x1 = 0.96, t2 = 0;
      evs.forEach(function (e, k) {
        var d = Math.max(0.05, +e.dur || 1);
        var xr;
        if (typeof e.x === 'number' && e.x >= 0 && e.x <= 1) xr = e.x;
        else if (typeof e.xNorm === 'number' && e.xNorm >= 0 && e.xNorm <= 1) xr = e.xNorm;
        else xr = x0 + (x1 - x0) * (totalD > 0 ? (t2 + d * 0.5) / totalD : (k + 0.5) / Math.max(1, evs.length));
        xr = clamp(xr, 0.01, 0.99);
        if (e.rest) {
          pc.ev.push({ rest: true, d: d, t: accBeat + t2, td: d, beat: accBeat + t2, bar: bi, x: xr * W });
        } else {
          var mm = (e.m != null ? e.m : (e.midi != null ? e.midi : 60));
          pc.ev.push({ m: mm, d: d, t: accBeat + t2, td: d, rest: false, x: xr * W, beat: accBeat + t2, bar: bi });
          noteCount++;
        }
        gi.anchor.push({ b: accBeat + t2, x: xr });
        t2 += d;
      });
      if (!evs.length) { pc.ev.push({ rest: true, d: len, t: accBeat, td: len, beat: accBeat, bar: bi }); gi.anchor.push({ b: accBeat, x: 0.06 }, { b: accBeat + len, x: 0.94 }); }
      else {
        if (gi.anchor[0].b > accBeat + 0.02) gi.anchor.unshift({ b: accBeat, x: Math.max(0.02, gi.anchor[0].x - 0.05) });
        var lastA = gi.anchor[gi.anchor.length - 1];
        if (lastA.b < accBeat + len - 0.02) gi.anchor.push({ b: accBeat + len, x: Math.min(0.99, lastA.x + 0.08) });
      }
      pc.barInfo.push(gi);
      accBeat += len;
    });
    pc.totalBeats = accBeat;
    pc.noteCount = noteCount;
    pc.beatTone = !noteCount;
    pc.bq = pc.barInfo.length ? pc.barInfo[0].len : ((pc.num * 4) / pc.den);
    pc.omrInfo = 'AI 정밀 인식(Gemini) · ' + nbars + '마디 · ' + (noteCount ? ('음 ' + noteCount + '개') : '음표 없음') + (D.warn ? (' · ' + D.warn) : '');
    pc.sub = 'AI 정밀 악보 인식(Gemini) · ' + nbars + '마디';
    P.piece = pc; P.selA = null; P.selB = null; P.curBeat = 0; P.speed = 100;
    stopPlay(); showPieceOnScreen();
  }

  function openSheet(sh) {
    if (sh.score || sh.ai) { openStructuredSheet(sh); return; }
    var bq = (sh.num || 4) * 4 / (sh.den || 4);
    var W = sh.w || 1000, Hp = sh.h || 1000;
    var bars = (sh.bars && sh.bars.length) ? sh.bars : null;
    if (!bars) {
      /* 1.0.1에서 저장해 둔 악보 호환 */
      var bx = sh.barX || [], nb0 = Math.max(1, sh.nbars || (bx.length > 1 ? bx.length - 1 : 1));
      bars = [];
      for (var q = 0; q < nb0; q++) {
        var ax = bx[q] != null ? bx[q] : (q / nb0) * W;
        var ex = bx[q + 1] != null ? bx[q + 1] : ((q + 1) / nb0) * W;
        bars.push({ x0: clamp(ax / W, 0, 1), x1: clamp(ex / W, 0, 1), y: 0, h: 1, sys: 0 });
      }
    }
    if (!bars.length) bars = [{ x0: 0, x1: 1, y: 0.06, h: 0.86, sys: 0 }];
    var nbars = bars.length;
    /* 1.1.11 — 마디별 길이: 못갖춘마디(pickup)를 한 마디로 늘리지 않는다.
       첫 마디 음가 합이 박자보다 짧고 다른 마디가 박자와 맞으면 그 길이를 그대로 쓰고,
       마지막 마디가 첫 마디와 합쳐 한 마디가 되면 역시 그 길이로 둔다. */
    var byBar0 = {}, restByBar0 = {};
    (sh.notes || []).forEach(function (n) {
      var bb = (n.bar != null) ? clamp(n.bar, 0, nbars - 1) : 0;
      (byBar0[bb] = byBar0[bb] || []).push(n);
    });
    (sh.rests || []).forEach(function (r2) {
      var bb = (r2.bar != null) ? clamp(r2.bar, 0, nbars - 1) : 0;
      (restByBar0[bb] = restByBar0[bb] || []).push(r2);
    });
    function rawBarSum(bi) {
      var list = (byBar0[bi] || []).slice().sort(function (a, c) { return a.x - c.x; });
      var groups = [];
      list.forEach(function (n) {
        var g = groups[groups.length - 1];
        if (g && Math.abs(g.x - n.x) < Math.max(3, (n.sp || 12) * 0.5)) { if ((n.dur || 1) > g.dur) g.dur = n.dur || 1; }
        else groups.push({ x: n.x, dur: n.dur || 1 });
      });
      var sum = 0;
      groups.forEach(function (g) { sum += g.dur; });
      (restByBar0[bi] || []).forEach(function (r2) { sum += (r2.kind === 'w' && !groups.length) ? 0 : (r2.dur || 1); });
      return (groups.length || (restByBar0[bi] || []).length) ? sum : null;
    }
    var barLens = [], rawSums = [];
    for (var bli = 0; bli < nbars; bli++) { rawSums.push(rawBarSum(bli)); barLens.push((bars[bli] && bars[bli].bq) || bq); }
    if (nbars >= 2 && rawSums[0] != null && rawSums[0] >= 0.5 && rawSums[0] < bq - 0.26 &&
        rawSums.slice(1).some(function (v) { return v != null && Math.abs(v - bq) <= 0.26; })) {
      barLens[0] = rawSums[0];
      var lastRaw = rawSums[nbars - 1];
      if (lastRaw != null && lastRaw >= 0.5 && lastRaw < bq - 0.26 &&
          Math.abs(lastRaw + rawSums[0] - bq) <= 0.26) barLens[nbars - 1] = lastRaw;
    }
    /* 1.1.17 — 줄 중간 박자표(2/4 등)가 읽힌 마디는 그 박자 길이를 따른다(앞 박자와 무관하게 OMR 이 정한 bq). */
    for (var bqi = 0; bqi < nbars; bqi++) {
      if (bars[bqi] && bars[bqi].bq && bars[bqi].num) barLens[bqi] = bars[bqi].bq;
    }
    var total = barLens.reduce(function (t, v) { return t + v; }, 0);
    var pc = {
      id: sh.id, title: sh.name, image: sh.image, tempo: sh.tempo || 80,
      num: sh.num || 4, den: sh.den || 4, key: sh.key || 0,
      bars: [], ev: [], totalBeats: total, barInfo: [], sheet: sh, bq: bq,
      sysCount: sh.systems || 0, omrSrc: sh.src || 'omr', isImported: true
    };
    var accStart = 0;
    bars.forEach(function (b, i) {
      pc.barInfo.push({
        start: accStart, len: barLens[i], index: i, sys: b.sys || 0,
        x0: clamp(b.x0, 0, 1), x1: clamp(b.x1, 0, 1),
        y: (b.y == null ? 0 : clamp(b.y, 0, 1)), h: (b.h == null ? 1 : clamp(b.h, 0, 1)),
        anchor: []
      });
      accStart += barLens[i];
    });

    /* 음 → 이벤트: 1.1.9 — 음가(박)는 실제 기호(속빈/속찬 머리·빔·꼬리·점)에서 읽은 dur,
       쉼표는 rests 로 받아 마디 안에 x 순서대로 놓고 음가를 누적한다.
       마디마다 start = i*bq 에서 다시 시작하므로 중간 마디에서 커서·박자가 밀리지 않는다. */
    var byBar = {}, restByBar = {};
    (sh.notes || []).forEach(function (n) {
      var b = (n.bar != null) ? clamp(n.bar, 0, nbars - 1) : 0;
      (byBar[b] = byBar[b] || []).push(n);
    });
    (sh.rests || []).forEach(function (r2) {
      var b = (r2.bar != null) ? clamp(r2.bar, 0, nbars - 1) : 0;
      (restByBar[b] = restByBar[b] || []).push(r2);
    });
    var noteCount = 0;
    for (var b = 0; b < nbars; b++) {
      var gi = pc.barInfo[b], start = gi.start, bqB = gi.len;
      var list = (byBar[b] || []).slice().sort(function (a, c) { return (a.x - c.x) || (a.m - c.m); });
      var groups = [];
      list.forEach(function (n) {
        var g = groups[groups.length - 1];
        var tol = Math.max(3, (n.sp || 12) * 0.5);
        if (g && Math.abs(g.x - n.x) < tol) g.notes.push(n);
        else groups.push({ x: n.x, notes: [n] });
      });
      var items = [];
      groups.forEach(function (g) {
        /* 화음(같은 x 여러 음)은 한 음가 — 그 묶음에서 가장 많이 나온 음가, 동률이면 긴 쪽 */
        var cnt = {}, best = 1, bestC = 0;
        g.notes.forEach(function (n) { var d = (typeof n.dur === 'number' && n.dur > 0) ? n.dur : 1; cnt[d] = (cnt[d] || 0) + 1; });
        Object.keys(cnt).forEach(function (k) { var d = +k; if (cnt[k] > bestC || (cnt[k] === bestC && d > best)) { best = d; bestC = cnt[k]; } });
        items.push({ x: g.x, kind: 'n', notes: g.notes, dur: best });
      });
      (restByBar[b] || []).forEach(function (r2) {
        var rd = (r2.dur > 0 ? r2.dur : 1);
        /* 1.1.18 — 한 마디에 음표가 있는데 쉼표가 '온쉼표'(4박)로 잡혔으면 오인식(8분 쉼표 윗덩어리 등) → 8분 쉼표(0.5)로 본다.
           온쉼표는 한 마디 전체가 빈 경우에만 나온다. */
        if (groups.length && r2.kind === 'w' && rd >= 2) rd = 0.5;
        items.push({ x: r2.x, kind: 'r', dur: rd });
      });
      items.sort(function (a, c) { return a.x - c.x; });
      /* 1.1.19 — 다성부(화음·2성부) 마디: 플루트 멜로디(각 시점에서 가장 높은 음)만 남기고,
         음가는 가로 위치 간격으로 추정한다. 성부가 섞여 읽힌 음가·중복 음으로 박자가 무너지던 문제 해결. */
      (function () {
        var pgs = 0;
        groups.forEach(function (g) { if (g.notes.length >= 2) pgs++; });
        if (pgs >= 2) {
          var mitems = groups.map(function (g) {
            var top = g.notes.slice().sort(function (a, c) { return (c.m - a.m) || (c.x - a.x); })[0];
            /* 그룹 음가: 빔·꼬리로 분명한 음(깊은 빔 우선) > 다수 음가 > 가장 긴 음가 */
            var gd = null, b2 = false, b1 = false, f1 = false;
            g.notes.forEach(function (n) {
              if ((n.beams || 0) >= 2) b2 = true;
              if ((n.beams || 0) === 1) b1 = true;
              if ((n.flags || 0) >= 1) f1 = true;
            });
            if (b2) gd = 0.25;
            else if (b1) gd = 0.5;
            else if (f1) {
              gd = 0.5;
              for (var fi = 0; fi < g.notes.length; fi++) if ((g.notes[fi].flags || 0) >= 2) gd = 0.25;
            }
            if (gd == null) {
              var cnt = {};
              g.notes.forEach(function (n) { var dv = (typeof n.dur === 'number' && n.dur > 0) ? n.dur : 1; cnt[dv] = (cnt[dv] || 0) + 1; });
              var bestD = 1, bestC = -1;
              Object.keys(cnt).forEach(function (k) { var dv = +k; if (cnt[k] > bestC || (cnt[k] === bestC && dv > bestD)) { bestC = cnt[k]; bestD = dv; } });
              gd = bestD;
            }
            return { x: g.x, kind: 'n', notes: [top], dur: gd, _poly: true };
          });
          items = mitems;
        }
      })();
      if (!items.length) {
        pc.ev.push({ rest: true, d: bqB, t: start, td: bqB, beat: start, bar: b });
      } else {
        /* 1.1.10 — 마디 음가 맞추기(템포 흔들림 제거 · 레가토 지속):
           ① 합이 넘치면 마디 전체를 bqB/sumD 비율로 곱해 찌그러뜨리지 않는다(마디마다 빨라졌다 느려지던 원인).
              대신 표준 음가 격자(0.25·0.5·0.75·1·1.5·2·3·4박) 안에서만 조정해 합을 bqB 에 정확히 맞춘다.
           ② 모자랄 때 실제로 검출된 쉼표만 쉼표로 두고, 쉼표 없이 비어 있는 자리는
              뒤에 빈 자리가 넓은 음표(특히 속빈 머리·점음표)의 지속 음가를 늘려 메운다 — 음이 짧게 끊기지 않는다.
           ③ 모든 음가가 표준 격자 위에 있으므로 모든 onset 도 표준 박자 격자 위에 놓인다. */
        var GRID = [0.125, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 4.5, 6].filter(function (v) { return v <= bqB + 1e-9; });
        function snapToGrid(v) {
          var best = GRID[0], bd = 1e9;
          for (var q = 0; q < GRID.length; q++) { var dd = Math.abs(GRID[q] - v); if (dd < bd - 1e-9) { bd = dd; best = GRID[q]; } }
          return best;
        }
        function gridUp(v) { for (var q = 0; q < GRID.length; q++) if (GRID[q] > v + 1e-6) return GRID[q]; return null; }
        function gridDown(v) { for (var q = GRID.length - 1; q >= 0; q--) if (GRID[q] < v - 1e-6) return GRID[q]; return null; }
        var bx0 = gi.x0 * W, bx1 = gi.x1 * W;
        var totalW = Math.max(1, bx1 - bx0);
        var hasNoteItem = false;
        items.forEach(function (it) { if (it.kind === 'n') hasNoteItem = true; });
        var durs = items.map(function (it) { return snapToGrid(Math.max(0.125, it.dur)); });
        function sumOf(arr) { var s = 0; for (var q = 0; q < arr.length; q++) s += arr[q]; return s; }
        /* 이 항목의 오른쪽에 비어 있는 자리를 박자로 환산한 기하 추정 */
        function geomAfter(i) {
          var x0i = items[i].x;
          var x1i = (i + 1 < items.length) ? items[i + 1].x : Math.max(bx1, x0i + 1);
          return Math.max(0, bqB * (x1i - x0i) / totalW);
        }
        function itemNoteOf(i) {             /* 이 항목의 대표 음표(음가가 같거나 첫 음) */
          if (items[i].kind !== 'n') return {};
          var ns = items[i].notes || [], n0 = ns[0] || {};
          for (var q7 = 0; q7 < ns.length; q7++) if (ns[q7].dur === items[i].dur) { n0 = ns[q7]; break; }
          return n0;
        }
        function itemScoreMeta(i) {          /* 속빈 머리 가능성(0~1): hollow 플래그 + 머리 구멍 비율 + 점 */
          var n0 = itemNoteOf(i);
          var hv = n0.hollow ? 1 : Math.min(1, (n0.hole != null ? n0.hole : 0) / 0.25);
          if (n0.dot) hv = Math.max(hv, 0.5);
          return hv;
        }
        var sumD = sumOf(durs);
        /* 1.1.11 — 셋잇단음표: 빔으로 묶인 8분음표 3개가 마디를 정확히 0.5박 넘치게 하면
           셋잇단(각 1/3박)으로 본다. 6/8처럼 원래 맞는 마디에서는 건드리지 않는다. */
        if (sumD > bqB + 0.26) {
          for (var tqi = 0; tqi + 2 < items.length; tqi++) {
            var trio = [items[tqi], items[tqi + 1], items[tqi + 2]];
            var trioOk = trio.every(function (it) {
              return it.kind === 'n' && Math.abs(it.dur - 0.5) < 1e-6 &&
                (it.notes || []).some(function (n) { return (n.beams || 0) >= 1; });
            });
            if (trioOk && Math.abs(sumD - 0.5 - bqB) <= 0.26) {
              durs[tqi] = durs[tqi + 1] = durs[tqi + 2] = 1 / 3;
              sumD = sumOf(durs);
              break;
            }
            var cnt16 = 0;
            items.forEach(function (it2) {
              if (it2.kind === 'n' && Math.abs(it2.dur - 0.25) < 1e-6 && (it2.notes || []).some(function (n) { return (n.beams || 0) >= 2; })) cnt16++;
            });
            var trio16 = trio.every(function (it) {
              return it.kind === 'n' && Math.abs(it.dur - 0.25) < 1e-6 &&
                (it.notes || []).some(function (n) { return (n.beams || 0) >= 2; });
            });
            if (trio16 && cnt16 === 3 && Math.abs(sumD - 0.25 - bqB) <= 0.26) {
              durs[tqi] = durs[tqi + 1] = durs[tqi + 2] = 1 / 6;
              sumD = sumOf(durs);
              break;
            }
          }
        }
        var guard = 0, seenSig = {};
        /* 비율 곱셈 대신 표준 격자 안에서 한 단계씩 맞춘다:
           A) 마디 합이 넘치면 → 자리보다 길게 읽혔거나 점이 잘못 붙은 음표부터 표준 값으로 줄인다.
           B) 모자라면 → 검출된 쉼표는 그대로 두고, 속빈 머리·점음표·넓은 뒤 빈자리를 가진 음표를
              '한 번에' 표준 값(2·3·4박 등)으로 늘려 모자란 양을 정확히 채운다. */
        while (Math.abs(sumD - bqB) > 1e-6 && guard++ < 60) {
          var sig = durs.join(',');
          if (seenSig[sig]) break; seenSig[sig] = 1;
          if (sumD > bqB + 1e-6) {
            var excess = sumD - bqB, bestI = -1, bestSc = -1e9, bestDrop = 0;
            for (var i = 0; i < items.length; i++) {
              var lo = gridDown(durs[i]); if (lo == null) continue;
              var drop = durs[i] - lo; if (drop > excess + 1e-6) continue;
              var g = geomAfter(i), ni = itemNoteOf(i);
              var sc = (durs[i] - g) * 0.8;
              if (ni.dot) sc += 0.8;            /* 점을 잘못 읽었을 가능성 → 먼저 줄인다 */
              if (ni.hollow) sc -= 0.5;         /* 속빈 머리는 믿을 만하다 → 뒤로 */
              /* 1.1.18 — 빔·꼬리로 음가가 분명한 8분·16분 음표는 되도록 줄이지 않는다(짧은 음이 0.125박으로 찌그러져
                 조급하게 들리던 원인). 마디가 넘칠 때는 속빈·점음표·쉼표 쪽을 먼저 줄인다. */
              if (ni.base != null && ni.base <= 0.5) sc -= 6;
              if (items[i].kind === 'r') sc -= 1.2;      /* 쉼표는 최대한 유지 */
              if (i === items.length - 1) sc += 0.15;
              if (sc > bestSc) { bestSc = sc; bestI = i; bestDrop = drop; }
            }
            if (bestI < 0) break;
            durs[bestI] -= bestDrop; sumD = sumOf(durs);
          } else {
            var deficit = bqB - sumD, addI = -1, addSc = null, bTarget = 0;
            for (var j = 0; j < items.length; j++) {
              if (items[j].kind !== 'n' && hasNoteItem) continue;   /* 쉼표는 늘이지 않는다(음표가 하나도 없을 때만) */
              var gj = geomAfter(j), hj = itemScoreMeta(j), nbj = itemNoteOf(j);
              for (var tq = 0; tq < GRID.length; tq++) {
                var T = GRID[tq];
                if (T <= durs[j] + 1e-6) continue;
                var ext = T - durs[j];
                if (ext > deficit + 1e-6) continue;          /* 모자란 양을 넘겨 늘이지 않는다 */
                var scj = (gj - Math.abs(gj - T) * 0.35) + hj * 0.8;
                if (Math.abs(ext - deficit) < 1e-6) scj += 0.45;      /* 이 음 하나로 마디를 꽉 채우는 해 */
                if (j === items.length - 1) scj += 0.12;
                if (T === 1.5 || T === 3) scj += 0.25;                /* 점음표(점4분·점2분) */
                if ((nbj.base != null ? nbj.base : durs[j]) <= 0.5 && T > 1) scj -= 0.5;   /* 꼬리·빔으로 음가가 분명한 짧은 음표는 뒤로 */
                if (items[j].kind === 'r') scj -= 0.5;
                if (addSc == null || scj > addSc) { addSc = scj; addI = j; bTarget = T; }
              }
            }
            if (addI < 0) {
              /* 모자란 양보다 큰 증분만 남은 경우: 가장 작은 증분 하나 적용 후, 넘친 만큼은 다음 회차 A)에서 되맞춘다 */
              var bestJ = -1, bestEx = 1e9, bestT = 0;
              for (var j2 = 0; j2 < items.length; j2++) {
                if (items[j2].kind !== 'n' && hasNoteItem) continue;
                var hi2 = gridUp(durs[j2]); if (hi2 == null) continue;
                var ex2 = hi2 - durs[j2] - deficit;
                if (ex2 < bestEx) { bestEx = ex2; bestJ = j2; bestT = hi2; }
              }
              if (bestJ < 0) break;
              durs[bestJ] = bestT; sumD = sumOf(durs);
              continue;
            }
            durs[addI] = bTarget; sumD = sumOf(durs);
          }
        }
        /* 정확히 떨어지는 값이 없었으면 마디의 마지막 항목에서 남는 차이만 보정(뒤 onset 에 영향 없음) */
        if (Math.abs(sumD - bqB) > 1e-6) {
          var li = items.length - 1, remD = bqB - sumD, tgt = -1;
          /* 1.1.18 — 남는 차이는 8분·16분 음표가 아니라 긴 음·쉼표 쪽에서 맞춘다(짧은 음이 0.125·0.375박으로 찌그러지지 않게) */
          for (var q8 = items.length - 1; q8 >= 0; q8--) {
            var n8 = itemNoteOf(q8);
            if (items[q8].kind === 'r' || (n8.base != null && n8.base > 0.5 && !n8.dot)) { tgt = q8; break; }
          }
          if (tgt >= 0 && durs[tgt] + remD >= 0.125) durs[tgt] += remD;
          else { tgt = li; durs[li] = Math.max(0.125, durs[li] + remD); }
          if (typeof window !== 'undefined' && window.__NORM_DBG) { try { window.__NORM_DBG.push({ bar: b, rem: +remD.toFixed(3), tgt: tgt, durs: durs.slice() }); } catch (e) {} }
        }
        var acc = 0;
        items.forEach(function (it, ii) {
          var d = durs[ii];
          if (d < 0.03) return;
          var t = start + acc;
          if (it.kind === 'n') {
            it.notes.forEach(function (n) {
              pc.ev.push({ m: n.m, d: d, t: t, td: d, rest: false, x: n.x, beat: t, bar: b, tieNext: !!n.tieNext, slurStart: !!n.slurStart, slurCont: !!n.slurCont });
              noteCount++;
            });
          } else {
            pc.ev.push({ rest: true, d: d, t: t, td: d, beat: t, bar: b, x: it.x });
          }
          gi.anchor.push({ b: t, x: clamp(it.x / W, 0, 1) });
          acc += d;
        });
      }
      /* 마디 시작·끝 앵커 (음표가 없는 빈 마디도 커서가 지나가게) */
      var an = gi.anchor;
      if (!an.length) { an.push({ b: start, x: gi.x0 }, { b: start + bqB, x: gi.x1 }); }
      else {
        if (an[0].b > start + 0.02) an.unshift({ b: start, x: Math.min(gi.x0, an[0].x) });
        var last = an[an.length - 1];
        if (last.b < start + bqB - 0.02) an.push({ b: start + bqB, x: Math.max(gi.x1, last.x) });
      }
    }
    pc.ev.sort(function (a, c) { return a.t - c.t; });
    /* 1.1.11 — 붙임줄 병합: 같은 음높이가 바로 이어지면 다시 치지 않고 길게 잇는다 */
    for (var tei = 0; tei < pc.ev.length; tei++) {
      var ev0 = pc.ev[tei];
      while (ev0.tieNext && !ev0.rest) {
        var endT = ev0.t + ev0.d, found = -1;
        for (var tej = tei + 1; tej < pc.ev.length; tej++) {
          var ev1 = pc.ev[tej];
          if (ev1.t > endT + 0.02) break;
          if (!ev1.rest && ev1.m === ev0.m && Math.abs(ev1.t - endT) <= 0.02) { found = tej; break; }
        }
        if (found < 0) break;
        ev0.d += pc.ev[found].d; ev0.td = ev0.d;
        ev0.tieNext = pc.ev[found].tieNext;
        pc.ev.splice(found, 1);
        noteCount--;
      }
    }
    pc.noteCount = noteCount;
    pc.beatTone = !noteCount;      /* 음표를 하나도 못 찾았을 때도 박자는 들리게 */
    var sysTxt = sh.systems ? ('오선 ' + sh.systems + '줄 · ') : '';
    pc.omrInfo = '오프라인 OMR · ' + sysTxt + nbars + '마디 · ' + (noteCount ? ('음 ' + noteCount + '개 인식') : '음표를 못 찾음 — 박자에 맞춰 소리만 냅니다');
    pc.sub = '가져온 악보 · ' + (noteCount ? ('음 ' + noteCount + '개 인식') : '박자 연주');
    P.piece = pc; P.selA = null; P.selB = null; P.curBeat = 0; P.speed = 100;
    stopPlay();
    showPieceOnScreen();
    /* 예전 버전에서 저장해 둔 악보면 그림에서 다시 분석해 시작점을 바로잡는다 */
    if (sh.omrV !== OMR_VER) {
      reanalyzeLegacy(sh, function (ok) {
        if (ok && P.piece && P.piece.id === sh.id) openSheet(sh);
      });
    }
  }

  /* ================= 내 악보 화면 ================= */
  function sheetSrcLabel(s) {
    if (s.src === 'gemini') return 'AI 정밀 악보 인식(Gemini)';
    if (s.src === 'xml') return 'MusicXML';
    if (s.src === 'midi') return 'MIDI';
    return '오프라인 OMR';
  }
  function renderMine() {
    var el = $('#sec-mine');
    if (!el) return;
    var hasKey = !!geminiKey();
    var lib = S.lib.length
      ? S.lib.map(function (s) {
        var cnt = s.score ? s.score.bars.length + '마디' : ((s.notes ? s.notes.length : 0) + '개 음 · 오선 ' + (s.systems || 0) + '줄 · 마디 ' + (s.nbars || 0));
        var badge = s.aiBusy ? 'AI 인식 중…' : sheetSrcLabel(s);
        return '<div class="lib"><div class="it' + (P.piece && P.piece.id === s.id ? ' cur' : '') + '">' +
          '<div class="nm" data-sheet="' + s.id + '"><b>' + esc(s.name) + '</b><span class="mute small">' + cnt + ' · ' + esc(badge) + (s.aiErr ? (' · ⚠ ' + esc(s.aiErr)) : '') + '</span></div>' +
          '<button class="btn ghost sm" data-sheet="' + s.id + '">열기</button>' +
          (s.image ? '<button class="btn ghost sm" data-resheet="' + s.id + '">' + (s.src === 'gemini' ? '🔄 재인식' : 'AI 인식') + '</button>' : '') +
          '<button class="btn ghost sm" data-del="' + s.id + '">삭제</button></div></div>';
      }).join('')
      : '<div class="mute">아직 가져온 악보가 없어요. <b>파일 가져오기</b> 장에서 사진·PDF·MusicXML·MIDI를 골라 보세요.<div class="row" style="margin-top:8px"><button class="btn sm" data-minego="0">📂 파일 가져오기</button></div></div>';
    var items = [
      {
        t: '파일 가져오기', s: '사진·PDF · MusicXML · MIDI · 여러 장도 한 번에', k: '가져오기 PDF 사진 스캔 XML MIDI musicxml mxl',
        h: '<div class="card"><h3>파일 가져오기</h3>' +
          '<label class="btn" style="cursor:pointer;display:inline-flex;align-items:center">📂 사진·PDF·MusicXML·MIDI 고르기' +
          '<input type="file" id="impFile" accept=".pdf,.jpg,.jpeg,.png,.xml,.musicxml,.mxl,.mid,.midi,application/pdf,image/*,application/xml,text/xml,audio/midi" multiple style="display:none"></label>' +
          '<div class="drop" id="impDrop">PDF·JPG·PNG 악보(스캔·사진) · MusicXML(.xml/.musicxml/.mxl) · MIDI(.mid/.midi)</div>' +
          '<div class="mute small" id="impMsg"></div>' +
          '<div class="mute small" style="margin-top:6px">MusicXML·MIDI는 박자와 음 길이가 100% 정확하게 들어갔니다. 그림·PDF는 ' + (hasKey ? '<b>AI 정밀 악보 인식(Gemini)</b>으로 읽습니다.' : '오프라인 OMR로 읽고, 설정에서 Gemini 키를 넣으면 AI 정밀 인식으로 다시 읽습니다.') + '</div></div>'
      },
      {
        t: '가져온 악보', s: S.lib.length ? (S.lib.length + '장 · 열기·삭제') : '아직 없음',
        badge: S.lib.length ? String(S.lib.length) : '',
        k: '악보 목록 열기 삭제 재인식',
        h: '<div class="card"><h3>가져온 악보 <span class="mute small">(' + S.lib.length + ')</span></h3>' +
          '<div class="mute small" style="margin-bottom:6px">인식 상태: ' + (hasKey ? 'AI 정밀 악보 인식(Gemini) 사용 가능 · 이미 가져온 그림 악보는 <b>🔄 재인식</b>으로 다시 읽기' : '오프라인 OMR (설정에서 Gemini 키를 넣으면 AI 정밀 인식)') + '</div>' + lib + '</div>'
      },
      {
        t: '⚙️ 설정 · Gemini AI 키', s: hasKey ? '키 저장됨 · AI 정밀 악보 인식 켜짐' : '개인 무료 키로 AI 정밀 악보 인식', k: '설정 키 API Gemini AI 인식',
        h: '<div class="card"><h3>⚙️ 설정 · Gemini AI 키</h3>' +
          '<p class="mute small">aistudio.google.com 에서 받는 <b>개인 무료 Gemini API 키</b>를 넣으면, 그림·PDF 악보를 AI가 읽어 음높이·음 길이·박자 표기와 쉼표를 정확하게 인식합니다(키가 없으면 오프라인 OMR). 키는 <b>이 기기(브라우저 저장소)에만</b> 저장되고 다른 곳으로 보내지 않아요.</p>' +
          '<div class="row" style="gap:6px;align-items:center;margin-top:6px"><input type="password" id="gmKey" placeholder="AI… 개인 Gemini 키" autocomplete="off" style="flex:1;min-width:160px" value="' + esc(geminiKey()) + '">' +
          '<button class="btn" id="gmSave">저장</button><button class="btn ghost" id="gmDel">지우기</button></div>' +
          '<div class="mute small" id="gmMsg" style="margin-top:6px">' + (hasKey ? '✅ 키가 저장돼 있어요. 그림 악보를 가져오면 AI 정밀 악보 인식(Gemini)으로 읽습니다.' : '아직 키가 없어요. 지금은 오프라인 OMR로 읽습니다.') + '</div>' +
          '<div class="mute small" style="margin-top:4px">키 발급: 브라우저에서 <b>aistudio.google.com/app/apikey</b> → Create API key → 복사해서 위에 붙여넣고 저장.</div></div>'
      },
      {
        t: '잘 읽히게 하는 법', s: '반듯하게 · 한 장에 한 곡', k: '사진 잘 찍기 인식',
        h: '<div class="card"><h3>잘 읽히게 하는 법</h3><ol class="steps">' +
          '<li>악보를 반듯하게(수평) 놓고 위에서 찍으세요. 그림자가 지면 안 돼요.</li>' +
          '<li>한 장에 한 곡, 여백을 남기고 찍습니다.</li>' +
          '<li>음 인식이 어려운 악보는 박자(메트로놈)와 커서만으로도 연습할 수 있어요.</li>' +
          '<li>MusicXML·MIDI가 있으면 그 파일을 그대로 넣는 게 가장 정확해요(박자·음 길이 100%).</li>' +
          '<li>가져온 악보는 이 기기 안에만 저장됩니다(최근 3개).</li></ol></div>'
      }
    ];
    Pager.mount(el, 'mine', {
      title: '내 악보',
      intro: '사진(JPG·PNG)과 PDF 악보를 가져오면 오선·마디를 찾아 원본 위에서 메트로놈에 맞춰 연습할 수 있어요.',
      items: items,
      meta: '전체 ' + items.length + '장 · 가져온 악보 ' + S.lib.length + '장',
      after: function () {
        var f = $('#impFile'); if (f) f.onchange = function () { importFiles(this.files); this.value = ''; };
        var drop = $('#impDrop');
        if (drop) {
          drop.ondragover = function (e) { e.preventDefault(); };
          drop.ondrop = function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files) importFiles(e.dataTransfer.files); };
        }
        $$('#sec-mine [data-minego]').forEach(function (b) {
          b.onclick = function () { Pager.open('mine', +b.dataset.minego); };
        });
        $$('#sec-mine [data-sheet]').forEach(function (b) {
          b.onclick = function () {
            var sh = null;
            S.lib.forEach(function (s) { if (s.id === b.dataset.sheet) sh = s; });
            if (sh) openSheet(sh);
          };
        });
        $$('#sec-mine [data-resheet]').forEach(function (b) {
          b.onclick = function () {
            var sh = null;
            S.lib.forEach(function (s) { if (s.id === b.dataset.resheet) sh = s; });
            if (!sh) return;
            if (!geminiKey()) { Pager.open('mine', 2); return; }
            geminiReadSheet(sh, function (ok) { renderMine(); });
            renderMine();
          };
        });
        var gk = $('#gmKey');
        var gs = $('#gmSave');
        if (gs) gs.onclick = function () {
          var v = (gk && gk.value || '').trim();
          var m = $('#gmMsg');
          if (!v) { if (m) m.textContent = '키를 붙여넣고 저장을 누르세요.'; return; }
          LS('geminiKey', v);
          renderMine(); Pager.open('mine', 2);
          var m2 = $('#gmMsg'); if (m2) m2.textContent = '✅ 키를 저장했어요. 이제 그림 악보를 가져오면 AI 정밀 악보 인식(Gemini)으로 읽습니다.';
        };
        var gd = $('#gmDel');
        if (gd) gd.onclick = function () {
          LS('geminiKey', null);
          renderMine(); Pager.open('mine', 2);
          var m2 = $('#gmMsg'); if (m2) m2.textContent = '키를 지웠어요. 이제 오프라인 OMR로 읽습니다.';
        };
        $$('#sec-mine [data-del]').forEach(function (b) {
          b.onclick = function () {
            S.lib = S.lib.filter(function (s) { return s.id !== b.dataset.del; });
            if (P.piece && P.piece.id === b.dataset.del) { P.piece = null; stopPlay(); }
            persistSheets(); renderMine(); syncBar();
          };
        });
      }
    });
  }

  /* ================= 내 기록 ================= */
  function renderLog() {
    var el = $('#sec-log');
    if (!el) return;
    var total = S.log.reduce(function (a, x) { return a + (x.min || 0); }, 0);
    var items = [
      {
        t: '합계', s: (Math.round(total * 10) / 10) + '분 · ' + S.log.length + '회', k: '합계 시간 회수 지우기',
        h: '<div class="card"><h3>합계 <span class="mute small">' + (Math.round(total * 10) / 10) + '분 · ' + S.log.length + '회</span></h3>' +
          '<p class="mute small">연주·메트로놈 연습 시간이 자동으로 쌓입니다. 기록은 <b>이 기기 안에만</b> 저장됩니다.</p>' +
          '<div class="row" style="margin-top:10px"><button class="btn ghost sm" id="logClear">기록 지우기</button></div></div>'
      },
      {
        t: '연습 기록', s: S.log.length ? (S.log.length + '건 · 최근 것이 위') : '아직 없음',
        badge: S.log.length ? String(S.log.length) : '', k: '기록 목록 연습 시간',
        h: '<div class="card"><h3>연습 기록 <span class="mute small">(' + S.log.length + ')</span></h3>' +
          (S.log.length ? S.log.slice().reverse().map(function (x) {
            return '<div class="logrow"><span class="t"><b>' + esc(x.what) + '</b><span class="mute small">' + esc(x.when) + (x.bpm ? ' · ♩=' + x.bpm : '') + '</span></span><span>' + x.min + '분</span></div>';
          }).join('') : '<div class="mute">아직 기록이 없어요. 연습곡을 재생하거나 메트로놈을 켜 보세요.</div>') +
          '</div>'
      }
    ];
    Pager.mount(el, 'log', {
      title: '내 기록',
      intro: '연주와 메트로놈 연습 시간이 자동으로 쌓입니다(이 기기 안에만 저장).',
      items: items,
      meta: '전체 ' + items.length + '장',
      after: function () {
        var c = $('#logClear');
        if (c) c.onclick = function () { S.log = []; saveLog(); renderLog(); };
      }
    });
  }

  /* ================= 시작 ================= */
  function init() {
    loadSheets();
    buildShell();
    buildBar();
    wireFs();
    renderSec(S.sec);
    syncBar();
    ensureSamples();          /* 실녹음 플루트 샘플을 미리 디코딩(첫 음부터 바로 실음) */
    /* 안드로이드 뒤로가기 → 전체화면이면 닫기 */
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && FS.on) { fsClose(); }
    });
    /* 앱이 화면을 떠나면 마이크 끄기(네이티브가 알려 줌) */
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ================= 검증·미리듣기용 =================
     같은 음색 코드(playTone)로 연습곡을 오프라인 렌더한다.
     앱 화면의 실시간 재생과 결과가 같아야 미리듣기가 의미가 있다. */
  function resolveVoice(opts) { return (opts && opts.voice) || P.voice || 'bell'; }
  function pieceTones(piece, opts) {
    opts = opts || {};
    var pc = piece;
    if (typeof pc === 'string') {
      var list = (I && I.pieces) || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === pc) pc = list[i];
    }
    if (!pc) return null;
    if (pc.image) return imageTones(pc, opts);      /* 가져온 악보 미리듣기 */
    if (!pc.bars) return null;
    prepare(pc);
    var secBeat = 60 / (pc.tempo * (opts.speed || 100) / 100);
    var lead = opts.countIn ? (pc.num * 4 / pc.den) : 0;
    var lim = opts.bars ? Math.min(pc.barInfo.length, opts.bars) : pc.barInfo.length;
    var endBeat = (lim < pc.barInfo.length) ? pc.barInfo[lim].start : pc.totalBeats;
    var t0 = 0.2, tones = [];
    var maskP = noteRepeatMask(pc.ev, pc);
    (pc.ev || []).forEach(function (e, ei) {
      if (e.rest || e.t >= endBeat - 1e-6) return;
      tones.push({
        at: t0 + (e.t + lead) * secBeat,
        midi: I.horns ? w2c(e.m) : e.m,
        dur: Math.max(0.05, e.td * secBeat),
        beat: e.t, sameRepeat: !!maskP[ei], slurCont: !!e.slurCont, beats: e.td
      });
    });
    var hvoice = opts.voice || P.voice || 'bell';
    var useH = (opts.harmony != null ? !!opts.harmony : P.harmony) && !opts.noHarmony;
    var htones = [];
    if (useH) {
      var hp = autoHarmony(pc);
      if (hp && hp.events) hp.events.forEach(function (ev) {
        if (ev.beat < -1e-6 || ev.beat >= endBeat - 1e-6) return;
        htones.push({ at: t0 + (ev.beat + lead) * secBeat, midi: I.horns ? w2c(ev.midi) : ev.midi,
          dur: Math.max(0.04, ev.dur * secBeat), beat: ev.beat, vol: ev.vol, role: ev.role, pad: !!ev.pad });
      });
    }
    return {
      tones: tones, harmonyTones: htones, voice: hvoice, harmony: useH, piece: pc, secBeat: secBeat, lead: lead, endBeat: endBeat,
      total: (endBeat + lead) * secBeat + 2.6
    };
  }

  /* 가져온 악보(pc.image)를 같은 음색 코드로 오프라인 렌더 — 화면 재생과 같은 시각·음높이 */
  function imageTones(pc, opts) {
    opts = opts || {};
    var secBeat = 60 / ((pc.tempo || 80) * (opts.speed || 100) / 100);
    var lead = opts.countIn ? (pc.num * 4 / pc.den) : 0;
    var t0 = 0.2, tones = [];
    var maskI = noteRepeatMask(pc.ev, pc);
    (pc.ev || []).forEach(function (e, ei) {
      if (e.rest) return;
      var mi = pitchOf(pc, e);
      tones.push({
        at: t0 + (e.t + lead) * secBeat, midi: I.horns ? w2c(mi) : mi,
        dur: Math.max(0.05, e.td * secBeat), beat: e.t, sameRepeat: !!maskI[ei], slurCont: !!e.slurCont, beats: e.td
      });
    });
    if (pc.beatTone) {
      var bm = fitToRange(((I.range && I.range[0]) || 60) + 12);
      for (var bb = 0; bb < pc.totalBeats - 1e-6; bb += 1) {
        tones.push({ at: t0 + (bb + lead) * secBeat, midi: I.horns ? w2c(bm) : bm, dur: Math.max(0.08, secBeat), beat: bb, sameRepeat: true });
      }
    }
    var hvoice2 = opts.voice || P.voice || 'bell';
    var useH2 = (opts.harmony != null ? !!opts.harmony : P.harmony) && !opts.noHarmony;
    var htones2 = [];
    if (useH2) {
      var hp2 = autoHarmony(pc);
      if (hp2 && hp2.events) hp2.events.forEach(function (ev) {
        if (ev.beat < -1e-6 || ev.beat >= pc.totalBeats - 1e-6) return;
        htones2.push({ at: t0 + (ev.beat + lead) * secBeat, midi: I.horns ? w2c(ev.midi) : ev.midi,
          dur: Math.max(0.04, ev.dur * secBeat), beat: ev.beat, vol: ev.vol, role: ev.role, pad: !!ev.pad });
      });
    }
    return {
      tones: tones, harmonyTones: htones2, voice: hvoice2, harmony: useH2, piece: pc, secBeat: secBeat, lead: lead, endBeat: pc.totalBeats,
      total: (pc.totalBeats + lead) * secBeat + 2.6
    };
  }

  function renderPiece(piece, opts) {
    opts = opts || {};
    return whenSamples().then(function () {
      var plan = pieceTones(piece, opts);
      if (!plan) return Promise.reject(new Error('no piece'));
      var sr = opts.sampleRate || 44100;
      var C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var oc = new C(2, Math.ceil(sr * plan.total), sr);
      var m = masterChain(oc, oc.destination);
      var pv = plan.voice || resolveVoice(opts);
      plan.tones.forEach(function (tn) {
        playTone(tn.midi, tn.dur, { vol: pv === 'bell' ? 0.24 : 0.205, a4: 442, vib: 0, at: tn.at, ctx: oc, dest: m, sameRepeat: !!tn.sameRepeat, voice: pv, legato: !!tn.slurCont, beats: tn.beats });
      });
      (plan.harmonyTones || []).forEach(function (ht) {
        playTone(ht.midi, ht.dur, { vol: ht.vol * 0.8, a4: 442, vib: 0, at: ht.at, ctx: oc, dest: m, voice: pv, pad: !!ht.pad, steady: true });
      });
      /* opts.metro: 화면 재생과 같은 클릭 예약 함수로 카운트인·박자를 함께 렌더(미리듣기·검증용) */
      if (opts.metro && plan.piece && plan.piece.num) {
        var bq = plan.piece.num * 4 / plan.piece.den;
        scheduleClicks(oc, m, 0.2, -plan.lead, plan.endBeat, plan.secBeat, bq,
          opts.metroVol != null ? opts.metroVol : P.metroVol, null, null);
      }
      return oc.startRendering();
    });
  }

  window.__HT = {
    version: (I && I.version) || '',
    id: (I && I.id) || '',
    pieces: function () {
      return ((I && I.pieces) || []).map(function (p) {
        return { id: p.id, title: p.title, tempo: p.tempo, bars: (p.bars || []).length };
      });
    },
    /* 검증용: 연습곡을 내장 SVG 악보(buildScore) 그대로 문자열로 — 합성 악보 이미지 시험에 쓴다 */
    pieceSvg: function (id) {
      var src = null;
      ((I && I.pieces) || []).forEach(function (p) { if (p.id === id) src = p; });
      if (!src) return null;
      var pc = prepare(JSON.parse(JSON.stringify(src)));
      return { svg: buildScore(pc), w: pc._W, h: pc._H };
    },
    renderPiece: renderPiece,
    clickTimes: clickTimes,
    scheduleClicks: function (piece, opts) {
      var plan = pieceTones(piece, opts || {});
      if (!plan || !plan.piece) return null;
      var bq = plan.piece.num * 4 / plan.piece.den;
      return clickTimes(0.2, -plan.lead, plan.endBeat, plan.secBeat, bq);
    },
    schedule: function (piece, opts) {
      var p = pieceTones(piece, opts);
      return p ? { tones: p.tones, harmonyTones: p.harmonyTones || [], secBeat: p.secBeat, total: p.total, endBeat: p.endBeat, voice: p.voice, harmony: p.harmony } : null;
    },
    playTone: playTone,
    /* 한 음을 오프라인으로 렌더 — 화면과 같은 마스터 사슬을 그대로 통과시킨다(검증용) */
    renderTone: function (midi, dur, opts) {
      opts = opts || {};
      return whenSamples().then(function () {
        var sr = opts.sampleRate || 44100;
        var C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        var oc = new C(1, Math.ceil(sr * ((dur || 2) + 0.8)), sr);
        var m = masterChain(oc, oc.destination);
        playTone(midi, dur || 2, { vol: opts.vol, a4: opts.a4 || 442, vib: opts.vib || 0, steady: opts.steady, at: opts.at != null ? opts.at : 0.1, ctx: oc, dest: m, voice: opts.voice || P.voice || 'bell', pad: !!opts.pad, legato: !!opts.legato, beats: opts.beats, sameRepeat: !!opts.sameRepeat, noSample: !!opts.noSample });
        return oc.startRendering();
      });
    },
    samples: function () {
      return { ready: sampleOk(), count: SAMP.count, total: (SAMP.roots || []).length, failed: SAMP.failed };
    },
    playPiece: playPiece,
    stopPlay: stopPlay,
    state: P,
    /* 검증·진단용 — 실제 화면과 같은 함수를 그대로 부른다 */
    paintCursor: paintCursor,
    beatToX: beatToX,
    beatToPos: beatToPos,
    audT: audT,
    audioLatency: audioLatency,
    setSync: setSync,
    barIndexAt: barIndexAt,
    analyzeCanvas: function (cv) { return analyze(cv); },
    openSheet: openSheet,
    sheets: function () { return S.lib; },
    soundStartBar: soundStartBar,
    autoHarmony: function (pc) { return autoHarmony(pc || P.piece); },
    fitToRange: fitToRange,
    octaveShift: pieceOctaveShift,
    pitchOf: pitchOf
  };

  /*__APPEND__*/
})();
