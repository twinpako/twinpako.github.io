/* 단소 홈티처 1.0.0 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
   window.FLILLUS.get(kind, key): kind = 'basic' | 'gloss' | 'level' | 'scale' */
(function () {
  'use strict';
  var A = '#1f6f5c', A2 = '#e8f2ee', INK = '#1d1d1b', MUT = '#6b6a65', LN = '#cfc9bc',
      WARN = '#c2552d', OK = '#2e7d4f', MID = '#c9962b', SKY = '#2b6fd6', SKY2 = '#dbe8fb',
      SKIN = '#f2ddc4', RED = '#c8574b', LIP = '#e8b4b4',
      BAMBOO = '#d7e6b8', BAMBOOD = '#8aa65a', BAMBOOB = '#5e7a36', PAPER = '#ffffff', MUSIC = '#3b3a35';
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
  function wrap(vb, label, body) {
    return '<div class="illus"><svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc(label) + '" style="width:100%;height:auto">' + body + '</svg><div class="illus-cap">그림 · ' + esc(label) + '</div></div>';
  }
  function hole(cx, cy, r, st, o) {
    o = o || {};
    var s = '';
    if (st === 'down') s += Ci(cx, cy, r, { f: o.dc || A, s: o.ds || '#175c4c', w: 1.9 });
    else if (st === 'half') {
      s += Ci(cx, cy, r, { f: '#ffffff', s: '#175c4c', w: 1.9 });
      s += Pth('M' + cx + ' ' + (cy - r) + ' A ' + r + ' ' + r + ' 0 0 0 ' + cx + ' ' + (cy + r) + ' Z', { f: o.dc || A });
      s += Ci(cx, cy, r, { f: 'none', s: '#175c4c', w: 1.9 });
    } else s += Ci(cx, cy, r, { f: '#ffffff', s: o.ds || BAMBOOB, w: 1.9 });
    if (o.label) s += T(cx, cy + r + 12, o.label, { fs: o.fs || 9.5, c: o.lc || MUT, a: 'middle', w: 700 });
    return s;
  }
  function dotRow(x0, dx, y, r, states, labels, o) {
    var s = '';
    for (var i = 0; i < states.length; i++) {
      s += hole(x0 + i * dx, y, r, states[i], { label: labels ? labels[i] : null, fs: (o && o.fs) || 9.5 });
    }
    return s;
  }
  function sine(x0, x1, y, amp, cycles, o) {
    o = o || {};
    var N = 44, d = '', i, x, yy;
    for (i = 0; i <= N; i++) {
      x = x0 + (x1 - x0) * i / N;
      yy = y - Math.sin(2 * Math.PI * cycles * i / N) * amp;
      d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + yy.toFixed(1);
    }
    return Pth(d, { s: o.c || A, w: o.w || 2.6, cap: true, dash: o.dash, cls: o.cls, st: o.st });
  }
  function glide(x0, x1, y0, y1, amp, o) {
    o = o || {};
    var N = 36, d = '', i, t, x, yy;
    for (i = 0; i <= N; i++) {
      t = i / N; x = x0 + (x1 - x0) * t;
      yy = y0 + (y1 - y0) * (t * t * (3 - 2 * t)) - Math.sin(2 * Math.PI * 4 * t) * amp * (1 - t * 0.4);
      d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + yy.toFixed(1);
    }
    return Pth(d, { s: o.c || WARN, w: o.w || 2.8, cap: true, dash: o.dash, cls: o.cls, st: o.st });
  }
  function bambooV(x, y0, h, w) {
    var s = Rc(x, y0, w, h, { rx: 6, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Ln(x + 2, y0 + h * 0.34, x + w - 2, y0 + h * 0.34, { c: BAMBOOD, w: 1.6 });
    s += Ln(x + 2, y0 + h * 0.70, x + w - 2, y0 + h * 0.70, { c: BAMBOOD, w: 1.6 });
    s += Rc(x + 6, y0 + 3, w - 12, h * 0.34 - 6, { rx: 4, f: '#ffffff', s: 'none', st: 'opacity:.16' });
    return s;
  }
  function bambooH(x0, x1, y, h) {
    var s = Rc(x0, y, x1 - x0, h, { rx: 8, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Ln(x0 + (x1 - x0) * 0.36, y + 2, x0 + (x1 - x0) * 0.36, y + h - 2, { c: BAMBOOD, w: 1.5 });
    s += Ln(x0 + (x1 - x0) * 0.72, y + 2, x0 + (x1 - x0) * 0.72, y + h - 2, { c: BAMBOOD, w: 1.5 });
    return s;
  }
  function flowDot(x, y, path, dur, color) {
    return '<circle r="3.2" fill="' + (color || SKY) + '"><animateMotion dur="' + dur + 's" repeatCount="indefinite" path="' + path + '"/></circle>';
  }
  var F = {};

  /* ===== 공용 대형 삽화 ===== */

  /* 취구 공기 각도 (단소·대금 공용, 악기 이름만 다름) ===== */
  F.embouchure = function (nm) {
    var s = '';
    s += T(14, 18, '취구 공기 각도 — 아랫입술은 5/6 지점에, 45°, 반은 안·반은 밖으로', { fs: 10, c: A, w: 700 });
    /* 관(가로 단면) */
    s += Rc(158, 88, 184, 46, { rx: 8, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Ln(238, 90, 238, 132, { c: BAMBOOD, w: 1.4 });
    /* 취구 노치(U 홈) */
    s += Pth('M158 88 L158 98 Q168 112 186 104 L190 88 Z', { f: '#ffffff', s: BAMBOOB, w: 1.6 });
    s += T(172, 152, '취구(吹口)', { fs: 10, c: A, w: 700, a: 'middle' });
    /* 윗입술 / 아랫입술 */
    s += Pth('M 18 54 C 72 56 116 68 146 80 C 154 84 160 88 164 92 L 150 100 C 112 94 72 88 18 88 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    s += Pth('M 18 164 C 78 162 120 148 148 134 C 156 130 163 124 168 118 L 164 108 C 138 114 104 122 66 130 C 44 134 28 136 18 138 Z', { f: LIP, s: '#b56a6a', w: 1.8 });
    s += T(24, 46, '윗입술', { fs: 10, c: '#a04a4a', w: 700 });
    s += T(24, 182, '아랫입술 · 취구 5/6 지점', { fs: 10, c: '#a04a4a', w: 700 });
    /* 45° 몸 기준선 */
    s += Ln(108, 168, 108, 100, { c: MUT, w: 1.2, dash: '3 3' });
    s += Pth('M108 118 A 22 22 0 0 1 124 102', { s: WARN, w: 2 });
    s += T(86, 116, '45°', { fs: 11, c: WARN, w: 700 });
    /* 공기 흐름 */
    s += arrow(100, 114, 156, 114, SKY, { w: 2.4 });
    s += Pth('M162 114 Q 220 120 330 114', { s: SKY, w: 2.4, dash: '5 4', cls: 'il-flow' });
    s += Pth('M162 112 Q 130 96 112 72', { s: '#7aa7d9', w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += flowDot(100, 114, 'M100 114 L162 114 Q220 120 320 114', 1.8, SKY);
    s += flowDot(100, 114, 'M120 114 Q140 100 114 74', 2.2, '#7aa7d9');
    s += Rc(14, 178, 332, 30, { rx: 8, f: A2 });
    s += T(24, 197, '김의 반은 관 안으로 · 반은 밖으로 (취구 모서리에서 갈라져요)', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 214', '취구 공기 각도 — 아랫입술 5/6 지점, 45°, 반은 안·반은 밖으로', s);
  };

  /* 정간보 읽기 ===== */
  F.jeonggan = function (nm) {
    var s = '';
    s += T(14, 18, '정간보 — 한 칸(井)이 한 박 · 위→아래, 오른쪽→왼쪽으로 읽어요', { fs: 10, c: A, w: 700 });
    var rows = [
      ['중', '임', '무', '황'],
      ['태', '황', '무', '임'],
      ['중', '', '중', '']
    ];
    var x0 = 58, cw = 54, ch = 32, y0 = 36;
    for (var r = 0; r < 3; r++) {
      var y = y0 + r * (ch + 6);
      for (var c = 0; c < 4; c++) {
        var x = x0 + c * cw;
        var on = rows[r][c] !== '';
        s += Rc(x, y, cw, ch, { f: on ? '#fffdf4' : '#f4f1ea', s: '#b9b2a0', w: 1.4, cls: on ? 'il-jgbeat' : '', st: on ? 'animation-delay:' + (0.28 * (r * 4 + c)).toFixed(2) + 's' : '' });
        if (on) s += T(x + cw / 2, y + 22, rows[r][c], { fs: 15, c: INK, a: 'middle', w: 700 });
        else s += T(x + cw / 2, y + 21, '·', { fs: 15, c: '#b4ad9c', a: 'middle' });
      }
    }
    /* 대강(굵은 세로줄) */
    s += Ln(x0 + cw * 2, y0 - 3, x0 + cw * 2, y0 + 3 * ch + 12 + 3, { c: INK, w: 3 });
    /* 읽는 방향 */
    s += arrow(300, y0 + 4, 300, y0 + ch + 14, A, { w: 2 });
    s += T(316, y0 + 14, '①', { fs: 12, c: A, w: 700 });
    s += T(330, y0 + 34, '아래로', { fs: 9.5, c: MUT, a: 'middle' });
    s += arrow(300, 162, 252, 162, A, { w: 2 });
    s += T(252, 178, '② 오른쪽 → 왼쪽', { fs: 9.5, c: MUT });
    s += Rc(14, 152, 206, 36, { rx: 8, f: A2 });
    s += T(24, 167, '1정 = ♩ 한 박', { fs: 10.5, c: A, w: 700 });
    s += T(24, 181, '굵은 세로줄 = 대강(한 장단 · 세마치 3박·굿거리 4박)', { fs: 9.5, c: MUT });
    s += T(x0 + 4, 200, nm === 'daegeum' ? '대금 정간보: 전폐음을 㑣(탁임)으로 두고 십이율명으로 적어요' : '단소 정간보: 칸 안 율명이 음높이와 길이를 함께 나타내요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 212', '정간보 읽기 — 한 칸이 한 박, 위에서 아래로 오른쪽에서 왼쪽으로', s);
  };

  /* 12율 ===== */
  F.yulmyeong = function (nm) {
    var s = '';
    s += T(14, 18, '12율 — 황종(황)=E♭ · ' + (nm === 'daegeum' ? '대금은 황·태·중·임·남·무를 주로 써요' : '단소는 중·임·무·황·태 다섯 음을 주로 써요'), { fs: 10, c: A, w: 700 });
    var row1 = [['황', 'E♭', 1], ['대', 'E', 0], ['태', 'F', 1], ['협', 'G♭', 0], ['고', 'G', 0], ['중', 'A♭', 1]];
    var row2 = [['유', 'A', 0], ['임', 'B♭', 1], ['이', 'B', 0], ['남', 'C', 1], ['무', 'D♭', 1], ['응', 'D', 0]];
    var i, x, y, c;
    for (i = 0; i < 6; i++) {
      x = 14 + i * 56; y = 34;
      c = row1[i];
      s += Rc(x, y, 50, 44, { rx: 9, f: c[2] ? A2 : '#ffffff', s: c[2] ? A : LN, w: c[2] ? 1.8 : 1.2, cls: c[2] ? 'il-jgbeat' : '', st: c[2] ? 'animation-delay:' + (0.18 * i).toFixed(2) + 's' : '' });
      s += T(x + 25, y + 22, c[0], { fs: 16, c: c[2] ? A : MUT, a: 'middle', w: 700 });
      s += T(x + 25, y + 38, c[1], { fs: 10, c: MUT, a: 'middle' });
    }
    for (i = 0; i < 6; i++) {
      x = 14 + i * 56; y = 84;
      c = row2[i];
      s += Rc(x, y, 50, 44, { rx: 9, f: c[2] ? A2 : '#ffffff', s: c[2] ? A : LN, w: c[2] ? 1.8 : 1.2, cls: c[2] ? 'il-jgbeat' : '', st: c[2] ? 'animation-delay:' + (0.18 * (i + 6)).toFixed(2) + 's' : '' });
      s += T(x + 25, y + 22, c[0], { fs: 16, c: c[2] ? A : MUT, a: 'middle', w: 700 });
      s += T(x + 25, y + 38, c[1], { fs: 10, c: MUT, a: 'middle' });
    }
    s += Rc(14, 138, 332, 28, { rx: 8, f: '#fff6e6' });
    s += T(24, 156, '한 옥타브 위(청성) = 삼수변 潢·汰·淋 · 한 옥타브 아래(탁성) = 사람인변 㑣(탁임)', { fs: 9.5, c: WARN, w: 700 });
    s += Rc(14, 172, 332, 34, { rx: 8, f: '#f7f5f0' });
    s += T(24, 186, '황종은 피아노의 E♭에 가까워요 · A4=440Hz 기준 E♭4 ≈ 311Hz', { fs: 9.5, c: MUT });
    s += T(24, 200, '전통 음정은 평균율과 조금 달라요 — 서양 음명은 ‘가까운 음’으로 보세요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 212', '12율 율명 — 황종=E♭, 청성은 삼수변, 탁성은 사람인변', s);
  };

  /* 연습을 오래 하는 법 ===== */
  F.practice = function () {
    var s = '';
    s += T(14, 18, '연습은 짧게 자주 — 20분이 2시간보다 낫습니다', { fs: 10, c: A, w: 700 });
    s += Ci(60, 96, 40, { f: '#ffffff', s: A, w: 2.4 });
    s += Ci(60, 96, 3.4, { f: INK });
    s += Ln(60, 96, 60, 68, { c: INK, w: 3, cap: 'round', cls: 'il-tuneneedle', st: 'transform-origin:60px 96px;animation:il-tuneneedle 3.5s ease-in-out infinite' });
    s += Ln(60, 96, 82, 106, { c: WARN, w: 3, cap: 'round' });
    s += T(60, 150, '매일 같은 시간', { fs: 10, c: MUT, a: 'middle', w: 700 });
    var blocks = ['① 롱톤', '② 4마디만', '③ 60% 속도', '④ 정리 1분'];
    for (var i = 0; i < 4; i++) {
      var x = 122 + (i % 2) * 112, y = 44 + Math.floor(i / 2) * 46;
      s += Rc(x, y, 104, 38, { rx: 8, f: i === 1 ? '#fff2e4' : '#ffffff', s: i === 1 ? WARN : LN, w: 1.4, cls: i === 1 ? 'il-jgbeat' : '' });
      s += T(x + 52, y + 24, blocks[i], { fs: 10.5, c: i === 1 ? WARN : INK, a: 'middle', w: 700 });
    }
    s += Rc(122, 146, 216, 36, { rx: 8, f: A2 });
    s += T(132, 162, '튜너로 기준음 확인 → 연습 → 1분 롱톤으로 정리', { fs: 9.5, c: A, w: 700 });
    s += T(132, 176, '입술이 아프면 멈추고 거울로 자세·각도 점검', { fs: 9.5, c: MUT });
    return wrap('0 0 360 190', '연습을 오래 하는 법 — 짧게 자주, 어려운 부분 4마디 반복', s);
  };

  /* 스케일 연습 방법 ===== */
  F.scalePractice = function () {
    var s = '';
    s += T(14, 18, '계단처럼 한 음씩 — 틀리면 10% 느리게', { fs: 10, c: A, w: 700 });
    var notes = ['중', '임', '무', '황', '태'];
    for (var i = 0; i < 5; i++) {
      var x = 30 + i * 60, y = 140 - i * 20;
      s += Rc(x, y, 50, 30, { rx: 8, f: i === 4 ? A2 : '#ffffff', s: A, w: 1.5, cls: 'il-jgbeat', st: 'animation-delay:' + (0.2 * i).toFixed(2) + 's' });
      s += T(x + 25, y + 20, notes[i], { fs: 14, c: A, a: 'middle', w: 700 });
      if (i < 4) s += arrow(x + 50, y + 15, x + 60, y - 5, MUT, { w: 1.6, hl: 5 });
    }
    s += Rc(14, 158, 332, 30, { rx: 8, f: '#f7f5f0' });
    s += T(24, 177, '♩=60 상행 → 하행 → 아르페지오(1-3-5-8) → 익숙해지면 72 · 84', { fs: 10, c: MUT });
    return wrap('0 0 340 200', '스케일 연습 — 5음 계단을 60에서 10%씩 올리기', s);
  };

  /* 장식음 ===== */
  F.jangSik = function () {
    var s = '';
    s += T(14, 18, '장식음 — 앞치는 소리(본음 앞) · 뒤넘는 소리(본음 뒤)', { fs: 10, c: A, w: 700 });
    var xs = [78, 144, 210, 276];
    var names = ['앞치는 소리', '본음', '뒤넘는 소리', '본음'];
    for (var i = 0; i < 4; i++) {
      s += Ci(xs[i], 92, i === 0 || i === 2 ? 7 : 12, { f: i === 1 || i === 3 ? A : '#ffffff', s: A, w: 2 });
      s += T(xs[i], 126, names[i], { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    }
    s += Ci(58, 74, 4.5, { f: WARN });
    s += Ci(40, 64, 4, { f: WARN, cls: 'il-pulse' });
    s += Ci(296, 110, 4.5, { f: WARN });
    s += Ci(314, 124, 4, { f: WARN, cls: 'il-pulse' });
    s += arrow(24, 92, 64, 92, A, { w: 2 });
    s += arrow(338, 92, 292, 92, A, { w: 2 });
    s += '<circle r="4" fill="' + WARN + '"><animateMotion dur="2.6s" repeatCount="indefinite" path="M40 92 L78 92 L144 92 L210 92 L276 92 L320 92"/></circle>';
    s += Rc(14, 142, 332, 40, { rx: 8, f: A2 });
    s += T(24, 158, '앞치는 소리: (윗음·아랫음) → 본음   ·   뒤넘는 소리: 본음 → (아랫음)', { fs: 9.5, c: A, w: 700 });
    s += T(24, 173, '장식음은 아주 짧게 — 본음의 박을 빼앗지 않아요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 194', '장식음 — 앞치는 소리와 뒤넘는 소리', s);
  };

  /* ===== 단소 전용 ===== */

  F.basic = F.dansoBody = function () {
    var s = '';
    s += T(14, 18, '단소 구조 — 취구 · 뒤 1공 · 앞 4공 (황죽 40cm 안팎)', { fs: 10, c: A, w: 700 });
    s += bambooV(118, 26, 176, 40);
    /* 취구 */
    s += Pth('M128 26 Q128 40 138 40 Q148 40 148 26', { s: BAMBOOB, w: 2.2, f: '#ffffff' });
    s += T(16, 40, '취구', { fs: 10.5, c: A, w: 700 });
    s += T(16, 54, '(45°로 붑니다)', { fs: 9, c: MUT });
    s += Ln(72, 36, 126, 34, { c: A, w: 1.1, dash: '3 3' });
    /* 1공(뒤) */
    s += Ci(208, 66, 8, { f: '#ffffff', s: A, w: 1.8, st: 'stroke-dasharray:3 2' });
    s += T(222, 63, '1공(뒤)', { fs: 10, c: A, w: 700 });
    s += T(222, 77, '왼손 엄지', { fs: 9, c: MUT });
    s += Ln(158, 66, 198, 66, { c: A, w: 1.1, dash: '3 3' });
    /* 앞 2~5공 */
    var ys = [94, 122, 150, 178], lbl = ['2공 — 왼손 검지', '3공 — 왼손 중지', '4공 — 오른손 중지', '5공 — 오른손 약지'];
    for (var i = 0; i < 4; i++) {
      s += hole(138, ys[i], 7.5, i === 1 ? 'half' : 'up', {});
      s += Ln(146, ys[i], 190, ys[i], { c: LN, w: 1 });
      s += T(194, ys[i] + 4, lbl[i], { fs: 9.5, c: i === 1 ? WARN : INK, w: 700 });
    }
    s += T(194, 136, '↑ 3공은 반공(반만 막기)', { fs: 8.5, c: WARN });
    /* 왼손·오른손 묶음 */
    s += Ln(24, 74, 24, 148, { c: LN, w: 2 });
    s += T(32, 106, '왼손', { fs: 10, c: MUT, w: 700 });
    s += T(32, 148, '오른손', { fs: 10, c: MUT, w: 700 });
    /* 아래 요약 */
    s += Rc(14, 212, 160, 26, { rx: 8, f: A2 });
    s += T(24, 229, '음역 중(A♭4) ~ 중청중(A♭6)', { fs: 9.5, c: A, w: 700 });
    s += Rc(184, 212, 162, 44, { rx: 8, f: '#fff6e6' });
    s += T(194, 229, '평취: 중~태 (보통 김)', { fs: 9.5, c: WARN, w: 700 });
    s += T(194, 246, '역취: 청중~중청중 (센 김)', { fs: 9.5, c: WARN, w: 700 });
    return wrap('0 0 360 264', '단소 구조 — 취구, 뒤 1공, 앞 2~5공', s);
  };

  F.firstSound = function () {
    var s = '';
    s += T(14, 18, '첫 소리 — 입술은 “一”이 아니라 “二”자, 김이 반은 안·반은 밖으로', { fs: 10, c: A, w: 700 });
    /* 입술 모양 */
    s += Rc(20, 40, 140, 84, { rx: 10, f: '#fff6f6', s: '#e3b6b6', w: 1.4 });
    s += Pth('M40 76 Q80 66 120 76 Q80 86 40 76 Z', { f: '#ffffff', s: RED, w: 2 });
    s += T(90, 58, '양 입술을 좌우로 팽팽히', { fs: 9.5, c: RED, a: 'middle', w: 700 });
    s += T(90, 106, '가운데만 살짝 열기', { fs: 9.5, c: MUT, a: 'middle' });
    /* 취구 단면 */
    s += Rc(190, 52, 150, 44, { rx: 8, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Pth('M190 52 L190 62 Q200 76 218 68 L222 52 Z', { f: '#ffffff', s: BAMBOOB, w: 1.6 });
    s += T(264, 42, '취구 5/6에 아랫입술', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += arrow(150, 74, 194, 74, SKY, { w: 2.2 });
    s += flowDot(150, 74, 'M150 74 L196 74 Q260 80 336 76', 1.7, SKY);
    s += T(14, 136, '“휘”하는 기분으로 — “후”·“투”는 바람소리만 커져요', { fs: 9.5, c: MUT });
    s += Rc(14, 146, 332, 40, { rx: 8, f: A2 });
    s += T(24, 162, '① 거울로 입술 모양  ② 아랫입술 5/6  ③ 몸과 악기 45°  ④ 개방음 태(汰) 8박', { fs: 9.5, c: A, w: 700 });
    s += T(24, 178, '소리만 나면 반은 된 것 — 태(汰)부터 황→무→임→중 순서로 내려와요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 196', '첫 소리 — 입술 모양과 취구에 대는 위치', s);
  };

  F.breathPosture = function () {
    var s = '';
    s += T(14, 18, '호흡과 자세 — 앉아서 편하게, 몸과 악기는 45°', { fs: 10, c: A, w: 700 });
    /* 앉은 사람 */
    s += Ci(70, 54, 16, { f: SKIN, s: '#b99a78', w: 1.6 });
    s += Pth('M52 74 Q70 66 90 74 L98 124 L46 124 Z', { f: '#dbe8fb', s: '#8aa9d6', w: 1.6 });
    s += El(70, 100, 16, 12, { f: '#f7c6c6', s: '#d98f8f', w: 1.4, cls: 'il-breathe' });
    s += T(70, 104, '배', { fs: 9, c: RED, a: 'middle', w: 700 });
    s += Rc(40, 124, 70, 12, { rx: 5, f: '#b0c6e8' });
    /* 45° 단소 */
    s += '<g transform="rotate(-45 108 92)">' + bambooV(100, 40, 96, 16) + '</g>';
    s += Ln(96, 128, 128, 72, { c: WARN, w: 1.2, dash: '3 3' });
    s += T(128, 60, '45°', { fs: 10.5, c: WARN, w: 700 });
    /* 4-4-8 막대 */
    var bx = 176;
    s += Rc(bx, 42, 78, 24, { rx: 6, f: SKY2 }); s += T(bx + 39, 58, '들이쉬기 4', { fs: 9.5, c: SKY, a: 'middle', w: 700 });
    s += Rc(bx + 84, 42, 52, 24, { rx: 6, f: '#fff2e4' }); s += T(bx + 110, 58, '참기 4', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    s += Rc(bx, 72, 136, 24, { rx: 6, f: A2 }); s += T(bx + 68, 88, '내보내기 8박 “스—”', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += arrow(bx + 40, 108, bx + 100, 108, SKY, { w: 2, cls: 'il-flow' });
    s += T(bx, 128, '코로 4박 들이쉴 때 배가 앞으로', { fs: 9.5, c: MUT });
    s += T(bx, 142, '어깨는 내리고, 소리 끝까지 옆구리로 받쳐요', { fs: 9.5, c: MUT });
    s += Rc(14, 152, 332, 34, { rx: 8, f: '#f7f5f0' });
    s += T(24, 167, '단소 잡기: 오른손으로 취구 아래를 받치고 왼손은 위쪽 지공을 둥글게 감싸요', { fs: 9.5, c: MUT });
    s += T(24, 180, '복식호흡 4-4-8 세트 5회 → 태(汰)·황(潢) 롱톤 8박', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 194', '호흡과 자세 — 복식호흡 4-4-8, 악기 45도', s);
  };

  F.angleLip = function () {
    var s = '';
    s += T(14, 18, '취구 각도와 입술 — 고개를 살짝 숙이면 낮게, 젖히면 높게', { fs: 10, c: A, w: 700 });
    /* 왼쪽: 숙임 */
    s += Rc(16, 36, 158, 110, { rx: 10, f: '#ffffff', s: LN, w: 1.4 });
    s += '<g transform="rotate(9 96 92)">' + bambooH(56, 156, 80, 24) + '</g>';
    s += arrow(120, 72, 150, 104, SKY, { w: 2 });
    s += T(95, 56, '고개 숙임 (下)', { fs: 10, c: WARN, a: 'middle', w: 700 });
    s += T(95, 136, '음이 낮아져요 ↓', { fs: 10, c: SKY, a: 'middle', w: 700 });
    /* 오른쪽: 젖힘 */
    s += Rc(186, 36, 158, 110, { rx: 10, f: '#ffffff', s: LN, w: 1.4 });
    s += '<g transform="rotate(-9 266 92)">' + bambooH(226, 326, 80, 24) + '</g>';
    s += arrow(236, 104, 262, 70, SKY, { w: 2 });
    s += T(265, 56, '고개 젖힘 (上)', { fs: 10, c: WARN, a: 'middle', w: 700 });
    s += T(265, 136, '음이 높아져요 ↑', { fs: 10, c: SKY, a: 'middle', w: 700 });
    /* 노브 */
    s += Rc(14, 158, 332, 30, { rx: 8, f: A2 });
    s += T(24, 177, '1~2mm만 움직이세요 — 튜너의 센트 눈금을 보며 미세하게', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 198', '취구 각도와 입술 — 고개 숙임은 낮게, 젖힘은 높게', s);
  };

  F.pyeongchwi5 = function () {
    var s = '';
    s += T(14, 18, '평취 5음 — 태(汰)에서 중(仲)으로 내려가기 (5공은 열어 둬요)', { fs: 10, c: A, w: 700 });
    var list = [
      ['중', 'A♭4', ['down', 'down', 'down', 'down', 'up']],
      ['임', 'B♭4', ['down', 'down', 'down', 'up', 'up']],
      ['무', 'D♭5', ['down', 'down', 'up', 'up', 'up']],
      ['황', 'E♭5', ['down', 'up', 'up', 'up', 'up']],
      ['태', 'F5', ['up', 'up', 'up', 'up', 'up']]
    ];
    for (var i = 0; i < 5; i++) {
      var x = 14 + i * 68, y = 34;
      s += Rc(x, y, 62, 104, { rx: 10, f: '#ffffff', s: i === 4 ? A : LN, w: 1.5, cls: 'il-jgbeat', st: 'animation-delay:' + (0.26 * (4 - i)).toFixed(2) + 's' });
      s += T(x + 31, y + 24, list[i][0], { fs: 17, c: A, a: 'middle', w: 700 });
      s += T(x + 31, y + 38, list[i][1], { fs: 9.5, c: MUT, a: 'middle' });
      var st = list[i][2];
      for (var k = 0; k < 5; k++) {
        s += hole(x + 31, y + 52 + k * 10, 3.8, st[k] === 'down' ? 'down' : 'up', {});
        s += T(x + 8, y + 55 + k * 10, (k + 1) + '공', { fs: 7.5, c: MUT });
      }
    }
    s += arrow(44, 154, 314, 154, WARN, { w: 2.2 });
    s += T(180, 170, '처음은 개방음 태(汰) → 황 → 무 → 임 → 중 순서로', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    s += T(180, 186, '3공 반공(남)·5공 반공(고)은 운지법 탭에서 확인', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 198', '평취 5음 운지 — 중·임·무·황·태', s);
  };

  F.yeokchwi = function () {
    var s = '';
    s += T(14, 18, '역취 — 같은 운지, 입술·김만 바꿔 한 옥타브 위로', { fs: 10, c: A, w: 700 });
    /* 왼쪽 평취 */
    s += Rc(16, 36, 158, 110, { rx: 10, f: '#ffffff', s: LN, w: 1.4 });
    s += T(95, 55, '평취 (보통 김)', { fs: 10.5, c: A, a: 'middle', w: 700 });
    s += dotRow(44, 30, 82, 8, ['down', 'down', 'down', 'up', 'up'], ['1', '2', '3', '4', '5'], { fs: 8 });
    s += sine(38, 152, 120, 5, 2.5, { c: A, cls: 'il-flow' });
    s += T(95, 138, '중(仲) A♭4', { fs: 10, c: MUT, a: 'middle', w: 700 });
    /* 오른쪽 역취 */
    s += Rc(186, 36, 158, 110, { rx: 10, f: '#eef7f3', s: A, w: 1.6 });
    s += T(265, 55, '역취 (센 김)', { fs: 10.5, c: A, a: 'middle', w: 700 });
    s += dotRow(214, 30, 82, 8, ['down', 'down', 'down', 'up', 'up'], ['1', '2', '3', '4', '5'], { fs: 8 });
    s += sine(208, 322, 120, 5, 5.5, { c: WARN, cls: 'il-flow' });
    s += T(265, 138, '청중 A♭5', { fs: 10, c: WARN, a: 'middle', w: 700 });
    s += arrow(176, 90, 184, 90, WARN, { w: 2.4 });
    s += Rc(14, 156, 332, 32, { rx: 8, f: A2 });
    s += T(24, 171, '입술 구멍을 조금 좁게 + 배로 살짝 밀기 + 악기를 살짝 세우기', { fs: 9.5, c: A, w: 700 });
    s += T(24, 184, '‘후’가 아니라 ‘휘’ — 힘이 아니라 김이 빨라지는 느낌', { fs: 9.5, c: MUT });
    return wrap('0 0 360 196', '역취 — 같은 운지로 김의 속도를 높여 한 옥타브 위', s);
  };

  F.bangong = function () {
    var s = '';
    s += T(14, 18, '반공(半竅) — 지공의 절반만 막기 · 남은 3공, 고는 5공', { fs: 10, c: A, w: 700 });
    var xs = [70, 180, 290], st = ['down', 'half', 'up'], lb = ['막기 (●)', '반공 (◐)', '열기 (○)'];
    for (var i = 0; i < 3; i++) {
      s += Ci(xs[i], 82, 30, { f: '#ffffff', s: BAMBOOB, w: 2.4 });
      if (st[i] === 'down') s += Ci(xs[i], 82, 30, { f: A, s: '#175c4c', w: 2.4 });
      if (st[i] === 'half') {
        s += Pth('M' + xs[i] + ' 52 A 30 30 0 0 0 ' + xs[i] + ' 112 Z', { f: A });
        s += Ci(xs[i], 82, 30, { f: 'none', s: '#175c4c', w: 2.4 });
      }
      s += T(xs[i], 132, lb[i], { fs: 10, c: i === 1 ? WARN : MUT, a: 'middle', w: 700 });
    }
    s += '<rect x="30" y="46" width="24" height="14" rx="7" fill="' + SKIN + '" stroke="#b99a78" stroke-width="1.4" class="il-slide"/>';
    s += T(180, 162, '남(南·C5): 뒤 1공·앞 2공 막고 3공 반공(또는 1·2·4공 막기)', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += T(180, 178, '고(姑·G5): 1~4공 막고 5공 반공 · 반공은 손가락 살로 절반만', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 192', '반공 — 지공의 절반만 막는 운지', s);
  };

  F.sijimsae = function () {
    var s = '';
    s += T(14, 18, '시김새 — 긴 음을 흔들고(요성) 밀어 올리고(추성) 꺾어 내려요(퇴성)', { fs: 10, c: A, w: 700 });
    s += Ln(24, 54, 336, 54, { c: LN, w: 1, dash: '3 3' });
    s += sine(24, 336, 62, 9, 5, { c: A, cls: 'il-flow', w: 2.8 });
    s += T(24, 44, '요성(농음) — 긴 음을 물결치듯', { fs: 9.5, c: A, w: 700 });
    s += Ln(24, 112, 336, 112, { c: LN, w: 1, dash: '3 3' });
    s += glide(24, 220, 130, 122, 5, { c: WARN, cls: 'il-flow' });
    s += arrow(224, 122, 250, 118, WARN, { w: 2 });
    s += T(24, 102, '추성 — 아래에서 본음으로 밀어 올림', { fs: 9.5, c: WARN, w: 700 });
    s += Ln(24, 160, 336, 160, { c: LN, w: 1, dash: '3 3' });
    s += glide(24, 220, 148, 170, 5, { c: SKY, cls: 'il-flow' });
    s += arrow(224, 170, 250, 174, SKY, { w: 2 });
    s += T(24, 194, '퇴성 — 본음에서 아래로 꺾어 흘림', { fs: 9.5, c: SKY, w: 700 });
    return wrap('0 0 360 210', '시김새 파형 — 요성·추성·퇴성', s);
  };

  F.octaveSwitch = function () {
    var s = '';
    s += T(14, 18, '평취 ↔ 역취 — 손가락은 그대로, 입술·김만 바꿔요', { fs: 10, c: A, w: 700 });
    s += Ln(40, 56, 300, 56, { c: A, w: 2.4 });
    s += Ln(40, 130, 300, 130, { c: WARN, w: 2.4 });
    s += T(292, 44, '청중 A♭5 · 역취', { fs: 9.5, c: WARN, w: 700, a: 'end' });
    s += T(292, 148, '중 A♭4 · 평취', { fs: 9.5, c: A, w: 700, a: 'end' });
    for (var i = 0; i < 5; i++) { s += hole(76 + i * 42, 56, 5, i < 4 ? 'down' : 'up', {}); s += hole(76 + i * 42, 130, 5, i < 4 ? 'down' : 'up', {}); }
    s += arrow(52, 118, 52, 70, A, { w: 2, cls: 'il-flow' });
    s += arrow(64, 70, 64, 118, WARN, { w: 2, cls: 'il-flow' });
    s += '<circle r="4" fill="' + WARN + '" class="il-pulse"><animateMotion dur="2.4s" repeatCount="indefinite" path="M170 130 L170 56"/></circle>';
    s += Rc(14, 156, 332, 30, { rx: 8, f: A2 });
    s += T(24, 175, '경계가 부드러워질 때까지 중↔청중, 임↔청임, 무↔청무 각 5회', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 194', '평취와 역취 옥타브 넘나들기', s);
  };

  F.cheongseong = function () {
    var s = '';
    s += T(14, 18, '청성(역취) 고음 — 청중·청임·청남·청무 (+중청황)', { fs: 10, c: A, w: 700 });
    var names = ['청중 A♭5', '청임 B♭5', '청남 C6', '청무 D♭6', '중청황 E♭6'];
    var sts = [['down', 'down', 'down', 'down', 'up'], ['down', 'down', 'down', 'up', 'up'], ['down', 'down', 'half', 'up', 'up'], ['down', 'down', 'up', 'up', 'up'], ['down', 'up', 'up', 'up', 'up']];
    for (var i = 0; i < 5; i++) {
      var x = 40 + i * 62, y = 158 - i * 21;
      s += Rc(x, y, 58, 28, { rx: 8, f: i === 4 ? '#fff2e4' : '#ffffff', s: i === 4 ? WARN : A, w: 1.5, cls: 'il-jgbeat', st: 'animation-delay:' + (0.2 * i).toFixed(2) + 's' });
      s += T(x + 29, y + 19, names[i], { fs: 10, c: i === 4 ? WARN : A, a: 'middle', w: 700 });
    }
    s += arrow(20, 184, 20, 40, A, { w: 2, dash: '4 3', cls: 'il-flow' });
    s += T(344, 34, '김의 속도', { fs: 9.5, c: MUT, a: 'end' });
    s += T(344, 48, '점점 빠르게 →', { fs: 9.5, c: MUT, a: 'end' });
    s += Rc(14, 200, 332, 30, { rx: 8, f: A2 });
    s += T(24, 219, '고음은 5~10분마다 낮은 음으로 내려와 입술을 풀어요', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 240', '청성 고음 — 청중·청임·청남·청무·중청황', s);
  };

  F.jungcheong = function () {
    var s = '';
    s += T(14, 18, '중청성 — 두 옥타브 위: 중청황·중청태·중청협·중청중', { fs: 10, c: A, w: 700 });
    var list = [['중청황', 'E♭6', ['down', 'up', 'up', 'up', 'up']], ['중청태', 'F6', ['down', 'up', 'down', 'up', 'up']], ['중청협', 'G♭6', ['up', 'down', 'down', 'up', 'up']], ['중청중', 'A♭6', ['down', 'down', 'up', 'down', 'up']]];
    for (var i = 0; i < 4; i++) {
      var x = 14 + i * 84, y = 34;
      s += Rc(x, y, 78, 112, { rx: 10, f: '#ffffff', s: LN, w: 1.4, cls: 'il-jgbeat', st: 'animation-delay:' + (0.24 * i).toFixed(2) + 's' });
      s += T(x + 39, y + 22, list[i][0], { fs: 12.5, c: A, a: 'middle', w: 700 });
      s += T(x + 39, y + 37, list[i][1], { fs: 9.5, c: MUT, a: 'middle' });
      for (var k = 0; k < 5; k++) s += hole(x + 39, y + 52 + k * 11, 4, list[i][2][k] === 'down' ? 'down' : 'up', {});
    }
    s += Rc(14, 156, 332, 32, { rx: 8, f: A2 });
    s += T(24, 171, '악기마다 음정 차이가 커요 — 안 나면 더 낮은 음에서 연습', { fs: 9.5, c: A, w: 700 });
    s += T(24, 184, '고음 연습 뒤에는 반드시 낮은 롱톤으로 마무리', { fs: 9.5, c: MUT });
    return wrap('0 0 360 196', '중청성 — 두 옥타브 위 고음 운지', s);
  };

  F.nonghyeon = function () {
    var s = '';
    s += T(14, 18, '정악 시김새와 농현 — 긴 음을 굵고 둥글게', { fs: 10, c: A, w: 700 });
    s += Ln(24, 74, 336, 74, { c: LN, w: 1, dash: '3 3' });
    s += sine(24, 336, 84, 12, 2.5, { c: A, cls: 'il-flow', w: 3 });
    s += T(24, 52, '정악 농현: 크고 둥글게 · 손가락·고개·숨으로', { fs: 9.5, c: A, w: 700 });
    s += glide(24, 150, 134, 120, 4, { c: WARN, cls: 'il-flow' });
    s += T(24, 112, '추성: 아래 → 위로', { fs: 9.5, c: WARN, w: 700 });
    s += glide(186, 336, 118, 140, 4, { c: SKY, cls: 'il-flow' });
    s += T(186, 112, '퇴성: 위 → 아래로', { fs: 9.5, c: SKY, w: 700 });
    s += Rc(14, 154, 332, 34, { rx: 8, f: A2 });
    s += T(24, 169, '긴 음의 “골(主要音)”을 정하고 곁음은 짧게 스쳐요', { fs: 9.5, c: A, w: 700 });
    s += T(24, 183, '8박 이상 한 호흡으로 잇는 연습 — 천년만세를 ♩=50으로', { fs: 9.5, c: MUT });
    return wrap('0 0 360 200', '정악 시김새와 농현 — 굵고 둥근 농음, 추성과 퇴성', s);
  };

  F.tori = function () {
    var s = '';
    s += T(14, 18, '토리 — 지역마다 다른 음조직과 시김새', { fs: 10, c: A, w: 700 });
    var cols = [['경토리', '솔 라 도 레 미', '밝고 유창 (아리랑·도라지타령)', A], ['메나리토리', '미 솔 라 도 레', '미를 떨고 레→도 (강원도아리랑)', WARN], ['육자배기토리', '미 라 시 도 레', '굵게 떨고 아래로 흘림 (진도아리랑)', SKY]];
    for (var i = 0; i < 3; i++) {
      var x = 14 + i * 112, y = 34;
      s += Rc(x, y, 104, 104, { rx: 10, f: '#ffffff', s: LN, w: 1.4 });
      s += T(x + 52, y + 20, cols[i][0], { fs: 11.5, c: cols[i][3], a: 'middle', w: 700 });
      s += T(x + 52, y + 38, cols[i][1], { fs: 9.5, c: INK, a: 'middle', w: 700 });
      s += sine(x + 12, x + 92, y + 66, 6, 2, { c: cols[i][3], cls: 'il-flow', w: 2.2 });
      s += T(x + 52, y + 92, cols[i][2].split(' (')[0], { fs: 8.5, c: MUT, a: 'middle' });
    }
    s += Rc(14, 148, 332, 32, { rx: 8, f: A2 });
    s += T(24, 163, '노랫말을 속으로 불러 보며 말결(장단)에 시김새를 넣어요', { fs: 9.5, c: A, w: 700 });
    s += T(24, 176, '같은 5음이라도 꺾고 떠는 자리가 달라요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 190', '토리 — 경토리·메나리토리·육자배기토리', s);
  };

  F.ensemble = function () {
    var s = '';
    s += T(14, 18, '합주와 장단 — 기준음을 맞추고 장단의 빈 박에서 숨을 미리 들이쉬어요', { fs: 10, c: A, w: 700 });
    /* 단소·대금·피리 모양 */
    s += '<g transform="rotate(12 70 90)">' + bambooV(58, 36, 96, 20) + '</g>';
    s += T(68, 158, '단소', { fs: 10, c: A, a: 'middle', w: 700 });
    s += bambooH(110, 226, 64, 20);
    s += T(168, 56, '대금', { fs: 10, c: A, a: 'middle', w: 700 });
    s += T(168, 100, '피리 · 해금', { fs: 10, c: MUT, a: 'middle', w: 700 });
    s += Rc(240, 50, 104, 44, { rx: 8, f: '#fff6e6' });
    s += T(292, 68, '기준음', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    s += T(292, 84, '황(E♭) · 임(B♭)', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    /* 장단 원 */
    for (var i = 0; i < 3; i++) {
      s += Ci(104 + i * 46, 132, 16, { f: i === 0 ? A : '#ffffff', s: A, w: 1.6, cls: 'il-jgbeat', st: 'animation-delay:' + (0.3 * i).toFixed(2) + 's' });
      s += T(104 + i * 46, 136, ['덩', '덕', '쿵'][i], { fs: 10.5, c: i === 0 ? '#fff' : A, a: 'middle', w: 700 });
    }
    s += T(244, 136, '세마치 9/8 · 굿거리 12/8', { fs: 9.5, c: MUT, w: 700 });
    s += Rc(14, 156, 332, 30, { rx: 8, f: A2 });
    s += T(24, 175, '🎻 합주·편곡 탭에서 내 악기를 주선율로 세워 함께 들어 보세요', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 194', '합주와 장단 — 기준음과 장단의 세 박', s);
  };

  F.basicDjango = function () {
    var s = '';
    s += T(14, 18, '연습을 오래 하는 법', { fs: 10, c: A, w: 700 });
    return F.practice();
  };

  /* ================= 용어 ================= */
  var G = {}, LV = {};
  G['율명(律名)'] = F.yulmyeong;
  G['12율과 황종'] = F.yulmyeong;
  G['청성(淸聲)과 삼수변'] = F.cheongseong;
  G['탁성(濁聲)과 사람인변'] = F.octaveSwitch;
  G['중·임·무·황·태'] = F.pyeongchwi5;
  G['정간보(井間譜)'] = F.jeonggan;
  G['대강(大綱)'] = F.jeonggan;
  G['평취(平吹)'] = F.pyeongchwi5;
  G['역취(力吹)'] = F.yeokchwi;
  G['반공(半竅)'] = F.bangong;
  G['취구(吹口)'] = F.embouchure;
  G['지공(指孔)'] = F.dansoBody;
  G['구음(口音)'] = F.firstSound;
  G['시김새'] = F.sijimsae;
  G['요성(농음)'] = F.nonghyeon;
  G['추성과 퇴성'] = F.sijimsae;
  G['토리(경·메나리·육자배기)'] = F.tori;
  G['장단'] = F.ensemble;
  G['황죽과 쌍골죽'] = F.dansoBody;
  G['정악과 산조'] = F.nonghyeon;

  LV['첫 소리 — 단소는 소리만 나면 반은 됐다'] = F.firstSound;
  LV['호흡과 자세 — 앉아서 편하게, 45도로'] = F.breathPosture;
  LV['취구 각도와 입술 — 45°의 비밀'] = F.angleLip;
  LV['평취 5음 — 태에서 중으로 내려가기'] = F.pyeongchwi5;
  LV['단소 구조와 관리 — 황죽·다섯 지공·청소'] = F.dansoBody;
  LV['역취 — 김의 속도로 한 옥타브 올리기'] = F.yeokchwi;
  LV['남(南)과 반공 — 반만 막는 운지'] = F.bangong;
  LV['시김새 — 요성(농음)·추성·퇴성'] = F.sijimsae;
  LV['장식음 — 앞치는 소리와 뒤넘는 소리'] = F.jangSik;
  LV['평취↔역취 옥타브 넘나들기'] = F.octaveSwitch;
  LV['청성(역취) 고음 — 청중·청임·청남·청무'] = F.cheongseong;
  LV['중청성 — 중청황·중청태·중청협·중청중'] = F.jungcheong;
  LV['정악 시김새와 농현 — 굵게 떨고 꺾기'] = F.nonghyeon;
  LV['민요·정악 표현 — 토리와 말결'] = F.tori;
  LV['합주와 장단 — 대금·피리·해금과 맞추기'] = F.ensemble;

  F['이 악기의 기본'] = F.dansoBody;
  F['율명 — 12율과 중·임·무·황·태'] = F.yulmyeong;
  F['정간보 읽기 — 井 안에 율명과 박자'] = F.jeonggan;
  F['단소의 구조 — 취구·1공(뒤)·4공(앞)'] = F.dansoBody;
  F['단소의 기본 — 음역·기준음·악보'] = F.yulmyeong;
  F['연습을 오래 하는 법'] = F.practice;

  var REG = { basic: F, gloss: G, level: LV, scale: { '스케일 연습 방법': F.scalePractice } };
  window.FLILLUS = {
    get: function (kind, key) {
      var f = REG[kind] && REG[kind][key];
      if (!f) {
        var bag = REG[kind] || {};
        var ks = Object.keys(bag);
        for (var i = 0; i < ks.length; i++) { if (key && (key.indexOf(ks[i]) >= 0 || ks[i].indexOf(key) >= 0)) { f = bag[ks[i]]; break; } }
      }
      if (!f) return '';
      try { return typeof f === 'function' ? f('danso') : f; } catch (e) { return ''; }
    },
    has: function (kind, key) { return !!(REG[kind] && REG[kind][key]); },
    counts: function () { return { basic: Object.keys(REG.basic).length, gloss: Object.keys(REG.gloss).length, level: Object.keys(REG.level).length }; }
  };
})();
