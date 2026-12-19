/* 플루트 홈티처 1.1.1 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
   window.FLILLUS.get(kind, key): kind = 'basic' | 'gloss' | 'level' | 'scale' */
(function () {
  'use strict';
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', OK = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      SKIN = '#f2ddc4', SKINL = '#c9a07a', METAL = '#ece7db', METALL = '#b9b2a0', BRASS = '#e7c873', BRASSL = '#a8823a', TONGUE = '#e58a8a', LIP = '#e8b4b4', PAPER = '#ffffff';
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
  function fluteTube(x0, x1, y, hgt) {
    var s = Rc(x0 + 24, y, x1 - x0 - 30, hgt, { rx: hgt / 2, f: METAL, s: METALL, w: 1.8 });
    s += El(x0 + 10, y + hgt / 2, 12, hgt * 0.56, { f: '#dcd6c7', s: METALL, w: 1.8 });
    s += El(x0 + 10, y + hgt / 2, 4.2, hgt * 0.34, { f: A });
    s += Rc(x1 - 42, y + hgt * 0.28, 42, hgt * 0.45, { rx: hgt * 0.22, f: METAL, s: METALL, w: 1.6 });
    return s;
  }

  /* ================= 기초·용어 ================= */
  var F = {};

  /* 이 악기의 기본 — 플루트 구조 */
  F.basic = function () {
    var s = '';
    s += T(20, 22, '플루트 = 헤드조인트 + 바디 + 풋조인트 (기보음 = 실음, C조)', { fs: 11, c: A, w: 700 });
    s += fluteTube(20, 340, 86, 22);
    // 취구(립플레이트)
    s += El(56, 82, 20, 12, { f: '#f7f4ec', s: METALL, w: 1.8 });
    s += El(56, 86, 10, 5, { f: '#3c2f21' });
    // 키 그림 (간단)
    for (var i = 0; i < 6; i++) s += Ci(120 + i * 30, 97, 6, { f: '#fff', s: METALL, w: 1.4 });
    s += Ci(296, 104, 5, { f: '#fff', s: METALL, w: 1.4 }); s += Ci(314, 104, 4, { f: '#fff', s: METALL, w: 1.4 });
    // 공기 흐름
    s += Pth('M60 86 Q 140 90 250 97 T 330 100', { s: SKY, w: 2, dash: '5 5', cls: 'il-flow' });
    s += T(56, 128, '취구(립플레이트)', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Ln(56, 116, 56, 104, { c: A, w: 1, dash: '3 3' });
    s += T(150, 128, '헤드조인트', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(238, 128, '바디(키 1·2·3 / 1·2·3)', { fs: 10.5, c: MUT, a: 'middle' });
    s += T(312, 128, '풋조인트', { fs: 10.5, c: MUT, a: 'middle' });
    s += Rc(16, 144, 160, 44, { rx: 8, f: A2 });
    s += T(96, 162, '음역 C4 ~ C7 (약 3옥타브)', { fs: 11, c: A, w: 700, a: 'middle' });
    s += T(96, 178, 'A4 = 440Hz (또는 442Hz)', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(184, 144, 160, 44, { rx: 8, f: '#fff1e6' });
    s += T(264, 162, '악보: 높은음자리표 · 기보음', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += T(264, 178, '플루트는 C조라 적힌 대로 소리 나요', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 200', '플루트 구조 — 헤드조인트·바디·풋조인트, 음역 C4~C7', s);
  };

  /* 앙부슈르 — 입술·립플레이트·공기 45도 (핵심 삽화) */
  F.embouchure = function () {
    var s = '';
    // 관 단면(머리 쪽이 왼쪽)
    s += Rc(96, 112, 250, 34, { rx: 17, f: METAL, s: METALL, w: 2 });
    s += El(96, 129, 10, 17, { f: '#dcd6c7', s: METALL, w: 2 });
    // 립플레이트
    s += El(150, 112, 46, 10, { f: '#faf7ef', s: METALL, w: 1.8 });
    s += El(176, 112, 26, 5, { f: '#3c2f21' });
    // 위 입술 / 아래 입술 단면
    s += Pth('M 14 76 C 50 76 86 88 112 98 C 120 101 126 104 128 108 L 112 114 C 86 108 50 102 14 100 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    s += Pth('M 14 150 C 56 152 92 146 118 136 C 130 131 138 128 144 126 L 142 118 C 122 118 96 120 70 122 C 46 124 28 126 14 128 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    // 윗니(위 입술 뒤)
    s += Pth('M 34 58 L 96 70 L 96 82 L 34 76 Z', { f: '#fff', s: '#9c9c9c', w: 1.4 });
    // 공기 기류(45도 아래로)
    s += Ln(122, 114, 176, 114, { c: MUT, w: 1.2, dash: '3 3' });
    s += Pth('M 122 114 L 176 130', { s: SKY, w: 2.6, cap: true, cls: 'il-flow', dash: '5 4' });
    s += Pth('M 128 114 A 22 22 0 0 1 138 128', { s: WARN, w: 2 });
    s += T(134, 104, '약 45°', { fs: 10.5, c: WARN, w: 700 });
    // 부는 모서리에서 갈라짐
    s += Pth('M 176 130 Q 210 136 290 136', { s: A, w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += Pth('M 176 130 Q 210 118 286 108', { s: '#7aa7d9', w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += Ci(176, 130, 4.5, { f: WARN });
    // 공기 점(애니메이션)
    s += '<circle r="3.4" fill="' + SKY + '"><animateMotion dur="1.8s" repeatCount="indefinite" path="M120 114 L176 130 Q220 138 300 136"/></circle>';
    s += '<circle r="3" fill="#7aa7d9"><animateMotion dur="1.8s" repeatCount="indefinite" path="M176 130 Q220 118 286 108"/></circle>';
    // 라벨
    s += T(20, 22, '앙부슈르 — 취구 위에 윗입술, 아랫입술로 취구의 1/3을 덮어요', { fs: 10, c: A, w: 700 });
    s += T(44, 96, '윗입술', { fs: 10, c: '#a04a4a', w: 700 });
    s += T(54, 166, '아랫입술', { fs: 10, c: '#a04a4a', w: 700 });
    s += T(176, 172, '부는 모서리(에지)', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += Ln(176, 162, 176, 138, { c: WARN, w: 1, dash: '3 3' });
    s += T(192, 48, '관 안 2/3 · 밖 1/3', { fs: 10.5, c: A, w: 700 });
    s += T(192, 64, '공기는 45° 아래로', { fs: 10, c: MUT });
    s += T(192, 80, '입술 구멍은 작고 둥글게', { fs: 10, c: MUT });
    s += Rc(16, 184, 328, 26, { rx: 8, f: A2 });
    s += T(180, 201, '소리가 안 나면: 입술 구멍을 좁히고 · 공기 방향을 모서리에 맞추기', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 218', '앙부슈르 — 립플레이트 위 입술 위치와 45° 공기 흐름', s);
  };

  /* 호흡과 서포트 */
  F.breath = function () {
    var s = '';
    // 몸통 실루엣
    s += Pth('M 40 26 C 76 26 88 44 90 70 C 92 96 104 116 104 150 C 104 178 86 194 66 194 C 46 194 30 178 30 150 C 30 120 36 96 36 70 C 36 46 32 30 40 26 Z', { f: '#eaf1ee', s: A, w: 1.6 });
    // 폐
    s += Pth('M 58 52 C 44 54 40 76 46 98 C 50 114 62 118 70 108 C 76 96 74 62 66 52 Z', { f: SKY2, s: SKY, w: 1.4 });
    s += Pth('M 74 52 C 86 54 92 76 88 98 C 84 114 74 118 68 108 C 62 96 64 62 70 52 Z', { f: SKY2, s: SKY, w: 1.4 });
    // 가로막(횡격막) 두 위치
    s += Pth('M 36 122 Q 67 112 100 122', { s: WARN, w: 3, cap: true });
    s += Pth('M 36 140 Q 67 150 100 140', { s: WARN, w: 2.4, cap: true, dash: '4 3', cls: 'il-breathe' });
    s += arrow(112, 116, 112, 146, SKY, { w: 1.8 });
    s += T(118, 124, '내려감', { fs: 9, c: SKY, w: 700 });
    // 배 앞으로 화살표
    s += arrow(66, 150, 66, 170, A, { w: 2, class: '' });
    s += T(20, 210, '들이쉬기: 배가 앞으로 (횡격막이 내려감)', { fs: 9.5, c: SKY, w: 700 });
    // 오른쪽 패널
    s += Rc(196, 22, 152, 74, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(272, 42, '① 들이쉬기 (4초)', { fs: 11, c: SKY, w: 700, a: 'middle' });
    s += T(272, 60, '코로 · 배가 앞뒤·옆으로 부푼다', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 78, '어깨는 올리지 않기', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(196, 104, 152, 82, { rx: 10, f: '#fff7ee', s: '#e6c8ac', w: 1 });
    s += T(272, 124, '② 내쉬기 (8초) · 서포트', { fs: 11, c: WARN, w: 700, a: 'middle' });
    s += T(272, 142, '배와 옆구리로 공기 압력을 유지', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 160, '소리 끝이 처지지 않게', { fs: 10, c: MUT, a: 'middle' });
    s += T(272, 178, '4-4-8 복식호흡 연습', { fs: 10, c: WARN, w: 700, a: 'middle' });
    return wrap('0 0 360 218', '호흡과 서포트 — 횡격막 내려감과 배·옆구리 공기 압력', s);
  };

  /* 롱톤 */
  F.longtone = function () {
    var s = '';
    s += T(20, 22, '롱톤 8박 — 시작·유지·끝을 고르게, 크레셴도·디미누엘', { fs: 10.5, c: A, w: 700 });
    // 8박 눈금
    for (var i = 0; i < 9; i++) s += Ln(40 + i * 35, 62, 40 + i * 35, 74, { c: '#b9b3a6', w: 1 });
    for (var j = 0; j < 8; j++) s += T(57 + j * 35, 58, String(j + 1), { fs: 9, c: MUT, a: 'middle' });
    // 소리 곡선
    s += Pth('M 40 118 C 80 118 90 84 180 78 C 250 74 300 92 320 118', { s: A, w: 2.6, cap: true });
    s += Pth('M 40 118 L 320 118', { s: LN, w: 1.2, dash: '3 3' });
    // 음정 중심선
    s += Ln(40, 150, 320, 150, { c: '#b9b3a6', w: 1.2, dash: '3 3' });
    s += Pth('M 40 150 L 320 150', { s: OK, w: 2, cap: true });
    s += T(328, 154, '음정', { fs: 9.5, c: OK, w: 700 });
    s += T(20, 90, '크레셴도', { fs: 10, c: A, w: 700 }); s += T(20, 132, '디미누엘', { fs: 10, c: WARN, w: 700 });
    s += T(180, 178, '시작부터 끝까지 음정은 튜너 중심선에 붙어 있게', { fs: 10.5, c: MUT, a: 'middle' });
    s += Rc(16, 190, 328, 24, { rx: 8, f: A2 });
    s += T(180, 206, '한 음을 8박씩 · C4~C5 한 음씩 · 소리 끝까지 공기 압력을 유지', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 222', '롱톤 — 8박 소리의 시작·유지·끝과 크레셴도·디미누엘', s);
  };

  /* 텅잉 */
  F.tonguing = function () {
    var s = '';
    s += T(20, 22, '텅잉 — 혀끝으로 공기를 끊어 "뚜" · 공기는 끊지 않고 흐름만 시작', { fs: 10.5, c: A, w: 700 });
    // 입·관
    s += Pth('M 14 82 C 40 78 60 86 72 96 C 78 100 80 104 80 108 L 66 114 C 48 106 32 102 14 104 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    s += Pth('M 14 148 C 44 150 62 142 76 132 C 84 128 90 124 96 122 L 94 114 C 78 114 56 116 38 120 C 28 122 20 124 14 126 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    s += Rc(86, 108, 250, 34, { rx: 17, f: METAL, s: METALL, w: 2 });
    s += El(86, 125, 10, 17, { f: '#dcd6c7', s: METALL, w: 2 });
    s += El(132, 108, 36, 8, { f: '#faf7ef', s: METALL, w: 1.6 });
    s += El(150, 108, 20, 4, { f: '#3c2f21' });
    // 기류
    s += Pth('M 80 110 L 150 124 Q 210 130 320 130', { s: SKY, w: 2.2, dash: '5 5', cls: 'il-flow' });
    // 혀
    s += Pth('M 26 150 C 50 136 76 122 106 112 C 112 110 118 112 118 118 C 108 130 84 146 54 162 C 44 166 32 164 26 158 Z', { f: TONGUE, s: '#b35454', w: 1.6 });
    s += Pth('M 118 118 L 150 116', { s: WARN, w: 1.6, dash: '3 3' });
    // 번쩍임
    s += Ci(150, 118, 5, { f: 'none', s: WARN, w: 1.6, cls: 'il-pulse' });
    s += T(160, 64, '혀끝으로 "뚜" 치고 바로 물러남', { fs: 10.5, c: WARN, w: 700 });
    s += T(24, 182, '혀 모양: 끝만 살짝 — 혀 전체를 움직이지 않기', { fs: 10, c: MUT });
    s += T(24, 200, '음 사이 공기는 계속 흐르고, 혀가 "밸브" 역할만 해요', { fs: 10, c: MUT });
    return wrap('0 0 360 212', '텅잉 — 혀끝으로 공기를 끊어 음을 시작', s);
  };

  /* 악기 조립과 관리 */
  F.assemble = function () {
    var s = '';
    s += T(20, 22, '매일 같은 방식으로 조립 — 헤드 → 바디 → 풋조인트', { fs: 11, c: A, w: 700 });
    // 세 조각
    s += Rc(24, 60, 70, 22, { rx: 11, f: METAL, s: METALL, w: 1.8 });
    s += El(30, 71, 7, 12, { f: '#dcd6c7', s: METALL, w: 1.6 });
    s += T(59, 100, '헤드조인트', { fs: 10, c: A, w: 700, a: 'middle' });
    s += Rc(122, 60, 132, 22, { rx: 11, f: METAL, s: METALL, w: 1.8 });
    for (var i = 0; i < 5; i++) s += Ci(150 + i * 22, 71, 5, { f: '#fff', s: METALL, w: 1.2 });
    s += T(188, 100, '바디', { fs: 10, c: A, w: 700, a: 'middle' });
    s += Rc(282, 60, 54, 22, { rx: 11, f: METAL, s: METALL, w: 1.8 });
    s += T(309, 100, '풋조인트', { fs: 10, c: A, w: 700, a: 'middle' });
    s += arrow(102, 71, 116, 71, MID, { w: 2, cls: 'il-pulse' });
    s += arrow(262, 71, 276, 71, MID, { w: 2, cls: 'il-pulse' });
    // 조립 방향
    s += T(180, 130, '○ 살짝 비틀어 넣기 (끝까지 밀지 않기) · 헤드 깊이 = 음정', { fs: 10.5, c: MUT, a: 'middle' });
    s += Rc(16, 146, 160, 46, { rx: 8, f: A2 });
    s += T(96, 164, '연주 전: 헤드 조인트 당겨 조율', { fs: 10, c: A, w: 700, a: 'middle' });
    s += T(96, 180, '당기면(빼면) 높아지고, 넣으면 낮아져요', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(184, 146, 160, 46, { rx: 8, f: '#fff1e6' });
    s += T(264, 164, '연주 후: 스와브 천으로 관 안 물기 제거', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(264, 180, '키는 마른 천으로 · 케이스에 바로 넣기', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 202', '악기 조립과 관리 — 헤드·바디·풋 조인트와 손질', s);
  };

  /* 옥타브 넘기기(과취) */
  F.overblow = function () {
    var s = '';
    s += T(20, 22, '같은 운지로 한 옥타브 위 — 공기 빠르게, 입술 구멍 작게', { fs: 10.5, c: A, w: 700 });
    s += Rc(8, 34, 168, 150, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += Rc(184, 34, 168, 150, { rx: 10, f: PAPER, s: LN, w: 1 });
    s += T(92, 54, '낮은 음 (C5)', { fs: 11.5, c: A, w: 700, a: 'middle' });
    s += T(268, 54, '한 옥타브 위 (C6)', { fs: 11.5, c: MID, w: 700, a: 'middle' });
    // 파형: 1배 vs 2배
    s += Pth('M 26 116 C 46 76 66 76 86 116 C 106 156 126 156 146 116', { s: A, w: 2.4, cap: true });
    s += Pth('M 202 116 C 212 76 222 76 232 116 C 242 156 252 156 262 116 C 272 76 282 76 292 116 C 302 156 312 156 322 116', { s: MID, w: 2.4, cap: true });
    // 기류 점
    s += '<circle r="3.4" fill="' + A + '"><animateMotion dur="2.4s" repeatCount="indefinite" path="M 60 150 L 130 150 L 60 150"/></circle>';
    s += '<circle r="3.4" fill="' + MID + '"><animateMotion dur="1.2s" repeatCount="indefinite" path="M 232 150 L 304 150 L 232 150"/></circle>';
    s += T(92, 166, '느린 공기 · 입술 구멍 보통', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(268, 166, '빠른 공기 · 입술 구멍 작게', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(16, 196, 328, 24, { rx: 8, f: A2 });
    s += T(180, 212, '주파수 2배 = 한 옥타브 위 · 공기 각도를 살짝 위로', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 230', '옥타브 넘기기(과취) — 같은 운지, 공기 속도와 파형 2배', s);
  };

  /* 중간 음역의 소리 다듬기 */
  F.midtone = function () {
    var s = '';
    s += T(20, 22, 'E5~C6을 낮은 음역과 같은 두께로 — 힘으로 부풀리지 않기', { fs: 10.5, c: A, w: 700 });
    var notes = ['E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
    notes.forEach(function (nt, i) {
      var x = 40 + i * 52;
      s += badge(x, 62, 14, nt, { fs: 10, f: i === 5 ? MID : A });
      s += Rc(x - 8, 92, 16, 42, { rx: 6, f: A2, s: A, w: 1.2 });
    });
    s += T(180, 58, '음 두께(음량)가 일정한 사각형 = 모범', { fs: 9.5, c: MUT, a: 'middle' });
    s += Ln(30, 92, 330, 92, { c: OK, w: 1.2, dash: '4 3' });
    s += Ln(30, 134, 330, 134, { c: OK, w: 1.2, dash: '4 3' });
    s += T(20, 160, '같은 입모양·같은 공기량 → 소리가 가늘어지거나 갑자기 커지지 않게', { fs: 10, c: MUT });
    s += T(20, 178, '낮은 음역의 두께를 기억하고 그대로 위로 옮겨요', { fs: 10, c: MUT });
    return wrap('0 0 360 190', '중간 음역 소리 다듬기 — E5~C6을 같은 두께로', s);
  };

  /* 비브라토 */
  F.vibrato = function () {
    var s = '';
    s += T(20, 22, '비브라토 — 4박에 4번, 소리 위에서 물결처럼 (배·서포트로)', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 5; i++) { s += Ln(40 + i * 70, 44, 40 + i * 70, 56, { c: '#b9b3a6', w: 1 }); s += T(40 + i * 70, 40, String(i + 1), { fs: 9, c: MUT, a: 'middle' }); }
    s += Pth('M 40 96 C 60 66 80 66 100 96 C 120 126 140 126 160 96 C 180 66 200 66 220 96 C 240 126 260 126 280 96 C 300 66 320 66 340 96', { s: A, w: 2.6, cap: true, cls: 'il-vibwave' });
    s += Ln(40, 96, 340, 96, { c: LN, w: 1.2, dash: '3 3' });
    s += T(40, 150, '파형 = 음높이 ±10~20센트 · 속도는 4~6회/박', { fs: 10, c: MUT });
    s += T(40, 170, '힘으로 흔들지 않고 공기 압력을 부드럽게', { fs: 10, c: MUT });
    s += Rc(16, 182, 328, 24, { rx: 8, f: A2 }); s += T(180, 198, '처음엔 4박에 4번 — 메트로놈 한 박에 한 번 물결', { fs: 10.5, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 214', '비브라토 — 4박에 4번 고른 물결', s);
  };

  /* 아티큘레이션 */
  F.articulation = function () {
    var s = '';
    s += T(20, 22, '같은 음도 다르게 말하기 — 스타카토 · 테누토 · 악센트', { fs: 10.5, c: A, w: 700 });
    var col = [WARN, A, MID], names = ['스타카토 (·)', '테누토 (−)', '악센트 (>)'];
    var desc = ['짧고 또렷하게', '길이를 꽉 채워', '첫머리를 세게'];
    for (var k = 0; k < 3; k++) {
      var x = 24 + k * 112;
      s += Rc(x, 44, 100, 108, { rx: 10, f: PAPER, s: LN, w: 1 });
      s += T(x + 50, 62, names[k], { fs: 10, c: col[k], w: 700, a: 'middle' });
      s += T(x + 50, 140, desc[k], { fs: 9.5, c: MUT, a: 'middle' });
    }
    s += Pth('M 36 100 L 60 100 L 60 112 L 44 112', { s: WARN, w: 2.2 });
    s += Pth('M 148 100 L 236 100', { s: A, w: 2.2 });
    s += Pth('M 260 112 L 268 84 L 276 100 L 360 -50', { s: MID, w: 2.2 });
    s += Pth('M 260 112 L 268 88 L 276 112 L 320 112', { s: MID, w: 2.2 });
    s += T(20, 176, '스타카토 = 혀를 빨리 다시 대기 · 테누토 = 소리 끝까지 유지', { fs: 10, c: MUT });
    s += T(20, 194, '악센트 = 첫 공기 압력을 살짝 세게 (으-아)', { fs: 10, c: MUT });
    return wrap('0 0 360 204', '아티큘레이션 — 스타카토·테누토·악센트 모양', s);
  };

  /* 스케일과 조성 익히기 */
  F.scales = function () {
    var s = '';
    s += T(20, 22, 'C · G · F · D장조를 두 옥타브로 — 조표와 손가락을 함께 익혀요', { fs: 10.5, c: A, w: 700 });
    // 키보드 한 옥타브
    var xs = [36, 58, 80, 102, 124, 146, 168, 190, 212, 234, 256, 278, 300, 322];
    for (var i = 0; i < 8; i++) s += Rc(30 + i * 36, 70, 32, 70, { rx: 3, f: '#fff', s: '#9c9c9c', w: 1.4 });
    var blacks = [1, 2, 4, 5, 6];
    blacks.forEach(function (b) { s += Rc(30 + b * 36 - 8, 70, 16, 42, { rx: 2, f: INK }); });
    var whiteNotes = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
    whiteNotes.forEach(function (nt, i) { s += T(46 + i * 36, 130, nt, { fs: 10, c: nt === 'C' ? A : MUT, w: 700, a: 'middle' }); s += Ci(46 + i * 36, 112, 5, { f: i === 0 || i === 7 ? A : A2, s: A, w: 1.2 }); });
    s += T(180, 162, 'C장조: 검은 건반 없이 흰 건반 8개 · 온음-온음-반음 순서', { fs: 10, c: MUT, a: 'middle' });
    var keys = [['C', '조표 없음'], ['G', '♯1 (F♯)'], ['F', '♭1 (B♭)'], ['D', '♯2 (F♯·C♯)']];
    keys.forEach(function (k, i) { s += Rc(16 + i * 84, 176, 78, 30, { rx: 8, f: i ? A2 : '#d7ebe3', s: A, w: 1.2 }); s += T(55 + i * 84, 196, k[0] + '장조', { fs: 10.5, c: A, w: 700, a: 'middle' }); });
    return wrap('0 0 360 220', '스케일과 조성 — C·G·F·D장조와 조표', s);
  };

  /* 더블 텅잉 */
  F.double = function () {
    var s = '';
    s += T(20, 22, '더블 텅잉 — "터-카-터-카" (T-K)로 16분음표를 빠르고 고르게', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 8; i++) {
      var x = 38 + i * 38;
      s += badge(x + 6, 66, 12, i % 2 === 0 ? 'T' : 'K', { fs: 11, f: i % 2 === 0 ? A : MID });
      s += T(x + 6, 92, i % 2 === 0 ? '터' : '카', { fs: 9, c: MUT, a: 'middle' });
      s += Ln(x + 6, 100, x + 6, 120, { c: '#b9b3a6', w: 1.2 });
    }
    s += Ln(38, 100, 330, 100, { c: '#b9b3a6', w: 1 });
    s += Pth('M 38 140 Q 90 128 150 140 T 330 140', { s: SKY, w: 2, dash: '5 4', cls: 'il-flow' });
    s += T(20, 170, 'T = 혀끝(앞) · K = 혀 뒤쪽(연구개) — 두 소리가 같은 크기·길이', { fs: 10, c: MUT });
    s += T(20, 188, '천천히 "터카터카"로 정확하게 → 메트로놈을 올리기', { fs: 10, c: MUT });
    return wrap('0 0 360 198', '더블 텅잉 — 터(T)·카(K) 번갈아 16분음표', s);
  };

  /* 플러터 텅잉 */
  F.flutter = function () {
    var s = '';
    s += T(20, 22, '플러터 텅잉 — 혀를 굴려 "르르르" 떨리는 소리', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 24 90 C 34 60 44 120 54 90 C 64 60 74 120 84 90 C 94 60 104 120 114 90 C 124 60 134 120 144 90 C 154 60 164 120 174 90 C 184 60 194 120 204 90 C 214 60 224 120 234 90 C 244 60 254 120 264 90 C 274 60 284 120 294 90 C 304 60 314 120 324 90', { s: MID, w: 2.5, cap: true, cls: 'il-flutterwave' });
    s += T(180, 140, '혀 진동 + 목 안 울림 — 파형이 불규칙하게 떨림', { fs: 10, c: MUT, a: 'middle' });
    s += T(20, 168, '처음엔 롱톤 위에서 "르르르" — 공기는 계속 나가게', { fs: 10, c: MUT });
    s += T(20, 186, '효과음(트레몰로)으로 곡에 곁들이기', { fs: 10, c: MUT });
    return wrap('0 0 360 196', '플러터 텅잉 — 혀를 굴려 떨리는 소리', s);
  };

  /* 순환호흡 */
  F.circular = function () {
    var s = '';
    s += T(20, 22, '순환호흡 — 소리를 끊지 않고 코로 숨을 채우기 (3단계)', { fs: 10.5, c: A, w: 700 });
    var steps = [['① 볼에 공기 모으기', '볼을 부풀려 공기를 저장', SKY], ['② 코로 들이쉬기', '볼 공기로 계속 부는 동안 코 흡입', A], ['③ 볼 공기 밀어내기', '배의 공기로 자연스럽게 넘기기', MID]];
    steps.forEach(function (st, i) {
      var x = 24 + i * 112;
      s += Rc(x, 42, 100, 104, { rx: 10, f: PAPER, s: LN, w: 1 });
      s += T(x + 50, 62, st[0], { fs: 9.5, c: st[2], w: 700, a: 'middle' });
      s += Ci(x + 50, 96, 22, { f: st[2] === A ? A2 : '#fff4e8', s: st[2], w: 1.6, cls: i === 0 ? 'il-breathe' : '' });
      s += T(x + 50, 100, ['볼', '코', '배'][i], { fs: 11, c: st[2], w: 700, a: 'middle' });
      s += T(x + 50, 132, st[1], { fs: 8.5, c: MUT, a: 'middle' });
    });
    s += Pth('M 24 166 L 336 166', { s: SKY, w: 2.2, dash: '6 4', cls: 'il-flow' });
    s += T(180, 190, '공기 흐름은 끊기지 않고 계속 — ①②③을 한 주기로 익히기', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 200', '순환호흡 — 볼에 공기 저장, 코로 들이쉬기, 계속 부는 법', s);
  };

  /* 고음역 확장 */
  F.high = function () {
    var s = '';
    s += T(20, 22, '고음역(C6~C7) — 입술 구멍 작고 · 공기 빠르고 좁게 · 복부 서포트', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 62, 300, 16, { rx: 8, f: METAL, s: METALL, w: 1.6 });
    s += El(70, 70, 22, 9, { f: '#faf7ef', s: METALL, w: 1.4 });
    s += Pth('M 70 70 Q 150 38 260 54', { s: SKY, w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += Pth('M 70 70 Q 150 96 260 84', { s: '#7aa7d9', w: 2, dash: '5 4', cls: 'il-flow' });
    s += T(262, 58, '좁고 빠른 공기', { fs: 10, c: SKY, w: 700 });
    s += T(180, 120, '입술 구멍을 작게(작은 타원) · 공기 각도를 살짝 위로', { fs: 10, c: MUT, a: 'middle' });
    s += T(180, 140, '소리를 억지로 밀지 말고 배로 받쳐요', { fs: 10, c: MUT, a: 'middle' });
    s += Rc(16, 156, 160, 40, { rx: 8, f: A2 }); s += T(96, 174, 'C6 → C7 한 음씩 올리기', { fs: 10.5, c: A, w: 700, a: 'middle' }); s += T(96, 188, '음색이 가늘어지지 않게', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(184, 156, 160, 40, { rx: 8, f: '#fff1e6' }); s += T(264, 174, '대체 운지: 앞뒤 음에 따라 고르기', { fs: 10, c: WARN, w: 700, a: 'middle' }); s += T(264, 188, '운지법 도표에서 편한 손가락', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 206', '고음역 확장 — 작은 구멍, 좁고 빠른 공기, 복부 서포트', s);
  };

  /* 프레이징 */
  F.phrasing = function () {
    var s = '';
    s += T(20, 22, '프레이징 — 2~4마디를 한 문장처럼: 방향 → 클라이맥스 → 끝 → 숨', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 30 130 C 90 130 110 62 180 60 C 240 58 278 88 310 128', { s: A, w: 2.6, cap: true });
    s += Ln(30, 130, 330, 130, { c: LN, w: 1.2, dash: '3 3' });
    s += T(180, 44, '클라이맥스(가장 높은 곳)', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(38, 152, '시작', { fs: 9.5, c: MUT }); s += T(310, 152, '프레이즈 끝', { fs: 9.5, c: MUT, a: 'end' });
    s += Pth('M 316 120 Q 326 108 336 120', { s: SKY, w: 2, cap: true });
    s += T(336, 108, '숨', { fs: 9.5, c: SKY, w: 700, a: 'middle' });
    s += T(20, 178, '악보에 없는 숨·방향을 스스로 만들기 — 가사처럼 노래해 보기', { fs: 10, c: MUT });
    s += T(20, 196, '프레이즈 안에서는 숨을 참지 않고, 끝에서 짧게 미리 들이쉬기', { fs: 10, c: MUT });
    return wrap('0 0 360 206', '프레이징 — 2~4마디 상승과 하강, 클라이맥스, 숨', s);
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
    // 4마디 루프
    ['1', '2', '3', '4'].forEach(function (b, i) { var x = 34 + i * 44; s += Rc(x, 132, 38, 30, { rx: 6, f: i === 1 ? '#fff2e4' : '#fff', s: i === 1 ? WARN : LN, w: 1.2 }); s += T(x + 19, 152, b + '마디', { fs: 9.5, c: i === 1 ? WARN : MUT, w: 700, a: 'middle' }); });
    s += Pth('M 44 172 Q 110 188 176 172', { s: WARN, w: 2, dash: '4 3', cls: 'il-dash' });
    s += arrow(172, 173, 180, 168, WARN, { w: 1.8 });
    s += T(200, 150, '어려운 4마디만 떼어', { fs: 10, c: WARN, w: 700 });
    s += T(200, 166, '60% 속도로 반복', { fs: 10, c: WARN, w: 700 });
    s += T(20, 206, '시작 전 튜너 기준음 → 끝나면 오늘 배운 것 1분 롱톤 · 아프면 멈추기', { fs: 10, c: MUT });
    return wrap('0 0 360 216', '연습을 오래 하는 법 — 짧고 자주, 4마디 반복, 튜너 확인', s);
  };

  /* ================= 용어 전용 삽화 ================= */
  var G = {};
  G['앙부슈르(Embouchure)'] = F.embouchure;
  G['서포트(Support)'] = F.breath;
  G['롱톤(Long tone)'] = F.longtone;
  G['텅잉(Tonguing)'] = F.tonguing;
  G['과취(Overblow)'] = F.overblow;
  G['비브라토(Vibrato)'] = F.vibrato;
  G['아티큘레이션(Articulation)'] = F.articulation;
  G['크레셴도/디미누엘'] = F.longtone;
  G['스케일(Scale)'] = F.scales;
  G['프레이즈(Phrase)'] = F.phrasing;

  G['배음(Harmonic)'] = function () {
    var s = '';
    s += T(20, 22, '배음 — 한 음에 함께 울리는 2배·3배·4배 주파수 (음색을 만듦)', { fs: 10.5, c: A, w: 700 });
    var cols = [A, MID, SKY, WARN];
    [1, 2, 3, 4].forEach(function (h, i) {
      var y = 44 + i * 30, f = 4 + i * 3, amp = 10 - i * 1.2;
      var d = 'M 40 ' + y;
      for (var k = 0; k < f; k++) d += ' Q ' + (40 + (k + 0.5) * (280 / f)) + ' ' + (y - amp) + ' ' + (40 + (k + 1) * (280 / f)) + ' ' + y + (k < f - 1 ? ' Q ' + (40 + (k + 1.5) * (280 / f)) + ' ' + (y + amp) + ' ' + (40 + (k + 2) * (280 / f)) + ' ' + y : '');
      s += Pth(d, { s: cols[i], w: 2, cap: true });
      s += T(330, y + 4, h + '배음', { fs: 9.5, c: cols[i], w: 700, a: 'end' });
    });
    s += T(20, 178, '기본음(1배) 위에 2·3·4배가 겹쳐 플루트 특유의 맑고 밝은 소리가 됩니다', { fs: 10, c: MUT });
    return wrap('0 0 360 190', '배음 — 1배·2배·3배·4배 주파수가 겹친 소리', s);
  };
  G['인토네이션(Intonation)'] = function () {
    var s = '';
    s += T(20, 22, '인토네이션 — 음정의 정확도. 다른 악기와 맞출 때 특히 중요', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 40 120 A 120 120 0 0 1 320 120', { s: LN, w: 12, cap: true });
    s += Pth('M 110 60 A 120 120 0 0 1 250 60', { s: '#a8d5c4', w: 12, cap: true });
    s += Ci(180, 120, 6, { f: INK });
    s += Ln(180, 120, 214, 62, { c: OK, w: 3, cap: 'round', cls: 'il-tuneneedle' });
    s += T(180, 148, '0센트', { fs: 10, c: OK, w: 700, a: 'middle' });
    s += T(80, 152, '− (낮음)', { fs: 9.5, c: MUT }); s += T(280, 152, '+(높음)', { fs: 9.5, c: MUT, a: 'end' });
    s += T(180, 178, '튜너로 A4=440Hz에 맞추고, 롱톤으로 음정을 확인해요', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 192', '인토네이션 — 음정 정확도와 튜너 바늘', s);
  };
  G['플루트 음역'] = function () {
    var s = '';
    s += T(20, 22, '플루트 음역 C4 ~ C7 (약 3옥타브) — 낮은·중간·높은 음역', { fs: 10.5, c: A, w: 700 });
    var bands = [[30, 120, '#e3f1ec', '낮은 (C4~B4)'], [124, 210, '#e8f2ee', '중간 (C5~B5)'], [214, 330, '#fff2e4', '높은 (C6~C7)']];
    bands.forEach(function (b) { s += Rc(b[0], 52, b[1] - b[0], 54, { rx: 8, f: b[2], s: A, w: 1.2 }); s += T((b[0] + b[1]) / 2, 84, b[3], { fs: 10, c: b[0] === 214 ? WARN : A, w: 700, a: 'middle' }); });
    s += Ln(30, 122, 330, 122, { c: '#b9b3a6', w: 2 });
    [30, 124, 214, 330].forEach(function (x, i) { s += Ln(x, 116, x, 128, { c: MUT, w: 1.4 }); });
    s += T(30, 146, 'C4', { fs: 10, c: MUT }); s += T(124, 146, 'C5', { fs: 10, c: MUT }); s += T(214, 146, 'C6', { fs: 10, c: MUT }); s += T(330, 146, 'C7', { fs: 10, c: MUT, a: 'end' });
    s += T(180, 176, '음역이 올라갈수록 입술 구멍은 작게, 공기는 빠르게', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 190', '플루트 음역 — C4~C7 3옥타브', s);
  };
  G['C풋 / B풋'] = function () {
    var s = '';
    s += T(20, 22, '풋조인트 종류 — C풋은 C4까지, B풋은 B3까지 (기즈모 키가 붙음)', { fs: 10.5, c: A, w: 700 });
    s += Rc(20, 48, 150, 34, { rx: 17, f: METAL, s: METALL, w: 1.6 });
    s += Ci(120, 65, 9, { f: A }); s += T(120, 68, 'C', { fs: 9, c: '#fff', w: 700, a: 'middle' });
    s += Ci(142, 65, 7, { f: '#fff', s: METALL, w: 1.2 });
    s += T(95, 98, 'C풋 — C4까지', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += Rc(186, 48, 158, 34, { rx: 17, f: METAL, s: METALL, w: 1.6 });
    s += Ci(286, 65, 9, { f: A }); s += T(286, 68, 'C', { fs: 9, c: '#fff', w: 700, a: 'middle' });
    s += Ci(308, 65, 7, { f: '#fff', s: METALL, w: 1.2 }); s += T(308, 68, 'B', { fs: 8, c: INK, w: 700, a: 'middle' });
    s += Ci(326, 46, 5, { f: MID }); s += T(326, 34, '기즈모', { fs: 8, c: MID, w: 700, a: 'middle' });
    s += T(264, 98, 'B풋 — B3까지 + 기즈모 키', { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += T(20, 128, '낮은 B(시)가 필요한 곡이면 B풋 · 대부분의 플루트는 C풋이에요', { fs: 10, c: MUT });
    return wrap('0 0 360 144', 'C풋 / B풋 — 풋조인트 종류와 기즈모 키', s);
  };
  G['기즈모 키(Gizmo)'] = function () {
    var s = '';
    s += T(20, 22, '기즈모 키 — B풋 플루트의 작은 키. 높은 도(C7)를 안정시키는 데 씁니다', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 56, 300, 30, { rx: 15, f: METAL, s: METALL, w: 1.6 });
    s += Ci(250, 71, 10, { f: '#fff', s: METALL, w: 1.4 }); s += Ci(280, 71, 10, { f: '#fff', s: METALL, w: 1.4 }); s += Ci(308, 71, 8, { f: A });
    s += Ci(308, 48, 8, { f: MID, cls: 'il-pulse' }); s += Ln(308, 56, 308, 63, { c: MID, w: 2 });
    s += T(308, 112, '기즈모 키', { fs: 10, c: MID, w: 700, a: 'middle' });
    s += T(180, 134, 'B3(최저음)와 함께 높은 C7을 잡아 주는 도우미', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 146', '기즈모 키 — 높은 C7을 안정시키는 작은 키', s);
  };
  G['조표(Key signature)'] = function () {
    var s = '';
    s += T(20, 22, '조표 — 곡의 조를 정하는 올림표(♯)·내림표(♭)', { fs: 10.5, c: A, w: 700 });
    for (var i = 0; i < 5; i++) s += Ln(30, 52 + i * 10, 330, 52 + i * 10, { c: LN, w: 1.2 });
    s += T(42, 100, 'C', { fs: 18, c: A, w: 700 });
    var sharps = [76, 80, 84];
    sharps.forEach(function (x, k) { s += T(x, 52 + k * 9 + 4, '♯', { fs: 14, c: WARN, w: 700 }); });
    s += T(150, 90, 'G장조: F♯', { fs: 10, c: WARN, w: 700, a: 'middle' });
    var flats = [240, 245];
    flats.forEach(function (x, k) { s += T(x, 52 + k * 9 + 4, '♭', { fs: 14, c: SKY, w: 700 }); });
    s += T(270, 90, 'F장조: B♭', { fs: 10, c: SKY, w: 700, a: 'middle' });
    s += T(20, 126, '조표에 있는 음은 매번 임시표를 붙이지 않아도 조표대로 연주해요', { fs: 10, c: MUT });
    return wrap('0 0 360 140', '조표 — 올림표·내림표로 곡의 조를 정해요', s);
  };
  G['이조 악기'] = function () {
    var s = '';
    s += T(20, 22, '이조 악기 — 적힌 음과 실제 소리가 다른 악기', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 50, 130, 54, { rx: 10, f: A2, s: A, w: 1.4 }); s += T(95, 72, '기보음 (악보)', { fs: 10, c: A, w: 700, a: 'middle' }); s += T(95, 92, 'C4', { fs: 14, c: A, w: 700, a: 'middle' });
    s += arrow(166, 77, 194, 77, MID, { w: 2 });
    s += Rc(200, 50, 130, 54, { rx: 10, f: '#fff2e4', s: WARN, w: 1.4 }); s += T(265, 72, '실음 (소리)', { fs: 10, c: WARN, w: 700, a: 'middle' }); s += T(265, 92, 'C4', { fs: 14, c: WARN, w: 700, a: 'middle' });
    s += T(180, 128, '플루트는 C조라 기보음 = 실음 (이조 없음)', { fs: 10.5, c: OK, w: 700, a: 'middle' });
    return wrap('0 0 360 142', '이조 악기 — 플루트는 C조라 기보음과 실음이 같아요', s);
  };
  G['피치 벤딩(Pitch bending)'] = function () {
    var s = '';
    s += T(20, 22, '피치 벤딩 — 공기 각도·입술로 음을 매끄럽게 올리거나 내림', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 30 100 C 90 100 110 100 150 100 C 190 100 210 60 250 60 C 270 60 300 84 330 92', { s: A, w: 2.4, cap: true });
    s += Ln(30, 100, 330, 100, { c: LN, w: 1.2, dash: '3 3' });
    s += T(180, 128, '음색 효과로 사용 — 턱을 움직이지 말고 공기 방향을 살짝', { fs: 10, c: MUT, a: 'middle' });
    return wrap('0 0 360 142', '피치 벤딩 — 음을 매끄럽게 올리거나 내리기', s);
  };
  G['스케일'] = F.scales;

  /* ================= 레슨 ================= */
  var LV = {};
  LV['앙부슈르 — 첫 소리를 만드는 입모양'] = F.embouchure;
  LV['호흡과 서포트 — 긴 소리를 버티는 힘'] = F.breath;
  LV['롱톤 — 소리의 색을 만드는 가장 중요한 연습'] = F.longtone;
  LV['텅잉 — 혀로 리듬을 만든다'] = F.tonguing;
  LV['악기 조립과 관리'] = F.assemble;
  LV['옥타브 넘기기(과취) — 공기로 한 옥타브 올리기'] = F.overblow;
  LV['중간 음역의 소리 다듬기'] = F.midtone;
  LV['비브라토 — 소리에 생명을 넣기'] = F.vibrato;
  LV['아티큘레이션 — 스타카토·테누토·악센트'] = F.articulation;
  LV['스케일과 조성 익히기'] = F.scales;
  LV['더블 텅잉 — 빠른 패시지의 필수 기술'] = F.double;
  LV['플러터 텅잉과 특수 효과'] = F.flutter;
  LV['순환호흡 — 끊지 않고 계속 부는 기술'] = F.circular;
  LV['고음역 확장과 대체 운지'] = F.high;
  LV['프레이징 — 음악으로 말하기'] = F.phrasing;

  F['이 악기의 기본'] = F.basic;
  var REG = { basic: F, gloss: G, level: LV, scale: { '스케일 연습 방법': F.scales } };
  window.FLILLUS = {
    get: function (kind, key) {
      var f = REG[kind] && REG[kind][key];
      if (!f) {
        // 레슨 제목이 조금 달라도 부분 일치로 찾기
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
