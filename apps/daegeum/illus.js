/* 대금 홈티처 1.0.0 — 설명 전에 보여 주는 맞춤형 애니메이션 SVG 삽화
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

  F.basic = F.daegeumBody = function () {
    var s = '';
    s += T(14, 18, '대금 구조 — 취구 · 청공(갈대청) · 지공 6개 · 칠성공 (정악대금 80cm 안팎)', { fs: 10, c: A, w: 700 });
    s += bambooH(18, 342, 78, 34);
    /* 취구 */
    s += Pth('M42 78 L42 86 Q52 96 66 90 L70 78 Z', { f: '#ffffff', s: BAMBOOB, w: 1.8 });
    s += T(52, 64, '취구', { fs: 10.5, c: A, a: 'middle', w: 700 });
    /* 청공 + 갈대청 */
    s += Ci(104, 95, 8, { f: '#fff3d6', s: WARN, w: 2 });
    s += Ci(104, 95, 4, { f: WARN, cls: 'il-buzz' });
    s += T(104, 128, '청공', { fs: 10, c: WARN, a: 'middle', w: 700 });
    s += T(104, 141, '갈대청(청)', { fs: 9, c: WARN, a: 'middle' });
    s += Ln(104, 110, 104, 117, { c: WARN, w: 1, dash: '2 2' });
    /* 지공 6개 */
    var xs = [150, 176, 202, 246, 272, 298];
    for (var i = 0; i < 6; i++) {
      s += hole(xs[i], 95, 7, i === 0 || i === 2 || i === 4 ? 'up' : 'down', {});
      s += T(xs[i], 122, (i + 1) + '공', { fs: 9.5, c: INK, a: 'middle', w: 700 });
    }
    s += Pth('M140 126 Q140 140 152 142', { s: MUT, w: 1.2 });
    s += Pth('M212 126 Q212 140 200 142', { s: MUT, w: 1.2 });
    s += T(172, 152, '왼손 검지·중지·약지', { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    s += T(272, 152, '오른손 검지·중지·약지', { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    /* 칠성공 */
    s += Ci(330, 95, 4, { f: '#ffffff', s: BAMBOOB, w: 1.4 });
    s += T(330, 70, '칠성공', { fs: 9, c: MUT, a: 'middle' });
    /* 공기 흐름 + 청 떨림 */
    s += Pth('M60 92 Q 140 98 328 95', { s: SKY, w: 2.2, dash: '5 4', cls: 'il-flow' });
    s += flowDot(70, 92, 'M70 92 Q140 98 320 95', 2.2, SKY);
    s += Rc(14, 164, 332, 42, { rx: 8, f: A2 });
    s += T(24, 180, '청공의 갈대청이 진동해 “쨍” 한 대금 특유의 울림이 나요 (금속 청가리개로 보호)', { fs: 9.5, c: A, w: 700 });
    s += T(24, 195, '저취: 탁임~중 / 평취: 임~중 / 역취: 임(淋)~태 — 두 옥타브 반', { fs: 9.5, c: MUT });
    return wrap('0 0 360 214', '대금 구조 — 취구·청공·지공 6개·칠성공', s);
  };

  F.posture = function () {
    var s = '';
    s += T(14, 18, '바른 자세 — 왼쪽 어깨에 얹어 수평으로, 고개는 왼쪽으로', { fs: 10, c: A, w: 700 });
    /* 사람 상반신 */
    s += Ci(70, 60, 18, { f: SKIN, s: '#b99a78', w: 1.6 });
    s += Pth('M46 84 Q70 76 96 84 L104 134 L38 134 Z', { f: '#dbe8fb', s: '#8aa9d6', w: 1.6 });
    s += T(70, 112, '어깨는 편하게', { fs: 9, c: MUT, a: 'middle', w: 700 });
    /* 수평 대금 */
    s += bambooH(96, 300, 52, 18);
    s += T(200, 44, '바닥과 수평', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += Ln(100, 70, 300, 70, { c: LN, w: 1.2, dash: '3 3' });
    /* 왼팔 뻗기 */
    s += Pth('M96 90 Q150 78 206 72', { s: SKIN, w: 7, cap: true });
    s += Pth('M96 90 Q150 78 206 72', { s: '#b99a78', w: 1.4 });
    s += T(160, 104, '왼팔을 쭉 뻗어 1·2·3공', { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    s += T(260, 104, '오른손은 4·5·6공', { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    /* 고개 회전 화살표 */
    s += Pth('M88 40 A 24 24 0 0 0 64 26', { s: WARN, w: 2.2 });
    s += arrow(60, 30, 56, 40, WARN, { w: 2 });
    s += T(106, 30, '고개는 왼쪽으로 살짝 숙여', { fs: 9.5, c: WARN, w: 700 });
    s += Rc(14, 146, 332, 44, { rx: 8, f: A2 });
    s += T(24, 162, '손가락은 첫 마디 볼록한 살로 지공을 덮고, 엄지는 악기 아래를 받쳐요', { fs: 9.5, c: A, w: 700 });
    s += T(24, 177, '지공 간격이 넓어 처음엔 힘이 들어요 — 어깨·손목에 힘을 빼고 5분씩', { fs: 9.5, c: MUT });
    return wrap('0 0 360 202', '대금 바른 자세 — 왼쪽 어깨에 얹어 수평으로', s);
  };

  F.firstSound = function () {
    var s = '';
    s += T(14, 18, '소리내기 — 바람의 반은 밖으로, 반은 안으로 · 개방음 중(仲)부터', { fs: 10, c: A, w: 700 });
    s += Rc(16, 38, 150, 84, { rx: 10, f: '#fff6f6', s: '#e3b6b6', w: 1.4 });
    s += Pth('M36 74 Q76 64 116 74 Q76 84 36 74 Z', { f: '#ffffff', s: RED, w: 2 });
    s += T(86, 56, '“엠” 자세로 평평하게', { fs: 9.5, c: RED, a: 'middle', w: 700 });
    s += T(86, 104, '입술 구멍은 작고 고르게', { fs: 9.5, c: MUT, a: 'middle' });
    s += Rc(190, 50, 150, 48, { rx: 8, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Pth('M190 50 L190 62 Q200 78 220 70 L224 50 Z', { f: '#ffffff', s: BAMBOOB, w: 1.6 });
    s += T(265, 40, '넓은 취구', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += arrow(150, 76, 194, 76, SKY, { w: 2.2 });
    s += flowDot(150, 76, 'M150 76 L196 76 Q260 84 336 78', 1.7, SKY);
    s += flowDot(150, 72, 'M160 74 Q150 56 138 40', 2.1, '#7aa7d9');
    s += T(14, 134, '“휘(부)”하는 기분으로 — “후”·“투”는 바람소리만 커져요', { fs: 9.5, c: MUT });
    s += Rc(14, 144, 332, 42, { rx: 8, f: A2 });
    s += T(24, 160, '① 모든 지공을 다 연 중(仲)부터  ② 6공은 막고 1~5공 열기  ③ 8박 유지', { fs: 9.5, c: A, w: 700 });
    s += T(24, 176, '소리가 나면 거울로 입술·취구 각도를 확인 — 2~3초만 나도 성공', { fs: 9.5, c: MUT });
    return wrap('0 0 360 196', '대금 소리내기 — 넓은 취구에 입술을 평평하게', s);
  };

  F.breathPosture = function () {
    var s = '';
    s += T(14, 18, '호흡 — 긴 숨을 고르게: 복식호흡 4-4-8', { fs: 10, c: A, w: 700 });
    /* 몸통 + 횡격막 */
    s += Ci(66, 48, 16, { f: SKIN, s: '#b99a78', w: 1.6 });
    s += Pth('M44 68 Q66 60 90 68 L98 128 L36 128 Z', { f: '#dbe8fb', s: '#8aa9d6', w: 1.6 });
    s += El(66, 98, 20, 13, { f: '#f7c6c6', s: '#d98f8f', w: 1.4, cls: 'il-breathe' });
    s += T(66, 102, '배', { fs: 9, c: RED, a: 'middle', w: 700 });
    s += arrow(66, 140, 66, 112, SKY, { w: 2, cls: 'il-flow' });
    s += Ln(30, 144, 100, 144, { c: LN, w: 1.2, dash: '3 3' });
    var bx = 140;
    s += Rc(bx, 42, 82, 24, { rx: 6, f: SKY2 }); s += T(bx + 41, 58, '들이쉬기 4', { fs: 9.5, c: SKY, a: 'middle', w: 700 });
    s += Rc(bx + 88, 42, 54, 24, { rx: 6, f: '#fff2e4' }); s += T(bx + 115, 58, '참기 4', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    s += Rc(bx, 72, 142, 24, { rx: 6, f: A2 }); s += T(bx + 71, 88, '내보내기 8박 “스—”', { fs: 9.5, c: A, a: 'middle', w: 700 });
    s += T(bx, 112, '대금 관이 길어 숨이 많이 들어요 —', { fs: 9.5, c: MUT });
    s += T(bx, 126, '큰 들숨보다 고른 날숨이 더 중요!', { fs: 9.5, c: A, w: 700 });
    s += T(bx, 140, '소리 끝에서 배가 풀리면 음이 내려가요', { fs: 9.5, c: MUT });
    s += Rc(14, 152, 332, 34, { rx: 8, f: '#f7f5f0' });
    s += T(24, 167, '저취 롱톤: 탁임(B♭3) → 탁남 → 황 → 태 → 중 — 약한 김으로 낮게', { fs: 9.5, c: A, w: 700 });
    s += T(24, 180, '복식호흡 4-4-8 세트 5회 → 저취 롱톤 5개', { fs: 9.5, c: MUT });
    return wrap('0 0 360 194', '대금 호흡 — 복식호흡 4-4-8과 고른 날숨', s);
  };

  F.cheonggong = function () {
    var s = '';
    s += T(14, 18, '청공의 떨림 — 갈대청이 울려 “쨍” 한 대금 소리가 나요', { fs: 10, c: A, w: 700 });
    /* 관 단면 */
    s += Rc(24, 76, 312, 46, { rx: 12, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += Rc(150, 76, 60, 12, { rx: 4, f: '#fff3d6', s: WARN, w: 1.6 });
    /* 갈대청 */
    for (var i = 0; i < 5; i++) s += Pth('M156 ' + (80 + i) + ' Q180 ' + (76 + i) + ' 204 ' + (80 + i), { s: WARN, w: 2, cls: 'il-buzz', st: 'animation-delay:' + (0.04 * i).toFixed(2) + 's' });
    /* 공기 흐름 */
    s += Pth('M30 100 Q 110 106 346 100', { s: SKY, w: 2.4, dash: '5 4', cls: 'il-flow' });
    s += flowDot(34, 100, 'M34 100 Q110 106 344 100', 2, SKY);
    s += T(180, 68, '갈대청(청) · 청가리개로 보호', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    /* 3단계 */
    var st = [['저취 · 여리게', '청 울림 거의 없음', 0.3], ['평취 · 보통', '은은한 결', 0.6], ['역취 · 세게', '“쨍” 크게 울림', 1.0]];
    for (var k = 0; k < 3; k++) {
      var x = 16 + k * 112, y = 136;
      s += Rc(x, y, 104, 52, { rx: 9, f: k === 2 ? '#fff2e4' : '#ffffff', s: k === 2 ? WARN : LN, w: 1.4 });
      s += T(x + 52, y + 17, st[k][0], { fs: 9.5, c: k === 2 ? WARN : A, a: 'middle', w: 700 });
      s += sine(x + 12, x + 92, y + 34, 3 + 5 * st[k][2], 2 + 2 * st[k][2], { c: k === 2 ? WARN : A, cls: 'il-flow', w: 2 });
      s += T(x + 52, y + 48, st[k][1], { fs: 8.5, c: MUT, a: 'middle' });
    }
    return wrap('0 0 360 204', '대금 청공의 떨림 — 갈대청이 진동해 울림을 만든다', s);
  };

  F.pyeongchwi5 = function () {
    var s = '';
    s += T(14, 18, '평취 5음 — 임(林)·남(南)·무(無)·황(潢)·태(汰) (지공 6개)', { fs: 10, c: A, w: 700 });
    var list = [
      ['임 林', 'B♭4', ['up', 'down', 'down', 'down', 'down', 'down']],
      ['남 南', 'C5', ['down', 'down', 'down', 'down', 'down', 'up']],
      ['무 無', 'D♭5', ['down', 'down', 'down', 'down', 'up', 'down']],
      ['황 潢', 'E♭5', ['down', 'down', 'down', 'up', 'up', 'down']],
      ['태 汰', 'F5', ['down', 'down', 'up', 'up', 'up', 'down']]
    ];
    for (var i = 0; i < 5; i++) {
      var x = 14 + i * 68, y = 32;
      s += Rc(x, y, 62, 112, { rx: 10, f: '#ffffff', s: i === 0 ? A : LN, w: 1.5, cls: 'il-jgbeat', st: 'animation-delay:' + (0.26 * i).toFixed(2) + 's' });
      s += T(x + 31, y + 22, list[i][0], { fs: 13, c: A, a: 'middle', w: 700 });
      s += T(x + 31, y + 37, list[i][1], { fs: 9.5, c: MUT, a: 'middle' });
      for (var k = 0; k < 6; k++) {
        s += hole(x + 40, y + 50 + k * 10, 3.8, list[i][2][k] === 'down' ? 'down' : 'up', {});
        s += T(x + 14, y + 53 + k * 10, (k + 1), { fs: 7.5, c: MUT });
      }
    }
    s += arrow(30, 160, 332, 160, WARN, { w: 2.2 });
    s += T(180, 178, '임(林)은 1공을 열고 2~6공 막기 · 6공은 열어도 되는 악기가 많아요', { fs: 9.5, c: WARN, a: 'middle', w: 700 });
    s += T(180, 193, '지공을 뗄 때는 여러 공을 한꺼번에 떼지 말고 거의 동시에(시차 주의)', { fs: 9.5, c: MUT, a: 'middle' });
    return wrap('0 0 360 204', '대금 평취 5음 운지 — 임·남·무·황·태', s);
  };

  F.jeochwi = function () {
    var s = '';
    s += T(14, 18, '저취 — 약한 김으로 낮게, 전폐음 탁임종(㑣·B♭3)부터', { fs: 10, c: A, w: 700 });
    s += dotRow(36, 44, 52, 10, ['down', 'down', 'down', 'down', 'down', 'down'], ['1', '2', '3', '4', '5', '6'], { fs: 9 });
    s += T(316, 56, '전폐음', { fs: 10.5, c: A, w: 700, a: 'end' });
    s += T(316, 72, '여섯 지공 모두 막기', { fs: 9, c: MUT, a: 'end' });
    s += T(14, 96, '탁임종(㑣) B♭3 — 정악대금의 가장 낮은 소리', { fs: 9.5, c: MUT });
    s += Ln(24, 118, 336, 118, { c: LN, w: 1, dash: '3 3' });
    s += sine(24, 336, 134, 9, 2, { c: SKY, cls: 'il-flow', w: 2.8 });
    s += T(24, 110, '김은 천천히, 넓게 — “부우-” 하는 발음을 섞어 부드럽게', { fs: 9.5, c: SKY, w: 700 });
    s += Rc(14, 158, 332, 34, { rx: 8, f: A2 });
    s += T(24, 173, '저취 5음: 탁임 → 탁남 → 탁무 → 탁응 → 황', { fs: 9.5, c: A, w: 700 });
    s += T(24, 187, '낮은 음은 고개를 살짝 숙여(下) — 6공 틈새로 바람이 새지 않게', { fs: 9.5, c: MUT });
    return wrap('0 0 360 204', '대금 저취 — 전폐음 탁임종 B♭3부터', s);
  };

  F.yeokchwi = function () {
    var s = '';
    s += T(14, 18, '역취 — 입김의 속도를 더 빠르게, 같은 운지로 청성으로', { fs: 10, c: A, w: 700 });
    s += Rc(16, 36, 158, 112, { rx: 10, f: '#ffffff', s: LN, w: 1.4 });
    s += T(95, 55, '평취 황(潢) E♭5', { fs: 10.5, c: A, a: 'middle', w: 700 });
    s += dotRow(46, 20, 82, 7, ['down', 'down', 'down', 'up', 'up', 'down'], ['1', '2', '3', '4', '5', '6'], { fs: 7.5 });
    s += sine(38, 152, 116, 5, 2.5, { c: A, cls: 'il-flow' });
    s += T(95, 138, '보통 김 · 청 울림 은은', { fs: 9, c: MUT, a: 'middle' });
    s += Rc(186, 36, 158, 112, { rx: 10, f: '#eef7f3', s: A, w: 1.6 });
    s += T(265, 55, '역취 청황(㶂) E♭6', { fs: 10.5, c: WARN, a: 'middle', w: 700 });
    s += dotRow(216, 20, 82, 7, ['down', 'down', 'down', 'up', 'up', 'down'], ['1', '2', '3', '4', '5', '6'], { fs: 7.5 });
    s += sine(208, 322, 116, 5, 5.5, { c: WARN, cls: 'il-flow' });
    s += T(265, 138, '센 김 · 청 울림 “쨍”', { fs: 9, c: WARN, a: 'middle' });
    s += arrow(176, 90, 184, 90, WARN, { w: 2.4 });
    s += Rc(14, 158, 332, 34, { rx: 8, f: A2 });
    s += T(24, 173, '역취 운지는 달라지는 곳이 있어요 — 높은 임(淋)은 1·2·3공 막고 4·5·6공 열기', { fs: 9.5, c: A, w: 700 });
    s += T(24, 186, '황↔청황, 태↔청태, 임↔임(淋) 왕복 각 5회', { fs: 9.5, c: MUT });
    return wrap('0 0 360 198', '대금 역취 — 입김의 속도를 높여 한 옥타브 위로', s);
  };

  F.nong = function () {
    var s = '';
    s += T(14, 18, '농음과 요성 — 넓은 취구로 음을 흔들고 떨어뜨려요', { fs: 10, c: A, w: 700 });
    /* 취구 확대 + 흔들리는 공기 */
    s += Ci(60, 76, 26, { f: '#fff3d6', s: BAMBOOB, w: 2.2 });
    s += Ci(60, 76, 12, { f: BAMBOO, s: BAMBOOD, w: 1.4, cls: 'il-tremble' });
    s += T(60, 118, '넓은 취구', { fs: 9.5, c: MUT, a: 'middle', w: 700 });
    s += Ln(104, 40, 104, 112, { c: LN, w: 1, dash: '3 3' });
    s += sine(112, 336, 62, 10, 3, { c: A, cls: 'il-flow', w: 2.8 });
    s += T(112, 40, '요성 — 긴 음을 물결치듯', { fs: 9.5, c: A, w: 700 });
    s += glide(112, 336, 108, 94, 5, { c: WARN, cls: 'il-flow' });
    s += T(112, 128, '추성 — 아래→위로 밀기 · 퇴성 — 위→아래로 떨어뜨리기', { fs: 9.5, c: WARN, w: 700 });
    s += Rc(14, 142, 332, 42, { rx: 8, f: A2 });
    s += T(24, 158, '정악대금: 농음을 절제해 둥글고 단정하게', { fs: 9.5, c: A, w: 700 });
    s += T(24, 173, '산조대금: 농현을 굵고 깊게 — 숨의 떨림·고개·손가락을 함께', { fs: 9.5, c: MUT });
    return wrap('0 0 360 192', '대금 농음과 요성 — 넓은 취구에서 나오는 물결', s);
  };

  F.daegeumTypes = function () {
    var s = '';
    s += T(14, 18, '정악대금 vs 산조대금 — 같은 구조, 다른 길이와 음높이', { fs: 10, c: A, w: 700 });
    s += Rc(20, 40, 320, 26, { rx: 10, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += T(30, 34, '정악대금 · 약 80cm · 전폐음 탁임종(B♭3)', { fs: 9.5, c: A, w: 700 });
    s += T(30, 80, '궁중음악·풍류·청성곡 · 단정한 시김새', { fs: 9, c: MUT });
    s += Rc(20, 96, 270, 24, { rx: 10, f: BAMBOO, s: BAMBOOB, w: 2 });
    s += T(30, 140, '산조대금 · 65~70cm · 전폐음 C·C♯ 부근(단3도 높음)', { fs: 9.5, c: WARN, w: 700 });
    s += T(30, 154, '산조·시나위·민요 · 굵은 농현·추성·퇴성', { fs: 9, c: MUT });
    s += arrow(292, 108, 292, 70, WARN, { w: 2 });
    s += T(298, 96, '더', { fs: 9, c: WARN, w: 700 });
    s += T(298, 108, '높게', { fs: 9, c: WARN, w: 700 });
    s += Rc(14, 168, 332, 30, { rx: 8, f: A2 });
    s += T(24, 187, '이 앱 운지표는 정악대금 기준 — 산조대금은 튜너로 실제 음을 확인하세요', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 206', '정악대금과 산조대금 — 길이와 음높이 차이', s);
  };

  F.cheongseonggok = function () {
    var s = '';
    s += T(14, 18, '청성곡 — 정악대금 독주, 높은 청성역을 길고 유려하게', { fs: 10, c: A, w: 700 });
    var names = ['임(淋) B♭5', '남(湳) C6', '무(潕) D♭6', '황(㶂) E♭6', '태(㴙) F6'];
    for (var i = 0; i < 5; i++) {
      var x = 40 + i * 62, y = 158 - i * 21;
      s += Rc(x, y, 58, 28, { rx: 8, f: i === 3 ? '#fff2e4' : '#ffffff', s: i === 3 ? WARN : A, w: 1.5, cls: 'il-jgbeat', st: 'animation-delay:' + (0.2 * i).toFixed(2) + 's' });
      s += T(x + 29, y + 19, names[i], { fs: 9, c: i === 3 ? WARN : A, a: 'middle', w: 700 });
    }
    s += Ci(24, 44, 9, { f: '#fff3d6', s: WARN, w: 2 });
    s += Ci(24, 44, 4.5, { f: WARN, cls: 'il-buzz' });
    s += T(42, 40, '청 울림 “쨩” — 고음에서 크게', { fs: 9.5, c: WARN, w: 700 });
    s += Rc(14, 192, 332, 30, { rx: 8, f: A2 });
    s += T(24, 211, '고음은 5~10분마다 저취·평취 롱톤으로 입술을 풀어 주세요', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 232', '청성곡 — 높은 청성역과 청 울림', s);
  };

  F.sanjo = function () {
    var s = '';
    s += T(14, 18, '산조 — 진양에서 휘모리로 점점 빨라지며 농현이 깊어져요', { fs: 10, c: A, w: 700 });
    s += Ln(24, 60, 336, 60, { c: LN, w: 1, dash: '3 3' });
    s += sine(24, 336, 70, 14, 3.5, { c: WARN, cls: 'il-flow', w: 3 });
    s += T(24, 44, '굵고 깊은 농현 — 위음에서 떨어뜨리듯(퇴성)', { fs: 9.5, c: WARN, w: 700 });
    var jd = ['진양', '중모리', '중중모리', '자진모리', '휘모리'];
    for (var i = 0; i < 5; i++) {
      var x = 22 + i * 64;
      s += Rc(x, 106, 58, 30, { rx: 8, f: i === 4 ? '#fff2e4' : '#ffffff', s: i === 4 ? WARN : A, w: 1.4, cls: 'il-jgbeat', st: 'animation-delay:' + (0.22 * i).toFixed(2) + 's' });
      s += T(x + 29, 126, jd[i], { fs: 10, c: i === 4 ? WARN : A, a: 'middle', w: 700 });
      if (i < 4) s += arrow(x + 58, 121, x + 64, 121, MUT, { w: 1.4, hl: 4 });
    }
    s += Rc(14, 150, 332, 34, { rx: 8, f: A2 });
    s += T(24, 165, '산조대금은 정악대금보다 단3도 안팎 높아요 — 튜너로 실제 음 확인', { fs: 9.5, c: A, w: 700 });
    s += T(24, 179, '넓은 취구로 숨·고개·손가락을 함께 써서 표현해요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 196', '산조 — 장단과 깊은 농현', s);
  };

  F.tuning = function () {
    var s = '';
    s += T(14, 18, '합주 기준음 — 대금이 潢(청황·E♭)을 불면 다른 악기가 음을 맞춰요', { fs: 10, c: A, w: 700 });
    s += Ci(70, 96, 30, { f: '#fff3d6', s: WARN, w: 2.2 });
    s += T(70, 92, '潢', { fs: 20, c: WARN, a: 'middle', w: 700 });
    s += T(70, 108, 'E♭', { fs: 10, c: WARN, a: 'middle', w: 700 });
    for (var i = 0; i < 3; i++) {
      s += '<circle cx="70" cy="96" r="' + (30 + i * 12) + '" fill="none" stroke="' + WARN + '" stroke-width="1.4" opacity=".5" class="il-pulse" style="animation-delay:' + (0.5 * i).toFixed(1) + 's"/>';
    }
    var lbl = ['피리', '해금', '가야금', '거문고'];
    for (var k = 0; k < 4; k++) {
      var x = 176 + (k % 2) * 92, y = 42 + Math.floor(k / 2) * 64;
      s += Rc(x, y, 82, 46, { rx: 9, f: '#ffffff', s: LN, w: 1.4 });
      s += T(x + 41, y + 21, lbl[k], { fs: 10.5, c: A, a: 'middle', w: 700 });
      s += T(x + 41, y + 37, '음 맞춤 ✓', { fs: 9, c: MUT, a: 'middle' });
    }
    s += arrow(104, 96, 168, 88, SKY, { w: 2, dash: '4 3', cls: 'il-flow' });
    s += Rc(14, 156, 332, 32, { rx: 8, f: A2 });
    s += T(24, 171, '대금은 음이 잘 변하지 않아 합주에서 조율 기준을 맡아요', { fs: 9.5, c: A, w: 700 });
    s += T(24, 184, '임종(林·B♭4)도 기준음으로 자주 써요 — 튜너로 두 음을 맞춰 두세요', { fs: 9.5, c: MUT });
    return wrap('0 0 360 194', '합주 기준음 — 潢(E♭)을 불어 다른 악기를 맞춘다', s);
  };

  F.jangdan = function () {
    var s = '';
    s += T(14, 18, '장단 — 세마치(9/8)·굿거리(12/8)에 맞춰 호흡을 나눠요', { fs: 10, c: A, w: 700 });
    /* 세마치 3박 */
    s += T(24, 44, '세마치 9/8 · 아리랑·도라지타령', { fs: 9.5, c: A, w: 700 });
    for (var i = 0; i < 3; i++) {
      s += Ci(50 + i * 56, 72, 18, { f: i === 0 ? A : '#ffffff', s: A, w: 1.6, cls: 'il-jgbeat', st: 'animation-delay:' + (0.35 * i).toFixed(2) + 's' });
      s += T(50 + i * 56, 76, ['덩', '덕', '쿵'][i], { fs: 10.5, c: i === 0 ? '#fff' : A, a: 'middle', w: 700 });
    }
    /* 굿거리 4박 */
    s += T(24, 112, '굿거리 12/8 · 풍년가·늴리리야', { fs: 9.5, c: WARN, w: 700 });
    for (var k = 0; k < 4; k++) {
      s += Ci(46 + k * 52, 140, 17, { f: k === 0 || k === 2 ? WARN : '#ffffff', s: WARN, w: 1.6, cls: 'il-jgbeat', st: 'animation-delay:' + (0.4 * k).toFixed(2) + 's' });
      s += T(46 + k * 52, 144, ['덩', '덕', '덩', '덕'][k], { fs: 10, c: k === 0 || k === 2 ? '#fff' : WARN, a: 'middle', w: 700 });
    }
    s += Rc(14, 168, 332, 28, { rx: 8, f: A2 });
    s += T(24, 186, '숨은 장단 첫 박이 아니라 가락의 빈 박·쉼에서 미리 들이쉬어요', { fs: 9.5, c: A, w: 700 });
    return wrap('0 0 360 204', '장단 — 세마치 9/8과 굿거리 12/8', s);
  };

  /* ================= 용어 ================= */
  var G = {}, LV = {};
  G['율명(律名)'] = F.yulmyeong;
  G['12율과 황종'] = F.yulmyeong;
  G['청성(淸聲)과 삼수변'] = F.cheongseonggok;
  G['탁성(濁聲)과 탁임종(㑣)'] = F.jeochwi;
  G['정간보(井間譜)'] = F.jeonggan;
  G['대강(大綱)'] = F.jeonggan;
  G['저취(低吹)'] = F.jeochwi;
  G['평취(平吹)'] = F.pyeongchwi5;
  G['역취(力吹)'] = F.yeokchwi;
  G['취구(吹口)'] = F.embouchure;
  G['청공(淸孔)과 갈대청'] = F.cheonggong;
  G['칠성공(七星孔)'] = F.daegeumBody;
  G['지공(指孔) 6공'] = F.daegeumBody;
  G['정악대금과 산조대금'] = F.daegeumTypes;
  G['농음(弄音)과 요성'] = F.nong;
  G['추성과 퇴성'] = F.nong;
  G['시김새와 구음'] = F.jangSik;
  G['장단'] = F.jangdan;
  G['청성곡(청성자진한잎)'] = F.cheongseonggok;
  G['합주와 기준음'] = F.tuning;

  LV['바른 자세 — 왼팔을 쭉, 고개를 돌려 취구에'] = F.posture;
  LV['소리내기 — 바람의 반은 밖으로, 반은 안으로'] = F.firstSound;
  LV['호흡 — 긴 숨으로 저취부터'] = F.breathPosture;
  LV['악기 구조 — 취구·청공·6지공·칠성공'] = F.daegeumBody;
  LV['평취 5음 — 임·남·무·황·태'] = F.pyeongchwi5;
  LV['역취 — 입김의 속도를 더 빠르게'] = F.yeokchwi;
  LV['저취 — 입김을 천천히, 전폐음 임(㑣)부터'] = F.jeochwi;
  LV['농음과 요성 — 넓은 취구의 힘'] = F.nong;
  LV['청공의 떨림 — 대금 고유의 울림'] = F.cheonggong;
  LV['정악대금과 산조대금 — 같은 구조 다른 길이'] = F.daegeumTypes;
  LV['장식음과 시김새 — 앞치는 소리·뒤넘는 소리'] = F.jangSik;
  LV['청성곡 — 정악대금 독주 최고봉'] = F.cheongseonggok;
  LV['산조대금 — 농현·추성·퇴성 깊게'] = F.sanjo;
  LV['합주 기준음 — 대금이 불어 주는 임종·황종'] = F.tuning;
  LV['호흡과 장단 — 굿거리·세마치 민요 표현'] = F.jangdan;

  F['이 악기의 기본'] = F.daegeumBody;
  F['율명 — 12율과 저취·평취·역취'] = F.yulmyeong;
  F['정간보 읽기 — 井 안에 율명과 대강'] = F.jeonggan;
  F['대금의 구조 — 취구·청공·6지공·칠성공'] = F.daegeumBody;
  F['정악대금과 산조대금 — 같은 구조, 다른 길이'] = F.daegeumTypes;
  F['대금의 기본 — 음역·기준음·악보'] = F.daegeumBody;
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
      try { return typeof f === 'function' ? f('daegeum') : f; } catch (e) { return ''; }
    },
    has: function (kind, key) { return !!(REG[kind] && REG[kind][key]); },
    counts: function () { return { basic: Object.keys(REG.basic).length, gloss: Object.keys(REG.gloss).length, level: Object.keys(REG.level).length }; }
  };
})();
