/*!
 * GuitarPitch — 실시간 기타 튜너용 피치 검출 엔진
 * YIN (de Cheveigné & Kawahara, 2002) + 포물선 보간
 * 브라우저(window.GuitarPitch)와 Node(module.exports) 양쪽에서 동작합니다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.GuitarPitch = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  /* 제곱평균제곱근 — 입력 레벨(게이트)과 미터에 쓴다 */
  function rms(buf, len) {
    var n = buf.length;
    if (len && len < n) { n = len; }
    if (!n) { return 0; }
    var s = 0, i, v;
    for (i = 0; i < n; i++) { v = buf[i]; s += v * v; }
    return Math.sqrt(s / n);
  }

  function median(arr) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  /* 주파수 → MIDI 번호 (A4 기준 조율 반영) */
  function midiOf(freq, a4) {
    return 69 + 12 * Math.log2(freq / (a4 || 440));
  }

  /* 두 주파수 사이의 센트 차이 */
  function centsBetween(freq, target) {
    return 1200 * Math.log2(freq / target);
  }

  function noteName(midi) {
    var m = Math.round(midi);
    return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }

  /**
   * 단일 프레임 피치 추정.
   * @param {Float32Array|number[]} buf 시간 영역 샘플 (모노)
   * @param {number} sampleRate 샘플레이트 (Hz)
   * @param {object} [opt] { window, minFreq, maxFreq, threshold, silence }
   * @returns {{freq:number, clarity:number, rms:number, period:number}}
   */
  function detect(buf, sampleRate, opt) {
    opt = opt || {};
    var n = buf.length;
    var minFreq = opt.minFreq || 55;
    var maxFreq = opt.maxFreq || 1500;
    var W = Math.min(opt.window || 2048, Math.floor(n / 2));
    var out = { freq: 0, clarity: 0, rms: 0, period: 0 };
    if (!n || !sampleRate) { return out; }

    out.rms = rms(buf, n);
    if (W < 256) { return out; }

    var tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
    var tauMax = Math.min(Math.floor(sampleRate / minFreq), n - W);
    if (tauMax <= tauMin + 2) { return out; }
    if (opt.silence && out.rms < opt.silence) { return out; }

    /* 1) 차분 함수 d(tau) */
    var diff = new Float32Array(tauMax + 1);
    var tau, j, acc, v;
    for (tau = 1; tau <= tauMax; tau++) {
      acc = 0;
      for (j = 0; j < W; j++) {
        v = buf[j] - buf[j + tau];
        acc += v * v;
      }
      diff[tau] = acc;
    }

    /* 2) 누적 평균 정규화 차분 함수 d'(tau) */
    var cmnd = new Float32Array(tauMax + 1);
    var run = 0;
    cmnd[0] = 1;
    for (tau = 1; tau <= tauMax; tau++) {
      run += diff[tau];
      cmnd[tau] = run > 1e-12 ? (diff[tau] * tau / run) : 1;
    }

    /* 3) 임계값 아래로 처음 내려가는 골짜기 (옥타브 오류 방지의 핵심) */
    var threshold = opt.threshold || 0.15;
    var best = -1;
    for (tau = tauMin; tau <= tauMax; tau++) {
      if (cmnd[tau] < threshold) {
        while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) { tau++; }
        best = tau;
        break;
      }
    }
    if (best < 0) {
      /* 임계값을 못 넘으면 전체 최솟값으로 폴백, 명료도가 낮으면 기각 */
      var low = 1e9;
      for (tau = tauMin; tau <= tauMax; tau++) {
        if (cmnd[tau] < low) { low = cmnd[tau]; best = tau; }
      }
      if (best < 0 || low > 0.62) { return out; }
    }

    /* 4) 포물선 보간으로 정수 지연 사이를 메운다 */
    var y0 = cmnd[best - 1];
    var y1 = cmnd[best];
    var y2 = best + 1 <= tauMax ? cmnd[best + 1] : cmnd[best];
    if (y0 === undefined) { y0 = y1; }
    var denom = y0 - 2 * y1 + y2;
    var shift = 0;
    if (denom !== 0) {
      shift = (y0 - y2) / (2 * denom);
      if (!isFinite(shift)) { shift = 0; }
      if (shift > 1) { shift = 1; } else if (shift < -1) { shift = -1; }
    }

    var period = best + shift;
    if (period <= 0) { return out; }
    var freq = sampleRate / period;
    if (freq < minFreq * 0.97 || freq > maxFreq * 1.03) { return out; }

    out.freq = freq;
    out.period = period;
    out.clarity = Math.max(0, 1 - cmnd[best]);
    return out;
  }

  return {
    NAMES: NAMES,
    rms: rms,
    median: median,
    midiOf: midiOf,
    cents: centsBetween,
    noteName: noteName,
    detect: detect
  };
});
