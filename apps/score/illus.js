/* 악보 서재 1.7.9 — 설명 전에 보여 주는 편곡·연주·악보 가이드 삽화 (움직이는 SVG)
   window.SCILLUS.principles() / .ranges() / .orchestra() / .c3limit() / .notation() / .flow()
   window.SCILLUS.mount() — panePerform·paneScore 의 빈 자리(#scGuidePerform, #scGuideArrange)에 길잡이를 붙입니다. */
(function () {
  'use strict';
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', OK = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb', PAPER = '#ffffff';
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function T(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.fs || 10.5) + '" fill="' + (o.c || INK) +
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
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') +
      (o.st ? ' style="' + o.st + '"' : '') + '/>';
  }
  function arrow(x1, y1, x2, y2, c, o) {
    o = o || {};
    var hl = o.hl || 6, sw = o.w || 2, ang = Math.atan2(y2 - y1, x2 - x1);
    var bx = x2 - hl * Math.cos(ang - 0.45), by = y2 - hl * Math.sin(ang - 0.45);
    var cx2 = x2 - hl * Math.cos(ang + 0.45), cy2 = y2 - hl * Math.sin(ang + 0.45);
    var xs = x2 - hl * 0.6 * Math.cos(ang), ys = y2 - hl * 0.6 * Math.sin(ang);
    return Ln(x1, y1, xs, ys, { c: c || A, w: sw, cap: 'round', dash: o.dash, cls: o.cls }) +
      Pth('M' + x2 + ' ' + y2 + ' L' + bx.toFixed(1) + ' ' + by.toFixed(1) + ' L' + cx2.toFixed(1) + ' ' + cy2.toFixed(1) + ' Z', { f: c || A });
  }
  function badge(cx, cy, r, text, o) {
    o = o || {};
    return Ci(cx, cy, r, { f: o.f || A, s: '#fff', w: 1.4, cls: o.cls, st: o.st }) +
      T(cx, cy + 3.5, text, { fs: o.fs || 10, c: '#fff', a: 'middle', w: 700 });
  }
  function wrap(vb, label, body) {
    return '<div class="illus"><svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc(label) + '" style="width:100%;height:auto">' + body + '</svg><div class="illus-cap">그림 · ' + esc(label) + '</div></div>';
  }

  /* ============ 1. 편곡 4대 원리 ============ */
  function principles() {
    var s = '';
    // 패널 4개 (2×2)
    var panels = [[8, 6], [184, 6], [8, 156], [184, 156]];
    panels.forEach(function (p) { s += Rc(p[0], p[1], 168, 150, { rx: 10, f: PAPER, s: LN, w: 1 }); });

    // ① 음역 배분
    s += T(20, 28, '① 음역 배분', { fs: 11, c: A, w: 700 });
    s += Rc(20, 66, 44, 46, { rx: 6, f: '#d7ebe3', s: A, w: 1.2 });
    s += Rc(68, 54, 44, 58, { rx: 6, f: A2, s: A, w: 1.2 });
    s += Rc(116, 42, 48, 70, { rx: 6, f: '#fff2e4', s: MID, w: 1.2 });
    s += T(42, 98, '저음', { fs: 9, c: A, w: 700, a: 'middle' });
    s += T(90, 90, '중음', { fs: 9, c: A, w: 700, a: 'middle' });
    s += T(140, 90, '고음', { fs: 9, c: MID, w: 700, a: 'middle' });
    s += badge(42, 52, 9, 'Vc', { fs: 7, f: A }); s += badge(90, 42, 9, 'Va', { fs: 7, f: A }); s += badge(140, 30, 9, 'Fl', { fs: 7, f: MID });
    s += T(20, 138, '저·중·고음을 골고루 나누기', { fs: 9, c: MUT });

    // ② 실음·이조
    s += T(196, 28, '② 실음(C) 기준 · 이조', { fs: 11, c: A, w: 700 });
    s += Rc(196, 52, 58, 44, { rx: 8, f: A2, s: A, w: 1.2 });
    s += T(225, 70, '기보음', { fs: 9, c: A, w: 700, a: 'middle' });
    s += T(225, 86, 'C4', { fs: 12, c: A, w: 700, a: 'middle' });
    s += arrow(258, 74, 286, 74, MID, { w: 2 });
    s += T(272, 62, '+7/+9', { fs: 8, c: MID, w: 700, a: 'middle' });
    s += Rc(290, 52, 54, 44, { rx: 8, f: '#fff2e4', s: WARN, w: 1.2 });
    s += T(317, 70, '실음', { fs: 9, c: WARN, w: 700, a: 'middle' });
    s += T(317, 86, 'G3', { fs: 12, c: WARN, w: 700, a: 'middle' });
    s += T(196, 120, '이조 악기는 기보음→실음으로 확인', { fs: 8.8, c: MUT });
    s += T(196, 138, '합주·화성은 실음(Concert) 기준', { fs: 8.8, c: MUT });

    // ③ 저음 한계 C3
    s += T(20, 178, '③ 저음 한계 (C3)', { fs: 11, c: A, w: 700 });
    s += Pth('M 24 232 L 24 210 C 44 204 62 210 80 210 C 98 210 116 204 134 210 C 148 214 160 208 170 208 L 170 232 Z', { f: '#e4e1d9', s: LN, w: 1 });
    s += Ln(92, 204, 92, 236, { c: WARN, w: 2.4, dash: '4 3' });
    s += T(92, 252, 'C3 (48)', { fs: 9, c: WARN, w: 700, a: 'middle' });
    s += T(44, 200, '아래 ↓', { fs: 8.5, c: WARN, w: 700 });
    s += T(140, 200, '위 ↑', { fs: 8.5, c: OK, w: 700 });
    s += badge(56, 222, 8, '✗', { f: WARN, fs: 9, cls: 'il-pulse' });
    s += badge(124, 222, 8, '✓', { f: OK, fs: 9 });
    s += T(20, 274, 'C3 아래 2·3도 밀집 금지', { fs: 8.8, c: MUT });
    s += T(20, 292, '근음·5도·옥타브 위주로 정리', { fs: 8.8, c: MUT });

    // ④ 성부 균형·호흡
    s += T(196, 178, '④ 성부 균형 · 관악 호흡', { fs: 11, c: A, w: 700 });
    var lanes = [['주선율', 202, MID, 26], ['대선율', 226, A, 86], ['화음', 250, A, 78], ['저음', 274, '#8c8577', 104]];
    lanes.forEach(function (l, i) {
      s += Rc(196, l[1] - 8, 34, 16, { rx: 4, f: l[2] === MID ? '#fff2e4' : A2, s: l[2], w: 1 });
      s += T(213, l[1] + 3, l[0], { fs: 7.5, c: l[2] === MID ? WARN : A, w: 700, a: 'middle' });
      s += Rc(234, l[1] - 8, l[3], 16, { rx: 4, f: l[2], w: 0, cls: i === 0 ? '' : 'il-pulse', st: 'animation-delay:' + (i * 0.35) + 's' });
    });
    s += T(340, 226, '♪', { fs: 11, c: SKY, cls: 'il-pulse' });
    s += T(196, 292, '주선율이 앞 · 관악은 호흡 쉼표', { fs: 8.8, c: MUT });
    return wrap('0 0 360 314', '편곡 4대 원리 — 음역 배분·실음 기준 보기·저음 한계·성부 균형과 호흡', s);
  }

  /* ============ 2. 악기군별 음역대·실음/이조 ============ */
  function ranges() {
    var s = '';
    var X0 = 78, X1 = 344, M0 = 24, M1 = 108;
    function xOf(m) { return X0 + (m - M0) / (M1 - M0) * (X1 - X0); }
    // octave grid C2..C8
    [36, 48, 60, 72, 84, 96, 108].forEach(function (m) {
      s += Ln(xOf(m), 36, xOf(m), 250, { c: '#e4e1d9', w: 1, dash: '2 3' });
      s += T(xOf(m), 264, 'C' + (m / 12 - 1), { fs: 8.5, c: MUT, a: 'middle' });
    });
    var rows = [
      ['피아노', 'C', 0, 21, 108, A],
      ['플루트', 'C', 0, 60, 96, A],
      ['바이올린', 'C', 0, 55, 100, A],
      ['클라리넷', 'B♭', 2, 50, 91, SKY],
      ['트럼펫', 'B♭', 2, 55, 84, SKY],
      ['프렌치 호른', 'F', 7, 40, 77, '#7b4fb0'],
      ['알토 색소폰', 'E♭', 9, 49, 84, WARN],
      ['테너 색소폰', 'B♭', 14, 44, 79, SKY]
    ];
    var y = 46;
    rows.forEach(function (r, i) {
      s += T(4, y + 3, r[0], { fs: 9.5, c: INK, w: 700 });
      s += T(4, y + 15, r[1] + (r[2] ? ' +' + r[2] : ' C조'), { fs: 7.5, c: r[5], w: 700 });
      s += Rc(xOf(r[3]), y - 6, Math.max(6, xOf(r[4]) - xOf(r[3])), 11, { rx: 5, f: r[5], w: 0, cls: i === 5 || i === 6 ? 'il-pulse' : '', st: 'animation-delay:' + (i * 0.18) + 's' });
      s += T(xOf(r[4]) + 4, y + 3, (r[2] ? '+' + r[2] : ''), { fs: 7.5, c: r[5], w: 700 });
      y += 25;
    });
    s += T(4, 20, '악기군별 실음 음역 — B♭·E♭·F 이조는 기보음이 실음보다 +만큼 높음', { fs: 10, c: A, w: 700 });
    s += Rc(4, 274, 352, 22, { rx: 6, f: A2 });
    s += T(180, 289, '예: 알토 색소폰(＋9) 기보 C4 → 실음 E♭3 · 호른(＋7) 기보 C4 → 실음 F3', { fs: 8.8, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 302', '악기군별 음역대와 실음/이조 비교 — C·B♭·E♭·F', s);
  }

  /* ============ 3. 오케스트라 편성 배치도 ============ */
  function orchestra() {
    var s = '';
    // 무대 부채꼴
    s += Pth('M 24 282 A 240 240 0 0 1 336 282 L 336 300 L 24 300 Z', { f: '#f7f5f0', s: LN, w: 1 });
    // 링 가이드
    [78, 120, 162, 198].forEach(function (r, i) { s += Pth('M ' + (180 - r) + ' 282 A ' + r + ' ' + r + ' 0 0 1 ' + (180 + r) + ' 282', { s: '#e4e1d9', w: 1, dash: '3 4' }); });
    // 지휘자
    s += Rc(150, 262, 60, 24, { rx: 8, f: A });
    s += T(180, 278, '지휘자', { fs: 10, c: '#fff', w: 700, a: 'middle' });
    s += Ln(180, 262, 180, 244, { c: A, w: 2 }); s += Ci(180, 241, 4, { f: A });
    // 현악 (앞줄)
    var strs = [['바이올린 I', 52, 212, 60, A], ['바이올린 II', 116, 204, 60, A], ['비올라', 180, 198, 52, A], ['첼로', 238, 204, 56, A], ['콘트라베이스', 298, 212, 50, A]];
    strs.forEach(function (b, i) { s += Rc(b[1], b[2], b[3], 24, { rx: 6, f: '#d7ebe3', s: A, w: 1.2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.18) + 's' }); s += T(b[1] + b[3] / 2, b[2] + 16, b[0], { fs: 8, c: A, w: 700, a: 'middle' }); });
    // 목관 (가운데줄)
    var woods = [['플루트', 74, 150, 54, SKY], ['오보에', 132, 144, 48, SKY], ['클라리넷', 184, 144, 52, SKY], ['바순', 240, 150, 48, SKY]];
    woods.forEach(function (b, i) { s += Rc(b[1], b[2], b[3], 24, { rx: 6, f: '#e7eefb', s: SKY, w: 1.2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.22) + 's' }); s += T(b[1] + b[3] / 2, b[2] + 16, b[0], { fs: 8, c: SKY, w: 700, a: 'middle' }); });
    // 금관 (뒤줄)
    var brass = [['호른', 94, 100, 48, MID], ['트럼펫', 146, 94, 52, MID], ['트롬본', 202, 96, 50, MID], ['튜바', 256, 102, 40, MID]];
    brass.forEach(function (b, i) { s += Rc(b[1], b[2], b[3], 24, { rx: 6, f: '#fff2e4', s: MID, w: 1.2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.26) + 's' }); s += T(b[1] + b[3] / 2, b[2] + 16, b[0], { fs: 8, c: MID, w: 700, a: 'middle' }); });
    // 타악 (맨 뒤)
    var perc = [['팀파니', 128, 56, 52, WARN], ['타악기', 192, 56, 56, WARN]];
    perc.forEach(function (b, i) { s += Rc(b[1], b[2], b[3], 22, { rx: 6, f: '#fff0e8', s: WARN, w: 1.2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.3) + 's' }); s += T(b[1] + b[3] / 2, b[2] + 15, b[0], { fs: 8, c: WARN, w: 700, a: 'middle' }); });
    // 하프 (왼쪽 옆)
    s += Rc(24, 176, 36, 22, { rx: 6, f: A2, s: A, w: 1.2 }); s += T(42, 191, '하프', { fs: 8, c: A, w: 700, a: 'middle' });
    // 범례
    s += T(8, 16, '오케스트라 배치 — 지휘자 앞에서부터 부채꼴: 현악 → 목관 → 금관 → 타악', { fs: 9.5, c: A, w: 700 });
    s += Rc(8, 24, 10, 10, { rx: 2, f: '#d7ebe3', s: A, w: 1 }); s += T(22, 33, '현악', { fs: 8.5, c: A });
    s += Rc(58, 24, 10, 10, { rx: 2, f: '#e7eefb', s: SKY, w: 1 }); s += T(72, 33, '목관', { fs: 8.5, c: SKY });
    s += Rc(108, 24, 10, 10, { rx: 2, f: '#fff2e4', s: MID, w: 1 }); s += T(122, 33, '금관', { fs: 8.5, c: MID });
    s += Rc(158, 24, 10, 10, { rx: 2, f: '#fff0e8', s: WARN, w: 1 }); s += T(172, 33, '타악', { fs: 8.5, c: WARN });
    return wrap('0 0 360 304', '오케스트라 편성 배치도 — 지휘자 앞 현악·목관·금관·타악 부채꼴', s);
  }

  /* ============ 4. C3 저음 한계선 피아노 건반 ============ */
  function c3limit() {
    var s = '';
    var x0 = 22, w = 14.4, white = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    var startMidi = 36; // C2
    var nWhite = 22;    // C2..C5 까지 22개 흰 건반
    // C3 아래 구역 음영
    var c3x = x0 + 7 * w;
    s += Rc(x0, 50, c3x - x0, 74, { rx: 4, f: '#fdece2', s: WARN, w: 1 });
    // 흰 건반
    for (var i = 0; i < nWhite; i++) {
      var x = x0 + i * w;
      var isC = (i % 7 === 0);
      s += Rc(x, 54, w - 1.5, 66, { rx: 2.5, f: isC ? '#f7fbf9' : '#fff', s: '#9c9c9c', w: 1.1 });
      if (isC) s += T(x + w / 2, 138, 'C' + (2 + i / 7), { fs: 8.5, c: A, w: 700, a: 'middle' });
    }
    // 검은 건반 (C# D# F# G# A#)
    var blackAfter = [0, 1, 3, 4, 5];
    for (var k = 0; k < 22; k++) {
      if (blackAfter.indexOf(k % 7) >= 0) {
        var bx = x0 + k * w + w * 0.64;
        s += Rc(bx, 54, w * 0.62, 40, { rx: 2, f: '#2f2c28' });
      }
    }
    // C3 강조
    s += Ln(c3x, 40, c3x, 152, { c: WARN, w: 2.4, dash: '5 4', cls: 'il-dash' });
    s += T(c3x + 4, 44, 'C3 (MIDI 48) 한계선', { fs: 10, c: WARN, w: 700 });
    // 예시: C3 아래 2도 ✗ → 옥타브 위 ✓
    s += badge(48, 100, 10, '✗', { f: WARN, fs: 11, cls: 'il-pulse' });
    s += T(48, 160, 'D♭2 + E♭2 (2도)', { fs: 9, c: WARN, w: 700, a: 'middle' });
    s += arrow(96, 100, 128, 100, OK, { w: 2 });
    s += T(112, 92, '+8va', { fs: 8, c: OK, w: 700, a: 'middle' });
    s += badge(190, 90, 10, '✓', { f: OK, fs: 11 });
    s += T(190, 116, 'D♭3 + E♭3', { fs: 9, c: OK, w: 700, a: 'middle' });
    s += T(8, 22, 'C3 저음 한계선 — 이 아래에서는 2도·3도 밀집을 피해요', { fs: 10.5, c: A, w: 700 });
    s += Rc(8, 182, 344, 34, { rx: 8, f: A2 });
    s += T(180, 198, 'C3 아래: 근음·5도·옥타브 위주로 (2·3도는 한 옥타브 위로 올려 정리)', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += T(180, 212, '편곡 엔진이 자동 점검 — [편곡 원리 체크]의 "저음 탁함 방지"', { fs: 9, c: MUT, a: 'middle' });
    return wrap('0 0 360 224', 'C3 저음 한계선 — 피아노 건반 위에서 C3 아래 2·3도 밀집 금지', s);
  }

  /* ============ 5. 악보 읽기·표기법 가이드 ============ */
  function notation() {
    var s = '';
    for (var i = 0; i < 5; i++) s += Ln(20, 68 + i * 11, 344, 68 + i * 11, { c: i === 0 || i === 4 ? '#8a8375' : LN, w: 1.1 });
    // 높은음자리표(간단한 G 표)
    s += Pth('M 34 104 C 24 98 26 86 36 82 C 46 78 50 88 42 94 C 34 100 30 110 36 116 C 44 122 54 110 48 96 C 44 86 38 72 40 62', { s: INK, w: 2, cap: true });
    // 조표 ♯
    s += T(62, 90, '♯', { fs: 16, c: INK, w: 700 }); s += T(74, 93, '♯', { fs: 16, c: INK, w: 700 });
    // 박자표
    s += T(96, 84, '4', { fs: 14, c: INK, w: 700, a: 'middle' }); s += T(96, 100, '4', { fs: 14, c: INK, w: 700, a: 'middle' });
    // 음표들: 온·2분·4분·8분
    s += El(130, 92, 8, 5.5, { f: 'none', s: INK, w: 2, rot: -20 });
    s += El(166, 86, 8, 5.5, { f: 'none', s: INK, w: 2, rot: -20 }); s += Ln(174, 86, 174, 62, { c: INK, w: 1.6 });
    s += El(206, 92, 8, 5.5, { f: INK, s: INK, w: 1.6, rot: -20 }); s += Ln(214, 92, 214, 62, { c: INK, w: 1.6 });
    s += El(246, 86, 8, 5.5, { f: INK, s: INK, w: 1.6, rot: -20 }); s += Ln(254, 86, 254, 62, { c: INK, w: 1.6 }); s += Pth('M 254 62 C 262 68 262 76 258 82', { s: INK, w: 1.6, cap: true });
    // 점음표
    s += El(286, 92, 8, 5.5, { f: INK, s: INK, w: 1.6, rot: -20 }); s += Ln(294, 92, 294, 62, { c: INK, w: 1.6 }); s += Ci(304, 92, 2.4, { f: INK });
    // 이음줄
    s += Pth('M 246 52 Q 270 40 292 54', { s: SKY, w: 1.8, cap: true });
    // 셈여림
    s += T(312, 98, 'p', { fs: 13, c: A, w: 700 }); s += T(330, 98, 'f', { fs: 13, c: WARN, w: 700 });
    // 라벨
    var labs = [[40, 136, '높은음자리표'], [74, 136, '조표'], [96, 136, '박자표'], [130, 136, '온음표'], [166, 136, '2분'], [206, 136, '4분'], [246, 136, '8분'], [292, 136, '점 = 1.5배']];
    labs.forEach(function (l) { s += T(l[0], l[1], l[2], { fs: 7.8, c: MUT, a: 'middle' }); });
    s += T(40, 150, '↕ 음높이', { fs: 8, c: SKY, w: 700, a: 'middle' });
    s += T(246, 150, '이음줄(슬러)', { fs: 8, c: SKY, w: 700, a: 'middle' });
    // 쉼표·반복·도돌이표
    s += Rc(20, 164, 324, 34, { rx: 8, f: A2 });
    s += T(30, 185, '♩= 템포', { fs: 10, c: A, w: 700 });
    s += T(104, 185, '4분 쉼표 = 1박', { fs: 10, c: A, w: 700 });
    s += T(210, 185, '‖: :‖ 반복', { fs: 10, c: A, w: 700 });
    s += T(290, 185, 'D.C. 처음', { fs: 10, c: A, w: 700 });
    s += T(20, 216, '마디 = 세로줄 사이 · 위 줄일수록 높은 음 (높은음자리표 기준)', { fs: 9, c: MUT });
    s += T(20, 230, '이 앱은 악보를 읽어 원곡(Concert)으로 연주합니다 — 이조 악보는 [이조 악보 보기]로', { fs: 8.6, c: MUT });
    return wrap('0 0 360 240', '악보 읽기·표기법 — 높은음자리표·조표·박자표·음표·셈여림·반복', s);
  }

  /* ============ 6. 원곡 연주 흐름 ============ */
  function flow() {
    var s = '';
    var steps = [['① 서재', 'PDF·사진·GP·XML·MIDI'], ['② 분류', '악기별로 모아 둔 목록'], ['③ 원곡 연주', '곡을 누르면 실제 재생']];
    steps.forEach(function (st, i) {
      var x = 12 + i * 116;
      s += Rc(x, 20, 106, 58, { rx: 10, f: i === 2 ? A : A2, s: A, w: 1.4 });
      s += T(x + 53, 42, st[0], { fs: 12, c: i === 2 ? '#fff' : A, w: 700, a: 'middle' });
      s += T(x + 53, 62, st[1], { fs: 8.3, c: i === 2 ? '#d7ebe3' : MUT, a: 'middle' });
      if (i < 2) s += arrow(x + 108, 49, x + 114, 49, MID, { w: 2 });
    });
    s += T(12, 98, '서재에 올린 악보가 "원곡 연주"에 악기별로 모입니다 — 원곡 그대로(실음) 듣기', { fs: 9, c: MUT });
    s += T(12, 114, '아래 "편곡·연주"에서는 여러 악기로 편곡해 함께 연주할 수 있어요', { fs: 9, c: MUT });
    return wrap('0 0 360 126', '원곡 연주 흐름 — 서재 → 분류 → 원곡 연주', s);
  }

  /* 길잡이 카드 HTML (삽화 먼저 → 설명 아래) */
  function card(illus, title, lines) {
    return '<section class="ar-card sc-guide-card"><div class="ar-cardhead"><b>' + esc(title) + '</b></div>' + illus +
      '<div class="sc-guide-txt">' + lines.map(function (l) { return '<p>' + l + '</p>'; }).join('') + '</div></section>';
  }
  function guideArrange() {
    var h = '<div class="sc-guide-h"><b>📖 편곡·연주 한눈에 보기</b><span>그림 먼저 → 설명</span></div>';
    h += card(principles(), '1. 편곡 4대 원리',
      ['<b>음역 배분</b> — 저음·중음·고음을 골고루 나눕니다.', '<b>실음(C) 기준</b> — 이조 악기는 기보음이 아니라 실제 소리로 화성을 맞춥니다.', '<b>저음 한계 C3</b> — C3 아래 2·3도 밀집은 탁해지니 근음·5도·옥타브로 정리합니다.', '<b>성부 균형·호흡</b> — 주선율이 앞에 서고, 관악기는 숨 쉴 곳을 만듭니다.']);
    h += card(ranges(), '2. 악기군별 음역대 · 실음/이조 비교',
      ['초록 = C조(이조 없음), 파랑 = B♭(+2·+14), 주황 = E♭(+9·+21), 보라 = F(+7).', '이조 오프셋은 <b>기보음 = 실음 + 오프셋</b> — 예: 알토 색소폰 기보 C4는 실음 E♭3.', '합주를 만들 때는 각 악기의 실음 음역과 스윗 스팟을 확인하세요.']);
    h += card(orchestra(), '3. 오케스트라 편성 배치도',
      ['지휘자 앞에서부터 부채꼴로 <b>현악 → 목관 → 금관 → 타악</b> 순으로 앉습니다.', '앞줄(현악)이 가장 가깝고, 맨 뒤·양옆에 타악기와 큰 금관이 자리합니다.', '프리셋 <b>🎻 풀 오케스트라(교향악단)</b> 15파트가 이 배치를 따릅니다.']);
    h += card(c3limit(), '4. C3 저음 한계선 — 피아노 건반 도해',
      ['C3(MIDI 48) 아래에서는 두 음이 2도·3도로 붙지 않게 합니다.', '밀집된 음은 한 옥타브 올려 정리하고, 저음은 근음·5도·옥타브 위주로.', '[편곡 만들기] 뒤 <b>편곡 원리 체크</b>에서 자동으로 세어 줍니다.']);
    return h;
  }
  function guidePerform() {
    var h = '<div class="sc-guide-h"><b>📖 악보 읽기 · 표기법 가이드</b><span>그림 먼저 → 설명</span></div>';
    h += card(notation(), '악보 보는 법 — 한 장에 정리',
      ['<b>높은음자리표</b> 기준으로 위 줄일수록 높은 음입니다. 조표(♯·♭)는 곡의 조를 정하고, 박자표(4/4)는 한 마디의 박을 알려 줍니다.', '<b>음표 길이</b> — 온음표 4박 · 2분음표 2박 · 4분음표 1박 · 8분음표 ½박 · 점은 1.5배.', '셈여림(p·f), 이음줄, 반복 기호(‖: :‖)를 함께 보면 표현이 보입니다.']);
    h += card(flow(), '원곡 연주 — 이렇게 흘러가요',
      ['서재에 올린 악보가 악기별 분류로 모이고, 곡을 누르면 <b>원곡 그대로(실음)</b> 연주합니다.', '여러 악기로 바꿔 합주하고 싶다면 <b>편곡·연주</b> 탭에서 악기를 고르세요.']);
    return h;
  }

  function mount() {
    try {
      var a = document.getElementById('scGuideArrange');
      if (a && !a.getAttribute('data-done')) { a.innerHTML = guideArrange(); a.setAttribute('data-done', '1'); }
      var p = document.getElementById('scGuidePerform');
      if (p && !p.getAttribute('data-done')) { p.innerHTML = guidePerform(); p.setAttribute('data-done', '1'); }
    } catch (e) { }
  }

  window.SCILLUS = {
    principles: principles, ranges: ranges, orchestra: orchestra, c3limit: c3limit, notation: notation, flow: flow,
    check: principles, guideArrange: guideArrange, guidePerform: guidePerform, mount: mount
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
