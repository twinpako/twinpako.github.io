/* 클래식기타 홈티처 1.34 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
   window.GTILLUS.get(kind, key) → 삽화 HTML (없으면 '').
   kind: 'basic'(기초 지식 제목) · 'level'(레벨 카드 id) · 'gloss'(용어) · 'perf'(실전 연주 제목) · 'strum'(번호) */
(function () {
  'use strict';
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', OK = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      WOOD = '#f3e2c7', WOODD = '#5b4630', WOODL = '#b98a4e', SKIN = '#f2ddc4', SKINL = '#c9a07a',
      PAPER = '#ffffff', DARK = '#3c2f21';
  var n = 0;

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
      (o.cls ? ' class="' + o.cls + '"' : '') + (o.st ? ' style="' + o.st + '"' : '') + '/>';
  }
  function El(cx, cy, rx, ry, o) {
    o = o || {};
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + (o.f || 'none') + '"' +
      (o.s ? ' stroke="' + o.s + '" stroke-width="' + (o.w || 1.5) + '"' : '') +
      (o.rot ? ' transform="rotate(' + o.rot + ' ' + cx + ' ' + cy + ')"' : '') + '/>';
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
    return Ln(x1, y1, xs, ys, { c: c || A, w: sw, cap: 'round', dash: o.dash, cls: o.cls, st: o.st }) +
      Pth('M' + x2 + ' ' + y2 + ' L' + bx.toFixed(1) + ' ' + by.toFixed(1) + ' L' + cx2.toFixed(1) + ' ' + cy2.toFixed(1) + ' Z', { f: c || A });
  }
  /* 숫자 배지 원 */
  function badge(cx, cy, r, text, o) {
    o = o || {};
    return Ci(cx, cy, r, { f: o.f || A, s: o.s || '#fff', w: o.w || 1.6, cls: o.cls, st: o.st }) +
      T(cx, cy + (o.dy || 4), text, { fs: o.fs || 12, c: o.tc || '#fff', a: 'middle', w: 700, cls: o.tcls, st: o.tst });
  }
  /* 번호가 붙은 화살표(순서 애니메이션) */
  function wrap(vb, label, body) {
    var id = 'il' + (++n);
    return '<div class="illus"><svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc(label) + '" style="width:100%;height:auto">' + body + '</svg><div class="illus-cap">그림 · ' + esc(label) + '</div></div>';
  }
  /* 기타 지판(TAB 방향: 위가 1번줄) — 6줄 */
  function tabStrings(x0, x1, ys, o) {
    o = o || {};
    var s = '';
    for (var i = 0; i < 6; i++) s += Ln(x0, ys[i], x1, ys[i], { c: i === 0 ? '#8a8375' : LN, w: i === 0 ? 1.6 : 1.1, cls: o.cls });
    return s;
  }
  var STRING_NAMES = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'];

  /* ================= 기초 지식 삽화 ================= */

  /* 기타 각 부분 */
  function basicParts() {
    var s = '';
    var ys = [112, 117, 122, 127, 132, 137];
    s += Pth('M236 108 C236 72 268 50 300 50 C344 50 356 80 350 100 C346 108 340 112 340 121 C340 130 346 134 350 142 C356 162 344 190 300 190 C268 190 236 168 236 134 Z', { f: WOOD, s: WOODL, w: 2 });
    s += Ci(262, 121, 24, { f: DARK });
    s += Ci(262, 121, 27, { s: WOODL, w: 2 });
    s += Ci(262, 121, 13, { f: '#2a1e13' });
    s += Rc(316, 111, 26, 20, { rx: 4, f: '#eed9b4', s: WOODL, w: 2 });
    s += Ln(324, 113, 324, 129, { c: '#fff', w: 2.4 });
    s += Rc(74, 109, 162, 30, { f: WOODD, s: WOODL, w: 1.5 });
    var xs = [92, 111, 128, 143, 156, 168, 179, 189, 198, 206, 213, 220, 226, 231];
    for (var i = 0; i < xs.length; i++) s += Ln(xs[i], 109, xs[i], 139, { c: '#d8c7a5', w: 1.2 });
    s += Ln(74, 108, 74, 140, { c: '#f0e4c8', w: 4 });
    s += Pth('M74 106 L26 114 C22 115 22 133 26 134 L74 142 Z', { f: '#4b3524', s: WOODL, w: 1.5 });
    [[36, 108], [48, 107], [60, 107], [36, 140], [48, 141], [60, 141]].forEach(function (p) { s += Ci(p[0], p[1], 4, { f: '#e7d7b7', s: WOODL, w: 1 }); });
    s += '<g class="il-strvib">';
    for (var j = 0; j < 6; j++) s += Ln(28, ys[j], 341, ys[j], { c: '#f3ead6', w: 1.2 - j * 0.08 });
    s += '</g>';
    s += Ci(262, 121, 30, { s: A, w: 1.6, cls: 'il-pulse' });
    s += T(10, 20, '헤드·줄감개', { fs: 11, c: A, w: 700 }); s += Ln(62, 24, 34, 104, { c: A, w: 1, dash: '3 3' });
    s += T(88, 92, '너트', { fs: 11, c: A, w: 700 }); s += Ln(88, 82, 74, 78, { c: A, w: 1, dash: '3 3' }); s += Ln(74, 78, 74, 106, { c: A, w: 1, dash: '3 3' });
    s += T(118, 46, '넥·지판·프렛', { fs: 11, c: A, w: 700 }); s += Ln(156, 50, 150, 106, { c: A, w: 1, dash: '3 3' });
    s += T(196, 26, '사운드홀', { fs: 11, c: A, w: 700 }); s += Ln(242, 30, 260, 94, { c: A, w: 1, dash: '3 3' });
    s += T(298, 210, '브리지·새들', { fs: 11, c: A, w: 700, a: 'middle' }); s += Ln(318, 200, 326, 132, { c: A, w: 1, dash: '3 3' });
    s += T(30, 200, '6줄(현)', { fs: 11, c: A, w: 700 }); s += Ln(78, 194, 112, 142, { c: A, w: 1, dash: '3 3' });
    return wrap('0 0 360 216', '기타 각 부분 — 헤드·너트·지판·프렛·사운드홀·브리지', s);
  }

  /* 줄 번호와 조율 */
  function basicStrings() {
    var s = '';
    var rows = [['1', 'E4', '329.63 Hz'], ['2', 'B3', '246.94 Hz'], ['3', 'G3', '196.00 Hz'], ['4', 'D3', '146.83 Hz'], ['5', 'A2', '110.00 Hz'], ['6', 'E2', '82.41 Hz']];
    for (var i = 0; i < 6; i++) {
      var y = 54 + i * 23, thin = 2.5 - i * 0.3;
      s += badge(26, y, 11, rows[i][0], { f: i === 0 ? A : '#447a6c', fs: 11 });
      s += Ln(44, y, 252, y, { c: '#8c8577', w: thin, cls: 'il-strvib', st: 'animation-delay:' + (i * 0.12) + 's' });
      s += T(262, y + 4, rows[i][1], { fs: 13, c: INK, w: 700 });
      s += T(296, y + 4, rows[i][2], { fs: 11.5, c: MUT });
    }
    s += T(20, 24, '가장 가는 줄이 1번줄 — 위에서 아래로 1 → 6', { fs: 11.5, c: A, w: 700 });
    s += Rc(16, 196, 328, 26, { rx: 8, f: A2 });
    s += T(180, 213, 'A4 = 440Hz 기준 · 5번줄 5프렛 = 4번줄 개방현(A2)', { fs: 11, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 232', '줄 번호와 조율 — 1번 E4부터 6번 E2까지', s);
  }

  /* 손가락 기호 */
  function basicFingers() {
    var s = '';
    s += Rc(8, 8, 168, 196, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += Rc(184, 8, 168, 196, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(92, 26, '오른손 — p i m a', { fs: 12, c: A, w: 700, a: 'middle' });
    var ys = [54, 72, 90, 108, 126, 144];
    for (var i = 0; i < 6; i++) s += Ln(34, ys[i], 166, ys[i], { c: LN, w: 1.4 });
    s += T(22, 58, '1', { fs: 9, c: MUT, a: 'middle' }); s += T(22, 148, '6', { fs: 9, c: MUT, a: 'middle' });
    var rf = [['p', 130, 126, 0], ['i', 96, 90, 1], ['m', 96, 72, 2], ['a', 96, 54, 3]];
    rf.forEach(function (f) {
      s += badge(f[1], f[2], 12, f[0], { fs: 13, f: A, cls: 'il-dot-seq', st: 'animation-delay:' + (f[3] * 0.28) + 's' });
    });
    s += T(92, 174, 'p 엄지 · i 검지 · m 중지 · a 약지', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(92, 192, '(c·ch = 새끼)', { fs: 10, c: MUT, a: 'middle' });

    s += T(268, 26, '왼손 — 1 2 3 4', { fs: 12, c: A, w: 700, a: 'middle' });
    s += Rc(206, 52, 128, 48, { f: WOOD, s: WOODL, w: 1.4 });
    for (var x = 232; x <= 336; x += 26) s += Ln(x, 52, x, 100, { c: '#d8c7a5', w: 1.2 });
    for (var k = 0; k < 4; k++) s += badge(219 + k * 26, 76, 10, String(k + 1), { fs: 11, f: k === 0 ? A : '#447a6c', cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.28) + 's' });
    s += T(268, 122, '검지 1 · 중지 2 · 약지 3 · 새끼 4', { fs: 10.5, c: MUT, a: 'middle' });
    s += badge(228, 152, 11, '0', { fs: 12, f: OK });
    s += T(246, 156, '= 개방현', { fs: 10.5, c: INK });
    s += T(268, 186, '①②③④⑤⑥ = 줄 번호', { fs: 10.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 214', '손가락 기호 — 오른손 p i m a · 왼손 1 2 3 4 · 0 개방현', s);
  }

  /* 타브(TAB) 읽는 법 */
  function basicTab() {
    var s = '';
    var ys = [50, 70, 90, 110, 130, 150];
    for (var i = 0; i < 6; i++) {
      s += T(20, ys[i] + 4, String(i + 1), { fs: 11, c: A, w: 700, a: 'middle' });
      s += T(33, ys[i] + 4, STRING_NAMES[i], { fs: 9.5, c: MUT });
      s += Ln(56, ys[i], 344, ys[i], { c: i === 0 ? '#8a8375' : LN, w: i === 0 ? 1.7 : 1.2 });
    }
    s += Ln(56, 40, 56, 160, { c: '#8a8375', w: 2 });
    var nums = [[110, 0, '0'], [148, 1, '1'], [186, 0, '0'], [224, 2, '2'], [262, 0, '0'], [300, 4, '3']];
    nums.forEach(function (v, k) {
      var yy = ys[v[1]] + 4;
      s += '<rect x="' + (v[0] - 11) + '" y="' + (ys[v[1]] - 8) + '" width="22" height="16" rx="4" fill="#fff" stroke="#c9c3b5" stroke-width="1"/>';
      s += T(v[0], yy, v[2], { fs: 13, c: INK, w: 700, a: 'middle' });
    });
    s += '<rect x="182" y="' + (ys[1] - 8) + '" width="22" height="16" rx="4" fill="none" stroke="' + WARN + '" stroke-width="1.6" class="il-pulse"/>';
    s += Ln(240, 38, 240, 162, { c: A, w: 2, cls: 'il-cursor' });
    s += T(56, 24, '숫자 = 프렛 번호 (0은 개방현)', { fs: 11.5, c: A, w: 700 });
    s += T(344, 186, '위 = 1번줄(가장 가는 줄)', { fs: 10.5, c: MUT, a: 'end' });
    s += T(16, 204, '위아래로 겹친 숫자는 동시에 · 리듬은 숫자 아래 기둥·꼬리', { fs: 10, c: MUT });
    s += T(16, 218, '커서와 메트로놈이 박을 알려 줘요', { fs: 10, c: MUT });
    return wrap('0 0 360 228', '타브(TAB) 읽는 법 — 6줄과 프렛 숫자, 0은 개방현', s);
  }

  /* 오선보 기초 */
  function basicStaff() {
    var s = '';
    for (var i = 0; i < 5; i++) s += Ln(40, 52 + i * 12, 344, 52 + i * 12, { c: i === 0 || i === 4 ? '#8a8375' : LN, w: 1.2 });
    s += Ln(40, 52, 40, 100, { c: '#8a8375', w: 1.6 }); s += Ln(344, 52, 344, 100, { c: '#8a8375', w: 1.6 });
    s += T(52, 44, '4/4', { fs: 14, c: INK, w: 700 });
    s += T(104, 44, '높은음자리표', { fs: 10, c: MUT });
    var notes = [
      ['whole', 96, 88, '온음표 4박'],
      ['half', 152, 94, '2분음표 2박'],
      ['quarter', 206, 88, '4분음표 1박'],
      ['eighth', 260, 94, '8분음표 ½박'],
      ['dotq', 318, 88, '점4분 1.5박']
    ];
    notes.forEach(function (nn, k) {
      var type = nn[0], x = nn[1], y = nn[2];
      if (type === 'whole') { s += El(x, y, 9, 6, { f: 'none', s: INK, w: 2.2, rot: -20 }); }
      else {
        s += El(x, y, 8.5, 5.8, { f: type === 'half' ? 'none' : INK, s: INK, w: 2.2, rot: -20 });
        s += Ln(x + 8, y - 1, x + 8, y - 28, { c: INK, w: 1.8 });
        if (type === 'eighth') s += Pth('M' + (x + 8) + ' ' + (y - 28) + ' C ' + (x + 16) + ' ' + (y - 22) + ' ' + (x + 16) + ' ' + (y - 14) + ' ' + (x + 11) + ' ' + (y - 10), { s: INK, w: 1.8, cap: true });
        if (type === 'dotq') s += Ci(x + 17, y - 2, 2.4, { f: INK });
      }
      s += T(x, 128, nn[3], { fs: 10, c: MUT, a: 'middle' });
    });
    s += T(20, 22, '한 마디 4박 (4/4) — 점은 길이의 1.5배', { fs: 11.5, c: A, w: 700 });
    for (var b = 0; b < 4; b++) s += badge(62 + b * 24, 158, 9, String(b + 1), { fs: 10, f: A, cls: 'il-dot-seq', st: 'animation-delay:' + (b * 0.35) + 's' });
    s += T(162, 162, '박 세기: 1 · 2 · 3 · 4', { fs: 10.5, c: MUT });
    s += T(20, 192, '기타는 실제 소리보다 한 옥타브 높게 적어요(높은음자리표의 8vb).', { fs: 10.5, c: MUT });
    s += T(20, 210, '3/4 = 3박, 6/8 = 8분음표 6개.', { fs: 10.5, c: MUT });
    return wrap('0 0 360 220', '오선보 기초 — 4/4박, 온음표부터 8분음표, 점음표', s);
  }

  /* 자세 */
  function basicPosture() {
    var s = '';
    s += Ln(16, 200, 346, 200, { c: '#a39a88', w: 2 });
    // 의자
    s += Rc(52, 150, 96, 8, { rx: 3, f: '#d9c7a7', s: '#a98f66', w: 1.4 });
    s += Ln(62, 158, 62, 200, { c: '#a98f66', w: 3 }); s += Ln(138, 158, 138, 200, { c: '#a98f66', w: 3 });
    // 발판
    s += Rc(148, 188, 46, 7, { rx: 3, f: '#d9c7a7', s: '#a98f66', w: 1.4 });
    s += Ln(158, 195, 158, 200, { c: '#a98f66', w: 2.6 }); s += Ln(184, 195, 184, 200, { c: '#a98f66', w: 2.6 });
    // 사람(옆모습)
    s += Ci(94, 52, 16, { f: SKIN, s: SKINL, w: 1.6 });
    s += Pth('M88 68 C 86 96 96 126 102 150 L 136 150 C 130 122 124 92 114 70 Z', { f: '#cfe3db', s: A, w: 1.6 });
    s += Pth('M102 150 L 176 150 Q 188 152 188 160 L 176 166 L 104 164 Z', { f: '#cfe3db', s: A, w: 1.6 });
    s += Ln(182, 162, 172, 190, { c: A, w: 7, cap: 'round' });
    s += El(170, 196, 12, 5, { f: '#cfe3db', s: A, w: 1.4 });
    // 기타
    s += '<g transform="rotate(-31 220 141)">' +
      Pth('M196 112 C222 100 262 106 268 141 C262 176 222 182 196 170 C180 162 178 120 196 112 Z', { f: WOOD, s: WOODL, w: 2 }) +
      Ci(222, 141, 14, { f: DARK }) + Ci(222, 141, 17, { s: WOODL, w: 1.6 }) +
      Rc(250, 128, 12, 26, { rx: 2, f: '#eed9b4', s: WOODL, w: 1.4 }) +
      Rc(96, 133, 102, 15, { f: WOODD, s: WOODL, w: 1.4 }) +
      Rc(80, 126, 18, 29, { rx: 2, f: '#4b3524', s: WOODL, w: 1.4 });
    for (var i = 0; i < 5; i++) s += Ln(196, 133 + i * 2.8, 258, 133 + i * 2.8, { c: '#f3ead6', w: 0.9 });
    s += '</g>';
    // 팔
    s += Pth('M120 84 Q 160 100 196 130', { s: A, w: 5, cap: true });
    // 기준선·각도
    s += Ln(196, 141, 290, 141, { c: MUT, w: 1.2, dash: '4 4' });
    s += Pth('M232 141 A 36 36 0 0 0 231 127', { s: WARN, w: 2.2 });
    s += T(246, 136, '30~45°', { fs: 11.5, c: WARN, w: 700 });
    // 머리 높이
    s += Ln(94, 52, 300, 52, { c: SKY, w: 1.2, dash: '4 4' });
    s += T(346, 56, '헤드 = 눈높이', { fs: 10, c: SKY, w: 700, a: 'end' });
    // 어깨
    s += Ln(74, 74, 130, 74, { c: OK, w: 2 });
    s += T(52, 78, '어깨 수평', { fs: 10.5, c: OK, w: 700 });
    s += T(146, 214, '왼발 발판 ≈ 15cm', { fs: 10.5, c: MUT });
    s += T(206, 214, '몸통 허리 ↔ 왼 허벅지', { fs: 10.5, c: MUT });
    return wrap('0 0 360 222', '바른 자세 — 왼발 발판, 넥 30~45°, 헤드 눈높이, 어깨 수평', s);
  }

  /* 오른손 기본 */
  function basicRightHand() {
    var s = '';
    var ys = [56, 74, 92, 110, 128, 146];
    for (var i = 0; i < 6; i++) {
      s += T(22, ys[i] + 4, String(i + 1), { fs: 10, c: MUT, a: 'middle' });
      s += Ln(36, ys[i], 250, ys[i], { c: i === 0 ? '#8a8375' : LN, w: 1.5 });
    }
    s += Ci(300, 112, 24, { f: DARK }); s += Ci(300, 112, 27, { s: WOODL, w: 2 });
    s += Rc(326, 96, 16, 34, { rx: 2, f: '#eed9b4', s: WOODL, w: 1.4 });
    // 손목 아치
    s += Pth('M146 100 Q 170 78 204 104', { s: A, w: 2.4, dash: '4 3' });
    s += T(150, 70, '손목은 가볍게 아치', { fs: 10.5, c: A, w: 700 });
    // 손가락 원 p i m a
    s += badge(86, 128, 12, 'p', { fs: 13 }); s += T(86, 152, '엄지', { fs: 9.5, c: MUT, a: 'middle' });
    s += badge(116, 92, 12, 'i', { fs: 13 }); s += T(116, 72, '검지', { fs: 9.5, c: MUT, a: 'middle' });
    s += badge(116, 74, 12, 'm', { fs: 13 }); s += T(140, 60, '중지', { fs: 9.5, c: MUT, a: 'middle' });
    s += badge(116, 56, 12, 'a', { fs: 13 }); s += T(140, 42, '약지', { fs: 9.5, c: MUT, a: 'middle' });
    // p가 i보다 앞(지판 쪽)
    s += '<g class="il-slide"><line x1="66" y1="120" x2="88" y2="120" stroke="' + WARN + '" stroke-width="2"/></g>';
    s += T(200, 176, '← 엄지 p는 i보다 지판 쪽(앞)에', { fs: 10.5, c: WARN, w: 700 });
    // 타스토 / 폰티첼로
    s += Rc(16, 192, 156, 24, { rx: 8, f: A2 });
    s += T(94, 208, '◀ 타스토(지판 쪽) = 따뜻', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(188, 192, 156, 24, { rx: 8, f: '#fff1e6' });
    s += T(266, 208, '폰티첼로(브리지 쪽) = 밝음 ▶', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += T(204, 22, '치는 위치: 사운드홀 ↔ 브리지 사이', { fs: 10.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 222', '오른손 기본 — 팔뚝은 가장자리에, 손목 아치, p가 i보다 앞', s);
  }

  /* 왼손 기본 */
  function basicLeftHand() {
    var s = '';
    s += Rc(8, 8, 172, 204, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += Rc(184, 8, 168, 204, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(94, 28, '넥 단면 — 엄지 위치', { fs: 11.5, c: A, w: 700, a: 'middle' });
    // 넥 단면
    s += Rc(34, 88, 140, 54, { rx: 10, f: WOOD, s: WOODL, w: 1.6 });
    s += Rc(34, 82, 140, 12, { rx: 4, f: '#6b4f33', s: WOODL, w: 1.2 });
    // 줄 (단면)
    for (var i = 0; i < 6; i++) s += Ci(52 + i * 21, 78, 3.4, { f: '#8c8577' });
    // 손가락 네 개
    for (var k = 0; k < 4; k++) {
      var fx = 66 + k * 22;
      s += Pth('M' + (fx - 5) + ' 22 Q ' + fx + ' 46 ' + fx + ' 70', { s: SKINL, w: 9, cap: true });
      s += Pth('M' + (fx - 5) + ' 22 Q ' + fx + ' 46 ' + fx + ' 70', { s: SKIN, w: 6, cap: true });
      s += Ci(fx, 74, 4.6, { f: SKIN, s: SKINL, w: 1 });
    }
    // 엄지
    s += Pth('M96 184 Q 106 160 112 146', { s: SKINL, w: 13, cap: true });
    s += Pth('M96 184 Q 106 160 112 146', { s: SKIN, w: 9, cap: true });
    s += T(94, 204, '엄지는 넥 뒤 중앙, 2번 손가락 뒤쪽', { fs: 10, c: MUT, a: 'middle' });
    s += T(94, 46, '손가락 끝을 세워 누르기', { fs: 10.5, c: WARN, w: 700, a: 'middle' });

    s += T(268, 28, '프렛 바로 뒤(몸통 쪽)', { fs: 11.5, c: A, w: 700, a: 'middle' });
    s += Rc(206, 70, 128, 70, { f: WOOD, s: WOODL, w: 1.4 });
    for (var j = 0; j < 6; j++) s += Ln(206, 78 + j * 10.5, 334, 78 + j * 10.5, { c: '#d8c7a5', w: 1 });
    s += Ln(252, 68, 252, 142, { c: '#9c9c9c', w: 4 });
    s += Ln(300, 68, 300, 142, { c: '#9c9c9c', w: 4 });
    s += badge(238, 104, 11, '2', { f: A });
    s += arrow(238, 122, 247, 122, WARN, { w: 2 });
    s += T(268, 158, '프렛 위가 아니라 바로 뒤를 누름', { fs: 10, c: MUT, a: 'middle' });
    s += T(268, 178, '손바닥은 떼고 손목은 펴기', { fs: 10, c: MUT, a: 'middle' });
    s += T(268, 196, '손가락을 세워야 옆 줄이 안 막혀요', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 222', '왼손 기본 — 엄지는 넥 뒤 중앙, 손끝은 프렛 바로 뒤', s);
  }

  /* 아포얀도와 알아이레 */
  function basicStrokes() {
    var s = '';
    s += Rc(8, 8, 168, 204, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += Rc(184, 8, 168, 204, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(92, 28, '아포얀도 (레스트)', { fs: 11.5, c: A, w: 700, a: 'middle' });
    s += T(268, 28, '알아이레 (프리)', { fs: 11.5, c: A, w: 700, a: 'middle' });
    // 줄 단면 두 개씩
    [56, 114].forEach(function (cx) { s += Ci(cx, 132, 8, { f: '#8c8577' }); });
    [232, 290].forEach(function (cx) { s += Ci(cx, 132, 8, { f: '#8c8577' }); });
    // 아포얀도 손가락
    s += Pth('M84 44 Q 84 84 82 108', { s: SKINL, w: 12, cap: true });
    s += Pth('M84 44 Q 84 84 82 108', { s: SKIN, w: 8, cap: true });
    s += arrow(82, 104, 92, 134, WARN, { w: 2.4, cls: 'il-flow' });
    s += Pth('M86 136 Q 100 148 112 134', { s: A, w: 2, dash: '3 3' });
    s += T(92, 170, '친 뒤 옆 줄에 기대어 멈춤', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(92, 186, '굵고 큰 소리 · 멜로디·음계', { fs: 10, c: MUT, a: 'middle' });
    s += T(92, 202, '손가락이 줄을 아래로 누르듯', { fs: 10, c: MUT, a: 'middle' });
    // 알아이레 손가락
    s += Pth('M260 44 Q 260 84 258 108', { s: SKINL, w: 12, cap: true });
    s += Pth('M260 44 Q 260 84 258 108', { s: SKIN, w: 8, cap: true });
    s += Pth('M258 108 Q 262 136 292 118', { s: WARN, w: 2.4, dash: '4 4', cls: 'il-dash', cap: true });
    s += arrow(286, 121, 300, 112, WARN, { w: 2.2 });
    s += T(268, 170, '친 뒤 손바닥 쪽 허공으로 빠짐', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(268, 186, '가볍고 밝은 소리 · 아르페지오·화음', { fs: 10, c: MUT, a: 'middle' });
    s += T(268, 202, '손가락을 줄에 대지 않고 지나감', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 222', '아포얀도와 알아이레 — 기대어 멈춤 vs 허공으로 빠짐', s);
  }

  /* 손톱 관리 */
  function basicNails() {
    var s = '';
    // 손끝 옆모습
    s += Pth('M70 170 C 60 130 70 96 108 88 C 150 82 166 120 158 170 Z', { f: SKIN, s: SKINL, w: 1.6 });
    s += Pth('M108 90 C 140 84 166 100 168 122 L 176 120 C 176 98 148 78 112 84 Z', { f: '#fbf6ee', s: SKINL, w: 1.4 });
    s += Ln(168, 96, 186, 96, { c: WARN, w: 1.2 }); s += Ln(176, 96, 176, 124, { c: WARN, w: 1.2 });
    s += T(190, 108, '1~2mm', { fs: 10.5, c: WARN, w: 700 });
    s += T(112, 196, '오른손: 손끝에서 1~2mm, 둥글게', { fs: 10.5, c: MUT, a: 'middle' });
    // 손톱 정면
    s += Pth('M268 74 C 244 78 232 100 236 126 C 240 150 262 162 288 158 C 310 154 322 132 316 108 C 310 88 292 74 268 74 Z', { f: '#fbf6ee', s: SKINL, w: 1.6 });
    s += Pth('M268 86 C 252 90 244 104 246 122 C 250 140 266 148 286 145', { s: '#e7dccb', w: 1.4 });
    s += '<path d="M252 100 L 292 92" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8" class="il-shine"/>';
    s += T(276, 196, '표면을 고운 사포(1000~2000방)로', { fs: 10.5, c: MUT, a: 'middle' });
    // 왼손
    s += Rc(20, 20, 120, 40, { rx: 8, f: A2 });
    s += T(80, 38, '왼손 손톱 = 짧게', { fs: 11, c: A, w: 700, a: 'middle' });
    s += T(80, 52, '길면 지판에 닿아 소리가 막혀요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 212', '손톱 관리 — 오른손은 1~2mm 둥글게, 왼손은 짧게', s);
  }

  /* 연습 습관 */
  function basicHabit() {
    var s = '';
    var cx = 108, cy = 116, r = 56, C = 2 * Math.PI * r;
    var segs = [[0.125, A, '워밍업 5분'], [0.3125, '#3f8f77', '기술 10~15분'], [0.4375, MID, '곡 15~20분'], [0.125, '#8c8577', '녹음·리뷰']];
    var off = 0;
    segs.forEach(function (sg) {
      var len = C * sg[0];
      s += Ci(cx, cy, r, { s: sg[1], w: 20, cls: 'il-donut', st: 'stroke-dasharray:' + len.toFixed(1) + ' ' + C.toFixed(1) + ';stroke-dashoffset:' + (-C * off).toFixed(1) + ';transform:rotate(-90deg);transform-origin:' + cx + 'px ' + cy + 'px' });
      off += sg[0];
    });
    s += T(cx, cy - 2, '하루', { fs: 11, c: MUT, a: 'middle' });
    s += T(cx, cy + 16, '20~40분', { fs: 14, c: INK, w: 700, a: 'middle' });
    s += T(200, 52, '하루 20~40분 루틴', { fs: 12, c: A, w: 700 });
    var ly = 74;
    segs.forEach(function (sg) {
      s += Rc(200, ly - 10, 12, 12, { rx: 3, f: sg[1] });
      s += T(218, ly, sg[2], { fs: 11, c: INK });
      ly += 24;
    });
    s += Rc(196, 170, 152, 34, { rx: 8, f: A2 });
    s += T(204, 185, '메트로놈: 틀리지 않는 속도보다', { fs: 10, c: A });
    s += T(204, 198, '10% 느리게 → 매주 녹화 비교', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 216', '연습 습관 — 하루 20~40분, 워밍업→기술→곡→리뷰', s);
  }

  /* ================= 레벨 레슨 삽화 ================= */

  /* b1 자세와 기타 잡기 — 체크 3종 */
  function lvPosture() {
    var s = '';
    s += Rc(8, 8, 110, 150, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(63, 26, '넥 각도 30~45°', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Ln(30, 130, 96, 130, { c: MUT, w: 1.2, dash: '3 3' });
    s += Ln(30, 130, 86, 70, { c: WOODD, w: 6, cap: 'round' });
    s += Pth('M 58 130 A 28 28 0 0 0 56 116', { s: WARN, w: 2.2 });
    s += T(70, 112, '35°', { fs: 11, c: WARN, w: 700 });
    s += T(63, 148, '수평으로 눕히지 않기', { fs: 9.5, c: MUT, a: 'middle' });

    s += Rc(126, 8, 110, 150, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(181, 26, '어깨 수평·이완', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Ln(142, 86, 220, 86, { c: OK, w: 3, cap: 'round' });
    s += Ci(181, 66, 13, { f: SKIN, s: SKINL, w: 1.4 });
    s += T(181, 110, '어깨를 올리지 않기', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(181, 126, '숨을 편하게', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(181, 146, '✓ 정면 촬영으로 확인', { fs: 9.5, c: OK, a: 'middle', w: 700 });

    s += Rc(244, 8, 108, 150, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(298, 26, '헤드 눈높이', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Ci(270, 66, 12, { f: SKIN, s: SKINL, w: 1.4 });
    s += Ln(258, 66, 334, 66, { c: SKY, w: 1.2, dash: '3 3' });
    s += T(298, 84, '고개를 깊이 숙이지 않기', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(268, 110, 40, 6, { rx: 2, f: '#d9c7a7', s: '#a98f66', w: 1.2 });
    s += T(298, 134, '발판 ≈ 15cm', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(298, 148, '왼발을 올려요', { fs: 9.5, c: MUT, a: 'middle' });

    s += Rc(8, 166, 344, 26, { rx: 8, f: A2 });
    s += T(180, 183, '거울·사진으로 1분 자세 잡기 × 3회 — 10분 연주해도 안 아픈 자세', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 202', '바른 자세 체크 — 넥 30~45°, 어깨 수평, 헤드 눈높이, 발판', s);
  }

  /* b2 개방현 아포얀도 i-m 교대 */
  function lvIm() {
    var s = '';
    var ys = [50, 78, 106, 134];
    ['1', '2', '3', '4'].forEach(function (t, i) { s += T(28, ys[i] + 4, t + '번줄', { fs: 10, c: MUT }); s += Ln(64, ys[i], 330, ys[i], { c: i === 0 ? '#8a8375' : LN, w: 1.8 }); });
    // i, m 번갈아
    var seq = [['i', 112], ['m', 164], ['i', 216], ['m', 268]];
    seq.forEach(function (q, k) {
      s += badge(q[1], ys[0] - 26, 12, q[0], { fs: 13, cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.3) + 's' });
      s += arrow(q[1], ys[0] - 12, q[1], ys[0] - 5, A, { w: 1.6 });
      s += Pth('M' + (q[1] + 2) + ' ' + ys[0] + ' Q ' + (q[1] + 12) + ' ' + (ys[0] + 10) + ' ' + (q[1] + 6) + ' ' + (ys[1] - 4), { s: WARN, w: 1.8, dash: '3 3' });
    });
    s += T(20, 24, '1번줄을 i → m → i → m 고르게, 친 손가락은 2번줄에 기대어 멈춤', { fs: 10.5, c: A, w: 700 });
    s += Rc(16, 164, 156, 28, { rx: 8, f: A2 }); s += T(94, 182, '엄지 p는 6번줄에 앵커', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(184, 164, 160, 28, { rx: 8, f: '#fff1e6' }); s += T(264, 182, '♩=60 · 같은 크기·길이로', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += T(20, 208, '같은 손가락을 연달아 쓰지 않기 · 손 전체가 튀어 오르지 않게', { fs: 10, c: MUT });
    return wrap('0 0 360 216', '개방현 아포얀도 i-m 교대 — 1번줄 i→m→i→m', s);
  }

  /* b3 엄지(p) 탄현 */
  function lvThumb() {
    var s = '';
    ['4번줄', '5번줄', '6번줄'].forEach(function (t, i) {
      var y = 70 + i * 34;
      s += T(30, y + 4, t, { fs: 10.5, c: MUT }); s += Ln(78, y, 300, y, { c: LN, w: 2 });
    });
    // 엄지 궤도
    s += Ci(190, 104, 46, { s: A, w: 2, dash: '4 4' });
    s += badge(190, 104, 16, 'p', { fs: 16 });
    s += '<circle r="5" fill="' + WARN + '"><animateMotion dur="2.2s" repeatCount="indefinite" path="M190 70 A 34 34 0 1 1 189 70 Z"/></circle>';
    s += arrow(150, 150, 186, 138, MID, { w: 2 });
    s += T(100, 170, '손끝 마디 전체로 원을 그리듯', { fs: 10.5, c: MID, w: 700 });
    s += Rc(16, 182, 160, 26, { rx: 8, f: A2 }); s += T(96, 199, '손톱·살 경계로 치기', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(186, 182, 158, 26, { rx: 8, f: '#fff1e6' }); s += T(265, 199, '엄지 끝마디만 꺾지 않기', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += T(20, 24, '6-5-4-5 반복 ♩=60 · 엄지는 i보다 앞(지판 쪽)에 두어 부딪히지 않게', { fs: 10.5, c: A, w: 700 });
    return wrap('0 0 360 216', '엄지(p) 탄현 — 엄지 관절 전체로 원을 그리듯', s);
  }

  /* b4 크로매틱 1-2-3-4 */
  function lvChromatic() {
    var s = '';
    s += T(20, 24, '한 손가락 = 한 프렛 · 1 → 2 → 3 → 4 순서로', { fs: 11, c: A, w: 700 });
    s += Rc(30, 50, 300, 90, { rx: 6, f: WOOD, s: WOODL, w: 1.5 });
    for (var i = 0; i <= 6; i++) s += Ln(30 + i * 50, 50, 30 + i * 50, 140, { c: i === 0 ? '#fff' : '#9c9c9c', w: i === 0 ? 4 : 3 });
    for (var j = 0; j < 5; j++) s += Ln(30, 66 + j * 18, 330, 66 + j * 18, { c: '#d8c7a5', w: 1 });
    for (var k = 0; k < 4; k++) {
      s += badge(55 + k * 50, 104, 13, String(k + 1), { fs: 13, cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.35) + 's' });
    }
    s += T(30, 160, '1프렛', { fs: 9.5, c: MUT, a: 'middle' }); s += T(280, 160, '4프렛', { fs: 9.5, c: MUT, a: 'middle' });
    s += arrow(40, 180, 320, 180, MID, { w: 2, dash: '5 4', cls: 'il-dash' });
    s += T(180, 200, '같은 줄을 다 치면 다음 줄로 → 6→1번줄 왕복', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(16, 208, 328, 24, { rx: 8, f: A2 }); s += T(180, 224, '손가락 끝을 세우고 · 프렛 바로 뒤 · 다음 손가락 누른 뒤 이전 손가락 떼기', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 240', '크로매틱 1-2-3-4 — 한 손가락 한 프렛, 손끝 세우기', s);
  }

  /* b5 1포지션 C장조 음계 */
  function lvCScale() {
    var s = '';
    s += T(20, 24, '1포지션 C장조 — 5번줄 3프렛 C에서 시작해 2번줄 1프렛 C까지', { fs: 10.5, c: A, w: 700 });
    var ys = [50, 74, 98, 122, 146, 170];
    var names = ['1 E', '2 B', '3 G', '4 D', '5 A', '6 E'];
    for (var i = 0; i < 6; i++) {
      s += T(18, ys[i] + 4, names[i], { fs: 9.5, c: MUT });
      s += Ln(48, ys[i], 344, ys[i], { c: LN, w: 1.4 });
    }
    for (var x = 76; x <= 320; x += 48) s += Ln(x, 44, x, 176, { c: '#d8c7a5', w: 1 });
    var notes = [[100, 5, 'C'], [148, 4, 'D'], [196, 4, 'E'], [244, 4, 'F'], [148, 3, 'G'], [196, 3, 'A'], [148, 2, 'B'], [196, 2, 'C']];
    notes.forEach(function (nn, k) {
      var i2 = nn[1] - 1;
      s += badge(nn[0], ys[i2], 12, nn[2], { fs: 11, f: A, cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.22) + 's' });
    });
    s += T(20, 196, '운지: 3 / 0 2 3 / 0 2 / 0 1 — i-m 교대 아포얀도 · ♩=60 8분음표', { fs: 10.5, c: MUT });
    return wrap('0 0 360 208', '1포지션 C장조 음계 — 5번줄 3프렛부터 2번줄 1프렛까지', s);
  }

  /* b6 첫 멜로디 */
  function lvFirstMelody() {
    var s = '';
    s += Rc(8, 8, 344, 96, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(20, 30, '환희의 송가 — 첫 구절', { fs: 11, c: A, w: 700 });
    var m1 = [['E', 'E', 'F', 'G'], ['G', 'F', 'E', 'D'], ['C', 'C', 'D', 'E'], ['E.', 'D.', 'D']];
    m1.forEach(function (bar, bi) {
      bar.forEach(function (note, ni) {
        var x = 26 + bi * 84 + ni * 20.5;
        s += badge(x + 6, 58, 8, note.replace('.', ''), { fs: 6.5 + (note.length === 1 ? 1 : 0), f: note.indexOf('.') >= 0 ? MID : A });
        s += Ln(x + 6, 66, x + 6, 84, { c: '#9c9c9c', w: 1.4 });
        if (note.indexOf('.') >= 0) s += Ci(x + 13, 66, 1.8, { f: INK });
      });
      if (bi < 3) s += Ln(26 + (bi + 1) * 84 - 8, 46, 26 + (bi + 1) * 84 - 8, 88, { c: '#b9b3a6', w: 1.2 });
    });
    s += Rc(8, 110, 344, 96, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(20, 132, '작은별 — 첫 구절', { fs: 11, c: A, w: 700 });
    var m2 = [['C', 'C', 'G', 'G'], ['A', 'A', 'G'], ['F', 'F', 'E', 'E'], ['D', 'D', 'C']];
    m2.forEach(function (bar, bi) {
      bar.forEach(function (note, ni) {
        var x = 26 + bi * 84 + ni * 20.5;
        s += badge(x + 6, 160, 8, note, { fs: 6.5, f: note === 'G' ? OK : A });
        s += Ln(x + 6, 168, x + 6, 186, { c: '#9c9c9c', w: 1.4 });
      });
      if (bi < 3) s += Ln(26 + (bi + 1) * 84 - 8, 148, 26 + (bi + 1) * 84 - 8, 190, { c: '#b9b3a6', w: 1.2 });
    });
    s += T(180, 218, '메트로놈 ♩=60 · 각 음 길이 끝까지 · 긴 음을 짧게 끊지 않기', { fs: 10.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 226', '첫 멜로디 — 환희의 송가와 작은별 계이름', s);
  }

  /* b7 기본 화음 5개 — v1.44: 코드 그림을 키우고 3+2 배치로 겹침없이 (이전엔 5개를 한 줄에 욱어넣어 G7·Dm 이름과 그림이 겹치고 숫자가 6.5px) */
  function miniChord(x, y, name, frets, fingers, col) {
    var s = '', dx = 15, dy = 22, GW = 75, GH = 88, SN = ['E', 'A', 'D', 'G', 'B', 'E'];
    s += T(x + GW / 2, y - 42, name, { fs: 18, c: col || A, w: 800, a: 'middle' });
    for (var i = 0; i < 6; i++) s += Ln(x + i * dx, y, x + i * dx, y + GH, { c: '#8d8a82', w: 1.9 });
    for (var f = 0; f <= 4; f++) s += Ln(x, y + f * dy, x + GW, y + f * dy, { c: f === 0 ? '#1d1d1b' : '#c3bfb4', w: f === 0 ? 3.8 : 1.7 });
    frets.forEach(function (fr, i) {
      var cx = x + i * dx;
      if (fr === -1) s += Ln(cx - 4.6, y - 25, cx + 4.6, y - 16, { c: WARN, w: 2.4, cap: 'round' }) + Ln(cx + 4.6, y - 25, cx - 4.6, y - 16, { c: WARN, w: 2.4, cap: 'round' });
      else if (fr === 0) s += Ci(cx, y - 20.5, 5.2, { f: 'none', s: OK, w: 2.2 });
      else s += Ci(cx, y + (fr - .5) * dy, 9.2, { f: col || A }) + T(cx, y + (fr - .5) * dy + 4.5, fingers[i], { fs: 12.5, c: '#fff', a: 'middle', w: 800 });
    });
    for (var j = 0; j < 6; j++) s += T(x + j * dx, y + GH + 16, SN[j], { fs: 11, c: MUT, a: 'middle' });
    return s;
  }
  function lvChords() {
    var s = '';
    s += miniChord(18, 64, 'Am', [-1, 0, 2, 2, 1, 0], ['', '', '2', '3', '1', ''], A);
    s += miniChord(124, 64, 'E', [0, 2, 2, 1, 0, 0], ['', '2', '3', '1', '', ''], A);
    s += miniChord(230, 64, 'C', [-1, 3, 2, 0, 1, 0], ['', '3', '2', '', '1', ''], A);
    s += miniChord(18, 250, 'G7', [3, 2, 0, 0, 0, 1], ['3', '2', '', '', '', '1'], A);
    s += miniChord(124, 250, 'Dm', [-1, -1, 0, 2, 3, 1], ['', '', '', '2', '3', '1'], A);
    s += Rc(18, 372, 284, 44, { rx: 8, f: A2 });
    s += T(30, 390, '화음 전환 목표: 1박 안에 다음 코드로', { fs: 12, c: A, w: 700 });
    s += T(30, 408, '모양을 통째로 옮기기 · p로 저음, i-m-a 동시에', { fs: 11, c: MUT });
    s += T(160, 440, '✕ = 안 치는 줄 · ○ = 개방현 · 숫자 = 왼손 손가락', { fs: 11.5, c: MUT, a: 'middle' });
    s += T(160, 462, 'Am ↔ C 는 1번 손가락(검지)을 떼지 않고 미끄러지듯', { fs: 12, c: A, w: 700, a: 'middle' });
    return wrap('0 0 320 476', '기본 화음 Am·E·C·G7·Dm 과 코드 전환', s);
  }

  /* b8 p-i-m-a 아르페지오 */
  function lvArp() {
    var s = '';
    var ys = [50, 76, 102, 128, 154, 180];
    ['1', '2', '3', '4', '5', '6'].forEach(function (t, i) { s += T(24, ys[i] + 4, t, { fs: 10, c: MUT, a: 'middle' }); s += Ln(40, ys[i], 300, ys[i], { c: LN, w: 1.4 }); });
    var map = [['p', 5, 90], ['i', 3, 130], ['m', 2, 170], ['a', 1, 210], ['m', 2, 250], ['i', 3, 290]];
    map.forEach(function (q, k) {
      s += badge(q[2], ys[q[1] - 1], 12, q[0], { fs: 12, f: k === 3 ? MID : A, cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.28) + 's' });
    });
    s += T(20, 24, 'p=5번 · i=3번 · m=2번 · a=1번 — p-i-m-a-m-i (6/8, 알아이레)', { fs: 10.5, c: A, w: 700 });
    s += T(180, 208, 'a 손가락 음량을 i와 맞추기 · 손등은 고정, 손가락만 움직여요', { fs: 10.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 216', 'p-i-m-a 아르페지오 — p-i-m-a-m-i 순서와 줄 배치', s);
  }

  /* m1 줄리아니 120 아르페지오 */
  function lvGiuliani() {
    var s = '';
    var pats = [['p-i-m', '패턴 1'], ['p-i-m-i', '패턴 2'], ['p-i-m-a-m-i', '패턴 3']];
    pats.forEach(function (pt, k) {
      var y = 58 + k * 50;
      s += T(16, y + 14, pt[1], { fs: 11, c: A, w: 700 });
      pt[0].split('-').forEach(function (f, i) {
        var x = 86 + i * 40;
        s += badge(x, y, 14, f, { fs: 14, f: f === 'p' ? A : (f === 'a' ? MID : '#447a6c'), cls: 'il-dot-seq', st: 'animation-delay:' + ((k * 0.4 + i * 0.2) % 2.4) + 's' });
        if (i < pt[0].split('-').length - 1) s += Ln(x + 16, y, x + 24, y, { c: '#b9b3a6', w: 2 });
      });
      s += T(Math.min(86 + pt[0].split('-').length * 40 + 4, 312), y + 4, '→ 반복', { fs: 10, c: MUT });
    });
    s += Rc(16, 196, 328, 24, { rx: 8, f: A2 }); s += T(180, 212, '저음은 음가 끝까지 울림 유지 · 손목 회전 최소 · ♩=60~80', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 228', '줄리아니 120 아르페지오 — 세 가지 오른손 패턴', s);
  }

  /* m2 슬러 */
  function lvSlur() {
    var s = '';
    s += Rc(8, 8, 172, 196, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += Rc(184, 8, 168, 196, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(94, 30, '해머온 (올림)', { fs: 12, c: A, w: 700, a: 'middle' });
    s += T(268, 30, '풀오프 (내림)', { fs: 12, c: A, w: 700, a: 'middle' });
    // 공통 지판
    function fboard(x0) {
      var t = Rc(x0, 88, 140, 34, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
      t += Ln(x0 + 70, 88, x0 + 70, 122, { c: '#9c9c9c', w: 4 });
      t += Ln(x0 + 112, 88, x0 + 112, 122, { c: '#9c9c9c', w: 4 });
      return t;
    }
    // 왼쪽: 0 → 2 해머온
    s += fboard(24);
    s += badge(64, 105, 11, '0', { f: OK, fs: 11 }); s += badge(112, 105, 11, '2', { f: A, fs: 11 });
    s += Pth('M 64 84 Q 90 54 112 82', { s: WARN, w: 2.4, cap: true, dash: '4 4', cls: 'il-dash' });
    s += arrow(108, 82, 112, 90, WARN, { w: 2 });
    s += T(94, 150, '손가락을 미리 띄웠다가', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(94, 166, '짧게 낙하해 2프렛을 친다', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(94, 190, '오른손 소리와 같은 음량', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    // 오른쪽: 2 → 0 풀오프
    s += fboard(200);
    s += badge(240, 105, 11, '2', { f: A, fs: 11 }); s += badge(288, 105, 11, '0', { f: OK, fs: 11 });
    s += Pth('M 240 84 Q 268 58 288 84', { s: WARN, w: 2.4, cap: true, dash: '4 4', cls: 'il-dash' });
    s += arrow(284, 86, 288, 92, WARN, { w: 2 });
    s += T(268, 150, '아래 줄 방향으로 당겨', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(268, 166, '튕기듯 떼어 0(개방현)', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(268, 190, '박에 정확히 · 너무 세게 누르지 않기', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    return wrap('0 0 360 216', '슬러 — 해머온(0→2)과 풀오프(2→0)', s);
  }

  /* m3 하프 바레와 풀 바레 */
  function lvBarre() {
    var s = '';
    s += T(20, 24, '검지 옆면으로 누르고 팔 무게로 — 엄지로 쥐어짜지 않기', { fs: 10.5, c: A, w: 700 });
    // 하프 바레
    s += T(94, 52, '하프 바레 (F 스몰)', { fs: 11, c: A, w: 700, a: 'middle' });
    s += Rc(24, 66, 140, 96, { rx: 4, f: PAPER, s: LN, w: 1 });
    for (var i = 0; i < 6; i++) s += Ln(38 + i * 18, 66, 38 + i * 18, 162, { c: '#c9c3b5', w: 1.2 });
    for (var f = 0; f < 4; f++) s += Ln(24, 78 + f * 28, 164, 78 + f * 28, { c: '#c9c3b5', w: 1 });
    s += Rc(56, 74, 30, 14, { rx: 7, f: A });
    s += T(94, 86, '1', { fs: 10, c: '#fff', w: 700, a: 'middle' });
    s += badge(110, 116, 9, '3', { fs: 10 }); s += badge(128, 145, 9, '2', { fs: 10 });

    // 풀 바레
    s += T(268, 52, '풀 바레 (6줄 전체)', { fs: 11, c: A, w: 700, a: 'middle' });
    s += Rc(198, 66, 140, 96, { rx: 4, f: PAPER, s: LN, w: 1 });
    for (var j = 0; j < 6; j++) s += Ln(212 + j * 18, 66, 212 + j * 18, 162, { c: '#c9c3b5', w: 1.2 });
    for (var g = 0; g < 4; g++) s += Ln(198, 78 + g * 28, 338, 78 + g * 28, { c: '#c9c3b5', w: 1 });
    s += Rc(206, 74, 130, 14, { rx: 7, f: A });
    s += T(270, 86, '1 (검지 옆면으로 6줄 모두)', { fs: 8.5, c: '#fff', w: 700, a: 'middle' });
    s += badge(258, 116, 9, '3', { fs: 10 }); s += badge(276, 145, 9, '4', { fs: 10 }); s += badge(294, 116, 9, '2', { fs: 10 }); s += badge(294, 145, 9, '4', { fs: 10 });

    s += Rc(16, 176, 328, 24, { rx: 8, f: A2 }); s += T(180, 192, '바레 4박 누르고 4박 풀기 × 8 · 검지 옆면을 살짝 돌려요', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 212', '하프 바레와 풀 바레 — 검지 옆면으로 필요한 줄만', s);
  }

  /* m4 포지션 이동(시프트) */
  function lvShift() {
    var s = '';
    s += T(20, 24, '1 → 5 → 7 → 5 → 1 포지션 — 가이드 핑거로 미끄러지듯', { fs: 10.5, c: A, w: 700 });
    s += Rc(20, 70, 320, 76, { rx: 6, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 11; i++) s += Ln(20 + i * 29.1, 70, 20 + i * 29.1, 146, { c: i === 0 ? '#fff' : '#9c9c9c', w: i === 0 ? 4 : (i % 5 === 0 || i === 7 ? 2.5 : 1.2) });
    for (var j = 0; j < 5; j++) s += Ln(20, 84 + j * 14, 340, 84 + j * 14, { c: '#d8c7a5', w: 1 });
    [[1, 45], [5, 162], [7, 220], [5, 162], [1, 45]].forEach(function (p, k) { s += T(p[1], 164, 'P' + p[0], { fs: 10, c: k === 2 ? WARN : MUT, a: 'middle', w: k === 2 ? 700 : 400 }); });
    s += Pth('M45 108 L 162 108 L 220 108', { s: MID, w: 2.4, dash: '4 4', cls: 'il-dash' });
    s += '<circle r="7" fill="' + WARN + '"><animateMotion dur="3.6s" repeatCount="indefinite" path="M45 108 L 162 108 L 220 108 L 162 108 L 45 108"/></circle>';
    s += Rc(16, 178, 328, 24, { rx: 8, f: A2 }); s += T(180, 194, '이동 중 압력 빼기 · 팔 전체로 · 도착 지점을 눈으로 미리 보기', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 212', '포지션 이동 — 1→5→7→5→1, 가이드 핑거로 미끄러지듯', s);
  }

  /* m5 2옥타브 음계와 3도·6도 */
  function lvOctaveScale() {
    var s = '';
    s += T(20, 24, '2옥타브 음계 ♩=80 — 시프트 지점을 정하고 3도·6도로 변형', { fs: 10.5, c: A, w: 700 });
    var ys = [56, 80, 104, 128, 152];
    ['1', '2', '3', '4', '5'].forEach(function (t, i) { s += Ln(40, ys[i], 330, ys[i], { c: LN, w: 1.4 }); });
    for (var i = 0; i <= 12; i++) s += Ln(40 + i * 24.2, 50, 40 + i * 24.2, 158, { c: '#d8c7a5', w: 1 });
    // 음계 자리: 1·2·3번줄 스케일 (개념도)
    var dots = [[58, 0], [82, 0], [106, 1], [130, 1], [154, 1], [178, 2], [202, 2], [226, 2], [250, 3], [274, 3], [298, 3], [322, 4]];
    dots.forEach(function (d, k) { s += badge(40 + (k + 1) * 24.2 - 12, ys[d[1]], 9, String(k % 7 + 1), { fs: 8, f: k < 7 ? A : '#447a6c', cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.15) + 's' }); });
    s += T(24, 182, '3도: 1-3-2-4-3-5… · 6도: 1-6-2-5… — i-m 다음 m-a, a-m 교대', { fs: 10.5, c: MUT });
    s += T(24, 200, '점리듬 변형 3종으로 리듬을 흔들어도 음이 고르게', { fs: 10.5, c: MUT });
    return wrap('0 0 360 212', '2옥타브 음계와 3도·6도 — 시프트 지점을 정해 연습', s);
  }

  /* m6 음색·셈여림 */
  function lvTone() {
    var s = '';
    s += T(20, 24, '치는 위치로 음색을 바꿔요 — 지판(타스토) ↔ 브리지(폰티첼로)', { fs: 11, c: A, w: 700 });
    s += Ln(40, 70, 320, 70, { c: '#8c8577', w: 2 });
    s += Ci(184, 70, 20, { f: DARK }); s += Ci(184, 70, 23, { s: WOODL, w: 1.6 });
    s += Rc(300, 58, 14, 28, { rx: 2, f: '#eed9b4', s: WOODL, w: 1.4 });
    s += T(60, 58, '타스토', { fs: 10.5, c: A, w: 700, a: 'middle' }); s += T(60, 104, '따뜻·부드럼', { fs: 10, c: MUT, a: 'middle' });
    s += T(286, 58, '폰티첼로', { fs: 10.5, c: WARN, w: 700, a: 'middle' }); s += T(286, 104, '밝고 날카로움', { fs: 10, c: MUT, a: 'middle' });
    s += '<circle r="8" fill="' + MID + '" opacity=".9"><animateMotion dur="3s" repeatCount="indefinite" path="M70 70 L 280 70 L 70 70"/></circle>';
    // 셈여림
    s += T(20, 138, '셈여림: 음량은 손가락 속도로 (힘으로 누르지 않기)', { fs: 10.5, c: A, w: 700 });
    s += Pth('M40 168 L 320 158', { s: INK, w: 1.6 });
    s += Pth('M40 168 L 320 178', { s: INK, w: 1.6 });
    var dyn = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
    dyn.forEach(function (d, k) { s += T(46 + k * 52, 198, d, { fs: 10.5, c: k < 2 ? A : (k < 4 ? MID : WARN), w: 700, a: 'middle' }); });
    s += T(180, 214, '같은 구절을 pp → ff 다섯 단계로 · 멜로디를 반주보다 크게', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 222', '음색·셈여림 — 타스토↔폰티첼로 위치와 pp~ff', s);
  }

  /* m7 소르·카르카시 에튀드 */
  function lvEtude() {
    var s = '';
    s += T(20, 24, '4마디씩 끊어 익히기 → 이어 붙이기 → 처음부터 끝까지 느리게', { fs: 11, c: A, w: 700 });
    var rows = [['1~4', 16, 0, '반복'], ['5~8', 16, 78, '반복'], ['1~8', 16, 156, '이어 붙이기'], ['처음~끝', 16, 208, '완주'] ];
    rows.forEach(function (r, k) {
      var w = k < 2 ? 150 : (k === 2 ? 300 : 300);
      var x = k === 0 ? 24 : (k === 1 ? 190 : 24);
      var y = k === 0 ? 52 : (k === 1 ? 52 : (k === 2 ? 116 : 172));
      s += Rc(x, y, w, 34, { rx: 8, f: k === 3 ? '#e9f4ef' : A2, s: A, w: 1.2 });
      s += T(x + w / 2, y + 21, r[0] + ' 마디 — ' + r[3], { fs: 11, c: A, w: 700, a: 'middle' });
      if (k < 2) s += Pth('M' + (x + 10) + ' ' + (y + 44) + ' Q ' + (x + w / 2) + ' ' + (y + 58) + ' ' + (x + w - 10) + ' ' + (y + 44), { s: MID, w: 2, dash: '4 4', cls: 'il-dash' });
    });
    s += arrow(180, 70, 188, 70, MID, { w: 2 });
    s += T(20, 222, '운지 표시 · 틀린 곳에서 멈추지 말고 느린 속도로 처음부터 끝까지', { fs: 9.5, c: MUT });
    return wrap('0 0 360 230', '소르·카르카시 에튀드 — 4마디 chunks로 익히기', s);
  }

  /* h1 트레몰로 p-a-m-i */
  function lvTremolo() {
    var s = '';
    s += T(20, 24, '트레몰로 p-a-m-i — 한 줄에서 16분음표, 손가락을 줄 가까이', { fs: 10.5, c: A, w: 700 });
    s += Ln(40, 72, 320, 72, { c: '#8a8375', w: 2 });
    var seq = ['p', 'a', 'm', 'i', 'p', 'a', 'm', 'i', 'p', 'a', 'm', 'i'];
    seq.forEach(function (f, k) {
      var x = 44 + k * 22.5;
      s += badge(x, 52, 9, f, { fs: 9, f: f === 'p' ? A : (f === 'a' ? MID : '#447a6c'), cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.16) + 's' });
      s += Ln(x, 64, x, 80, { c: '#b9b3a6', w: 1.4 });
    });
    // 리듬 4개 창
    for (var g = 0; g < 4; g++) {
      s += T(44 + g * 67.5, 104, '♪♪♪♪', { fs: 10, c: MUT });
      s += Rc(40 + g * 67.5, 90, 46, 18, { rx: 4, f: 'none', s: LN, w: 1 });
      s += T(63 + g * 67.5, 118, 'p', { fs: 10, c: A, w: 700, a: 'middle' });
    }
    s += T(20, 136, '음량 균형: a·m·i를 같은 세기로 — i가 유독 크면 "말 달리는 갤럽"이 돼요', { fs: 10, c: MUT });
    s += Rc(16, 148, 328, 24, { rx: 8, f: A2 }); s += T(180, 164, 'Am 화음 · 한 줄 반복 ♩=60→100 · 손목 고정 · 손가락 왕복 거리 짧게', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += T(20, 194, '알함브라의 추억 — p 다음 a-m-i를 같은 간격으로', { fs: 10, c: MUT });
    return wrap('0 0 360 204', '트레몰로 p-a-m-i — 같은 간격의 16분음표', s);
  }

  /* h2 고난도 바레·스트레치 */
  function lvStretch() {
    var s = '';
    s += T(20, 24, '4프렛 이상 벌리기 — 손목을 과하게 꺾지 말고 팔꿈치 각도로', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 62, 300, 78, { rx: 6, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 8; i++) s += Ln(30 + i * 37.5, 62, 30 + i * 37.5, 140, { c: '#9c9c9c', w: 2 });
    for (var j = 0; j < 5; j++) s += Ln(30, 76 + j * 14, 330, 76 + j * 14, { c: '#d8c7a5', w: 1 });
    for (var k = 0; k < 4; k++) s += badge(48 + k * 37.5, 101, 12, String(k + 1), { fs: 12, f: k === 3 ? WARN : A, cls: 'il-dot-seq', st: 'animation-delay:' + (k * 0.4) + 's' });
    s += arrow(48, 154, 160, 154, MID, { w: 2, dash: '4 4', cls: 'il-dash' });
    s += T(194, 158, '1→4 손가락 벌리기 (1→4 스트레치)', { fs: 10, c: MID, w: 700 });
    s += T(24, 182, '엄지를 아래로 내려 손을 열고, 손가락 사이 준비 운동 후 연습', { fs: 10.5, c: MUT });
    s += T(24, 200, '손목 과하게 꺾임 · 어깨 들림 주의 — 영상으로 각도 확인', { fs: 10.5, c: MUT });
    return wrap('0 0 360 210', '고난도 바레·스트레치 — 1번에서 4번 손가락까지 4프렛 벌리기', s);
  }

  /* h3 인공 하모닉스 */
  function lvHarmonic() {
    var s = '';
    s += T(20, 24, '인공 하모닉스 — 왼손 누른 음 +12프렛 위를 오른손 i로 살짝 대고 튕김', { fs: 10.5, c: A, w: 700 });
    s += Rc(20, 60, 320, 80, { rx: 6, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 16; i++) s += Ln(20 + i * 20, 60, 20 + i * 20, 140, { c: i === 0 ? '#fff' : (i % 5 === 0 || i === 12 ? '#777' : '#c9c3b5'), w: i === 0 ? 4 : (i % 5 === 0 || i === 12 ? 2.4 : 1) });
    for (var j = 0; j < 5; j++) s += Ln(20, 76 + j * 14, 340, 76 + j * 14, { c: '#d8c7a5', w: 1 });
    s += badge(70, 100, 12, '1', { fs: 12, f: A });
    s += T(70, 132, '누른 음', { fs: 9.5, c: MUT, a: 'middle' });
    s += badge(250, 100, 12, 'i', { fs: 12, f: MID });
    s += T(250, 150, '+12프렛 위를 살짝 대고 튕김', { fs: 9.5, c: MUT, a: 'middle' });
    s += arrow(84, 100, 236, 100, MID, { w: 2, dash: '5 4', cls: 'il-dash' });
    s += T(160, 90, '12프렛', { fs: 10, c: MID, w: 700, a: 'middle' });
    s += T(320, 44, '◇', { fs: 20, c: A }); s += T(336, 44, '하모닉스 표기', { fs: 9, c: MUT, a: 'end' });
    s += Rc(16, 170, 328, 24, { rx: 8, f: A2 }); s += T(180, 186, '줄에서 즉시 떼기 · 너무 오래 대고 있으면 소리가 안 나요', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 202', '인공 하모닉스 — 누른 음에서 12프렛 위를 살짝 만지고 튕기기', s);
  }

  /* h4 빠른 스케일 a-m-i·i-m-a */
  function lvFastScale() {
    var s = '';
    s += T(20, 24, '4음 버스트 → 8음 → 16음 — 손가락 움직임을 최소로, 이완 유지', { fs: 10.5, c: A, w: 700 });
    [4, 8, 16].forEach(function (nn, k) {
      var y = 50 + k * 40;
      s += T(20, y + 5, nn + '음', { fs: 11, c: A, w: 700 });
      for (var i = 0; i < nn; i++) {
        var cyc = ['i', 'm', 'a'];
        var f = cyc[i % 3];
        var x = 70 + i * (270 / nn) + 9;
        s += Ci(x, y, nn === 16 ? 5 : 7, { f: k === 2 ? MID : (f === 'a' ? MID : '#447a6c'), cls: 'il-dot-seq', st: 'animation-delay:' + ((i * 0.06) % 1.8) + 's' });
      }
    });
    s += T(20, 184, 'a-m-i · i-m-a 순환 — 손가락이 줄에서 떠오르는 높이를 1cm 이내로', { fs: 10.5, c: MUT });
    s += T(20, 202, '속도를 올리면 어깨가 긴장 — 10% 낮춰 정확할 때만 올리기', { fs: 10.5, c: MUT });
    return wrap('0 0 360 210', '빠른 스케일 a-m-i·i-m-a — 4음→8음→16음 버스트', s);
  }

  /* h5 라스게아도·탐보라·피치카토 */
  function lvSpecial() {
    var s = '';
    var xs = [8, 124, 240];
    var names = ['라스게아도', '탐보라', '피치카토'];
    xs.forEach(function (x, k) {
      s += Rc(x, 8, 112, 176, { rx: 10, f: PAPER, s: LN, w: 1 });
      s += T(x + 56, 28, names[k], { fs: 11, c: A, w: 700, a: 'middle' });
    });
    // 1 라스게아도: 손가락 부채
    for (var i = 0; i < 4; i++) {
      s += Pth('M' + (28 + i * 6) + ' ' + (92 - i * 4) + ' Q ' + (58 + i * 8) + ' ' + (66 + i * 8) + ' ' + (86 + i * 4) + ' ' + (84 + i * 14), { s: i === 0 ? WARN : A, w: 2.4, cap: true, cls: i === 0 ? 'il-pulse' : '' });
    }
    s += T(64, 150, 'c-a-m-i 순서로 펴며', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(64, 164, '줄을 긁어 내려요', { fs: 9.5, c: MUT, a: 'middle' });
    // 2 탐보라: 엄지 옆면
    s += Rc(140, 92, 80, 12, { rx: 5, f: SKIN, s: SKINL, w: 1.4 });
    s += arrow(180, 58, 180, 86, MID, { w: 2.4, cls: 'il-flow' });
    s += T(180, 122, '엄지 옆면으로', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 136, '브리지 근처를 두드림', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 162, '북소리', { fs: 10, c: WARN, w: 700, a: 'middle' });
    // 3 피치카토: 손날
    s += Ln(256, 130, 336, 130, { c: '#8a8375', w: 2 });
    s += Rc(292, 116, 12, 28, { rx: 2, f: '#eed9b4', s: WOODL, w: 1.4 });
    s += Pth('M270 70 L 318 104', { s: WARN, w: 3, cap: true, cls: 'il-pulse' });
    s += T(296, 122, '손날', { fs: 9.5, c: WARN, w: 700, a: 'middle' });
    s += T(296, 150, '손날을 브리지 위 줄에 살짝', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(296, 164, '막아 짧고 둔탁한 소리', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 202, '손목 전체로 휘두르지 말고 손가락·엄지·손날만', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 210', '라스게아도 · 탐보라 · 피치카토 — 스페인 특수 주법 3종', s);
  }

  /* h6 다성부 성부 분리 */
  function lvVoices() {
    var s = '';
    s += T(20, 24, '두 성부를 따로 — 윗성부와 저음의 길이를 각각 지킴', { fs: 10.5, c: A, w: 700 });
    // 위 성부
    s += T(20, 54, '윗성부', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 8; i++) { s += El(70 + i * 32, 62, 6.5, 4.5, { f: i === 0 ? 'none' : INK, s: INK, w: 1.6, rot: -20 }); s += Ln(76 + i * 32, 62, 76 + i * 32, 44, { c: INK, w: 1.4 }); }
    s += Ln(56, 48, 336, 48, { c: '#b9b3a6', w: 1 }); s += Ln(56, 70, 336, 70, { c: '#b9b3a6', w: 1 }); s += Ln(56, 56, 336, 56, { c: '#b9b3a6', w: 1 }); s += Ln(56, 64, 336, 64, { c: '#b9b3a6', w: 1 }); s += Ln(56, 42, 336, 42, { c: '#b9b3a6', w: 1 });
    // 아래 성부
    s += T(20, 110, '저음', { fs: 10.5, c: WARN, w: 700 });
    for (var j = 0; j < 4; j++) { s += El(80 + j * 64, 118, 7, 5, { f: 'none', s: WARN, w: 1.8, rot: -20 }); s += Ln(87 + j * 64, 118, 87 + j * 64, 98, { c: WARN, w: 1.5 }); }
    s += Ln(56, 100, 336, 100, { c: '#b9b3a6', w: 1 }); s += Ln(56, 126, 336, 126, { c: '#b9b3a6', w: 1 });
    s += T(20, 160, '윗성부는 8분음표로 흐르고, 저음은 2박·4박 길게 받쳐요', { fs: 10.5, c: MUT });
    s += Rc(16, 172, 328, 24, { rx: 8, f: A2 }); s += T(180, 188, '각 성부 따로 연주 → 노래하며 → 합치기 · 울리면 안 되는 저음은 댐핑', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 202', '다성부 성부 분리 — 윗성부 8분음표와 저음 2박 받침', s);
  }

  /* ================= 등록 ================= */
  var REG = { basic: {}, level: {}, gloss: {}, perf: {}, strum: {} };
  var BASIC = {
    '기타 각 부분': basicParts,
    '줄 번호와 조율': basicStrings,
    '손가락 기호': basicFingers,
    '타브(TAB) 읽는 법': basicTab,
    '오선보 기초': basicStaff,
    '자세': basicPosture,
    '오른손 기본': basicRightHand,
    '왼손 기본': basicLeftHand,
    '아포얀도와 알아이레': basicStrokes,
    '손톱 관리': basicNails,
    '연습 습관': basicHabit
  };
  Object.keys(BASIC).forEach(function (k) { REG.basic[k] = BASIC[k]; });
  var LEVEL = {
    b1: lvPosture, b2: lvIm, b3: lvThumb, b4: lvChromatic, b5: lvCScale, b6: lvFirstMelody, b7: lvChords, b8: lvArp,
    m1: lvGiuliani, m2: lvSlur, m3: lvBarre, m4: lvShift, m5: lvOctaveScale, m6: lvTone, m7: lvEtude,
    h1: lvTremolo, h2: lvStretch, h3: lvHarmonic, h4: lvFastScale, h5: lvSpecial, h6: lvVoices
  };
  Object.keys(LEVEL).forEach(function (k) { REG.level[k] = LEVEL[k]; });

  window.GTILLUS = {
    reg: function (kind, key, fn) { if (REG[kind]) REG[kind][key] = fn; },
    get: function (kind, key) {
      var f = REG[kind] && REG[kind][key];
      if (!f) return '';
      try { return typeof f === 'function' ? f() : f; } catch (e) { return ''; }
    },
    has: function (kind, key) { return !!(REG[kind] && REG[kind][key]); },
    counts: function () { return { basic: Object.keys(REG.basic).length, level: Object.keys(REG.level).length, gloss: Object.keys(REG.gloss).length, perf: Object.keys(REG.perf).length, strum: Object.keys(REG.strum).length }; }
  };
  window.GTIL = { A: A, A2: A2, INK: INK, MUT: MUT, LN: LN, WARN: WARN, OK: OK, MID: MID, SKY: SKY, WOOD: WOOD, WOODD: WOODD, WOODL: WOODL, SKIN: SKIN, SKINL: SKINL, PAPER: PAPER, DARK: DARK, esc: esc, T: T, Ln: Ln, Rc: Rc, Ci: Ci, El: El, Pth: Pth, arrow: arrow, badge: badge, wrap: wrap, tabStrings: tabStrings, STRING_NAMES: STRING_NAMES };
})();
