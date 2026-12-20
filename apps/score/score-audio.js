/* ==========================================================================
   악보 서재 1.5.5 — 소리(WebAudio)와 재생기
   --------------------------------------------------------------------------
   인터넷 없이 도는 폴리포닉 신시사이저. 피아노·어쿠스틱 기타·바이올린·플루트·
   첼로·베이스·드럼·메트로놈 소리를 직접 합성하고, 파트마다 켜기/끄기(Mute)·
   단독 듣기(Solo)·음량·음색·옥타브·조옮김을 따로 걸 수 있습니다.

   1.4.2 에서 더한 것 — "사람이 연주하는 것처럼"
     · 콘서트홀 리버브(직접 만든 스테레오 임펄스 응답) + 다이나믹스(컴프레서·소프트 리밋)
     · 휴머나이즈 — 박자 강약(1·3박/2·4박), 4마디 프레이즈 아치, ±4~7ms 미세 호흡,
       화음 롤링(10~18ms), 레가토/서스테인 곡선
     · FluidR3_GM 사운드폰트 샘플을 악기별로 필요할 때 불러와 재생(CC BY 3.0),
       오프라인이거나 불러오기 전이면 합성으로 폴백
     · 지속음 악기의 0.35초 뒤 지연 비브라토와 활·숨 어택
     · 「자연 연주 / 정박 그대로」 토글 (기본 = 자연 연주)

   바깥으로 내보내는 것: window.ScoreAudio
     ScoreAudio.create()            재생기 하나 만들기
     ScoreAudio.renderOffline(score, opts)  오프라인 렌더(미리듣기 파일 만들기)
     ScoreAudio.loadGuitarSamples() 실제 기타 음원 미리 받기
     ScoreAudio.sampleInfo()        기타 음원 상태
     engine.setScore(score, …)      곡 넣기(파트 설정 자동)
     engine.play() / pause() / stop() / seekMeasure(i) / seekQ(q)
     engine.setRate(r) / setMetronome(b) / setGlobalTranspose(n)
     engine.setHumanize(b)          자연 연주 켜기/끄기
     engine.onTick = fn(상태)       마디·박 진행 알림
   ========================================================================== */
