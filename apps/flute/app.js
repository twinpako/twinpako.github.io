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
     플루트 1.0.4: 게인 0.35 + 소프트 리미터(-3dBFS) — 겹쳐도 0dBFS 를 넘지 않는다. */
  function masterChain(ctx, dest) {
    var g = ctx.createGain();
    g.gain.value = I.id === 'sax' ? 0.72 : 0.6;
    var lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 6;
    lim.ratio.value = 20;
    lim.attack.value = 0.003;
    lim.release.value = 0.12;
    g.connect(lim);
    /* 마지막 소프트 리미터(tanh) — 여러 음이 겹쳐도 0dBFS 를 넘어 찌그러지지 않게 */
    var soft = ctx.createWaveShaper();
    var sn = 2048, sc = new Float32Array(sn);
    for (var si = 0; si < sn; si++) {
      var sx = (si / (sn - 1)) * 2 - 1, sa = Math.abs(sx);
      /* 0.8 아래는 그대로(소리 크기 변화 없음), 0.8 위는 완만하게 0.95 에서 눌러 찌그러짐 방지 */
      var sy = sa <= 0.8 ? sa : 0.8 + 0.2 * Math.tanh((sa - 0.8) / 0.2);
      sc[si] = sx < 0 ? -sy : sy;
    }
    soft.curve = sc; soft.oversample = '2x';
    lim.connect(soft); soft.connect(dest);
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
  function safeStart(ctx, margin) { return (ctx || AC).currentTime + (margin == null ? 0.18 : margin); }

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

  /* ---------- 실제 플루트 샘플 엔진 (1.0.5) ----------
     VSCO 2 Community Edition(CC0 1.0)의 실제 어쿠스틱 플루트 녹음 10음(C4·E4·A4·C5·E5·A5·C6·E6·A6·C7)을
     앱에 내장했다(samples-data.js, base64). fetch/XHR 을 쓰지 않고 atob → decodeAudioData 로 열기 때문에
     file:///android_asset(Android WebView)에서도 CORS 에 막히지 않는다.
     음은 가장 가까운 실녹음(±2반음 안)을 골라 playbackRate 로 정밀 이조하고, 어택은 녹음 그대로 살린다.
     디코딩 전·실패 시에는 1.0.4의 합성음(fluteVoice)으로 자동 폴백한다. */
  var SAMP = {
    data: (typeof window !== 'undefined' && window.FLUTE_SAMPLES) ? window.FLUTE_SAMPLES : null,
    buf: {}, roots: [], count: 0, ready: false, started: false, failed: false, waiters: [],
    gain: 14.0         /* 샘플 RMS(-22dBFS) → 화면 출력 음량. 마스터 0.6 과 함께 1.0.4와 같은 세기 */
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
     버퍼 끝 25ms 를 루프 시작 직전 25ms 와 항상 코사인 크로스페이드해 둔다.
     그러면 버퍼 끝 샘플 == (루프 시작 - 1) 샘플이 되어, 루프가 되돌아갈 때
     파형 점프가 0이다(예전에는 이음새가 작을 때만 조건부로 적용했습니다). */
  function fixLoopSeam(b, r) {
    try {
      var ls = r.loopStart || 0, le = r.loopEnd || 0;
      if (!(ls > 0.02 && le > ls + 0.05 && le <= b.duration)) return;
      var sr = b.sampleRate, arr = b.getChannelData(0);
      /* WebAudio 는 round(loopEnd*sr)-1 샘플까지 재생하고 loopStart 로 되돌아간다 → 그 경계를 맞춘다 */
      var L = Math.floor(ls * sr), R = Math.round(le * sr);
      var xf = Math.min(Math.floor(0.025 * sr), L, R - L - 2);
      if (xf < 8) return;
      for (var k = 0; k < xf; k++) {
        var t = 0.5 - 0.5 * Math.cos(Math.PI * (k + 1) / xf);   /* 0 → 1 (양 끝 기을기 0) */
        arr[R - xf + k] = arr[R - xf + k] * (1 - t) + arr[L - xf + k] * t;
      }
      arr[R - 1] = arr[L - 1];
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

  function sampleVoice(ctx, t, dur, f, vol, midi, opts, out, dest) {
    var root = sampleRoot(midi);
    var buf = root ? SAMP.buf[root.name] : null;
    if (!buf) return fluteVoice(ctx, t, dur, f, vol, midi, opts, out, dest);   /* 폴백 */
    var D = Math.max(0.05, dur);
    var rate = f / root.f0;                       /* 실측 기음으로 정확히 이조(±2반음 안) */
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
    air.type = 'highshelf'; air.frequency.value = 4200; air.gain.value = 3.0;
    src.connect(hp); hp.connect(air); air.connect(out);

    var peak = Math.min(6.0, (vol == null ? 0.32 : vol) * SAMP.gain);
    /* 음가의 약 90%까지 유지하고 릴리즈가 다음 음 시작을 살짝 넘어가며 잦아든다 — 뚝 끊김·클릭 방지 */
    var rel = Math.min(0.22, Math.max(0.06, D * 0.26));
    var relT = t + Math.max(0.025, D - rel * 0.35);
    var endT = relT + rel;
    var g = out.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + 0.008);      /* 1.1.7: 어택 8ms — 샘플 자체 12ms 어택과 겹쳐도 클릭 0 */
    if (relT > t + 0.01) g.setValueAtTime(peak, relT);
    try { g.setValueCurveAtTime(fadeOutCurve(72, peak), relT, rel); }
    catch (e) { g.linearRampToValueAtTime(0, endT); }

    /* 비브라토: 실제 플루트처럼 0.4초 뒤부터 아주 얕게(±5센트). 튜너 기준음은 그대로 둔다 */
    var lfo = null;
    if (!opts.steady) {
      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = (opts.vib && opts.vib > 0) ? opts.vib : 5.0;
      var dep = ctx.createGain();
      var von = t + Math.min(0.42, Math.max(0.12, D * 0.4));
      dep.gain.setValueAtTime(0, t);
      dep.gain.setValueAtTime(0, von);
      dep.gain.linearRampToValueAtTime(5, Math.min(endT, von + 0.45));
      lfo.connect(dep); dep.connect(src.detune);
    }
    if (lfo) { lfo.start(t); lfo.stop(endT + 0.05); }

    var send = ctx.createGain(); send.gain.value = 0.10;
    out.connect(send); send.connect(hall(ctx, dest).inp);

    src.start(t);
    src.stop(endT + 0.06);
    return { t: t, dur: dur, osc: src, oscs: [src], g: out, lfo: lfo, noise: null, smp: root.name };
  }

  function fluteVoice(ctx, t, dur, f, vol, midi, opts, out, dest) {
    var reg = fluteReg(midi);
    var rg = reg === 0 ? 1.0 : (reg === 1 ? 0.95 : 0.84);   /* 음역별 세기 보정 */
    var pk = Math.min(0.96, (vol == null ? 0.32 : vol) * 3.0) * rg;
    var D = Math.max(0.06, dur);
    var A = Math.min(0.045, Math.max(0.012, D * 0.30));      /* 어택 */
    var R = Math.min(0.20, Math.max(0.06, D * 0.26));        /* 릴리즈 — 음 끝을 살짝 넘어간다 */
    var relT = t + Math.max(A + 0.025, D - R * 0.35);
    var endT = relT + R;

    var o = ctx.createOscillator();
    o.setPeriodicWave(fluteWave(ctx, reg));
    o.frequency.setValueAtTime(f, t);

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
    g.setValueAtTime(0, t);
    try { g.setValueCurveAtTime(fadeInCurve(96, pk), t, A); }
    catch (e) { g.linearRampToValueAtTime(pk, t + A); }
    var swT = t + A + Math.min(0.24, Math.max(0.08, D * 0.35));
    if (swT < relT) g.linearRampToValueAtTime(pk * 0.93, swT);
    var atRel = (swT < relT) ? pk * 0.93 : pk;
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
    var sust = (reg === 0 ? 0.060 : (reg === 1 ? 0.048 : 0.046)) * pk;
    var chif = (reg === 2 ? 0.11 : 0.095) * pk;
    var na = Math.max(0.015, A * 0.7);
    var nSet = t + Math.min(0.13, na + 0.07);           /* 지속 레벨에 도달하는 시각 */
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(chif, t + na);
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
      var von = t + Math.min(0.4, Math.max(0.14, D * 0.45));
      if (von < endT - 0.02) {
        var lg = ctx.createGain();
        lg.gain.setValueAtTime(0, t);
        lg.gain.setValueAtTime(0, von);
        lg.gain.linearRampToValueAtTime(f * 0.0024, Math.min(endT, von + 0.5));
        lfo.connect(lg); lg.connect(o.frequency);
      }
    }
    if (lfo) { lfo.start(t); lfo.stop(endT + 0.05); }

    var send = ctx.createGain(); send.gain.value = 0.13;
    out.connect(send); send.connect(hall(ctx, dest).inp);

    nz.start(t); nz.stop(Math.max(endT, nSet + 0.02) + 0.04);
    o.start(t); o.stop(endT + 0.04);
    return { t: t, dur: dur, osc: o, oscs: [o], g: out, lfo: lfo, noise: nz };
  }

  function playTone(midi, dur, opts) {
    opts = opts || {};
    var ctx = opts.ctx || null;
    if (!ctx) { ensureCtx(); unlockAudio(); ctx = AC; }
    var dest = opts.dest || master;
    var kind = opts.kind || (I.id === 'sax' ? 'sax' : 'flute');
    var t = (opts.at != null) ? opts.at : (ctx.currentTime + 0.02);
    if (t < ctx.currentTime) t = ctx.currentTime + 0.005;   /* 이미 지난 시각은 지금으로 당긴다 */
    var f = mfreq(midi, opts.a4 || 440);
    var vol = opts.vol == null ? 0.32 : opts.vol;
    var out = ctx.createGain();          /* 음 하나의 최종 볼륨·엔벨로프 */
    out.connect(dest);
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

    /* --- 플루트 (1.0.5): 실제 어쿠스틱 플루트 녹음 샘플 ---
       샘플이 아직 디코딩되지 않았으면 1.0.4 합성음으로 이어 내고, 다음 음부터 실녹음이 난다. */
    if (sampleOk()) return sampleVoice(ctx, t, dur, f, vol, midi, opts, out, dest);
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

  function go(sec) {
    if (S.sec === 'practice' && sec !== 'practice') { /* 연주는 계속 */ }
    S.sec = sec;
    $$('#navJump a').forEach(function (a) { a.classList.toggle('on', a.dataset.sec === sec); });
    $$('section.page').forEach(function (s) { s.style.display = (s.id === 'sec-' + sec) ? '' : 'none'; });
    renderSec(sec);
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
  function audT() { return (AC ? AC.currentTime : 0) - audioLatency() - ((P.syncMs || 0) / 1000); }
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
      return { t: t, osc: o, g: g, lfo: null, noise: null };
    } catch (e) { return null; }
  }

  function stopPlay() {
    P.playToken = (P.playToken || 0) + 1; P.pending = false;
    P.playing = false; P.paused = false;
    if (P.timer) { clearTimeout(P.timer); P.timer = null; }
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

  /* 악기 음역 밖의 음은 옥타브를 옮겨 소리가 나게 한다(가져온 악보는 음높이를 짐작한 값이라 빠뜨리면 안 됨) */
  function fitToRange(m) {
    var lo = (I.range && I.range[0]) || 48, hi = (I.range && I.range[1]) || 96;
    var x = m;
    while (x < lo) x += 12;
    while (x > hi) x -= 12;
    return x;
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
      var t0 = safeStart(AC, 0.20);
      P.startT = t0; P.startBeat = startBeat - lead; P.endBeat = endBeat; P.baseBeat = startBeat;
      P.playing = true; P.paused = false; P.loops = 0; P._bi = -1;

      pc.ev.forEach(function (e) {
        if (e.t + e.td <= startBeat - 1e-6) return;
        if (e.t >= endBeat - 1e-6) return;
        if (e.rest) return;
        var t = t0 + (e.t - (startBeat - lead)) * secBeat;
        if (t < AC.currentTime) t = AC.currentTime + 0.004;
        if (P.tone) {
          var dur = Math.max(0.12, e.td * secBeat * 0.98);
          var mi = pc.image ? fitToRange(e.m) : e.m;
          var node = playTone(I.horns ? w2c(mi) : mi, dur, { vol: 0.3, a4: 442, vib: 0, at: t });
          P.nodes.push(node);
        }
      });
      /* 음표를 못 찾은 악보: 박자마다 소리를 내어 최소한 템포에 맞춰 연주되게 */
      if (pc.beatTone && P.tone) {
        var bm = fitToRange(((I.range && I.range[0]) || 60) + 12);
        for (var bb = Math.max(0, Math.ceil(startBeat - 1e-6)); bb < endBeat - 1e-6; bb += 1) {
          var bt = t0 + (bb - (startBeat - lead)) * secBeat;
          if (bt < AC.currentTime) continue;
          P.nodes.push(playTone(I.horns ? w2c(bm) : bm, Math.max(0.14, secBeat * 0.5), { vol: 0.22, a4: 442, vib: 0, at: bt }));
        }
      }
      /* 카운트인: 매 박 클릭. 예비박 마지막 클릭(beat -1)에서 정확히 1박 뒤(beat 0)가 첫 본음이고
         그 beat 0 에서 강박 클릭과 첫 음이 같은 시각으로 함께 울린다. */
      scheduleMetro(t0, P.startBeat, endBeat, bq);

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
       내 악보(OMR 영상악보)와 연습곡 모두 플루트 실녹음 샘플로만 연주되도록 끝까지 기다린다. */
    whenAudioReady(function () {
      if (token !== P.playToken || !P.pending) return;
      var needSample = !!(SAMP && SAMP.data) && I.id !== 'sax';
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
      '<button class="btn ghost sm" id="fsBtn">⛶ 전체화면</button></div>' +
      '<div class="row" style="margin-top:8px">' +
      '<label class="mute small">템포 <input type="number" id="pvTempo" value="' + pc.tempo + '" min="30" max="240" style="width:74px;display:inline-block"> ♩</label>' +
      '<label class="mute small">박자 <select id="pvTs" style="width:auto;display:inline-block">' + ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'].map(function (t) { return '<option' + (t === pc.num + '/' + pc.den ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<span class="spd mute small" id="pvSpeed">속도 ' + P.speed + '%</span></div>' +
      (isImg ? '<div class="row" style="margin-top:6px;gap:6px;align-items:center">' +
        '<span class="mute small">빠르기</span>' +
        '<button class="btn ghost sm" data-tbpm="-10">−10</button>' +
        '<button class="btn ghost sm" data-tbpm="-1">−1</button>' +
        '<b id="pvBpmV" style="min-width:62px;text-align:center;font-variant-numeric:tabular-nums">♩=' + pc.tempo + '</b>' +
        '<button class="btn ghost sm" data-tbpm="1">+1</button>' +
        '<button class="btn ghost sm" data-tbpm="10">+10</button>' +
        '<input type="range" id="pvBpmR" min="40" max="220" step="1" value="' + pc.tempo + '" style="flex:1;min-width:110px"></div>' : '') +
      '<div class="row" style="margin-top:6px"><input type="range" id="pvSpeedR" min="40" max="140" step="5" value="' + P.speed + '">' +
      '<label class="mute small" style="display:inline-flex;align-items:center;gap:4px">싱크 <input type="range" id="pvSyncR" min="-200" max="400" step="10" value="' + (P.syncMs || 0) + '" style="width:96px"> <b id="pvSyncV" style="min-width:46px;text-align:right;font-variant-numeric:tabular-nums">' + (P.syncMs || 0) + 'ms</b></label>' +
      '<label class="mute small"><input type="checkbox" id="pvCount"' + (P.countIn ? ' checked' : '') + '> 카운트인 1마디</label>' +
      '<label class="mute small"><input type="checkbox" id="pvLoop"' + (P.loop ? ' checked' : '') + '> 구간 반복</label>' +
      '<label class="mute small"><input type="checkbox" id="pvMetro"' + (P.metro ? ' checked' : '') + '> 메트로놈</label>' +
      '<label class="mute small"><input type="checkbox" id="pvTone"' + (P.tone ? ' checked' : '') + '> 악기 소리</label></div>' +
      '<div class="mute small" id="pvInfo" style="margin-top:6px">' + (isImg ? (pc.omrInfo || '가져온 악보') : (pc.barInfo.length + '마디 · ' + pc.num + '/' + pc.den + ' · ♩=' + pc.tempo + ' · 운지·실음 이름은 악보 아래 표시')) + '</div>' +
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
    var fsb = $('#fsBtn'); if (fsb) fsb.onclick = function () { fsOpen($('#scoreBox'), pc.title || '악보', pc.sub || ''); };
    var tp = $('#pvTempo');
    if (tp) tp.onchange = function () {
      setTempo(pc, +this.value || pc.tempo, true);
    };
    /* 가져온 악보: BPM 슬라이더·버튼으로 실제 빠르기를 맞춘다 */
    $$('#ownView [data-tbpm]').forEach(function (b) {
      b.onclick = function () { setTempo(pc, (pc.tempo || 80) + (+b.dataset.tbpm), true); };
    });
    var br = $('#pvBpmR');
    if (br) br.oninput = function () { setTempo(pc, +this.value, false); };
    if (br) br.onchange = function () { setTempo(pc, +this.value, true); };
    var ts = $('#pvTs');
    if (ts) ts.onchange = function () {
      var a = this.value.split('/'); pc.num = +a[0]; pc.den = +a[1];
      prepare(pc); renderViewer(); syncBar();
    };
    var sr = $('#pvSpeedR');
    if (sr) sr.oninput = function () { P.speed = +this.value; var l = $('#pvSpeed'); if (l) l.textContent = '속도 ' + P.speed + '%'; syncBar(); if (FS.on) syncFs(); };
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
  function setTempo(pc, v, restart) {
    if (!pc) return;
    pc.tempo = clamp(Math.round(v) || 80, 30, 240);
    if (pc.sheet) { pc.sheet.tempo = pc.tempo; persistSheets(); }
    var n = $('#pvTempo'); if (n) n.value = pc.tempo;
    var r = $('#pvBpmR'); if (r) r.value = pc.tempo;
    var l = $('#pvBpmV'); if (l) l.textContent = '♩=' + pc.tempo;
    syncBar();
    if (FS.on) syncFs();
    if (restart && P.playing) playPiece(barOfBeat(pc, P.curBeat));
  }

  function soundStartBar(pc) {
    if (P.selA != null) return P.selA;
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
  /* 1.1.8: 머리부(음자리표·조표·박자표) 제외·첫 음표 기준선 수정으로 분석 결과 형식이 바뀌었다.
     예전 버전에서 저장된 악보에는 이 표시(omrV)가 없으므로, 열 때 그림에서 다시 분석해 고친다. */
  var OMR_VER = 118;
  var sheetSeq = 0;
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
      if (isPdf) importPdf(f, next);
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
        var n = Math.min(3, doc.numPages);
        var i = 0;
        (function one() {
          if (i >= n) { cb && cb(); return; }
          doc.getPage(i + 1).then(function (page) {
            var base = page.getViewport({ scale: 1 });
            var cv = document.createElement('canvas');
            var sc = Math.min(1750 / base.width, 4);
            var v2 = page.getViewport({ scale: sc });
            cv.width = Math.round(v2.width); cv.height = Math.round(v2.height);
            page.render({ canvasContext: cv.getContext('2d'), viewport: v2 }).promise.then(function () {
              addSheet(file.name.replace(/\.pdf$/i, '') + (n > 1 ? ' p' + (i + 1) : ''), cv);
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

  function addSheet(name, cv) {
    var shot = analyze(cv);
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
      systems: shot.systems, bars: shot.bars, notes: shot.notes, nbars: shot.nbars,
      tempo: 80, num: 4, den: 4, omrV: OMR_VER
    };
    S.lib.unshift(sh);
    persistSheets();
    renderMine();
    openSheet(sh);
  }
  function persistSheets() {
    try {
      var small = S.lib.slice(0, 3).map(function (s) {
        return { id: s.id, name: s.name, image: s.image, w: s.w, h: s.h, systems: s.systems, bars: s.bars, notes: s.notes, nbars: s.nbars, tempo: s.tempo, num: s.num, den: s.den, omrV: s.omrV || 0 };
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
          sh.systems = shot.systems; sh.bars = shot.bars; sh.notes = shot.notes; sh.nbars = shot.nbars;
          sh.w = W; sh.h = H;
          persistSheets();
          done && done(true);
        } else { persistSheets(); done && done(false); }
      } catch (e) { sh.omrV = OMR_VER; done && done(false); }
    };
    img.onerror = function () { sh.omrV = OMR_VER; done && done(false); };
    img.src = sh.image;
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
    var bars = [], notes = [], offset = 0, sysIdx = 0;
    best.systems.forEach(function (s) {
      var yN = clamp((s.top - s.sp * 1.6) / H, 0, 1);
      var hN = clamp(((s.bot - s.top) + s.sp * 3.2) / H, 0, 0.98);
      s.bars.forEach(function (b, bi) {
        bars.push({
          x0: clamp(b.x0 / W, 0, 1), x1: clamp(b.x1 / W, 0, 1),
          y: yN, h: hN, sys: sysIdx, sysBar: bi
        });
      });
      s.notes.forEach(function (n) {
        notes.push({ x: n.x, y: n.y, m: n.m, sp: n.sp, sys: sysIdx, bar: offset + n.sysBar });
      });
      offset += s.bars.length;
      sysIdx++;
    });
    notes.sort(function (a, b) { return (a.bar - b.bar) || (a.x - b.x) || (b.m - a.m); });
    return { systems: best.systems.length, bars: bars, notes: notes, nbars: Math.max(1, bars.length) };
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
        var yc = Math.round(s.top + li * s.sp), ok = 0;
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

  /* 임계값 하나로 오선·마디·음표를 찾는다 (모두 픽셀 좌표)
     순서: 오선 → 음표 머리 → 마디선(음표 기둥·음자리표를 마디선으로 오인하지 않게) */
  function detectScore(W, H, gray, th) {
    var dark = new Uint8Array(W * H);
    var loose = new Uint8Array(W * H);          /* 흐린 선까지 잡는 느슨한 판(오선 가로 범위용) */
    var thl = Math.min(238, th + 45);
    for (var i = 0; i < gray.length; i++) {
      dark[i] = gray[i] < th ? 1 : 0;
      loose[i] = gray[i] < thl ? 1 : 0;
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
          staffs.push({ top: g[0].y, bot: g[4].y, sp: (g[4].y - g[0].y) / 4 });
          k += 5; continue;
        }
      }
      k++;
    }
    var systems = [], allNotes = [];
    staffs.forEach(function (s) {
      var ext = staffExtent(W, s, loose);
      /* 오선이 실제로 없는 영역(제목·가사·여백·장식)과 너무 짧은 조각은 완전히 무시한다 */
      if (ext.x1 - ext.x0 < Math.max(W * 0.18, s.sp * 9)) return;
      var top = Math.max(0, Math.round(s.top - 2)), bot = Math.min(H - 1, Math.round(s.bot + 2));

      /* ---------- 1) 음표 머리 ---------- */
      /* 덧줄(최대 3~4개)까지 볼 수 있는 오선 위아래 좁은 띠만 본다 — 가사·코드 영역은 제외 */
      var y0 = Math.max(0, Math.round(s.top - s.sp * 2.4));
      var y1 = Math.min(H - 1, Math.round(s.bot + s.sp * 2.4));
      var hh = y1 - y0 + 1;
      var raw = new Uint8Array(W * hh);    /* 오선 줄 그대로 (음표 밀도 판정) */
      var strip = new Uint8Array(W * hh);  /* 오선 줄만 지운 판 (머리 모양·중심 판정) */
      for (var yy2 = y0; yy2 <= y1; yy2++) {
        var rowBase = (yy2 - y0) * W;
        for (var xx = 0; xx < W; xx++) {
          var isLine = false;
          for (var li = 0; li < 5; li++) {
            if (Math.abs(yy2 - (s.top + li * s.sp)) <= Math.max(1.2, s.sp * 0.18)) { isLine = true; break; }
          }
          /* 오선이 그어진 가로 범위(ext) 밖의 픽셀은 아예 0으로 지워 인식 대상에서 뺀다 */
          var inX = (xx >= Math.floor(ext.x0) && xx <= Math.ceil(ext.x1));
          raw[rowBase + xx] = inX ? dark[yy2 * W + xx] : 0;
          if (!isLine) strip[rowBase + xx] = inX ? dark[yy2 * W + xx] : 0;
        }
      }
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
          var outside = (cy2 + y0) < s.top - s.sp * 0.4 || (cy2 + y0) > s.bot + s.sp * 0.4;
          if (b.s / b.n < (outside ? 0.82 : 0.48)) continue;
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
      /* 음자리표·박자표처럼 한 좁은 세로줄에 여러 덩어리가 위아래로 쌓인 것은 음표가 아니다 */
      for (var q1 = 0; q1 < picked.length; q1++) {
        if (picked[q1].bad) continue;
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
      /* 머리 중심 다듬기 — 기둥·오선 줄에 흔들리지 않게 머리의 위·아래 끝의 가운데 */
      picked.forEach(function (p) {
        var t2 = -1, b2 = -1;
        var xa = Math.max(0, p.x - Math.round(s.sp * 0.55)), xb = Math.min(W - 1, p.x + Math.round(s.sp * 0.15));
        for (var yy3 = Math.max(0, p.y - Math.round(s.sp * 0.95)); yy3 <= Math.min(hh - 1, p.y + Math.round(s.sp * 0.95)); yy3++) {
          var hit = false;
          for (var xx3 = xa; xx3 <= xb; xx3++) if (strip[yy3 * W + xx3]) { hit = true; break; }
          if (hit) { if (t2 < 0) t2 = yy3; b2 = yy3; }
        }
        if (t2 >= 0 && b2 > t2) p.y = (t2 + b2) / 2;
      });

      /* ---------- 1.5) 머리부(음자리표·조표·박자표) 끝 = 실제 첫 음이 시작되는 자리 (1.1.8) ----------
         인쇄 악보는 첫 마디 왼쪽에 음자리표·조표·박자표가 오선 시작(x0)부터 놓인다. 예전에는 이 머리부를
         첫 마디(bars[0])의 왼쪽 끝으로 잡아 커서가 음자리표에서 대기하고, 조표 임시표·박자표 숫자까지 음표로
         읽어 첫 음이 뒤늦게 울렸다. 후보(음표 머리)를 왼쪽부터 훑으며 '기둥 있는 음표(또는 온음표 링)'가 처음
         나오는 곳 앞까지를 머리부로 보고, 그 뒤부터를 첫 마디·음표로 삼는다. */
      function stemSpOf(p) {                       /* 머리 옆에 붙은 기둥 길이(sp) — 4분·2분·8분음표 ≥ 3.0sp, 임시표 2.5~2.8sp */
        var best = 0;
        var ya = Math.max(0, Math.round(p.y + y0 - s.sp * 3.7)), yb = Math.min(H - 1, Math.round(p.y + y0 + s.sp * 3.7));
        var xa = Math.max(0, Math.round(p.x - s.sp * 0.85)), xb = Math.min(W - 1, Math.round(p.x + s.sp * 0.85));
        for (var sx4 = xa; sx4 <= xb; sx4++) {
          var run = 0, bestRun = 0, gap = 0;
          for (var sy4 = ya; sy4 <= yb; sy4++) {
            if (dark[sy4 * W + sx4]) { run += 1 + gap; gap = 0; if (run > bestRun) bestRun = run; }
            else if (run > 0 && gap < 1) gap++;
            else { run = 0; gap = 0; }
          }
          if (bestRun > best) best = bestRun;
        }
        return best / s.sp;
      }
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
      function isNoteHead(p) {
        if (stemSpOf(p) >= 3.0) return true;                 /* 기둥 있는 음표 */
        var bb = inkBoxOf(p, s.sp * 0.95, s.sp * 1.25);       /* 기둥 없는 온음표: 속 빈 둥근 링(약 1.2sp × 0.9sp) */
        return bb.w >= s.sp * 0.95 && bb.w <= s.sp * 1.55 && bb.h >= s.sp * 0.62 && bb.h <= s.sp * 1.12;
      }
      /* 맨 왼쪽 음자리표 자리(굵은 세로획이 이어지는 구간)는 음표가 아니다 */
      var headEnd = ext.x0;
      for (var hx = Math.round(ext.x0); hx <= Math.min(W - 1, Math.round(ext.x0 + s.sp * 7)); hx++) {
        var nearNote = false;
        for (var pn = 0; pn < picked.length; pn++) if (Math.abs(picked[pn].x - hx) < s.sp * 1.3) { nearNote = true; break; }
        if (nearNote) continue;                       /* 음표 기둥은 음자리표가 아니다 */
        var hr = 0, hn = 0;
        for (var hy = top; hy <= bot; hy++) { hn++; if (dark[hy * W + hx]) hr++; }
        if (hr > hn * 0.5) headEnd = hx + 1;
      }
      var hdrLast = -1, firstReal = null;
      var walk = picked.filter(function (p) { return p.x > headEnd + s.sp * 0.2 && p.x > ext.x0 + s.sp * 1.2; })
        .sort(function (a, b) { return a.x - b.x; });
      for (var wk = 0; wk < walk.length; wk++) {
        if (isNoteHead(walk[wk])) { firstReal = walk[wk]; break; }
        hdrLast = walk[wk].x;
      }
      var headerEnd = ext.x0;
      if (hdrLast >= 0) headerEnd = hdrLast + s.sp * 1.25;
      else if (firstReal) headerEnd = firstReal.x - s.sp * 0.6;
      /* 머리부 끝이 첫 음표를 넘어서면 안 된다 */
      if (firstReal && headerEnd > firstReal.x - s.sp * 0.3) headerEnd = Math.max(ext.x0, firstReal.x - s.sp * 0.6);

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
        bs.push({ x: (a3 + b3) / 2, w: b3 - a3 + 1 });
      }
      /* 마디선은 얇다 — 음자리표·박자표·기타 덩어리(넓은 세로줄)는 뺀다 */
      bs = bs.filter(function (o) { return o.w <= Math.max(3, s.sp * 0.45); });
      /* 음표 기둥은 마디선이 아니다 — 잡힌 음표 머리 옆(±1.3sp)은 마디선 후보에서 뺀다 */
      bs = bs.filter(function (o) {
        for (var pj2 = 0; pj2 < picked.length; pj2++) if (Math.abs(picked[pj2].x - o.x) < s.sp * 1.3) return false;
        return true;
      });
      /* 간격 규칙: 너무 촘촘한 것은 하나로 */
      var bx = bs.map(function (o) { return o.x; });
      if (bx.length >= 3) {
        var gg = [];
        for (var gi = 1; gi < bx.length; gi++) gg.push(bx[gi] - bx[gi - 1]);
        gg.sort(function (x, y) { return x - y; });
        var med = gg[gg.length >> 1] || 0;
        if (med > 8) {
          var kept = [bx[0]];
          for (var ki = 1; ki < bx.length; ki++) if (bx[ki] - kept[kept.length - 1] >= med * 0.45) kept.push(bx[ki]);
          bx = kept;
        }
      }
      var edges = [ext.x0];
      bx.forEach(function (v) {
        var firstGap = (edges.length === 1) ? s.sp * 4.2 : s.sp * 1.6;
        if (v > ext.x0 + s.sp * 2.2 && v < ext.x1 - s.sp * 0.6) {
          if (v - edges[edges.length - 1] > firstGap) edges.push(v);
        }
      });
      if (ext.x1 - edges[edges.length - 1] > s.sp * 1.6) edges.push(ext.x1);
      if (headerEnd > ext.x0 + s.sp * 0.5) {
        /* 머리부 안의 세로획·마디선은 마디 경계가 아니다 — 머리부 끝 이후부터 마디를 만든다 */
        var ed2 = [];
        for (var e2 = 0; e2 < edges.length; e2++) if (edges[e2] >= headerEnd - s.sp * 0.3) ed2.push(edges[e2]);
        if (!ed2.length) ed2.push(Math.min(ext.x1, Math.max(headerEnd, ext.x0)));
        if (ed2[ed2.length - 1] < ext.x1 - 1) ed2.push(ext.x1);
        if (ed2[0] > headerEnd + s.sp * 4.0) {
          /* 머리부 뒤 첫 마디 왼쪽 선이 없으면: 그 자리에 음표가 바로 이어질 때만 머리부 끝을 첫 마디 시작으로 삼는다.
             (머리부와 마디선 사이에 음표가 없으면 그 선은 첫 마디의 왼쪽 마디선이므로 그대로 둔다) */
          var anyBefore = false;
          for (var pn2 = 0; pn2 < picked.length; pn2++) {
            if (picked[pn2].x >= headerEnd && picked[pn2].x < ed2[0]) { anyBefore = true; break; }
          }
          if (anyBefore) ed2.unshift(headerEnd);
        }
        edges = ed2;
      } else if (edges.length >= 3 && (edges[1] - edges[0]) < s.sp * 7 && (edges[2] - edges[1]) > s.sp * 10) edges.shift();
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

      /* ---------- 3) 음표 → 음높이·마디 ---------- */
      var PMS = [0, 2, 4, 5, 7, 9, 11];
      var sysNotes = [];
      picked.forEach(function (p) {
        var cy = p.y + y0;
        var dia = 30 + Math.round((s.bot - cy) / (s.sp / 2));
        if (dia < 20 || dia > 52) return;
        var oct = Math.floor(dia / 7), stp = ((dia % 7) + 7) % 7;
        var midi = (oct + 1) * 12 + PMS[stp];
        if (p.x < ext.x0 - 1 || p.x > ext.x1 + 1) return;   /* 오선 영역 밖은 무시 */
        if (p.x < headerEnd - s.sp * 0.3) return;           /* 음자리표·조표·박자표 자리 */
        if (p.x < bars[0].x0 - s.sp * 0.6) return;
        var bi = 0;
        for (var bj = 0; bj < bars.length; bj++) if (p.x >= bars[bj].x0 - s.sp * 0.5) bi = bj;
        sysNotes.push({ x: p.x, y: cy, m: midi, sp: s.sp, sysBar: bi });
      });
      if (window.__OMRDBG) {
        var __dbg = window.__OMRDBG;
        (__dbg.sys = __dbg.sys || []).push({ top: s.top, bot: s.bot, sp: s.sp, ext: ext, headEnd: headEnd, headerEnd: headerEnd, hdrLast: hdrLast,
          firstReal: firstReal ? { x: firstReal.x, y: firstReal.y + y0 } : null, edges: edges.slice(), bx: bx.slice(), bars: bars.slice(),
          picked: picked.map(function (p) { return { x: p.x, y: p.y + y0, d: p.d }; }) });
      }
      systems.push({ top: s.top, bot: s.bot, sp: s.sp, bars: bars, notes: sysNotes });
      sysNotes.forEach(function (n) { allNotes.push(n); });
    });
    return { systems: systems, notes: allNotes };
  }

  /* 가져온 악보를 연주 가능한 곡(pc)으로 만든다.
     마디마다 오선 위 위치(x0,x1,y,h)와 음표의 x를 그대로 들고 있어서
     소리가 나는 시점과 커서 위치가 1:1로 맞는다. */
  function openSheet(sh) {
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
    var total = nbars * bq;
    var pc = {
      id: sh.id, title: sh.name, image: sh.image, tempo: sh.tempo || 80,
      num: sh.num || 4, den: sh.den || 4, key: 0,
      bars: [], ev: [], totalBeats: total, barInfo: [], sheet: sh, bq: bq,
      sysCount: sh.systems || 0
    };
    bars.forEach(function (b, i) {
      pc.barInfo.push({
        start: i * bq, len: bq, index: i, sys: b.sys || 0,
        x0: clamp(b.x0, 0, 1), x1: clamp(b.x1, 0, 1),
        y: (b.y == null ? 0 : clamp(b.y, 0, 1)), h: (b.h == null ? 1 : clamp(b.h, 0, 1)),
        anchor: []
      });
    });

    /* 음 → 이벤트: 마디 안 음표 x로 박자를 정하고, 같은 x(화음)는 한 시점에 묶는다 */
    var byBar = {};
    (sh.notes || []).forEach(function (n) {
      var b = (n.bar != null) ? clamp(n.bar, 0, nbars - 1) : 0;
      (byBar[b] = byBar[b] || []).push(n);
    });
    var noteCount = 0;
    for (var b = 0; b < nbars; b++) {
      var gi = pc.barInfo[b], start = gi.start;
      var list = (byBar[b] || []).slice().sort(function (a, c) { return (a.x - c.x) || (a.m - c.m); });
      var groups = [];
      list.forEach(function (n) {
        var g = groups[groups.length - 1];
        var tol = Math.max(3, (n.sp || 12) * 0.5);
        if (g && Math.abs(g.x - n.x) < tol) g.notes.push(n);
        else groups.push({ x: n.x, notes: [n] });
      });
      /* 한 줄짜리 성부라 한 마디에 넣을 수 있는 음 수에는 한계가 있다 — 오인식이 폭증해도 마디를 넘지 않게 */
      var maxG = Math.max(4, Math.round(bq * 4));
      if (groups.length > maxG) {
        var keep = [], step = groups.length / maxG;
        for (var kk = 0; kk < maxG; kk++) keep.push(groups[Math.min(groups.length - 1, Math.round(kk * step))]);
        groups = keep;
      }
      /* 박자 길이 — 옆 음표와의 간격을 오선 간격으로 나눠 반올림 */
      var durs = [];
      groups.forEach(function (g, k) {
        var d = 1;
        if (k + 1 < groups.length) {
          var gap = groups[k + 1].x - g.x;
          var sp = Math.max(6, g.notes[0].sp || 12);
          d = gap / sp / 2;
          d = [0.5, 1, 1.5, 2, 3, 4].reduce(function (best, v) { return Math.abs(v - d) < Math.abs(best - d) ? v : best; }, 1);
        } else d = durs.length ? durs[durs.length - 1] : Math.min(4, bq);   /* 마지막 음도 앞 음과 같은 길이로 */
        durs.push(d);
      });
      var sumD = durs.reduce(function (a, c) { return a + c; }, 0) || 1;
      var k2 = sumD > bq ? bq / sumD : 1;      /* 마디 길이를 넘지 않게 비율로 줄인다 */
      var acc = 0;
      groups.forEach(function (g, k) {
        var d = Math.max(0.25, durs[k] * k2);
        if (acc + d > bq + 1e-6) d = Math.max(0.25, bq - acc);
        var t = start + acc;
        g.notes.forEach(function (n) {
          pc.ev.push({ m: n.m, d: d, t: t, td: d, rest: false, x: n.x, beat: t, bar: b });
          noteCount++;
        });
        gi.anchor.push({ b: t, x: clamp(g.x / W, 0, 1) });
        acc += d;
      });
      if (acc < bq - 1e-6) pc.ev.push({ rest: true, d: bq - acc, t: start + acc, td: bq - acc, beat: start + acc, bar: b });
      /* 마디 시작·끝 앵커 (음표가 없는 빈 마디도 커서가 지나가게) */
      var an = gi.anchor;
      if (!an.length) { an.push({ b: start, x: gi.x0 }, { b: start + bq, x: gi.x1 }); }
      else {
        if (an[0].b > start + 0.02) an.unshift({ b: start, x: Math.min(gi.x0, an[0].x) });
        var last = an[an.length - 1];
        if (last.b < start + bq - 0.02) an.push({ b: start + bq, x: Math.max(gi.x1, last.x) });
      }
    }
    pc.ev.sort(function (a, c) { return a.t - c.t; });
    pc.noteCount = noteCount;
    pc.beatTone = !noteCount;      /* 음표를 하나도 못 찾았을 때도 박자는 들리게 */
    var sysTxt = sh.systems ? ('오선 ' + sh.systems + '줄 · ') : '';
    pc.omrInfo = sysTxt + nbars + '마디 · ' + (noteCount ? ('음 ' + noteCount + '개 인식') : '음표를 못 찾음 — 박자에 맞춰 소리만 냅니다');
    pc.sub = '가져온 악보 · ' + (noteCount ? ('음 ' + noteCount + '개 인식') : '박자 연주');
    P.piece = pc; P.selA = null; P.selB = null; P.curBeat = 0; P.speed = 100;
    stopPlay();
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
    /* 예전 버전에서 저장해 둔 악보면 그림에서 다시 분석해 시작점을 바로잡는다 */
    if (sh.omrV !== OMR_VER) {
      reanalyzeLegacy(sh, function (ok) {
        if (ok && P.piece && P.piece.id === sh.id) openSheet(sh);
      });
    }
  }

  /* ================= 내 악보 화면 ================= */
  function renderMine() {
    var el = $('#sec-mine');
    if (!el) return;
    var lib = S.lib.length
      ? S.lib.map(function (s) {
        return '<div class="lib"><div class="it' + (P.piece && P.piece.id === s.id ? ' cur' : '') + '">' +
          '<div class="nm" data-sheet="' + s.id + '"><b>' + esc(s.name) + '</b><span class="mute small">' + (s.notes ? s.notes.length : 0) + '개 음 · 오선 ' + (s.systems || 0) + '줄 · 마디 ' + (s.nbars || 0) + '</span></div>' +
          '<button class="btn ghost sm" data-sheet="' + s.id + '">열기</button>' +
          '<button class="btn ghost sm" data-del="' + s.id + '">삭제</button></div></div>';
      }).join('')
      : '<div class="mute">아직 가져온 악보가 없어요. <b>파일 가져오기</b> 장에서 사진·PDF를 골라 보세요.<div class="row" style="margin-top:8px"><button class="btn sm" data-minego="0">📂 파일 가져오기</button></div></div>';
    var items = [
      {
        t: '파일 가져오기', s: '사진·PDF 악보 · 여러 장도 한 번에', k: '가져오기 PDF 사진 스캔',
        h: '<div class="card"><h3>파일 가져오기</h3>' +
          '<label class="btn" style="cursor:pointer;display:inline-flex;align-items:center">📂 사진·PDF 고르기' +
          '<input type="file" id="impFile" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" multiple style="display:none"></label>' +
          '<div class="drop" id="impDrop">PDF·JPG·PNG 악보(스캔·사진도 가능) · 사진 여러 장도 좋아요</div>' +
          '<div class="mute small" id="impMsg"></div></div>'
      },
      {
        t: '가져온 악보', s: S.lib.length ? (S.lib.length + '장 · 열기·삭제') : '아직 없음',
        badge: S.lib.length ? String(S.lib.length) : '',
        k: '악보 목록 열기 삭제',
        h: '<div class="card"><h3>가져온 악보 <span class="mute small">(' + S.lib.length + ')</span></h3>' + lib + '</div>'
      },
      {
        t: '잘 읽히게 하는 법', s: '반듯하게 · 한 장에 한 곡', k: '사진 잘 찍기 인식',
        h: '<div class="card"><h3>잘 읽히게 하는 법</h3><ol class="steps">' +
          '<li>악보를 반듯하게(수평) 놓고 위에서 찍으세요. 그림자가 지면 안 돼요.</li>' +
          '<li>한 장에 한 곡, 여백을 남기고 찍습니다.</li>' +
          '<li>음 인식이 어려운 악보는 박자(메트로놈)와 커서만으로도 연습할 수 있어요.</li>' +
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
    (pc.ev || []).forEach(function (e) {
      if (e.rest || e.t >= endBeat - 1e-6) return;
      tones.push({
        at: t0 + (e.t + lead) * secBeat,
        midi: I.horns ? w2c(e.m) : e.m,
        dur: Math.max(0.12, e.td * secBeat * 0.96),
        beat: e.t
      });
    });
    return {
      tones: tones, piece: pc, secBeat: secBeat, lead: lead, endBeat: endBeat,
      total: (endBeat + lead) * secBeat + 2.6
    };
  }

  /* 가져온 악보(pc.image)를 같은 음색 코드로 오프라인 렌더 — 화면 재생과 같은 시각·음높이 */
  function imageTones(pc, opts) {
    opts = opts || {};
    var secBeat = 60 / ((pc.tempo || 80) * (opts.speed || 100) / 100);
    var lead = opts.countIn ? (pc.num * 4 / pc.den) : 0;
    var t0 = 0.2, tones = [];
    (pc.ev || []).forEach(function (e) {
      if (e.rest) return;
      var mi = fitToRange(e.m);
      tones.push({
        at: t0 + (e.t + lead) * secBeat, midi: I.horns ? w2c(mi) : mi,
        dur: Math.max(0.12, e.td * secBeat * 0.96), beat: e.t
      });
    });
    if (pc.beatTone) {
      var bm = fitToRange(((I.range && I.range[0]) || 60) + 12);
      for (var bb = 0; bb < pc.totalBeats - 1e-6; bb += 1) {
        tones.push({ at: t0 + (bb + lead) * secBeat, midi: I.horns ? w2c(bm) : bm, dur: Math.max(0.14, secBeat * 0.5), beat: bb });
      }
    }
    return {
      tones: tones, piece: pc, secBeat: secBeat, lead: lead, endBeat: pc.totalBeats,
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
      plan.tones.forEach(function (tn) {
        playTone(tn.midi, tn.dur, { vol: 0.3, a4: 442, vib: 0, at: tn.at, ctx: oc, dest: m });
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
      return p ? { tones: p.tones, secBeat: p.secBeat, total: p.total, endBeat: p.endBeat } : null;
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
        playTone(midi, dur || 2, { vol: opts.vol, a4: opts.a4 || 442, vib: opts.vib || 0, steady: opts.steady, at: 0.1, ctx: oc, dest: m });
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
    fitToRange: fitToRange
  };

  /*__APPEND__*/
})();
