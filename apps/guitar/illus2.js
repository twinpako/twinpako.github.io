/* 클래식기타 홈티처 1.33 — 용어·실전 연주·스트로크 삽화 (illus.js 뒤에 로드) */
(function () {
  'use strict';
  var G = window.GTILLUS;
  if (!G || !window.GTIL) return;
  var A = GTIL.A, A2 = GTIL.A2, INK = GTIL.INK, MUT = GTIL.MUT, LN = GTIL.LN, WARN = GTIL.WARN, OK = GTIL.OK,
      MID = GTIL.MID, SKY = GTIL.SKY, WOOD = GTIL.WOOD, WOODL = GTIL.WOODL, SKIN = GTIL.SKIN, SKINL = GTIL.SKINL, PAPER = GTIL.PAPER, DARK = GTIL.DARK;
  var T = GTIL.T, Ln = GTIL.Ln, Rc = GTIL.Rc, Ci = GTIL.Ci, El = GTIL.El, Pth = GTIL.Pth, arrow = GTIL.arrow, badge = GTIL.badge, wrap = GTIL.wrap;

  function mini(label, body, h) { return wrap('0 0 360 ' + (h || 150), label, body); }

  /* ================= 용어 삽화 ================= */
  var GL = {};
  GL['아포얀도'] = function () { return G.get('basic', '아포얀도와 알아이레'); };
  GL['알아이레'] = GL['아포얀도'];
  GL['아르페지오'] = function () {
    var s = '', ys = [42, 62, 82, 102, 122];
    for (var i = 0; i < 6; i++) s += Ln(60, 36 + i * 16, 330, 36 + i * 16, { c: LN, w: 1.3 });
    s += badge(120, 36 + 4 * 16, 10, 'p', { fs: 10 }); s += badge(170, 36 + 2 * 16, 10, 'i', { fs: 10 });
    s += badge(220, 36 + 1 * 16, 10, 'm', { fs: 10 }); s += badge(270, 36 + 0 * 16, 10, 'a', { fs: 10 });
    s += Pth('M120 52 L 170 68 L 220 68 L 270 44', { s: MID, w: 1.8, dash: '4 3', cls: 'il-dash' });
    s += T(20, 20, '화음을 한 음씩 펼쳐 치기 — p → i → m → a', { fs: 11, c: A, w: 700 });
    s += T(20, 146, 'am·E 등 화음에서 저음 p → 3번줄 i → 2번줄 m → 1번줄 a', { fs: 10, c: MUT });
    return mini('아르페지오 — 화음을 한 음씩 펼쳐 치기 (p-i-m-a)', s);
  };
  GL['스케일'] = function () {
    var s = '';
    for (var i = 0; i < 7; i++) s += Rc(28 + i * 44, 118 - i * 14, 32, 14 + i * 14, { rx: 3, f: i % 2 ? A2 : '#d7ebe3', s: A, w: 1 });
    s += T(20, 22, '음계 — 온음·반음 순서로 오르내리는 음의 사다리', { fs: 11, c: A, w: 700 });
    s += T(20, 142, 'C 장조: 도-레-미-파-솔-라-시-도 (미-파, 시-도가 반음)', { fs: 10, c: MUT });
    return mini('스케일 — 음계, 도레미파솔라시도의 사다리', s);
  };
  GL['바레'] = function () { return G.get('level', 'm3'); };
  GL['슬러'] = function () { return G.get('level', 'm2'); };
  GL['해머온'] = function () {
    var s = '';
    s += Rc(40, 50, 280, 40, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
    s += Ln(120, 50, 120, 90, { c: '#9c9c9c', w: 3.4 }); s += Ln(250, 50, 250, 90, { c: '#9c9c9c', w: 3.4 });
    s += badge(84, 70, 12, '0', { f: OK }); s += badge(190, 70, 12, '2', { f: A });
    s += Pth('M84 44 Q 136 16 186 42', { s: WARN, w: 2.4, cap: true, dash: '4 4', cls: 'il-dash' });
    s += arrow(180, 46, 190, 60, WARN, { w: 2 });
    s += T(20, 22, '해머온 — 왼손가락을 내리쳐 높은 음을 냄 (오른손 없이)', { fs: 11, c: A, w: 700 });
    s += T(20, 126, '0 → 2: 누르고 있던 손가락을 짧게 낙하해 2프렛을 칩니다', { fs: 10, c: MUT });
    return mini('해머온 — 손가락을 내리쳐 높은 음 내기', s);
  };
  GL['풀오프'] = function () {
    var s = '';
    s += Rc(40, 50, 280, 40, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
    s += Ln(120, 50, 120, 90, { c: '#9c9c9c', w: 3.4 }); s += Ln(250, 50, 250, 90, { c: '#9c9c9c', w: 3.4 });
    s += badge(170, 70, 12, '2', { f: A }); s += badge(290, 70, 12, '0', { f: OK });
    s += Pth('M172 42 Q 224 18 276 44', { s: WARN, w: 2.4, cap: true, dash: '4 4', cls: 'il-dash' });
    s += arrow(270, 48, 282, 60, WARN, { w: 2 });
    s += T(20, 22, '풀오프 — 누른 손가락을 아래로 튕겨 낮은 음을 냄', { fs: 11, c: A, w: 700 });
    s += T(20, 126, '2 → 0: 2프렛 손가락을 살짝 당겨 0(개방현)을 울립니다', { fs: 10, c: MUT });
    return mini('풀오프 — 손가락으로 튕겨 낮은 음 내기', s);
  };
  GL['포지션'] = function () {
    var s = '';
    s += Rc(20, 60, 320, 60, { rx: 6, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 12; i++) s += Ln(20 + i * 26.7, 60, 20 + i * 26.7, 120, { c: i === 0 ? '#fff' : (i === 5 ? WARN : '#b9b3a6'), w: i === 0 ? 4 : (i === 5 ? 3 : 1) });
    s += T(20 + 5 * 26.7, 48, 'Ⅴ포지션 (5프렛)', { fs: 10.5, c: WARN, w: 700, a: 'middle' });
    s += T(20, 22, '포지션 — 왼손 1번 손가락이 놓인 프렛', { fs: 11, c: A, w: 700 });
    s += T(20, 144, '1포지션 = 1프렛 · V포지션 = 5프렛 · VII = 7프렛', { fs: 10, c: MUT });
    return mini('포지션 — 왼손 1번 손가락이 놓인 프렛', s);
  };
  GL['시프트'] = function () { return G.get('level', 'm4'); };
  GL['가이드 핑거'] = function () {
    var s = '';
    s += Rc(30, 60, 300, 40, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 8; i++) s += Ln(30 + i * 37.5, 60, 30 + i * 37.5, 100, { c: '#9c9c9c', w: 2 });
    s += Ln(44, 80, 140, 80, { c: A, w: 2.6, cap: 'round' });
    s += badge(44, 80, 11, '1', { f: A }); s += badge(140, 80, 11, '1', { f: A });
    s += arrow(120, 106, 150, 106, WARN, { w: 2, dash: '4 4', cls: 'il-dash' });
    s += T(20, 22, '가이드 핑거 — 시프트할 때 줄에서 떼지 않고 미끄러지는 손가락', { fs: 10.5, c: A, w: 700 });
    s += T(20, 134, '줄을 누른 채 이동 → 마찰음·끊김 없이 포지션 이동', { fs: 10, c: MUT });
    return mini('가이드 핑거 — 줄에서 떼지 않고 미끄러지는 손가락', s);
  };
  GL['트레몰로'] = function () { return G.get('level', 'h1'); };
  GL['하모닉스'] = function () { return G.get('level', 'h3'); };
  GL['라스게아도'] = function () { return G.get('level', 'h5'); };
  GL['비브라토'] = function () {
    var s = '';
    s += Ln(30, 70, 330, 70, { c: LN, w: 2 });
    s += Pth('M30 70 Q 60 30 90 70 T 150 70 T 210 70 T 270 70 T 330 70', { s: A, w: 2.4, cap: true, cls: 'il-vibwave' });
    s += T(20, 22, '비브라토 — 누른 손가락을 줄 방향으로 작게 흔들어 음을 떨게 함', { fs: 10.5, c: A, w: 700 });
    s += T(20, 120, '손목·팔 전체가 아니라 손가락 관절로 폭과 속도를 일정하게', { fs: 10, c: MUT });
    s += T(20, 138, '기타는 줄을 옆으로(길이 방향) 흔들어요', { fs: 10, c: MUT });
    return mini('비브라토 — 손가락으로 음을 떨리게', s);
  };
  GL['글리산도'] = function () {
    var s = '';
    s += Rc(30, 60, 300, 40, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 10; i++) s += Ln(30 + i * 30, 60, 30 + i * 30, 100, { c: '#9c9c9c', w: 2 });
    s += arrow(56, 80, 300, 80, MID, { w: 2.6, dash: '5 4', cls: 'il-dash' });
    s += badge(56, 80, 11, '2', { f: A }); s += badge(300, 80, 11, '7', { f: A });
    s += T(20, 22, '글리산도 — 손가락을 미끄러뜨려 음을 이음 (2→7프렛)', { fs: 10.5, c: A, w: 700 });
    s += T(20, 132, '누른 채 미끄러지며 중간 음도 들리게 — 도착 음을 정확히', { fs: 10, c: MUT });
    return mini('글리산도 — 손가락을 미끄러뜨려 음을 잇기', s);
  };
  GL['피치카토'] = GL['라스게아도'];
  GL['탐보라'] = GL['라스게아도'];
  GL['폰티첼로'] = function () { return G.get('level', 'm6'); };
  GL['타스토'] = GL['폰티첼로'];
  GL['플랜팅'] = function () {
    var s = '';
    ['1번줄', '2번줄', '3번줄'].forEach(function (t, i) { s += T(20, 58 + i * 26, t, { fs: 10, c: MUT }); s += Ln(70, 54 + i * 26, 320, 54 + i * 26, { c: LN, w: 1.6 }); });
    s += badge(140, 40, 12, 'i', { fs: 12, cls: 'il-pulse' });
    s += badge(210, 40, 12, 'm', { fs: 12, cls: 'il-pulse' });
    s += T(20, 22, '플랜팅 — 치기 전 손가락을 미리 줄에 올려 두는 준비 동작', { fs: 10.5, c: A, w: 700 });
    s += T(20, 140, 'i·m을 1·2번줄에 미리 얹으면 첫 음부터 정확하고 고르게', { fs: 10, c: MUT });
    return mini('플랜팅 — 치기 전 손가락을 미리 줄에 올려 두기', s);
  };
  GL['다이나믹'] = function () {
    var s = '';
    s += T(20, 22, '다이나믹(셈여림) — 음량을 손가락 속도로 조절', { fs: 10.5, c: A, w: 700 });
    var d = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
    d.forEach(function (x, i) { s += T(48 + i * 52, 84, x, { fs: 12, c: i < 2 ? A : (i < 4 ? MID : WARN), w: 700, a: 'middle' }); });
    s += arrow(30, 100, 330, 100, MID, { w: 2 });
    s += T(20, 132, 'pp 아주 여리게 → ff 아주 세게 · 세게 = 힘주기(×) 속도(○)', { fs: 10, c: MUT });
    return mini('다이나믹 — pp에서 ff까지 셈여림', s);
  };
  GL['크레셴도/디크레셴도'] = function () {
    var s = '';
    s += Pth('M30 100 L 180 60 L 180 140 Z', { f: '#d7ebe3', s: A, w: 1.4 });
    s += Pth('M200 60 L 330 100 L 200 140', { f: 'none', s: WARN, w: 2, cap: true });
    s += T(20, 22, '크레셴도(◁ 점점 세게) · 디크레셴도(▷ 점점 여리게)', { fs: 10.5, c: A, w: 700 });
    s += T(20, 150, '한 음 안에서도 부풀렸다 줄이는 소리로 노래하듯', { fs: 9.5, c: MUT });
    return mini('크레셴도와 디크레셴도 — 점점 세게 / 점점 여리게', s, 160);
  };
  GL['카포'] = function () {
    var s = '';
    s += Rc(30, 60, 300, 42, { rx: 4, f: WOOD, s: WOODL, w: 1.4 });
    for (var i = 0; i <= 8; i++) s += Ln(30 + i * 37.5, 60, 30 + i * 37.5, 102, { c: '#9c9c9c', w: 2 });
    s += Rc(96, 54, 24, 54, { rx: 5, f: WARN, s: '#8f3d1f', w: 1.4 });
    s += T(108, 126, '2프렛 카포', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += T(20, 22, '카포 — 줄 전체를 눌러 조를 올리는 도구', { fs: 10.5, c: A, w: 700 });
    s += T(20, 148, '2프렛 카포 = 실제 소리 전체가 한 온음(2반음) 높아짐', { fs: 10, c: MUT });
    return mini('카포 — 줄 전체를 눌러 조를 올리는 도구', s);
  };
  GL['뮤트/댐핑'] = function () {
    var s = '';
    var ys = [44, 64, 84, 104, 124];
    for (var i = 0; i < 5; i++) s += Ln(40, ys[i], 320, ys[i], { c: LN, w: 1.5 });
    s += Rc(56, 110, 86, 34, { rx: 14, f: SKIN, s: SKINL, w: 1.4 });
    s += T(99, 130, '손바닥', { fs: 10, c: MUT, a: 'middle' });
    s += Pth('M190 44 Q 214 60 190 84', { s: A, w: 1.8, dash: '3 3' });
    s += T(208, 70, '울리면 안 되는 줄을 살짝 막아요', { fs: 10, c: MUT });
    s += T(20, 22, '뮤트/댐핑 — 울리면 안 되는 줄(특히 저음)을 손으로 멈춤', { fs: 10.5, c: A, w: 700 });
    return mini('뮤트·댐핑 — 울리면 안 되는 줄을 손으로 멈춤', s);
  };
  GL['BPM'] = function () {
    var s = '';
    s += Pth('M180 42 L 120 128 L 240 128 Z', { f: '#d7ebe3', s: A, w: 1.6 });
    s += Ln(180, 120, 232, 66, { c: WARN, w: 3, cap: 'round', cls: 'il-metro' });
    s += T(180, 72, '♩=60', { fs: 11, c: A, w: 700, a: 'middle' });
    s += T(20, 22, 'BPM — 1분당 박 수. 메트로놈 속도 ♩=60이면 1초에 1박', { fs: 10.5, c: A, w: 700 });
    s += T(20, 146, '60 → 80 → 100 — 틀리지 않으면 4씩 올리기', { fs: 10, c: MUT });
    return mini('BPM — 1분당 박 수, 메트로놈 속도', s);
  };
  GL['마디'] = function () {
    var s = '';
    s += Ln(30, 70, 330, 70, { c: LN, w: 1.4 }); s += Ln(30, 100, 330, 100, { c: LN, w: 1.4 });
    s += Ln(30, 48, 30, 122, { c: INK, w: 2 }); s += Ln(130, 48, 130, 122, { c: INK, w: 2 }); s += Ln(240, 48, 240, 122, { c: INK, w: 2 }); s += Ln(330, 48, 330, 122, { c: INK, w: 2 });
    s += T(80, 60, '1마디', { fs: 10, c: A, w: 700, a: 'middle' }); s += T(185, 60, '2마디', { fs: 10, c: A, w: 700, a: 'middle' }); s += T(285, 60, '3마디', { fs: 10, c: A, w: 700, a: 'middle' });
    for (var i = 0; i < 4; i++) { s += El(56 + i * 24, 86, 5, 3.6, { f: INK, rot: -20 }); s += Ln(60 + i * 24, 86, 60 + i * 24, 72, { c: INK, w: 1.2 }); }
    s += T(20, 22, '마디 — 세로줄로 나뉜 박자 단위 (4/4는 한 마디 4박)', { fs: 10.5, c: A, w: 700 });
    s += T(20, 146, '세로줄이 마디의 경계 — 반복·구간 연습은 마디 번호로', { fs: 10, c: MUT });
    return mini('마디 — 세로줄로 나뉜 박자 단위', s);
  };
  GL['반복 기호'] = function () {
    var s = '';
    s += Ln(30, 70, 330, 70, { c: LN, w: 1.4 }); s += Ln(30, 100, 330, 100, { c: LN, w: 1.4 });
    s += Ln(70, 48, 70, 122, { c: INK, w: 2 }); s += Ln(80, 48, 80, 122, { c: INK, w: 2 }); s += Ci(70, 62, 3, { f: INK }); s += Ci(70, 86, 3, { f: INK });
    s += Ln(280, 48, 280, 122, { c: INK, w: 2 }); s += Ln(290, 48, 290, 122, { c: INK, w: 2 }); s += Ci(290, 62, 3, { f: INK }); s += Ci(290, 86, 3, { f: INK });
    s += Pth('M80 132 Q 180 158 280 132', { s: A, w: 2, dash: '4 3', cls: 'il-dash' });
    s += arrow(276, 134, 284, 128, A, { w: 1.8 });
    s += T(180, 60, '‖: … :‖  구간 반복', { fs: 11, c: A, w: 700, a: 'middle' });
    s += T(20, 22, '반복 기호 — ‖: :‖ 구간 반복, D.C. 처음부터, D.S. 세뇨부터', { fs: 10.5, c: A, w: 700 });
    return mini('반복 기호 — ‖: :‖ 구간 반복', s, 160);
  };
  GL['에튀드'] = function () { return G.get('level', 'm7'); };
  GL['아고긱'] = function () { return GL['다이나믹']; };
  GL['루바토'] = function () { return GL['다이나믹']; };
  GL['아 템포'] = function () { return GL['BPM']; };
  GL['리타르단도'] = function () { return GL['BPM']; };
  GL['페르마타'] = function () { return GL['다이나믹']; };
  GL['보이싱'] = function () { return GL['다이나믹']; };

  Object.keys(GL).forEach(function (k) { G.reg('gloss', k, GL[k]); });

  /* ================= 실전 연주 ================= */
  var PF = {};
  PF['악보 분석부터'] = function () {
    var s = '';
    s += T(20, 22, '악보를 먼저 3가지로 표시 — 구조(A–B–A), 클라이맥스, 숨 쉬는 곳', { fs: 10.5, c: A, w: 700 });
    ['A', 'B', 'A'].forEach(function (x, i) { s += Rc(30 + i * 104, 46, 96, 36, { rx: 8, f: i === 1 ? '#fff1e6' : A2, s: i === 1 ? WARN : A, w: 1.4 }); s += T(78 + i * 104, 69, x + ' 구간', { fs: 12, c: i === 1 ? WARN : A, w: 700, a: 'middle' }); });
    s += T(20, 106, '★ 어려운 마디 3곳에 별표 · 클라이맥스는 동그라미', { fs: 10.5, c: WARN, w: 700 });
    s += T(20, 126, '구조를 알면 같은 구간을 한 번만 정확히 익히면 돼요', { fs: 10, c: MUT });
    return mini('악보 분석 — 구조·클라이맥스·숨 쉬는 곳 표시', s, 140);
  };
  PF['느리게 → 부분 → 전체'] = function () {
    var s = '';
    var steps = [['60%', 0], ['80%', 1], ['100%', 2]];
    steps.forEach(function (st, i) {
      s += Rc(36 + i * 100, 56, 84, 44, { rx: 8, f: i === 2 ? A : A2, s: A, w: 1.4 });
      s += T(78 + i * 100, 83, st[0], { fs: 14, c: i === 2 ? '#fff' : A, w: 700, a: 'middle' });
    });
    s += arrow(122, 78, 134, 78, MID, { w: 2 }); s += arrow(222, 78, 234, 78, MID, { w: 2 });
    s += T(20, 22, '느린 속도 → 어려운 마디 앞뒤 1마디 루프 → 전체', { fs: 10.5, c: A, w: 700 });
    s += T(20, 126, '60% → 80% → 100% · 틀리면 10% 낮추기 (앱의 속도·구간 반복)', { fs: 10, c: MUT });
    return mini('느리게 → 부분 → 전체 — 60→80→100%', s, 140);
  };
  PF['외워서 치기'] = function () {
    var s = '';
    ['화음 이름', '운지 모양', '소리로 듣기'].forEach(function (t, i) { s += badge(58 + i * 120, 66, 14, '✓', { fs: 12, f: i % 2 ? MID : A }); s += T(58 + i * 120, 98, t, { fs: 10.5, c: INK, w: 700, a: 'middle' }); });
    s += T(20, 22, '3중 암기 — 손 기억만 믿지 말고 화음 이름·운지·소리로', { fs: 10.5, c: A, w: 700 });
    s += T(20, 128, '아무 마디부터 시작할 수 있으면 완성', { fs: 10, c: MUT });
    return mini('외워서 치기 — 화음 이름·운지·소리 3중 암기', s, 140);
  };
  PF['실수 리커버리'] = function () {
    var s = '';
    var beats = ['1', '2', '3', '4', '1', '2'];
    beats.forEach(function (b, i) { s += badge(48 + i * 48, 66, 13, b, { fs: 11, f: i === 2 ? WARN : A, cls: i === 2 ? 'il-pulse' : '' }); });
    s += T(48 + 2 * 48, 102, '✗ 실수', { fs: 10, c: WARN, w: 700, a: 'middle' });
    s += arrow(48 + 2 * 48 + 14, 66, 48 + 3 * 48 - 14, 66, MID, { w: 2 });
    s += T(48 + 3 * 48, 102, '다음 박 1에 들어가기', { fs: 10, c: MID, w: 700, a: 'middle' });
    s += T(20, 22, '실수해도 박을 멈추지 않기 — 메트로놈 켜고 다음 마디 1박에 들어가기', { fs: 10.5, c: A, w: 700 });
    s += T(20, 128, '멈추면 리듬이 끊겨요 · 실수는 그냥 지나가게', { fs: 10, c: MUT });
    return mini('실수 리커버리 — 멈추지 말고 다음 박에 들어가기', s, 140);
  };
  PF['모의 연주'] = function () {
    var s = '';
    ['인사', '조율', '3초 정적', '연주', '인사'].forEach(function (t, i) { s += Rc(24 + i * 66, 58, 58, 34, { rx: 8, f: i === 3 ? A : A2, s: A, w: 1.2 }); s += T(53 + i * 66, 79, t, { fs: 9.5, c: i === 3 ? '#fff' : A, w: 700, a: 'middle' }); });
    s += T(20, 22, '모의 연주 — 녹화로 처음부터 끝까지 한 번에', { fs: 10.5, c: A, w: 700 });
    s += T(20, 126, '인사 → 조율 → 3초 정적 → 연주 → 인사 (실전과 똑같이)', { fs: 10, c: MUT });
    return mini('모의 연주 — 인사·조율·3초 정적·연주·인사', s, 140);
  };
  PF['긴장 관리'] = function () {
    var s = '';
    s += Ci(120, 78, 44, { f: A2, s: A, w: 1.6, cls: 'il-breathe' });
    s += T(120, 74, '4초', { fs: 14, c: A, w: 700, a: 'middle' }); s += T(120, 92, '들이쉬고', { fs: 10, c: MUT, a: 'middle' });
    s += Ci(240, 78, 44, { f: '#fff1e6', s: WARN, w: 1.6 });
    s += T(240, 74, '6초', { fs: 14, c: WARN, w: 700, a: 'middle' }); s += T(240, 92, '내쉬기', { fs: 10, c: MUT, a: 'middle' });
    s += arrow(168, 78, 192, 78, MID, { w: 2 });
    s += T(20, 22, '긴장 관리 — 4초 들이쉬고 6초 내쉬기 3회, 손을 따뜻하게', { fs: 10.5, c: A, w: 700 });
    s += T(20, 146, '첫 4마디를 특히 많이 연습 — 시작이 편하면 끝까지 편해요', { fs: 10, c: MUT });
    return mini('긴장 관리 — 4초 들이쉬고 6초 내쉬기', s, 156);
  };
  PF['동호회 합주'] = function () {
    var s = '';
    ['내 파트', '파트너'].forEach(function (t, i) { s += Rc(40, 46 + i * 34, 150, 26, { rx: 6, f: i ? '#fff1e6' : A2, s: i ? WARN : A, w: 1.2 }); s += T(115, 63 + i * 34, t, { fs: 10, c: i ? WARN : A, w: 700, a: 'middle' }); });
    for (var b = 0; b < 4; b++) { s += Ln(220 + b * 30, 44, 220 + b * 30, 120, { c: '#c9c3b5', w: 1 }); s += T(235 + b * 30, 74, String(b + 1), { fs: 10, c: MUT, a: 'middle' }); }
    s += Ln(220, 44, 340, 44, { c: '#c9c3b5', w: 1 }); s += Ln(220, 120, 340, 120, { c: '#c9c3b5', w: 1 });
    s += T(20, 22, '동호회 합주 — 다른 파트를 들으며 박 맞추기', { fs: 10.5, c: A, w: 700 });
    s += T(20, 150, '메트로놈 대신 파트너 녹음을 틀고 연습 → 같은 박을 세며', { fs: 10, c: MUT });
    return mini('동호회 합주 — 다른 파트를 들으며 박 맞추기', s, 160);
  };
  PF['추천 레퍼토리 순서'] = function () {
    var s = '';
    var items = ['작은별·환희의 송가', '로망스', '카르카시 안단티노', '소르 왈츠·에튀드', '타레가 눈물·아델리타', '바리오스 대성당', '알함브라의 추억'];
    items.forEach(function (t, i) { s += Rc(20 + (i % 4) * 82, 44 + Math.floor(i / 4) * 42, 76, 32, { rx: 6, f: i === 6 ? A : A2, s: A, w: 1.2 }); s += T(58 + (i % 4) * 82, 64 + Math.floor(i / 4) * 42, String(i + 1), { fs: 10, c: i === 6 ? '#fff' : A, w: 700, a: 'middle' }); });
    s += T(20, 22, '입문 → 중급 → 고급 순서로 난이도를 올려요', { fs: 10.5, c: A, w: 700 });
    s += T(20, 138, '① 작은별 → ② 로망스 → ③ 카르카시 → … → ⑦ 알함브라(트레몰로)', { fs: 9.5, c: MUT });
    return mini('추천 레퍼토리 순서 — 입문에서 알함브라까지', s, 150);
  };
  Object.keys(PF).forEach(function (k) { G.reg('perf', k, PF[k]); });

  /* ================= 스트로크 삽화 ================= */
  var STRUMS = ['↓ ↓ ↑ ↑ ↓ ↑', '↓ ↑ ↓ ↑', '↓ ↓ ↓ ↑', '↓ · ↑ ↓ ↑', '↓ ↑↑ ↓ ↑', '↓ ↓ ↑ ↓ ↑'];
  function strumSvg(idx) {
    var p = STRUMS[idx] || STRUMS[0];
    var toks = p.split(' ');
    var s = '';
    s += T(20, 22, '스트로크 ' + (idx + 1) + ' — ' + p, { fs: 11.5, c: A, w: 700 });
    var n2 = toks.length;
    var step = Math.min(46, 300 / Math.max(n2, 1));
    var x0 = 150 - (n2 * step) / 2;
    // 기타 줄 3개 배경
    for (var i = 0; i < 3; i++) s += Ln(30, 70 + i * 14, 330, 70 + i * 14, { c: LN, w: 1.2 });
    toks.forEach(function (t, i) {
      var x = x0 + i * step + step / 2;
      if (t === '·') { s += Ci(x, 84, 4, { f: '#c9c3b5' }); s += T(x, 112, '쉼', { fs: 8.5, c: MUT, a: 'middle' }); return; }
      if (t.indexOf('↓') >= 0) {
        s += Pth('M' + x + ' 48 L ' + x + ' 72', { s: A, w: 2.6, cap: true });
        s += Pth('M' + x + ' 80 L ' + (x - 7) + ' 68 L ' + (x + 7) + ' 68 Z', { f: A });
      } else {
        s += Pth('M' + x + ' 78 L ' + x + ' 56', { s: WARN, w: 2.6, cap: true });
        s += Pth('M' + x + ' 48 L ' + (x - 7) + ' 60 L ' + (x + 7) + ' 60 Z', { f: WARN });
      }
      var extra = t.length > 1 ? t.match(/[↑↓]/g) : null;
      if (extra) s += T(x, 116, t, { fs: 9, c: WARN, w: 700, a: 'middle' });
    });
    s += T(20, 150, '↓ = 아래로 긁기(다운, 손톱 등) · ↑ = 위로 긁기(업, 엄지) · · = 쉼', { fs: 10, c: MUT });
    return wrap('0 0 360 164', '스트로크 ' + (idx + 1) + ' — ' + p, s);
  }
  for (var k = 0; k < 6; k++) (function (i) { G.reg('strum', String(i), function () { return strumSvg(i); }); })(k);
  // 코드 전환 연습
  G.reg('strum', 'trans', function () {
    var s = '';
    ['C', 'G', 'Am', 'Em', 'F', 'C'].forEach(function (c, i) {
      var x = 34 + i * 54;
      s += badge(x, 66, 15, c, { fs: 10, f: i === 4 ? WARN : A });
      if (i < 5) s += arrow(x + 17, 66, x + 37, 66, MID, { w: 1.8 });
    });
    s += T(20, 22, '코드 전환 — 4박 누르고 1박 안에 다음 코드로', { fs: 10.5, c: A, w: 700 });
    s += T(20, 116, '공통 손가락은 줄에서 떼지 않고 미끄러지듯 이동', { fs: 10, c: MUT });
    s += T(20, 136, '옆 줄을 건드리는 손가락을 찾아 손끝을 세우기', { fs: 10, c: MUT });
    return wrap('0 0 360 150', '코드 전환 연습 — C→G→Am→Em→F→C', s);
  });
})();
