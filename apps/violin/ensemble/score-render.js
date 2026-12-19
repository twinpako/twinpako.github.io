/* ==========================================================================
   악보 서재 — 오선보 · 타브 그리기
   --------------------------------------------------------------------------
   편곡한 곡을 화면에 그립니다. 마디 하이라이트와 재생 위치(세로선)까지
   그 자리에서 갱신하므로, 악보를 보면서 바로 재생할 수 있습니다.

   바깥으로 내보내는 것: window.ScoreRender
     ScoreRender.draw(box, score, opts)          → 그린 결과(view)
     ScoreRender.focus(view, measure, beatFrac)  현재 마디로 스크롤 + 재생선
     ScoreRender.clearFocus(view)
     ScoreRender.svgOfSystem(view, i)            PDF 내보내기용 SVG 문자열
   ========================================================================== */
(function (global) {
  'use strict';

  var S = global.Score;
  var DIA = S.DIA;
  var KEY_SHARPS = [3, 0, 4, 1, 5, 2, 6];
  var KEY_FLATS = [6, 2, 5, 1, 4, 0, 3];
  /* 1.7.6 — 임시표·조표를 제대로 그리기 위한 음이름 철자(step 0=C..6=B, acc ±1) */
  var PC_STEP_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  var PC_ACC_SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
  var PC_STEP_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
  var PC_ACC_FLAT = [0, -1, -1, 0, 0, 0, -1, -1, 0, 0, -1, 0];

  function keyOfPart(view, p) {
    return (p && typeof p.key === 'number') ? p.key : ((view.score && view.score.key) || 0);
  }
  function keyAlterOf(fifths) {
    var a = [0, 0, 0, 0, 0, 0, 0];
    var f = fifths || 0, n = Math.min(7, Math.abs(f));
    var order = f > 0 ? KEY_SHARPS : KEY_FLATS;
    for (var i = 0; i < n; i++) a[order[i]] = f > 0 ? 1 : -1;
    return a;
  }
  function spellOf(midi, fifths) {
    var flat = (fifths || 0) < 0;
    var m = Math.round(midi), pc = ((m % 12) + 12) % 12, oct = Math.floor(m / 12) - 1;
    var step = (flat ? PC_STEP_FLAT : PC_STEP_SHARP)[pc];
    var acc = (flat ? PC_ACC_FLAT : PC_ACC_SHARP)[pc];
    return { step: step, acc: acc, oct: oct, dia: oct * 7 + step, pc: pc };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function fx(v) { return (Math.round(v * 10) / 10).toFixed(1); }

  function clefOf(part) {
    if (part.clef === 'grand' || (S.isGrandInst && S.isGrandInst(part.inst))) return 'grand';
    if (part.clef === 'perc' || part.inst === 'drums') return 'perc';
    if (part.clef === 'bass') return 'bass';
    if (part.clef === 'alto' || part.inst === 'viola') return 'alto';
    return 'treble';
  }
  var BOTTOM_DIA = { treble: 30, bass: 18, perc: 30 };

  /* ---------------------------------------------------------------- 그리기 */

  function draw(box, score, opts) {
    opts = opts || {};
    if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
    box.innerHTML = '';
    var width = Math.max(240, (opts.width || box.clientWidth || 360));
    var wide = width >= 660;
    var space = opts.space || (wide ? 7.4 : 5.8);
    var parts = (score.parts || []).filter(function (p) {
      return !opts.hideParts || opts.hideParts.indexOf(p.id) < 0;
    });
    if (!parts.length) parts = (score.parts || []).slice(0, 1);
    var nbars = 0;
    parts.forEach(function (p) { nbars = Math.max(nbars, (p.measures || []).length); });
    if (!nbars) nbars = 1;

    var perRow = opts.perRow || defaultPerRow(width, parts.length);
    var leftPad = space * 9.0;
    var rightPad = space * 0.8;
    var innerW = width - leftPad - rightPad;
    var mW = innerW / perRow;

    var view = {
      score: score, opts: opts, width: width, space: space, perRow: perRow,
      systems: [], measureCount: nbars, parts: parts, box: box,
      leftPad: leftPad, rightPad: rightPad, innerW: innerW, mW: mW,
      highlight: -2, scrollBox: opts.scrollBox || null
    };

    for (var start = 0, i = 0; start < nbars; start += perRow, i++) {
      view.systems.push(makeSystem(view, parts, start, Math.min(perRow, nbars - start), i));
    }
    view.systems.forEach(function (sys) { box.appendChild(sys.el); });
    return view;
  }

  function defaultPerRow(width, nParts) {
    if (nParts >= 4) return width >= 900 ? 3 : (width >= 620 ? 2 : 1);
    if (nParts === 3) return width >= 820 ? 3 : (width >= 520 ? 2 : 1);
    if (nParts === 2) return width >= 760 ? 4 : (width >= 460 ? 3 : 2);
    return width >= 900 ? 4 : (width >= 560 ? 3 : 2);
  }

  function partMetrics(part, o, space) {
    var clef = clefOf(part);
    var hasTab = o.showTab !== false && part.strings && part.strings.length;
    var staffH = clef === 'grand' ? 10 : 4;       // 줄 사이 4칸(+1)
    var isGuitarTab = !!(hasTab && (part.inst === 'guitar' || part.inst === 'eguitar' || part.inst === 'cguitar'));
    var chordLaneH = (isGuitarTab && o.showChords !== false) ? 6.6 : 0;
    var tabOffset = hasTab ? staffH + (chordLaneH ? 1.0 + chordLaneH + 0.7 : 2.0) : 0;
    var h = staffH + 1.2;
    if (hasTab) h = tabOffset + (part.strings.length - 1) + 1.2;
    return {
      clef: clef, hasTab: hasTab, staffH: staffH, height: h,
      tabLines: hasTab ? part.strings.length : 0,
      isGuitarTab: isGuitarTab, chordLaneH: chordLaneH, tabOffset: tabOffset
    };
  }

  function makeSystem(view, parts, start, count, index) {
    var s = view.space;
    var metrics = parts.map(function (p) { return partMetrics(p, view.opts, s); });
    var chordH = view.opts.showChords === false ? 0.4 : 1.7;
    var topPad = chordH + 1.6;
    var gap = 1.8;
    var totalH = topPad + metrics.reduce(function (a, m) { return a + m.height + gap; }, 0) + 1.0;
    var totalW = view.leftPad + view.mW * count + view.rightPad;

    var out = [];
    out.push('<svg class="score-svg" viewBox="0 0 ' + fx(totalW) + ' ' + fx(totalH * s) +
      '" width="' + fx(totalW) + '" height="' + fx(totalH * s) +
      '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc((view.score.title || '악보')) + '">');

    /* 하이라이트(재생 중인 마디) */
    var hl = '';
    for (var h = 0; h < count; h++) {
      var hx = view.leftPad + h * view.mW;
      hl += '<rect class="mhl" x="' + fx(hx + 0.6) + '" y="' + fx((topPad - 1.2) * s) +
        '" width="' + fx(view.mW - 1.2) + '" height="' + fx((totalH - topPad - 0.4) * s) +
        '" rx="2" data-m="' + (start + h) + '"/>';
    }
    out.push('<g class="hl-layer">' + hl + '</g>');

    var chords = chordsForSystem(view, start, count);
    var y = topPad;
    var staffTops = [];

    parts.forEach(function (p, pi) {
      var mt = metrics[pi];
      var pkey = keyOfPart(view, p);
      var top = y;
      staffTops.push(top);
      var bottom = top + mt.staffH;
      var tabTop = top + mt.tabOffset;

      /* 이름표 */
      out.push('<text class="pname" x="' + fx(view.leftPad - s * 0.9) + '" y="' + fx((top + 1.25) * s) +
        '" text-anchor="end">' + esc(labelOf(p)) + '</text>');

      if (mt.clef === 'grand') {
        staffLines(out, view.leftPad, view.leftPad + view.mW * count, top, 5, s);
        staffLines(out, view.leftPad, view.leftPad + view.mW * count, top + 6, 5, s);
        out.push(clefSvg('treble', view.leftPad + s * 0.5, top + 3, s));
        out.push(clefSvg('bass', view.leftPad + s * 0.5, top + 6 + 1, s));
        out.push(keySigSvg(view, top + 3, s, view.leftPad + s * 1.55, pkey));
        out.push(keySigSvg(view, top + 6 + 3, s, view.leftPad + s * 1.55, pkey));
        /* 두 줄을 한 세트로 묶는 왼쪽 브레이스 */
        out.push('<path class="grand-brace" d="M' + fx(view.leftPad - s * 0.25) + ' ' + fx(top * s) +
          ' C' + fx(view.leftPad - s * 1.05) + ' ' + fx((top + 2.2) * s) + ' ' +
          fx(view.leftPad - s * 0.55) + ' ' + fx((top + 4.2) * s) + ' ' +
          fx(view.leftPad - s * 1.25) + ' ' + fx((top + 5) * s) +
          ' C' + fx(view.leftPad - s * 0.55) + ' ' + fx((top + 5.8) * s) + ' ' +
          fx(view.leftPad - s * 1.05) + ' ' + fx((top + 7.8) * s) + ' ' +
          fx(view.leftPad - s * 0.25) + ' ' + fx((top + 10) * s) + '"/>');
      } else if (mt.clef === 'perc') {
        out.push('<line class="staff" x1="' + fx(view.leftPad) + '" y1="' + fx((top + 2) * s) + '" x2="' +
          fx(view.leftPad + view.mW * count) + '" y2="' + fx((top + 2) * s) + '"/>');
        out.push(clefSvg('perc', view.leftPad + s * 0.9, top + 2, s));
      } else {
        staffLines(out, view.leftPad, view.leftPad + view.mW * count, top, 5, s);
        var clefY = mt.clef === 'bass' ? top + 1 : (mt.clef === 'alto' ? top + 2 : top + 3);
        out.push(clefSvg(mt.clef, view.leftPad + s * 0.5, clefY, s));
        out.push(keySigSvg(view, clefY, s, view.leftPad + s * 1.55, pkey));
      }

      if (mt.hasTab) {
        var n = p.strings.length;
        for (var k = 0; k < n; k++) {
          out.push('<line class="staff tab" x1="' + fx(view.leftPad) + '" y1="' + fx((tabTop + k) * s) +
            '" x2="' + fx(view.leftPad + view.mW * count) + '" y2="' + fx((tabTop + k) * s) + '"/>');
        }
        out.push('<text class="tabclef" x="' + fx(view.leftPad - s * 0.35) + '" y="' + fx((tabTop + 0.55) * s) + '" text-anchor="end">TAB</text>');
        if (mt.chordLaneH) {
          out.push('<text class="chordlab" x="' + fx(view.leftPad - s * 0.35) + '" y="' +
            fx((top + mt.staffH + 2.0) * s) + '" text-anchor="end">코드</text>');
        }
      }

      /* 마디선 */
      for (var b = 1; b <= count; b++) {
        var bx = view.leftPad + b * view.mW;
        var endY = mt.hasTab ? tabTop + p.strings.length - 1 : bottom;
        var cls = (b === count) ? 'staff bar-end' : 'staff bar';
        out.push('<line class="' + cls + '" x1="' + fx(bx) + '" y1="' + fx(top * s - (pi === 0 ? chordH * s * 0.5 : 0)) +
          '" x2="' + fx(bx) + '" y2="' + fx(endY * s) + '"/>');
      }
      out.push('<line class="staff bar" x1="' + fx(view.leftPad) + '" y1="' + fx(top * s) +
        '" x2="' + fx(view.leftPad) + '" y2="' + fx((mt.hasTab ? tabTop + p.strings.length - 1 : bottom) * s) + '"/>');

      /* 마디별 내용 */
      for (var mi = 0; mi < count; mi++) {
        var abs = start + mi;
        var m = p.measures[abs] || { ts: [4, 4], beats: [{ d: 4, rest: true, notes: [] }] };
        m.__first = (mi === 0);
        var x0 = view.leftPad + mi * view.mW;
        if (pi === 0) {
          out.push('<text class="mnum" x="' + fx(x0 + s * 0.35) + '" y="' + fx((topPad - 1.0) * s) + '">' + (abs + 1) + '</text>');
          if (view.opts.showChords !== false && chords[mi] &&
              !metrics.some(function (mm) { return mm.chordLaneH; })) {
            out.push('<text class="chord" x="' + fx(x0 + s * 0.55) + '" y="' + fx((topPad - 1.05) * s) + '">' + esc(chords[mi]) + '</text>');
          }
          var prevTs = abs > 0 ? (p.measures[abs - 1] || {}).ts : null;
          if (abs === 0 || (prevTs && prevTs.join('/') !== m.ts.join('/'))) {
            var keyN = Math.min(7, Math.abs(pkey || 0));
            var tsx = x0 + s * (3.15 + keyN * 0.55);
            out.push('<text class="tsig" x="' + fx(tsx) + '" y="' + fx((top + 1.7) * s) + '">' + m.ts[0] + '</text>');
            out.push('<text class="tsig" x="' + fx(tsx) + '" y="' + fx((top + 3.7) * s) + '">' + m.ts[1] + '</text>');
          }
        }
        var items = collectNotes(view, p, m, x0, mt, top, tabTop, s);
        if (mt.chordLaneH) out.push(guitarChordLaneSvg(view, p, m, abs, x0, mt, top, tabTop, s));
        out.push(renderNotes(view, items, mt, top, tabTop, s, p));
      }
      y = top + mt.height + gap;
    });

    /* 왼쪽 묶음선 */
    if (parts.length > 1) {
      var t0 = staffTops[0], tLast = staffTops[staffTops.length - 1];
      var lastM = metrics[metrics.length - 1];
      out.push('<line class="brace" x1="' + fx(view.leftPad - s * 0.9) + '" y1="' + fx(t0 * s) +
        '" x2="' + fx(view.leftPad - s * 0.9) + '" y2="' + fx((tLast + (lastM.hasTab ? lastM.height - 1 : lastM.staffH)) * s) + '"/>');
    }

    out.push('</svg>');
    var el = document.createElement('div');
    el.className = 'score-sys';
    el.innerHTML = out.join('');
    return { el: el, index: index, start: start, count: count };
  }

  /* 첫 마디 앞머리(음자리표·조표·박자표) 폭 */
  function headWidth(view, s, fifths) {
    var kv = (typeof fifths === 'number') ? fifths : (view.score.key || 0);
    var key = Math.min(7, Math.abs(kv));
    return s * (4.5 + key * 0.55);
  }

  function staffLines(out, x1, x2, top, n, s) {
    for (var i = 0; i < n; i++) {
      out.push('<line class="staff" x1="' + fx(x1) + '" y1="' + fx((top + i) * s) +
        '" x2="' + fx(x2) + '" y2="' + fx((top + i) * s) + '"/>');
    }
  }

  function labelOf(p) {
    if (p.inst === 'drums') return 'Drs.';
    var I = S.instOf(p.inst);
    return (p.name && p.name.length <= 4) ? p.name : I.short;
  }

  /* 음자리표 — 글꼴에 음악 기호가 없어 직접 그립니다 */
  function clefSvg(kind, x, gline, s) {
    function X(v) { return fx(x + v * s * 0.86); }
    function Y(v) { return fx((gline + v) * s); }
    if (kind === 'perc') {
      return '<g class="clef"><path d="M' + X(0.35) + ' ' + Y(-1.1) + ' L' + X(0.35) + ' ' + Y(1.1) +
        ' M' + X(1.0) + ' ' + Y(-1.1) + ' L' + X(1.0) + ' ' + Y(1.1) + '"/></g>';
    }
    if (kind === 'alto') {
      /* 알토 음자리표 — 셋째 줄(가운데)에 놓이는 C 자리표 */
      return '<g class="clef"><path d="M' + X(1.45) + ' ' + Y(-2.05) + ' L' + X(1.45) + ' ' + Y(2.05) + '"/>' +
        '<path d="M' + X(0.55) + ' ' + Y(-0.62) + ' C' + X(1.30) + ' ' + Y(-1.15) + ' ' + X(2.05) + ' ' + Y(-0.55) + ' ' + X(2.05) + ' ' + Y(0) + '"/>' +
        '<path d="M' + X(2.05) + ' ' + Y(0) + ' C' + X(2.05) + ' ' + Y(0.55) + ' ' + X(1.30) + ' ' + Y(1.15) + ' ' + X(0.55) + ' ' + Y(0.62) + '"/></g>';
    }
    if (kind === 'bass') {
      return '<g class="clef"><path d="M' + X(0.05) + ' ' + Y(-0.35) +
        ' C' + X(1.10) + ' ' + Y(-0.75) + ' ' + X(1.40) + ' ' + Y(0.55) + ' ' + X(0.95) + ' ' + Y(1.45) +
        ' C' + X(0.68) + ' ' + Y(2.00) + ' ' + X(0.36) + ' ' + Y(2.25) + ' ' + X(0.30) + ' ' + Y(2.70) + '"/>' +
        '<circle class="dotfill" cx="' + X(1.58) + '" cy="' + Y(0.12) + '" r="' + fx(0.24 * s) + '"/>' +
        '<circle class="dotfill" cx="' + X(1.58) + '" cy="' + Y(1.12) + '" r="' + fx(0.24 * s) + '"/></g>';
    }
    /* 높은음자리(G) — 나선 배 + 줄기 + 아래 갈고리를 한 붓으로 */
    var cx = -0.16, cy = 0.02, r0 = 1.12, r1 = 0.16, turns = 1.22, a0 = -0.5;
    var sx = cx + Math.cos(a0) * r0, sy = cy + Math.sin(a0) * r0;
    var d = 'M' + X(0.05) + ' ' + Y(1.85) +
      ' C' + X(-0.02) + ' ' + Y(2.45) + ' ' + X(-0.35) + ' ' + Y(2.75) + ' ' + X(-0.60) + ' ' + Y(2.50) +
      ' C' + X(-0.72) + ' ' + Y(2.35) + ' ' + X(-0.60) + ' ' + Y(2.18) + ' ' + X(-0.42) + ' ' + Y(2.25) +
      ' M' + X(0.05) + ' ' + Y(1.85) +
      ' C' + X(0.10) + ' ' + Y(0.6) + ' ' + X(0.02) + ' ' + Y(-1.4) + ' ' + X(0.10) + ' ' + Y(-3.30) +
      ' C' + X(0.62) + ' ' + Y(-3.85) + ' ' + X(1.18) + ' ' + Y(-3.05) + ' ' + X(1.05) + ' ' + Y(-2.05) +
      ' C' + X(0.98) + ' ' + Y(-1.20) + ' ' + X(0.95) + ' ' + Y(-0.65) + ' ' + X(sx) + ' ' + Y(sy);
    for (var i = 1; i <= 60; i++) {
      var t = i / 60, ang = a0 + t * turns * Math.PI * 2, r = r0 + (r1 - r0) * Math.pow(t, 0.9);
      d += ' L' + X(cx + Math.cos(ang) * r) + ' ' + Y(cy + Math.sin(ang) * r);
    }
    return '<g class="clef gclef"><path d="' + d + '"/></g>';
  }

  function keySigSvg(view, gline, s, x0, fifthsIn) {
    var fifths = (typeof fifthsIn === 'number') ? fifthsIn : (view.score.key || 0);
    if (!fifths) return '';
    var order = fifths > 0 ? KEY_SHARPS : KEY_FLATS;
    var n = Math.min(7, Math.abs(fifths));
    var out = '';
    for (var i = 0; i < n; i++) {
      var step = order[i];
      var yv = (step >= 3 ? -1.6 : -0.6) + (step >= 3 ? 0 : 0);
      out += '<text class="acc big" x="' + fx(x0 + i * s * 0.62) + '" y="' + fx((gline + yv) * s) + '">' +
        (fifths > 0 ? '♯' : '♭') + '</text>';
    }
    return out;
  }

  function chordsForSystem(view, start, count) {
    var chords = view._chords || (view._chords =
      (view.score.meta && view.score.meta.chords) ? view.score.meta.chords : S.chordsFor(view.score.parts[0]));
    var out = [];
    for (var i = 0; i < count; i++) out.push(chords[start + i] || '');
    return out;
  }

  /* ------------------------------------------------- 기타 코드(위) · 타브(아래) */

  /* 코드 다이어그램 모양: 낮은 E줄 → 높은 e줄 순서, null = 안 치는 줄 */
  var OPEN_SHAPES = {
    C: [null, 3, 2, 0, 1, 0], D: [null, null, 0, 2, 3, 2], Dm: [null, null, 0, 2, 3, 1],
    E: [0, 2, 2, 1, 0, 0], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1],
    G: [3, 2, 0, 0, 0, 3], A: [null, 0, 2, 2, 2, 0], Am: [null, 0, 2, 2, 1, 0],
    B: [null, 2, 4, 4, 4, 2], Bm: [null, 2, 4, 4, 3, 2], 'F#m': [2, 4, 4, 2, 2, 2],
    'C#m': [null, 4, 6, 6, 5, 4], G7: [3, 2, 0, 0, 0, 1], C7: [null, 3, 2, 3, 1, 0],
    D7: [null, null, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], A7: [null, 0, 2, 0, 2, 0],
    B7: [null, 2, 1, 2, 0, 2], Am7: [null, 0, 2, 0, 1, 0], Dm7: [null, null, 0, 2, 1, 1],
    Em7: [0, 2, 0, 0, 0, 0], Cmaj7: [null, 3, 2, 0, 0, 0], Fmaj7: [null, null, 3, 2, 1, 0],
    Gsus4: [3, 3, 0, 0, 1, 3], Dsus4: [null, null, 0, 2, 3, 3],
    Asus2: [null, 0, 2, 2, 0, 0], Asus4: [null, 0, 2, 2, 3, 0]
  };
  var ROOT_PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6,
    G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  var PC_NAME = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function parseChordName(name) {
    var m = /^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/.exec(String(name || '').trim());
    if (!m || ROOT_PC[m[1]] == null) return null;
    return { root: m[1], rootPc: ROOT_PC[m[1]], suffix: m[2] || '', bass: m[3] || '' };
  }

  function shapeForChord(name) {
    if (OPEN_SHAPES[name]) return OPEN_SHAPES[name].slice();
    var pc = parseChordName(name);
    if (!pc) return null;
    var suffix = pc.suffix;
    var pat6 = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0],
      m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0] }[suffix];
    var pat5 = { '': [null, 0, 2, 2, 2, 0], m: [null, 0, 2, 2, 1, 0], '7': [null, 0, 2, 0, 2, 0],
      m7: [null, 0, 2, 0, 1, 0], maj7: [null, 0, 2, 1, 2, 0] }[suffix];
    if (!pat6) return null;
    var fret6 = (pc.rootPc - 4 + 12) % 12;   // 6번줄(E) 루트
    var fret5 = (pc.rootPc - 9 + 12) % 12;   // 5번줄(A) 루트
    if (fret6 === 0) fret6 = 12;
    if (fret5 === 0) fret5 = 12;
    var use6 = fret6 <= fret5 + 2;
    var base = use6 ? fret6 : fret5;
    var pat = use6 ? pat6 : pat5;
    return pat.map(function (v) { return v == null ? null : base + v; });
  }

  function inferChordName(notes) {
    if (!notes || notes.length < 3) return '';
    var w = {}, bass = null, total = 0;
    notes.forEach(function (n) {
      var pc = S.pcOf(n.midi);
      var weight = Math.max(0.25, Math.min(2, n.dur || 1));
      w[pc] = (w[pc] || 0) + weight;
      total += weight;
      if (bass == null || n.midi < bass) bass = n.midi;
    });
    if (Object.keys(w).length < 3) return '';
    var best = null;
    for (var root = 0; root < 12; root++) {
      (S.CHORD_SHAPES || []).forEach(function (shape) {
        var hit = 0, miss = 0;
        Object.keys(w).forEach(function (pc) {
          var rel = (Number(pc) - root + 12) % 12;
          if ((shape.ix || []).indexOf(rel) >= 0) hit += w[pc]; else miss += w[pc];
        });
        var score = hit - miss * 0.8 + (S.pcOf(bass) === root ? total * 0.18 : 0);
        if (!best || score > best.score) best = { score: score, name: PC_NAME[root] + (shape.name || ''), hit: hit };
      });
    }
    return best && best.hit >= total * 0.55 ? best.name : '';
  }

  function fingeringFromNotes(part, notes) {
    if (!part.strings || part.strings.length !== 6) return null;
    var byString = {}, count = 0;
    (notes || []).forEach(function (n) {
      var str = n.s, fret = n.f;
      if (str == null) {
        var best = -1, bf = 99;
        for (var i = 0; i < 6; i++) {
          var f = n.midi - part.strings[i];
          if (f >= 0 && f <= 19 && Math.abs(f - 2) < bf) { bf = Math.abs(f - 2); best = i; }
        }
        if (best < 0) return;
        str = best; fret = n.midi - part.strings[best];
      }
      if (byString[str] == null) count++;
      byString[str] = fret || 0;
    });
    if (count < 3) return null;
    var shape = [null, null, null, null, null, null];
    Object.keys(byString).forEach(function (str) { shape[5 - Number(str)] = byString[str]; });
    var frets = shape.filter(function (f) { return f > 0; });
    if (frets.length && Math.max.apply(null, frets) - Math.min.apply(null, frets) > 4) return null;
    return shape;
  }

  function guitarChordEvents(view, part, m, abs) {
    var len = S.measureLen(m.ts || view.score.ts || [4, 4]);
    var beats = [], q = 0;
    (m.beats || []).forEach(function (b) {
      beats.push({ q: q, d: b.d || 1, notes: b.notes || [], chord: b.chord || '', text: b.text || '', strum: b.strum || '' });
      q += b.d || 1;
    });
    function notesIn(a, b) {
      var out = [];
      beats.forEach(function (bt) {
        if (bt.q >= a - 1e-6 && bt.q < b - 1e-6) {
          bt.notes.forEach(function (n) { out.push(Object.assign({ dur: n.dur || bt.d }, n)); });
        }
      });
      return out;
    }
    var events = [];
    beats.forEach(function (bt) {
      var chord = bt.chord || (S.chordFromText ? S.chordFromText(bt.text) : '');
      if (chord) events.push({ q: bt.q, chord: chord, explicit: true });
    });
    var meta = view.score.meta && view.score.meta.chords && view.score.meta.chords[abs];
    if (meta && !events.some(function (e) { return Math.abs(e.q) < 1e-6; })) {
      events.push({ q: 0, chord: meta, explicit: true });
    }
    if (!events.length) {
      var half = len / 2;
      var first = inferChordName(notesIn(0, half));
      var second = inferChordName(notesIn(half, len));
      if (first && second && first !== second) {
        events.push({ q: 0, chord: first }, { q: half, chord: second });
      } else {
        var whole = inferChordName(notesIn(0, len)) || first || second;
        if (whole) events.push({ q: 0, chord: whole });
      }
    } else if (!events.some(function (e) { return e.q < 1e-6; })) {
      var before = inferChordName(notesIn(0, events[0].q));
      if (before) events.unshift({ q: 0, chord: before });
    }
    events.sort(function (a, b) { return a.q - b.q; });
    var dedup = [];
    events.forEach(function (e) {
      if (!dedup.length || dedup[dedup.length - 1].chord !== e.chord) dedup.push(e);
    });
    dedup.forEach(function (e, i) {
      var next = i + 1 < dedup.length ? dedup[i + 1].q : len;
      e.shape = fingeringFromNotes(part, notesIn(e.q, next)) || shapeForChord(e.chord);
    });
    var strokes = [];
    beats.forEach(function (bt) {
      if (bt.notes.length >= 3) {
        strokes.push({ q: bt.q, dir: bt.strum || (Math.abs(bt.q - Math.round(bt.q)) < 1e-6 ? 'down' : 'up') });
      }
    });
    return { events: dedup, strokes: strokes };
  }

  function chordDiagramSvg(shape, cx, topY, s) {
    if (!shape) return '';
    var w = s * 4.4, h = s * 3.9, x0 = cx - w / 2;
    var frets = shape.filter(function (f) { return f > 0; });
    var base = frets.length ? Math.min.apply(null, frets) : 1;
    if (base <= 1) base = 1;
    var out = '<g class="chorddiag">';
    for (var i = 0; i < 6; i++) {
      var x = x0 + i * (w / 5);
      out += '<line x1="' + fx(x) + '" y1="' + fx(topY) + '" x2="' + fx(x) + '" y2="' + fx(topY + h) + '"/>';
      var mark = shape[i] == null ? '×' : (shape[i] === 0 ? '○' : '');
      if (mark) out += '<text class="chordmark" x="' + fx(x) + '" y="' + fx(topY - s * 0.28) + '" text-anchor="middle">' + mark + '</text>';
    }
    for (var r = 0; r <= 4; r++) {
      var y = topY + r * (h / 4);
      out += '<line class="' + (r === 0 && base === 1 ? 'nut' : '') + '" x1="' + fx(x0) + '" y1="' + fx(y) +
        '" x2="' + fx(x0 + w) + '" y2="' + fx(y) + '"/>';
    }
    if (base > 1) {
      out += '<text class="chordbase" x="' + fx(x0 - s * 0.35) + '" y="' + fx(topY + h / 8 + s * 0.3) +
        '" text-anchor="end">' + base + '</text>';
    }
    shape.forEach(function (f, i) {
      if (!f || f < base || f > base + 3) return;
      var x = x0 + i * (w / 5);
      var y = topY + (f - base + 0.5) * (h / 4);
      out += '<circle cx="' + fx(x) + '" cy="' + fx(y) + '" r="' + fx(s * 0.34) + '"/>';
    });
    return out + '</g>';
  }

  function guitarChordLaneSvg(view, part, m, abs, x0, mt, top, tabTop, s) {
    var data = guitarChordEvents(view, part, m, abs);
    var laneTop = top + mt.staffH + 1.0;
    var out = '';
    var lastDiagramX = -999;
    data.events.forEach(function (e) {
      var x = measureX(view, m, x0, e.q, s);
      out += '<text class="chordname" x="' + fx(x) + '" y="' + fx((laneTop + 1.05) * s) +
        '" text-anchor="middle">' + esc(e.chord) + '</text>';
      if (e.shape && x - lastDiagramX >= s * 5.6) {
        out += chordDiagramSvg(e.shape, x, (laneTop + 1.75) * s, s);
        lastDiagramX = x;
      }
    });
    data.strokes.forEach(function (st) {
      var x = measureX(view, m, x0, st.q, s);
      out += '<text class="strum" x="' + fx(x + s * 0.75) + '" y="' + fx((tabTop - 0.25) * s) +
        '" text-anchor="middle">' + (st.dir === 'up' ? '↑' : '↓') + '</text>';
    });
    return out;
  }

  /* ------------------------------------------------------------- 음표 계산 */

  function measureX(view, m, x0, q, s) {
    var len = S.measureLen(m.ts || view.score.ts || [4, 4]);
    var head = (m.__first) ? headWidth(view, s) : s * 1.1;
    var inner = view.mW - head - s * 0.9;
    return x0 + head + (Math.min(q, len) / len) * inner;
  }

  function collectNotes(view, part, m, x0, mt, top, tabTop, s) {
    var len = S.measureLen(m.ts || view.score.ts || [4, 4]);
    var head = (m.__first) ? headWidth(view, s, keyOfPart(view, part)) : s * 1.1;
    var inner = view.mW - head - s * 0.9;
    var items = [], acc = 0;
    (m.beats || []).forEach(function (b, bi) {
      var x = x0 + head + (acc / len) * inner;
      var dur = b.d || 1;
      var notes = b.notes || [];
      if (!notes.length) {
        items.push({ rest: true, x: x, dur: dur, y: (top + 2) * s, beat: bi, q: acc });
      } else {
        notes.forEach(function (n) {
          items.push({
            x: x, dur: Math.max(0.08, Math.min(n.dur || dur, dur)), beatDur: dur,
            midi: n.midi, s: n.s, f: n.f, beat: bi, q: acc, vel: n.vel,
            staff: (n.staff === 1 || n.staff === 2) ? n.staff : null, voice: n.voice || null
          });
        });
      }
      acc += dur;
    });
    return items;
  }

  function renderNotes(view, items, mt, top, tabTop, s, part) {
    var out = [];
    var splitted = [];
    var pkey = keyOfPart(view, part);
    items.forEach(function (it) {
      if (it.rest) { out.push(restSvg(top, it.x, it.dur, s)); splitted.push(it); return; }
      if (mt.clef === 'perc') {
        out.push(percNote(top, it, s)); splitted.push(it); return;
      }
      var sp = spellOf(it.midi, pkey);
      var staffs = [];
      if (mt.clef === 'grand') {
        var useBass = it.staff === 2 || (it.staff !== 1 && sp.dia < 28);
        if (useBass) staffs.push({ top: top + 6, bottom: 18, kind: 'bass' });
        else staffs.push({ top: top, bottom: 30, kind: 'treble' });
      } else if (mt.clef === 'bass') {
        staffs.push({ top: top, bottom: 18, kind: 'bass' });
      } else if (mt.clef === 'alto') {
        staffs.push({ top: top, bottom: 24, kind: 'alto' });      // 맨 아랫줄 = F3
      } else {
        staffs.push({ top: top, bottom: 30, kind: 'treble' });
      }
      staffs.forEach(function (st) {
        var off = sp.dia - st.bottom;      // 0 = 맨 아랫줄
        var note = {
          x: it.x, y: (st.top + 4 - off / 2) * s, dur: it.dur, off: off,
          midi: it.midi, staffTop: st.top, beat: it.beat, q: it.q,
          step: sp.step, acc: sp.acc, key: pkey
        };
        splitted.push(note);
        out.push(noteHeadSvg(note, s, view));
      });
      if (mt.hasTab && part.strings) {
        out.push(tabNoteSvg(it, part, tabTop, s));
      }
    });
    out.push(beamsSvg(splitted, s));
    return out.join('');
  }

  function noteHeadSvg(note, s, view) {
    var out = '';
    /* 덧줄 */
    if (note.off < 0) {
      for (var d = -2; d >= note.off; d -= 2) {
        out += '<line class="ledger" x1="' + fx(note.x - s * 0.85) + '" y1="' + fx((note.staffTop + 4 - d / 2) * s) +
          '" x2="' + fx(note.x + s * 0.85) + '" y2="' + fx((note.staffTop + 4 - d / 2) * s) + '"/>';
      }
    }
    if (note.off > 8) {
      for (var d2 = 10; d2 <= note.off; d2 += 2) {
        out += '<line class="ledger" x1="' + fx(note.x - s * 0.85) + '" y1="' + fx((note.staffTop + 4 - d2 / 2) * s) +
          '" x2="' + fx(note.x + s * 0.85) + '" y2="' + fx((note.staffTop + 4 - d2 / 2) * s) + '"/>';
      }
    }
    /* 임시표 — 조표(키)에 맞춰 ♯·♭·♮ 를 고릅니다 */
    if (note.step != null) {
      var ka = (keyAlterOf(note.key || 0))[note.step] || 0;
      var glyph = '';
      if (note.acc !== 0 && note.acc !== ka) glyph = note.acc > 0 ? '♯' : '♭';
      else if (note.acc === 0 && ka !== 0) glyph = '♮';
      if (glyph) out += '<text class="acc" x="' + fx(note.x - s * 1.25) + '" y="' + fx(note.y + s * 0.42) + '">' + glyph + '</text>';
    } else {
      var pc = S.pcOf(note.midi);
      if (DIA.indexOf(pc) < 0) {
        out += '<text class="acc" x="' + fx(note.x - s * 1.25) + '" y="' + fx(note.y + s * 0.42) + '">♯</text>';
      }
    }
    var hollow = note.dur >= 2;
    out += '<ellipse class="nh' + (hollow ? ' hollow' : '') + '" cx="' + fx(note.x) + '" cy="' + fx(note.y) +
      '" rx="' + fx(s * 0.56) + '" ry="' + fx(s * 0.40) + '" transform="rotate(-18 ' + fx(note.x) + ' ' + fx(note.y) + ')"/>';
    /* 점음표 */
    var dotted = [1.5, 3, 0.75, 6].some(function (v) { return Math.abs(note.dur - v) < 1e-6; });
    if (dotted) out += '<circle class="dot" cx="' + fx(note.x + s * 0.95) + '" cy="' + fx(note.y) + '" r="' + fx(s * 0.14) + '"/>';
    return out;
  }

  /* 기둥과 빔(이음줄) — 같은 4분음표 안의 짧은 음끼리 묶습니다 */
  function beamsSvg(notes, s) {
    var real = notes.filter(function (n) { return !n.rest && n.y != null; });
    if (!real.length) return '';
    var out = '';

    /* 같은 위치(같은 화음)의 음은 기둥을 하나만 세웁니다 */
    var columns = [];
    real.forEach(function (n) {
      var c = null;
      for (var ci = columns.length - 1; ci >= 0; ci--) {
        if (Math.abs(columns[ci].x - n.x) < 0.6 && Math.abs(columns[ci].staffTop - n.staffTop) < 0.1) {
          c = columns[ci]; break;
        }
        if (columns[ci].x < n.x - 0.6) break;
      }
      if (c) c.notes.push(n);
      else columns.push({ x: n.x, notes: [n], staffTop: n.staffTop, q: n.q, dur: n.dur });
    });

    /* 4분음표 단위로 묶기 */
    var groups = [];
    columns.forEach(function (c) {
      var head = c.notes[0];
      if (head.dur >= 1) return;
      var key = Math.floor((c.q || 0) + 1e-6);
      var g = groups[groups.length - 1];
      if (!g || g.key !== key || Math.abs(g.staffTop - c.staffTop) > 0.1) {
        g = { key: key, staffTop: c.staffTop, cols: [] };
        groups.push(g);
      }
      g.cols.push(c);
    });

    groups.forEach(function (g) {
      if (!g.cols.length) return;
      var ys = [];
      g.cols.forEach(function (c) { c.notes.forEach(function (n) { ys.push(n.y); }); });
      var avg = ys.reduce(function (a, b) { return a + b; }, 0) / ys.length;
      var up = avg > (g.staffTop + 2) * s;
      g.cols.forEach(function (c) {
        var anchor = c.notes[0];
        c.notes.forEach(function (n) { if (up ? n.y < anchor.y : n.y > anchor.y) anchor = n; });
        c.anchor = anchor;
        c.stemX = up ? c.x + s * 0.52 : c.x - s * 0.52;
        c.tipY = up ? anchor.y - s * 2.9 : anchor.y + s * 2.9;
        c.up = up;
      });
      g.cols.forEach(function (c) {
        out += '<line class="stem" x1="' + fx(c.stemX) + '" y1="' + fx(c.anchor.y) + '" x2="' + fx(c.stemX) + '" y2="' + fx(c.tipY) + '"/>';
      });
      if (g.cols.length >= 2) {
        var a = g.cols[0], z = g.cols[g.cols.length - 1];
        out += '<line class="beam" x1="' + fx(a.stemX) + '" y1="' + fx(a.tipY) + '" x2="' + fx(z.stemX) + '" y2="' + fx(z.tipY) + '"/>';
        var sixteenth = g.cols.some(function (c) { return c.notes[0].dur < 0.5; });
        if (sixteenth) {
          var dy = up ? s * 0.55 : -s * 0.55;
          out += '<line class="beam" x1="' + fx(a.stemX) + '" y1="' + fx(a.tipY + dy) + '" x2="' + fx(z.stemX) + '" y2="' + fx(z.tipY + dy) + '"/>';
        }
      } else {
        /* 혼자면 꼬리 */
        var c1 = g.cols[0], head = c1.notes[0];
        if (head.dur > 0 && head.dur < 1) {
          var flags = head.dur < 0.5 ? 2 : 1;
          for (var f = 0; f < flags; f++) {
            var fy = c1.up ? c1.tipY + f * s * 0.55 : c1.tipY - f * s * 0.55;
            out += '<path class="flag" d="M' + fx(c1.stemX) + ' ' + fx(fy) + ' q ' + fx(s * 0.85) + ' ' + fx(s * 0.3) +
              ', ' + fx(s * 0.62) + ' ' + fx(s * 1.05) + '"/>';
          }
        }
      }
    });

    /* 빔에 묶이지 않은 긴 음(2분·4분) 기둥 */
    var beamed = {};
    groups.forEach(function (g) {
      g.cols.forEach(function (c) { beamed[c.x.toFixed(1) + ':' + c.staffTop.toFixed(1)] = true; });
    });
    columns.forEach(function (c) {
      if (beamed[c.x.toFixed(1) + ':' + c.staffTop.toFixed(1)]) return;
      var head = c.notes[0];
      if (head.dur >= 4) return;
      var up = (head.off != null ? head.off <= 4 : true);
      var sx = up ? c.x + s * 0.52 : c.x - s * 0.52;
      var ty = up ? head.y - s * 2.95 : head.y + s * 2.95;
      out += '<line class="stem" x1="' + fx(sx) + '" y1="' + fx(head.y) + '" x2="' + fx(sx) + '" y2="' + fx(ty) + '"/>';
    });
    return out;
  }

  function tabNoteSvg(it, part, tabTop, s) {
    var out = '';
    var str = it.s, fret = it.f;
    if (str == null) {
      var best = -1, bf = 99;
      for (var i = 0; i < part.strings.length; i++) {
        var f = it.midi - part.strings[i];
        if (f >= 0 && f <= 19 && Math.abs(f - 2) < bf) { bf = Math.abs(f - 2); best = i; }
      }
      if (best < 0) return '';
      str = best; fret = it.midi - part.strings[best];
    }
    var y = (tabTop + str) * s;
    out += '<rect class="tabbg" x="' + fx(it.x - s * 0.45) + '" y="' + fx(y - s * 0.62) +
      '" width="' + fx(s * 1.0) + '" height="' + fx(s * 1.02) + '" rx="1"/>';
    out += '<text class="tabnum" x="' + fx(it.x) + '" y="' + fx(y + s * 0.32) + '" text-anchor="middle">' + (fret == null ? 0 : fret) + '</text>';
    return out;
  }

  function percNote(top, it, s) {
    var base = (top + 2) * s;
    var p = it.midi, y = base, xhead = false;
    if (p === 35 || p === 36) y = base + s * 1.4;
    else if (p === 38 || p === 40) y = base;
    else if (p === 42 || p === 44 || p === 46) { y = base - s * 1.5; xhead = true; }
    else if (p === 49 || p === 57 || p === 55 || p === 52) { y = base - s * 2.6; xhead = true; }
    else if (p >= 41 && p <= 50) y = base - s * 0.75;
    var out = '';
    if (xhead) out += '<text class="xhead" x="' + fx(it.x) + '" y="' + fx(y + s * 0.35) + '" text-anchor="middle">×</text>';
    else out += '<ellipse class="nh" cx="' + fx(it.x) + '" cy="' + fx(y) + '" rx="' + fx(s * 0.5) + '" ry="' + fx(s * 0.36) + '"/>';
    out += '<line class="stem" x1="' + fx(it.x + s * 0.45) + '" y1="' + fx(y) + '" x2="' + fx(it.x + s * 0.45) + '" y2="' + fx(y - s * 2.6) + '"/>';
    return out;
  }

  function restSvg(top, x, dur, s) {
    var cx = x + s * 0.2;
    if (dur >= 4) return '<rect class="rest" x="' + fx(cx) + '" y="' + fx((top + 0.95) * s) +
      '" width="' + fx(s * 1.0) + '" height="' + fx(s * 0.42) + '"/>';
    if (dur >= 2) return '<rect class="rest" x="' + fx(cx) + '" y="' + fx((top + 2.1) * s) +
      '" width="' + fx(s * 1.0) + '" height="' + fx(s * 0.42) + '"/>';
    return '<path class="rest" d="M' + fx(cx + s * 0.55) + ' ' + fx((top + 1.0) * s) +
      ' l ' + fx(-s * 0.5) + ' ' + fx(s * 1.15) + ' l ' + fx(s * 0.55) + ' ' + fx(s * 0.55) +
      ' l ' + fx(-s * 0.55) + ' ' + fx(s * 1.15) + '"/>';
  }

  /* ------------------------------------------------------ 하이라이트 · 스크롤 */

  function systemOf(view, measure) {
    if (measure < 0 || !view.systems.length) return null;
    for (var i = 0; i < view.systems.length; i++) {
      var s = view.systems[i];
      if (measure >= s.start && measure < s.start + s.count) return s;
    }
    return view.systems[view.systems.length - 1];
  }

  function focus(view, measure, beatFrac) {
    if (!view || !view.systems.length) return;
    measure = Math.max(-1, measure | 0);
    var sys = systemOf(view, measure);
    if (view.highlight !== measure) {
      /* 마디가 바뀔 때만 칠합니다. 1.7.2 까지는 모든 계통의 .mhl 을 훑어
         classList 를 건드렸습니다(수백 개 = 강제 스타일 계산). 이제는
         이전 마디와 새 마디의 사각형만 바꿉니다. */
      var prev = view.highlight;
      view.highlight = measure;
      var mark = function (mi, on) {
        if (mi == null || mi < 0) return;
        var ps = systemOf(view, mi);
        if (!ps) return;
        var list = ps._mhl || (ps._mhl = Array.prototype.slice.call(ps.el.querySelectorAll('.mhl')));
        for (var i = 0; i < list.length; i++) {
          if (Number(list[i].dataset.m) === mi) list[i].classList.toggle('on', on);
        }
      };
      mark(prev, false);
      mark(measure, true);
      if (sys) {
        var box = view.scrollBox || view.box;
        var elTop = sys._top != null ? sys._top : (sys._top = sys.el.offsetTop);
        var ch = view._boxH || (view._boxH = box.clientHeight || 400);
        if (elTop < box.scrollTop + 4 || elTop > box.scrollTop + ch - 60) {
          try { box.scrollTo({ top: Math.max(0, elTop - ch * 0.25), behavior: 'smooth' }); }
          catch (e) { box.scrollTop = Math.max(0, elTop - ch * 0.25); }
        }
      }
    }
    if (!sys) return;
    var svg = sys._svg || (sys._svg = sys.el.querySelector('svg'));
    if (!svg) return;
    var line = sys._line && sys._line.isConnected ? sys._line : sys.el.querySelector('.playline');
    if (!line) {
      line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'playline');
      line.setAttribute('x1', 0); line.setAttribute('x2', 0);
      var hh = svg.viewBox.baseVal.height || 100;
      line.setAttribute('y1', fx(hh * 0.05));
      line.setAttribute('y2', fx(hh * 0.97));
      line.style.willChange = 'transform';
      svg.appendChild(line);
      sys._lx = null;
    }
    var k = measure - sys.start;
    var x = view.leftPad + (k + (beatFrac || 0)) * view.mW;
    /* 0.5px 겹치는 같은 위치면 다시 칠하지 않습니다(초당 60번 → 필요할 때만) */
    var xx = Math.round(x * 2) / 2;
    if (sys._lx !== xx) {
      sys._lx = xx;
      /* transform 은 그림을 다시 그리지 않고 합성 단계에서 옮깁니다 */
      line.style.transform = 'translateX(' + xx + 'px)';
    }
    sys._line = line;
    var cap = sys._cap && sys._cap.isConnected ? sys._cap : sys.el.querySelector('.playmark');
    if (!cap) {
      cap = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      cap.setAttribute('class', 'playmark');
      var h2 = svg.viewBox.baseVal.height || 100;
      var cy = h2 * 0.045, s2 = h2 * 0.022;
      cap.setAttribute('d', 'M ' + fx(-s2 * 0.62) + ' ' + fx(cy) +
        ' L ' + fx(s2 * 0.62) + ' ' + fx(cy) +
        ' L 0 ' + fx(cy + s2) + ' Z');
      cap.style.willChange = 'transform';
      svg.appendChild(cap);
      sys._cx = null;
    }
    sys._cap = cap;
    if (sys._cx !== xx) { sys._cx = xx; cap.style.transform = 'translateX(' + xx + 'px)'; }
  }

  function clearFocus(view) {
    if (!view) return;
    view.highlight = -2;
    view._boxH = 0;
    view.systems.forEach(function (s) {
      Array.prototype.forEach.call(s.el.querySelectorAll('.mhl.on'), function (r) { r.classList.remove('on'); });
      var l = s.el.querySelector('.playline');
      if (l) l.remove();
      var pm = s.el.querySelector('.playmark');
      if (pm) pm.remove();
      s._line = null; s._cap = null; s._lx = null; s._cx = null; s._top = null; s._mhl = null;
    });
  }

  function svgOfSystem(view, i) {
    var sys = view.systems[i];
    if (!sys) return '';
    var svg = sys.el.querySelector('svg');
    if (!svg) return '';
    var clone = svg.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('.mhl'), function (r) { r.remove(); });
    var l = clone.querySelector('.playline');
    if (l) l.remove();
    var pm = clone.querySelector('.playmark');
    if (pm) pm.remove();
    return new XMLSerializer().serializeToString(clone);
  }

  global.ScoreRender = {
    _guitarChordEvents: guitarChordEvents,
    _partMetrics: partMetrics,
    draw: draw,
    focus: focus,
    clearFocus: clearFocus,
    svgOfSystem: svgOfSystem
  };
})(window);
