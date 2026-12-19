/*!
 * GuitarPitch v2 — 클래식기타 홈티처 1.32 · 실시간 기타 튜너용 고정밀 피치 검출 엔진
 * ------------------------------------------------------------------------------
 *  사용자 요청(2026-12-19): "GuitarTuna 앱의 음이 가장 정확했어 그앱의 기능 꼭 따라해주고
 *  음정 꼭 반영" — GuitarTuna 급 정밀도를 목표로 엔진을 다시 썼습니다.
 *
 *  · McLeod Pitch Method (MPM, NSDF 정규화 자기상관 + key maximum + 포물선 보간) 를 기본으로,
 *    YIN(CMND, 2002) 을 폴백으로 둡니다(둘 다 포물선 보간 포함).
 *  · 분석 창은 2048 이하가 아니라 4096샘플(통화용 8192 버퍼의 최근 절반) 이상 — 48 kHz 에서
 *    E2 82.4 Hz 의 7주기를 담아 저음현 정밀도를 확보합니다.
 *  · 옥타브(배음) 튐 억제: MPM key maximum 선택 + 배음 합(Goertzel) 검사로 2배음 오인식
 *    (특히 6번줄 E2·5번줄 A2)을 되돌립니다.
 *  · sampleRate 는 호출자가 넘긴 실제 레이트(44100 · 48000 등)를 그대로 씁니다 — 하드코딩 없음.
 *  · 브라우저(window.GuitarPitch)와 Node(module.exports) 양쪽에서 동작합니다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.GuitarPitch = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  /* 표준 6현 주파수 (A4=440Hz 12평균율) — 참고용 표 */
  var STANDARD_A4_440 = { E2: 82.406889, A2: 110.000000, D3: 146.832384, G3: 195.997718, B3: 246.941651, E4: 329.627557 };

  function rms(buf, len, off) {
    var n = buf.length, s = 0, i, v;
    off = off || 0;
    if (len && len < n) { n = len; }
    if (!n) { return 0; }
    for (i = off; i < off + n; i++) { v = buf[i]; s += v * v; }
    return Math.sqrt(s / n);
  }

  function median(arr) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  function midiOf(freq, a4) {
    return 69 + 12 * Math.log2(freq / (a4 || 440));
  }

  function centsBetween(freq, target) {
    return 1200 * Math.log2(freq / target);
  }

  function standingFreq(midi, a4) {
    return (a4 || 440) * Math.pow(2, (midi - 69) / 12);
  }

  function noteName(midi) {
    var m = Math.round(midi);
    return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }

  /* 포물선 보간: f[i-1], f[i], f[i+1] 사이의 꼭짓점 위치(-0.5~0.5) */
  function parabola(y0, y1, y2) {
    var d = y0 - 2 * y1 + y2;
    if (!d || !isFinite(d)) { return 0; }
    var s = (y0 - y2) / (2 * d);
    if (!isFinite(s) || s > 0.5 || s < -0.5) { return 0; }
    return s;
  }

  /* 한 주파수의 세기(Goertzel) — 옥타브 가드의 배음 합에 쓴다 */
  function goertzel(buf, off, len, sr, f) {
    var w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w), s1 = 0, s2 = 0, i, s0;
    for (i = 0; i < len; i++) { s0 = buf[off + i] + c * s1 - s2; s2 = s1; s1 = s0; }
    return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / len;
  }

  function harmonicScore(buf, off, len, sr, f, fmax) {
    var score = 0, k, fk;
    for (k = 1; k <= 6; k++) {
      fk = f * k;
      if (fk > fmax * 1.6 || fk > sr * 0.45) { break; }
      score += goertzel(buf, off, len, sr, fk) / Math.pow(k, 0.8);
    }
    return score;
  }

  /* ------------------------------------------------------------------ MPM
     McLeod & Wyvill(2005) — 정규화 제곱차 함수(NSDF)의 key maximum 중
     가장 큰 것의 80% 이상인 첫 봉우리를 기본 주기로 본다.
     감쇠하는 현을 다루도록 NSDF 는 구간 에너지로 정규화되며,
     결과는 포물선 보간으로 정수 지연 사이를 메운다. */
  function detectMPM(buf, sampleRate, opt, out) {
    var n = buf.length;
    var minFreq = opt.minFreq || 55, maxFreq = opt.maxFreq || 1500;
    var W = Math.min(opt.window || 4096, n - 1);
    var off = n - W;                                  /* 최근 W 샘플 */
    var tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    var tauMax = Math.min(Math.floor(sampleRate / minFreq), W - 8);
    if (tauMax <= tauMin + 2) { return false; }

    /* 제곱 누적합: m(tau) = sum x[j]^2 + x[j+tau]^2 (j = 0 .. W-1-tau) */
    var sq = new Float64Array(W + 1);
    var i;
    for (i = 0; i < W; i++) { sq[i + 1] = sq[i] + buf[off + i] * buf[off + i]; }
    var totalSq = sq[W];
    if (totalSq <= 1e-12) { return false; }

    var nsdf = new Float64Array(tauMax + 2);
    var tau, j, acf, m, v;
    for (tau = 1; tau <= tauMax + 1 && tau <= W - 2; tau++) {
      acf = 0;
      var lim = W - tau;
      for (j = 0; j < lim; j++) { acf += buf[off + j] * buf[off + j + tau]; }
      m = sq[lim] + (totalSq - sq[tau]);
      v = m > 1e-12 ? (2 * acf / m) : 0;
      nsdf[tau] = v;
    }

    /* key maxima: 양수 구간에서 n(tau-1) <= n(tau) >= n(tau+1) 인 봉우리 */
    var peaks = [], maxPeak = -1, t;
    for (t = Math.max(1, tauMin); t <= tauMax; t++) {
      if (nsdf[t] > 0 && nsdf[t] >= nsdf[t - 1] && nsdf[t] >= nsdf[t + 1]) {
        peaks.push(t);
        if (nsdf[t] > maxPeak) { maxPeak = nsdf[t]; }
      }
    }
    if (!peaks.length || maxPeak <= 0) { return false; }
    var cut = (opt.mpmThreshold != null ? opt.mpmThreshold : 0.8) * maxPeak;
    var best = -1;
    for (i = 0; i < peaks.length; i++) {
      if (nsdf[peaks[i]] >= cut) { best = peaks[i]; break; }
    }
    if (best < 0) { best = peaks[0]; }
    var y0 = nsdf[best - 1], y1 = nsdf[best], y2 = nsdf[best + 1];
    var shift = parabola(y0, y1, y2);
    var period = best + shift;
    if (!(period > 0)) { return false; }
    var freq = sampleRate / period;
    if (freq < minFreq * 0.97 || freq > maxFreq * 1.03) { return false; }
    out.freq = freq;
    out.period = period;
    out.clarity = Math.max(0, Math.min(1, y1));
    return true;
  }

  /* ------------------------------------------------------------------ YIN
     de Cheveigné & Kawahara(2002) — 누적평균정규화차분(CMND)의 첫 골짜기.
     MPM 이 약해 보일 때(봉우리 높이 < 0.45)의 폴백이며, 단독으로도 쓸 수 있다. */
  function detectYin(buf, sampleRate, opt, out) {
    var n = buf.length;
    var minFreq = opt.minFreq || 55, maxFreq = opt.maxFreq || 1500;
    var W = Math.min(opt.window || 4096, n - 1);
    var off = n - W;
    var tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    var tauMax = Math.min(Math.floor(sampleRate / minFreq), W - 8);
    if (tauMax <= tauMin + 2) { return false; }

    /* 차분 함수 d(tau): 누적 sum j=0..W-1-tau (x[j]-x[j+tau])^2 */
    var diff = new Float64Array(tauMax + 2);
    var tau, j, d, v;
    for (tau = 1; tau <= tauMax + 1 && tau <= W - 2; tau++) {
      d = 0;
      var lim = W - tau;
      for (j = 0; j < lim; j++) { v = buf[off + j] - buf[off + j + tau]; d += v * v; }
      diff[tau] = d;
    }
    /* CMND: d'(tau) = d(tau) / ((1/tau) * sum_{k=1..tau} d(k))  (tau=1 부터 누적) */
    var cmnd = new Float64Array(tauMax + 2);
    var run = 0;
    cmnd[0] = 1;
    for (tau = 1; tau <= tauMax + 1 && tau <= W - 2; tau++) {
      run += diff[tau];
      cmnd[tau] = run > 1e-12 ? (diff[tau] * tau / run) : 1;
    }

    var threshold = opt.threshold != null ? opt.threshold : 0.15;
    var best = -1;
    for (tau = Math.max(1, tauMin); tau <= tauMax; tau++) {
      if (cmnd[tau] < threshold) {
        while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) { tau++; }
        best = tau;
        break;
      }
    }
    if (best < 0) {
      var low = 1e9;
      for (tau = Math.max(1, tauMin); tau <= tauMax; tau++) {
        if (cmnd[tau] < low) { low = cmnd[tau]; best = tau; }
      }
      if (best < 0 || low > 0.5) { return false; }
    }
    var y0 = cmnd[best - 1], y1 = cmnd[best], y2 = cmnd[best + 1] != null ? cmnd[best + 1] : y1;
    var shift = parabola(y0, y1, y2);
    var period = best + shift;
    if (!(period > 0)) { return false; }
    var freq = sampleRate / period;
    if (freq < minFreq * 0.97 || freq > maxFreq * 1.03) { return false; }
    out.freq = freq;
    out.period = period;
    out.clarity = Math.max(0, 1 - y1);
    return true;
  }

  /**
   * 단일 프레임 피치 추정.
   * @param {Float32Array|number[]} buf 시간 영역 샘플 (모노, 8192샘플 권장)
   * @param {number} sampleRate 실제 샘플레이트 (44100 · 48000 …)
   * @param {object} [opt]
   *   { window:4096, minFreq:66, maxFreq:1200, threshold:0.15, silence:0,
   *     method:'mpm'|'yin', mpmThreshold:0.8, octaveGuard:true }
   * @returns {{freq:number, clarity:number, rms:number, period:number, method:string}}
   */
  function detect(buf, sampleRate, opt) {
    opt = opt || {};
    var out = { freq: 0, clarity: 0, rms: 0, period: 0, method: '' };
    var n = buf && buf.length || 0;
    if (!n || !sampleRate) { return out; }
    out.rms = rms(buf, n);
    if (opt.silence && out.rms < opt.silence) { return out; }

    var W = Math.min(opt.window || 4096, n - 1);
    if (W < 256) { return out; }
    var o = {
      window: W, minFreq: opt.minFreq || 55, maxFreq: opt.maxFreq || 1500,
      threshold: opt.threshold != null ? opt.threshold : 0.15,
      mpmThreshold: opt.mpmThreshold != null ? opt.mpmThreshold : 0.8
    };
    var ok = false;
    if (opt.method === 'yin') {
      ok = detectYin(buf, sampleRate, o, out); out.method = 'yin';
    } else {
      ok = detectMPM(buf, sampleRate, o, out); out.method = 'mpm';
      /* MPM 봉우리가 약하면(기타 현 감쇠 끝·소음) YIN 으로 한 번 더 본다 */
      if (!ok || out.clarity < 0.45) {
        var alt = { freq: 0, clarity: 0, rms: out.rms, period: 0, method: 'yin' };
        if (detectYin(buf, sampleRate, o, alt) && (!ok || alt.clarity > out.clarity)) {
          out.freq = alt.freq; out.period = alt.period; out.clarity = alt.clarity; out.method = 'yin';
          ok = true;
        }
      }
    }
    if (!ok) { out.freq = 0; return out; }

    /* ---- 옥타브(배음) 가드 ----
       한 옥타브 위(2배음)로 잡혔을 때: 반으로 내린 주파수의 배음 합이 더 크면 그쪽이 기본음.
       기타 줄은 배음이 촘촘해 6번줄 E2·5번줄 A2 에서 2배음(164.8·220 Hz)을 기본음으로
       잘못 잡기 쉬우므로, 배음 합을 가중(1/k^0.8)해 비교한다. */
    if (opt.octaveGuard !== false && out.freq > 0) {
      var half = out.freq / 2;
      if (half >= o.minFreq * 0.98 * 0.97 && half <= o.maxFreq) {
        var sFull = harmonicScore(buf, n - W, W, sampleRate, out.freq, o.maxFreq);
        var sHalf = harmonicScore(buf, n - W, W, sampleRate, half, o.maxFreq);
        if (sHalf > sFull * 1.15) {
          out.freq = half;
          out.period = sampleRate / half;
        }
      }
    }
    return out;
  }

  /* 같은 입력을 YIN 만으로도 볼 수 있게 공개(비교·검증용) */
  function detectYinOnly(buf, sampleRate, opt) {
    opt = opt || {};
    var out = { freq: 0, clarity: 0, rms: buf && buf.length ? rms(buf, buf.length) : 0, period: 0, method: 'yin' };
    if (!buf || !buf.length || !sampleRate) { return out; }
    var W = Math.min(opt.window || 4096, buf.length - 1);
    detectYin(buf, sampleRate, { window: W, minFreq: opt.minFreq || 55, maxFreq: opt.maxFreq || 1500,
      threshold: opt.threshold != null ? opt.threshold : 0.15 }, out);
    return out;
  }

  return {
    VERSION: '2.0',
    NAMES: NAMES,
    STANDARD_A4_440: STANDARD_A4_440,
    rms: rms,
    median: median,
    midiOf: midiOf,
    cents: centsBetween,
    standingFreq: standingFreq,
    noteName: noteName,
    detect: detect,
    detectYin: detectYinOnly
  };
});

/* 홈티처 호환 래퍼 — 앱(app.js)은 window.MPitch.detect(buf, sr, fmin, fmax) 를 부른다.
   GuitarPitch v2 (MPM 4096 + YIN 폴백 + 포물선 보간 + 옥타브 가드) 를 그대로 쓴다.
   sampleRate 는 호출자가 넘긴 실제 레이트(44100 · 48000 …) — 하드코딩 없음. */
(function () {
  'use strict';
  window.MPitch = window.MPitch || {};
  window.MPitch.detect = function (buf, sr, fmin, fmax) {
    var gp = window.GuitarPitch;
    if (!gp || !gp.detect) return { f: 0, rms: 0, clarity: 0 };
    var W = Math.min(4096, Math.floor((buf && buf.length || 0) / 2));
    var g = gp.detect(buf, sr, { window: W, minFreq: fmin || 80, maxFreq: fmax || 2000, threshold: 0.15, octaveGuard: true }) || {};
    return { f: +g.freq || 0, rms: +g.rms || 0, clarity: +g.clarity || 0 };
  };
})();
