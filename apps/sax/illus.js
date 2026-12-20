/* 색소폰 홈티처 1.0.9 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
   window.SXILLUS.get(kind, key): kind = 'basic' | 'gloss' | 'level' | 'scale' */
(function () {
  'use strict';
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', OK = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      SKIN = '#f2ddc4', SKINL = '#c9a07a', BRASS = '#e7c873', BRASSL = '#a8823a', DARKM = '#3c3530',
      REED = '#e9d49a', REEDL = '#a8894a', LIP = '#e8b4b4', TONGUE = '#e58a8a';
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
      (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') +
      (o.st ? ' style="' + o.st + '"' : '') + '/>';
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
  function badge(cx, cy, r, text, o) {
    o = o || {};
    return Ci(cx, cy, r, { f: o.f || A, s: o.s || '#fff', w: o.w || 1.6, cls: o.cls, st: o.st }) +
      T(cx, cy + (o.dy || 4), text, { fs: o.fs || 12, c: o.tc || '#fff', a: 'middle', w: 700 });
  }
  function wrap(vb, label, body) {
    return '<div class="illus"><svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc(label) + '" style="width:100%;height:auto">' + body + '</svg><div class="illus-cap">그림 · ' + esc(label) + '</div></div>';
  }
  /* 색소폰 실루엣(간단) */
  function saxBody(x, y, sc) {
    var s = '<g transform="translate(' + x + ' ' + y + ') scale(' + sc + ')">';
    s += Rc(34, 0, 14, 24, { rx: 5, f: DARKM, s: '#555', w: 1.4 });       // 마우스피스
    s += Pth('M 41 24 Q 41 44 28 52 L 28 62 Q 54 54 54 24 Z', { f: BRASS, s: BRASSL, w: 1.4 }); // 넥
    s += Pth('M 16 62 H 66 L 80 250 H 4 Z', { f: BRASS, s: BRASSL, w: 1.6 }); // 몸통
    s += El(42, 258, 40, 14, { f: BRASS, s: BRASSL, w: 1.6 });          // 벨
    s += El(42, 258, 28, 8, { f: '#5a4316' });
    s += '</g>';
    return s;
  }

  /* ================= 기초·용어 ================= */
  var F = {};

  /* 이 악기의 기본 */
  F.basic = function () {
    var s = '';
    s += T(20, 22, '색소폰 = 마우스피스(리드·리가처) + 넥 + 바디(키) + 벨', { fs: 11, c: A, w: 700 });
    s += saxBody(26, 34, 0.62);
    s += T(150, 60, '마우스피스 · 리드 · 리가처', { fs: 10.5, c: A, w: 700 });
    s += Ln(120, 62, 72, 52, { c: A, w: 1, dash: '3 3' });
    s += T(150, 82, '넥', { fs: 10.5, c: A, w: 700 });
    s += Ln(120, 84, 62, 66, { c: A, w: 1, dash: '3 3' });
    s += T(150, 104, '바디 · 키(1·2·3 / 1·2·3, 옥타브·팜·사이드)', { fs: 10.5, c: A, w: 700 });
    s += Ln(168, 106, 86, 90, { c: A, w: 1, dash: '3 3' });
    s += T(150, 126, '벨 — 소리가 나오는 입', { fs: 10.5, c: A, w: 700 });
    s += Ln(152, 128, 74, 196, { c: A, w: 1, dash: '3 3' });
    s += Rc(150, 140, 194, 30, { rx: 8, f: A2 });
    s += T(247, 159, '기보 B♭3 ~ F♯6 (실음은 악기마다 다름)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(150, 176, 194, 30, { rx: 8, f: '#fff1e6' });
    s += T(247, 195, '이조 악기 — 알토·테너·소프라노·바리톤', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += '<circle r="3" fill="' + SKY + '"><animateMotion dur="2.2s" repeatCount="indefinite" path="M 48 60 Q 40 74 44 100 L 50 220"/></circle>';
    return wrap('0 0 360 216', '색소폰 구조 — 마우스피스·리드·리가처·넥·바디·벨', s);
  };

  /* 이조 악기 한눈에 보기 */
  F.trans = function () {
    var s = '';
    s += T(20, 22, '같은 운지(기보 C4) → 악기마다 다른 실음', { fs: 11, c: A, w: 700 });
    var rows = [['알토 E♭', 'E♭3', '장6도 아래', WARN], ['테너 B♭', 'B♭2', '장9도 아래', A], ['소프라노 B♭', 'B♭3', '장2도 아래', MID], ['바리톤 E♭', 'E♭2', '장13도 아래', SKY]];
    rows.forEach(function (r, i) {
      var y = 46 + i * 34;
      s += Rc(20, y, 320, 28, { rx: 8, f: i % 2 ? '#f6faf8' : '#fff', s: LN, w: 1 });
      s += T(30, y + 19, r[0], { fs: 10.5, c: r[3], w: 700 });
      s += T(128, y + 19, '기보 C4', { fs: 10.5, c: INK });
      s += arrow(184, y + 14, 208, y + 14, r[3], { w: 1.8, hl: 5 });
      s += T(216, y + 19, '실음 ' + r[1], { fs: 10.5, c: r[3], w: 700 });
      s += T(330, y + 19, r[2], { fs: 9.5, c: MUT, a: 'end' });
    });
    s += T(20, 200, '튜너가 마이크로 잡은 실음을 그 악기의 기보음으로 바꿔 보여 줍니다', { fs: 10, c: MUT });
    return wrap('0 0 360 214', '이조 악기 한눈에 보기 — 알토·테너·소프라노·바리톤의 실음', s);
  };

  /* 리드와 마우스피스 준비 */
  F.reed = function () {
    var s = '';
    s += T(20, 22, '리드를 물에 2~3분 적셔 부드럽게 — 리가처로 평평하게 고정', { fs: 11, c: A, w: 700 });
    // 마우스피스 + 리드
    s += Pth('M 70 70 L 260 70 C 276 70 282 82 282 92 C 282 102 276 112 260 112 L 70 112 Z', { f: DARKM, s: '#555', w: 1.6 });
    s += Pth('M 88 116 L 268 116 L 264 124 L 92 124 Z', { f: REED, s: REEDL, w: 1.4 });
    s += Rc(120, 76, 24, 50, { rx: 4, f: '#9aa0a6', s: '#666', w: 1.2 });
    s += Rc(230, 76, 18, 50, { rx: 4, f: '#9aa0a6', s: '#666', w: 1.2 });
    s += T(132, 64, '리가처', { fs: 10, c: MUT, a: 'middle' });
    s += T(180, 140, '리드 — 얇은 갈대 조각 (1~5번 강도·2·2.5부터)', { fs: 10, c: REEDL, w: 700, a: 'middle' });
    // 물방울
    s += '<g class="il-breathe"><path d="M 300 44 C 296 52 292 58 296 64 C 300 70 308 68 310 62 C 312 56 304 50 300 44 Z" fill="' + SKY + '" opacity=".7"/></g>';
    s += '<g class="il-breathe" style="animation-delay:.5s"><path d="M 322 58 C 318 66 314 72 318 78 C 322 84 330 82 332 76 C 334 70 326 64 322 58 Z" fill="' + SKY + '" opacity=".55"/></g>';
    s += T(316, 104, '물에 적시기', { fs: 9.5, c: SKY, w: 700, a: 'middle' });
    s += T(20, 176, '리드를 씹거나 끝을 다치지 않게 · 연주 후 마른 천으로 닦아 케이스에', { fs: 10, c: MUT });
    s += T(20, 194, '리가처는 리드 가운데를 고르게 누르고, 너무 세게 조이지 않기', { fs: 10, c: MUT });
    return wrap('0 0 360 204', '리드와 마우스피스 준비 — 리드 적시기와 리가처 고정', s);
  };

  /* 마우스피스만으로 소리내기 (입모양) — 핵심 앙부슈르 단면도 */
  F.embouchure = function () {
    var s = '';
    s += T(20, 22, '앙부슈르 단면 — 윗니는 마우스피스 위, 아랫입술은 리드에 쿠션', { fs: 10.5, c: A, w: 700 });
    // 마우스피스 몸체 (오른쪽으로 이어짐)
    s += Pth('M 118 78 L 344 78 L 344 122 L 118 122 C 104 122 96 112 96 100 C 96 88 104 78 118 78 Z', { f: DARKM, s: '#555', w: 1.8 });
    // 리드 (아래)
    s += Pth('M 100 122 L 344 122 L 344 132 L 104 132 C 96 130 94 126 100 122 Z', { f: REED, s: REEDL, w: 1.4 });
    // 리드 진동 표시
    s += Pth('M 140 136 L 320 136', { s: WARN, w: 2.4, cls: 'il-reedvib' });
    s += Pth('M 140 128 L 320 128', { s: '#c9b072', w: 1.2, dash: '3 3', cls: 'il-flow' });
    // 위 입술·윗니
    s += Pth('M 10 66 C 40 62 72 68 104 76 L 128 80 L 126 92 C 96 88 60 86 10 90 Z', { f: LIP, s: '#b56a6a', w: 1.6 });
    s += Pth('M 44 44 L 122 62 L 122 78 L 44 62 Z', { f: '#fff', s: '#9c9c9c', w: 1.4 });
    s += T(70, 40, '윗니', { fs: 10, c: MUT, w: 700 });
    // 아래 입술·아랫니·턱
    s += Pth('M 10 148 C 44 152 80 152 116 144 C 132 140 142 136 150 134 L 148 122 C 122 124 90 126 56 124 C 38 124 22 126 10 128 Z', { f: LIP, s: '#b56a6a', w: 1.6 });
    s += Pth('M 50 150 L 120 140 L 120 132 L 50 138 Z', { f: '#fff', s: '#9c9c9c', w: 1.4 });
    s += T(70, 166, '아랫입술', { fs: 10, c: '#a04a4a', w: 700 });
    s += T(150, 160, '아랫니', { fs: 10, c: MUT, w: 700 });
    // 공기 흐름(들어가서 리드가 진동)
    s += Pth('M 40 108 Q 90 112 128 112', { s: SKY, w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += T(196, 46, '입술 모서리로 공기 새지 않게', { fs: 10, c: A, w: 700 });
    s += T(196, 63, '아랫입술은 리드에 부드럽게', { fs: 10, c: MUT });
    s += T(20, 186, '윗니를 마우스피스에 살짝 올리고, 아랫입술로 리드를 받쳐요', { fs: 9.5, c: MUT });
    s += T(20, 202, '소리(리드 진동)는 두 입술과 공기로 만들어요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 212', '앙부슈르 단면 — 윗니·아랫입술·리드 위치와 공기 흐름', s);
  };

  /* 악기 조립과 자세 */
  F.posture = function () {
    var s = '';
    s += T(20, 22, '스트랩은 마우스피스가 입에 닿는 높이, 악기는 몸 앞 30~45°', { fs: 10.5, c: A, w: 700 });
    // 사람 상반신 + 색소폰
    s += Ci(80, 48, 15, { f: SKIN, s: SKINL, w: 1.4 });
    s += Pth('M 60 68 L 104 68 L 108 150 L 56 150 Z', { f: '#cfe3db', s: A, w: 1.6 });
    s += Pth('M 70 68 L 110 104 L 126 70', { s: A, w: 4, cap: true }); // 팔/스트랩
    s += Ln(104, 70, 148, 96, { c: '#666', w: 3 }); // 스트랩
    // 색소폰(기울여)
    s += '<g transform="rotate(24 180 150)">' + saxBody(150, 86, 0.52) + '</g>';
    s += Ln(62, 150, 62, 196, { c: '#8c8577', w: 2, dash: '3 3' });
    s += T(30, 60, '스트랩', { fs: 10, c: MUT, w: 700 });
    s += T(214, 70, '목 스트랩으로 무게를 어깨에', { fs: 10, c: MUT });
    s += T(214, 88, '손으로 악기를 들지 않기', { fs: 10, c: MUT });
    s += T(214, 106, '마우스피스는 입에 1~2cm만', { fs: 10, c: MUT });
    s += T(214, 126, '왼손 위 · 오른손 아래', { fs: 10, c: A, w: 700 });
    s += T(214, 142, '엄지는 옥타브 키 위', { fs: 10, c: MUT });
    s += Rc(16, 176, 328, 24, { rx: 8, f: A2 });
    s += T(180, 192, '스트랩을 먼저 목에 걸고 악기를 들기 · 연주할 때 팔은 편하게', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 210', '악기 조립과 자세 — 스트랩 높이와 악기 각도 30~45°', s);
  };

  /* 복식호흡과 서포트 */
  F.breath = function () {
    var s = '';
    s += Pth('M 40 26 C 76 26 88 44 90 70 C 92 96 104 116 104 150 C 104 178 86 194 66 194 C 46 194 30 178 30 150 C 30 120 36 96 36 70 C 36 46 32 30 40 26 Z', { f: '#eaf1ee', s: A, w: 1.6 });
    s += Pth('M 58 52 C 44 54 40 76 46 98 C 50 114 62 118 70 108 C 76 96 74 62 66 52 Z', { f: SKY2, s: SKY, w: 1.4 });
    s += Pth('M 74 52 C 86 54 92 76 88 98 C 84 114 74 118 68 108 C 62 96 64 62 70 52 Z', { f: SKY2, s: SKY, w: 1.4 });
    s += Pth('M 36 122 Q 67 112 100 122', { s: WARN, w: 3, cap: true });
    s += Pth('M 36 140 Q 67 150 100 140', { s: WARN, w: 2.4, cap: true, dash: '4 3', cls: 'il-breathe' });
    s += arrow(112, 116, 112, 146, SKY, { w: 1.8 });
    s += T(118, 124, '내려감', { fs: 9, c: SKY, w: 700 });
    s += arrow(66, 150, 66, 172, A, { w: 2 });
    s += T(20, 210, '들이쉬기: 배가 앞으로 (횡격막 내려감)', { fs: 9.5, c: SKY, w: 700 });
    s += Rc(196, 22, 152, 74, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += T(272, 42, '① 들이쉬기 (4초)', { fs: 11, c: SKY, w: 700, a: 'middle' });
    s += T(272, 60, '코로 · 어깨는 올리지 않기', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 78, '배가 앞뒤·옆으로 부푼다', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(196, 104, 152, 82, { rx: 10, f: '#fff7ee', s: '#e6c8ac', w: 1 });
    s += T(272, 124, '② 내쉬기 (8초) · 서포트', { fs: 11, c: WARN, w: 700, a: 'middle' });
    s += T(272, 142, '배와 옆구리로 공기 압력 유지', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 160, '긴 음·서브톤의 바탕', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 178, '4-4-8 복식호흡', { fs: 10, c: WARN, w: 700, a: 'middle' });
    return wrap('0 0 360 218', '복식호흡과 서포트 — 횡격막과 배·옆구리 공기 압력', s);
  };

  /* 첫 세 음 B·A·G */
  F.bag = function () {
    var s = '';
    s += T(20, 22, '왼손만으로 B·A·G — 검지(1) → 중지(2) → 약지(3)', { fs: 10.5, c: A, w: 700 });
    var rows = [['B (시)', [1], 0], ['A (라)', [1, 2], 1], ['G (솔)', [1, 2, 3], 2]];
    rows.forEach(function (r, i) {
      var y = 52 + i * 48;
      s += T(36, y + 18, r[0], { fs: 12, c: A, w: 700 });
      for (var k = 1; k <= 3; k++) {
        var down = r[1].indexOf(k) >= 0;
        s += badge(118 + (k - 1) * 40, y + 14, 15, String(k), { f: down ? A : '#fff', tc: down ? '#fff' : MUT, s: down ? A : '#b9b3a6', w: 1.6, cls: down ? 'il-pulse' : '' });
      }
      if (i === 0) s += T(274, y + 18, '검지만 누름', { fs: 10, c: MUT });
      if (i === 1) s += T(274, y + 18, '1·2 누름', { fs: 10, c: MUT });
      if (i === 2) s += T(274, y + 18, '1·2·3 누름', { fs: 10, c: MUT });
    });
    s += T(20, 196, '초록 = 누르는 키 · 엄지는 옥타브 키에 얹어만 두기', { fs: 10, c: MUT });
    return wrap('0 0 360 208', '첫 세 음 B·A·G — 왼손 1·2·3으로 도레미', s);
  };

  /* 옥타브 키 */
  F.octave = function () {
    var s = '';
    s += T(20, 22, '옥타브 키 — 왼손 엄지로 한 옥타브 올리기 (D5 이상에서)', { fs: 10.5, c: A, w: 700 });
    // 엄지 손가락 + 옥타브 키
    s += Rc(50, 60, 110, 42, { rx: 16, f: SKIN, s: SKINL, w: 1.6 });
    s += Ci(120, 62, 14, { f: A }); s += T(120, 66, '8', { fs: 11, c: '#fff', w: 700, a: 'middle' });
    s += T(120, 96, '옥타브 키 (엄지)', { fs: 10, c: A, w: 700, a: 'middle' });
    s += Pth('M 110 48 Q 120 30 140 40', { s: WARN, w: 2.4, cap: true, cls: 'il-dash' });
    // 두 음 비교
    s += Rc(190, 48, 150, 44, { rx: 10, f: A2, s: A, w: 1.2 });
    s += T(265, 66, '같은 운지 · 옥타브 키 OFF', { fs: 10, c: A, w: 700, a: 'middle' });
    s += T(265, 82, 'D5 (한 옥타브 아래)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(190, 102, 150, 44, { rx: 10, f: '#fff2e4', s: WARN, w: 1.2 });
    s += T(265, 120, '같은 운지 · 옥타브 키 ON', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(265, 136, 'D6 (한 옥타브 위)', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += arrow(150, 70, 184, 70, MID, { w: 2 });
    s += arrow(150, 122, 184, 124, MID, { w: 2 });
    s += Pth('M 40 160 Q 100 148 160 160 Q 220 172 320 160', { s: SKY, w: 2, dash: '5 4', cls: 'il-flow' });
    s += T(20, 194, 'A·G 등 낮은 음은 옥타브 키를 떼고, D5 이상에서 자연스럽게 누릅니다', { fs: 10, c: MUT });
    return wrap('0 0 360 206', '옥타브 키 — 왼손 엄지로 한 옥타브 올리기', s);
  };

  /* 팜 키와 고음 */
  F.palm = function () {
    var s = '';
    s += T(20, 22, '팜 키 — 왼손 손바닥으로 누르는 E♭·D·F 키 (높은 음역 D6~F♯6)', { fs: 10.5, c: A, w: 700 });
    // 왼손 손바닥(간단)
    s += Pth('M 56 62 C 96 50 140 58 150 96 C 156 122 142 154 104 162 C 76 168 52 150 48 118 C 46 96 46 76 56 62 Z', { f: SKIN, s: SKINL, w: 1.6 });
    // 팜 키 3개
    var keys = [['E♭', 90, 76, MID], ['D', 122, 90, A], ['F', 96, 108, WARN]];
    keys.forEach(function (k, i) {
      s += Ci(k[1], k[2], 13, { f: '#fff', s: k[3], w: 2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.4) + 's' });
      s += T(k[1], k[2] + 4, k[0], { fs: 9.5, c: k[3], w: 700, a: 'middle' });
    });
    s += T(100, 190, '왼손 손바닥 밑에 세 키', { fs: 10, c: MUT, a: 'middle' });
    // 오른쪽: 고음 계단
    var notes = ['D6', 'E6', 'F6', 'F♯6'];
    notes.forEach(function (nt, i) {
      var x = 208 + i * 36;
      s += Rc(x, 118 - i * 14, 32, 34 + i * 14, { rx: 6, f: i === 3 ? '#fff2e4' : A2, s: i === 3 ? WARN : A, w: 1.2 });
      s += T(x + 16, 130 - i * 14, nt, { fs: 10, c: i === 3 ? WARN : A, w: 700, a: 'middle' });
    });
    s += T(252, 186, 'D6 ~ F♯6 — 팜 키 3개로', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(16, 198, 328, 24, { rx: 8, f: A2 });
    s += T(180, 214, '팜 키를 정확히 — 다른 손가락으로 옆 키를 같이 누르지 않게', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 232', '팜 키와 고음 — 왼손 손바닥의 E♭·D·F 키, D6~F♯6', s);
  };

  /* 사이드 키·비스 키 */
  F.side = function () {
    var s = '';
    s += T(20, 22, '사이드 키(오른손 옆면)와 비스 키(왼손 검지) — 빠른 패시지의 지름길', { fs: 10.5, c: A, w: 700 });
    // 왼손 비스
    s += Rc(14, 42, 150, 140, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += T(89, 62, '비스 키 (왼손 검지)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += badge(60, 108, 18, '1', { fs: 14 });
    s += badge(98, 130, 12, 'B♭', { fs: 8.5, f: MID });
    s += T(120, 134, '비스', { fs: 9, c: MID, w: 700 });
    s += T(89, 168, '시 앞뒤에 B♭이 없을 때 편해요', { fs: 9, c: MUT, a: 'middle' });
    // 오른손 사이드
    s += Rc(176, 42, 170, 140, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += T(261, 62, '사이드 키 (오른손)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    var sk = [['B♭', 214, 84, WARN], ['C', 244, 106, A], ['E', 274, 128, MID], ['F♯', 304, 150, SKY]];
    sk.forEach(function (k, i) {
      s += Ci(k[1], k[2], 12, { f: '#fff', s: k[3], w: 2, cls: 'il-pulse', st: 'animation-delay:' + (i * 0.3) + 's' });
      s += T(k[1], k[2] + 4, k[0], { fs: 8.5, c: k[3], w: 700, a: 'middle' });
    });
    s += T(261, 174, '빠른 패시지에서 손가락이 덜 움직이게', { fs: 9, c: MUT, a: 'middle' });
    s += Rc(16, 190, 328, 24, { rx: 8, f: A2 });
    s += T(180, 206, '대체 운지: 앞뒤 음에 따라 골라 쓰면 매끄러워요 (운지법 도표 참고)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 222', '사이드 키·비스 키 — 오른손 옆면 4키와 왼손 검지 비스', s);
  };

  /* 서브톤 */
  F.subtone = function () {
    var s = '';
    s += T(20, 22, '서브톤 — 리드 압력을 줄이고 부드럽고 어두운 소리로 (재즈 발라드)', { fs: 10.5, c: A, w: 700 });
    s += Rc(8, 38, 170, 134, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += Rc(184, 38, 168, 134, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += T(93, 58, '보통 소리', { fs: 11, c: A, w: 700, a: 'middle' });
    s += T(268, 58, '서브톤', { fs: 11, c: MID, w: 700, a: 'middle' });
    s += Pth('M 24 110 C 44 76 64 76 84 110 C 104 144 124 144 150 110', { s: A, w: 2.6, cap: true });
    s += Pth('M 200 110 C 226 92 250 92 276 110 C 300 126 320 126 344 112', { s: MID, w: 2.6, cap: true });
    s += T(93, 150, '입술 압력 보통 · 밝은 소리', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(268, 150, '압력 ↓ · 공기 느리게 · 어두운 소리', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(20, 192, '작게 불어도 음이 얇아지지 않게 — 복부 서포트는 그대로 유지', { fs: 10, c: MUT });
    return wrap('0 0 360 202', '서브톤 — 리드 압력을 줄인 부드럽고 어두운 소리', s);
  };

  /* 비브라토 */
  F.vibrato = function () {
    var s = '';
    s += T(20, 22, '비브라토 — 아래턱을 규칙적으로 작게 움직여 음높이를 흔들기', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 40 60 L 120 60 L 120 84 L 60 84 Z', { f: DARKM, s: '#555', w: 1.4 });
    s += Pth('M 60 84 L 120 84 L 116 92 L 64 92 Z', { f: REED, s: REEDL, w: 1.2 });
    s += Pth('M 40 130 C 70 122 100 122 128 130', { s: LIP, w: 10, cap: true });
    s += arrow(150, 108, 150, 126, WARN, { w: 2.2, cls: 'il-breathev', });
    s += arrow(126, 146, 126, 130, WARN, { w: 2.2 });
    s += T(150, 70, '턱을 살짝 아래로 → 음이 낮아졌다 올라오며 물결', { fs: 9.2, c: MUT });
    s += Pth('M 40 176 C 60 150 80 150 100 176 C 120 202 140 202 160 176 C 180 150 200 150 220 176 C 240 202 260 202 280 176 C 300 150 320 150 340 176', { s: A, w: 2.4, cap: true, cls: 'il-vibwave' });
    s += T(180, 218, '4~6회/초 · 명확한 박에서 시작해 자연스럽게', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 228', '비브라토 — 아래턱의 작은 움직임으로 음높이 물결', s);
  };

  /* 블루스 스케일과 스윙 필 */
  F.blues = function () {
    var s = '';
    s += T(20, 22, '블루스 스케일 — 1 · ♭3 · 4 · ♭5(블루 노트) · 5 · ♭7', { fs: 10.5, c: A, w: 700 });
    var sc = ['B♭', 'D♭', 'E♭', 'E', 'F', 'A♭'];
    sc.forEach(function (n2, i) {
      var x = 30 + i * 48;
      s += badge(x + 18, 62, 14, n2, { fs: 9.5, f: n2 === 'E' ? WARN : A });
      s += Ln(x + 18, 78, x + 18, 92, { c: '#b9b3a6', w: 1.2 });
    });
    s += T(180, 112, '♭5 = 블루 노트 (E) — 재즈 특유의 색', { fs: 9.5, c: WARN, w: 700, a: 'middle' });
    // 스윙 필: 2:1 삼잇단
    s += Rc(20, 124, 320, 76, { rx: 10, f: '#fff', s: LN, w: 1 });
    s += T(180, 142, '스윙 필 — 8분음표를 길게–짧게 (2:1 삼잇단 느낌)', { fs: 10, c: A, w: 700, a: 'middle' });
    s += badge(68, 170, 12, '1', { fs: 11 }); s += badge(148, 170, 12, '2', { fs: 11 }); s += badge(228, 170, 12, '3', { fs: 11 });
    s += Pth('M 88 170 L 126 170', { s: MID, w: 4, cap: true });
    s += Pth('M 168 170 L 188 170', { s: MID, w: 4, cap: true });
    s += arrow(240, 170, 300, 170, MID, { w: 2 });
    s += T(20, 218, '메트로놈은 4분음표에 두고 8분음표를 "쿵-닥"이 아니라 "쿵—닥"으로', { fs: 10, c: MUT });
    return wrap('0 0 360 228', '블루스 스케일과 스윙 필 — 블루 노트와 2:1 리듬', s);
  };

  /* 오버톤 */
  F.overtones = function () {
    var s = '';
    s += T(20, 22, '오버톤 — 한 운지에서 공기와 입안 모양으로 배음을 골라 내기', { fs: 10.5, c: A, w: 700 });
    var cols = [A, MID, SKY, WARN];
    [1, 2, 3, 4].forEach(function (h, i) {
      var y = 44 + i * 28, f = 4 + i * 3, amp = 10 - i * 1.2, d = 'M 40 ' + y;
      for (var k = 0; k < f; k++) d += ' Q ' + (40 + (k + 0.5) * (280 / f)) + ' ' + (y - amp) + ' ' + (40 + (k + 1) * (280 / f)) + ' ' + y + (k < f - 1 ? ' Q ' + (40 + (k + 1.5) * (280 / f)) + ' ' + (y + amp) + ' ' + (40 + (k + 2) * (280 / f)) + ' ' + y : '');
      s += Pth(d, { s: cols[i], w: 2, cap: true });
      s += T(334, y + 4, ['기본음', '2배음(8va)', '3배음', '4배음'][i], { fs: 9.5, c: cols[i], w: 700, a: 'end' });
    });
    s += T(20, 178, '알티시모·음정의 기초 — 같은 손가락으로 높은 음을 골라내는 연습', { fs: 10, c: MUT });
    return wrap('0 0 360 190', '오버톤 — 한 운지에서 배음 1·2·3·4배 골라내기', s);
  };

  /* 알티시모 */
  F.altissimo = function () {
    var s = '';
    s += T(20, 22, '알티시모 — 기보 F♯6 위의 음역: 특수 운지 + 입안 보이싱', { fs: 10.5, c: A, w: 700 });
    var notes = ['F♯6', 'G6', 'A6', 'B6', 'C7'];
    notes.forEach(function (nt, i) {
      var x = 30 + i * 60;
      s += badge(x + 24, 66, 15, nt, { fs: i === 0 ? 9 : 10.5, f: i === 0 ? MUT : (i > 2 ? WARN : A) });
    });
    s += Ln(30, 92, 330, 92, { c: '#b9b3a6', w: 1.4 });
    s += T(180, 112, '기보 F♯6 ↑ 알티시모', { fs: 9.5, c: WARN, w: 700, a: 'middle' });
    s += Pth('M 60 150 C 90 126 120 126 150 150 C 180 174 210 174 240 150', { s: SKY, w: 2, dash: '5 4', cls: 'il-flow' });
    s += T(20, 196, '입술은 작게 · 공기 빠르게 · 혀를 살짝 앞으로 · 천천히', { fs: 10, c: MUT });
    return wrap('0 0 360 204', '알티시모 — 기보 F♯6 위 음역의 특수 운지와 보이싱', s);
  };

  /* 재즈 프레이징 2-5-1 */
  F.twoFiveOne = function () {
    var s = '';
    s += T(20, 22, '2-5-1 진행 — 재즈에서 가장 흔한 화성 진행 (Cm7 → F7 → B♭M7)', { fs: 10.5, c: A, w: 700 });
    var ch = [['Cm7', 'ii', 60, A2, A], ['F7', 'V', 150, '#fff2e4', WARN], ['B♭M7', 'I', 240, A2, A]];
    ch.forEach(function (c, i) {
      s += Rc(c[2], 54, 76, 60, { rx: 10, f: c[3], s: c[4], w: 1.6 });
      s += T(c[2] + 38, 82, c[0], { fs: 14, c: c[4], w: 700, a: 'middle' });
      s += T(c[2] + 38, 102, c[1], { fs: 10, c: MUT, a: 'middle' });
      if (i < 2) s += arrow(c[2] + 80, 84, c[2] + 88, 84, MID, { w: 2 });
    });
    s += Pth('M 34 138 C 100 120 210 120 320 138', { s: MID, w: 2, dash: '4 3', cls: 'il-dash' });
    s += T(180, 168, '코드에 맞춰 자연스럽게 — 코드톤(3도·7도)을 골라 노래하듯', { fs: 10, c: MUT, a: 'middle' });
    s += T(180, 188, '12마디 블루스와 함께 익히면 재즈 언어가 보여요', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 200', '재즈 프레이징 2-5-1 — Cm7·F7·B♭M7', s);
  };

  /* 앙상블·합주 */
  F.ensemble = function () {
    var s = '';
    s += T(20, 22, '앙상블·합주 — 다른 악기와 음정(콘서트 피치)과 박을 맞추기', { fs: 10.5, c: A, w: 700 });
    var parts = [['알토', 0, A], ['테너', 1, MID], ['트럼펫', 2, SKY], ['피아노', 3, WARN]];
    parts.forEach(function (pt, i) {
      var y = 46 + i * 30;
      s += badge(40, y + 10, 10, (i + 1) + '', { fs: 10, f: pt[2] });
      s += T(62, y + 14, pt[0], { fs: 10.5, c: INK, w: 700 });
      for (var b = 0; b < 8; b++) {
        s += Rc(124 + b * 26, y + 2, 20, 16, { rx: 4, f: b % 2 ? pt[2] : '#e4e1d9', w: 0, cls: (b === (4 + i) % 8) ? '' : '' });
        s += '<rect x="' + (124 + b * 26) + '" y="' + (y + 2) + '" width="20" height="16" rx="4" fill="' + (b === (4 + i) % 8 ? pt[2] : '#ece9e1') + '" opacity="' + (b === (4 + i) % 8 ? '.95' : '.6') + '" class="il-pulse" style="animation-delay:' + (b * 0.12) + 's"/>';
      }
    });
    s += T(20, 186, '튜너로 콘서트 피치(A4=440) 맞추기 · 서로 숨을 보고 프레이즈 끝을 함께', { fs: 10, c: MUT });
    return wrap('0 0 360 196', '앙상블·합주 — 다른 악기와 음정·박을 맞추기', s);
  };

  /* 텅잉 */
  F.tonguing = function () {
    var s = '';
    s += T(20, 22, '텅잉 — 혀끝으로 리드를 막았다 떼어 "뚜" 하고 음을 시작', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 40 70 L 200 70 L 200 100 L 40 100 Z', { f: DARKM, s: '#555', w: 1.4 });
    s += Pth('M 56 100 L 200 100 L 196 108 L 62 108 Z', { f: REED, s: REEDL, w: 1.2 });
    s += Pth('M 30 150 C 70 132 110 120 150 112 C 156 110 162 114 158 120 C 132 136 92 154 50 170 C 40 172 32 166 30 158 Z', { f: TONGUE, s: '#b35454', w: 1.6 });
    s += Ci(150, 114, 5, { f: 'none', s: WARN, w: 1.8, cls: 'il-pulse' });
    s += T(170, 60, '혀끝이 리드 끝을 톡 막았다 떼기', { fs: 10.5, c: WARN, w: 700 });
    s += T(20, 196, '공기는 계속 나가고, 혀는 밸브처럼 — "뚜" 소리가 첫 음', { fs: 10, c: MUT });
    return wrap('0 0 360 206', '텅잉 — 혀끝으로 리드를 막았다 떼어 음을 시작', s);
  };

  /* 고스트 노트 */
  F.ghost = function () {
    var s = '';
    s += T(20, 22, '고스트 노트 — 음을 확실히 내지 않고 "쿡" 소리만 넣는 재즈 주법', { fs: 10.5, c: A, w: 700 });
    ['쿡', '팟', '쿡', '팟', '쿡', '팟'].forEach(function (t, i) {
      var x = 40 + i * 48;
      s += badge(x, 70, 14, t, { fs: 9, f: i % 2 ? A : MID, cls: i === 2 ? 'il-pulse' : '' });
      s += Ln(x, 86, x, 104, { c: '#b9b3a6', w: 1.4 });
      s += Rc(x - 7, 104, 14, i % 2 ? 26 : 14, { rx: 3, f: i % 2 ? A2 : '#f1ede4', s: i % 2 ? A : LN, w: 1 });
    });
    s += T(20, 172, '음정은 살짝 낮은 듯한 "터치" 소리 — 리듬과 그루브를 살려요', { fs: 10, c: MUT });
    return wrap('0 0 360 184', '고스트 노트 — 음을 확실히 내지 않고 "쿡" 소리만', s);
  };

  /* 조표 / 프레이즈 */
  F.keysig = function () {
    var s = '';
    s += T(20, 22, '조표 — 곡의 조를 정하는 올림표(♯)·내림표(♭)', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 5; i++) s += Ln(30, 52 + i * 10, 330, 52 + i * 10, { c: LN, w: 1.2 });
    s += T(42, 98, 'C', { fs: 18, c: A, w: 700 });
    [76, 80, 84].forEach(function (x, k) { s += T(x, 52 + k * 9 + 4, '♯', { fs: 14, c: WARN, w: 700 }); });
    s += T(150, 90, 'G장조: F♯', { fs: 10, c: WARN, w: 700, a: 'middle' });
    [240, 245].forEach(function (x, k) { s += T(x, 52 + k * 9 + 4, '♭', { fs: 14, c: SKY, w: 700 }); });
    s += T(270, 90, 'F장조: B♭', { fs: 10, c: SKY, w: 700, a: 'middle' });
    s += T(20, 126, '색소폰은 이조 악기 — 기보 조표와 실음 조가 달라요', { fs: 10, c: MUT });
    return wrap('0 0 360 140', '조표 — 올림표·내림표로 곡의 조를 정해요', s);
  };
  F.phrasing = function () {
    var s = '';
    s += T(20, 22, '프레이즈 — 2~4마디를 한 문장처럼: 방향 → 클라이맥스 → 끝 → 숨', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 30 130 C 90 130 110 62 180 60 C 240 58 278 88 310 128', { s: A, w: 2.6, cap: true });
    s += Ln(30, 130, 330, 130, { c: LN, w: 1.2, dash: '3 3' });
    s += T(180, 44, '클라이맥스', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += Pth('M 316 120 Q 326 108 336 120', { s: SKY, w: 2, cap: true });
    s += T(336, 108, '숨', { fs: 9.5, c: SKY, w: 700, a: 'middle' });
    s += T(20, 178, '악보에 없는 숨·방향을 스스로 만들기 — 가사처럼 노래해 보기', { fs: 10, c: MUT });
    return wrap('0 0 360 190', '프레이즈 — 2~4마디 한 문장처럼, 클라이맥스와 숨', s);
  };

  /* 연습을 오래 하는 법 */
  F['연습을 오래 하는 법'] = function () {
    var s = '';
    s += T(20, 22, '매일 같은 시간, 짧게라도 — 20분이 2시간보다 낫습니다', { fs: 10.5, c: A, w: 700 });
    s += Rc(24, 46, 150, 70, { rx: 10, f: A2, s: A, w: 1.4 });
    s += T(99, 74, '매일 20분', { fs: 15, c: A, w: 700, a: 'middle' });
    s += T(99, 96, '짧고 자주', { fs: 10, c: MUT, a: 'middle' });
    s += T(180, 84, '>', { fs: 24, c: MID, w: 700, a: 'middle' });
    s += Rc(188, 46, 148, 70, { rx: 10, f: '#f1ede4', s: LN, w: 1.4 });
    s += T(262, 74, '가끔 2시간', { fs: 15, c: MUT, w: 700, a: 'middle' });
    s += T(262, 96, '몸이 지치고 습관이 안 돼요', { fs: 9.5, c: MUT, a: 'middle' });
    ['1', '2', '3', '4'].forEach(function (b, i) { var x = 34 + i * 44; s += Rc(x, 132, 38, 30, { rx: 6, f: i === 1 ? '#fff2e4' : '#fff', s: i === 1 ? WARN : LN, w: 1.2 }); s += T(x + 19, 152, b + '마디', { fs: 9.5, c: i === 1 ? WARN : MUT, w: 700, a: 'middle' }); });
    s += Pth('M 44 172 Q 110 188 176 172', { s: WARN, w: 2, dash: '4 3', cls: 'il-dash' });
    s += arrow(172, 173, 180, 168, WARN, { w: 1.8 });
    s += T(200, 150, '어려운 4마디만 떼어', { fs: 10, c: WARN, w: 700 });
    s += T(200, 166, '60% 속도로 반복', { fs: 10, c: WARN, w: 700 });
    s += T(20, 206, '시작 전 튜너 기준음 → 끝나면 오늘 배운 것 1분 롱톤 · 아프면 멈추기', { fs: 10, c: MUT });
    return wrap('0 0 360 216', '연습을 오래 하는 법 — 짧고 자주, 4마디 반복, 튜너 확인', s);
  };

  /* ================= 용어 ================= */
  var G = {};
  G['리드(Reed)'] = F.reed;
  G['리가처(Ligature)'] = F.reed;
  G['앙부슈르(Embouchure)'] = F.embouchure;
  G['비스 키(Bis)'] = F.side;
  G['팜 키(Palm keys)'] = F.palm;
  G['사이드 키(Side keys)'] = F.side;
  G['옥타브 키(Octave key)'] = F.octave;
  G['서브톤(Subtone)'] = F.subtone;
  G['오버톤(Overtones)'] = F.overtones;
  G['알티시모(Altissimo)'] = F.altissimo;
  G['이조 악기(Transposing)'] = F.trans;
  G['콘서트 피치(Concert pitch)'] = F.trans;
  G['텅잉(Tonguing)'] = F.tonguing;
  G['고스트 노트(Ghost note)'] = F.ghost;
  G['스윙(Swing)'] = F.blues;
  G['블루 노트(Blue note)'] = F.blues;
  G['비브라토(Vibrato)'] = F.vibrato;
  G['프레이즈(Phrase)'] = F.phrasing;
  G['조표(Key signature)'] = F.keysig;
  G['2-5-1 진행'] = F.twoFiveOne;

  /* ================= 레슨 ================= */
  var LV = {};
  LV['리드와 마우스피스 준비'] = F.reed;
  LV['마우스피스만으로 소리내기 (입모양)'] = F.embouchure;
  LV['악기 조립과 자세'] = F.posture;
  LV['복식호흡과 서포트'] = F.breath;
  LV['첫 세 음 — B·A·G'] = F.bag;
  LV['옥타브 키 — 한 손가락으로 한 옥타브'] = F.octave;
  LV['팜 키와 고음 (D6~F♯6)'] = F.palm;
  LV['사이드 키·비스 키·대체 운지'] = F.side;
  LV['서브톤 — 부드러운 소리의 비밀'] = F.subtone;
  LV['비브라토'] = F.vibrato;
  LV['블루스 스케일과 스윙 필'] = F.blues;
  LV['오버톤(배음) 연습'] = F.overtones;
  LV['알티시모(A6 이상)'] = F.altissimo;
  LV['재즈 프레이징 — 2-5-1'] = F.twoFiveOne;
  LV['앙상블·합주'] = F.ensemble;
  LV['이조 악기 한눈에 보기'] = F.trans;

  F['이 악기의 기본'] = F.basic;
  F['이조 악기 한눈에 보기'] = F.trans;
  var REG = { basic: F, gloss: G, level: LV };
  window.SXILLUS = {
    get: function (kind, key) {
      var f = REG[kind] && REG[kind][key];
      if (!f) {
        var bag = REG[kind] || {}, ks = Object.keys(bag);
        for (var i = 0; i < ks.length; i++) { if (key && (key.indexOf(ks[i]) >= 0 || ks[i].indexOf(key) >= 0)) { f = bag[ks[i]]; break; } }
      }
      if (!f) return '';
      try { return typeof f === 'function' ? f() : f; } catch (e) { return ''; }
    },
    has: function (kind, key) { return !!(REG[kind] && REG[kind][key]); },
    counts: function () { return { basic: Object.keys(REG.basic).length, gloss: Object.keys(REG.gloss).length, level: Object.keys(REG.level).length }; }
  };
})();
