/* YIN 피치 검출 (웹 오디오 폴백) — 앱의 네이티브 검출기(YinPitch.java)와 같은 원리.
   차분함수 + 누적평균정규화(CMND) + 임계값 첫 골짜기 + 포물선 보간.
   결과: {f:Hz, rms, clarity(0~1)} — 음높이를 못 찾으면 f=0 */
(function () {
  'use strict';

  function detect(buf, sr, fmin, fmax) {
    var len = buf.length;
    var i, j, s = 0;
    for (i = 0; i < len; i++) s += buf[i] * buf[i];
    var rms = Math.sqrt(s / len);

    fmin = fmin || 60; fmax = fmax || 2200;
    var tauMin = Math.max(2, Math.floor(sr / fmax) - 3);   /* 고음역 비정수 주기도 임계값 아래로 잡히게 여유 */
    var tauMax = Math.min(len / 2 - 2, Math.round(sr / fmin));
    if (tauMax <= tauMin + 2) return { f: 0, rms: rms, clarity: 0 };

    var lim = Math.min(len - tauMax - 1, 4096);
    if (lim < 8) return { f: 0, rms: rms, clarity: 0 };

    /* Hann 창 — 창 끝 불연속이 만드는 누설(감쇠음의 센트 오차)을 줄인다 */
    var h = new Float64Array(lim), hs = 0;
    for (j = 0; j < lim; j++) {
      h[j] = 0.5 - 0.5 * Math.cos(2 * Math.PI * j / (lim - 1));
      hs += h[j] * h[j];
    }

    var d = new Float64Array(tauMax + 2);
    for (var tau = tauMin; tau <= tauMax + 1; tau++) {
      var acc = 0;
      for (j = 0; j < lim; j++) {
        var df = (buf[j] - buf[j + tau]) * h[j];
        acc += df * df;
      }
      d[tau] = acc / hs;
    }

    var cm = new Float64Array(tauMax + 2);
    var run = 0;
    for (tau = tauMin; tau <= tauMax; tau++) {
      run += d[tau];
      cm[tau] = run > 0 ? d[tau] * (tau - tauMin + 1) / run : 1;
    }

    var best = -1;
    for (tau = tauMin; tau <= tauMax; tau++) {
      if (cm[tau] < 0.14) {
        while (tau + 1 <= tauMax && cm[tau + 1] < cm[tau]) tau++;
        best = tau;
        break;
      }
    }
    if (best < 0) {
      /* 고음역처럼 주기가 정수 tau 가 아니면 14% 임계값을 못 넘고 2주기 골짜기가 먼저 잡힌다.
         임계값 아래가 아니어도 첫 번째 뚜렷한 국소 골짜기(cm<0.45)를 먼저 본다. */
      for (tau = tauMin + 1; tau <= tauMax - 1; tau++) {
        if (cm[tau] <= cm[tau - 1] && cm[tau] <= cm[tau + 1] && cm[tau] < 0.45) { best = tau; break; }
      }
    }
    if (best < 0) {
      var mn = Infinity, pos = -1;
      for (tau = tauMin; tau <= tauMax; tau++) {
        if (cm[tau] < mn) { mn = cm[tau]; pos = tau; }
      }
      if (pos < 0 || mn > 0.42) return { f: 0, rms: rms, clarity: Math.max(0, 1 - mn) };
      best = pos;
    }

    var f;
    if (best < 40) {
      /* 고음역(주기가 짧은 음)은 정수 tau 보간 오차가 커서 분수 tau 를 0.02 간격으로 훑어
         차분함수의 진짜 최솟값을 찾고 이웃 세 점으로 포물선 보간한다 */
      var r0 = Math.max(tauMin, best - 1), r1 = Math.min(tauMax, best + 1), stp = 0.02;
      var dAt = function (tq) {
        var kq = Math.floor(tq), fq = tq - kq, ac = 0;
        for (var jj = 0; jj < lim; jj++) {
          var yq = buf[kq + jj] * (1 - fq) + buf[kq + 1 + jj] * fq;
          var dq = (buf[jj] - yq) * h[jj];
          ac += dq * dq;
        }
        return ac / hs;
      };
      var bt = best, bv = Infinity;
      for (var tf = r0; tf <= r1 + 1e-9; tf += stp) {
        var vv = dAt(tf);
        if (vv < bv) { bv = vv; bt = tf; }
      }
      var tp = Math.max(r0, bt - stp), tm = Math.min(r1, bt + stp);
      var v0 = dAt(tp), v1 = dAt(bt), v2 = dAt(tm);
      var den2 = v0 - 2 * v1 + v2;
      if (den2 !== 0 && !isNaN(den2)) {
        var sh2 = stp * (v0 - v2) / (2 * den2);
        if (isFinite(sh2) && Math.abs(sh2) <= stp) bt += sh2;
      }
      f = sr / bt;
    } else {
      var y1 = d[best - 1], y2 = d[best], y3 = d[Math.min(best + 1, tauMax + 1)];
      var den = y1 - 2 * y2 + y3;
      var shift = 0;
      if (den !== 0 && !isNaN(den)) shift = (y1 - y3) / (2 * den);
      if (isNaN(shift) || Math.abs(shift) > 0.5) shift = 0;
      f = sr / (best + shift);
    }
    if (!(f > 0) || !isFinite(f)) return { f: 0, rms: rms, clarity: 0 };

    /* 한 옥타브 위로 잡힌 것을 배음 합으로 되돌린다 */
    var clarity = Math.max(0, 1 - cm[best]);
    var half = f / 2;
    if (half >= fmin * 0.98) {
      var sf = harm(buf, sr, f, fmax), sh = harm(buf, sr, half, fmax);
      if (sh > sf * 1.18) f = half;
    }
    return { f: f, rms: rms, clarity: clarity };
  }

  function harm(buf, sr, f, fmax) {
    var s = 0;
    for (var k = 1; k <= 6; k++) {
      var fk = f * k;
      if (fk > fmax * 1.6 || fk > sr * 0.45) break;
      s += goertzel(buf, sr, fk) / Math.pow(k, 0.8);
    }
    return s;
  }

  function goertzel(x, sr, f) {
    var w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w);
    var s1 = 0, s2 = 0, n = x.length;
    for (var i = 0; i < n; i++) {
      var s0 = x[i] + c * s1 - s2;
      s2 = s1; s1 = s0;
    }
    var m = Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2));
    return m / n;
  }

  window.MPitch = { detect: detect };
})();