(function (global) {
  'use strict';

  var S = global.Score;
  var FLOOR = 0.0001;          /* 0 대신 쓰는 아주 작은 값(지수 곡선용) */

  /* ---------------------------------------------------------- 재생 시간 상수
     1.7.3 — ‘소리가 막 끊어지는’ 문제를 잡으며 정한 값들.
       LOOKAHEAD : 음을 몇 초 앞서 예약해 둘지. 틱이 한 번 밀려도 덮어 줄 여유.
       TICK_MS   : 예약 주기. 25ms 마다 40번/초 깨우면 그 자체로 메인 스레드를
                   먹어 WebView 가 버벅입니다. 80ms 면 충분합니다.
       ECO_LOAD  : 0.8초 동안 예약한 음 수가 이 값을 넘으면 경량 모드.
       START_DELAY: 첫 음까지 여유(초). 0.08초는 화면 그리기에 묻히기 쉬웠습니다. */
  /* 1.7.11 — 플루트 홈티처 1.1.12 엔진 통합:
     LOOKAHEAD 1.2초(앞으로 1.2초만 미리 예약) · TICK_MS 40ms 펌프(초당 25회).
     16분음표·19파트 대편성에서도 예약이 과거로 밀리거나 노드가 쌓이지 않습니다. */
  var LOOKAHEAD = 1.2;
  var TICK_MS = 40;
  var ECO_LOAD = 90;
  function START_DELAY() { return 0.08; }

  /* ============================================ 공용 깨우기 시계(Web Worker)

     setInterval 은 화면이 바쁘면 그대로 늦어집니다(WebView 는 특히 심합니다).
     Web Worker 안의 타이머는 화면 그리기·GC 에 덜 밀리므로, 있으면 그것으로
     스케줄러를 깨우고 없으면(setTimeout 만 있으면) 예전처럼 돌립니다. */
  var WAKE = (function () {
    var subs = [], worker = null, started = false;
    var PERIOD = 60;
    function fire() {
      for (var i = 0; i < subs.length; i++) { try { subs[i](); } catch (e) {} }
    }
    function startWorker() {
      try {
        if (typeof global.Worker !== 'function' || !global.Blob || !global.URL || !global.URL.createObjectURL) return null;
        var src = 'var t=null;onmessage=function(e){if(t){clearInterval(t);t=null}' +
          'var ms=+e.data;if(ms>0)t=setInterval(function(){postMessage(1)},ms)};';
        var url = global.URL.createObjectURL(new global.Blob([src], { type: 'text/javascript' }));
        var w = new global.Worker(url);
        w.onmessage = fire;
        w.onerror = function () {};
        w.postMessage(PERIOD);
        return w;
      } catch (e) { return null; }
    }
    return {
      subscribe: function (fn) {
        if (subs.indexOf(fn) < 0) subs.push(fn);
        if (!started) { started = true; worker = startWorker(); }
        return !!worker;
      },
      unsubscribe: function (fn) {
        var i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1);
      },
      worker: function () { return !!worker; }
    };
  })();

  /* ======================================================== 작은 도구들 */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* 같은 곡은 늘 같은 흔들림을 갖도록 — 재생과 오프라인 렌더가 같은 결과 */
  function hash32(x) {
    x = x | 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
  }
  function rnd(seed) { return hash32(seed) / 4294967296; }

  /* 잡음 버퍼 — 문맥마다 같은 잡음을 다시 씁니다 */
  function noise(c, seconds) {
    var cache = c.__smNoise;
    if (!cache) { cache = c.__smNoise = {}; }
    var len = Math.max(1, Math.round(c.sampleRate * seconds));
    if (cache[len]) return cache[len];
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    var seed = 0x51ed27 + (len % 7919);
    for (var i = 0; i < len; i++) d[i] = rnd(seed + i * 2654435761) * 2 - 1;
    cache[len] = buf;
    return buf;
  }

  /* 왜곡 곡선은 세기마다 같은 모양이라 한 번 만들어 함께 씁니다.
     1.7.2 까지는 음마다 Float32Array(1024) 를 새로 만들어, 합주에서 초당
     수백 개의 큰 배열이 쓰레기로 쌓였습니다(GC 스파이크 = 소리 끊김).
     오버샘플(2x·4x)은 오디오 스레드 CPU 를 2~4배로 쓰므로 끕니다. */
  var CURVE_CACHE = {};
  function tanhCurve(amount) {
    var key = amount.toFixed(4);
    if (CURVE_CACHE[key]) return CURVE_CACHE[key];
    var n = 1024, curve = new Float32Array(n);
    var d = Math.tanh(amount) || 1;
    for (var i = 0; i < n; i++) {
      var x = i * 2 / n - 1;
      curve[i] = Math.tanh(x * amount) / d;
    }
    CURVE_CACHE[key] = curve;
    return curve;
  }

  /* 부드러운 왜곡(진공관·픽업 느낌) */
  function shaper(c, amount) {
    var ws = c.createWaveShaper();
    ws.curve = tanhCurve(amount);
    ws.oversample = 'none';
    return ws;
  }

  /* 마지막에 걸어 두는 소프트 리밋 — 어떤 화음이 겹쳐도 찢어지지 않게 */
  function softLimit(c) {
    var ws = c.createWaveShaper();
    ws.curve = tanhCurve(1.18);
    ws.oversample = 'none';
    return ws;
  }


  /* ============================================ 1.7.11 — 청명한 벨소리(bellChimeVoice) · 공용 bellBus
     플루트 홈티처 1.1.12에서 가져온 맑은 벨 엔진.
       · 기음 + 2배음(0.28) + 3배음(0.08) + 4배음(0.03) + 5배음(0.01) 정수배음 PeriodicWave 단일 발진기(디튠 0)
       · 긴 음(≥0.30s)에만 4배음 사인 '반짝임' 0.14초
       · 짧은 음가는 음가에 비례한 어택(4~6ms)·릴리즈(음가 끝에서 정확히 0)
       · 공용 bellBus(390Hz 피킹 −3dB + 480Hz 고역통과 리버브) — 노드를 줄여 대편성에서도 가볍습니다 */
  function bellWave(c) {
    if (c.__smBellWave) return c.__smBellWave;
    if (!c.createPeriodicWave) return null;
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
    c.__smBellWave = c.createPeriodicWave(real, imag, { disableNormalization: true });
    return c.__smBellWave;
  }
  function bellHallIR(c) {
    if (c.__smBellIR) return c.__smBellIR;
    var secs = 0.82, decay = 4.0, lp = 0.62, pre = Math.floor(c.sampleRate * 0.012);
    var sr = c.sampleRate, n = Math.floor(sr * secs), b = c.createBuffer(2, n, sr);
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
    c.__smBellIR = b;
    return b;
  }
  /* 공용 벨 믹서 버스 — 파트(목적지)마다 하나. 입력 → 390Hz 피킹 −3dB → 드라이 + 480Hz 고역통과 리버브 센드 */
  function bellBus(c, dest) {
    var arr = c.__smBellBuses || (c.__smBellBuses = []);
    for (var i = 0; i < arr.length; i++) if (arr[i].dest === dest) return arr[i].bus;
    var inp = c.createGain();
    var mud = c.createBiquadFilter();
    mud.type = 'peaking'; mud.frequency.value = 390; mud.Q.value = 0.9; mud.gain.value = -3.0;
    var dry = c.createGain(); dry.gain.value = 1.0;
    inp.connect(mud); mud.connect(dry); dry.connect(dest);
    var send = c.createGain(); send.gain.value = 0.17;
    var shp = c.createBiquadFilter();
    shp.type = 'highpass'; shp.frequency.value = 480; shp.Q.value = 0.7;
    var conv = c.createConvolver(); conv.buffer = bellHallIR(c);
    var wet = c.createGain(); wet.gain.value = 0.27;
    mud.connect(send); send.connect(shp); shp.connect(conv); conv.connect(wet); wet.connect(dest);
    var bus = { inp: inp, out: wet };
    arr.push({ dest: dest, bus: bus });
    return bus;
  }
  /* 코사인 페이드 곡선 — 어택·릴리즈가 기울기 0으로 시작·종료해 클릭이 없고, 끝에서 정확히 0이 됩니다 */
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
  var FADE_OUT_CACHE = {};
  function fadeOutArr(n, level) {
    var key = n + ':' + level.toFixed(4);
    if (FADE_OUT_CACHE[key]) return FADE_OUT_CACHE[key];
    var a = fadeOutCurve(n, level);
    if (Object.keys(FADE_OUT_CACHE).length > 96) FADE_OUT_CACHE = {};
    FADE_OUT_CACHE[key] = a;
    return a;
  }
  /* AudioParam.setValueCurveAtTime 이 있으면 곡선으로(정확히 0까지), 없으면(테스트 mock) false → 호출 쪽이 램프로 폴백 */
  function setCurve(param, arr, t, dur) {
    try {
      if (param && typeof param.setValueCurveAtTime === 'function' && dur > 0.002) {
        param.setValueCurveAtTime(arr, t, dur);
        return true;
      }
    } catch (e) {}
    return false;
  }
  function bellChimeVoice(c, dest, f, t, dur, peak, o) {
    o = o || {};
    var pad = !!o.pad;
    var D = Math.max(0.04, dur);
    var pk = clamp(peak == null ? 0.26 : peak, 0.008, 0.95);
    /* 어택 4~6ms(짧은 음), 릴리즈는 음가에 비례해 음가 끝(t+D)에서 정확히 0 */
    var A = pad ? Math.min(0.040, Math.max(0.012, D * 0.35)) : Math.min(0.006, Math.max(0.003, D * 0.09));
    var R = pad ? Math.min(0.09, Math.max(0.02, D * 0.30)) : clamp(D * 0.16, 0.008, 0.032);
    var endRel = t + Math.max(A + 0.004, D - (o.sameRepeat ? 0.008 : 0.002));
    var relT = Math.max(t + A + 0.002, endRel - R);
    var endT = relT + Math.max(0.004, endRel - relT);
    var g = c.createGain();
    g.connect(bellBus(c, dest).inp);
    var param = g.gain;
    param.setValueAtTime(0, t);
    if (!setCurve(param, fadeInCurve(48, pk), t, A)) param.linearRampToValueAtTime(pk, t + A);
    var sus = pk * (pad ? 0.82 : (D > 0.30 ? 0.76 : 0.86));
    var bodyT = t + Math.min(0.16, Math.max(0.04, D * 0.45));
    if (bodyT < relT - 0.004) param.linearRampToValueAtTime(sus, bodyT);
    var atRel = (bodyT < relT - 0.004) ? sus : pk;
    var fn = Math.max(24, Math.min(64, Math.round(R * 2000)));
    if (!setCurve(param, fadeOutCurve(fn, atRel), relT, Math.max(0.004, endT - relT))) param.linearRampToValueAtTime(0, endT);

    var osc = c.createOscillator();
    var wv = bellWave(c);
    if (wv && osc.setPeriodicWave) osc.setPeriodicWave(wv); else osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    osc.connect(g);
    osc.start(t); try { osc.stop(endT + 0.03); } catch (e) {}
    var oscs = [osc];
    /* 긴 음에만 4배음(2옥타브) 사인 '반짝임' — 정수배음이라 맑고 0.14초에 사라져 다음 음을 흐리지 않습니다 */
    if (!pad && D >= 0.30 && f * 4 < c.sampleRate * 0.43) {
      var so = c.createOscillator(), sg = c.createGain();
      so.type = 'sine'; so.frequency.setValueAtTime(f * 4, t);
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(pk * 0.055, t + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      sg.gain.linearRampToValueAtTime(0, t + 0.16);
      so.connect(sg); sg.connect(g);
      so.start(t); try { so.stop(endT + 0.03); } catch (e) {}
      oscs.push(so);
    }
    var reg = o.stop || function () {};
    reg(osc, endT + 0.06); reg(g, endT + 0.06);
    if (oscs.length > 1) reg(oscs[1], endT + 0.06);
    return { t: t, dur: dur, osc: osc, oscs: oscs, g: g, lfo: null, noise: null, pad: pad, until: endT + 0.06 };
  }

  function osc(c, type, freq, gain, dest) {
    var o = c.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    if (gain != null && dest) {
      var g = c.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(dest);
    }
    return o;
  }

  /* ============================================ 콘서트홀 리버브(임펄스 응답)

     2.0초 남짓 자연 감쇠 + 초기 반사음 + 시간이 지날수록 고역이 죽는 댐핑.
     좌우를 서로 다른 난수로 만들어 폭을 넓히고, 앞 14ms 는 프리딜레이로 비웁니다. */
  /* 리버브 임펄스 응답도 표본율마다 한 번만 계산해 모든 재생기가 함께 씁니다.
     재생기마다 새로 만들면 첫 재생 순간 메인 스레드가 20~40ms 멈춥니다. */
  var IR_CACHE = {};
  function sharedIR(c, seconds) {
    seconds = seconds || 1.95;
    var key = Math.round((c.sampleRate || 44100)) + ':' + seconds.toFixed(2);
    if (!IR_CACHE[key]) IR_CACHE[key] = makeIR(c, seconds);
    return IR_CACHE[key];
  }

  function makeIR(c, seconds) {
    seconds = seconds || 1.95;
    var sr = c.sampleRate || 44100;
    var len = Math.max(64, Math.round(sr * seconds));
    var buf = c.createBuffer(2, len, sr);
    var pre = Math.round(sr * 0.014);
    var early = [
      [0.019, 0.42], [0.023, 0.30], [0.031, 0.26], [0.042, 0.21],
      [0.055, 0.16], [0.071, 0.12], [0.091, 0.09], [0.112, 0.07]
    ];
    var tau = seconds * 0.235;
    var hpA = Math.exp(-2 * Math.PI * 190 / sr);   /* 190Hz 아래는 걷어 내 웅웅거림 방지 */
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      var seed = ch === 0 ? 0x51ed2701 : 0x2f6b13a7;
      var hpIn = 0, hpOut = 0, state = 0;
      for (var i = 0; i < len; i++) {
        if (i < pre) { d[i] = 0; continue; }
        var t = (i - pre) / sr;
        var n = rnd(seed + i * 2654435761) * 2 - 1;
        hpOut = hpA * (hpOut + n - hpIn);
        hpIn = n;
        /* 시간이 갈수록 고역이 죽는 댐핑 — 홀의 공기 흡수 */
        var k = clamp(0.72 - 0.52 * (t / seconds), 0.16, 0.8);
        state = state + k * (hpOut - state);
        var amp = Math.exp(-t / tau) * (1 - Math.exp(-t / 0.0045));
        d[i] = state * amp * 2.2;
      }
      for (var e = 0; e < early.length; e++) {
        var idx = pre + Math.round(sr * (early[e][0] + (ch ? 0.0017 : 0)));
        if (idx >= 0 && idx < len && (idx & 1) === 0) {
          d[idx] += early[e][1] * (ch ? 0.9 : -0.75);
        }
      }
    }
    return buf;
  }

  /* ------------------------------------------------------------ 마스터 버스

      입력 → (마른 소리 + 리버브 젖은 소리) → 컴프레서 → 소프트 리밋 → 출력 */
  function makeMaster(c, o) {
    o = o || {};
    var human = o.humanize !== false;
    /* 1.7.10 — 홀 울림을 조금 줄여 잔향이 음을 뭉개지 않게 (0.34 → 0.29) */
    var wetLevel = o.wet != null ? o.wet : 0.29;

    var input = c.createGain();
    input.gain.value = 1;

    var dry = c.createGain();
    dry.gain.value = 0.86;

    var conv = c.createConvolver();
    conv.normalize = true;
    try { conv.buffer = o.ir || sharedIR(c, o.irSeconds || 1.95); } catch (e) {}

    var wet = c.createGain();
    /* 자연 연주를 꺼도 홀 울림은 조금 남깁니다(완전 건조하면 소리가 얇아집니다) */
    wet.gain.value = human ? wetLevel : wetLevel * 0.35;

    /* 1.7.10 — 컴프레서 튜닝: 스파이크(어택)를 살짝 눌러 주고 꼬리는 부드럽게
       (threshold -17→-18, knee 15→20, attack 12→18ms, release 280→240ms, ratio 2.4→2.6) */
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.018;
    comp.release.value = 0.24;

    var make = c.createGain();
    /* 1.7.10 — 다성부 합주에서 피크가 넘지 않게 마스터 게인 단계를 살짝 낮춥니다 */
    make.gain.value = 0.90;

    /* 마스터 EQ — 저역 웅웅거림을 걷고, 중음역(몸통)을 따뜻하게 살리며
       존재감은 조금만 올립니다. 1.7.10: 3.2kHz·8.2kHz 의 +2dB 대역을 낮춰
       ‘날카롭다’는 느낌을 덜고 10.5kHz 부드러운 로우패스로 공기를 다듬었습니다. */
    var hp = null, body = null, pres = null, air = null, lp = null;
    if (c.createBiquadFilter) {
      hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5;
      body = c.createBiquadFilter(); body.type = 'peaking';
      body.frequency.value = 420; body.Q.value = 0.9; body.gain.value = 1.5;
      pres = c.createBiquadFilter(); pres.type = 'peaking';
      pres.frequency.value = 3000; pres.Q.value = 0.7; pres.gain.value = 1.2;
      air = c.createBiquadFilter(); air.type = 'highshelf';
      air.frequency.value = 8000; air.gain.value = 0.6;
      lp = c.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = 10800; lp.Q.value = 0.5;
    }

    var lim = softLimit(c);
    var out = c.createGain();
    out.gain.value = 0.90;

    input.connect(dry);
    dry.connect(comp);
    input.connect(conv);
    conv.connect(wet);
    wet.connect(comp);
    comp.connect(make);
    if (hp && pres && air && lp) {
      make.connect(hp); hp.connect(body); body.connect(pres); pres.connect(air); air.connect(lp); lp.connect(lim);
    } else {
      make.connect(lim);
    }
    lim.connect(out);
    out.connect(c.destination);

    return { input: input, dry: dry, conv: conv, wet: wet, wetLevel: wetLevel,
             comp: comp, make: make, lim: lim, out: out };
  }

  /* ============================================ 앱에 내장한 실제 악기 녹음

     VSCO 2 Community Edition (Versilian Studios) — CC0 1.0(퍼블릭 도메인).
     work/score-174/bake/bake_samples.py 로 어택·루프·음량·음정을 다듬어
     24kHz 16bit 모노 PCM → base64 로 넣었습니다. 네트워크 없이 첫 음부터
     진짜 악기 소리가 나고, 샘플이 없는 악기만 합성음으로 갑니다.
     AudioBuffer 는 그 악기가 처음 울릴 때 한 번만 만듭니다(1회 변환). */
  var SM = global.SCORE_SAMPLES || null;
  var SM_SR = SM ? (SM.sr || 24000) : 44100;
  var SM_SEEN = {}, SM_MADE = 0;
  /* 1.7.7 — 새 악기 중 내장 VSCO 녹음이 같은 계열인 것은 빌려 씁니다(음정은 playbackRate 로 맞춤) */
  var SM_ALIAS = { contrabass: 'bass', piccolo: 'flute', ehorn: 'oboe', bclarinet: 'clarinet', euphonium: 'trombone', tuba: 'trombone' };
  function smKey(inst) { return (SM && SM.inst && SM.inst[inst]) ? inst : (SM_ALIAS[inst] || inst); }
  function smHas(inst) { return !!(SM && SM.inst && SM.inst[smKey(inst)]); }

  function b64ToBytes(b64) {
    var bin;
    try { bin = global.atob(b64); } catch (e) { return null; }
    var n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function smBuffer(c, note) {
    if (note._buf) return note._buf;
    var bytes = note._ab || (note._ab = b64ToBytes(note.b));
    if (!bytes) return null;
    var n = bytes.length >> 1;
    if (!n) return null;
    var buf = c.createBuffer(1, n, SM_SR);
    var ch = buf.getChannelData(0);
    for (var i = 0, j = 0; i < n; i++, j += 2) {
      var v = (bytes[j] | (bytes[j + 1] << 8));
      if (v > 32767) v -= 65536;
      ch[i] = v / 32768;
    }
    note._buf = buf;
    note._ab = null;                  /* 원본 바이트는 놓아 줍니다 */
    note._d = buf.duration;
    SM_MADE++;
    return buf;
  }

  /* 악기 안에서 음높이·세기에 가장 가까운 샘플을 고릅니다 */
  function smPick(inst, midi, vel) {
    var entry = SM.inst[smKey(inst)];
    if (!entry) return null;
    var best = null, bs = 1e9, bl = null;
    for (var i = 0; i < entry.L.length; i++) {
      var L = entry.L[i], ns = L.n;
      var vpen = Math.abs(L.v - vel) / 30;
      for (var k = 0; k < ns.length; k++) {
        var nt = ns[k];
        var s = Math.abs(nt.m - midi) * 2 + vpen;
        if (s < bs) { bs = s; best = nt; bl = L; }
      }
    }
    return best;
  }

  /* 내장 샘플로 한 음을 울립니다. 없는 악기·너무 먼 음이면 false */
  function sampleVoice(c, dest, inst, midi, t, dur, peak, o) {
    o = o || {};
    if (!smHas(inst)) return false;
    var pick = smPick(inst, midi, o.vel || 96);
    if (!pick) return false;
    if (Math.abs(pick.m - midi) > 8) return false;
    var buf = smBuffer(c, pick);
    if (!buf) return false;
    var src = c.createBufferSource();
    src.buffer = buf;
    var rate = clamp(hz(midi) / (pick.hz || hz(pick.m)), 0.42, 2.6);
    src.playbackRate.value = rate;
    var kind = SM.inst[smKey(inst)].k;
    /* 1.7.10 — 실제 재생 길이(초)는 ‘버퍼 길이 ÷ 재생 속도’.
       예전에는 버퍼 길이를 그대로 써서, 낮은 음(rate<1)은 샘플 중간에서 잘리고
       높은 음(rate>1)은 이미 끝난 뒤까지 기다리다 덮었습니다. */
    var total = buf.duration / rate;
    var ls = (pick.ls || 0) / rate;
    var g = c.createGain();
    /* 주선율 — 살짝 앞으로: 존재감(3kHz)·공기감(7kHz)을 조금만 더
       (1.7.10: 2.6dB·2.0dB → 1.5dB·0.9dB 로 낮춰 날카로움을 덜었습니다) */
    if (o.lead && c.createBiquadFilter) {
      var pr = c.createBiquadFilter();
      pr.type = 'peaking'; pr.frequency.value = 2900; pr.Q.value = 0.9; pr.gain.value = 1.5;
      var ai = c.createBiquadFilter();
      ai.type = 'highshelf'; ai.frequency.value = 6500; ai.gain.value = 0.9;
      g.connect(pr); pr.connect(ai); ai.connect(dest);
    } else {
      g.connect(dest);
    }
    var level = peak * (o.lead ? 1.08 : 0.96);
    /* 1.7.11 — 짧은 음가 비례 엔벨로프: 지속음 악기의 16분음표 같은 짧은 음은
       어택 4~6ms, 릴리즈는 음가에 비례(8~32ms)해 음가 끝(t+D)에서 정확히 0으로 닫힙니다.
       앞 음 꼬리가 다음 음 어택을 덮지 않아 16분음표 연속이 또렷합니다. */
    var shortNote = kind === 'sus' && dur < 0.30 && !o.st;
    var atk;
    if (shortNote) atk = Math.min(0.006, Math.max(0.003, dur * 0.09));
    else atk = o.st ? 0.008 : (kind === 'sus' ? 0.016 : 0.010);   /* 1.7.10 — 8~16ms 부드러운 어택 */
    atk = Math.min(atk, Math.max(0.004, dur * 0.5));
    var end = t + Math.max(0.04, dur);
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(level, t + atk);
    /* 지속음은 남은 길이보다 길게 울릴 때 루프로 이어 붙입니다 */
    var looping = false;
    if (kind === 'sus' && ls > 0 && (end - t) > (total - ls) + 0.02) {
      try {
        src.loop = true;
        src.loopStart = pick.ls;
        src.loopEnd = Math.max(pick.ls + 0.08, buf.duration - 0.004);
        looping = true;
      } catch (e) {}
    }
    var stop, release;
    if (kind === 'sus') {
      release = o.st ? 0.05 : 0.14;
      /* 1.7.10 — 루프로 이어 붙인 긴 음은 샘플 길이에서 끊지 않고 적힌 길이만큼 끝까지 울립니다.
         (예전에는 stop 을 total+0.4초로 자르는 바람에 긴 지속음이 중간에 뚝 끊겼습니다) */
      stop = o.st ? Math.min(t + total, t + Math.max(0.06, dur * 1.04))
                  : (looping ? end + release : Math.min(end + release, t + total + 0.4));
    } else {
      /* 치거나 뜯는 악기(피아노·하프·마림바·팀파니) — 적힌 길이만큼 울리고
         꼬리를 남겨 자연스럽게 식힙니다. 예전처럼 샘플 끝(1.45초)까지 전부 울려
         겹치거나 반대로 중간에 뚝 끊기지 않습니다. */
      var tail = inst === 'harp' ? 0.70 : inst === 'timpani' ? 0.45 : inst === 'marimba' ? 0.16 :
                 inst === 'piano' ? clamp(0.10 + (84 - midi) * 0.012, 0.10, 0.55) : 0.30;
      var hold = o.st ? Math.max(0.05, dur * 0.6) : Math.max(0.08, dur);
      stop = Math.min(t + total - 0.01, t + hold + tail);
      release = Math.min(tail, 0.22);
    }
    if (shortNote) {
      var relS = clamp(dur * 0.16, 0.008, 0.032);
      var relT = Math.max(t + atk + 0.002, end - relS);
      stop = Math.max(relT + 0.004, end - 0.002);
      try { src.loop = false; } catch (e) {}
      g.gain.setValueAtTime(level, relT);
      if (!setCurve(g.gain, fadeOutArr(64, level), relT, Math.max(0.004, stop - relT))) {
        g.gain.linearRampToValueAtTime(FLOOR, stop);
      }
    } else {
      if (stop < t + atk + 0.012) stop = Math.min(t + total, t + atk + 0.014);
      g.gain.setValueAtTime(level, Math.max(t + atk, stop - release));
      g.gain.linearRampToValueAtTime(FLOOR, stop);
    }
    src.connect(g);
    src.start(t);
    try { src.stop(stop + 0.02); } catch (e) {}
    var reg = o.stop || function () {};
    reg(src, stop + 0.03);
    if (o.onSample) o.onSample();
    return true;
  }

  /* 드럼 — 내장 실제 타격음이 있으면 그것부터 */
  function sampleDrum(c, dest, midi, t, peak, o) {
    if (!smHas('drums')) return false;
    var entry = SM.inst.drums;
    var pick = null;
    for (var i = 0; i < entry.L[0].n.length; i++) {
      var nt = entry.L[0].n[i];
      if (nt.m === midi) { pick = nt; break; }
    }
    if (!pick) return false;
    var buf = smBuffer(c, pick);
    if (!buf) return false;
    var src = c.createBufferSource();
    src.buffer = buf;
    var g = c.createGain();
    g.gain.value = clamp(peak / 0.42, 0.12, 1.2) * 0.45;
    src.connect(g);
    g.connect(dest);
    src.start(t);
    (o && o.stop || function () {})(src, t + buf.duration + 0.05);
    if (o && o.onSample) o.onSample();
    return true;
  }

  /* ============================================ FluidR3_GM 사운드폰트 샘플

     FluidR3_GM by Frank Wen, per-note MP3 renderings by Benjamin Gleitzman
     (midi-js-soundfonts), Creative Commons Attribution 3.0 (CC BY 3.0).
     악기 파일은 고른 악기만 필요할 때 불러오고, 한 번 받은 파일은
     Cache Storage에 넣어 다음부터 오프라인에서도 쓰려고 합니다.
     불러오지 못했거나 아직 디코딩 전인 음은 기존 합성음으로 폴백합니다. */
  var SF_BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';
  var SF_MAP = {
    piano: 'acoustic_grand_piano', ep: 'electric_piano_1', organ: 'church_organ',
    harpsi: 'harpsichord', cguitar: 'acoustic_guitar_nylon', guitar: 'acoustic_guitar_steel',
    eguitar: 'electric_guitar_clean', bass: 'electric_bass_finger', ukulele: 'acoustic_guitar_nylon',
    harp: 'orchestral_harp',
    violin: 'violin', viola: 'viola', cello: 'cello', contrabass: 'contrabass',
    pad: 'string_ensemble_1', piccolo: 'piccolo', flute: 'flute', oboe: 'oboe', ehorn: 'english_horn',
    clarinet: 'clarinet', bclarinet: 'clarinet', bassoon: 'bassoon',
    ssax: 'soprano_sax', asax: 'alto_sax', tsax: 'tenor_sax', bsax: 'baritone_sax',
    trumpet: 'trumpet', horn: 'french_horn', trombone: 'trombone', euphonium: 'trombone', tuba: 'tuba',
    accordion: 'accordion', harmonica: 'harmonica', marimba: 'marimba', timpani: 'timpani'
  };
  var SF = {};                 /* soundfont name -> entry */
  var SF_STATE = { saxType: 'alto', categoryInst: null, writtenTranspose: 0 };
  var ENGINES = [];
  var previewCtx = null, previewDest = null;

  /* 색소폰 이조: 소프라노 Bb -2, 알토 Eb -9, 테너 Bb -14, 바리톤 Eb -21 */
  function saxTranspose(type) {
    return type === 'soprano' ? -2 : type === 'tenor' ? -14 :
      type === 'baritone' ? -21 : -9;
  }
  function soundfontName(inst, saxType) {
    if (inst === 'sax') {
      var t = saxType || SF_STATE.saxType;
      return t === 'soprano' ? 'soprano_sax' : t === 'tenor' ? 'tenor_sax' :
        t === 'baritone' ? 'baritone_sax' : 'alto_sax';
    }
    return SF_MAP[inst] || null;
  }
  function noteNameToMidi(name) {
    var m = /^([A-G])(#|b)?(-?\d+)$/.exec(name || '');
    if (!m) return null;
    var pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    if (m[2] === '#') pc += 1;
    if (m[2] === 'b') pc -= 1;
    return pc + (Number(m[3]) + 1) * 12;
  }
  function parseSoundfont(text) {
    var notes = {}, re = /"([A-G](?:#|b)?-?\d+)"\s*:\s*"data:audio\/(?:mp3|mpeg);base64,([^"]+)"/g, m;
    while ((m = re.exec(text))) {
      var midi = noteNameToMidi(m[1]);
      if (midi != null) notes[midi] = m[2];
    }
    return notes;
  }
  function fetchSoundfontText(url) {
    var cachePromise = Promise.resolve(null);
    try {
      if (global.caches && global.caches.open) {
        cachePromise = global.caches.open('akbo-soundfonts-v1').then(function (cache) {
          return cache.match(url).then(function (hit) {
            if (hit) return hit.text();
            return global.fetch(url).then(function (r) {
              if (!r.ok) throw new Error(url + ' ' + r.status);
              try { cache.put(url, r.clone()); } catch (e) {}
              return r.text();
            });
          });
        });
      }
    } catch (e) {}
    return cachePromise.then(function (text) {
      if (text) return text;
      return global.fetch(url).then(function (r) {
        if (!r.ok) throw new Error(url + ' ' + r.status);
        return r.text();
      });
    });
  }
  function base64ToArrayBuffer(b64) {
    var bin = global.atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  /* MP3 샘플 앞부분의 무음(인코더 지연 패딩)을 재 둡니다.
     이걸 건너뛰지 않으면 샘플 악기가 합성음 파트보다 늦게 울려
     이중주·합주에서 박자가 어긋나 들립니다. 어택이 느린 지속음
     악기는 원래 앞부분이 조용하므로 건너뛰는 양을 작게 제한합니다. */
  function analyzeOffset(entry, midi, buf) {
    if (!entry.offsets) entry.offsets = {};
    try {
      var ch = buf.getChannelData(0), sr = buf.sampleRate;
      var limit = Math.min(ch.length, Math.floor(sr * 0.25));
      var peak = 0, i, a;
      for (i = 0; i < limit; i++) { a = Math.abs(ch[i]); if (a > peak) peak = a; }
      var thr = Math.max(0.004, peak * 0.02);
      var idx = 0;
      while (idx < limit && Math.abs(ch[idx]) < thr) idx++;
      var off = Math.max(0, idx / sr - 0.001);   /* 어택을 깎지 않게 1ms 앞당김 */
      entry.offsets[midi] = Math.min(off, 0.12);
    } catch (e) { entry.offsets[midi] = 0; }
  }
  function decodeNote(entry, midi, c) {
    if (!entry || !entry.notes[midi] || !c) return Promise.resolve(null);
    if (entry.buffers[midi]) return Promise.resolve(entry.buffers[midi]);
    if (entry.decoding[midi]) return entry.decoding[midi];
    var ab;
    try { ab = base64ToArrayBuffer(entry.notes[midi]); }
    catch (e) { return Promise.resolve(null); }
    entry.decoding[midi] = new Promise(function (resolve) {
      var done = function (buf) {
        if (buf) { entry.buffers[midi] = buf; analyzeOffset(entry, midi, buf); }
        delete entry.decoding[midi];
        resolve(buf || null);
      };
      try {
        var p = c.decodeAudioData(ab, done, function () { done(null); });
        if (p && p.then) p.then(done, function () { done(null); });
      } catch (e) { done(null); }
    });
    return entry.decoding[midi];
  }
  function preloadRange(inst) {
    var info = S && S.INSTRUMENTS && S.INSTRUMENTS[inst];
    var range = info && info.range ? info.range.slice() : [36, 84];
    range[0] = Math.max(33, range[0]);
    range[1] = Math.min(96, range[1]);
    return range;
  }
  function loadSoundfont(inst, c, saxType) {
    var name = soundfontName(inst, saxType);
    if (!name || typeof global.fetch !== 'function') {
      return Promise.resolve({ inst: inst, name: name, status: 'synth', notes: 0, decoded: 0 });
    }
    var entry = SF[name];
    if (!entry) entry = SF[name] = { name: name, status: 'idle', notes: {}, buffers: {}, decoding: {}, offsets: {}, loading: null, error: '' };
    /* 이미 받아 둔 악기는 다시 내려받지 않습니다. 재생할 때마다 처음부터
       받으면 샘플 준비가 늦어져 파트 간 어긋남의 원인이 됩니다. */
    if (entry.status === 'ready') {
      return c ? decodeSelected(inst, c, saxType) : Promise.resolve(sampleStatus(inst, saxType));
    }
    if (entry.loading) {
      return entry.loading.then(function () { return c ? decodeSelected(inst, c, saxType) : sampleStatus(inst, saxType); });
    }
    entry.status = 'loading';
    entry.loading = fetchSoundfontText(SF_BASE + name + '-mp3.js').then(function (text) {
      entry.notes = parseSoundfont(text);
      if (!Object.keys(entry.notes).length) throw new Error('empty soundfont');
      entry.status = 'ready';
      entry.error = '';
      return sampleStatus(inst, saxType);
    }).catch(function (err) {
      entry.status = 'error';
      entry.error = String(err && err.message || err);
      return sampleStatus(inst, saxType);
    }).then(function (st) {
      entry.loading = null;
      return c && entry.status === 'ready' ? decodeSelected(inst, c, saxType) : st;
    });
    return entry.loading;
  }
  function decodeSelected(inst, c, saxType) {
    var name = soundfontName(inst, saxType), entry = name && SF[name];
    if (!entry || entry.status !== 'ready' || !c) return Promise.resolve(sampleStatus(inst, saxType));
    var range = preloadRange(inst), jobs = [];
    Object.keys(entry.notes).map(Number).sort(function (a, b) { return a - b; }).forEach(function (midi) {
      if (midi >= range[0] && midi <= range[1] && midi % 3 === 0) jobs.push(decodeNote(entry, midi, c));
    });
    return Promise.all(jobs).then(function () { return sampleStatus(inst, saxType); });
  }
  /* 곡에서 실제로 쓰는 음만 골라 디코딩합니다. 전 음역을 다 풀지 않아도
     재생 중 합성음으로 떨어지는 음이 없게 하는 것이 목적입니다. */
  function decodeNotes(inst, midis, c, saxType) {
    var name = soundfontName(inst, saxType), entry = name && SF[name];
    if (!entry || entry.status !== 'ready' || !c) return Promise.resolve(sampleStatus(inst, saxType));
    var jobs = [], seen = {};
    (midis || []).forEach(function (midi) {
      var src = nearestDataNote(entry, midi);
      if (src != null && !seen[src]) { seen[src] = true; jobs.push(decodeNote(entry, src, c)); }
    });
    return Promise.all(jobs).then(function () { return sampleStatus(inst, saxType); });
  }
  /* 필요한 샘플이 이미 다 준비됐는지 동기 확인 — 준비됐으면 기다리지 않고 바로 재생 */
  function samplesReadySync(need) {
    return need.every(function (n) {
      var name = soundfontName(n.inst, n.saxType), entry = name && SF[name];
      if (!entry || entry.status !== 'ready') return false;
      return n.midis.every(function (midi) {
        var f = nearestDecoded(entry, midi);
        return !!f && f.distance <= 3;
      });
    });
  }
  function preloadSamples(need, c) {
    return Promise.all(need.map(function (n) {
      return loadSoundfont(n.inst, c, n.saxType).then(function () { return decodeNotes(n.inst, n.midis, c, n.saxType); });
    })).then(function () {}, function () {});
  }
  function sampleStatus(inst, saxType) {
    var name = soundfontName(inst, saxType), entry = name && SF[name];
    return {
      inst: inst, name: name,
      status: !name ? 'synth' : (entry ? entry.status : 'idle'),
      notes: entry ? Object.keys(entry.notes).length : 0,
      decoded: entry ? Object.keys(entry.buffers).length : 0,
      error: entry ? entry.error : '',
      saxType: saxType || SF_STATE.saxType,
      categoryInst: SF_STATE.categoryInst,
      writtenTranspose: SF_STATE.writtenTranspose
    };
  }
  function nearestDecoded(entry, midi) {
    if (entry.buffers[midi]) {
      return { midi: midi, buffer: entry.buffers[midi], distance: 0,
        offset: (entry.offsets && entry.offsets[midi]) || 0 };
    }
    var best = null, bestD = 999;
    Object.keys(entry.buffers).forEach(function (k) {
      var src = Number(k), d = Math.abs(src - midi);
      if (d < bestD) { bestD = d; best = src; }
    });
    return best == null ? null : { midi: best, buffer: entry.buffers[best], distance: bestD,
      offset: (entry.offsets && entry.offsets[best]) || 0 };
  }
  function nearestDataNote(entry, midi) {
    var best = null, bestD = 999;
    Object.keys(entry.notes).forEach(function (k) {
      var src = Number(k), d = Math.abs(src - midi);
      if (d < bestD) { bestD = d; best = src; }
    });
    return best;
  }
  /* 악기별 톤 보정 — 같은 출력(dest)에 같은 악기가 반복될 때 필터를 재사용합니다.
     음마다 필터를 새로 만들면 파트가 많을 때 메인 스레드가 밀려 박자가 흔들립니다. */
  var EQ_CACHE = typeof WeakMap === 'function' ? new WeakMap() : null;
  var INST_EQ = {
    piano:    { hp: 45, pres: [3000, 1.6], air: 1.2 },
    ep:       { hp: 60, pres: [3400, 1.4], air: 1.0 },
    organ:    { hp: 40, pres: [2600, 0.8], air: 0.4 },
    harpsi:   { hp: 70, pres: [4200, 1.2], air: 1.4 },
    cguitar:  { hp: 70, body: [200, 2.0], pres: [3200, 3.0], air: 1.0 },
    guitar:   { hp: 65, body: [180, 2.2], pres: [3400, 3.4], air: 1.2 },
    eguitar:  { hp: 75, pres: [3600, 2.0], air: 0.8 },
    bass:     { hp: 34, body: [110, 2.2], pres: [2400, 1.4], air: 0.3 },
    ukulele:  { hp: 110, body: [260, 1.8], pres: [3600, 2.8], air: 1.4 },
    harp:     { hp: 55, pres: [3800, 1.6], air: 1.6 },
    violin:   { hp: 120, pres: [3800, 2.2], air: 1.4 },
    viola:    { hp: 100, pres: [3200, 1.8], air: 1.0 },
    cello:    { hp: 55, body: [160, 1.8], pres: [2800, 1.6], air: 0.8 },
    contrabass: { hp: 30, body: [95, 2.4], pres: [2000, 1.2], air: 0.1 },
    pad:      { hp: 70, pres: [3000, 1.0], air: 1.2 },
    piccolo:  { hp: 260, pres: [4600, 1.6], air: 1.8 },
    flute:    { hp: 180, pres: [4200, 1.8], air: 1.8 },
    oboe:     { hp: 150, pres: [3400, 1.6], air: 1.0 },
    ehorn:    { hp: 130, pres: [3000, 1.4], air: 0.8 },
    clarinet: { hp: 110, pres: [3000, 1.4], air: 0.8 },
    bclarinet:{ hp: 60, body: [220, 1.4], pres: [2400, 1.2], air: 0.4 },
    bassoon:  { hp: 45, body: [200, 1.8], pres: [2200, 1.4], air: 0.4 },
    ssax:     { hp: 110, pres: [3400, 2.2], air: 1.2 },
    asax:     { hp: 85, body: [220, 1.2], pres: [3300, 2.4], air: 1.2 },
    tsax:     { hp: 60, body: [180, 1.4], pres: [2800, 2.2], air: 1.0 },
    bsax:     { hp: 40, body: [140, 1.6], pres: [2400, 2.0], air: 0.6 },
    trumpet:  { hp: 110, pres: [3600, 2.2], air: 1.2 },
    horn:     { hp: 70, pres: [2600, 1.2], air: 0.6 },
    trombone: { hp: 60, body: [180, 1.4], pres: [3000, 1.8], air: 0.8 },
    euphonium:{ hp: 52, body: [170, 1.6], pres: [2600, 1.4], air: 0.5 },
    tuba:     { hp: 30, body: [110, 2.0], pres: [1800, 1.0], air: 0.1 },
    accordion:{ hp: 80, body: [220, 1.4], pres: [3000, 1.4], air: 0.8 },
    harmonica:{ hp: 200, pres: [3800, 2.0], air: 1.4 },
    marimba:  { hp: 90, pres: [4000, 1.4], air: 1.2 },
    timpani:  { hp: 35, body: [90, 2.0], pres: [2200, 0.8], air: 0.0 }
  };
  function instEQ(c, dest, inst) {
    var spec = INST_EQ[inst];
    if (!spec || !c.createBiquadFilter || !EQ_CACHE) return dest;
    var byInst = EQ_CACHE.get(dest);
    if (!byInst) { byInst = {}; EQ_CACHE.set(dest, byInst); }
    if (byInst[inst]) return byInst[inst];
    var head = c.createGain();
    var node = head;
    if (spec.hp) {
      var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = spec.hp; hp.Q.value = 0.5;
      node.connect(hp); node = hp;
    }
    if (spec.body) {
      var bd = c.createBiquadFilter(); bd.type = 'peaking';
      bd.frequency.value = spec.body[0]; bd.Q.value = 0.9; bd.gain.value = spec.body[1];
      node.connect(bd); node = bd;
    }
    if (spec.pres) {
      var pr = c.createBiquadFilter(); pr.type = 'peaking';
      pr.frequency.value = spec.pres[0]; pr.Q.value = 0.8; pr.gain.value = spec.pres[1];
      node.connect(pr); node = pr;
    }
    if (spec.air) {
      var ai = c.createBiquadFilter(); ai.type = 'highshelf';
      ai.frequency.value = 8500; ai.gain.value = spec.air;
      node.connect(ai); node = ai;
    }
    node.connect(dest);
    byInst[inst] = head;
    return head;
  }
  /* 지속음 루프 지점을 파형이 0을 지나는 곳으로 맞춰 루프 클릭(틱 소리)을 없앱니다 */
  function zeroCross(buf, atSec, dir) {
    try {
      var ch = buf.getChannelData(0), sr = buf.sampleRate;
      var i = Math.max(1, Math.min(ch.length - 2, Math.round(atSec * sr)));
      var lim = Math.min(ch.length - 2, i + Math.round(sr * 0.02));
      var lo = Math.max(1, i - Math.round(sr * 0.02));
      if (dir > 0) { while (i < lim && !(ch[i - 1] <= 0 && ch[i] > 0)) i++; }
      else { while (i > lo && !(ch[i - 1] <= 0 && ch[i] > 0)) i--; }
      return i / sr;
    } catch (e) { return atSec; }
  }
  function soundfontVoice(c, dest, inst, midi, t, dur, peak, o) {
    o = o || {};
    var name = soundfontName(inst, o.saxType);
    if (!name) return false;
    var entry = SF[name];
    if (!entry || entry.status === 'idle' || entry.status === 'error') {
      loadSoundfont(inst, c, o.saxType);
      return false;
    }
    if (entry.status !== 'ready') return false;
    var found = nearestDecoded(entry, midi);
    if (!found || found.distance > 3) {
      /* 재생 예약 도중에는 디코딩을 시작하지 않습니다. atob·디코딩 준비가
         메인 스레드를 막으면 박자가 빨라졌다 느려졌다 합니다.
         필요한 음은 재생 전 프리로드에서 이미 준비합니다. */
      if (!found) return false;
    }
    var src = c.createBufferSource();
    src.buffer = found.buffer;
    var rate = Math.pow(2, (midi - found.midi) / 12);
    src.playbackRate.value = clamp(rate, 0.5, 2.0);
    var sustain = !!(SUSTAIN[inst] || inst === 'organ');
    /* 샘플 앞 무음을 건너뛰어 예약한 박자에 바로 소리가 나게 합니다.
       지속음 악기는 어택이 느리므로 인코더 지연분만 건너뜁니다. */
    var offset = Math.min(found.offset || 0, sustain ? 0.03 : 0.12);
    if (offset >= found.buffer.duration - 0.05) offset = 0;
    if (sustain && dur > 1.15 && found.buffer.duration > 1.45) {
      try {
        src.loop = true;
        src.loopStart = zeroCross(found.buffer,
          offset + Math.min(0.32, found.buffer.duration * 0.22), 1);
        src.loopEnd = Math.max(src.loopStart + 0.25,
          zeroCross(found.buffer,
            Math.min(found.buffer.duration - 0.12, offset + 2.15), -1));
      } catch (e) {}
    }
    var g = c.createGain();
    /* 1.7.10 — 어택을 8~20ms 로 다듬습니다(예전 35ms 지속음·8ms 치는음 유지, 비브라토 전 어택 부드럽게) */
    var attack = sustain ? 0.020 : 0.008;
    var release = sustain ? 0.20 : 0.14;
    var level = peak * (inst === 'guitar' ? 1.32 : inst === 'piano' ? 1.12 : 1.02);
    /* 기타·하프처럼 뜯는 악기는 음 길이에서 뚝 끊지 않고 자연히 울리게 둡니다.
       짧은 음마다 샘플을 잘라 버리면 소리가 얇고 한심하게 들립니다.
       1.7.10 — 피아노·일렉피아노 같은 건반도 적힌 길이 + 꼬리를 남기는 형태로 다듬어
       ‘너무 길게 겹침’과 ‘뚝 끊김’을 함께 줄입니다. */
    var ring = inst === 'guitar' ? clamp(2.3 - (midi - 40) * 0.022, 1.15, 2.5) :
      inst === 'harp' ? 1.8 : inst === 'harpsi' ? 1.1 : 0;
    var tail = sustain || ring ? 0 :
      inst === 'piano' ? clamp(0.10 + (84 - midi) * 0.012, 0.10, 0.50) :
      inst === 'ep' ? 0.45 : inst === 'bass' ? 0.22 : 0.28;
    var end = t + Math.max(dur, 0.08, ring) + release + tail;
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    if (ring) {
      g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, level * 0.32),
        t + Math.min(end - release, attack + Math.max(dur, 0.35)));
      g.gain.exponentialRampToValueAtTime(FLOOR, end);
    } else if (tail) {
      /* 적힌 길이까지 유지 → 자연스러운 꼬리로 식힘 */
      g.gain.setValueAtTime(level, Math.max(t + attack, t + Math.max(dur, 0.06)));
      g.gain.exponentialRampToValueAtTime(FLOOR, end);
    } else {
      g.gain.setValueAtTime(level, Math.max(t + attack, end - release));
      g.gain.exponentialRampToValueAtTime(FLOOR, end);
    }
    /* 세게 칠수록 밝아지는 저역 통과 — 벨로시티가 음량만이 아니라 음색에 닿게
       (1.7.10: 컷오프 최고음역 12.4kHz → 8kHz 로 낮쳐 고역 날카로움 완화) */
    var velN = clamp((o.vel || 88) / 127, 0.15, 1);
    if (c.createBiquadFilter && !sustain) {
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.45;
      lp.frequency.value = 1900 + 6100 * velN * velN;
      src.connect(lp); lp.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(instEQ(c, dest, inst));
    try { src.start(t, offset); } catch (e) { return false; }
    try { src.stop(end + 0.03); } catch (e) {}
    if (o && o.stop) o.stop(src, end + 0.03);
    if (o && o.onSample) o.onSample(midi, name);
    return true;
  }
  function loadGuitarSamples(c) {
    return loadSoundfont('guitar', c).then(function (st) { return st.decoded || 0; });
  }
  function setSaxType(type, c) {
    SF_STATE.saxType = ['soprano','alto','tenor','baritone'].indexOf(type) >= 0 ? type : 'alto';
    if (SF_STATE.categoryInst === 'sax') SF_STATE.writtenTranspose = saxTranspose(SF_STATE.saxType);
    ENGINES.forEach(function (E) {
      E.saxType = SF_STATE.saxType;
      if (E.categoryInst === 'sax') E.writtenTranspose = SF_STATE.writtenTranspose;
    });
    return loadSoundfont('sax', c || (ENGINES[0] && ENGINES[0].ctx), SF_STATE.saxType);
  }
  function setCategoryInstrument(inst, opts) {
    opts = opts || {};
    if (opts.saxType) SF_STATE.saxType = ['soprano','alto','tenor','baritone'].indexOf(opts.saxType) >= 0 ? opts.saxType : 'alto';
    SF_STATE.categoryInst = inst && inst !== 'auto' && inst !== 'original' ? inst : null;
    SF_STATE.writtenTranspose = SF_STATE.categoryInst === 'sax'
      ? (opts.writtenTranspose != null ? opts.writtenTranspose : saxTranspose(SF_STATE.saxType)) : 0;
    ENGINES.forEach(function (E) {
      E.categoryInst = SF_STATE.categoryInst;
      E.saxType = SF_STATE.saxType;
      E.writtenTranspose = SF_STATE.writtenTranspose;
    });
    if (SF_STATE.categoryInst && opts.preload !== false) {
      var c = opts.ctx || (ENGINES.filter(function (E) { return E.ctx; })[0] || {}).ctx;
      return loadSoundfont(SF_STATE.categoryInst, c);
    }
    if (SF_STATE.categoryInst) return Promise.resolve(sampleStatus(SF_STATE.categoryInst));
    return Promise.resolve(sampleStatus(null));
  }
  function previewInstrument(inst, opts) {
    opts = opts || {};
    if (opts.saxType) SF_STATE.saxType = ['soprano','alto','tenor','baritone'].indexOf(opts.saxType) >= 0 ? opts.saxType : 'alto';
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return Promise.resolve(sampleStatus(inst));
    if (!previewCtx) {
      previewCtx = new AC();
      previewDest = previewCtx.createGain();
      previewDest.gain.value = 0.9;
      previewDest.connect(previewCtx.destination);
    }
    if (previewCtx.state === 'suspended') previewCtx.resume();
    return loadSoundfont(inst, previewCtx).then(function (st) {
      var base = inst === 'bass' || inst === 'cello' || inst === 'contrabass' || inst === 'tuba' || inst === 'euphonium' || inst === 'bsax' ? 48 : 60;
      var shift = inst === 'sax' ? saxTranspose(SF_STATE.saxType) : 0;
      [0, 4, 7, 12].forEach(function (step, i) {
        voice(previewCtx, previewDest, inst, base + step + shift,
          previewCtx.currentTime + 0.05 + i * 0.34, 0.52, 92, {});
      });
      return st;
    });
  }

  /* ==================================================== 악기 하나 그리기 */

  /* 지속음(현·관·금관) — 활·숨의 어택, 0.35초 뒤 지연 비브라토, 자연스러운 스웰 */
  function sustainTone(c, dest, f, t, dur, peak, vv, o, reg, spec) {
    var leg = !!o.legato;
    var g = c.createGain();
    var head = g;
    if (spec.shaper) {
      var sh = shaper(c, spec.shaper);
      g.connect(sh);
      head = sh;
    }
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = spec.q != null ? spec.q : 0.8;
    var cut0 = clamp(f * (spec.cutMul || 6), 260, spec.cutMax || 5000);
    var cut1 = clamp(f * (spec.cutEndMul || spec.cutMul || 6), 220, spec.cutMax || 5000);
    lp.frequency.setValueAtTime(cut0, t);
    if (Math.abs(cut1 - cut0) > 4) {
      lp.frequency.exponentialRampToValueAtTime(Math.max(200, cut1), t + Math.max(0.25, Math.min(1.5, dur + 0.25)));
    }
    if (spec.formant) {
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(f * spec.formant, 300, spec.formantMax || 2600);
      bp.Q.value = spec.formantQ || 1.8;
      var bpg = c.createGain();
      bpg.gain.value = spec.formantAmt != null ? spec.formantAmt : 0.5;
      head.connect(bp); bp.connect(bpg); bpg.connect(lp);
    }
    head.connect(lp);
    lp.connect(dest);

    var oscs = [];
    var mixg = c.createGain();
    mixg.gain.value = 0.9;
    mixg.connect(g);
    (spec.osc || [[1, 0.6, 'sawtooth']]).forEach(function (os) {
      var oo = osc(c, os[2] || 'sawtooth', f * os[0], os[1], mixg);
      oo.detune.value = (os[3] || 0);
      oscs.push(oo);
    });

    /* 비브라토 — 처음엔 곧게, 0.35초쯤부터 서서히 깊어짐 */
    if (spec.vib) {
      var lo = c.createOscillator(), lg = c.createGain();
      lo.type = 'sine';
      lo.frequency.value = spec.vib;
      var depth = f * (spec.vibCents || 10) / 1200;
      var d0 = leg ? 0.03 : 0.18, d1 = leg ? 0.2 : 0.46;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(depth * 0.25, t + d0);
      lg.gain.linearRampToValueAtTime(depth, t + d1);
      lo.connect(lg);
      oscs.forEach(function (oo) { lg.connect(oo.frequency); });
      lo.start(t);
      reg(lo, t + dur + 0.8);
    }

    /* 활이 닿는 소리 / 숨소리 (경량 모드에서는 생략) */
    if (spec.breath && !o.eco) {
      var n = c.createBufferSource();
      n.buffer = noise(c, 1.0);
      var nf = c.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = spec.breathF || 2400;
      nf.Q.value = 0.8;
      var ng = c.createGain();
      ng.gain.setValueAtTime(FLOOR, t);
      ng.gain.linearRampToValueAtTime(peak * spec.breath, t + Math.min(0.12, Math.max(0.02, dur * 0.5)));
      ng.gain.exponentialRampToValueAtTime(FLOOR, t + Math.min(dur + 0.1, 0.7));
      n.connect(nf); nf.connect(ng); ng.connect(dest);
      n.loop = true;
      n.start(t);
      reg(n, t + Math.min(dur + 0.1, 0.72));
    }

    var a = (spec.attack || 0.08) * (leg ? 0.55 : 1);
    var rel = (spec.release || 0.18) * (leg ? 0.5 : 1);
    var sus = Math.max(a + 0.1, dur);
    g.gain.setValueAtTime(FLOOR, t);
    if (sus > a + 0.14) {
      g.gain.linearRampToValueAtTime(peak * (leg ? 0.88 : 0.78), t + a);
      g.gain.linearRampToValueAtTime(peak, t + a + 0.12);
      g.gain.setValueAtTime(peak, t + sus);
      g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + rel);
    } else {
      g.gain.linearRampToValueAtTime(peak, t + Math.min(a, sus * 0.6));
      g.gain.setValueAtTime(peak, t + sus);
      g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + rel);
    }
    var end = t + sus + rel + 0.06;
    oscs.forEach(function (oo) { oo.start(t); reg(oo, end); });
    return end;
  }

  /* 통기타 바디 울림 + 프레즌스 — 폰 스피커에서도 또렷하게 */
  function connectGuitarEQ(c, g, dest) {
    if (!c.createBiquadFilter) { g.connect(dest); return; }
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 65;
    var body = c.createBiquadFilter(); body.type = 'peaking';
    body.frequency.value = 180; body.Q.value = 0.9; body.gain.value = 2.2;
    var pres = c.createBiquadFilter(); pres.type = 'peaking';
    pres.frequency.value = 3400; pres.Q.value = 0.8; pres.gain.value = 3.6;
    g.connect(hp); hp.connect(body); body.connect(pres); pres.connect(dest);
  }

  /* 기타 합성 폴백 — Karplus-Strong 현 모델.
     오실레이터 뜯기 소리는 장난감처럼 들려서, 실제 현처럼 잡음 버스트가
     현 길이를 돌며 고역부터 죽는 방식으로 만듭니다. 음마다 한 번만 계산해 캐시. */
  function ksBuffer(c, midi) {
    var cache = c.__ksGuitar || (c.__ksGuitar = {});
    if (cache[midi]) return cache[midi];
    var sr = c.sampleRate || 44100;
    var f = hz(midi);
    var N = Math.max(2, Math.round(sr / f));
    var secs = clamp(3.0 - (midi - 40) * 0.025, 1.6, 3.0);
    var len = Math.round(sr * secs);
    var buf = c.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var seed = 0x67d3 + midi * 7919;
    var prev = 0;
    for (var i = 0; i < N; i++) {
      var n = rnd(seed + i * 2654435761) * 2 - 1;
      prev = prev + 0.55 * (n - prev);          /* 피크가 현을 치는 둥근 어택 */
      d[i] = prev;
    }
    /* 감쇠: 낮은 현은 오래, 높은 현은 짧게. 고역이 먼저 죽습니다. */
    var damp = clamp(0.9985 - (midi - 40) * 0.00035, 0.982, 0.9985);
    for (var j = N; j < len; j++) {
      d[j] = damp * 0.5 * (d[j - N] + d[j - N + 1 < len ? j - N + 1 : j - N]);
    }
    var peak = 0;
    for (var k = 0; k < len; k++) peak = Math.max(peak, Math.abs(d[k]));
    var norm = peak > 0 ? 0.92 / peak : 1;
    var fade = Math.round(sr * 0.08);
    for (var m = 0; m < len; m++) {
      var g = norm;
      if (m > len - fade) g *= (len - m) / fade;
      d[m] *= g;
    }
    cache[midi] = buf;
    return buf;
  }
  function guitarSynth(c, dest, midi, t, dur, peak, o, reg) {
    var src = c.createBufferSource();
    src.buffer = ksBuffer(c, midi);
    var g = c.createGain();
    var level = peak * 1.3;
    var end = t + Math.min(src.buffer.duration, Math.max(dur + 0.9, 1.5));
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, level * 0.3),
      t + Math.min(end - 0.25, Math.max(dur, 0.45)));
    g.gain.exponentialRampToValueAtTime(FLOOR, end);
    src.connect(g);
    connectGuitarEQ(c, g, dest);
    src.start(t);
    try { src.stop(end + 0.03); } catch (e) {}
    reg(src, end + 0.03);
    return end;
  }

  /* 뜯는 소리(하프·하프시코드·마림바·베이스) */
  function pluck(c, dest, f, t, dur, peak, vv, o, reg, spec) {
    var leg = !!o.legato;
    var g = c.createGain();
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = spec.q != null ? spec.q : 0.7;
    var cut0 = clamp(f * (spec.cutMul || 8), 300, spec.cutMax || 12000);
    var cut1 = clamp(f * (spec.cutEndMul || 1.6), 220, spec.cutMax || 12000);
    lp.frequency.setValueAtTime(cut0, t);
    if (Math.abs(cut1 - cut0) > 4) {
      lp.frequency.exponentialRampToValueAtTime(Math.max(200, cut1), t + Math.max(0.12, Math.min(dur + 0.5, spec.cutTime || 0.6)));
    }
    g.connect(lp); lp.connect(dest);

    var oscs = [];
    (spec.osc || [[1, 0.8, 'triangle']]).forEach(function (os) {
      var oo = osc(c, os[2] || 'triangle', f * os[0], os[1], g);
      oscs.push(oo);
    });

    /* 손톱·피크가 현에 닿는 어택 (경량 모드에서는 생략) */
    var n = null;
    if (!o.eco) {
      n = c.createBufferSource();
      n.buffer = noise(c, 0.06);
      var nf = c.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = clamp(f * (spec.noiseF || 3), 700, 6500);
      nf.Q.value = 1.1;
      var ng = c.createGain();
      ng.gain.setValueAtTime(peak * (spec.noise || 0.4), t);
      ng.gain.exponentialRampToValueAtTime(FLOOR, t + (spec.noiseT || 0.05));
      n.connect(nf); nf.connect(ng); ng.connect(dest);
    }

    var a = 0.008;                 /* 1.7.10 — 어택 4ms → 8ms (딱딱하게 튀지 않게) */
    var sus = Math.max(a + 0.05, dur + (leg ? 0.05 : 0));
    var decay = Math.max(sus + 0.06, Math.min((spec.decay || 1.4) + dur * 0.55, 4.2));
    var rel = leg ? 0.1 : (spec.release || 0.3);
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.4), t + Math.min(decay, sus + 0.4));
    g.gain.exponentialRampToValueAtTime(FLOOR, t + decay + rel);
    var end = t + decay + rel + 0.06;
    oscs.forEach(function (oo) { oo.start(t); reg(oo, end); });
    if (n) { n.start(t); reg(n, end); }
    return end;
  }

  /* 피아노 — 배음마다 감쇠가 달라 실제 피아노처럼, 따뜻한 해머 어택 */
  function piano(c, dest, f, t, dur, peak, vv, o, reg) {
    var bright = 0.42 + 0.58 * (vv / 127);
    var bus = c.createGain();
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.35;
    lp.frequency.setValueAtTime(Math.min(12000, f * (6 + 9 * bright)), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.7), t + Math.max(0.7, Math.min(dur + 1.2, 3.1)));
    bus.connect(lp); lp.connect(dest);

    var sus = Math.max(0.12, dur);
    var a = o.legato ? 0.004 : 0.006;
    /* 경량 모드(화음이 많이 겹칠 때) — 배음 7개·제2현·해머 잡음을 줄입니다 */
    var eco = !!o.eco;
    var partials = eco ? [1, 2, 3, 5] : [1, 2, 3, 4, 5, 6, 8];
    var amps = eco ? [0.52, 0.24, 0.12, 0.05] : [0.50, 0.26, 0.14, 0.085, 0.055, 0.035, 0.02];
    var nodes = [];
    for (var i = 0; i < partials.length; i++) {
      var hn = partials[i];
      var fr = f * hn * (1 + 0.00042 * hn * hn);      /* 현의 살짝 어긋난 배음 */
      if (fr > 15000) break;
      var amp = amps[i] * (hn === 1 ? 1 : bright);
      var decayT = sus + Math.max(0.14, (3.4 / hn) * (1.25 - bright * 0.35));
      var g = c.createGain();
      g.gain.setValueAtTime(FLOOR, t);
      g.gain.linearRampToValueAtTime(peak * amp, t + a);
      g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * amp * 0.12), t + Math.max(a + 0.05, decayT * 0.55));
      g.gain.exponentialRampToValueAtTime(FLOOR, t + decayT + (o.legato ? 0.1 : 0.26));
      var oo = c.createOscillator();
      oo.type = 'sine';
      oo.frequency.value = fr;
      oo.connect(g); g.connect(bus);
      nodes.push({ o: oo, end: t + decayT + 0.32 });
    }

    /* 같은 음의 두 번째 현 — 아주 살짝 어긋나 울림이 두터워집니다 */
    var nodes2 = [];
    if (!eco) {
      var o2 = c.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = f * 1.0007;
      var g2 = c.createGain();
      g2.gain.setValueAtTime(FLOOR, t);
      g2.gain.linearRampToValueAtTime(peak * 0.18, t + a);
      g2.gain.exponentialRampToValueAtTime(FLOOR, t + Math.max(0.6, sus + 0.7));
      o2.connect(g2); g2.connect(bus);
      nodes2.push({ o: o2, end: t + Math.max(0.7, sus + 0.8) });
    }

    /* 펠트 해머가 현에 닿는 소리 */
    var n = null;
    if (!eco) {
      n = c.createBufferSource();
      n.buffer = noise(c, 0.06);
      var nf = c.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = clamp(f * 3.2, 900, 5200);
      nf.Q.value = 0.9;
      var ng = c.createGain();
      ng.gain.setValueAtTime(peak * 0.14 * bright, t);
      ng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.045);
      n.connect(nf); nf.connect(ng); ng.connect(dest);
    }

    nodes.forEach(function (x) { x.o.start(t); reg(x.o, x.end); });
    nodes2.forEach(function (x) { x.o.start(t); reg(x.o, x.end); });
    if (n) { n.start(t); reg(n, t + 0.07); }
  }

  /* 일렉트릭 피아노 — 금속 막대를 때리는 FM, 부드러운 어택 */
  function ep(c, dest, f, t, dur, peak, vv, o, reg) {
    var g = c.createGain();
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(8200, f * 9); lp.Q.value = 0.4;
    g.connect(lp); lp.connect(dest);
    var car = osc(c, 'sine', f, null, null);
    var mod = osc(c, 'sine', f * 3.51, null, null);
    var mg = c.createGain();
    mg.gain.setValueAtTime(f * 1.5, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.04, t + Math.min(0.8, dur + 0.3));
    mod.connect(mg); mg.connect(car.frequency);
    car.connect(g);
    var tine = osc(c, 'sine', f * 2.004, 0.15, g);
    var a = 0.008;                 /* 1.7.10 — 어택 5ms → 8ms */
    var sus = Math.max(a + 0.1, dur);
    var rel = 0.3;
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.5), t + Math.min(sus - 0.01, a + 0.35));
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.3), t + sus);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + rel);
    var end = t + sus + rel + 0.06;
    [car, mod, tine].forEach(function (x) { x.start(t); reg(x, end); });
  }

  /* 오르간 — 1·2·3·4배음 드로우바, 매끄러운 지속 */
  function organ(c, dest, f, t, dur, peak, vv, o, reg) {
    var g = c.createGain();
    g.connect(dest);
    var oscs = [];
    [[1, 0.5], [2, 0.3], [3, 0.16], [4, 0.09]].forEach(function (p) {
      oscs.push(osc(c, 'sine', f * p[0], p[1], g));
    });
    var a = Math.min(0.09, Math.max(0.02, dur * 0.2));
    var sus = Math.max(a + 0.08, dur);
    var rel = 0.2;
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak * 0.97, t + sus);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + rel);
    var end = t + sus + rel + 0.05;
    oscs.forEach(function (oo) { oo.start(t); reg(oo, end); });
  }

  /* 전기기타 — 픽업의 사각파 + 살짝 걸린 왜곡 + 밝은 어택 */
  function eguitar(c, dest, f, t, dur, peak, vv, o, reg) {
    var g = c.createGain();
    var mixg = c.createGain(); mixg.gain.value = 0.9; mixg.connect(g);
    var a1 = osc(c, 'sawtooth', f, 0.5, mixg);
    var a2 = osc(c, 'square', f * 1.002, 0.3, mixg);
    var dist = shaper(c, 2.4);
    g.connect(dist);
    var lpe = c.createBiquadFilter();
    lpe.type = 'lowpass';
    lpe.frequency.setValueAtTime(Math.min(6800, f * 8), t);
    lpe.frequency.exponentialRampToValueAtTime(Math.max(420, f * 2.2), t + Math.min(1.3, dur + 0.3));
    lpe.Q.value = 0.7;
    dist.connect(lpe); lpe.connect(dest);

    var n = null;
    if (!o.eco) {
      n = c.createBufferSource();
      n.buffer = noise(c, 0.04);
      var nf = c.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = clamp(f * 4, 900, 5000); nf.Q.value = 1.4;
      var ng = c.createGain();
      ng.gain.setValueAtTime(peak * 0.3, t);
      ng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.04);
      n.connect(nf); nf.connect(ng); ng.connect(dist);
    }

    var a = 0.008;                 /* 1.7.10 — 어택 4ms → 8ms */
    var sus = Math.max(a + 0.06, dur);
    var decay = Math.max(sus + 0.05, Math.min(dur * 0.95 + 0.3, 2.6));
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.5), t + Math.min(decay, sus + 0.2));
    g.gain.exponentialRampToValueAtTime(FLOOR, t + decay + 0.22);
    var end = t + decay + 0.3;
    [a1, a2].forEach(function (x) { x.start(t); reg(x, end); });
    if (n) { n.start(t); reg(n, end); }
  }

  /* 베이스 — 둥근 저역, 살짝 늘어진 어택 */
  function bass(c, dest, f, t, dur, peak, vv, o, reg) {
    var g = c.createGain();
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 880; lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(Math.min(1400, f * 8), t);
    lp.frequency.exponentialRampToValueAtTime(420, t + Math.min(0.5, dur + 0.1));
    g.connect(lp); lp.connect(dest);
    var o1 = osc(c, 'triangle', f, 0.72, g);
    var o2 = osc(c, 'sine', f / 2, 0.34, g);
    var a = 0.012;
    var sus = Math.max(a + 0.08, dur);
    var rel = 0.14;
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.5), t + sus);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + rel);
    var end = t + sus + rel + 0.05;
    [o1, o2].forEach(function (x) { x.start(t); reg(x, end); });
  }

  /* 팀파니 */
  function timpani(c, dest, f, t, dur, peak, vv, o, reg) {
    var g = c.createGain();
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620;
    g.connect(lp); lp.connect(dest);
    var o1 = c.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(f * 1.06, t);
    o1.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    o1.connect(g);
    var n = c.createBufferSource();
    n.buffer = noise(c, 0.16);
    var nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 1100;
    var ng = c.createGain();
    ng.gain.setValueAtTime(peak * 0.32, t);
    ng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.16);
    n.connect(nf); nf.connect(ng); ng.connect(g);
    var sus = Math.max(0.1, dur);
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak * 0.4), t + sus);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + Math.min(2.2, sus + Math.max(0.6, dur)));
    var end = t + Math.min(2.4, sus + 1.0);
    o1.start(t); n.start(t);
    reg(o1, end); reg(n, end);
  }

  /* 드럼 — 킥·스네어·하이햇 */
  function drum(c, dest, midi, t, peak, reg) {
    if (midi === 35 || midi === 36) {
      var k = c.createOscillator(), kg = c.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(155, t);
      k.frequency.exponentialRampToValueAtTime(45, t + 0.17);
      kg.gain.setValueAtTime(peak, t);
      kg.gain.exponentialRampToValueAtTime(FLOOR, t + 0.32);
      k.connect(kg); kg.connect(dest);
      k.start(t); reg(k, t + 0.36);
      var kn = c.createBufferSource();
      kn.buffer = noise(c, 0.02);
      var knf = c.createBiquadFilter(); knf.type = 'lowpass'; knf.frequency.value = 2400;
      var kng = c.createGain();
      kng.gain.setValueAtTime(peak * 0.25, t);
      kng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.02);
      kn.connect(knf); knf.connect(kng); kng.connect(dest);
      kn.start(t); reg(kn, t + 0.04);
    } else if (midi === 38 || midi === 40) {
      var n = c.createBufferSource(), ng2 = c.createGain(), hp = c.createBiquadFilter();
      var tone = c.createOscillator(), tg = c.createGain();
      n.buffer = noise(c, 0.22);
      hp.type = 'highpass'; hp.frequency.value = 1400;
      ng2.gain.setValueAtTime(peak * 0.75, t);
      ng2.gain.exponentialRampToValueAtTime(FLOOR, t + 0.2);
      n.connect(hp); hp.connect(ng2); ng2.connect(dest);
      tone.type = 'triangle'; tone.frequency.value = 190;
      tg.gain.setValueAtTime(peak * 0.3, t);
      tg.gain.exponentialRampToValueAtTime(FLOOR, t + 0.1);
      tone.connect(tg); tg.connect(dest);
      n.start(t); tone.start(t);
      reg(n, t + 0.26); reg(tone, t + 0.14);
    } else if (midi === 42 || midi === 44 || midi === 46 || midi === 49 || midi === 51 || midi === 57) {
      var h = c.createBufferSource(), hg = c.createGain(), hpf = c.createBiquadFilter();
      h.buffer = noise(c, 0.24);
      hpf.type = 'highpass'; hpf.frequency.value = 7000;
      var len = (midi === 46 || midi === 49) ? 0.26 : 0.06;
      hg.gain.setValueAtTime(peak * 0.4, t);
      hg.gain.exponentialRampToValueAtTime(FLOOR, t + len);
      h.connect(hpf); hpf.connect(hg); hg.connect(dest);
      h.start(t); reg(h, t + len + 0.02);
    } else {
      var tm = c.createOscillator(), tgm = c.createGain();
      tm.type = 'sine';
      tm.frequency.setValueAtTime(Math.max(90, 240 - (midi - 41) * 12), t);
      tm.frequency.exponentialRampToValueAtTime(80, t + 0.2);
      tgm.gain.setValueAtTime(peak * 0.7, t);
      tgm.gain.exponentialRampToValueAtTime(FLOOR, t + 0.26);
      tm.connect(tgm); tgm.connect(dest);
      tm.start(t); reg(tm, t + 0.3);
    }
  }

  /* ------------------------------------------------ 지속음 악기별 성격표 */
  var SUSTAIN = {
    violin: { osc: [[1, 0.5, 'sawtooth', -4], [1.004, 0.34, 'sawtooth', 5], [2, 0.08, 'triangle', 0]],
      cutMul: 8, cutMax: 3400, cutEndMul: 5, q: 0.9, vib: 5.2, vibCents: 14, attack: 0.09, release: 0.2, breath: 0.045, breathF: 2400 },
    viola: { osc: [[1, 0.5, 'sawtooth', -3], [1.003, 0.3, 'sawtooth', 4], [0.5, 0.12, 'triangle', 0]],
      cutMul: 6, cutMax: 2500, cutEndMul: 4, q: 0.85, vib: 4.4, vibCents: 12, attack: 0.1, release: 0.2, breath: 0.04, breathF: 2000 },
    cello: { osc: [[1, 0.52, 'sawtooth', -4], [1.003, 0.3, 'sawtooth', 3], [2, 0.07, 'triangle', 0]],
      cutMul: 5, cutMax: 2000, cutEndMul: 3.4, q: 0.8, vib: 4.8, vibCents: 10, attack: 0.12, release: 0.22, breath: 0.04, breathF: 1600 },
    flute: { osc: [[1, 0.88, 'sine', 0], [2, 0.14, 'triangle', 2], [3, 0.05, 'sine', 0]],
      cutMul: 6, cutMax: 6800, cutEndMul: 4.4, q: 0.5, vib: 4.8, vibCents: 9, attack: 0.07, release: 0.16, breath: 0.085, breathF: 3100 },
    oboe: { osc: [[1, 0.55, 'sawtooth', 0], [2, 0.14, 'sine', 1]],
      cutMul: 5, cutMax: 5200, cutEndMul: 3.4, q: 1.1, formant: 2.6, formantQ: 2.4, formantAmt: 0.55,
      vib: 5.6, vibCents: 8, attack: 0.05, release: 0.18, breath: 0.03, breathF: 2600 },
    clarinet: { osc: [[1, 0.5, 'square', 0], [3, 0.12, 'sine', 0], [2, 0.06, 'sine', 1]],
      cutMul: 4.2, cutMax: 3200, cutEndMul: 3.2, q: 1.2, vib: 4.6, vibCents: 6, attack: 0.06, release: 0.18, breath: 0.03, breathF: 2200 },
    sax: { osc: [[1, 0.48, 'sawtooth', 0], [1.001, 0.3, 'square', 3]],
      cutMul: 4.2, cutMax: 4400, cutEndMul: 2.2, q: 1.0, vib: 4.6, vibCents: 12, attack: 0.05, release: 0.18, breath: 0.05, breathF: 2400 },
    trumpet: { osc: [[1, 0.55, 'sawtooth', 0], [2, 0.12, 'sawtooth', 2]], shaper: 2.8,
      cutMul: 1.9, cutMax: 7200, cutEndMul: 5.5, q: 0.9, vib: 5.0, vibCents: 9, attack: 0.03, release: 0.16, breath: 0.02, breathF: 3000 },
    horn: { osc: [[1, 0.55, 'triangle', 0], [2, 0.24, 'sine', 1], [3, 0.06, 'sine', 0]],
      cutMul: 3.4, cutMax: 2700, cutEndMul: 2.6, q: 0.7, vib: 4.4, vibCents: 7, attack: 0.12, release: 0.22, breath: 0.02, breathF: 1800 },
    trombone: { osc: [[1, 0.56, 'sawtooth', 0], [2, 0.1, 'sawtooth', 2]], shaper: 1.7,
      cutMul: 1.6, cutMax: 3800, cutEndMul: 4.2, q: 0.8, vib: 4.2, vibCents: 8, attack: 0.07, release: 0.2, breath: 0.02, breathF: 1900 },
    pad: { osc: [[1, 0.34, 'sawtooth', -7], [0.994, 0.34, 'sawtooth', 6], [1.006, 0.34, 'triangle', 0]],
      cutMul: 5, cutMax: 3800, cutEndMul: 3, q: 0.6, vib: 3.4, vibCents: 5, attack: 0.4, release: 0.5 },
    /* 1.7.7 — 36악기 확장: 새 지속음 악기 성격표 */
    contrabass: { osc: [[1, 0.56, 'sawtooth', -4], [1.003, 0.32, 'sawtooth', 3], [0.5, 0.16, 'triangle', 0]],
      cutMul: 4, cutMax: 1500, cutEndMul: 2.8, q: 0.8, vib: 4.2, vibCents: 8, attack: 0.14, release: 0.24, breath: 0.04, breathF: 1400 },
    piccolo: { osc: [[1, 0.86, 'sine', 0], [2, 0.18, 'triangle', 2], [3, 0.08, 'sine', 0]],
      cutMul: 6.5, cutMax: 8200, cutEndMul: 4.8, q: 0.5, vib: 5.4, vibCents: 10, attack: 0.05, release: 0.14, breath: 0.08, breathF: 3600 },
    ehorn: { osc: [[1, 0.55, 'sawtooth', 0], [2, 0.16, 'sine', 1], [0.5, 0.1, 'triangle', 0]],
      cutMul: 4.4, cutMax: 4000, cutEndMul: 3.2, q: 1.1, formant: 2.2, formantQ: 2.2, formantAmt: 0.5,
      vib: 5.2, vibCents: 8, attack: 0.07, release: 0.2, breath: 0.035, breathF: 2400 },
    bclarinet: { osc: [[1, 0.52, 'square', 0], [3, 0.14, 'sine', 0], [2, 0.06, 'sine', 1]],
      cutMul: 3.6, cutMax: 2300, cutEndMul: 2.8, q: 1.2, vib: 4.2, vibCents: 6, attack: 0.08, release: 0.2, breath: 0.035, breathF: 1800 },
    bassoon: { osc: [[1, 0.55, 'sawtooth', 0], [2, 0.2, 'square', 1], [0.5, 0.14, 'triangle', 0]],
      cutMul: 3.2, cutMax: 2800, cutEndMul: 2.4, q: 1.1, formant: 1.6, formantQ: 2.0, formantAmt: 0.45,
      vib: 4.4, vibCents: 6, attack: 0.06, release: 0.2, breath: 0.035, breathF: 2000 },
    ssax: { osc: [[1, 0.48, 'sawtooth', 0], [1.001, 0.3, 'square', 3]],
      cutMul: 4.8, cutMax: 5200, cutEndMul: 2.4, q: 1.0, vib: 4.8, vibCents: 11, attack: 0.045, release: 0.16, breath: 0.05, breathF: 2800 },
    asax: { osc: [[1, 0.48, 'sawtooth', 0], [1.001, 0.3, 'square', 3]],
      cutMul: 4.2, cutMax: 4400, cutEndMul: 2.2, q: 1.0, vib: 4.6, vibCents: 12, attack: 0.05, release: 0.18, breath: 0.05, breathF: 2400 },
    tsax: { osc: [[1, 0.5, 'sawtooth', 0], [1.001, 0.3, 'square', 3], [0.5, 0.1, 'triangle', 0]],
      cutMul: 3.8, cutMax: 3400, cutEndMul: 2.0, q: 1.0, vib: 4.4, vibCents: 12, attack: 0.055, release: 0.2, breath: 0.05, breathF: 2000 },
    bsax: { osc: [[1, 0.52, 'sawtooth', 0], [1.001, 0.3, 'square', 3], [0.5, 0.14, 'triangle', 0]],
      cutMul: 3.2, cutMax: 2600, cutEndMul: 1.8, q: 1.0, vib: 4.2, vibCents: 11, attack: 0.07, release: 0.22, breath: 0.05, breathF: 1600 },
    euphonium: { osc: [[1, 0.54, 'sawtooth', 0], [2, 0.14, 'sawtooth', 1], [0.5, 0.14, 'triangle', 0]], shaper: 1.5,
      cutMul: 2.2, cutMax: 3400, cutEndMul: 3.6, q: 0.8, vib: 4.4, vibCents: 7, attack: 0.08, release: 0.22, breath: 0.02, breathF: 1800 },
    tuba: { osc: [[1, 0.6, 'sawtooth', 0], [2, 0.14, 'sawtooth', 1], [0.5, 0.18, 'sine', 0]], shaper: 1.2,
      cutMul: 2.0, cutMax: 1900, cutEndMul: 3.2, q: 0.7, vib: 4.0, vibCents: 5, attack: 0.09, release: 0.24, breath: 0.02, breathF: 1400 },
    accordion: { osc: [[1, 0.42, 'sawtooth', -6], [1.004, 0.34, 'square', 5], [2, 0.12, 'sawtooth', 0]],
      cutMul: 4.4, cutMax: 4200, cutEndMul: 3, q: 0.7, vib: 5.0, vibCents: 4, attack: 0.04, release: 0.14, tremolo: 5.6, tremDepth: 0.12 },
    harmonica: { osc: [[1, 0.5, 'square', 0], [2, 0.2, 'sawtooth', 2], [3, 0.08, 'sine', 0]],
      cutMul: 4.6, cutMax: 6200, cutEndMul: 3.4, q: 1.2, vib: 5.8, vibCents: 14, attack: 0.035, release: 0.14, breath: 0.04, breathF: 3000 }
  };

  /* ======================================================== 악기 하나 그리기 */

  function voice(c, dest, inst, midi, t, dur, vel, o) {
    o = o || {};
    /* 예약이 늦어 과거 시각이 되면 엔벨로프가 깨지므로 지금으로 당깁니다 */
    if (t < c.currentTime) t = c.currentTime + 0.001;
    midi = clamp(Math.round(midi), 12, 120);
    var f = hz(midi);
    var vv = clamp(vel || 88, 1, 127);
    var peak = clamp(0.10 + Math.pow(vv / 127, 1.35) * 0.40, 0.06, 0.50) * (o.gain != null ? o.gain : 1);
    var reg = o.stop || function () {};
    dur = Math.max(0.03, dur || 0.3);

    if (inst === 'drums') {
      if (sampleDrum(c, dest, midi, t, peak * 1.25, o)) return;
      drum(c, dest, midi, t, peak * 1.25, reg); return;
    }

    /* 1.7.11 — 맑은 벨 모드: 주선율을 청명한 bellChimeVoice 로 (나머지 악기는 원음 그대로 = 맑은 벨·합주) */
    if (o.bell) return bellChimeVoice(c, dest, f, t, dur, peak * 0.70, o);

    /* 앱에 내장한 실제 악기 녹음이 1순위, 그다음 사운드폰트, 마지막 합성음 */
    o.vel = vv;
    if (o.local !== false && sampleVoice(c, dest, inst, midi, t, dur, peak, o)) return;

    /* 사운드폰트 샘플이 준비됐으면 그것부터, 아니면 아래 합성음 */
    if (o.sample !== false) { if (soundfontVoice(c, dest, inst, midi, t, dur, peak, o)) return; }

    if (inst === 'piano') return piano(c, dest, f, t, dur, peak, vv, o, reg);
    if (inst === 'ep') return ep(c, dest, f, t, dur, peak, vv, o, reg);
    if (inst === 'organ') return organ(c, dest, f, t, dur, peak, vv, o, reg);
    if (inst === 'eguitar') return eguitar(c, dest, f, t, dur, peak, vv, o, reg);
    if (inst === 'bass') return bass(c, dest, f, t, dur, peak, vv, o, reg);
    if (inst === 'timpani') return timpani(c, dest, f, t, dur, peak, vv, o, reg);

    if (inst === 'guitar' || inst === 'cguitar' || inst === 'ukulele') return guitarSynth(c, dest, midi, t, dur, peak, o, reg);
    if (inst === 'harp') {
      return pluck(c, dest, f, t, dur, peak, vv, o, reg, {
        osc: [[1, 0.7, 'triangle'], [2, 0.24, 'sine'], [3, 0.07, 'sine']],
        cutMul: 7, cutMax: 8200, cutEndMul: 2.4, q: 0.5, decay: 2.3, noise: 0.3, noiseF: 3
      });
    }
    if (inst === 'harpsi') {
      return pluck(c, dest, f, t, dur, peak, vv, o, reg, {
        osc: [[1, 0.5, 'sawtooth'], [2.004, 0.24, 'square'], [3.01, 0.08, 'sine']],
        cutMul: 12, cutMax: 12000, cutEndMul: 3, q: 0.9, decay: 1.1, noise: 0.5, noiseF: 5
      });
    }
    if (inst === 'marimba') {
      return pluck(c, dest, f, t, dur, peak, vv, o, reg, {
        osc: [[1, 0.85, 'sine'], [4.02, 0.22, 'sine'], [9.8, 0.05, 'sine']],
        cutMul: 10, cutMax: 11000, cutEndMul: 6, q: 0.4, decay: 0.75, noise: 0.18, noiseF: 6, noiseT: 0.03
      });
    }
    var sp = SUSTAIN[inst];
    if (sp) return sustainTone(c, dest, f, t, dur, peak, vv, o, reg, sp);

    /* 모르는 악기 — 부드러운 삼각파 */
    var g = c.createGain();
    g.connect(dest);
    var oo = osc(c, 'triangle', f, 0.7, g);
    var sus = Math.max(0.1, dur);
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.02);
    g.gain.setValueAtTime(peak * 0.8, t + sus);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + sus + 0.2);
    oo.start(t); reg(oo, t + sus + 0.25);
  }

  /* ============================== 연주 계획 — 음표를 모으고 사람처럼 흔들기 */

  function collectEvents(score, meters, transpose) {
    var ev = [];
    if (!score || !score.parts) return ev;
    if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
    var starts = S.measureStarts(score);
    /* 이름에 종류가 없는 색소폰 파트가 여럿이면 섹션 순서(소프라노·알토·테너·바리톤)로 봅니다.
       한 줄만 연주되고 다른 줄이 빠지는 일이 없게 파트마다 종류를 정해 둡니다. */
    var saxOrder = ['soprano', 'alto', 'tenor', 'baritone'], saxIx = 0;
    /* 분류를 색소폰으로 골랐을 때 파트 순서대로 소프라노·알토·테너·바리톤을
       배정하기 위한 자리 번호. 피아노 두 줄 파트는 두 자리를 차지합니다. */
    var saxSlotOf = [], slotIx = 0;
    score.parts.forEach(function (pt) {
      saxSlotOf.push(slotIx);
      slotIx += (pt.clef === 'grand' || pt.staves >= 2) ? 2 : 1;
    });
    var saxParts = score.parts.filter(function (pt) { return pt.inst === 'sax'; });
    var partSaxType = score.parts.map(function (pt) {
      if (pt.inst !== 'sax') return null;
      var t = pt.saxType || (S.saxTypeOf ? S.saxTypeOf(pt.name) : null);
      if (!t && saxParts.length >= 2) t = saxOrder[Math.min(saxIx, 3)];
      saxIx++;
      return t;
    });
    var written = /^(xml|musicxml|omr)$/i.test(score.source || '');
    /* 파트 역할 — 주선율/화음/내성부/반주/저음. 편곡 합주에서 계층을 나누는 기준 */
    var leadPart = -1;
    score.parts.forEach(function (p, i) { if (p.role === 'melody' || p.role === 'lead') leadPart = i; });
    score.parts.forEach(function (part, pi) {
      var mt = (meters && meters[pi]) || { transpose: 0, octave: 0 };
      var shift = (mt.transpose || 0) + (mt.octave || 0) * 12 + (transpose || 0);
      var prole = part.role || (pi === 0 ? 'melody' : 'accompaniment');
      var isLead = (leadPart >= 0) ? (pi === leadPart) : (prole === 'melody');
      part.measures.forEach(function (m, mi) {
        var ts = m.ts || score.ts || [4, 4];
        var unit = 4 / ts[1];
        var beats = ts[0];
        var mStart = starts[mi] || 0;
        var mLen = S.measureLen(ts);
        var offset = 0;
        m.beats.forEach(function (b, bi) {
          if (offset < mLen - 1e-6) {
            (b.notes || []).forEach(function (n) {
              var ar = n.ar || '';
              ev.push({
                q: mStart + offset, dur: Math.max(0.0625, n.dur || b.d), midi: n.midi + shift,
                vel: n.vel || 88, part: pi, inst: part.inst, role: prole, lead: isLead,
                st: ar.indexOf('st') >= 0, ac: ar.indexOf('ac') >= 0, te: ar.indexOf('te') >= 0,
                fe: ar.indexOf('fe') >= 0, tie: ar.indexOf('tie') >= 0,
                staff: (typeof n.staff === 'number' && n.staff >= 1) ? n.staff : null,
                saxType: partSaxType[pi], saxSlot: saxSlotOf[pi],
                partCount: score.parts.length, written: written,
                voice: n.voice || null, clef: part.clef || null,
                grand: part.clef === 'grand', strum: b.strum || '',
                mi: mi, mStart: mStart, ts: ts, beats: beats, beatUnit: unit, bi: bi,
                dyn: part.dyn ? dynAt(part.dyn, mStart + offset) : 1
              });
            });
          }
          offset += b.d;
        });
      });
    });
    ev.sort(function (a, b) {
      return a.q - b.q || a.part - b.part || (a.staff || 0) - (b.staff || 0) || a.midi - b.midi;
    });
    return ev;
  }

  /* 낮은음자리로 읽힌 음을 같은 오선 위치의 높은음자리 음으로 되돌립니다.
     사진 악보의 두 줄은 피아노(높은+낮은음자리)로 읽히는데, 소프라노+알토
     색소폰 이중주는 두 줄 다 높은음자리입니다. 아래 줄을 낮은음자리 음높이로
     그대로 연주하면 한참 낮아 거의 안 들려 한 줄이 빠진 것처럼 됩니다. */
  var DIA_STEPS = [0, 2, 4, 5, 7, 9, 11];
  var PC_STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  function trebleFromBass(midi) {
    var m = Math.round(midi), pc = ((m % 12) + 12) % 12, oct = Math.floor(m / 12) - 1;
    var step = PC_STEP[pc];
    var accidental = m - (DIA_STEPS[step] + 12 * (oct + 1));
    var d = oct * 7 + step + 12;   /* 오선 위치 12단계 위 = 높은음자리 같은 자리 */
    return DIA_STEPS[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + 1) + accidental;
  }

  /* 실제로 울릴 악기·음높이 — 파트마다 자기 이조를 적용합니다.
     색소폰 분류 악보의 두 줄(그랜드 스태프로 읽힌 경우)은 위 줄 소프라노,
     아래 줄 알토로 합쳐 동시에 연주합니다. */
  function effectiveNote(catInst, writtenTranspose, globalSax, e, p) {
    var partInst = (p && p.inst) || e.inst || 'piano';
    if (partInst === 'drums') return { inst: 'drums', midi: e.midi, saxType: null };
    if (partInst === 'sax') {
      /* 1.7.6 이하 단일 색소폰 파트 → 독립 색소폰 악기로 바꿔 연주 */
      var t0 = e.saxType || globalSax || 'alto';
      var idOf = { soprano: 'ssax', alto: 'asax', tenor: 'tsax', baritone: 'bsax' }[t0] || 'asax';
      return { inst: idOf, midi: e.midi + (e.written ? saxTranspose(t0) : 0), saxType: null };
    }
    if (catInst === 'sax') {
      if (e.grand && e.staff === 2) {
        return { inst: 'sax', saxType: 'alto', midi: trebleFromBass(e.midi) + saxTranspose('alto') };
      }
      if (e.grand && e.staff === 1) {
        return { inst: 'sax', saxType: 'soprano', midi: e.midi + saxTranspose('soprano') };
      }
      var order = ['soprano', 'alto', 'tenor', 'baritone'];
      var t = e.saxType || (e.partCount > 1
        ? order[Math.min(e.saxSlot || 0, 3)] : (globalSax || 'alto'));
      return { inst: 'sax', saxType: t, midi: e.midi + saxTranspose(t) };
    }
    if (catInst) return { inst: catInst, midi: e.midi + (writtenTranspose || 0), saxType: null };
    if (partInst === 'sax') {
      var t2 = e.saxType || globalSax || 'alto';
      return { inst: 'sax', saxType: t2,
        midi: e.midi + (e.written ? saxTranspose(t2) : 0) };
    }
    return { inst: partInst, midi: e.midi, saxType: null };
  }

  /* 사람의 강약·호흡·화음 굴리기 — 켜고 끌 수 있습니다 */
  var DYN_LEVEL = { ppp: 0.4, pp: 0.55, p: 0.72, mp: 0.86, mf: 1.0, f: 1.15, ff: 1.3, fff: 1.42 };
  function dynAt(list, q) {
    var v = 1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].q <= q + 1e-6) v = list[i].v; else break;
    }
    return v;
  }

  /* 박자표에 따른 강박 — 4/4(강·약·중강·약), 3/4(강·약·약),
     6/8(강·약·약·중강·약·약), 2/4(강·약). 겹박자(8분의 6·9·12)는 3박씩 묶습니다. */
  function beatWeight(bi, beats, den) {
    var compound = (den === 8 || den === 16) && beats % 3 === 0 && beats > 3;
    if (compound) {
      if (bi === 0) return 1.09;
      if (bi % 3 === 0) return 1.045;
      return bi % 3 === 1 ? 0.965 : 0.985;
    }
    if (beats === 3) return bi === 0 ? 1.075 : (bi === 1 ? 0.985 : 0.955);
    if (beats === 2) return bi === 0 ? 1.07 : 0.965;
    if (beats >= 4 && beats % 2 === 0 && bi === beats / 2) return 1.04;
    if (bi === 0) return 1.075;
    if (bi === beats - 1) return 0.96;
    return 0.985;
  }

  function humanizePlan(events, o) {
    o = o || {};
    var on = o.humanize !== false;
    var seed = o.seed || 0x1f3d5b79;
    var stats = { on: on, count: events.length, jitter: [], rolls: [], vel: [], baseVel: [],
                  dyn: 0, stacc: 0, accent: 0, fermata: 0, phrase: 0, contour: 0,
                  /* 1.7.12 — 합주 동시 발음 검증용: 같은 박자(q) 이벤트들 사이의 최대 시각 편차(ms) */
                  simulSpreadMs: 0, maxAbsDelayMs: 0 };

    events.forEach(function (e, i) {
      e.delay = 0;
      e.legato = false;
      e.baseVel = e.vel;
      if (e.dyn == null) e.dyn = 1;
    });

    /* 레가토 — 같은 파트의 다음 음이 바로 이어지면 부드럽게 잇습니다 */
    var lastOf = {};
    for (var i = events.length - 1; i >= 0; i--) {
      var e0 = events[i];
      var prev = lastOf[e0.part];
      if (prev) {
        var gap = prev.q - (e0.q + e0.dur);
        if (gap > -0.02 && gap < 0.1) e0.legato = true;
      }
      lastOf[e0.part] = e0;
    }

    /* 악보에 적힌 셈여림(pp~ff)·아티큘레이션은 자연 연주를 꺼도 지킵니다 */
    events.forEach(function (e) {
      if (e.dyn !== 1) { e.vel = clamp(Math.round(e.vel * e.dyn), 8, 127); stats.dyn++; }
      if (e.st) { e.dur *= 0.45; e.vel = clamp(Math.round(e.vel * 1.06), 8, 127); stats.stacc++; }
      else if (e.te) { e.dur *= 1.02; }
      if (e.ac) { e.vel = clamp(Math.round(e.vel * 1.18), 8, 127); stats.accent++; }
      if (e.fe) { e.dur *= 1.5; e.vel = clamp(Math.round(e.vel * 1.03), 8, 127); stats.fermata++; }
    });

    if (!on) {
      events.forEach(function (e) { stats.baseVel.push(e.vel); stats.vel.push(e.vel); });
      return stats;
    }

    /* --- 주선율의 음높이 윤곽 — 올라가면 차오르고 내려가면 잦아듭니다 */
    var byPart = {};
    events.forEach(function (e, i) { (byPart[e.part] || (byPart[e.part] = [])).push(i); });
    Object.keys(byPart).forEach(function (k) {
      var idx = byPart[k];
      for (var m = 0; m < idx.length; m++) {
        var cur = events[idx[m]];
        if (cur.st) continue;
        var a = events[idx[Math.max(0, m - 1)]], b = events[idx[Math.min(idx.length - 1, m + 1)]];
        var slope = b.midi - a.midi;
        cur.contour = clamp(slope / 9, -1, 1);
        if (cur.lead && Math.abs(slope) >= 1) stats.contour++;
      }
    });

    var groups = {};
    events.forEach(function (e, i) {
      /* --- 박자 강약: 박자표에 따른 강박·중강·약박·엇박 */
      var pos = (e.q - e.mStart) / e.beatUnit;
      var bi = Math.round(pos);
      var off = Math.abs(pos - bi) > 0.06;
      var strong = off ? 0.93 : beatWeight(bi, e.beats, e.ts ? e.ts[1] : 4);

      /* --- 4마디 프레이즈 아치: 시작은 여리고 가운데로 갈수록 차오름 */
      var frac = clamp((e.q - e.mStart) / Math.max(0.001, e.beats * e.beatUnit), 0, 1);
      var ph = ((e.mi % 4) + frac) / 4;
      var arch = 0.95 + 0.10 * Math.sin(Math.PI * ph);

      /* 같은 박자의 모든 음(피아노 두 줄·이중주 상대)은 같은 흔들림을 받는다 */
      var qKey = Math.round(e.q * 192);
      var r1 = rnd(seed + qKey * 2654435761);
      var r2 = rnd(seed + i * 40503 + 7);
      var v = e.vel * strong * arch * (0.975 + 0.05 * r2);
      if (e.lead) {
        v *= 1.07;                                  /* 주선율은 한 걸음 앞으로 */
        v *= 1 + 0.05 * (e.contour || 0);           /* 상승 크레센도·하강 디크레센도 */
      } else if (e.role) {
        v *= 0.96;
      }
      e.vel = clamp(Math.round(v), 16, 127);

      /* 1.7.12 — 합주 발음 동기화(0.0ms): 타이밍 지터(±4~7ms) 제거.
         파트마다 같은 박자의 음이 서로 다른 시각으로 밀리던 원인이라 모든 e.delay = 0 으로 고정합니다.
         (강약·음높이 윤곽·프레이즈 아치 같은 셈여림 표현은 그대로 유지) */
      e.delay = 0;

      stats.jitter.push(e.delay);
      stats.baseVel.push(e.baseVel);
      stats.vel.push(e.vel);

      var key = e.part + ':' + e.q;
      (groups[key] || (groups[key] = [])).push(e);
    });

    /* --- 악구 끝 숨쉬기: 4마디 묶음의 마지막 음은 조금 길게, 조금 여리게 */
    var endOf = {};
    events.forEach(function (e) { endOf[e.part] = e; });
    var lastOfBar = {};
    events.forEach(function (e) {
      var k = e.part + ':' + e.mi;
      if (!lastOfBar[k] || e.q > lastOfBar[k].q) lastOfBar[k] = e;
    });
    Object.keys(lastOfBar).forEach(function (k) {
      var e = lastOfBar[k];
      if (e.mi % 4 !== 3) return;
      if (e.st) return;
      e.dur *= 1.08;
      e.vel = clamp(Math.round(e.vel * 0.93), 14, 127);
      /* 1.7.12 — 악구 끝 지연(+12ms) 제거: 악기마다 마지막 음 박자가 달라 서로 밀리던 원인 */
      e.delay = 0;
      stats.phrase++;
    });

    /* --- 화음 롤링은 기타·하프처럼 줄을 훑는 악기에만.
       피아노는 높은음자리 본음과 낮은음자리 화음이 같은 시각에 울려야
       하므로 롤링하지 않는다. 이중주 상대와도 같은 박자다. */
    Object.keys(groups).forEach(function (k) {
      var grp = groups[k];
      if (grp.length < 2) return;
    var isPluck = grp[0].inst === 'guitar' || grp[0].inst === 'cguitar' || grp[0].inst === 'ukulele' ||
      grp[0].inst === 'eguitar' || grp[0].inst === 'harp' || grp[0].inst === 'harpsi';
      if (!isPluck || grp[0].grand) return;
      var up = grp[0].strum === 'up';
      grp.sort(function (a, b) { return up ? b.midi - a.midi : a.midi - b.midi; });
      /* 1.7.12 — 화음 롤링 지연 제거: 기타·하프 등 발현 악기도 합주에서는 같은 박자를 동시에 발음합니다 */
      stats.rolls.push({ n: grp.length, span: 0, q: grp[0].q });
    });

    /* 1.7.12 최종 보장 — 어떤 경로로도 지연은 남지 않습니다 */
    events.forEach(function (e) { e.delay = 0; });
    (function () {
      var byQ = {};
      events.forEach(function (e) {
        var k = Math.round(e.q * 1e6);
        var w = e.when != null ? e.when : e.q;
        var g = byQ[k];
        if (!g) g = byQ[k] = { mn: w, mx: w };
        if (w < g.mn) g.mn = w; if (w > g.mx) g.mx = w;
      });
      var spread = 0;
      Object.keys(byQ).forEach(function (k) { var d = byQ[k].mx - byQ[k].mn; if (d > spread) spread = d; });
      stats.simulSpreadMs = +(spread * 1000).toFixed(4);
      stats.maxAbsDelayMs = +(events.reduce(function (a, e) { return Math.max(a, Math.abs(e.delay || 0)); }, 0) * 1000).toFixed(4);
    })();

    return stats;
  }

  /* 1.7.12 — 같은 박자(e.q)에 속한 모든 악기 이벤트의 when 최대 편차(ms). 0 이면 완전 동시 발음 */
  function simulSpreadMsOf(evs) {
    var g = {}, spread = 0;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.when == null) continue;
      var k = Math.round(e.q * 1e6);
      var o = g[k];
      if (!o) { g[k] = { mn: e.when, mx: e.when }; continue; }
      if (e.when < o.mn) o.mn = e.when;
      if (e.when > o.mx) o.mx = e.when;
      if (o.mx - o.mn > spread) spread = o.mx - o.mn;
    }
    return +(spread * 1000).toFixed(4);
  }

  /* --------------------------------------------------------- 오프라인 렌더

     미리듣기 파일을 만들 때 씁니다. 화면·소리 장치 없이 그대로 렌더합니다. */
  function renderOffline(score, opts) {
    opts = opts || {};
    var OC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OC) return Promise.reject(new Error('OfflineAudioContext 없음'));
    var sr = opts.sampleRate || 44100;
    var secs = Math.max(1, opts.seconds || 18);
    var tempo = opts.tempo || score.tempo || 90;
    var human = opts.humanize !== false;

    var only = opts.partInst;
    var evs = collectEvents(score, null, opts.transpose || 0);
    if (only) {
      evs = evs.filter(function (e) {
        return Array.isArray(only) ? only.indexOf(e.inst) >= 0 : e.inst === only;
      });
    }
    var stats = humanizePlan(evs, { humanize: human, seed: opts.seed });
    var spq = 60 / tempo;
    evs.forEach(function (e) { e.when = e.q * spq + e.delay; });
    stats.simulSpreadMs = simulSpreadMsOf(evs);

    var oc = new OC(2, Math.ceil(sr * secs), sr);
    var mix = makeMaster(oc, { humanize: human, wet: opts.wet, irSeconds: opts.irSeconds });

    var insts = {};
    evs.forEach(function (e) {
      var eff = effectiveNote(null, 0, SF_STATE.saxType, e, null);
      e.effInst = eff.inst; e.effMidi = eff.midi; e.effSax = eff.saxType;
      if (eff.inst !== 'drums') insts[eff.inst + '|' + (eff.saxType || '')] = eff;
    });
    var pre = Promise.all(Object.keys(insts).map(function (k) {
      return loadSoundfont(insts[k].inst, oc, insts[k].saxType);
    }));

    var sampleCount = 0;
    return Promise.resolve(pre).then(function () {
      var nodes = {};
      evs.forEach(function (e) {
        if (e.when < 0) e.when = 0;
        if (e.when > secs) return;
        var node = nodes[e.part];
        if (!node) {
          node = nodes[e.part] = oc.createGain();
          var pvol = (opts.roleMix ? roleVol({ inst: e.inst, role: e.role }) : defVol(e.inst));
          node.gain.value = pvol;
          routePart(oc, node, mix.input, e.inst, e.part, e.role);
        }
        voice(oc, node, e.effInst || e.inst, e.effMidi != null ? e.effMidi : e.midi,
          e.when, e.dur * spq, e.vel, {
          legato: e.legato, sample: false, saxType: e.effSax, local: true,
          role: e.role, lead: e.lead, st: e.st, ac: e.ac,
          onSample: function () { sampleCount++; }
        });
      });
      var within = evs.filter(function (e) { return e.when <= secs; });
      stats.rendered = within.length;
      stats.renderedVel = within.map(function (e) { return e.vel; });
      stats.renderedDelay = within.map(function (e) { return e.delay; });
      stats.renderedRolls = stats.rolls.filter(function (r) { return r.q * spq <= secs; }).length;
      stats.guitarSamples = sampleCount;
      return oc.startRendering();
    }).then(function (buffer) {
      return {
        buffer: buffer, events: evs.filter(function (e) { return e.when <= secs; }), stats: stats, seconds: secs,
        tempo: tempo, sampleRate: sr, humanize: human,
        guitar: sampleStatus('guitar'), samples: Object.keys(insts).map(function (k) { return sampleStatus(insts[k].inst, insts[k].saxType); })
      };
    });
  }

  /* ----------------------------------------------------------- 악기별 기본값 */

  function defVol(inst) {
    if (inst === 'pad') return 0.55;
    if (inst === 'drums') return 0.78;
    if (inst === 'trumpet') return 0.68;
    if (inst === 'guitar') return 0.92;
    if (inst === 'piano' || inst === 'eguitar') return 0.82;
    if (inst === 'bass') return 0.86;
    return 0.8;
  }

  /* 편곡 합주의 계층 믹스 — 주선율이 확실히 앞에 서고, 화성·반주는 뒤로
     물러서서 ‘아, 이 곡이구나’ 하고 멜로디가 먼저 들리게 합니다.
     1.7.4 이전에는 모든 파트가 0.8 안팎이라 멜로디가 반주에 파묻혔습니다. */
  /* 1.7.5 — 1.7.4 는 내성부 0.40·반주 0.34 로 너무 눌러 중간 음역이 텅 비었습니다.
     주선율은 그대로 가장 앞에 두되(+4~6dB), 화음·내성부·반주를 올려 중음역을
     촘촘히 채웁니다. 값은 역할별 게인(선형)입니다. */
  /* 1.7.11 — 플루트 홈티처 1.1.8 기준 19파트 풀 오케스트라 밸런스(실측 검증값):
     주선율(melody/lead) 1.93 · harmony 0.721 · inner 0.706 · comp 0.618 · bass 0.838 · 드럼(PERC_VOL) 0.425.
     주멜로디가 또렷하게 앞에 서고 보조악기는 중음역을 촘촘히 채우는 비율입니다. */
  var MIX_ROLE = { melody: 1.93, lead: 1.93, harmony: 0.721, inner: 0.706, comp: 0.618, bass: 0.838 };
  var PERC_VOL = { drums: 0.425 };
  function roleVol(p) {
    if (PERC_VOL[p.inst] != null) return PERC_VOL[p.inst];
    var base = MIX_ROLE[p.role];
    if (base == null) return defVol(p.inst);
    var ch = 1;
    if (p.inst === 'pad') ch = 0.92;
    else if (p.inst === 'trumpet') ch = 0.95;
    else if (p.inst === 'guitar') ch = 0.92;
    return base * ch;
  }

  /* 파트를 좌우에 조금씩 흩어 놓아 합주가 한 덩어리로 뭉치지 않게 */
  function defPan(inst, i) {
    var base = 0;
    if (inst === 'cguitar' || inst === 'guitar') base = -0.34;
    else if (inst === 'eguitar') base = 0.32;
    else if (inst === 'ukulele') base = -0.26;
    else if (inst === 'harp') base = -0.18;
    else if (inst === 'pad') base = 0.38;
    else if (inst === 'violin') base = 0.22;
    else if (inst === 'viola') base = -0.26;
    else if (inst === 'cello') base = -0.38;
    else if (inst === 'contrabass') base = -0.42;
    else if (inst === 'piccolo') base = 0.32;
    else if (inst === 'flute') base = 0.28;
    else if (inst === 'oboe') base = -0.14;
    else if (inst === 'ehorn') base = -0.2;
    else if (inst === 'clarinet') base = -0.28;
    else if (inst === 'bclarinet') base = -0.32;
    else if (inst === 'bassoon') base = -0.12;
    else if (inst === 'sax' || inst === 'asax' || inst === 'tsax') base = 0.2;
    else if (inst === 'ssax') base = 0.24;
    else if (inst === 'bsax') base = 0.14;
    else if (inst === 'trumpet') base = 0.24;
    else if (inst === 'horn') base = -0.32;
    else if (inst === 'trombone') base = -0.2;
    else if (inst === 'euphonium') base = -0.1;
    else if (inst === 'tuba') base = -0.36;
    else if (inst === 'accordion') base = 0.12;
    else if (inst === 'harmonica') base = 0.06;
    var spread = ((i || 0) % 3 - 1) * 0.07;
    return clamp(base + spread, -0.78, 0.78);
  }

  /* 파트를 출력에 잇는 공통 배선 (재생·오프라인 렌더가 같은 소리를 내도록)
     1.7.5 — 반주 계열(화음·내성부·리듬 반주·패드)은 중음역을 살짝 올리고 패닝으로 좌우를 넓힙니다.
     1.7.12 — Haas 지연(파트별 6~11ms delayTime) 제거: 반주 계열이 주선율보다 늦게 닿아
     어택 시점이 엇갈리던 원인. 스테레오감은 패닝(pn.pan)만으로 유지합니다. */
  function routePart(c, node, dest, inst, i, role) {
    if (!c.createStereoPanner) { node.connect(dest); return null; }
    var pan = defPan(inst, i);
    var pn = c.createStereoPanner();
    pn.pan.value = pan;
    var wide = role === 'harmony' || role === 'inner' || role === 'comp' || role === 'accompaniment' || inst === 'pad';
    /* 반주 계열은 중음역(450~600Hz)을 살짝 올려 몸통을 만들고, 6kHz 를 살짝 덜어
       주선율의 프레즌스가 가리지 않게 합니다. */
    var src = node;
    if (wide && c.createBiquadFilter) {
      try {
        var body = c.createBiquadFilter();
        body.type = 'peaking'; body.frequency.value = 520; body.Q.value = 0.8; body.gain.value = 2.6;
        var soft = c.createBiquadFilter();
        soft.type = 'highshelf'; soft.frequency.value = 6000; soft.gain.value = -1.6;
        node.connect(body); body.connect(soft); src = soft;
      } catch (e) { src = node; }
    }
    src.connect(pn); pn.connect(dest);
    return { pan: pn };
  }

  /* ================================================================= 재생기 */

  function create() {
    var E = {
      ctx: null, mix: null, master: null, metroGain: null,
      parts: [], score: null, events: [], metroEvents: [],
      tempo: 90, measureStarts: [0], measureTs: [], totalQ: 0,
      rate: 1, metro: true, metroVol: 0.45, transpose: 0, metroOnly: false,
      countIn: 0, countQ: 0, countEvents: [], nextCnt: 0, playFrom: 0,
      humanize: true,
      categoryInst: SF_STATE.categoryInst, saxType: SF_STATE.saxType,
      writtenTranspose: SF_STATE.writtenTranspose,
      voice: 'orchestra',
      playing: false, paused: false, starting: false, playToken: 0,
      q0: 0, t0: 0, curQ: 0, nextEv: 0, nextMet: 0,
      timer: null, raf: null, onTick: null, active: [], metroCount: 0,
      /* 진단 — 테스트가 ‘예약이 과거로 밀렸는지’를 확인합니다 */
      diag: { ticks: 0, maxGap: 0, maxSchedMs: 0, minMargin: 9, underruns: 0, eco: 0,
              lastTick: 0, lastFrame: 0, frames: 0 },
      stats: { voices: 0, clicks: 0, sampleVoices: 0 }
    };

    /* 1.7.11 — 끝난 노드 정리(플루트 1.1.12): until 이 지나면 그래프에서 disconnect 해
       메모리·CPU 를 돌려줍니다. 16분음표·19파트 대편성에서도 노드가 쌓이지 않습니다. */
    function pruneActive(now) {
      if (!E.active.length) return;
      var keep = [];
      for (var i = 0; i < E.active.length; i++) {
        var a = E.active[i];
        if (a.until > now) keep.push(a);
        else {
          try { if (a.node && a.node.disconnect) a.node.disconnect(); } catch (e) {}
          E.diag.pruned = (E.diag.pruned || 0) + 1;
        }
      }
      E.active = keep;
    }
    function reg(node, until) {
      E.active.push({ node: node, until: until });
      var now = E.ctx ? E.ctx.currentTime : 0;
      if (E.active.length > 600 || (E.active.length & 127) === 0) pruneActive(now - 0.05);
    }

    /* -------------------------------------------------------------- 오디오 준비 */

    /* 안드로이드 WebView 의 AudioContext.
       1.7.2 까지는 latencyHint:'interactive' 였는데, 이 힌트는 출력 버퍼를 아주
       작게(≈10~20ms) 잡습니다. 12악기 합주처럼 오디오 스레드가 바쁘면 버퍼가
       비는 순간이 생겨 소리가 ‘먹먹 끊기며’ 들립니다(page 수만).
       playback 힌트로 버퍼를 넉넉히 잡아 언더런을 없애고, 안드로이드가 앱을
       백그라운드로 보내며 suspend 했을 때도 돌아오면 바로 되살립니다. */
    function ctx() {
      if (!E.ctx) {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        var made = null;
        [{ latencyHint: 'playback' }, { latencyHint: 'balanced' }, {}].some(function (opt) {
          try { made = new AC(opt); return true; } catch (e) { return false; }
        });
        if (!made) return null;
        E.ctx = made;
        E.mix = makeMaster(E.ctx, { humanize: E.humanize });
        E.master = E.mix.input;
        E.metroGain = E.ctx.createGain();
        E.metroGain.gain.value = E.metroVol;
        E.metroGain.connect(E.mix.dry);        /* 클릭은 리버브를 태우지 않습니다 */
        try {
          E.ctx.onstatechange = function () {
            if (E.ctx && E.ctx.state === 'suspended' && E.playing) {
              try { E.ctx.resume(); } catch (e) {}
            }
          };
        } catch (e) {}
        try {
          if (E.categoryInst && !smHas(E.categoryInst)) loadSoundfont(E.categoryInst, E.ctx);
          E.parts.forEach(function (p) { if (!smHas(p.inst)) loadSoundfont(p.inst, E.ctx, p.saxType); });
        } catch (e) {}
        warmSynth();
      }
      if (E.ctx.state === 'suspended') { try { E.ctx.resume(); } catch (e) {} }
      return E.ctx;
    }

    /* 합성음 폴백이 곡 도중에 계산을 시작하면 메인 스레드가 멈춥니다.
       미리 준비할 수 있는 것(기타 현 모델·잡음 버퍼)은 시작 전에 만들어 둡니다. */
    function warmSynth() {
      var c = E.ctx; if (!c) return 0;
      var n = 0;
      try {
        noise(c, 0.02); noise(c, 0.06); noise(c, 1.0);
      } catch (e) {}
      var seen = {};
      for (var i = 0; i < E.events.length && n < 64; i++) {
        var e = E.events[i];
        var eff = effectiveNote(E.categoryInst, E.writtenTranspose, E.saxType, e, E.parts[e.part]);
        if (eff.inst !== 'guitar' && eff.inst !== 'cguitar' && eff.inst !== 'ukulele') continue;
        var midi = clamp(Math.round(eff.midi), 12, 120);
        if (seen[midi]) continue;
        seen[midi] = 1;
        var sfn = soundfontName(eff.inst);
        if (sfn && SF[sfn] && SF[sfn].status === 'ready') continue;
        try { ksBuffer(c, midi); n++; } catch (err) {}
      }
      return n;
    }

    /* ---------------------------------------------------------------- 곡 넣기 */

    function setScore(score, opts) {
      opts = opts || {};
      if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
      E.score = score;
      E.tempo = score.tempo || 90;
      var starts = S.measureStarts(score);
      E.measureStarts = starts;
      E.totalQ = starts[starts.length - 1] || 0;
      E.measureTs = [];
      for (var i = 0; i + 1 < starts.length; i++) {
        var ts = null;
        for (var k = 0; k < score.parts.length; k++) {
          var m = score.parts[k].measures[i];
          if (m) { ts = m.ts; break; }
        }
        E.measureTs.push(ts || score.ts || [4, 4]);
      }
      var keep = {};
      E.parts.forEach(function (p) { keep[p.id] = p; });
      var roleMix = !!(score.meta && score.meta.roles);
      E.parts = score.parts.map(function (p, i) {
        var old = keep[p.id];
        return {
          id: p.id, name: p.name, inst: p.inst, saxType: p.saxType || null, role: p.role || null,
          planRole: p.planRole || null,
          mute: old ? old.mute : (opts.muteAll && i > 0),
          solo: old ? old.solo : false,
          volume: old ? old.volume : (opts.volumes && opts.volumes[i] != null ? opts.volumes[i]
            : (roleMix ? roleVol(p) : defVol(p.inst))),
          octave: old ? old.octave : 0,
          transpose: old ? old.transpose : 0,
          gain: old && old.gain && old.gain.context === E.ctx ? old.gain : null,
          pan: old && old.pan && old.pan.context === E.ctx ? old.pan : null
        };
      });
      E.q0 = 0; E.curQ = 0;
      build();
      if (E.playing) { stop(); play(); }
      else if (E.ctx) warmSynth();
    }

    function partGain(i) {
      var c = ctx(); if (!c) return null;
      var p = E.parts[i];
      if (!p) return null;
      if (!p.gain || p.gain.context !== c) {
        p.gain = c.createGain();
        p.route = routePart(c, p.gain, E.master, p.inst, i, p.role);
        p.pan = p.route ? p.route.pan : null;
      }
      /* 음마다 게인을 다시 걸면 파트가 많을 때 예약이 밀립니다.
         들리는 상태·음량이 바뀐 파트만 갱신합니다. */
      var anySolo = E.parts.some(function (x) { return x.solo; });
      var audible = !E.metroOnly && !p.mute && (!anySolo || p.solo);
      var target = audible ? p.volume : 0.0001;
      if (p._gainTarget !== target) {
        p._gainTarget = target;
        p.gain.gain.setTargetAtTime(target, c.currentTime, 0.02);
      }
      return p.gain;
    }

    function refreshGains() {
      for (var i = 0; i < E.parts.length; i++) partGain(i);
    }

    function build() {
      var meters = E.parts.map(function (p) { return { transpose: p.transpose, octave: p.octave }; });
      var ev = collectEvents(E.score, meters, E.transpose);
      E.plan = humanizePlan(ev, { humanize: E.humanize });
      E.events = ev;
      /* 메트로놈: 마디마다 박자만큼 */
      var met = [];
      var starts = E.measureStarts;
      for (var i = 0; i + 1 < starts.length; i++) {
        var ts = E.measureTs[i] || [4, 4];
        var beats = ts[0], unit = 4 / ts[1];
        for (var b = 0; b < beats; b++) {
          met.push({ q: starts[i] + b * unit, accent: b === 0 });
        }
      }
      met.sort(function (a, b) { return a.q - b.q; });
      E.metroEvents = met;
    }

    function rebuildFrom() {
      build();
      if (E.playing) {
        var q = curQ();
        E.q0 = q;
        E.t0 = ctx().currentTime + START_DELAY();
        E.nextEv = firstEvAt(q);
        E.nextMet = firstMetAt(q);
      }
    }

    function secOfQ(q) { return q * 60 / Math.max(20, E.tempo) / E.rate; }
    function curQ() {
      if (!E.playing) return E.curQ;
      var c = E.ctx; if (!c) return E.q0;
      if (E.starting) return E.playFrom;     /* 시작 대기 중에는 시작점에 머무름 */
      return E.q0 + Math.max(0, (c.currentTime - E.t0)) * Math.max(20, E.tempo) * E.rate / 60;
    }

    function firstEvAt(q) {
      var i = 0;
      while (i < E.events.length && E.events[i].q < q - 0.0001) i++;
      return i;
    }
    function firstMetAt(q) {
      var i = 0;
      while (i < E.metroEvents.length && E.metroEvents[i].q < q - 0.0001) i++;
      return i;
    }

    /* 마디 번호 → 시작 q */
    function measureIndexAt(q) {
      var starts = E.measureStarts, mi = 0;
      for (var i = 0; i + 1 < starts.length; i++) { if (q >= starts[i] - 1e-6) mi = i; }
      return mi;
    }

    /* 예비박 — 시작 마디의 박자표에 맞춰 강·약박 클릭을 한(또는 두) 마디 냅니다 */
    function buildCountEvents(countQ) {
      var out = [];
      if (!countQ) return out;
      var mi = measureIndexAt(E.playFrom);
      var ts = E.measureTs[mi] || [4, 4];
      var beats = ts[0], unit = 4 / ts[1];
      var bars = Math.max(1, Math.round(countQ / (beats * unit)));
      for (var bar = 0; bar < bars; bar++) {
        for (var b = 0; b < beats; b++) {
          out.push({ q: -countQ + bar * beats * unit + b * unit, accent: b === 0 });
        }
      }
      return out;
    }

    function killActive() {
      var c = E.ctx; if (!c) return;
      var stopAt = (c.currentTime || 0) + 0.015;
      E.active.forEach(function (a) { try { a.node.stop(stopAt); } catch (e) { try { a.node.stop(0); } catch (e2) {} } });
      E.active = [];
    }

    /* --------------------------------------------------------------- 재생 */

    /* 재생에 필요한 악기·음 집합 — 파트 악기(분류 덮어쓰기 반영)별로 모읍니다 */
    function neededSamples(fromQ) {
      var byInst = {};
      E.events.forEach(function (e) {
        if (e.q < fromQ - 0.0001) return;
        var eff = effectiveNote(E.categoryInst, E.writtenTranspose, E.saxType, e, E.parts[e.part]);
        if (eff.inst === 'drums' || smHas(eff.inst) || !soundfontName(eff.inst, eff.saxType)) return;
        var key = eff.inst + '|' + (eff.saxType || '');
        var slot = byInst[key] || (byInst[key] = { inst: eff.inst, saxType: eff.saxType, midis: {} });
        slot.midis[clamp(Math.round(eff.midi), 12, 120)] = true;
      });
      return Object.keys(byInst).map(function (key) {
        var slot = byInst[key];
        return { inst: slot.inst, saxType: slot.saxType, midis: Object.keys(slot.midis).map(Number) };
      });
    }

    /* 재생 직전에 쓰일 샘플 버퍼를 미리 만듭니다.
       base64 → Float32 변환을 연주 중에 하면 그 순간 스케줄이 밀립니다. */
    function smWarm(c) {
      if (!SM || !E.events.length) return 0;
      var n = 0, seen = {};
      for (var i = 0; i < E.events.length && n < 400; i++) {
        var e = E.events[i];
        var eff = effectiveNote(E.categoryInst, E.writtenTranspose, E.saxType, e, E.parts[e.part]);
        if (!smHas(eff.inst)) continue;
        var pick = smPick(eff.inst, clamp(Math.round(eff.midi), 12, 120), e.vel);
        if (!pick || pick._buf) continue;
        var key = eff.inst + ':' + pick.m;
        if (seen[key]) continue;
        seen[key] = 1;
        if (smBuffer(c, pick)) n++;
      }
      return n;
    }

    function play(fromQ, opts) {
      var c = ctx(); if (!c) return false;
      if (E.playing) return true;
      if (!E.events.length && !(E.metro && E.metroEvents.length)) return false;
      var q = (fromQ != null ? fromQ : (E.paused ? E.curQ : E.q0));
      if (q < 0) q = E.playFrom || 0;                 // 예비박 도중 멈췄다면 처음부터
      if (q >= E.totalQ - 0.001) q = 0;
      E.playFrom = q;
      var countQ = 0;
      if (E.countIn > 0 && !(opts && opts.noCount)) {
        var mi = measureIndexAt(q);
        var ts = E.measureTs[mi] || [4, 4];
        countQ = (ts[0] * 4 / ts[1]) * Math.max(1, E.countIn | 0);
      }
      E.countQ = countQ;
      E.countEvents = buildCountEvents(countQ);
      E.nextCnt = 0;
      E.q0 = q - countQ;
      E.nextEv = firstEvAt(q);
      E.nextMet = firstMetAt(q);
      E.playing = true; E.paused = false;
      E.curQ = q;
      E.stats.voices = 0; E.stats.clicks = 0; E.stats.sampleVoices = 0;
      try { smWarm(c); } catch (e) {}
      E.diag.minMargin = 9; E.diag.maxGap = 0; E.diag.maxSchedMs = 0; E.diag.underruns = 0;
      E.diag.ticks = 0; E.diag.lastTick = 0; E.diag.stalls = 0; E.diag.eco = 0;
      E.load = 0; E.eco = false;
      refreshGains();
      var token = ++E.playToken;
      var begin = function () {
        if (!E.playing || token !== E.playToken) return;   /* 기다리는 동안 멈췄으면 취소 */
        E.starting = false;
        /* 모든 파트가 하나의 공통 시작 시각(t0)으로 동시에 출발합니다.
           1.7.10 — t0 는 반드시 ‘살아 있는 오디오 시계’ 위에서 잡습니다. */
        E.t0 = c.currentTime + (START_DELAY());
        E.nextEv = firstEvAt(q);
        E.nextMet = firstMetAt(q);
        E.nextCnt = 0;
        warmGraph(c, E.t0);
        startTimer();
        startUI();
        /* 첫 음(박 0)을 타이머를 기다리지 않고 바로 예약합니다 —
           예전에는 첫 틱(80ms)·화면 프레임을 기다리다 첫 박이 늦거나 빠졌습니다. */
        schedule();
        if (E.onTick) E.onTick(state());
      };
      /* 1.7.10 — 예전에는 사운드폰트(원거리) 샘플을 최대 2.5초 기다렸다가 시작해서
         ‘메트로놈을 켜면 첫 음이 한참 없다’는 느낌을 주었습니다.
         이제는 기다리지 않고 바로 시작하며(내장 샘플·화성음으로 대신 울림),
         사운드폰트는 뒤에서 받아 오면 그다음 음부터 저절로 쓰입니다. */
      if (!(opts && opts.noPreload)) {
        var need = neededSamples(q);
        if (need.length && !samplesReadySync(need)) {
          try { preloadSamples(need, c); } catch (e) {}
        }
      }
      /* AudioContext 가 잠들어(suspended) 있으면 시계가 흐르지 않습니다.
         resume() 이 끝난 뒤에 t0 를 잡아 첫 음이 ‘과거’로 밀리지 않게 합니다. */
      E.starting = true;
      E.t0 = c.currentTime + 3600;    /* 시작 전에는 curQ를 시작점에 고정 */
      startUI();
      if (E.onTick) E.onTick(state());
      if (c.state === 'running') { begin(); }
      else { resumeCtx(c).then(begin, begin); }
      return true;
    }

    /* 1.7.10 — AudioContext 살리기: resume() 반환 Promise 를 기다리고,
       브라우저가 안 물어주면 300ms 후 그대로 진행합니다. */
    function resumeCtx(c) {
      if (!c || c.state === 'running') return Promise.resolve();
      try {
        var p = c.resume();
        if (p && typeof p.then === 'function') {
          return Promise.race([p, new Promise(function (res) { setTimeout(res, 300); })])
            .then(function () {}, function () {});
        }
      } catch (e) {}
      return new Promise(function (res) { setTimeout(res, 30); });
    }

    /* 오디오 그래프 사전 워밍업 — 무음 소스 하나를 지금 통과시켜
       첫 음 때 그래프가 처음 열리며 생기는 지연을 없앱니다. */
    function warmGraph(c, at) {
      try {
        if (!c.createBuffer || !E.mix) return;
        var b = c.createBuffer(1, 64, c.sampleRate || 44100);
        var src = c.createBufferSource(); src.buffer = b;
        var g = c.createGain(); g.gain.value = 0;
        src.connect(g); g.connect(E.mix.input);
        /* 시작 시각(t0)에 맞춰 무음 소스를 통과시켜 — 첫 음보다 먼저 그래프가 열립니다 */
        src.start(Math.max(c.currentTime, at || c.currentTime));
      } catch (e) {}
    }

    function pause() {
      if (!E.playing) return false;
      E.curQ = E.starting ? E.playFrom : curQ();
      E.playing = false; E.paused = true; E.starting = false; E.playToken++;
      stopTimer();
      cancelAnimationFrame(E.raf);
      killActive();
      if (E.onTick) E.onTick(state());
      return true;
    }

    function stop() {
      E.curQ = 0; E.q0 = 0; E.playing = false; E.paused = false; E.starting = false; E.playToken++;
      E.countQ = 0; E.countEvents = []; E.nextCnt = 0;
      stopTimer();
      cancelAnimationFrame(E.raf);
      killActive();
      if (E.onTick) E.onTick(state());
      return true;
    }

    function seekQ(q, opts) {
      q = Math.max(0, Math.min(E.totalQ, q));
      var was = E.playing;
      if (was) { E.playing = false; E.starting = false; E.playToken++; stopTimer(); killActive(); }
      E.q0 = q; E.curQ = q;
      /* 재생 중 이동은 끊기지 않게 샘플 대기를 건너뜁니다 */
      if (was) play(q, Object.assign({}, opts, { noPreload: true }));
      else if (E.onTick) E.onTick(state());
    }
    function seekMeasure(i) {
      i = Math.max(0, Math.min(E.measureStarts.length - 2, i | 0));
      seekQ(E.measureStarts[i] || 0);
    }

    function setRate(r) {
      r = Math.max(0.4, Math.min(1.8, r));
      var q = E.starting ? E.playFrom : curQ();
      var was = E.playing;
      if (was) { E.playing = false; E.starting = false; E.playToken++; stopTimer(); killActive(); }
      E.rate = r;
      E.q0 = was ? q : E.curQ;
      if (was) { E.paused = true; play(E.q0, { noPreload: true }); }
      else if (E.onTick) E.onTick(state());
    }

    function setMetronome(on) { E.metro = E.metroOnly ? true : !!on; }

    /* 1.7.11 — 재생 중 템포 즉시 변경: 지금 박(q)에서 새 기준 시각(t0)을 잡고
       새 빠르기로 다음 음을 다시 예약합니다(이미 예약해 둔 1.2초 앞 음은 끊고 다시 잡음). */
    function setTempo(bpm) {
      bpm = clamp(Math.round(bpm) || E.tempo, 30, 240);
      if (bpm === E.tempo) return E.tempo;
      var wasPlaying = E.playing && !E.starting;
      var q = wasPlaying ? curQ() : E.curQ;
      E.tempo = bpm;
      if (wasPlaying) {
        var c = E.ctx;
        killActive();
        E.q0 = q; E.t0 = c.currentTime + 0.02;
        E.nextEv = firstEvAt(q); E.nextMet = firstMetAt(q);
        E.countQ = 0; E.countEvents = []; E.nextCnt = 0;
        schedule();
      }
      if (E.onTick) E.onTick(state());
      return E.tempo;
    }

    /* 1.7.11 — 음색 전환: 'orchestra'(원음 오케스트라, 기본) ↔ 'bell'(맑은 벨·합주: 주선율=청명한 벨, 나머지=원음 오케스트라).
       다음 예약(최대 1.2초 뒤)부터 새 음색이 적용됩니다. */
    function setVoice(v) {
      v = (v === 'bell') ? 'bell' : 'orchestra';
      E.voice = v;
      if (E.onTick) E.onTick(state());
      return E.voice;
    }

    /* 메트로놈만 모드 — 악기 소리는 모두 끄고 강박·약박 클릭만 냅니다 */
    function setMetroOnly(on) {
      on = !!on;
      if (E.metroOnly === on) return;
      E.metroOnly = on;
      if (on) {
        E.metro = true;
        killActive();
      }
      refreshGains();
      if (E.onTick) E.onTick(state());
    }

    /* 자연 연주(강약·울림) 켜기/끄기 — 끄면 정박·같은 세기로 기계적으로 */
    function setHumanize(on) {
      on = !!on;
      E.humanize = on;
      if (E.mix && E.ctx) {
        try { E.mix.wet.gain.setTargetAtTime(on ? E.mix.wetLevel : E.mix.wetLevel * 0.35, E.ctx.currentTime, 0.06); } catch (e) {}
      }
      rebuildFrom();
      if (E.onTick) E.onTick(state());
      return E.humanize;
    }

    function setGlobalTranspose(n) { E.transpose = n | 0; rebuildFrom(); }
    function setPart(i, patch) {
      var p = E.parts[i]; if (!p) return;
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
      if (patch.inst && E.ctx && !smHas(patch.inst)) loadSoundfont(patch.inst, E.ctx, p.saxType);
      if (patch.transpose != null || patch.octave != null) rebuildFrom();
      else refreshGains();
    }

    /* 다음 예약 시각까지 남은 여유(초) — 이 값이 0 아래로 가면 오디오가 굶습니다 */
    function marginNow() {
      if (E.nextEv >= E.events.length) return 9;
      var secQ = 60 / Math.max(20, E.tempo) / E.rate;
      var e = E.events[E.nextEv];
      return (E.t0 + (e.q - E.q0) * secQ + (e.delay || 0)) - (E.ctx ? E.ctx.currentTime : 0);
    }

    function nowMs() {
      return (global.performance && global.performance.now) ? global.performance.now() : Date.now();
    }

    /* 틱 간격·예약 여유 기록 — 테스트가 ‘소리 끊김’을 숫자로 확인합니다 */
    function diagTick(perf) {
      var d = E.diag;
      if (d.lastTick) {
        var gap = perf - d.lastTick;
        d.lastGap = gap;
        if (gap > d.maxGap) d.maxGap = gap;
        if (gap > 400) d.stalls = (d.stalls || 0) + 1;
      }
      d.lastTick = perf;
      d.ticks++;
      var m = marginNow();
      if (m < d.minMargin) d.minMargin = m;
      if (m < 0.02) d.underruns++;
    }

    /* 합주 밀도에 따른 경량 모드 — 음 하나에 만드는 노드·필터 수를 줄입니다.
       화음이 빽빽할 때만 켜지므로 평소 음색은 그대로입니다.
       메인 스레드가 크게 막혔을 때(화면 그리기·GC)도 잠시 켭니다. */
    function updateLoad(now) {
      var dt = Math.min(0.5, Math.max(0, now - (E.lastSched || now)));
      E.lastSched = now;
      E.load = (E.load || 0) * Math.exp(-dt / 0.8);
      if ((E.diag.lastGap || 0) > 90) E.ecoUntil = nowMs() + 2500;
      var heavy = E.load > ECO_LOAD || nowMs() < (E.ecoUntil || 0);
      if (!E.eco && heavy) { E.eco = true; E.diag.eco++; }
      else if (E.eco && !heavy) E.eco = false;
    }

    function schedule() {
      var c = E.ctx; if (!c || !E.playing || E.starting) return;
      var perf = nowMs();
      diagTick(perf);
      updateLoad(c.currentTime);
      /* 화면 그리기로 메인 스레드가 잠깐 밀려도 예약이 과거로 떨어지지 않게 넉넉히 잡습니다.
         1.7.3 — 0.45초 → 0.75초. 틱이 한 번 밀려도 다음 틱이 덮어 줍니다. */
      var horizon = c.currentTime + LOOKAHEAD;
      var secQ = 60 / Math.max(20, E.tempo) / E.rate;
      /* 예비박 클릭 — 곡이 시작되기 전 한 마디를 셉니다 */
      if (E.countQ > 0) {
        while (E.nextCnt < E.countEvents.length) {
          var ce = E.countEvents[E.nextCnt];
          var wc = E.t0 + (ce.q - E.q0) * secQ;
          if (wc > horizon) break;
          click(wc, ce.accent);
          E.stats.clicks++;
          E.nextCnt++;
        }
        if (curQ() >= E.playFrom - 1e-6) E.countQ = 0;
      }
      var gains = null;
      var before = E.nextEv;
      /* 1.7.12 — 박자(e.q) 단위 동시 스케줄링: 같은 q 에 속한 모든 파트의 음은
         하나의 when 으로 함께 예약한다. 지연 클램핑(when < currentTime+0.004)이 걸려도
         같은 박자의 일부만 늦게 밀려 쪼개지는 일이 없습니다. */
      while (E.nextEv < E.events.length) {
        var e0 = E.events[E.nextEv];
        var when = E.t0 + (e0.q - E.q0) * secQ;
        if (when > horizon) break;
        var gEnd = E.nextEv + 1;
        while (gEnd < E.events.length && Math.abs(E.events[gEnd].q - e0.q) < 1e-6) gEnd++;
        /* 이미 30ms 넘게 지난 박자는 통째로 건너뛴다 — 여러 음이 지금 시각에 몰려 화음처럼 뭉치는 것 방지 */
        if (when < c.currentTime - 0.03) { E.nextEv = gEnd; continue; }
        if (when < c.currentTime + 0.004) when = c.currentTime + 0.004;
        if (!E.metroOnly) {
          for (var gv = E.nextEv; gv < gEnd; gv++) {
            var e = E.events[gv];
            if (!gains) gains = E.parts.map(function (_, i) { return partGain(i); });
            var gi = gains[e.part];
            if (gi) {
              var eff = effectiveNote(E.categoryInst, E.writtenTranspose, E.saxType, e, E.parts[e.part]);
              voice(E.ctx, gi, eff.inst, eff.midi, when, e.dur * secQ, e.vel, {
                legato: e.legato, stop: reg, saxType: eff.saxType, eco: E.eco,
                role: e.role, lead: e.lead, st: e.st, ac: e.ac,
                bell: E.voice === 'bell' && !!e.lead,
                onSample: function () { E.stats.sampleVoices++; }
              });
              E.stats.voices++;
            }
          }
        }
        E.nextEv = gEnd;
      }
      E.load = (E.load || 0) + (E.nextEv - before);
      if (E.metro) {
        while (E.nextMet < E.metroEvents.length) {
          var m = E.metroEvents[E.nextMet];
          var w = E.t0 + (m.q - E.q0) * secQ;
          if (w > horizon) break;
          click(w, m.accent);
          E.stats.clicks++;
          E.nextMet++;
        }
      }
      /* 1.7.11 — 끝난 노드 정리(disconnect). 매 틱마다 until 이 지난 노드만 분리합니다. */
      if (E.active.length) pruneActive(c.currentTime - 0.05);
      var spent = nowMs() - perf;
      if (spent > E.diag.maxSchedMs) E.diag.maxSchedMs = spent;
      if (curQ() > E.totalQ + 0.25) { stop(); return; }
    }

    function click(when, accent) {
      var c = ctx(); if (!c) return;
      var t = Math.max(when, c.currentTime + 0.001);
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(accent ? 1568 : 1046, t);
      o.frequency.exponentialRampToValueAtTime(accent ? 1180 : 800, t + 0.05);
      g.gain.setValueAtTime(FLOOR, t);
      g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.003);
      g.gain.exponentialRampToValueAtTime(FLOOR, t + 0.055);
      o.connect(g); g.connect(E.metroGain);
      o.start(t); try { o.stop(t + 0.08); } catch (e) {} reg(o, t + 0.08);
      var n = c.createBufferSource();
      n.buffer = noise(c, 0.02);
      var nf = c.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = accent ? 3000 : 2100; nf.Q.value = 1.2;
      var ng = c.createGain();
      ng.gain.setValueAtTime(accent ? 0.13 : 0.08, t);
      ng.gain.exponentialRampToValueAtTime(FLOOR, t + 0.02);
      n.connect(nf); nf.connect(ng); ng.connect(E.metroGain);
      n.start(t); try { n.stop(t + 0.06); } catch (e) {} reg(n, t + 0.05);
    }

    /* --------------------------------------------------------- 스케줄러 타이머
       Worker 시계 + 드리프트 보정 setTimeout 두 길로 깨우고, 화면 rAF 루프
       에서도 한 번씩 확인합니다. 어느 쪽이 먼저 오든 schedule() 은 같은
       자리에서 이어 가므로 중복 호출은 무해합니다. */
    var schedFn = null;
    function startTimer() {
      stopTimer();
      schedFn = function () { if (E.playing && !E.starting) schedule(); };
      WAKE.subscribe(schedFn);
      E.timer = { h: null, t0: nowMs() };
      tickLater(TICK_MS);
    }
    function stopTimer() {
      if (schedFn) { WAKE.unsubscribe(schedFn); schedFn = null; }
      if (E.timer && E.timer.h) clearTimeout(E.timer.h);
      E.timer = null;
    }
    function tickLater(ms) {
      if (!E.timer) return;
      if (E.timer.h) clearTimeout(E.timer.h);
      E.timer.h = setTimeout(function () {
        if (!E.timer || !E.playing || E.starting) return;
        schedule();
        var lag = (nowMs() - E.timer.t0) % TICK_MS;
        tickLater(Math.max(12, TICK_MS - lag));
      }, ms || TICK_MS);
    }

    function startUI() {
      cancelAnimationFrame(E.raf);
      /* 화면 틱은 초당 30장이면 충분합니다. 60장으로 SVG 속성을 다시 쓰면
         메인 스레드가 그리기에 몰려 예약이 밀립니다. */
      var UI_MS = 33;
      var lastUI = 0;
      var loop = function (ts) {
        if (!E.playing && !E.starting) return;
        var t = typeof ts === 'number' ? ts : nowMs();
        /* 같은 프레임에서 예약도 한 번 — 타이머가 스로틀됐을 때의 보험 */
        if (E.playing && !E.starting) schedule();
        if (t - lastUI >= UI_MS) {
          lastUI = t;
          var s = state();
          if (E.playing) E.curQ = s.q;
          if (E.onTick) E.onTick(s);
        }
        E.raf = requestAnimationFrame(loop);
      };
      E.raf = requestAnimationFrame(loop);
    }

    function state() {
      var q = E.playing ? curQ() : E.curQ;
      var starts = E.measureStarts;
      var mi = 0;
      for (var i = 0; i + 1 < starts.length; i++) { if (q >= starts[i] - 1e-6) mi = i; }
      var start = starts[mi] || 0;
      var end = starts[mi + 1] != null ? starts[mi + 1] : start + 4;
      var frac = end > start ? Math.max(0, Math.min(1, (q - start) / (end - start))) : 0;
      var ts = E.measureTs[mi] || [4, 4];
      var beatInBar = Math.floor((q - start) / (4 / ts[1])) + 1;
      return {
        q: q, measure: mi, measureCount: Math.max(1, starts.length - 1),
        beat: Math.min(ts[0], Math.max(1, beatInBar)), beats: ts[0],
        frac: frac, sec: secOfQ(q), total: secOfQ(E.totalQ),
        measureStart: start, measureEnd: end,
        counting: E.countQ > 0, countIn: E.countIn,
        playing: E.playing, starting: !!E.starting,
        rate: E.rate, tempo: E.tempo, metroOnly: E.metroOnly,
        humanize: E.humanize, voice: E.voice
      };
    }

    var api = {
      setScore: setScore, play: play, pause: pause, stop: stop,
      seekQ: seekQ, seekMeasure: seekMeasure, setRate: setRate,
      setMetronome: setMetronome, setMetroOnly: setMetroOnly, setGlobalTranspose: setGlobalTranspose,
      setHumanize: setHumanize, setVoice: setVoice, setTempo: setTempo,
      setCountIn: function (n) { E.countIn = Math.max(0, Math.min(2, n | 0)); if (E.onTick) E.onTick(state()); return E.countIn; },
      get countIn() { return E.countIn; },
      setPart: setPart, refreshGains: refreshGains, state: state,
      measureQ: function (i) { return E.measureStarts[Math.max(0, Math.min(E.measureStarts.length - 1, i | 0))] || 0; },
      build: build, parts: function () { return E.parts; },
      stats: function () {
        return {
          voices: E.stats.voices, clicks: E.stats.clicks, sampleVoices: E.stats.sampleVoices,
          metroOnly: E.metroOnly, metro: E.metro, humanize: E.humanize,
          reverb: !!E.mix, wet: E.mix ? E.mix.wetLevel : 0,
          guitarReady: sampleStatus('guitar').status === 'ready', guitarCount: sampleStatus('guitar').decoded,
          categoryInst: E.categoryInst, saxType: E.saxType, writtenTranspose: E.writtenTranspose,
          lookahead: LOOKAHEAD, tickMs: TICK_MS, voice: E.voice, eco: !!E.eco, load: Math.round(E.load || 0),
          activeNodes: E.active.length,
          workerTimer: WAKE.worker(), latency: E.ctx ? (E.ctx.baseLatency || 0) : 0,
          state: E.ctx ? E.ctx.state : 'none',
          diag: { ticks: E.diag.ticks, maxGap: Math.round(E.diag.maxGap * 10) / 10,
                  maxSchedMs: Math.round(E.diag.maxSchedMs * 100) / 100,
                  minMargin: Math.round(E.diag.minMargin * 1000) / 1000,
                  underruns: E.diag.underruns, eco: E.diag.eco, stalls: E.diag.stalls || 0, pruned: E.diag.pruned || 0 }
        };
      },
      get humanize() { return E.humanize; },
      get voice() { return E.voice; }, set voice(v) { setVoice(v); },
      get metroOnly() { return E.metroOnly; }, set metroOnly(v) { setMetroOnly(v); },
      get rate() { return E.rate; }, set rate(v) { setRate(v); },
      get tempo() { return E.tempo; },
      get playing() { return E.playing; },
      get onTick() { return E.onTick; }, set onTick(fn) { E.onTick = fn; },
      setCategoryInstrument: function (inst, opts) { return setCategoryInstrument(inst, opts); },
      setSaxType: function (type) { return setSaxType(type, E.ctx); },
      _E: E
    };
    ENGINES.push(E);
    return api;
  }

  global.ScoreAudio = {
    create: create,
    renderOffline: renderOffline,
    loadGuitarSamples: loadGuitarSamples,
    preloadInstrument: loadSoundfont,
    sampleStatus: sampleStatus,
    setCategoryInstrument: setCategoryInstrument,
    setSaxType: setSaxType,
    saxTranspose: saxTranspose,
    effectiveNote: effectiveNote,
    trebleFromBass: trebleFromBass,
    previewInstrument: previewInstrument,
    soundfontName: soundfontName,
    sampleInfo: function () { return sampleStatus('guitar'); },
    makeIR: makeIR,
    plan: function (score, o) {
      var evs = collectEvents(score, null, (o && o.transpose) || 0);
      var stats = humanizePlan(evs, { humanize: !o || o.humanize !== false, seed: o && o.seed });
      var tempo = (o && o.tempo) || score.tempo || 90;
      var spq = 60 / tempo;
      evs.forEach(function (e) { e.when = e.q * spq + e.delay; });
      stats.simulSpreadMs = simulSpreadMsOf(evs);
      stats.maxAbsDelayMs = +(evs.reduce(function (a, e) { return Math.max(a, Math.abs(e.delay || 0)); }, 0) * 1000).toFixed(4);
      return { events: evs, stats: stats };
    }
  };
})(window);
