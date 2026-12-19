/* 피아노 홈티처 1.0.0 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
   window.INSTR_ILLUS.get(kind, key): kind = 'basic' | 'gloss' | 'level' | 'scale' */
(function () {
  'use strict';
  var AP = {"id": "piano", "name": "피아노 홈티처", "emoji": "🎹", "strings": [], "rangeLabel": "A0 ~ C8 (88건반)", "range": [21, 108], "kind": "piano"};
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', okc = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      SKIN = '#f2ddc4', SKINL = '#c9a07a', DARK = '#2e2c28';
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function T(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.fs || 11) + '" fill="' + (o.c || INK) +
      '" text-anchor="' + (o.a || 'start') + '"' + (o.w ? ' font-weight="' + o.w + '"' : '') +
      (o.cls ? ' class="' + o.cls + '"' : '') + (o.st ? ' style="' + o.st + '"' : '') + '>' + s + '</text>';
  }
  function Ln(x1, y1, x2, y2, o) {
    o = o || {};
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (o.c || LN) +
      '" stroke-width="' + (o.w || 1.5) + '"' + (o.cap ? ' stroke-linecap="' + o.cap + '"' : '') +
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') +
      (o.st ? ' style="' + o.st + '"' : '') + '/>';
  }
  function Rc(x, y, w, h, o) {
    o = o || {};
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (o.rx || 0) +
      '" fill="' + (o.f || 'none') + '"' + (o.s ? ' stroke="' + o.s + '" stroke-width="' + (o.w || 1.5) + '"' : '') +
      (o.cls ? ' class="' + o.cls + '"' : '') + (o.st ? ' style="' + o.st + '"' : '') + '/>';
  }
  function Ci(cx, cy, r, o) {
    o = o || {};
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + (o.f || 'none') + '"' +
      (o.s ? ' stroke="' + o.s + '" stroke-width="' + (o.w || 1.5) + '"' : '') +
      (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  }
  function El(cx, cy, rx, ry, o) {
    o = o || {};
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + (o.f || 'none') + '"' +
      (o.s ? ' stroke="' + o.s + '" stroke-width="' + (o.w || 1.5) + '"' : '') +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + cx + ' ' + cy + ')"' : '') +
      (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  }
  function Pth(d, o) {
    o = o || {};
    return '<path d="' + d + '" fill="' + (o.f || 'none') + '"' +
      (o.s ? ' stroke="' + o.s + '" stroke-width="' + (o.w || 2) + '"' : '') +
      (o.cap ? ' stroke-linecap="round" stroke-linejoin="round"' : '') +
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') +
      (o.cls ? ' class="' + o.cls + '"' : '') + (o.st ? ' style="' + o.st + '"' : '') + '/>';
  }
  function arrow(x1, y1, x2, y2, c, o) {
    o = o || {};
    var hl = o.hl || 7, sw = o.w || 2.2, ang = Math.atan2(y2 - y1, x2 - x1);
    var bx = x2 - hl * Math.cos(ang - 0.45), by = y2 - hl * Math.sin(ang - 0.45);
    var cx2 = x2 - hl * Math.cos(ang + 0.45), cy2 = y2 - hl * Math.sin(ang + 0.45);
    var xs = x2 - hl * 0.6 * Math.cos(ang), ys = y2 - hl * 0.6 * Math.sin(ang);
    return Ln(x1, y1, xs, ys, { c: c || A, w: sw, cap: 'round', cls: o.cls, dash: o.dash }) +
      Pth('M' + x2 + ' ' + y2 + ' L' + bx.toFixed(1) + ' ' + by.toFixed(1) + ' L' + cx2.toFixed(1) + ' ' + cy2.toFixed(1) + ' Z', { f: c || A });
  }
  function badge(cx, cy, r, text, o) {
    o = o || {};
    return Ci(cx, cy, r, { f: o.f || A, s: o.s || '#fff', w: o.w || 1.6, cls: o.cls, st: o.st }) +
      T(cx, cy + (o.dy || 4), text, { fs: o.fs || 11, c: o.tc || '#fff', a: 'middle', w: 700 });
  }
  function wrap(vb, label, body) {
    return '<div class="illus"><svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc(label) + '" style="width:100%;height:auto">' + body + '</svg><div class="illus-cap">그림 · ' + esc(label) + '</div></div>';
  }
  var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
  /* 흰건반 하나의 폭을 kw 라 두고, lo~hi 구간 건반을 그린다 (x0 에서 시작) */
  function keysRow(x0, y0, w, lo, hi, hl, extra) {
    var whites = [], m;
    for (m = lo; m <= hi; m++) if (!BLACK[m % 12]) whites.push(m);
    var kw = w / whites.length, s = '';
    whites.forEach(function (wm, i) {
      var x = x0 + i * kw, on = hl && hl[wm];
      s += Rc(x, y0, kw - 0.6, 78, { rx: 1.4, f: on ? A : '#fff', s: '#b9b3a4', w: 1 });
      if (extra && extra[wm]) s += T(x + kw / 2, y0 + 70, extra[wm], { fs: 8.5, c: on ? '#fff' : A, w: 700, a: 'middle' });
    });
    for (m = lo; m <= hi; m++) {
      if (!BLACK[m % 12]) continue;
      var wi = 0;
      for (var q = 0; q < whites.length; q++) if (whites[q] < m) wi = q + 1;
      var xb = x0 + wi * kw - kw * 0.3, on2 = hl && hl[m];
      s += Rc(xb, y0, kw * 0.6, 46, { rx: 1.4, f: on2 ? '#0f4a3b' : DARK });
    }
    return s;
  }

  var F = {};

  F.structure = function () {
    var s = T(16, 18, '피아노 — 88건반(A0~C8): 흰건반 52개 · 검은건반 36개', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 34, 328, 21, 108, { 21: 1, 60: 1, 108: 1 }, null);
    s += T(30, 130, 'A0 (가장 낮음, 27.5Hz)', { fs: 9, c: MUT });
    s += T(180, 130, 'C4 (가운데 도)', { fs: 9, c: A, w: 700, a: 'middle' });
    s += T(344, 130, 'C8 (가장 높음, 4186Hz)', { fs: 9, c: MUT, a: 'end' });
    s += Rc(16, 142, 328, 30, { rx: 8, f: A2 });
    s += T(180, 155, '검은건반 = 두 개·세 개 묶음 · 12평균율 반음 12개 = 1옥타브', { fs: 10, c: A, w: 700, a: 'middle' });
    s += T(180, 168, 'A4 = 440Hz 기준 · 기보음 = 실음 (C악기)', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 180', '피아노 구조 — 88건반 A0~C8', s);
  };

  F.practice = function () {
    var s = T(16, 18, '연습을 오래 하는 법 — 짧게 매일, 곡 하나를 뗀다', { fs: 10.5, c: A, w: 700 });
    s += Ci(70, 86, 46, { f: '#fff', s: LN, w: 10 });
    s += Pth('M 70 86 A 46 46 0 0 1 108 64', { s: A, w: 10, cap: true, cls: 'il-dash' });
    s += T(70, 90, '30분', { fs: 17, c: A, w: 800, a: 'middle' });
    s += T(70, 150, '매일 같은 시간', { fs: 9.5, c: MUT, a: 'middle' });
    var rows = [['①', '오늘의 목표 1개만'], ['②', '어려운 2마디만 60% 속도'], ['③', '양손은 천천히 합치기'], ['④', '녹음해서 들어보기']];
    rows.forEach(function (r, i) {
      s += T(140, 58 + i * 24, r[0], { fs: 13, c: MID, w: 800 });
      s += T(162, 58 + i * 24, r[1], { fs: 10.5, c: INK });
    });
    s += T(140, 164, '아프면 멈추세요 — 손목·어깨 통증은 자세부터 점검', { fs: 9.5, c: WARN });
    return wrap('0 0 360 176', '연습을 오래 하는 법 — 30분 루틴', s);
  };

  F.posture = function () {
    var s = T(16, 18, '바른 자세 — 팔꿈치 90도, 등은 곧게, 발은 바닥에', { fs: 10.5, c: A, w: 700 });
    /* 옆모습: 의자 + 몸 + 팔 + 건반 */
    s += Ci(104, 34, 14, { f: SKIN, s: SKINL, w: 1.6 });                         /* 머리 */
    s += Rc(90, 48, 30, 62, { rx: 10, f: SKIN, s: SKINL, w: 1.6 });              /* 몸통 */
    s += Ln(90, 58, 90, 110, { c: '#cfc9bc', w: 2, dash: '3 3' });               /* 척추 */
    s += Ln(120, 62, 164, 76, { c: SKINL, w: 9, cap: 'round' });                 /* 위팔 */
    s += Ln(164, 76, 206, 76, { c: SKINL, w: 8, cap: 'round' });                 /* 아래팔(90도) */
    s += Ci(210, 76, 6, { f: SKIN, s: SKINL, w: 1.4 });
    s += Rc(84, 110, 52, 8, { rx: 3, f: '#b9b3a6' }); s += Ln(86, 118, 80, 150, { c: '#b9b3a6', w: 3 }); s += Ln(132, 118, 138, 150, { c: '#b9b3a6', w: 3 });
    s += Ln(90, 150, 130, 150, { c: '#8f8a7c', w: 3 });
    s += Rc(214, 66, 90, 22, { rx: 3, f: '#fff', s: '#b9b3a4', w: 1.4 });         /* 건반 */
    for (var i = 0; i < 6; i++) s += Ln(228 + i * 14, 66, 228 + i * 14, 88, { c: '#b9b3a4', w: 1 });
    s += T(206, 58, '팔꿈치 90도', { fs: 9, c: A, w: 700, a: 'middle' });
    s += T(258, 104, '건반', { fs: 9, c: MUT, a: 'middle' });
    s += Rc(30, 160, 304, 26, { rx: 8, f: A2 });
    s += T(182, 177, '✔ 의자 높이 = 팔꿈치가 90도 · 손목은 건반보다 살짝 높게 · 발은 바닥', { fs: 9.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 196', '바른 자세 — 의자 높이와 팔꿈치 90도', s);
  };

  F.handshape = function () {
    var s = T(16, 18, '바른 손모양 — 건반 위에 공을 쥔 듯 손가락을 둥글게', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 92, 328, 60, 72, { 60: 1, 62: 1, 64: 1, 65: 1, 67: 1 }, null);
    /* 손: 손바닥 + 굽은 손가락 5개 */
    s += Pth('M 96 34 Q 160 16 224 38 Q 240 46 228 62 L 100 62 Q 84 48 96 34 Z', { f: SKIN, s: SKINL, w: 1.6 });
    [[110, 66], [136, 60], [162, 58], [188, 60], [214, 66]].forEach(function (f, i) {
      s += Pth('M' + f[0] + ' 58 Q' + (f[0] + 2) + ' 76 ' + (f[0] + 8) + ' 92', { s: SKIN, w: 13, cap: true });
      s += Ci(f[0] + 8, 92, 6, { f: SKIN, s: SKINL, w: 1.4 });
      s += badge(f[0] + 8, 36, 9, (i + 1) + '', { f: A, fs: 9 });
    });
    s += Ci(170, 30, 16, { f: 'none', s: MID, w: 2, cls: 'il-pulse' });
    s += T(196, 28, '공 하나만큼의 공간', { fs: 9, c: MID, w: 700 });
    s += T(180, 186, '손가락 끝(손톱 아래 살집)으로 누르고, 손목은 처지지 않게', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 196', '바른 손모양 — 둥근 손, 손가락 번호 1~5', s);
  };

  F.keyboardmap = function () {
    var s = T(16, 18, '건반 지도 — 두 개·세 개 검은건반 · 두 묶음 왼쪽이 도(C)', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 40, 328, 60, 84, { 60: 1, 72: 1 }, { 60: 'C4', 62: 'D', 64: 'E', 65: 'F', 67: 'G', 69: 'A', 71: 'B', 72: 'C5' });
    s += T(54, 30, '2개 묶음', { fs: 9, c: MID, w: 700, a: 'middle' });
    s += T(162, 30, '3개 묶음', { fs: 9, c: MID, w: 700, a: 'middle' });
    s += T(180, 146, '가운데 도(C4) = 피아노 한가운데 · 오른쪽으로 레·미·파·솔·라·시', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += T(180, 164, '검은건반 = 왼쪽 흰건반보다 반음 높고, 오른쪽 흰건반보다 반음 낮음', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 176', '건반 지도 — 흰건반·검은건반과 도(C) 찾기', s);
  };

  F.range = function () {
    var s = T(16, 18, '피아노 음역 — A0(27.5Hz) ~ C8(4186Hz), 88건반', { fs: 10.5, c: A, w: 700 });
    s += Rc(20, 56, 320, 30, { rx: 8, f: A2, s: A, w: 1.2 });
    s += T(60, 75, '낮은 음역', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += T(180, 75, '중간 음역 (C4 = 가운데 도)', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += T(300, 75, '높은 음역', { fs: 9.5, c: A, w: 700, a: 'middle' });
    [['A0', 20], ['C1', 60], ['C2', 100], ['C3', 135], ['C4', 180], ['C5', 220], ['C6', 260], ['C7', 295], ['C8', 336]].forEach(function (c) {
      s += Ln(c[1], 86, c[1], 98, { c: MUT, w: 1.4 }); s += T(c[1], 112, c[0], { fs: 8.5, c: MUT, a: 'middle' });
    });
    s += T(180, 142, '12평균율 · 한 옥타브 = 12반음 · A4 = 440Hz', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 152', '피아노 음역 — A0~C8 88건반', s);
  };

  F.fingernum = function () {
    var s = T(16, 18, '손가락 번호 — 양손 모두 엄지 1 · 검지 2 · 중지 3 · 약지 4 · 새끼 5', { fs: 10.5, c: A, w: 700 });
    [['왼손', 40], ['오른손', 196]].forEach(function (h, hi) {
      var x0 = h[1];
      s += T(x0 + 68, 44, h[0], { fs: 11, c: A, w: 800, a: 'middle' });
      var order = hi === 0 ? [5, 4, 3, 2, 1] : [1, 2, 3, 4, 5];
      for (var i = 0; i < 5; i++) {
        var x = x0 + i * 27 + 8;
        s += Pth('M' + x + ' 58 Q' + x + ' 74 ' + x + ' 90', { s: SKIN, w: 10, cap: true });
        s += badge(x, 100, 9, order[i] + '', { f: A, fs: 9 });
      }
    });
    s += T(180, 136, '악보의 작은 숫자가 손가락 번호예요 — 1번(엄지)과 5번(새끼)이 바깥', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 146', '손가락 번호 — 양손 1~5', s);
  };

  F.firstsound = function () {
    var s = T(16, 18, '첫 소리 — 5음 패턴을 1-2-3-4-5 손가락으로 고르게', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 52, 328, 60, 72, { 60: 1, 62: 1, 64: 1, 65: 1, 67: 1 }, { 60: '1', 62: '2', 64: '3', 65: '4', 67: '5' });
    s += arrow(34, 40, 160, 40, A, { w: 2, cls: 'il-bow' });
    s += T(180, 152, '도-레-미-파-솔-파-미-레 (왕복) · 손가락을 높이 들지 말고 건반 가까이', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 164', '첫 소리 — 5음 패턴 1-2-3-4-5', s);
  };

  F.twinkle = function () {
    var s = T(16, 18, '첫 멜로디 — 작은별(오른손 1~5번), ♩=80부터', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 5; i++) s += Ln(24, 50 + i * 9, 336, 50 + i * 9, { c: '#b9b3a6', w: 1.1 });
    [['C', 50, 3], ['C', 70, 3], ['G', 90, 5], ['G', 110, 5], ['A', 130, 4], ['A', 150, 4], ['G', 176, 2]].forEach(function (n) {
      var y = 68 - (n[2] - 3) * 4.5;
      s += Ci(n[1], y, 5, { f: INK, cls: 'il-pulse' });
      s += Ln(n[1] + 4.5, y, n[1] + 4.5, y - 26, { c: INK, w: 1.4 });
    });
    s += T(180, 122, '도 도 솔 솔 라 라 솔 — 4분음표와 2분음표', { fs: 10, c: A, w: 700, a: 'middle' });
    s += T(180, 144, '틀리면 10% 느리게 · 커서를 따라가며 소리를 들어요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 158', '첫 멜로디 — 작은별 첫 구절', s);
  };

  F.pedal = function () {
    var s = T(16, 18, '페달 기초 — 서스테인 페달: 화음이 바뀔 때 교체', { fs: 10.5, c: A, w: 700 });
    /* 페달 3개 */
    [['소프트', 70], ['서스테인', 180], ['소스테누토', 290]].forEach(function (p, i) {
      s += Rc(p[1] - 28, 48, 56, 14, { rx: 6, f: i === 1 ? A : '#cfc9bc', s: i === 1 ? A : LN, w: 1.4 });
      s += T(p[1], 40, p[2], { fs: 8.5, c: i === 1 ? A : MUT, w: i === 1 ? 700 : 400, a: 'middle' });
    });
    /* 발 + 타이밍 */
    s += Pth('M 150 92 Q 166 44 196 52 Q 214 58 206 96 L 196 122 L 150 122 Z', { f: SKIN, s: SKINL, w: 1.6 });
    s += T(172, 140, '오른발 앞꿈치, 뒤꿈치는 바닥', { fs: 9.5, c: A, w: 700, a: 'middle' });
    [['치기', 230], ['↓ 내리기', 262], ['↑ 다시', 294], ['↓ 교체', 322]].forEach(function (t, i) {
      s += T(t[1], 84, t[0], { fs: 8.5, c: i % 2 ? MID : A, w: 700, a: 'middle' });
    });
    s += Pth('M 222 96 q 12 18 24 0 q 12 -18 24 0 q 12 18 24 0 q 12 -18 24 0', { s: A, w: 2, cls: 'il-pulse' });
    s += T(180, 168, '페달을 계속 누르면 소리가 뭉쳐요 — 화음이 바뀔 때 한 번씩 교체!', { fs: 9.5, c: WARN, w: 700, a: 'middle' });
    return wrap('0 0 360 180', '페달 기초 — 서스테인 페달 교체', s);
  };

  F.pedaling = function () {
    var s = T(16, 18, '페달링 — 하프 페달과 싱커페달로 잔향을 조절', { fs: 10.5, c: A, w: 700 });
    // 페달 깊이 눈금
    [['올림', 0], ['하프', 0.5], ['끝까지', 1]].forEach(function (d, i) {
      var y = 54 + i * 26;
      s += T(30, y + 4, d[0], { fs: 9.5, c: i === 1 ? MID : MUT, w: i === 1 ? 700 : 400 });
      s += Rc(84, y - 6, 220, 10, { rx: 5, f: '#ece9e1' });
      s += Rc(84, y - 6, 220 * (1 - d[1]) + 20, 10, { rx: 5, f: i === 1 ? MID : A, cls: i === 1 ? 'il-glow' : '' });
    });
    s += T(180, 146, '하프 페달 = 절반만 내려 잔향을 짧게 · 싱커페달 = 소리 낸 뒤 페달을 재빨리 교체', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 164, '베이스를 먼저 치고 페달을 내린 뒤 화음을 쌓으면 깔끔해요', { fs: 9.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 174', '페달링 — 하프 페달과 싱커페달', s);
  };

  F.scale = function () {
    var s = T(16, 18, '스케일 — C장조 2옥타브: 손가락 넘기와 양손 균형', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 50, 328, 60, 84, { 60: 1, 62: 1, 64: 1, 65: 1, 67: 1, 69: 1, 71: 1, 72: 1 }, { 60: 'C', 72: 'C' });
    s += T(84, 40, '1 → 2 → 3 (엄지 아래로)', { fs: 9.5, c: A, w: 700 });
    s += T(180, 146, '♩=60 8분음표로 시작 → ♩=72 · 아르페지오(도-미-솔-도)도 이어서', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 160', '스케일 — 손가락 넘기와 양손 균형', s);
  };

  F.handsindep = function () {
    var s = T(16, 18, '양손 독립 — 왼손 반주 위에 오른손 멜로디', { fs: 10.5, c: A, w: 700 });
    s += T(26, 54, '오른손', { fs: 10, c: A, w: 800 });
    [60, 62, 64, 65, 67].forEach(function (m, i) { s += Rc(70 + i * 50, 42, 34, 16, { rx: 4, f: A, cls: 'il-key', st: 'animation-delay:' + (i * 0.15) + 's' }); });
    s += T(26, 100, '왼손', { fs: 10, c: SKY, w: 800 });
    [48, 55, 48, 55, 48].forEach(function (m, i) { s += Rc(70 + i * 50, 88, 34, 16, { rx: 4, f: SKY, cls: 'il-key', st: 'animation-delay:' + (i * 0.15 + 0.08) + 's' }); });
    s += T(180, 138, '한 손씩 익힌 뒤 아주 느리게 합치기 · 한 손이 틀려도 멈추지 않기', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 152', '양손 독립 — 두 손의 서로 다른 리듬', s);
  };

  F.chordvoicing = function () {
    var s = T(16, 18, '코드 보이싱 — C → F → G → C, 손이 적게 움직이는 자리로 연결', { fs: 10.5, c: A, w: 700 });
    var chords = [['C', [60, 64, 67]], ['F', [65, 69, 72]], ['G', [67, 71, 74]], ['C', [60, 64, 67]]];
    var lo = 60, hi = 74;
    chords.forEach(function (c, ci) {
      var x0 = 18 + ci * 84;
      s += Rc(x0, 36, 76, 96, { rx: 8, f: ci % 2 ? '#fff' : A2, s: LN, w: 1.2 });
      s += T(x0 + 38, 52, c[0], { fs: 15, c: A, w: 800, a: 'middle' });
      c[1].forEach(function (m) {
        var y = 118 - (m - lo) * 5.2;
        s += Rc(x0 + 20, y, 36, 7, { rx: 3, f: ci === 3 ? A : INK });
      });
      if (ci < 3) s += arrow(x0 + 78, 84, x0 + 84, 84, MID, { w: 1.6 });
    });
    s += T(180, 152, 'I-IV-V-I · 3음이 빠지지 않게 · 자리바꿈으로 가까운 자리를 골라요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 164', '코드 보이싱 — C–F–G–C 연결', s);
  };

  F.chord = function () {
    var s = T(16, 18, '코드 — 3화음(근음·3음·5음)과 7화음(근음·3음·5음·7음)', { fs: 10.5, c: A, w: 700 });
    [['C (도-미-솔)', [60, 64, 67]], ['F (파-라-도)', [65, 69, 72]], ['G (솔-시-레)', [67, 71, 74]]].forEach(function (c, i) {
      var x0 = 24 + i * 108;
      s += Rc(x0, 38, 94, 74, { rx: 8, f: A2, s: A, w: 1.2 });
      s += T(x0 + 47, 56, c[0], { fs: 10.5, c: A, w: 800, a: 'middle' });
      c[1].forEach(function (m, k) {
        var x = x0 + 22 + k * 22;
        s += Rc(x, 66, 18, 34, { rx: 3, f: k === 0 ? INK : (k === 1 ? A : SKY) });
      });
      s += T(x0 + 47, 128, ['근음', '3음', '5음'].join(' · '), { fs: 8.5, c: MUT, a: 'middle' });
    });
    return wrap('0 0 360 138', '코드 — 3화음의 근음·3음·5음', s);
  };

  F.voicing = F.chordvoicing;

  F.legato = function () {
    var s = T(16, 18, '레가토와 스타카토 — 이어 치기와 짧게 끊어 치기', { fs: 10.5, c: A, w: 700 });
    s += T(24, 52, '레가토', { fs: 10.5, c: A, w: 800 });
    s += Pth('M 90 52 q 22 -20 44 0 q 22 -20 44 0 q 22 -20 44 0 q 22 -20 44 0', { s: A, w: 2.6, cap: true });
    s += T(270, 52, '다음 음 누르며 이전 음 떼기', { fs: 9, c: MUT });
    s += T(24, 104, '스타카토', { fs: 10.5, c: WARN, w: 800 });
    [90, 134, 178, 222].forEach(function (x) { s += Rc(x, 92, 30, 10, { rx: 5, f: WARN, cls: 'il-key' }); });
    s += T(270, 104, '짧게 뗌 · 손목을 살짝 튕김', { fs: 9, c: MUT });
    s += T(180, 140, '손가락을 높이 들지 말고 건반 가까이에서 손목으로', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 152', '레가토와 스타카토', s);
  };

  F.staccato = F.legato;

  F.arpeggio = function () {
    var s = T(16, 18, '아르페지오 — 도-미-솔-도, 화음을 하나씩 차례로', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 50, 328, 60, 72, { 60: 1, 64: 1, 67: 1, 72: 1 }, { 60: '1', 64: '2', 67: '3', 72: '1' });
    s += arrow(34, 40, 326, 40, MID, { w: 2 });
    s += T(180, 146, '1-2-3-1 손가락으로 넘기며 · 메트로놈 ♩=60부터', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 158', '아르페지오 — 화음을 차례로', s);
  };

  F.eartraining = function () {
    var s = T(16, 18, '시창청음 — 기준음(C4)을 듣고 도·미·솔 세 음을 찾는다', { fs: 10.5, c: A, w: 700 });
    /* 귀 + 음이름 */
    s += Pth('M 52 84 Q 42 58 72 54 Q 100 52 100 78 Q 100 94 86 100 Q 80 104 80 116', { s: INK, w: 3, cap: true });
    s += Pth('M 66 76 q 10 -8 20 0', { s: INK, w: 2.4, cap: true });
    s += T(78, 134, '듣기', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(128, 44, 76, 40, { rx: 8, f: A2, s: A, w: 1.4 }); s += T(166, 62, 'C4', { fs: 12, c: A, w: 800, a: 'middle' }); s += T(166, 76, '기준음', { fs: 8.5, c: MUT, a: 'middle' });
    [['도', 60], ['미', 64], ['솔', 67]].forEach(function (n, i) {
      s += badge(232 + i * 36, 64, 14, n[0], { f: i === 1 ? MID : A, fs: 11, cls: i === 1 ? 'il-pulse' : '' });
      s += T(232 + i * 36, 96, '1·3·5도', { fs: 8, c: MUT, a: 'middle' });
    });
    s += T(180, 126, '계이름으로 노래해 보고(시창), 건반에서 찾아 눌러 확인해요(청음)', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += T(180, 144, '하루 2~3분이면 충분 — 맞힌 만큼 귀가 자랍니다', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 154', '시창청음 — 듣고 찾는 귀', s);
  };

  F.octave = function () {
    var s = T(16, 18, '옥타브와 도약 — 1번(엄지)과 5번(새끼)으로 한 옥타브', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 54, 328, 60, 72, { 60: 1, 72: 1 }, { 60: '1', 72: '5' });
    s += Pth('M 40 42 Q 172 10 306 42', { s: MID, w: 2.4, dash: '5 4', cls: 'il-dash', cap: true });
    s += T(180, 150, '손만 벌리지 말고 손목을 유연하게, 팔로 이동 · 눈은 손보다 앞으로', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 162', '옥타브와 도약 — 1번과 5번 손가락', s);
  };

  F.trill = function () {
    var s = T(16, 18, '트릴 — 인접한 두 건반을 빠르게 번갈아 친다', { fs: 10.5, c: A, w: 700 });
    s += keysRow(16, 50, 328, 60, 67, { 60: 1, 62: 1 }, { 60: '도', 62: '레' });
    for (var i = 0; i < 7; i++) s += arrow(40 + i * 30, 40, 56 + i * 30, 40, i % 2 ? SKY : A, { w: 1.6, hl: 5 });
    s += T(180, 150, '손목은 고정하고 손가락 끝만 가볍게 · 10초 이상 계속하지 않기', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 162', '트릴 — 두 음을 빠르게 번갈아', s);
  };

  F.touch = function () {
    var s = T(16, 18, '터치 — 건반을 누르는 방식(빠르기·깊이·힘)', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 70, 300, 20, { rx: 3, f: '#fff', s: '#b9b3a4', w: 1.4 });
    s += Pth('M 120 22 Q 128 48 128 70', { s: SKIN, w: 14, cap: true });
    s += Ci(128, 70, 7, { f: SKIN, s: SKINL, w: 1.4 });
    s += arrow(128, 46, 128, 64, A, { w: 2, hl: 5 });
    s += T(146, 40, '손끝 살집으로 누르기', { fs: 9.5, c: A, w: 700 });
    s += T(180, 116, '손가락이 꺾이지 않게 · 건반 끝까지 눌러요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 128', '터치 — 손끝으로 누르기', s);
  };

  F.weight = function () {
    var s = T(16, 18, '무게 — 팔·상체의 무게를 손가락으로 전달한다', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 70 22 L 210 22 L 170 56 L 110 56 Z', { f: SKIN, s: SKINL, w: 1.4 });
    s += arrow(140, 60, 140, 92, A, { w: 3, cls: 'il-breathev' });
    s += Rc(100, 98, 80, 16, { rx: 3, f: '#fff', s: '#b9b3a4', w: 1.4 });
    s += T(190, 60, '팔·어깨의 무게', { fs: 9.5, c: A, w: 700 });
    s += T(180, 134, '손가락 힘만으로 누르지 않아요 · 손목은 다리 역할', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 144', '무게 — 팔의 무게를 손끝으로', s);
  };

  F.balance = function () {
    var s = T(16, 18, '발란스 — 멜로디는 크게, 반주는 작게', { fs: 10.5, c: A, w: 700 });
    s += T(24, 54, '멜로디', { fs: 10, c: A, w: 800 });
    [30, 46, 38, 52].forEach(function (h, i) { s += Rc(86 + i * 44, 74 - h, 26, h, { rx: 4, f: A }); });
    s += T(24, 118, '반주', { fs: 10, c: SKY, w: 800 });
    [20, 26, 18, 24].forEach(function (h, i) { s += Rc(86 + i * 44, 138 - h, 26, h, { rx: 4, f: SKY }); });
    s += Ln(80, 74, 270, 74, { c: MUT, w: 1.2, dash: '3 3' });
    s += T(292, 66, '손가락이 아니라', { fs: 9, c: MUT });
    s += T(292, 80, '팔 무게로 조절', { fs: 9, c: MUT });
    s += T(180, 162, '귀는 항상 멜로디에 · 녹음해서 반주가 묻히지 않는지 확인해요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 174', '발란스 — 멜로디와 반주 나누기', s);
  };

  F.phrasing = function () {
    var s = T(16, 18, '프레이징 — 2~4마디를 한 문장으로 말하기', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 5; i++) s += Ln(24, 72 + i * 9, 336, 72 + i * 9, { c: '#b9b3a6', w: 1.1 });
    [30, 54, 78, 102, 126, 150, 174, 198, 222, 246, 270, 294].forEach(function (x, i) {
      var y = 84 - Math.round(20 * Math.sin(i / 11 * Math.PI));
      s += Ci(x, y, 4.4, { f: INK });
    });
    s += Pth('M 30 46 Q 162 12 306 46', { s: A, w: 2.2, cap: true });
    s += arrow(110, 126, 210, 126, MID, { w: 2 });
    s += T(226, 130, '정점으로 갈수록 크게 · 루바토는 살짝만', { fs: 9.5, c: MID, w: 700 });
    s += T(180, 158, '마지막 음은 여운을 남기고 · 녹음해 들어보며 습관을 찾아요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 170', '프레이징 — 음악의 한 문장', s);
  };

  F.tuning = function () {
    var s = T(16, 18, '조율 — A4=440Hz 기준, 전 음역(A0~C8)을 12평균율로', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 40 120 A 120 120 0 0 1 280 120', { s: LN, w: 11, cap: true });
    s += Pth('M 100 62 A 120 120 0 0 1 220 62', { s: '#a8d5c4', w: 11, cap: true });
    s += Ln(160, 120, 190, 64, { c: okc, w: 3, cap: 'round', cls: 'il-tuneneedle' });
    s += Ci(160, 120, 6, { f: INK });
    s += T(160, 146, '0센트 · A4 = 440Hz', { fs: 10, c: okc, w: 700, a: 'middle' });
    s += T(180, 174, '±4센트 초록 불빛이 0.75초 유지되면 그 음은 맞은 것', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 186', '조율 — A4=440Hz 기준음', s);
  };

  var G = {};
  var GMAP = {"건반(Keyboard)": "keyboardmap", "피아노 음역 — A0~C8": "range", "조율(Tuning)": "tuning", "손가락 번호(1~5)": "fingernum", "바른 손모양": "handshape", "터치(Touch)": "touch", "무게(Weight)": "weight", "레가토(Legato)": "legato", "스타카토(Staccato)": "staccato", "아르페지오(Arpeggio)": "arpeggio", "스케일(Scale)": "scale", "코드(Chord)": "chord", "보이싱(Voicing)": "chordvoicing", "페달링(Pedaling)": "pedaling", "양손 독립": "handsindep", "시창청음(Sight-singing & Ear training)": "eartraining", "옥타브(Octave)": "octave", "트릴(Trill)": "trill"};
  Object.keys(GMAP).forEach(function (term) { G[term] = F[GMAP[term]] || null; });

  var REG = {
    basic: { '이 악기의 기본': F.structure, '연습을 오래 하는 법': F.practice },
    gloss: G,
    level: {},
    scale: { '스케일 연습 방법': F.scale }
  };
  var LMAP = {"바른 자세와 손모양 — 둥근 손": "posture", "건반 지도 — 흰건반·검은건반·도 찾기": "handshape", "손가락 번호 1~5와 첫 소리": "keyboardmap", "첫 멜로디 — 작은별·환희의 송가": "fingernum", "페달 기초 — 서스테인 페달": "pedal", "스케일과 아르페지오 — 양손으로": "scale", "양손 독립 — 왼손 반주 위에 멜로디": "handsindep", "코드 보이싱 — 3화음과 자리바꿈": "chordvoicing", "레가토와 스타카토 — 이어 치기와 짧게": "legato", "시창청음 — 듣고 찾는 귀": "eartraining", "페달링 — 하프 페달과 싱커페달": "pedaling", "옥타브와 도약 — 넓은 음역": "octave", "트릴과 장식음 — 빠른 손가락": "trill", "발란스 — 멜로디와 반주를 나눠 듣기": "balance", "표현 — 프레이징과 루바토": "phrasing"};
  Object.keys(LMAP).forEach(function (title) { REG.level[title] = F[LMAP[title]] || null; });

  window.INSTR_ILLUS = {
    get: function (kind, key) {
      var f = REG[kind] && REG[kind][key];
      if (!f) {
        var bag = REG[kind] || {};
        var ks = Object.keys(bag);
        for (var i = 0; i < ks.length; i++) { if (key && (key.indexOf(ks[i]) >= 0 || ks[i].indexOf(key) >= 0)) { f = bag[ks[i]]; break; } }
      }
      if (!f) return '';
      try { return typeof f === 'function' ? f() : f; } catch (e) { return ''; }
    },
    has: function (kind, key) { return !!(REG[kind] && REG[kind][key]); },
    counts: function () { return { basic: Object.keys(REG.basic).length, gloss: Object.keys(REG.gloss).length, level: Object.keys(REG.level).length }; }
  };
})();
