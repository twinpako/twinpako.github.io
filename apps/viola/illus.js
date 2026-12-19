/* 비올라 홈티처 1.0.0 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화 (바이올린·비올라·첼로 공용)
   window.INSTR_ILLUS.get(kind, key): kind = 'basic' | 'gloss' | 'level' | 'scale' */
(function () {
  'use strict';
  var AP = {"id": "viola", "name": "비올라 홈티처", "emoji": "🎻", "strings": [{"n": "C", "m": 48, "l": "C3"}, {"n": "G", "m": 55, "l": "G3"}, {"n": "D", "m": 62, "l": "D4"}, {"n": "A", "m": 69, "l": "A4"}], "rangeLabel": "C3 ~ E5 (1포지션 기준)", "range": [48, 76], "kind": "string"};
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', okc = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      SKIN = '#f2ddc4', SKINL = '#c9a07a', WOOD = '#d9a15e', WOODD = '#9c6b34', BOWL = '#b0894d', BRASS = '#e7c873';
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
  /* 4현(문자열 이름)을 그대로 읽는다: AP.strings = [{n:'G',m:55,l:'G3'}, ...] */
  function st(i) { return (AP.strings && AP.strings[i]) || { n: 'G', m: 55, l: 'G3' }; }
  function strLabels() { return (AP.strings || []).map(function (x) { return x.n + '현 ' + x.l; }).join(' · '); }
  function fb(x, y, w, h) { /* 지판 */ return Rc(x, y, w, h, { rx: 4, f: '#3a2a1c', s: '#241a11', w: 1.2 }); }
  function bowShape(x, y, w, o) { /* 활: 활대 + 활털 */
    o = o || {};
    return Pth('M' + x + ' ' + (y - 12) + ' Q' + (x + w / 2) + ' ' + (y - 4) + ' ' + x + w + ' ' + (y - 10), { s: BOWL, w: 3.2, cap: true }) +
      Ln(x + 4, y, x + w - 4, y, { c: '#ece7db', w: 3.4, cap: 'round', cls: o.cls || '' }) +
      Rc(x - 4, y - 14, 14, 15, { rx: 3, f: '#6b4a2b' });
  }
  function staff(y0, x0, x1) { /* 오선 5줄 */
    var s = '';
    for (var i = 0; i < 5; i++) s += Ln(x0, y0 + i * 8, x1, y0 + i * 8, { c: '#b9b3a6', w: 1.1 });
    return s;
  }

  /* ================= 기본 삽화 ================= */
  var F = {};

  F.structure = function () {
    var s = T(16, 18, AP.name + ' — ' + strLabels(), { fs: 10.5, c: A, w: 700 });
    /* 몸통(오른쪽) + 지판(가운데) + 헤드(왼쪽) */
    s += El(290, 96, 48, 56, { f: WOOD, s: WOODD, w: 2 });
    s += El(290, 62, 30, 28, { f: '#e3b273', s: WOODD, w: 1.6 });
    s += Rc(60, 86, 184, 20, { rx: 3, f: '#3a2a1c', s: '#241a11', w: 1.2 });
    s += Rc(18, 90, 44, 12, { rx: 6, f: '#c9973f', s: '#8f6624', w: 1.4 });
    s += El(290, 100, 12, 18, { f: '#f6efe0', s: WOODD, w: 1.4 });  /* 브릿지 */
    s += Ci(290, 100, 3, { f: '#241a11' });
    for (var i = 0; i < 4; i++) {
      var y = 89 + i * 4.3;
      s += Ln(24, y, 332, y, { c: '#6f6552', w: 1.1 + (3 - i) * 0.25, cls: 'il-string' });
    }
    s += bowShape(120, 138, 170, { cls: 'il-bow' });
    s += T(42, 78, '헤드·펙', { fs: 9, c: MUT, a: 'middle' });
    s += T(150, 78, '지판(운지)', { fs: 9, c: MUT, a: 'middle' });
    s += T(290, 146, '브릿지', { fs: 9, c: MUT, a: 'middle' });
    s += T(290, 44, '몸통', { fs: 9, c: MUT, a: 'middle' });
    /* 4현 이름표 */
    for (var k = 0; k < 4; k++) s += T(352, 80 + k * 9, st(k).n + ' ' + st(k).l, { fs: 8.5, c: A, w: 700, a: 'end' });
    s += Rc(16, 158, 328, 30, { rx: 8, f: A2 });
    s += T(180, 171, '음역 ' + (AP.rangeLabel || ''), { fs: 10.5, c: A, w: 700, a: 'middle' });
    s += T(180, 184, 'A4 = 440Hz 기준 · 기보음 = 실음 (C악기)', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 196', AP.name + ' 구조 — ' + strLabels() + ', 음역 ' + (AP.rangeLabel || ''), s);
  };

  F.practice = function () {
    var s = T(16, 18, '연습을 오래 하는 법 — 짧게 매일, 곡 하나를 뗀다', { fs: 10.5, c: A, w: 700 });
    s += Ci(70, 86, 46, { f: '#fff', s: LN, w: 10 });
    s += Pth('M 70 86 A 46 46 0 0 1 108 64', { s: A, w: 10, cap: true, cls: 'il-dash' });
    s += T(70, 90, '20분', { fs: 17, c: A, w: 800, a: 'middle' });
    s += T(70, 150, '매일 같은 시간', { fs: 9.5, c: MUT, a: 'middle' });
    var rows = [['①', '오늘의 목표 1개만'], ['②', '어려운 4마디만 60% 속도'], ['③', '튜너로 시작·끝 확인'], ['④', '녹음해서 들어보기']];
    rows.forEach(function (r, i) {
      s += T(140, 58 + i * 24, r[0], { fs: 13, c: MID, w: 800 });
      s += T(162, 58 + i * 24, r[1], { fs: 10.5, c: INK });
    });
    s += T(140, 164, '아프면 멈추세요 — 어깨·손목 통증은 자세부터 점검', { fs: 9.5, c: WARN });
    return wrap('0 0 360 176', '연습을 오래 하는 법 — 20분 루틴', s);
  };

  /* ---------- 자세 (바이올린·비올라) ---------- */
  F.posture = function () {
    var s = T(16, 18, '바른 자세 — 어깨를 내리고 악기를 턱 밑에 수평으로', { fs: 10.5, c: A, w: 700 });
    s += Ci(92, 46, 15, { f: SKIN, s: SKINL, w: 1.6 });           /* 머리 */
    s += Rc(76, 60, 32, 62, { rx: 10, f: SKIN, s: SKINL, w: 1.6 }); /* 몸통 */
    s += Ln(92, 68, 92, 118, { c: '#cfc9bc', w: 2, dash: '3 3' }); /* 척추 */
    /* 악기(왼쪽 어깨) */
    s += El(126, 66, 26, 16, { f: WOOD, s: WOODD, w: 1.6, rot: -18 });
    s += Ln(150, 60, 186, 46, { c: '#3a2a1c', w: 5, cap: 'round' });
    s += T(150, 34, '악기 끝은 어깨 높이', { fs: 9, c: MUT, a: 'middle' });
    s += Ln(70, 64, 116, 62, { c: A, w: 2.2 });
    s += T(40, 60, '왼쪽 어깨', { fs: 9, c: A, w: 700 });
    s += arrow(152, 84, 152, 116, okc, { w: 2 }); s += T(160, 104, '어깨 내리기', { fs: 9, c: okc, w: 700 });
    s += Ln(76, 122, 60, 150, { c: SKINL, w: 8, cap: 'round' }); s += Ln(108, 122, 124, 150, { c: SKINL, w: 8, cap: 'round' });
    s += Ln(60, 154, 124, 154, { c: '#b9b3a6', w: 3 }); /* 의자/발 */
    /* 메모 상자 */
    s += Rc(206, 44, 140, 108, { rx: 10, f: A2, s: A, w: 1.2 });
    s += T(214, 62, '✔ 발은 어깨너비', { fs: 10, c: A, w: 700 });
    s += T(214, 80, '✔ 숄더 레스트 높이', { fs: 10, c: A, w: 700 });
    s += T(214, 98, '✔ 악기 끝은 수평', { fs: 10, c: A, w: 700 });
    s += T(214, 116, '✔ 어깨를 먼저 내린다', { fs: 10, c: A, w: 700 });
    s += T(214, 140, '✘ 어깨 올리고 목으로 누름', { fs: 9.5, c: WARN, w: 700 });
    return wrap('0 0 360 170', '바른 자세 — 어깨에 힘을 빼고 악기를 수평으로', s);
  };

  /* ---------- 첼로: 앉은 자세와 엔드핀 ---------- */
  F.endpin = function () {
    var s = T(16, 18, '바른 자세와 엔드핀 — 악기 상단은 왼쪽 귀·어깨 높이', { fs: 10.5, c: A, w: 700 });
    s += Ci(84, 40, 14, { f: SKIN, s: SKINL, w: 1.6 });
    s += Rc(68, 54, 32, 62, { rx: 10, f: SKIN, s: SKINL, w: 1.6 });
    s += Ln(68, 114, 50, 138, { c: SKINL, w: 8, cap: 'round' }); s += Ln(100, 114, 118, 138, { c: SKINL, w: 8, cap: 'round' });
    s += Ln(46, 152, 126, 152, { c: '#b9b3a6', w: 3 }); s += Rc(70, 136, 46, 8, { rx: 3, f: '#b9b3a6' }); /* 의자 */
    /* 첼로: 몸통 + 목 + 헤드 + 엔드핀 */
    s += El(130, 84, 26, 38, { f: WOOD, s: WOODD, w: 1.8 });
    s += El(130, 58, 18, 20, { f: '#e3b273', s: WOODD, w: 1.4 });
    s += Rc(126, 18, 8, 44, { rx: 3, f: '#3a2a1c' });
    s += Pth('M20 160 L 150 160', { s: '#cfc9bc', w: 2 });
    s += Ln(130, 122, 130, 160, { c: '#8f8a7c', w: 3.4, cap: 'round' });   /* 엔드핀 */
    s += Ci(130, 160, 4, { f: '#555' });
    s += arrow(162, 108, 162, 158, A, { w: 2, cls: 'il-breathev' });
    s += T(172, 136, '엔드핀 = 높이 조절', { fs: 9.5, c: A, w: 700 });
    s += Ln(96, 42, 124, 26, { c: A, w: 1.6, dash: '3 3' });
    s += T(60, 32, '상단 = 귀·어깨 높이', { fs: 9, c: MUT });
    s += Rc(206, 60, 140, 84, { rx: 10, f: A2, s: A, w: 1.2 });
    s += T(214, 78, '✔ 무릎은 엉덩이보다 높게', { fs: 9.5, c: A, w: 700 });
    s += T(214, 96, '✔ 악기는 가슴에 살짝', { fs: 9.5, c: A, w: 700 });
    s += T(214, 114, '✔ 악기 무게는 엔드핀·가슴이', { fs: 9.5, c: A, w: 700 });
    s += T(214, 134, '✘ 고개 숙여 악기를 내려다봄', { fs: 9.5, c: WARN, w: 700 });
    return wrap('0 0 360 172', '바른 자세와 엔드핀 길이', s);
  };

  /* ---------- 가온음자리표 ---------- */
  F.altoclef = function () {
    var s = T(16, 18, '가온음자리표 — 다섯 줄의 가운데 줄이 가운데 도(C4)', { fs: 10.5, c: A, w: 700 });
    s += staff(48, 24, 344);
    s += T(44, 76, '𝄡', { fs: 30, c: A, w: 700 });
    s += T(64, 70, 'C', { fs: 12, c: A, w: 800 });
    s += T(64, 96, '가온음자리표', { fs: 8.5, c: MUT });
    [['C3', 48, 84], ['G3', 55, 74], ['D4', 62, 64], ['A4', 69, 54]].forEach(function (n) {
      s += Ci(n[2], n[1], 5.5, { f: INK });
      s += T(n[2], n[1] - 10, n[0], { fs: 9, c: A, w: 700, a: 'middle' });
    });
    s += Ln(24, 64, 344, 64, { c: SKY, w: 1.4, dash: '4 4', cls: 'il-dash' });
    s += T(200, 116, '가운데 줄(3선) = C4 · 한 칸 위 = D4 · 아래 = B3', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 138, '개방현 C3·G3·D4·A4의 자리를 먼저 찾아보세요', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 150', '가온음자리표 — 가운데 줄이 도(C4)', s);
  };

  /* ---------- 낮은음자리표 ---------- */
  F.bassclef = function () {
    var s = T(16, 18, '낮은음자리표 — 위에서 둘째 줄이 F3 (높은 음은 테너자리표)', { fs: 10.5, c: A, w: 700 });
    s += staff(46, 24, 344);
    s += T(40, 80, '𝄢', { fs: 34, c: A, w: 700 });
    s += Ci(78, 56, 2.6, { f: A }); s += Ci(78, 68, 2.6, { f: A });
    s += T(96, 70, 'F3', { fs: 9.5, c: A, w: 700 });
    var pts = [['C2', 36, 86], ['G2', 43, 76], ['D3', 50, 66], ['A3', 57, 56]];
    pts.forEach(function (n) { s += Ci(n[2], n[1], 5.5, { f: INK }); s += T(n[2], n[1] - 10, n[0], { fs: 9, c: A, w: 700, a: 'middle' }); });
    s += Ln(24, 54, 344, 54, { c: SKY, w: 1.4, dash: '4 4', cls: 'il-dash' });
    s += T(196, 116, '둘째 줄(위에서) = F3 · 개방현 C2·G2·D3·A3', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 138, '악보가 높아지면 테너자리표로 바뀝니다', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 150', '낮은음자리표 — 둘째 줄이 F3', s);
  };

  /* ---------- 활 잡기 ---------- */
  F.bowhold = function () {
    var s = T(16, 18, '활 잡기 — 엄지는 둥글게, 손가락은 자연스럽게 굽혀 활대 위에', { fs: 10.5, c: A, w: 700 });
    /* 활대 + 프로크 */
    s += Ln(60, 98, 344, 86, { c: BOWL, w: 4, cap: 'round' });
    s += Ln(64, 110, 340, 102, { c: '#ece7db', w: 4, cap: 'round' });
    s += Rc(50, 92, 26, 24, { rx: 5, f: '#6b4a2b' });
    s += Ci(44, 100, 6, { f: BRASS });
    /* 손가락 (검지·중지·약지·새끼) */
    [[84, '1'], [102, '2'], [120, '3'], [138, '4']].forEach(function (f, i) {
      s += Pth('M' + (f[0] - 10) + ' 62 Q' + (f[0] - 4) + ' 78 ' + f[0] + ' 92', { s: SKIN, w: 11, cap: true });
      s += Ci(f[0], 93, 6, { f: SKIN, s: SKINL, w: 1.4 });
      s += T(f[0], 56, f[1], { fs: 10, c: A, w: 800, a: 'middle' });
    });
    /* 엄지 */
    s += Pth('M 106 122 Q 92 114 80 106', { s: SKIN, w: 12, cap: true });
    s += Ci(80, 105, 6, { f: SKIN, s: SKINL, w: 1.4 });
    s += T(106, 134, '엄지는 둥글게 굽혀 옆면에', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += arrow(170, 70, 220, 70, A, { w: 2, cls: 'il-bow' });
    s += T(196, 60, '손목은 유연하게', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(240, 34, 110, 64, { rx: 8, f: A2, s: A, w: 1.2 });
    s += T(248, 52, '✔ 엄지·중지 마주 봄', { fs: 9.5, c: A, w: 700 });
    s += T(248, 68, '✔ 손가락 사이 공간', { fs: 9.5, c: A, w: 700 });
    s += T(248, 84, '✔ 손목을 꺾지 않기', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 148', '활 잡기 — 프로크 위 손가락 위치', s);
  };

  F.bow = function () {
    var s = T(16, 18, '활 — 활대(스틱) + 활털 + 프로크 + 조임나사', { fs: 10.5, c: A, w: 700 });
    s += bowShape(50, 84, 280, {});
    s += T(50, 118, '프로크(손잡이)', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(190, 118, '활털 — 송진을 발라 마찰을 만듦', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(326, 72, '활 끝', { fs: 9.5, c: MUT, a: 'middle' });
    s += arrow(300, 40, 330, 48, A, { w: 2 });
    s += T(280, 34, '조임나사로 활털 장력 조절', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 132', '활 — 활대·활털·프로크·조임나사', s);
  };

  F.bowhair = function () {
    var s = T(16, 18, '활털 — 말총. 송진을 발라 현과의 마찰을 만든다', { fs: 10.5, c: A, w: 700 });
    s += Ln(40, 70, 320, 70, { c: '#f1ede2', w: 10, cap: 'round' });
    for (var i = 0; i < 26; i++) s += Ci(44 + i * 10.5, 66 + (i % 3) * 3, 1.8, { f: '#d9b25a', cls: i % 4 === 0 ? 'il-pulse' : '' });
    s += T(180, 102, '송진(로진) — 바르는 양은 적게, 과하면 소리가 거칠어져요', { fs: 9.5, c: MUT, a: 'middle' });
    s += T(180, 122, '손으로 만지지 않기 · 연주 후 활털을 풀어 보관', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 134', '활털과 송진', s);
  };

  /* ---------- 현과 접점 ---------- */
  F.contact = function () {
    var s = T(16, 18, '현과 활의 접점 — 지판과 브릿지의 중간, 살짝 브릿지 쪽', { fs: 10.5, c: A, w: 700 });
    s += Rc(30, 60, 110, 14, { rx: 3, f: '#3a2a1c' }); s += T(85, 50, '지판', { fs: 9.5, c: MUT, a: 'middle' });
    s += El(282, 68, 12, 30, { f: '#f6efe0', s: WOODD, w: 1.6 }); s += T(282, 110, '브릿지', { fs: 9.5, c: MUT, a: 'middle' });
    s += Ln(30, 84, 320, 84, { c: '#6f6552', w: 2, cls: 'il-string' });
    /* 활 접점(중간) */
    s += Rc(160, 92, 54, 12, { rx: 6, f: A, cls: 'il-bow' });
    s += T(187, 122, '스위트 스폿(기본)', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += arrow(120, 138, 240, 138, MUT, { w: 1.8 });
    s += T(120, 152, '지판 쪽(부드럽고 어두움)', { fs: 8.5, c: MUT });
    s += T(240, 152, '브릿지 쪽(밝고 강함)', { fs: 8.5, c: MUT, a: 'end' });
    s += arrow(187, 70, 187, 86, okc, { w: 2 });
    s += T(196, 70, '현과 직각', { fs: 9, c: okc, w: 700 });
    return wrap('0 0 360 162', '현과 활의 접점 — 지판과 브릿지 사이', s);
  };

  F.bridge = function () {
    var s = T(16, 18, '브릿지 — 현을 받쳐 소리를 몸통으로 전하는 나무 조각', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 150 70 L 210 70 L 222 118 L 196 118 C 196 104 186 98 180 98 C 174 98 164 104 164 118 L 138 118 Z', { f: '#f6efe0', s: WOODD, w: 1.8 });
    for (var i = 0; i < 4; i++) s += Ci(158 + i * 15, 70, 2.6, { f: '#6f6552' });
    for (var k = 0; k < 4; k++) s += Ln(60, 70, 158 + k * 15, 70, { c: '#6f6552', w: 1.4 });
    s += T(180, 140, '현 → 브릿지 → 몸통(울림통)으로 소리가 전해져요', { fs: 9.5, c: MUT, a: 'middle' });
    s += Pth('M 240 76 q 16 -8 32 0 q 16 8 32 0 q 16 -8 32 0', { s: SKY, w: 2, cls: 'il-flow', dash: '4 4' });
    s += T(288, 108, '몸통 울림', { fs: 9.5, c: SKY, w: 700, a: 'middle' });
    return wrap('0 0 360 152', '브릿지 — 현을 받쳐 몸통으로 소리를 전달', s);
  };

  F.fingerboard = function () {
    var s = T(16, 18, '지판 — 왼손 손가락으로 음을 짚는 검은 판', { fs: 10.5, c: A, w: 700 });
    s += fb(36, 54, 290, 44);
    for (var i = 0; i < 4; i++) s += Ln(40, 64 + i * 8.4, 324, 64 + i * 8.4, { c: '#cfc9bc', w: 1 });
    [0, 1, 2, 3, 4].forEach(function (k) {
      s += Ln(60 + k * 52, 52, 60 + k * 52, 100, { c: '#e7c873', w: 1.4, dash: '3 3' });
      s += T(60 + k * 52, 114, k === 0 ? '너트' : k + '번', { fs: 9, c: k === 0 ? A : MUT, a: 'middle', w: k === 0 ? 700 : 400 });
    });
    s += T(180, 136, '손끝을 세워 현 위에 짚고, 엄지는 지판 뒤 넥에 가볍게', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 148', '지판 — 너트에서 몸통 쪽으로', s);
  };

  F.nut = function () {
    var s = T(16, 18, '너트 — 지판 머리 끝의 홈 받침. 개방현(0번)의 기준', { fs: 10.5, c: A, w: 700 });
    s += Rc(150, 36, 16, 100, { rx: 3, f: '#e7d8b8', s: WOODD, w: 1.4 });
    for (var i = 0; i < 4; i++) { s += Ci(158, 50 + i * 22, 2.6, { f: '#3a2a1c' }); s += Ln(40, 50 + i * 22, 152, 50 + i * 22, { c: '#6f6552', w: 1.6 }); s += Ln(172, 50 + i * 22, 330, 50 + i * 22, { c: '#6f6552', w: 1.6 }); }
    s += T(60, 140, '왼쪽 = 헤드(펙)', { fs: 9.5, c: MUT }); s += T(300, 140, '오른쪽 = 지판', { fs: 9.5, c: MUT, a: 'end' });
    s += T(158, 30, '너트', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 150', '너트 — 개방현의 기준점', s);
  };

  F.position = function () {
    var s = T(16, 18, '포지션 — 왼손이 지판 위 어디에 놓였는지 나타내는 자리', { fs: 10.5, c: A, w: 700 });
    s += fb(30, 62, 300, 30);
    for (var p = 1; p <= 5; p++) {
      var x = 50 + (p - 1) * 58;
      s += Ln(x, 58, x, 96, { c: p === 1 ? A : LN, w: p === 1 ? 2 : 1.4, dash: p === 1 ? '' : '3 3' });
      s += badge(x, 112, 11, p + '', { f: p === 1 ? A : '#fff', tc: p === 1 ? '#fff' : MUT, s: p === 1 ? '#fff' : LN });
    }
    s += T(180, 140, '1포지션은 너트 곁 · 숫자가 커질수록 높은 음 (손 전체가 함께 이동)', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 150', '포지션 — 1포지션부터 5포지션까지', s);
  };

  F.cstring = function () {
    var s = T(16, 18, 'C현 — 가장 낮은 현(도3). 깊고 어두운 비올라·첼로의 중심', { fs: 10.5, c: A, w: 700 });
    s += Ln(30, 70, 330, 70, { c: '#5b5142', w: 6, cap: 'round', cls: 'il-string' });
    s += Pth('M 40 94 Q 70 110 100 94 Q 130 78 160 94 Q 190 110 220 94 Q 250 78 280 94 Q 310 110 330 94', { s: A, w: 2.4, cls: 'il-flow', dash: '5 5' });
    s += T(60, 52, 'C현(도) — 굵고 깊게', { fs: 10, c: A, w: 700 });
    s += T(180, 130, '활 속도는 조금 느리게 · 접점은 살짝 브릿지 쪽 · 활털 면을 넓게', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 140', 'C현 — 깊은 보잉의 기본', s);
  };

  F.open = function () {
    var s = T(16, 18, '개방현 — 손가락 없이 활로 그대로 켜는 네 줄', { fs: 10.5, c: A, w: 700 });
    var data = AP.strings || [];
    data.forEach(function (x, i) {
      var y = 48 + i * 34;
      s += T(20, y + 4, x.n + '현', { fs: 12, c: A, w: 800 });
      s += Ln(58, y, 250, y, { c: '#6f6552', w: 2.4, cls: i % 2 === 0 ? 'il-string' : '' });
      s += T(262, y + 4, x.l, { fs: 13, c: INK, w: 800 });
      s += T(318, y + 4, x.m + ' = ' + (440 * Math.pow(2, (x.m - 69) / 12)).toFixed(1) + 'Hz', { fs: 9.5, c: MUT, a: 'end' });
    });
    s += T(180, 196, 'A4=440Hz를 기준으로 5도씩 쌓아 조율해요', { fs: 10, c: A, w: 700, a: 'middle' });
    return wrap('0 0 360 206', '개방현 4현 — ' + strLabels(), s);
  };

  F.longtone = function () {
    var s = T(16, 18, '롱톤과 활 나누기 — 전활(8박)·반활(4박)을 고르게', { fs: 10.5, c: A, w: 700 });
    s += Ln(30, 70, 320, 70, { c: '#6f6552', w: 2, cls: 'il-string' });
    s += Rc(60, 84, 210, 12, { rx: 6, f: A, cls: 'il-bow' });
    s += arrow(60, 112, 270, 112, A, { w: 2 }); s += T(165, 128, '다운보우 8박 (전활)', { fs: 9.5, c: A, w: 700, a: 'middle' });
    s += arrow(270, 144, 165, 144, SKY, { w: 2 }); s += T(218, 160, '업보우 4박 (반활)', { fs: 9.5, c: SKY, w: 700, a: 'middle' });
    s += Pth('M 30 190 C 70 168 110 208 150 188 C 190 168 230 208 270 188 C 300 174 320 188 330 186', { s: okc, w: 2.4, cap: true });
    s += T(180, 214, '메트로놈 ♩=60 · 1박에 활 1/8씩 나눈다는 느낌으로', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 224', '롱톤과 활 나누기 — 전활·반활', s);
  };

  F.shift = function () {
    var s = T(16, 18, '시오(Shifting) — 손 전체가 지판을 따라 미끄러지듯 이동', { fs: 10.5, c: A, w: 700 });
    s += fb(30, 64, 300, 28);
    s += Ln(56, 60, 56, 96, { c: LN, w: 1.4, dash: '3 3' }); s += Ln(196, 60, 196, 96, { c: LN, w: 1.4, dash: '3 3' });
    s += T(56, 112, '1포지션', { fs: 9.5, c: MUT, a: 'middle' }); s += T(196, 112, '3포지션', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(44, 70, 24, 16, { rx: 6, f: A, cls: 'il-shift' });
    s += arrow(84, 78, 170, 78, MID, { w: 1.8, dash: '4 4' });
    s += T(128, 58, '이동하는 동안 활은 끊지 않고 살짝 열기', { fs: 9.5, c: MID, w: 700, a: 'middle' });
    s += T(180, 140, '도착음을 미리 그리고, 손가락은 현에 아주 가볍게 닿은 채로 옮겨요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 150', '시오 — 1포지션에서 3포지션으로', s);
  };

  F.vibrato = function () {
    var s = T(16, 18, '비브라토 — 손목·팔의 작은 떨림으로 음높이를 살짝 흔든다', { fs: 10.5, c: A, w: 700 });
    s += Ln(30, 96, 330, 96, { c: LN, w: 1.2, dash: '3 3' });
    s += Pth('M 30 96 C 50 74 70 118 90 96 C 110 74 130 118 150 96 C 170 74 190 118 210 96 C 230 74 250 118 270 96 C 290 74 310 118 330 96', { s: A, w: 2.6, cap: true, cls: 'il-vibwave' });
    s += T(60, 44, '4박에 4번부터 (♩=60)', { fs: 10, c: A, w: 700 });
    s += T(180, 132, '손목을 문 손잡이 돌리듯 · 진폭은 반음 이하 · 긴 음의 후반부에만', { fs: 9.5, c: MUT, a: 'middle' });
    s += Ci(288, 66, 12, { f: SKIN, s: SKINL, w: 1.4, cls: 'il-pulse' });
    s += T(288, 70, '손목', { fs: 8.5, c: INK, a: 'middle', w: 700 });
    return wrap('0 0 360 142', '비브라토 — 손목·팔의 떨림', s);
  };

  F.crossing = function () {
    var s = T(16, 18, '아르페지오와 스트링 크로싱 — 현을 넘을 때 활을 멈추지 않는다', { fs: 10.5, c: A, w: 700 });
    var strs = AP.strings || [];
    strs.forEach(function (x, i) {
      var y = 54 + i * 22;
      s += Ln(40, y, 320, y, { c: '#6f6552', w: 1.4 });
      s += T(30, y + 4, x.n, { fs: 10, c: A, w: 800, a: 'end' });
    });
    s += Pth('M 90 54 L 130 98 L 170 120 L 210 76 L 250 98 L 290 76', { s: MID, w: 2.4, cap: true, dash: '5 4', cls: 'il-flow' });
    [90, 130, 170].forEach(function (x, i) { s += Ci(x, 54 + i * 33, 6, { f: A }); });
    s += T(180, 168, '한 음씩 천천히 → ♩=60 8분음표 → ♩=72', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 178', '아르페지오와 스트링 크로싱', s);
  };

  F.spiccato = function () {
    var s = T(16, 18, '스피카토 — 활을 현 위에서 공처럼 튀긴다', { fs: 10.5, c: A, w: 700 });
    s += Ln(30, 110, 330, 110, { c: '#6f6552', w: 2, cls: 'il-string' });
    s += Pth('M 55 60 Q 95 30 135 60 Q 175 90 215 60 Q 255 30 295 60', { s: MID, w: 2, dash: '4 4' });
    s += Rc(70, 40, 150, 12, { rx: 6, f: A, cls: 'il-bounce' });
    s += T(84, 38, '활 중간(무게중심)에서 손목으로', { fs: 9.5, c: A, w: 700 });
    s += T(180, 138, '♩=80 8분음표 8개 · 오른팔 힘 빼기 · 접점은 중간', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 148', '스피카토 — 활이 튀는 짧은 소리', s);
  };

  F.bouncing = function () {
    var s = T(16, 18, '바운싱 보잉 — 활이 현 위에서 공처럼 튀어 오른다', { fs: 10.5, c: A, w: 700 });
    s += Ln(30, 100, 330, 100, { c: '#6f6552', w: 2.4, cls: 'il-string' });
    for (var i = 0; i < 5; i++) {
      var x = 50 + i * 62;
      s += Pth('M ' + (x - 20) + ' 100 Q ' + x + ' 42 ' + (x + 20) + ' 100', { s: MID, w: 2, dash: '4 4' });
      s += Rc(x - 10, 66, 20, 6, { rx: 3, f: A, cls: 'il-bounce', st: 'animation-delay:' + (i * 0.12) + 's' });
    }
    s += T(180, 130, '첼로 활은 무거워 높이 튀지 않게 · 손목의 탄성만 사용', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 140', '바운싱 보잉 — 활의 탄성으로 튀기', s);
  };

  F.scale = function () {
    var s = T(16, 18, '스케일 — 손가락 간격(온음-온음-반음)을 소리로 확인', { fs: 10.5, c: A, w: 700 });
    var pat = ['온음', '온음', '반음', '온음', '온음', '온음', '반음'];
    var names = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
    for (var i = 0; i < 8; i++) {
      var x = 34 + i * 41;
      s += Rc(x, 62, 34, 34, { rx: 6, f: i === 7 ? A2 : '#fff', s: LN, w: 1.4 });
      s += T(x + 17, 84, names[i], { fs: 12, c: A, w: 800, a: 'middle' });
      if (i < 7) s += T(x + 37, 54, pat[i] === '반음' ? '½' : '1', { fs: 9.5, c: pat[i] === '반음' ? WARN : MUT, w: 700, a: 'middle' });
    }
    s += T(180, 122, '♩=72 8분음표로 상행·하행 · 틀리면 ♩=66으로 낮춰요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 132', '스케일 — 온음과 반음 간격', s);
  };

  F.highpos = function () {
    var s = T(16, 18, '4~5포지션과 고음역 — 손 전체를 지판 위쪽으로 옮긴다', { fs: 10.5, c: A, w: 700 });
    s += fb(30, 60, 300, 30);
    [1, 2, 3, 4, 5].forEach(function (p) {
      var x = 50 + (p - 1) * 58;
      s += Ln(x, 56, x, 94, { c: p >= 4 ? WARN : LN, w: p >= 4 ? 2.2 : 1.4, dash: p >= 4 ? '' : '3 3' });
      s += T(x, 112, p + '포지션', { fs: 9, c: p >= 4 ? WARN : MUT, w: p >= 4 ? 700 : 400, a: 'middle' });
    });
    s += Rc(210, 66, 26, 18, { rx: 6, f: WARN, cls: 'il-shift' });
    s += T(180, 138, '활 접점은 조금 더 지판 쪽으로 · 고음은 5분마다 낮은 개방현으로 쉬기', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 148', '4~5포지션과 고음역', s);
  };

  F.doublestop = function () {
    var s = T(16, 18, '더블 스톱 — 두 현을 동시에 정확한 음정으로', { fs: 10.5, c: A, w: 700 });
    s += Ln(40, 66, 300, 66, { c: '#6f6552', w: 2.2, cls: 'il-string' });
    s += Ln(40, 100, 300, 100, { c: '#6f6552', w: 2.2, cls: 'il-string' });
    s += Pth('M 76 50 q 6 10 0 20 q 6 10 0 20 q 6 10 0 20', { s: SKIN, w: 12, cap: true });
    s += T(56, 48, '한 손가락으로 두 현', { fs: 9.5, c: A, w: 700 });
    s += Pth('M 200 58 Q 220 48 240 66 Q 260 84 280 66', { s: A, w: 2, cls: 'il-vibwave' });
    s += Pth('M 200 92 Q 220 102 240 84 Q 260 66 280 84', { s: SKY, w: 2, cls: 'il-vibwave' });
    s += T(180, 134, '두 음이 정확히 맞으면 맥놀이 없이 깨끗한 소리가 돼요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 144', '더블 스톱 — 두 현을 동시에', s);
  };

  F.harmonics = function () {
    var s = T(16, 18, '하모닉스 — 손가락을 현에 가볍게 대어 배음만 울린다', { fs: 10.5, c: A, w: 700 });
    s += Ln(40, 84, 320, 84, { c: '#6f6552', w: 2.4 });
    [['0', 40], ['½ (가운데)', 180], ['1', 320]].forEach(function (q) {
      s += Ln(q[1], 70, q[1], 98, { c: LN, w: 1.4, dash: '3 3' });
      s += T(q[1], 112, q[0], { fs: 9, c: MUT, a: 'middle' });
    });
    s += Ci(180, 78, 8, { f: 'none', s: MID, w: 2, cls: 'il-pulse' });
    s += T(180, 50, '가운데(½)를 가볍게 대면 → 옥타브 위 맑은 소리', { fs: 9.5, c: MID, w: 700, a: 'middle' });
    s += T(180, 136, '자연 하모닉스(개방현) · 인공 하모닉스(1번+a4번 4도 위) — 힘 빼고 가볍게', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 146', '하모닉스 — 배음만 울리는 맑은 소리', s);
  };

  F.colle = function () {
    var s = T(16, 18, '활의 시작과 끝 — 콜레 · 마르텔레 · 스피카토 · 피치카토', { fs: 10.5, c: A, w: 700 });
    var cols = [['콜레', '던졌다 바로 뗌', A], ['마르텔레', '눌러 단단하게 시작·멈춤', WARN], ['스피카토', '튀겨 짧게', okc], ['피치카토', '손가락으로 뜯기', MID]];
    cols.forEach(function (c, i) {
      var x = 20 + i * 84;
      s += Rc(x, 40, 76, 50, { rx: 8, f: i === 1 ? '#fff5ec' : A2, s: c[2], w: 1.2 });
      s += T(x + 38, 60, c[0], { fs: 10.5, c: c[2], w: 800, a: 'middle' });
      s += T(x + 38, 76, c[1], { fs: 8, c: MUT, a: 'middle' });
    });
    s += T(180, 118, '같은 음을 네 가지로 켜 보며 소리 차이를 귀로 확인해요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 128', '콜레·마르텔레·스피카토·피치카토', s);
  };
  F.martele = F.colle;
  F.pizz = function () {
    var s = T(16, 18, '피치카토 — 활 대신 오른손 손가락으로 현을 뜯는다', { fs: 10.5, c: A, w: 700 });
    s += Ln(40, 78, 320, 78, { c: '#6f6552', w: 2.4 });
    s += Pth('M 150 78 Q 170 62 190 78', { s: A, w: 2, cls: 'il-vibwave' });
    s += Pth('M 150 40 Q 168 56 166 76', { s: SKIN, w: 11, cap: true });
    s += Ci(166, 78, 6, { f: SKIN, s: SKINL, w: 1.4 });
    s += arrow(182, 50, 202, 44, MID, { w: 1.8 });
    s += T(208, 46, '당겼다 놓기', { fs: 9.5, c: MID, w: 700 });
    s += T(180, 122, '몸통에 손가락을 대면 울림이 커져요(첼로) · 활이 같이 울리지 않게', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 132', '피치카토 — 손가락으로 현 뜯기', s);
  };

  F.slur = function () {
    var s = T(16, 18, '슬러·레가토 — 한 활로 여러 음을 끊지 않고 이어 켜기', { fs: 10.5, c: A, w: 700 });
    s += staff(48, 24, 336);
    [58, 60, 62, 64].forEach(function (x, i) { s += Ci(x, 68 - i * 4, 5, { f: INK }); s += Ln(x + 4, 68 - i * 4, x + 4, 44 - i * 4, { c: INK, w: 1.4 }); });
    s += Pth('M 52 40 Q 100 24 140 40', { s: A, w: 2.4 });
    s += arrow(170, 60, 250, 60, A, { w: 2, cls: 'il-bow' });
    s += T(260, 64, '한 활 = 한 슬러', { fs: 9.5, c: A, w: 700 });
    s += T(180, 118, '활을 멈추지 않고 왼손 손가락만 바꿔요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 130', '슬러·레가토 — 한 활로 이어 켜기', s);
  };

  F.tuning = function () {
    var s = T(16, 18, '조율 — A4=440Hz 기준으로 네 개방현을 5도씩 맞춘다', { fs: 10.5, c: A, w: 700 });
    s += Pth('M 40 120 A 120 120 0 0 1 280 120', { s: LN, w: 11, cap: true });
    s += Pth('M 100 62 A 120 120 0 0 1 220 62', { s: '#a8d5c4', w: 11, cap: true });
    s += Ln(160, 120, 190, 64, { c: okc, w: 3, cap: 'round', cls: 'il-tuneneedle' });
    s += Ci(160, 120, 6, { f: INK });
    s += T(160, 146, '0센트', { fs: 10, c: okc, w: 700, a: 'middle' });
    (AP.strings || []).forEach(function (x, i) {
      s += Rc(300, 30 + i * 28, 50, 22, { rx: 5, f: A2, s: A, w: 1 });
      s += T(325, 45 + i * 28, x.l + '', { fs: 10, c: A, w: 700, a: 'middle' });
    });
    s += T(180, 176, '±4센트 초록 불빛이 0.75초 유지되면 그 현은 맞은 것', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 188', '조율 — A4=440Hz와 개방현 4현', s);
  };

  F.thumbpos = function () {
    var s = T(16, 18, '엄지 포지션 — 엄지를 지판 위에 올려 높은 음역을 잡는다', { fs: 10.5, c: A, w: 700 });
    s += fb(30, 66, 300, 34);
    s += Pth('M 120 66 q 10 -18 20 0 l 0 14', { s: SKIN, w: 12, cap: true });
    [['1', 154], ['2', 186], ['3', 218]].forEach(function (f) {
      s += Pth('M' + f[1] + ' 44 Q' + (f[1] + 4) + ' 56 ' + f[1] + ' 66', { s: SKIN, w: 11, cap: true });
      s += T(f[1], 38, f[0], { fs: 10, c: A, w: 800, a: 'middle' });
    });
    s += T(128, 108, '엄지(지판 위)', { fs: 9.5, c: A, w: 700 });
    s += T(184, 108, '1·2·3번', { fs: 9.5, c: A, w: 700 });
    s += T(180, 136, '엄지+3번으로 옥타브 — 튜너로 음정을 확인하며 5분씩만', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 146', '엄지 포지션 — 지판 위의 엄지', s);
  };

  F.phrasing = function () {
    var s = T(16, 18, '프레이징 — 2~4마디를 한 문장으로 말하기', { fs: 10.5, c: A, w: 700 });
    s += staff(86, 24, 336);
    [40, 62, 84, 108, 132, 156, 180, 206, 230, 254, 278, 302].forEach(function (x, i) {
      var y = 94 - Math.round(18 * Math.sin(i / 11 * Math.PI));
      s += Ci(x, y, 4.4, { f: INK });
    });
    s += Pth('M 32 52 Q 168 12 308 52', { s: A, w: 2.2, cap: true });
    s += arrow(120, 126, 220, 126, MID, { w: 2 });
    s += T(230, 130, '정점으로 갈수록 크게(크레센도)', { fs: 9.5, c: MID, w: 700 });
    s += T(180, 160, '마지막 음은 활을 끝까지 써서 여운을 남겨요', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 172', '프레이징 — 음악의 한 문장', s);
  };

  /* ================= 용어별 재사용 ================= */
  F.position = F.position;

  var LV = {};

  /* ================= 등록 ================= */
  var G = {};
  var GMAP = {"가온음자리표(Alto clef)": "altoclef", "C현(C string)": "cstring", "활(Bow)": "bow", "활털(Bow hair)": "bowhair", "브릿지(Bridge)": "bridge", "지판(Fingerboard)": "fingerboard", "포지션(Position)": "position", "시오(Shifting)": "shift", "비브라토(Vibrato)": "vibrato", "스피카토(Spiccato)": "spiccato", "아르페지오(Arpeggio)": "crossing", "스트링 크로싱(String crossing)": "crossing", "더블 스톱(Double stop)": "doublestop", "하모닉스(Harmonics)": "harmonics", "피치카토(Pizzicato)": "pizz", "콜레(Collé)": "colle", "마르텔레(Martelé)": "martele", "조율(Tuning)": "tuning"};
  Object.keys(GMAP).forEach(function (term) { G[term] = F[GMAP[term]] || null; });

  var REG = {
    basic: { '이 악기의 기본': F.structure, '연습을 오래 하는 법': F.practice },
    gloss: G,
    level: {},
    scale: { '스케일 연습 방법': F.scale }
  };
  var LMAP = {"가온음자리표 읽기 — 가운데 줄이 도(C4)": "altoclef", "바른 자세와 비올라 잡기 — 큰 몸통 다루기": "posture", "활 잡기 — 긴 활의 무게를 배분하기": "bowhold", "C현 소리 — 깊은 보잉의 기본": "cstring", "롱톤과 활 나누기 — 전활·반활": "longtone", "시오 — 1포지션에서 3포지션으로": "shift", "비브라토 — 넓고 깊은 손목 비브라토": "vibrato", "아르페지오와 스트링 크로싱 — 넓은 현 간격 넘기": "crossing", "스피카토 — 튀는 활": "spiccato", "스케일과 조성 — C·G·D장조": "scale", "3포지션 확장과 고음역": "highpos", "더블 스톱과 코드": "doublestop", "자연 하모닉스와 인공 하모닉스": "harmonics", "콜레·마르텔레·피치카토": "colle", "프레이징과 보잉 표현 — 크레센도·디미누엘": "phrasing"};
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
