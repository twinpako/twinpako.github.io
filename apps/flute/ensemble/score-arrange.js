/* ==========================================================================
   악보 서재 — 악기별 편곡 (12악기)
   --------------------------------------------------------------------------
   한 곡(멜로디 + 화음)을 악기별로 다시 만들어 줍니다.
     피아노     — 왼손 베이스 + 화음 반주 / 아르페지오
     어쿠스틱 기타 — 코드 스트로크 / 아르페지오
     일렉트릭 기타 — 파워 코드 / 8분 리프 / 처킹 + 리드
     바이올린   — 주선율(쉽게·원곡·풍부하게)
     비올라     — 두 줄 화음 / 알토 화음 / 알토 아르페지오
     첼로       — 낮은 화음 · 저음 아르페지오
     베이스     — 루트 · 5도 · 워킹
     플루트     — 주선율(한 옥타브 위)
     클라리넷   — 긴 음 선율 / 주선율
     트럼펫     — 팡파레 / 주선율
     스트링 패드 — 온음·2분음표 지속 화음
     드럼       — 기본 리듬 · 8비트 · 16비트 필인

   바깥으로 내보내는 것: window.Arrange
     Arrange.PRESETS                        앙상블 프리셋
     Arrange.chordsOf(base)                 마디별 코드
     Arrange.build(base, inst, difficulty)  악기 하나 편곡
     Arrange.buildSet(base, list)           여러 악기 한 번에
     Arrange.fromOmr(om, opts)              사진 악보(OMR) → 곡
     Arrange.pdfBytes(score, opts)          PDF 바이트 만들기
   ========================================================================== */
(function (global) {
  'use strict';

  var S = global.Score;
  var DIA = S.DIA;
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var PC_OF = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  var QUALITY = {
    '': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7], 'dim': [0, 3, 6], 'aug': [0, 4, 8],
    'sus4': [0, 5, 7], 'sus2': [0, 2, 7],
    '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10],
    'm7b5': [0, 3, 6, 10], 'dim7': [0, 3, 6, 9], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9],
    'add9': [0, 4, 7, 14], '9': [0, 4, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14], 'm9': [0, 3, 7, 10, 14],
    '7sus4': [0, 5, 7, 10]
  };
  var QUAL_RANK = {
    '': 0, 'm': 0, '5': 2, 'sus4': 1, 'sus2': 1, 'dim': 1, 'aug': 1,
    '7': 1, 'm7': 1, 'maj7': 1, 'm7b5': 2, 'dim7': 2, '6': 1, '6': 1,
    'add9': 2, '9': 3, 'maj9': 3, 'm9': 3, '7sus4': 2
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* 코드 이름 → 루트(피치클래스) + 구성음(피치클래스) */
  function parseChord(name) {
    if (!name) return null;
    var s = String(name).trim();
    var m = /^([A-G])([#b]?)([^\/]*)(?:\/([A-G])([#b]?))?$/.exec(s);
    if (!m) return null;
    var base = PC_OF[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    base = ((base % 12) + 12) % 12;
    var q = (m[3] || '').trim().replace(/^min/, 'm').replace(/^maj(?!7|9)/, '');
    q = q.replace(/^M(?![a-z])/, '');
    var ixs = QUALITY[q];
    if (!ixs) {
      if (/^m(?!aj)/.test(q)) ixs = QUALITY['m'];
      else if (/dim/.test(q)) ixs = QUALITY['dim'];
      else if (/sus4/.test(q)) ixs = QUALITY['sus4'];
      else if (/sus/.test(q)) ixs = QUALITY['sus2'];
      else if (/maj7/.test(q)) ixs = QUALITY['maj7'];
      else if (/7/.test(q)) ixs = QUALITY['7'];
      else ixs = QUALITY[''];
    }
    var pcs = [], seen = {};
    ixs.forEach(function (x) {
      var p = (base + x) % 12;
      if (!seen[p]) { seen[p] = 1; pcs.push(p); }
    });
    var bassPc = null;
    if (m[4]) {
      bassPc = (PC_OF[m[4]] + (m[5] === '#' ? 1 : m[5] === 'b' ? -1 : 0) + 24) % 12;
    }
    return { root: base, name: s, pcs: pcs, ixs: ixs, q: q, bassPc: bassPc };
  }

  function nameOf(root, q, key) {
    var arr = (key && key.flat) ? FLAT : SHARP;
    return arr[((root % 12) + 12) % 12] + (q || '');
  }

  /* ------------------------------------------------------------ 기본 정보 */

  function melodyPartOf(score) {
    var best = null, bestN = -1e9;
    score.parts.forEach(function (p, i) {
      if (p.inst === 'drums') return;
      var ev = S.partEvents(p);
      if (!ev.length) return;
      var avg = ev.reduce(function (a, e) { return a + e.midi; }, 0) / ev.length;
      var nameBonus = /멜로디|melody|lead|주선율/i.test(p.name || '') ? 12 : 0;
      var scoreN = avg * 2 + Math.min(ev.length, 400) * 0.05 + nameBonus - i * 0.5;
      if (scoreN > bestN) { bestN = scoreN; best = p; }
    });
    return best || score.parts[0];
  }

  function measureLen(m) {
    return (m.beats || []).reduce(function (a, b) { return a + b.d; }, 0) || S.measureLen(m.ts);
  }

  /* 멜로디를 마디별로 — 같은 시점의 음(화음)은 한 묶음으로 모읍니다.
     (예전에는 같은 시각의 음마다 박을 따로 만들어 마디 길이가 8·12박으로 늘어났습니다) */
  function melodyNotes(part, mi) {
    var m = part && part.measures[mi];
    if (!m) return [];
    var groups = [], q = 0, byKey = {};
    (m.beats || []).forEach(function (b) {
      var ns = (b.notes || []).filter(function (n) { return typeof n.midi === 'number'; });
      if (ns.length) {
        var key = Math.round(q * 48);
        var g = byKey[key];
        if (!g) { g = { q: q, dur: 0, all: [] }; byKey[key] = g; groups.push(g); }
        ns.forEach(function (n) {
          g.all.push(n.midi);
          var d = (n.dur || b.d || 1);
          if (d > g.dur) g.dur = d;
        });
      }
      q += b.d || 0;
    });
    groups.forEach(function (g) {
      g.all.sort(function (a, b) { return a - b; });
      g.midi = g.all[g.all.length - 1];          /* 최고음 = 주선율 */
      g.inner = g.all.slice(0, -1);
      if (!(g.dur > 0)) g.dur = 0.125;
    });
    groups.sort(function (a, b) { return a.q - b.q; });
    return groups;
  }

  /* 박자 무게 — 마디 안에서 1박·3박(겹박자는 첫 박·넷째 박)이 무겁습니다 */
  function metricWeight(q, ts) {
    var den = (ts && ts[1]) || 4, num = (ts && ts[0]) || 4;
    var step = 4 / den;
    var pos = q / step;
    var n = Math.round(pos);
    var on = Math.abs(pos - n) < 1e-6;
    if (den === 8) {
      if (!on) return 0.4;
      var w8 = [1.6, 0.5, 0.7, 1.15, 0.5, 0.7];
      if (num >= 9 && n % 6 === 3) return 1.2;
      return w8[n % 6];
    }
    if (on) {
      if (n === 0) return 1.6;
      if (num === 3) return n === 1 ? 0.8 : 0.72;
      if (num === 2) return 0.85;
      if (num % 4 === 2) return 1.15;
      return 0.78;
    }
    return Math.abs(pos - (n - 0.5)) < 0.01 ? 0.45 : 0.32;
  }

  /* --------------------------------------------------------------- 조 추정 */

  var MAJ_SCALE = [0, 2, 4, 5, 7, 9, 11];
  var MIN_SCALE = [0, 2, 3, 5, 7, 8, 10];
  var KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  var KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  var MAJ_SIG = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: 7, 5: -1, 10: -2, 3: -3, 8: -4 };
  var MIN_SIG = { 9: 0, 4: 1, 11: 2, 6: 3, 1: 4, 8: 5, 3: 6, 10: 7, 2: -1, 7: -2, 0: -3, 5: -4 };

  function sigOf(tonic, mode) {
    var v = (mode ? MIN_SIG : MAJ_SIG)[tonic];
    return v == null ? 0 : v;
  }

  function keyHistogram(score, melody) {
    var hist = new Array(12).fill(0);
    score.parts.forEach(function (p) {
      if (p.inst === 'drums') return;
      p.measures.forEach(function (m) {
        var ts = m.ts || score.ts || [4, 4], q = 0;
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (typeof n.midi !== 'number') return;
            var w = metricWeight(q, ts) * clamp((n.dur || b.d) / (4 / ts[1]), 0.4, 2.6);
            hist[S.pcOf(n.midi)] += w * (p === melody ? 1.2 : 1);
          });
          q += b.d;
        });
      });
    });
    return hist;
  }

  function lastBassPc(score, melody) {
    var bars = 0;
    score.parts.forEach(function (p) { bars = Math.max(bars, p.measures.length); });
    for (var i = bars - 1; i >= 0; i--) {
      var st = barStat(score, melody, i);
      if (st.total > 0 && st.bassPc != null) return st.bassPc;
    }
    return null;
  }

  /* 조표가 있으면 참고하되, 실제 음 분포(크룸한슬-쾰러 프로파일)로 확정합니다 */
  function analyzeKey(score, melody) {
    var sig = (typeof score.key === 'number' && Math.abs(score.key) <= 7) ? score.key : null;
    var hist = keyHistogram(score, melody);
    var total = hist.reduce(function (a, b) { return a + b; }, 0);
    if (total <= 0) return { tonic: 0, mode: 0, sig: 0, scale: MAJ_SCALE.slice(), flat: false, hist: hist };
    var finalBass = lastBassPc(score, melody);
    /* 단선율에서는 '가장 낮은 음'이 베이스가 아닙니다 — 마지막 멜로디 음이 종지음입니다 */
    var finalMelPc = null;
    if (melody) {
      var lastAbs = -1;
      (melody.measures || []).forEach(function (m, mi) {
        var q = 0, len = S.measureLen(m.ts || score.ts || [4, 4]);
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (typeof n.midi === 'number' && mi * len + q >= lastAbs) {
              lastAbs = mi * len + q; finalMelPc = S.pcOf(n.midi);
            }
          });
          q += b.d || 0;
        });
      });
    }
    var best = null;
    for (var t = 0; t < 12; t++) {
      for (var mode = 0; mode < 2; mode++) {
        var prof = mode ? KK_MIN : KK_MAJ;
        var corr = 0;
        for (var pc = 0; pc < 12; pc++) corr += (hist[pc] / total) * prof[((pc - t) + 12) % 12];
        var s = corr * 10;
        var scale = mode ? MIN_SCALE : MAJ_SCALE;
        var inS = 0, outS = 0;
        for (var p2 = 0; p2 < 12; p2++) {
          if (scale.indexOf(((p2 - t) + 12) % 12) >= 0) inS += hist[p2]; else outS += hist[p2];
        }
        s += 1.8 * (inS - outS * 1.7) / total;
        if (sig != null && sigOf(t, mode) === sig) s += 1.5;
        if (finalBass != null && finalBass === t) s += 0.8;
        if (finalBass != null && finalBass === (t + 7) % 12) s += 0.25;
        if (finalMelPc != null && finalMelPc === t) s += 0.9;
        if (!mode) s += 0.04;
        if (!best || s > best.s) best = { tonic: t, mode: mode, s: s, sig: sigOf(t, mode) };
      }
    }
    best.scale = (best.mode ? MIN_SCALE : MAJ_SCALE).map(function (x) { return (x + best.tonic) % 12; });
    best.flat = best.sig < 0;
    best.hist = hist;
    best.name = nameOf(best.tonic, best.mode ? 'm' : '', best) + ' ' + (best.mode ? '단조' : '장조');
    return best;
  }

  /* --------------------------------------------------------------- 화성 분석 */

  function barStat(score, melody, mi) {
    var w = new Array(12).fill(0), strong = new Array(12).fill(0);
    var melW = new Array(12).fill(0), accW = new Array(12).fill(0);
    var melStrong = new Array(12).fill(0);
    var bass = null, total = 0, melTotal = 0, accTotal = 0;
    score.parts.forEach(function (p) {
      if (p.inst === 'drums') return;
      var m = p.measures[mi];
      if (!m) return;
      var ts = m.ts || score.ts || [4, 4], q = 0;
      m.beats.forEach(function (b) {
        (b.notes || []).forEach(function (n) {
          if (typeof n.midi !== 'number') return;
          var mw = metricWeight(q, ts);
          var df = clamp((n.dur || b.d) / (4 / ts[1]), p === melody ? 0.35 : 0.85, 2.5);
          var pw = mw * df;
          var pc = S.pcOf(n.midi);
          w[pc] += pw; total += pw;
          if (p === melody) { melW[pc] += pw; melTotal += pw; }
          else { accW[pc] += pw; accTotal += pw; }
          if (mw >= 1.0) { strong[pc] += pw; if (p === melody) melStrong[pc] += pw; }
          if (bass == null || n.midi < bass.midi - 0.5 ||
              (Math.abs(n.midi - bass.midi) < 0.5 && pw > bass.w)) bass = { midi: n.midi, w: pw };
        });
        q += b.d;
      });
    });
    return { w: w, strong: strong, melW: melW, accW: accW, melStrong: melStrong,
             melTotal: melTotal, accTotal: accTotal,
             bassPc: bass ? S.pcOf(bass.midi) : null,
             bassMidi: bass ? bass.midi : null, total: total, empty: total < 0.4 };
  }

  /* 선율의 지나가는 음(화성음의 반음·온음 이웃)은 감점을 줄입니다.
     반주에 있는 음은 화성음이므로 그대로 감점합니다. */
  function neighborFactor(pc, cand, st) {
    var mpc = st.melW[pc] || 0;
    if (mpc <= 0) return 1;
    for (var i = 0; i < cand.pcs.length; i++) {
      var c = cand.pcs[i];
      var d = Math.abs(pc - c);
      d = Math.min(d, 12 - d);
      var wc = (st.accW[c] || 0) + (st.melW[c] || 0);
      if (d === 1 && wc > mpc * 1.1) return 0.16;
      if (d === 2 && wc > mpc * 1.1) return 0.38;
    }
    return 1;
  }

  function chordCandidates(key) {
    var list = [], seen = {};
    function add(root, q, diatonic, secondary) {
      root = ((root % 12) + 12) % 12;
      var k = root + ':' + q;
      if (seen[k]) return;
      seen[k] = 1;
      var ch = parseChord(nameOf(root, q, key));
      if (!ch) return;
      list.push({
        root: root, q: q, pcs: ch.pcs, diatonic: !!diatonic,
        isTonic: root === key.tonic,
        isDominant: ((root - key.tonic + 12) % 12) === 7 && (q === '' || q === '7'),
        isDominantRoot: ((root - key.tonic + 12) % 12) === 7,
        secondary: !!secondary,
        tonicPc: key.tonic
      });
    }
    var sc = key.scale;
    if (!key.mode) {
      var qs = ['', 'm', 'm', '', '', 'm', 'dim'];
      var sev = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
      sc.forEach(function (pc, i) { add(pc, qs[i], true); add(pc, sev[i], true); });
      add(key.tonic + 5, 'm', true);        /* iv */
      add(key.tonic + 8, '', true);         /* bVI */
      add(key.tonic + 10, '', true);        /* bVII */
    } else {
      var qs2 = ['m', 'dim', '', 'm', 'm', '', ''];
      var sev2 = ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'];
      sc.forEach(function (pc, i) { add(pc, qs2[i], true); add(pc, sev2[i], true); });
      add(key.tonic + 7, '', true);         /* V (화성단음계) */
      add(key.tonic + 7, '7', true);
      add(key.tonic + 11, 'dim', true);     /* vii° */
      add(key.tonic + 5, '', true);         /* IV (도리안) */
    }
    /* 딸림화음(2차 도미넌트) */
    sc.forEach(function (pc) {
      if (((pc - key.tonic + 12) % 12) === 0) return;
      add(pc + 7, '', false, true);
      add(pc + 7, '7', false, true);
    });
    return list;
  }

  function scoreCand(cand, st, key) {
    var sc = 0, i;
    var hasAcc = st.accTotal > 0.8 && st.melTotal > 0.01;
    var melSt = 0;
    for (i = 0; i < 12; i++) melSt += st.melW[i];
    var melF = hasAcc ? 0.45 : 1.0;
    for (i = 0; i < 12; i++) {
      var inC = cand.pcs.indexOf(i) >= 0;
      var a = st.accW[i], m = st.melW[i];
      if (inC) {
        sc += Math.min(a, 2.8) + melF * Math.min(m, 2.8);
      } else {
        var pen = neighborFactor(i, cand, st);
        if (a > 0.3) sc -= (a - 0.3) * 0.95;
        if (m > 0.3) sc -= (m - 0.3) * melF * 1.15 * pen;
      }
    }
    /* 베이스 — 근음이 베이스에 오는 기본형을 우선 (반주가 있을 때만) */
    var rootW = st.w[cand.root] || 0;
    if (hasAcc && st.bassPc != null) {
      if (cand.root === st.bassPc) sc += 2.0;
      else if (cand.pcs.indexOf(st.bassPc) >= 0) sc += 0.25;
      else sc -= 1.1;
      if (cand.root !== st.bassPc) {
        var bassW = st.w[st.bassPc] || 0;
        if (rootW < bassW * 0.62) sc -= 0.6;
      }
    } else if (!hasAcc && melSt > 0) {
      /* 단선율: 가장 무거운 선율음이 근음이면 유리 */
      if ((st.melW[cand.root] || 0) >= melSt * 0.25) sc += 0.7;
      else sc -= 0.25;
    }
    sc += Math.min(rootW, 2) * 0.22;
    /* 5도·sus는 3음이 들리면 근거가 약함 */
    var thirdW = ch3W(cand, st);
    if ((cand.q === '5' || cand.q === 'sus4' || cand.q === 'sus2') && thirdW.present) sc -= 0.6;
    /* 3음이 전혀 안 들리면 장·단조를 확정할 수 없습니다 — 근거 약함 */
    else if (thirdW.w < 0.45) sc -= 0.95;
    /* 5음도 안 들리면 화음의 뼈대가 비어 있습니다 */
    if (cand.pcs.length >= 3) {
      var fifthW = st.w[cand.pcs[2]] || 0;
      if (fifthW < 0.3) sc -= 0.8;
    }
    /* 7화음은 7음이 들릴 때만 */
    if (cand.q === '7' || cand.q === 'maj7' || cand.q === 'm7' || cand.q === 'm7b5') {
      var sPc = (cand.root + (cand.q === 'maj7' ? 11 : 10)) % 12;
      if ((st.w[sPc] || 0) < 0.85) sc -= 1.6;
    }
    /* 강박의 멜로디 음이 화음 밖이면 반주와 정면으로 부딪힙니다 */
    if (st.melStrong) {
      for (i = 0; i < 12; i++) {
        if (!st.melStrong[i]) continue;
        if (cand.pcs.indexOf(i) >= 0) sc += st.melStrong[i] * 0.30;
        else sc -= st.melStrong[i] * 0.85 * neighborFactor(i, cand, st);
      }
    }
    if (cand.diatonic) sc += 0.55;
    if (cand.isTonic) sc += 0.1;
    sc -= (QUAL_RANK[cand.q] || 0) * 0.35;   /* 단순한 3화음을 먼저 */
    return sc;
  }

  function ch3W(cand, st) {
    var w = 0, present = false;
    for (var i = 0; i < cand.pcs.length; i++) {
      var d = Math.abs(cand.pcs[i] - cand.root);
      d = Math.min(d, 12 - d);
      if (d === 3 || d === 4) {
        w += st.w[cand.pcs[i]] || 0;
        if ((st.w[cand.pcs[i]] || 0) > 0.6) present = true;
      }
    }
    return { w: w, present: present };
  }

  var TRANS = { 0: 0.45, 1: 0.02, 2: 0.55, 3: 0.72, 4: 0.35, 5: 1.15, 6: 0.15, 7: 0.9, 8: 0.3, 9: 0.52, 10: 0.5, 11: 0.05 };

  function transScore(a, b, prevSt, curSt, barIdx) {
    var d = ((b.root - a.root) % 12 + 12) % 12;
    var s = TRANS[d] || 0;
    /* 단조에서 i→v(단3화음 딸림)는 진행감이 약합니다 — III·V를 우선 */
    if (b.root === a.root) {
      if (b.q === a.q) {
        s += 0.3;
        if (prevSt && curSt && prevSt.bassPc != null && curSt.bassPc != null &&
            prevSt.bassPc !== curSt.bassPc) s -= 0.55;
      }
    }
    if ((barIdx + 1) % 4 === 0) {
      if (b.isDominant) s += 0.55;
      if (b.isTonic) s += 0.3;
    }
    if (barIdx % 4 === 0 && b.isTonic) s += 0.3;
    if (a.isDominant && b.isTonic) s += 0.35;
    if (a.isDominant && ((b.root - a.tonicPc + 12) % 12) === 5) s -= 0.5;  /* V -> IV */
    /* 2차 도미넌트는 딸림받는 화음으로 해결될 때만 자연스럽습니다 */
    if (a.secondary) s += (b.root === ((a.root + 5) % 12)) ? 0.5 : -0.9;
    if (b.q === 'm' && b.root !== b.tonicPc && b.isDominantRoot) s -= 0.95;
    return s;
  }

  /* 마디별 코드 — 화성 분석 + 앞뒤 마디 진행(Viterbi) */
  function chordsOfAll(score, melody, key) {
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    key = key || analyzeKey(score, melody);
    var stats = [], i;
    for (i = 0; i < nbars; i++) stats.push(barStat(score, melody, i));
    var cands = chordCandidates(key);
    var dp = [], back = [];
    for (i = 0; i < nbars; i++) {
      var st = stats[i];
      var row = new Array(cands.length), ptr = new Array(cands.length);
      for (var c = 0; c < cands.length; c++) {
        var em = scoreCand(cands[c], st, key);
        if (i === nbars - 1 && nbars > 1) {
          if (cands[c].isTonic) em += 1.0;
          else if (cands[c].isDominant) em -= 0.4;
        }
        if (i === 0) {
          row[c] = em * 1.25 + (cands[c].isTonic ? 0.5 : 0);
          ptr[c] = -1;
        } else {
          var best = -1e9, bp = 0;
          for (var p = 0; p < cands.length; p++) {
            var v = dp[i - 1][p] + transScore(cands[p], cands[c], stats[i - 1], st, i);
            if (v > best) { best = v; bp = p; }
          }
          row[c] = best + em * 1.25;
          ptr[c] = bp;
        }
      }
      dp.push(row); back.push(ptr);
    }
    var pick = new Array(nbars);
    if (nbars) {
      var bi = 0;
      for (var k = 1; k < cands.length; k++) if (dp[nbars - 1][k] > dp[nbars - 1][bi]) bi = k;
      for (i = nbars - 1; i >= 0; i--) { pick[i] = bi; bi = back[i][bi] < 0 ? 0 : back[i][bi]; }
    }
    var out = [];
    for (i = 0; i < nbars; i++) {
      if (stats[i].empty) {
        /* 빈 마디는 앞 코드를 이어 받습니다 */
        var j = i - 1;
        while (j >= 0 && stats[j].empty) j--;
        out.push(j >= 0 ? out[j] : (i + 1 < nbars ? '' : nameOf(key.tonic, key.mode ? 'm' : '', key)));
        continue;
      }
      var cc = cands[pick[i]];
      out.push(nameOf(cc.root, cc.q, key));
    }
    for (i = 0; i < nbars; i++) if (!out[i]) out[i] = nameOf(key.tonic, key.mode ? 'm' : '', key);
    return out;
  }

  function chordsOf(base) { return base.chords; }

  /* 음을 악기 음역에 맞춥니다 */
  function fit(midi, range) {
    var lo = range[0], hi = range[1];
    while (midi < lo) midi += 12;
    while (midi > hi) midi -= 12;
    if (midi < lo) midi = lo;
    if (midi > hi) midi = hi;
    return midi;
  }

  function nearestPitch(pc, target, range) {
    /* 범위 안에 그 피치클래스가 실제로 있는 후보 중에서 고릅니다.
       (예전에는 범위가 한 옥타브보다 좁으면 경계값으로 clamp 돼 화음 밖 음이 됐습니다) */
    var best = null;
    for (var m = range[0]; m <= range[1]; m++) {
      if ((((m % 12) + 12) % 12) !== pc) continue;
      if (best == null || Math.abs(m - target) < Math.abs(best - target)) best = m;
    }
    if (best != null) return best;
    return clamp(Math.round(target), range[0], range[1]);
  }

  /* 근음 옥타브를 직전 근음에 붙여 베이스 라인이 옥타브로 튀지 않게 합니다.
     예전에는 마디마다 고정 목표(36/43/45)에 가장 가까운 근음을 골라
     C36 -> F41 -> G31 처럼 베이스가 중구난방으로 오르내렸습니다. */
  function rootPitch(ch, range, st, target) {
    var pc = (ch.bassPc != null ? ch.bassPc : ch.root);
    var prev = st && st.rootPrev != null ? st.rootPrev : null;
    var best = null, bestCost = 1e9;
    for (var m = range[0]; m <= range[1]; m++) {
      if ((((m % 12) + 12) % 12) !== pc) continue;
      var cost = Math.abs(m - target) * 0.22 + (prev != null ? Math.abs(m - prev) * 1.0 : 0);
      if (prev != null && Math.abs(m - prev) > 7) cost += 3;
      if (cost < bestCost) { bestCost = cost; best = m; }
    }
    if (best == null) best = nearestPitch(pc, target, range);
    if (st) st.rootPrev = best;
    return best;
  }
  /* 근음 기준 상대 음(3음·5음·옥타브)을 범위 안에서 접습니다 — nearestPitch 의
     옥타브 감기로 베이스 패턴이 뒤집히지 않게 합니다. */
  function relPitch(root, semis, range) {
    var m = root + semis;
    while (m > range[1] && m - 12 >= range[0]) m -= 12;
    while (m < range[0] && m + 12 <= range[1]) m += 12;
    return clamp(m, range[0], range[1]);
  }

  function midiAt(pc, lo, hi) {
    var m = lo + ((((pc - lo) % 12) + 12) % 12);
    if (m > hi) m -= 12;
    return m;
  }

  function baseOf(score, opts) {
    opts = opts || {};
    if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
    var melody = opts.melody || melodyPartOf(score);
    var key = opts.keyInfo || analyzeKey(score, melody);
    var chords = opts.chords || chordsOfAll(score, melody, key);
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    return { score: score, melody: melody, chords: chords, bars: nbars,
             ts: melody.measures[0] ? melody.measures[0].ts : score.ts, keyInfo: key };
  }

  /* --------------------------------------------------------------- 보이싱 */

  function chordPcs(ch, n) {
    var pcs = ch.pcs.slice(0, n || ch.pcs.length);
    return pcs.length ? pcs : [ch.root];
  }

  function voiceCost(prev, notes) {
    if (!prev || !prev.length) return 0;
    var a = prev.slice().sort(function (x, y) { return x - y; });
    var b = notes.slice().sort(function (x, y) { return x - y; });
    var cost = 0, n = Math.max(a.length, b.length), i, j;
    for (i = 0; i < n; i++) {
      var x = a[Math.min(i, a.length - 1)], y = b[Math.min(i, b.length - 1)];
      cost += Math.abs(y - x) * 1.1;
      if (Math.abs(y - x) > 7) cost += (Math.abs(y - x) - 7) * 1.5;
      if (y === x) cost -= 1.2;                    /* 공통음 유지 */
    }
    /* 병행 5도·8도 — 같은 방향으로 움직이며 완전음정을 반복하면 감점 */
    var m = Math.min(a.length, b.length);
    for (i = 0; i < m; i++) for (j = i + 1; j < m; j++) {
      var da = b[i] - a[i], db = b[j] - a[j];
      if (!da || !db || (da > 0) !== (db > 0)) continue;
      var before = Math.abs(a[j] - a[i]) % 12, after = Math.abs(b[j] - b[i]) % 12;
      if ((before === 7 && after === 7) || (before === 0 && after === 0)) cost += 9;
    }
    return cost;
  }

  /* 화음을 음역 안에 배치 — 구성음마다 옥타브를 골라 직전 보이싱에서
     가장 적게 움직이는 배치(공통음 유지·병행 회피)를 찾습니다.
     예전에는 중심 근처에 쌓은 전위 3개만 비교해, 직전 보이싱이 어디 있든
     중심 근처로 되돌아오며 내성부가 크게 도약했습니다. */
  function voiceChord(ch, opts) {
    opts = opts || {};
    var range = opts.range || [48, 84];
    var n = clamp(opts.n || 3, 2, ch.pcs.length);
    var prev = opts.prev || null;
    var center = opts.center != null ? opts.center : (range[0] + range[1]) / 2;
    var tones = chordPcs(ch, n);
    if (!tones.length) return [fit(60, range)];
    var options = tones.map(function (pc) {
      var list = [];
      for (var m = range[0]; m <= range[1]; m++) {
        if ((((m % 12) + 12) % 12) === pc) list.push(m);
      }
      return list;
    });
    if (options.some(function (l) { return !l.length; })) {
      return tones.map(function (pc) { return nearestPitch(pc, center, range); })
        .filter(function (m, i, arr) { return arr.indexOf(m) === i; })
        .sort(function (a, b) { return a - b; });
    }
    var best = null;
    function consider(notes, relaxed) {
      var sorted = notes.slice().sort(function (a, b) { return a - b; });
      for (var i = 1; i < sorted.length; i++) if (sorted[i] === sorted[i - 1]) return;
      var span = sorted[sorted.length - 1] - sorted[0];
      if (!relaxed && span > 17) return;
      var cost = Math.abs((sorted[0] + sorted[sorted.length - 1]) / 2 - center) * 0.35;
      if (span > 12) cost += (span - 12) * 0.5;
      for (var k = 1; k < sorted.length; k++) {
        var gap = sorted[k] - sorted[k - 1];
        if (!relaxed && gap > 12) return;
        if (gap > 7) cost += (gap - 7) * 0.4;
        if (sorted[k - 1] < 48 && gap <= 4) cost += 6;   /* 저음 밀집 */
      }
      var bassPc = ((sorted[0] % 12) + 12) % 12;
      if (bassPc === ch.root) cost -= 0.8;
      else if (tones.length > 2 && bassPc === tones[2]) cost += 0.8;
      else if (tones.length > 3 && bassPc === tones[3]) cost += 1.6;
      cost += voiceCost(prev, sorted);
      if (!best || cost < best.cost) best = { cost: cost, notes: sorted };
    }
    function walk(idx, acc, relaxed) {
      if (idx === options.length) { consider(acc, relaxed); return; }
      options[idx].forEach(function (m) { acc.push(m); walk(idx + 1, acc, relaxed); acc.pop(); });
    }
    walk(0, [], false);
    if (!best) walk(0, [], true);
    return best ? best.notes : [fit(60, range)];
  }

  /* --------------------------------------------------------------- 기타 운지 */

  var GUITAR_TUNING = [40, 45, 50, 55, 59, 64];      /* 낮은 E → 높은 e */

  /* 실제로 잡히는 코드 모양 — 4프렛 이내, 뿌리 포함 */
  function guitarShape(ch, opts) {
    opts = opts || {};
    var frets = opts.frets || 19;
    var prevPos = opts.prevPos != null ? opts.prevPos : 0;
    var rootPc = ch.root, pcs = ch.pcs;
    var has7 = (ch.q === '7' || ch.q === 'maj7' || ch.q === 'm7' || ch.q === 'm7b5' || ch.q === 'dim7');
    var seventhPc = has7 ? (ch.q === 'maj7' ? (rootPc + 11) % 12 : (rootPc + (ch.q === 'dim7' ? 9 : 10)) % 12) : null;
    var best = null;
    for (var rs = 0; rs < 3; rs++) {
      var open = GUITAR_TUNING[rs];
      var rf0 = ((rootPc - (open % 12)) + 12) % 12;
      for (var oct = 0; oct < 3; oct++) {
        var rootFret = rf0 + 12 * oct;
        if (rootFret > 12 || rootFret > frets) continue;
        for (var w = 0; w < 3; w++) {
          var lo = Math.max(0, rootFret - 1 - w);
          var hi = Math.min(frets, lo + 3);
          if (rootFret < lo || rootFret > hi) continue;
          var shape = [], haveRoot = false, sounding = 0, covered = {}, openCount = 0, spanNotes = [];
          for (var s = rs; s < 6; s++) {
            var o = GUITAR_TUNING[s], cands = [];
            for (var f = lo; f <= hi; f++) {
              var pc = ((o + f) % 12 + 12) % 12;
              if (pcs.indexOf(pc) < 0) continue;
              cands.push({ f: f, pc: pc });
            }
            if (!cands.length) { shape.push({ s: 5 - s, f: null, midi: null, pc: null }); continue; }
            if (s === rs) {
              var rootCands = cands.filter(function (c) { return c.pc === rootPc; });
              if (rootCands.length) cands = rootCands;
            }
            cands.sort(function (a, b) {
              function rank(x) {
                if (!covered[x.pc]) {
                  if (x.pc === ch.pcs[1]) return 4;
                  if (seventhPc != null && x.pc === seventhPc) return 3.4;
                  if (x.pc === rootPc) return 3;
                  return 2;
                }
                return x.pc === rootPc ? 0.6 : 0.4;
              }
              var d = rank(b) - rank(a);
              if (Math.abs(d) > 1e-9) return d;
              return a.f - b.f;
            });
            var pick = cands[0];
            if (pick.pc === rootPc && s === rs) haveRoot = true;
            covered[pick.pc] = 1;
            if (pick.f === 0) openCount++;
            shape.push({ s: 5 - s, f: pick.f, midi: o + pick.f, pc: pick.pc });
            spanNotes.push(pick.f);
            sounding++;
          }
          if (!haveRoot || sounding < 3) continue;
          var hasThird = shape.some(function (n) { return n.pc != null && n.pc === ch.pcs[1]; });
          var hasFifth = shape.some(function (n) { return n.pc != null && n.pc === ch.pcs[2]; });
          var hasSeventh = seventhPc == null || shape.some(function (n) { return n.pc === seventhPc; });
          var cost = 0;
          cost += (6 - sounding) * 1.5;
          if (!hasThird) cost += 2.4;
          if (!hasFifth) cost += 0.8;
          if (!hasSeventh) cost += 2.2;
          cost += Math.abs((lo + hi) / 2 - 3) * 0.25;
          cost += Math.abs(lo - (prevPos || 0)) * 0.4;
          cost -= openCount * 0.55;
          var nulls = 0, started = false;
          shape.forEach(function (n) { if (n.f != null) started = true; else if (started) nulls++; });
          cost += nulls * 0.55;
          if (!best || cost < best.cost) best = { cost: cost, shape: shape, pos: lo };
        }
      }
    }
    if (!best) {
      var open0 = GUITAR_TUNING[0];
      var rf = ((rootPc - (open0 % 12)) + 12) % 12;
      return [{ midi: open0 + rf, s: 5, f: rf, pc: rootPc }];
    }
    best.shape._pos = best.pos;
    return best.shape.filter(function (n) { return n.f != null; });
  }

  /* 음표에 줄·프렛 붙이기 (이미 붙은 음은 그대로) */
  function assignTab(notes, strings, frets, prevFret) {
    var used = {};
    notes.slice().sort(function (a, b) { return a.midi - b.midi; }).forEach(function (n) {
      if (n.s != null && n.f != null) { used[n.s] = n.f; return; }
      var best = null;
      for (var i = 0; i < strings.length; i++) {
        var f = n.midi - strings[i];
        if (f < 0 || f > frets || used[i] != null) continue;
        var cost = Math.abs(f - (prevFret == null ? 3 : prevFret)) + (f > 12 ? 3 : 0);
        if (!best || cost < best.cost) best = { i: i, f: f, cost: cost };
      }
      if (best) { n.s = best.i; n.f = best.f; used[best.i] = best.f; }
    });
  }

  function toTab(beats, strings, frets, prevFret) {
    if (!strings) return;
    beats.forEach(function (b) {
      var notes = b.notes || [];
      if (!notes.length) return;
      var maxF = null;
      notes.forEach(function (n) { if (n.f != null && (maxF == null || n.f > maxF)) maxF = n.f; });
      assignTab(notes, strings, frets, maxF != null ? maxF : prevFret);
    });
  }

  /* ------------------------------------------------------------ 편곡 만들기 */

  var DIFFS = { easy: '쉽게', orig: '원곡', rich: '풍부하게' };

  var TECHNIQUE = {
    piano: { easy: '블록 반주', orig: '베이스 + 화음', rich: '아르페지오' },
    ep: { easy: '지속 화음', orig: '베이스 + 화음', rich: '아르페지오' },
    organ: { easy: '온음 지속', orig: '반마디 화음', rich: '8분 화음 + 페달' },
    harpsi: { easy: '화음 반주', orig: '고전 아르페지오', rich: '16분 부점 아르페지오' },
    cguitar: { easy: '나일론 스트로크', orig: '클래식 아르페지오', rich: '16분 아르페지오' },
    guitar: { easy: '코드 스트로크', orig: '아르페지오', rich: '16분 아르페지오' },
    eguitar: { easy: '파워 코드', orig: '8분 리프', rich: '16분 처킹 + 리드' },
    bass: { easy: '루트', orig: '루트 · 5도', rich: '워킹 베이스' },
    ukulele: { easy: '스트로크', orig: '4줄 아르페지오', rich: '16분 스트로크' },
    harp: { easy: '넓은 화음', orig: '아르페지오', rich: '3옥타브 글리산도' },
    violin: { easy: '주선율 (단순)', orig: '주선율', rich: '주선율 + 화음' },
    viola: { easy: '두 줄 화음', orig: '알토 화음', rich: '알토 아르페지오' },
    cello: { easy: '낮은 화음', orig: '화음 + 주선율', rich: '저음 아르페지오' },
    contrabass: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 아르페지오' },
    pad: { easy: '온음 지속 화음', orig: '2분음표 화음', rich: '넓은 화음 + 9도' },
    piccolo: { easy: '높은 주선율', orig: '주선율 (한 옥타브 위)', rich: '주선율 + 3도' },
    flute: { easy: '주선율 (단순)', orig: '주선율', rich: '주선율 + 화음' },
    oboe: { easy: '긴 음 주선율', orig: '주선율', rich: '주선율 + 3도' },
    ehorn: { easy: '긴 음 선율', orig: '주선율·대선율', rich: '주선율 + 3도' },
    clarinet: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 화음' },
    bclarinet: { easy: '긴 음 선율', orig: '주선율·내성', rich: '주선율 + 3도' },
    bassoon: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬' },
    ssax: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 3도' },
    asax: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 3도' },
    tsax: { easy: '긴 음 선율', orig: '주선율·화음', rich: '주선율 + 3도' },
    bsax: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬' },
    trumpet: { easy: '팡파레', orig: '주선율', rich: '주선율 + 3도 화음' },
    horn: { easy: '화음 지속', orig: '내성 화음', rich: '넓은 내성 + 5도' },
    trombone: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬 + 글리산도' },
    euphonium: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬' },
    tuba: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬' },
    accordion: { easy: '온음 지속 화음', orig: '반마디 화음', rich: '8분 화음' },
    harmonica: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 3도' },
    marimba: { easy: '8분 아르페지오', orig: '16분 오스티나토', rich: '16분 + 멜로디' },
    timpani: { easy: '강박 타격', orig: '루트 · 5도', rich: '타격 + 말림(롤)' },
    drums: { easy: '기본 리듬', orig: '8비트', rich: '16비트 · 필인' }
  };

  var PRESETS = [
    /* 1.1.6 — 🎻 풀 오케스트라(교향악단) 최대 편성: 19파트
       · 목관 7: 피콜로·플루트·오보에·잉글리시호른·클라리넷·베이스클라리넷·바순
       · 금관 4: 호른·트럼펫·트롬본·튜바
       · 타악 3: 팀파니·마림바(+하프)
       · 현악 5부: 바이올린·스트링 앙상블(제2바이올린/패드)·비올라·첼로·콘트라베이스
       앱 내 편곡·WebAudio 합주는 파트 수 제한이 없습니다(최대 32파트).
       MIDI 내보내기만 General MIDI 16채널에 맞춰 채널을 안전하게 공유합니다. */
    { id: 'orchestra', name: '🎻 풀 오케스트라(교향악단)', insts: ['piccolo', 'flute', 'oboe', 'ehorn', 'clarinet', 'bclarinet', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba', 'timpani', 'harp', 'violin', 'pad', 'viola', 'cello', 'contrabass', 'marimba'] },
    { id: 'wwq', name: '목관 5중주', insts: ['flute', 'oboe', 'clarinet', 'bassoon', 'horn'] },
    { id: 'brassq', name: '금관 5중주', insts: ['trumpet', 'horn', 'trombone', 'euphonium', 'tuba'] },
    { id: 'saxq', name: '색소폰 4중주', insts: ['ssax', 'asax', 'tsax', 'bsax'] },
    { id: 'bigband', name: '재즈 빅밴드 섹션', insts: ['piano', 'ep', 'guitar', 'eguitar', 'bass', 'drums', 'ssax', 'asax', 'tsax', 'bsax', 'trumpet', 'trombone'] },
    { id: 'pluck', name: '기타·하프 앙상블', insts: ['cguitar', 'guitar', 'ukulele', 'harp'] },
    { id: 'full16', name: '16악기 풀 합주', insts: ['piano', 'harp', 'violin', 'viola', 'cello', 'bass', 'flute', 'oboe', 'clarinet', 'trumpet', 'horn', 'trombone', 'timpani', 'marimba', 'pad', 'drums'] },
    { id: 'band', name: '밴드·재즈 합주', insts: ['piano', 'ep', 'eguitar', 'guitar', 'bass', 'asax', 'tsax', 'trumpet', 'trombone', 'drums'] },
    { id: 'strings', name: '현악 합주', insts: ['violin', 'viola', 'cello', 'contrabass', 'pad'] },
    { id: 'wind', name: '관악 합주', insts: ['piccolo', 'flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba'] },
    { id: 'quartet', name: '실내악 4중주', insts: ['violin', 'viola', 'cello', 'piano'] },
    { id: 'acoustic', name: '어쿠스틱 트리오', insts: ['guitar', 'flute', 'cello'] },
    { id: 'keys', name: '건반 앙상블', insts: ['piano', 'ep', 'organ', 'harpsi'] },
    { id: 'perc', name: '타악 앙상블', insts: ['marimba', 'timpani', 'drums'] },
    { id: 'full12', name: '12악기 풀 합주', insts: ['piano', 'guitar', 'eguitar', 'violin', 'viola', 'cello', 'bass', 'flute', 'clarinet', 'trumpet', 'pad', 'drums'] }
  ];

  /* ------------------------------------------------------------ 앙상블 설계 */

  var MELODIC = ['violin', 'flute', 'oboe', 'clarinet', 'trumpet', 'ssax', 'asax', 'tsax',
                 'piccolo', 'ehorn', 'harmonica', 'eguitar', 'marimba'];
  var LEAD_ORDER = ['violin', 'flute', 'oboe', 'clarinet', 'trumpet', 'ssax', 'asax', 'tsax', 'ehorn', 'harmonica',
                    'piccolo', 'eguitar', 'marimba', 'piano', 'cguitar', 'guitar', 'ukulele', 'harp', 'accordion',
                    'harpsi', 'organ', 'ep', 'viola', 'cello', 'bassoon', 'horn', 'trombone', 'euphonium',
                    'bclarinet', 'bsax', 'bass', 'contrabass', 'tuba', 'pad', 'timpani'];
  /* v1.35: 피아노는 반주(화음) 악기로 남기고, 진짜 저음 악기가 있을 때만 저음으로 세운다 */
  var BASS_ORDER = ['contrabass', 'bass', 'cello', 'trombone', 'tuba', 'bassoon', 'euphonium', 'bsax', 'bclarinet', 'timpani'];
  var INNER_ORDER = ['viola', 'horn', 'pad', 'bassoon', 'trombone', 'euphonium', 'accordion', 'oboe', 'clarinet',
                     'tsax', 'asax', 'cello', 'bclarinet', 'tuba', 'bsax', 'organ', 'harpsi', 'ep'];

  var SLOTS = {
    piano: [45, 84], ep: [50, 78], organ: [45, 72], harpsi: [55, 78],
    cguitar: [50, 78], guitar: [50, 78], eguitar: [45, 80], bass: [28, 48], ukulele: [60, 81], harp: [45, 90],
    violin: [67, 96], viola: [52, 70], cello: [38, 57], contrabass: [28, 48], pad: [55, 76],
    piccolo: [84, 104], flute: [72, 96], oboe: [65, 88], ehorn: [55, 76], clarinet: [58, 88],
    bclarinet: [45, 70], bassoon: [40, 62], ssax: [60, 84], asax: [55, 80], tsax: [48, 72], bsax: [38, 58],
    horn: [45, 64], trumpet: [62, 86], trombone: [40, 60], euphonium: [40, 62], tuba: [30, 52],
    accordion: [50, 78], harmonica: [65, 90], marimba: [52, 84], timpani: [36, 55], drums: [35, 81]
  };

  var TONE_LABEL = { third: '3음', fifth: '5음', seventh: '7음', root: '근음' };

  /* ======================================================================
     1.7.6 — 전문가 편곡 엔진 (실음/이조 · 음역/스윗 스팟 · 저음 한계 · 호흡 · 진단)
     ----------------------------------------------------------------------
     편곡·화성·대선율·성부 분배는 항상 **실음(Concert Pitch)** 으로 계산합니다.
     이조악기 조옮김은 화면·PDF 표시 단계에서만 `transposeScore(score,'written')`
     으로 적용하므로 재생 오디오(실음)와 화성이 어긋나지 않습니다.

     written = concert + writtenOffset  (기보음은 실음보다 이만큼 높습니다)
       C 실음 : 플루트·오보에·바이올린·비올라·첼로·피아노·하프·마림바·팀파니·드럼
       기타   : 기보 +12반음 (실음 8vb) — 어쿠스틱·일렉트릭
       Bb조   : 클라리넷·트럼펫 +2, 소프라노 색소폰 +2, 테너 색소폰 +14
       Eb조   : 알토 색소폰 +9, 바리톤 색소폰 +21
       F조    : 프렌치 호른 +7
     ====================================================================== */

  var LOW_LIMIT = 48;                       /* C3 — 이 아래는 2도·3도 밀집 금지 */
  var SAX_TYPES = {
    soprano:  { id: 'soprano',  name: '소프라노 색소폰', short: 'Sop. Sax', written: 2,  family: 'Bb' },
    alto:     { id: 'alto',     name: '알토 색소폰',     short: 'Alto Sax', written: 9,  family: 'Eb' },
    tenor:    { id: 'tenor',    name: '테너 색소폰',     short: 'Ten. Sax', written: 14, family: 'Bb' },
    baritone: { id: 'baritone', name: '바리톤 색소폰',   short: 'Bari. Sax', written: 21, family: 'Eb' }
  };
  var SAX_ORDER = ['soprano', 'alto', 'tenor', 'baritone'];

  /* 악기별 스윗 스팟(가장 잘 울리는 중음역), 호흡, 기보 이조, 악기군, 추천 앙상블 역할 — 36악기
     role: lead(주선율) · obligato(대선율) · harmony(화음) · rhythm(리듬 반주) · bass(저음) */
  var PRO = {
    /* 건반 (4) */
    piano:   { sweet: [48, 84], written: 0,  breath: false, group: '건반',      role: 'rhythm' },
    ep:      { sweet: [50, 80], written: 0,  breath: false, group: '건반',      role: 'harmony' },
    harpsi:  { sweet: [55, 80], written: 0,  breath: false, group: '건반',      role: 'rhythm' },
    organ:   { sweet: [48, 80], written: 0,  breath: false, group: '건반',      role: 'harmony' },
    /* 기타·발현 (6) */
    cguitar: { sweet: [52, 76], written: 12, breath: false, group: '기타·발현', role: 'rhythm' },
    guitar:  { sweet: [52, 76], written: 12, breath: false, group: '기타·발현', role: 'rhythm' },
    eguitar: { sweet: [52, 76], written: 12, breath: false, group: '기타·발현', role: 'rhythm' },
    bass:    { sweet: [33, 52], written: 12, breath: false, group: '기타·발현', role: 'bass' },
    ukulele: { sweet: [60, 81], written: 0,  breath: false, group: '기타·발현', role: 'harmony' },
    harp:    { sweet: [48, 84], written: 0,  breath: false, group: '기타·발현', role: 'harmony' },
    /* 현악 (5) */
    violin:  { sweet: [64, 90], written: 0,  breath: false, group: '현악',      role: 'lead' },
    viola:   { sweet: [55, 76], written: 0,  breath: false, group: '현악',      role: 'harmony' },
    cello:   { sweet: [43, 64], written: 0,  breath: false, group: '현악',      role: 'harmony' },
    contrabass:{ sweet: [33, 52], written: 12, breath: false, group: '현악',    role: 'bass' },
    pad:     { sweet: [55, 76], written: 0,  breath: false, group: '현악',      role: 'harmony' },
    /* 목관 (11) */
    piccolo: { sweet: [84, 102], written: -12, breath: true, group: '목관',    role: 'obligato' },
    flute:   { sweet: [67, 91], written: 0,  breath: true,  group: '목관',      role: 'lead' },
    oboe:    { sweet: [62, 84], written: 0,  breath: true,  group: '목관',      role: 'lead' },
    ehorn:   { sweet: [55, 76], written: 7,  breath: true,  group: '목관',      role: 'obligato' },
    clarinet:{ sweet: [58, 84], written: 2,  breath: true,  group: '목관',      role: 'lead' },
    bclarinet:{ sweet: [46, 70], written: 14, breath: true, group: '목관',      role: 'harmony' },
    bassoon: { sweet: [43, 64], written: 0,  breath: true,  group: '목관',      role: 'bass' },
    ssax:    { sweet: [62, 84], written: 2,  breath: true,  group: '목관',      role: 'lead' },
    asax:    { sweet: [58, 80], written: 9,  breath: true,  group: '목관',      role: 'lead' },
    tsax:    { sweet: [50, 72], written: 14, breath: true,  group: '목관',      role: 'harmony' },
    bsax:    { sweet: [40, 60], written: 21, breath: true,  group: '목관',      role: 'bass' },
    /* 금관 (5) */
    horn:    { sweet: [48, 70], written: 7,  breath: true,  group: '금관',      role: 'harmony' },
    trumpet: { sweet: [62, 82], written: 2,  breath: true,  group: '금관',      role: 'lead' },
    trombone:{ sweet: [43, 62], written: 0,  breath: true,  group: '금관',      role: 'bass' },
    euphonium:{ sweet: [43, 64], written: 0, breath: true,  group: '금관',      role: 'bass' },
    tuba:    { sweet: [33, 50], written: 0,  breath: true,  group: '금관',      role: 'bass' },
    /* 리드·타악 (5) */
    accordion:{ sweet: [52, 76], written: 0, breath: false, group: '리드·타악', role: 'harmony' },
    harmonica:{ sweet: [67, 88], written: 0, breath: true,  group: '리드·타악', role: 'lead' },
    marimba: { sweet: [55, 84], written: 0,  breath: false, group: '리드·타악', role: 'harmony' },
    timpani: { sweet: [40, 55], written: 0,  breath: false, group: '리드·타악', role: 'bass' },
    drums:   { sweet: [35, 81], written: 0,  breath: false, group: '리드·타악', role: 'rhythm' }
  };

  /* 예전 1.7.6 단일 색소폰 인터페이스 호환 — 이제 색소폰 4종은 독립 악기입니다 */
  var SAX_ID_OF_TYPE = { soprano: 'ssax', alto: 'asax', tenor: 'tsax', baritone: 'bsax' };

  var ROLE_OPTIONS = [
    { id: 'lead',     name: '주선율' },
    { id: 'obligato', name: '대선율' },
    { id: 'harmony',  name: '화음 (3·6도)' },
    { id: 'inner',    name: '내성부' },
    { id: 'comp',     name: '리듬 반주' },
    { id: 'bass',     name: '저음' }
  ];
  var ROLE_SHORT = { lead: '주선율', obligato: '대선율', harmony: '화음', inner: '내성부', comp: '반주', bass: '저음' };

  function proOf(inst) {
    if (PRO[inst]) return PRO[inst];
    var r = (S.instOf(inst) || {}).range || [40, 88];
    return { sweet: r.slice(), written: 0, breath: false, group: '' };
  }

  /* 기보 이조 오프셋(반음): 기보음 = 실음 + 이 값 */
  function writtenOffset(inst, saxType) {
    if (inst === 'drums') return 0;
    if (inst === 'sax') return (SAX_TYPES[saxType || 'alto'] || SAX_TYPES.alto).written;
    var P = PRO[inst];
    if (!P) return 0;
    return P.written === 'sax' ? SAX_TYPES.alto.written : (P.written || 0);
  }
  function writtenFamily(off) {
    var a = Math.abs(off) % 12;
    if (a === 2) return 'Bb';
    if (a === 9) return 'Eb';
    if (a === 7) return 'F';
    if (a === 5) return 'G';
    if (a === 0 && off > 0) return '8vb';
    if (a === 0 && off < 0) return '8va';
    return 'C';
  }

  /* 반음 이조 → 조표(5도권) 변화량. 예: +2(Bb) → +2(샵 2개), +9(Eb) → +3, +7(F) → +1 */
  function fifthsDelta(semis) {
    var f = ((7 * (semis || 0)) % 12 + 12) % 12;
    if (f > 6) f -= 12;
    return f;
  }
  function normFifths(f) {
    f = Math.round(f || 0);
    while (f > 7) f -= 12;
    while (f < -7) f += 12;
    return f;
  }
  function keyLabelOf(fifths) {
    var names = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F',
      0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };
    var f = normFifths(fifths);
    return (names[f] || 'C') + (f > 0 ? ' (♯' + f + ')' : f < 0 ? ' (♭' + (-f) + ')' : '');
  }
  function instrumentLabelOf(inst, saxType) {
    if (inst === 'sax') return (SAX_TYPES[saxType || 'alto'] || SAX_TYPES.alto).name;
    return (S.instOf(inst) || {}).name || inst;
  }
  /* 이 악기·색소폰 종류의 이조 안내 */
  function transInfo(inst, saxType, concertKey) {
    var off = writtenOffset(inst, saxType);
    var ck = concertKey || 0;
    var wk = off ? normFifths(ck + fifthsDelta(off)) : ck;
    var fam = inst === 'sax' ? (SAX_TYPES[saxType || 'alto'] || SAX_TYPES.alto).family : writtenFamily(off);
    var absOff = Math.abs(off);
    var upDown = off > 0 ? '높게' : '낮게';
    return {
      inst: inst, saxType: inst === 'sax' ? (saxType || 'alto') : null,
      name: instrumentLabelOf(inst, saxType),
      offset: off, family: fam,
      transposing: off !== 0,
      concertKey: ck, writtenKey: wk,
      concertKeyName: keyLabelOf(ck), writtenKeyName: keyLabelOf(wk),
      text: off === 0 ? 'C 실음(이조 없음)' : fam + ' 이조 · 기보 ' + (off < 0 ? '-' : '+') + absOff + '반음 (실음보다 ' +
        (absOff >= 12 ? (Math.floor(absOff / 12) + '옥타브 ' + ((absOff % 12) ? (absOff % 12) + '반음 ' : '')) : absOff + '반음 ') + upDown + ' 기보)'
    };
  }
  function transposeChordName(name, semis) {
    var ch = parseChord(name);
    if (!ch) return name;
    var root = ((ch.root + semis) % 12 + 12) % 12;
    var useFlat = ((name + '').indexOf('b') >= 0);
    var out = nameOf(root, ch.q, { flat: useFlat });
    if (ch.bassPc != null) out += '/' + nameOf((ch.bassPc + semis + 24) % 12, '', { flat: useFlat });
    return out;
  }

  /* 실음 편곡 악보 → 이조 악보(파트보) 사본.
     mode: 'written' 이면 파트마다 기보 이조를 적용하고 part.key(기조표)를 붙입니다.
     mode: 'concert' 이면 그대로(사본) 돌려줍니다. */
  function transposeScore(score, mode, opts) {
    opts = opts || {};
    var out = JSON.parse(JSON.stringify(score));
    out.meta = out.meta || {};
    if (mode !== 'written') {
      /* 이미 이조 악보로 바꾼 사본이면 기보 이조를 걷어내 실음으로 되돌립니다 */
      if (score.meta && score.meta.viewMode === 'written') {
        var ck = (typeof score.meta.concertKey === 'number') ? score.meta.concertKey : (score.key || 0);
        (out.parts || []).forEach(function (p) {
          var off = p.transpose || 0;
          if (off) {
            p.measures.forEach(function (m) {
              m.beats.forEach(function (b) {
                (b.notes || []).forEach(function (n) { if (typeof n.midi === 'number') n.midi -= off; });
              });
            });
          }
          delete p.key; delete p.transpose; delete p.concertKey;
        });
        if (out.meta.chordsTransposed) {
          var s0 = out.meta.chordsTransposed;
          out.meta.chords = (out.meta.chords || []).map(function (c) { return c ? transposeChordName(c, -s0) : c; });
          delete out.meta.chordsTransposed;
        }
        out.key = ck; out.meta.concertKey = ck;
      }
      out.meta.viewMode = 'concert';
      return out;
    }
    var concertKey = (typeof score.key === 'number' ? score.key : 0);
    out.meta = out.meta || {};
    out.meta.viewMode = 'written';
    out.meta.concertKey = concertKey;
    var firstOff = 0;
    (out.parts || []).forEach(function (p) {
      if (p.inst === 'drums') { p.key = 0; p.transpose = 0; return; }
      var off = writtenOffset(p.inst, p.saxType);
      p.transpose = off;
      p.concertKey = concertKey;
      p.key = off ? normFifths(concertKey + fifthsDelta(off)) : concertKey;
      if (off) {
        if (!firstOff) firstOff = off;
        p.measures.forEach(function (m) {
          m.beats.forEach(function (b) {
            (b.notes || []).forEach(function (n) {
              if (typeof n.midi === 'number') n.midi = n.midi + off;
            });
          });
        });
      }
    });
    if (out.meta && out.meta.chords && (opts.chords === 'written' || opts.transposeChords)) {
      var semis = ((firstOff % 12) + 12) % 12;
      if (semis) {
        out.meta.chords = out.meta.chords.map(function (c) { return c ? transposeChordName(c, semis) : c; });
        out.meta.chordsTransposed = semis;
      }
    }
    return out;
  }

  /* ---- 파트 음표 펼치기/되묶기 (후처리 공용) ---- */
  function flattenPart(part) {
    var out = [], t0 = 0;
    (part.measures || []).forEach(function (m, mi) {
      var ts = m.ts || [4, 4], len = S.measureLen(ts), q = 0;
      (m.beats || []).forEach(function (b) {
        (b.notes || []).forEach(function (n) {
          if (typeof n.midi !== 'number') return;
          out.push({ mi: mi, start: q, dur: Math.max(0.0625, n.dur || b.d || 0.25), midi: n.midi,
                     vel: n.vel || 84, staff: n.staff, s: n.s, f: n.f, e: n.e || '', ar: n.ar || '',
                     voice: n.voice || null, abs: t0 + q, len: len, ts: ts });
        });
        q += b.d || 0;
      });
      t0 += len;
    });
    return out;
  }
  function rebuildPart(part, evs) {
    (part.measures || []).forEach(function (m, mi) {
      var ts = m.ts || [4, 4];
      var ch = (m.beats[0] && m.beats[0].chord) || '';
      var list = evs.filter(function (e) { return e.mi === mi; }).map(function (e) {
        return { start: e.start, dur: e.dur, midi: e.midi, vel: e.vel, staff: e.staff,
                 s: e.s, f: e.f, e: e.e, ar: e.ar, voice: e.voice };
      });
      var nm = S.makeMeasure(ts, list);
      if (ch && nm.beats.length) nm.beats[0].chord = ch;
      part.measures[mi] = nm;
    });
  }
  /* 타브 악기는 줄·프렛으로 실제 잡히는 음역을 좁혀 계산합니다 */
  function playableRangeOf(part, I) {
    var r = I.range.slice();
    if (part.strings && part.strings.length) {
      var low = Math.min.apply(null, part.strings);
      var high = Math.max.apply(null, part.strings) + (I.frets || 19);
      r = [Math.max(r[0], low), Math.min(r[1], high)];
    }
    return r;
  }

  /* 프레이즈 단위 옥타브 보정 — 음역·스윗 스팟 밖으로 치우친 구간은
     프레이즈 전체를 옥타브 이동해 멜로디 윤곽을 그대로 살립니다. */
  function phraseSweetFit(part, inst, I, stats) {
    if (inst === 'drums') return;
    var P = proOf(inst), sweet = P.sweet || I.range;
    var range = playableRangeOf(part, I);
    var evs = flattenPart(part);
    if (!evs.length) return;
    evs.sort(function (a, b) { return a.abs - b.abs || a.midi - b.midi; });
    var groups = [], cur = null, curEnd = -1;
    evs.forEach(function (e) {
      if (!cur || (e.abs - curEnd) >= 0.75) { cur = []; groups.push(cur); curEnd = e.abs + e.dur; }
      cur.push(e);
      curEnd = Math.max(curEnd, e.abs + e.dur);
    });
    var shifted = 0;
    groups.forEach(function (g) {
      if (!g.length) return;
      var ms = g.map(function (e) { return e.midi; }).sort(function (a, b) { return a - b; });
      var med = ms[Math.floor(ms.length / 2)], lo = ms[0], hi = ms[ms.length - 1];
      var shift = 0;
      if (med > sweet[1] + 1) shift = -12 * Math.max(1, Math.round((med - sweet[1]) / 12 + 0.25));
      else if (med < sweet[0] - 1) shift = 12 * Math.max(1, Math.round((sweet[0] - med) / 12 + 0.25));
      while (shift > 0 && hi + shift > range[1]) shift -= 12;
      while (shift < 0 && lo + shift < range[0]) shift += 12;
      if (!shift) return;
      g.forEach(function (e) {
        e.midi = e.midi + shift;
        shifted++;
      });
    });
    /* 혹시 남은 음역 밖 음은 옥타브 감기 */
    evs.forEach(function (e) {
      while (e.midi < range[0]) e.midi += 12;
      while (e.midi > range[1]) e.midi -= 12;
    });
    if (shifted) {
      rebuildPart(part, evs);
      if (stats) stats.shifted += shifted;
    }
  }

  /* 저음 한계(Low Interval Limit): C3(MIDI 48) 아래에서는 2도·3도 밀집을 피하고
     근음·5도·옥타브 위주로 비웁니다. */
  function lowDensePairs(midis) {
    var low = midis.filter(function (m) { return m < LOW_LIMIT; }).sort(function (a, b) { return a - b; });
    var n = 0;
    for (var i = 1; i < low.length; i++) if (low[i] - low[i - 1] <= 4) n++;
    return n;
  }
  function lowLimitEvent(notes, range) {
    if (notes.length < 2) return notes;
    var sorted = notes.slice().sort(function (a, b) { return a.midi - b.midi; });
    var kept = [sorted[0]];
    for (var i = 1; i < sorted.length; i++) {
      var n = sorted[i], prev = kept[kept.length - 1];
      if (prev.midi < LOW_LIMIT && (n.midi - prev.midi) <= 4) continue;   /* 저음의 2·3도 제거 */
      kept.push(n);
    }
    /* 뼈대가 하나만 남았으면 5도를 더해 근음·5도로 */
    if (kept.length === 1 && sorted.length >= 2 && kept[0].midi < LOW_LIMIT) {
      var hi = range ? range[1] : 108;
      if (kept[0].midi + 7 <= hi) {
        kept.push({ mi: kept[0].mi, start: kept[0].start, dur: kept[0].dur, midi: kept[0].midi + 7,
                    vel: Math.max(40, (kept[0].vel || 84) - 10), staff: kept[0].staff,
                    s: null, f: null, e: '', ar: '', voice: kept[0].voice, _added: true });
      }
    }
    return kept;
  }
  function lowLimitPart(part, inst, I, stats) {
    if (inst === 'drums') return;
    var evs = flattenPart(part);
    if (!evs.length) return;
    var groups = {}, order = [];
    evs.forEach(function (e) {
      var k = e.mi + ':' + Math.round(e.start * 48);
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(e);
    });
    var out = [], fixed = 0, changed = false;
    order.sort(function (a, b) {
      var pa = a.split(':'), pb = b.split(':');
      return (+pa[0]) - (+pb[0]) || (+pa[1]) - (+pb[1]);
    });
    order.forEach(function (k) {
      var g = groups[k];
      var dense = lowDensePairs(g.map(function (e) { return e.midi; }));
      if (!dense) { out = out.concat(g); return; }
      var kept = lowLimitEvent(g, I.range);
      fixed += (g.length - kept.length) || 1;
      changed = true;
      out = out.concat(kept);
    });
    if (changed) {
      rebuildPart(part, out);
      if (stats) stats.lowFixed += fixed;
    }
  }

  /* 1.7.6 — 여러 파트를 합쳤을 때도 C3 아래 2·3도가 겹치지 않도록
     저음역 음을 그 마디 코드의 근음·5도(피치클래스)로 정리합니다. */
  function snapLowToChord(score, chordNames) {
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, (p.measures || []).length); });
    var touched = [];
    for (var mi = 0; mi < nbars; mi++) {
      var ch = parseChord(chordNames && chordNames[mi]);
      if (!ch) continue;
      var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
      var allow = [ch.root, fifthPc];
      score.parts.forEach(function (p) {
        if (p.inst === 'drums') return;
        /* 저음 파트는 가장 아래 성부라 3음·접근음이 저음에 있어도 밀집이 아닙니다.
           예전에는 이를 옥타브 올려 내성부 음역으로 침범시켰습니다. */
        if (p.planRole === 'bass' || p.role === 'bass' || p.planRole === 'lead') return;
        var m = p.measures[mi]; if (!m) return;
        var I = S.instOf(p.inst), range = I.range;
        var changed = false;
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (typeof n.midi !== 'number' || n.midi >= LOW_LIMIT) return;
            if (allow.indexOf(S.pcOf(n.midi)) >= 0) return;
            /* 3음·7음 등은 한 옥타브 올려 C3 위로 (음역을 넘으면 그대로) */
            var raised = n.midi;
            while (raised < LOW_LIMIT && raised + 12 <= range[1]) raised += 12;
            if (raised < LOW_LIMIT && score.parts.length >= 15) {
              /* 1.1.6 — 큰 편성에서 음역 끝(예: 콘트라베이스 B1→B2=47)에 걸려 아직 C3 아래면
                 코드의 근음·5도 중 가장 가까운 음으로 옮겨 저음역 2·3도 밀집을 막습니다
                 (15파트 미만 소편성은 1.1.5 동작 그대로) */
              var bestM = raised, bestD = 99;
              allow.forEach(function (pc) {
                var up = (((pc - S.pcOf(raised)) % 12) + 12) % 12;
                [0, -12, 12].forEach(function (d2) {
                  var m2 = raised + up + d2;
                  if (m2 < range[0] || m2 > range[1] || m2 >= LOW_LIMIT) return;
                  if (m2 === raised) return;
                  var dd = Math.abs(m2 - raised);
                  if (dd < bestD) { bestD = dd; bestM = m2; }
                });
              });
              if (bestM !== raised) raised = bestM;
            }
            if (raised !== n.midi) {
              n.midi = raised; n.s = null; n.f = null; changed = true;
            }
          });
        });
        if (changed) touched.push(p);
      });
    }
    touched.forEach(function (p) {
      var I = S.instOf(p.inst);
      if (!p.strings || !p.strings.length) return;
      p.measures.forEach(function (m) {
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (n.s == null || n.f == null || p.strings[n.s] + n.f !== n.midi) { n.s = null; n.f = null; }
          });
          assignTab(b.notes || [], p.strings, I.frets || 19);
        });
      });
    });
  }

  /* 관악기 프레이즈 호흡 — 긴 연속 구간 끝에 짧은 숨표 여백을 만듭니다 */
  function addBreathRests(part, inst, I, stats) {
    if (!proOf(inst).breath) return;
    var evs = flattenPart(part);
    if (!evs.length) return;
    evs.sort(function (a, b) { return a.abs - b.abs || a.midi - b.midi; });
    var onsets = [];
    evs.forEach(function (e) {
      var g = onsets[onsets.length - 1];
      if (g && Math.abs(g.abs - e.abs) < 1e-6) g.notes.push(e);
      else onsets.push({ abs: e.abs, notes: [e] });
    });
    var run = 0, breaths = 0, changed = false;
    for (var i = 0; i < onsets.length; i++) {
      var o = onsets[i];
      var dur = Math.max.apply(null, o.notes.map(function (n) { return n.dur; }));
      var next = onsets[i + 1];
      var gap = next ? (next.abs - (o.abs + dur)) : 999;
      if (gap >= 0.24) run = 0;
      run += dur;
      if (run >= 5.5 && dur >= 0.75 && gap < 0.24) {
        var cut = Math.min(0.3, dur * 0.35);
        o.notes.forEach(function (n) { n.dur = Math.max(0.25, dur - cut); });
        run = 0; breaths++; changed = true;
      }
    }
    if (changed) {
      rebuildPart(part, evs);
      if (stats) stats.breath += breaths;
    }
  }

  /* 편곡 결과 진단 — 편곡 화면의 [편곡 원리 체크]와 시험이 함께 씁니다 */
  function checkArrangement(score) {
    var res = {
      parts: [], transposing: [],
      range: { total: 0, inRange: 0, sweet: 0, sweetPct: 0 },
      lowLimit: { violations: 0 },
      roles: {}, roleCounts: {},
      breath: 0, clashes: 0, shifted: 0, lowFixed: 0, ok: true
    };
    if (!score || !score.parts) return res;
    var diag = (score.meta && score.meta.diag) || null;
    if (diag) { res.shifted = diag.shifted || 0; res.lowFixed = diag.lowFixed || 0; res.breath = diag.breath || 0; }
    var nbars = 0;
    score.parts.forEach(function (p) {
      nbars = Math.max(nbars, (p.measures || []).length);
      var I = S.instOf(p.inst), R = I.range, P = proOf(p.inst);
      var total = 0, inR = 0, sw = 0;
      flattenPart(p).forEach(function (e) {
        if (p.inst === 'drums') return;
        total++; res.range.total++;
        if (e.midi >= R[0] && e.midi <= R[1]) { inR++; res.range.inRange++; }
        if (e.midi >= P.sweet[0] && e.midi <= P.sweet[1]) { sw++; res.range.sweet++; }
      });
      var role = p.planRole || p.role || '';
      res.roles[p.inst] = role;
      res.roleCounts[role] = (res.roleCounts[role] || 0) + 1;
      var ti = transInfo(p.inst, p.saxType, score.meta && score.meta.concertKey != null ? score.meta.concertKey : (score.key || 0));
      if (ti.transposing) res.transposing.push(ti);
      res.parts.push({ inst: p.inst, name: p.name, role: role, total: total, inRange: inR, sweet: sw,
                       sweetPct: total ? Math.round(100 * sw / total) : 0, trans: ti });
    });
    res.range.sweetPct = res.range.total ? Math.round(100 * res.range.sweet / res.range.total) : 100;
    /* 저음 한계 위반: 같은 시점에 울리는 C3 아래 두 음의 간격이 2도~3도(1~4반음) */
    for (var mi = 0; mi < nbars; mi++) {
      var evs = [];
      score.parts.forEach(function (p) {
        if (p.inst === 'drums') return;
        var m = p.measures[mi]; if (!m) return;
        var q = 0;
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            evs.push({ midi: n.midi, start: q, end: q + Math.max(0.12, Math.min(n.dur || b.d, 16)), pi: p.inst });
          });
          q += b.d || 0;
        });
      });
      for (var i = 0; i < evs.length; i++) {
        for (var j = i + 1; j < evs.length; j++) {
          var a = evs[i], b2 = evs[j];
          if (a.midi >= LOW_LIMIT || b2.midi >= LOW_LIMIT) continue;
          if (Math.min(a.end, b2.end) - Math.max(a.start, b2.start) < 0.12) continue;
          var d = Math.abs(a.midi - b2.midi);
          if (d >= 1 && d <= 4) res.lowLimit.violations++;
          if (d === 1 || d === 13) res.clashes++;
        }
      }
    }
    res.ok = res.range.inRange === res.range.total && res.lowLimit.violations === 0 && res.clashes === 0;
    return res;
  }

  /* 앙상블 역할 배분 — 주선율·화음 내성부·리듬 반주·저음·타악
     opts.lead 로 사용자가 주선율 악기를 직접 고를 수 있습니다. */
  function planEnsemble(items, opts) {
    opts = opts || {};
    var ids = items.map(function (x) { return x.inst; });
    var has = function (id) { return ids.indexOf(id) >= 0; };
    var n = ids.length, plans = {};
    var lead = null, i;
    if (n === 1) lead = ids[0];
    else if (opts.lead && has(opts.lead) && opts.lead !== 'drums') lead = opts.lead;
    else if (opts.roles && ids.filter(function (id) { return opts.roles[id] === 'lead' && id !== 'drums'; })[0]) {
      lead = ids.filter(function (id) { return opts.roles[id] === 'lead' && id !== 'drums'; })[0];
    }
    else for (i = 0; i < LEAD_ORDER.length; i++) if (has(LEAD_ORDER[i]) && LEAD_ORDER[i] !== 'drums') { lead = LEAD_ORDER[i]; break; }
    if (!lead) lead = ids[0];
    var bass = null;
    for (i = 0; i < BASS_ORDER.length; i++) {
      if (has(BASS_ORDER[i]) && BASS_ORDER[i] !== lead) { bass = BASS_ORDER[i]; break; }
    }
    var harmony = [];
    if (n > 1) {
      MELODIC.forEach(function (id) {
        if (id !== lead && has(id)) harmony.push(id);
      });
    }
    plans.__lead = lead;
    var tones = ['third', 'fifth', 'seventh'];
    var tonal = 0;
    ids.forEach(function (id) {
      var p = { role: 'comp', slot: SLOTS[id] || null, rhythm: 'on', density: 1, harmonyInterval: 3, tone: null };
      if (id === lead) {
        p.role = 'lead';
        p.slot = SLOTS[id] ? [Math.max(SLOTS[id][0], 60), SLOTS[id][1]] : [60, 96];
      } else if (id === bass) {
        p.role = 'bass';
      } else if (harmony.indexOf(id) >= 0) {
        p.role = 'harmony';
        var hi = harmony.indexOf(id);
        p.harmonyInterval = [3, 6, 8, -3, -6][hi % 5];
      } else if (INNER_ORDER.indexOf(id) >= 0) {
        p.role = 'inner';
        p.tone = tones[tonal++ % 3];
      } else {
        p.role = 'comp';
      }
      plans[id] = p;
    });
    /* 1.7.6 — 사용자가 파트별 역할을 직접 고칠 수 있습니다 (opts.roles) */
    var ovLead = null;
    if (opts.roles) {
      ids.forEach(function (id) {
        var ov = opts.roles[id];
        if (!ov || ov === 'auto') return;
        var p = plans[id];
        if (ov === 'lead') {
          p.role = 'lead';
          p.slot = SLOTS[id] ? [Math.max(SLOTS[id][0], 60), SLOTS[id][1]] : [60, 96];
          ovLead = id;
        } else if (ov === 'obligato') {
          p.role = 'obligato';
          if (!p.harmonyInterval || p.harmonyInterval === 3) p.harmonyInterval = 3;
          if (!p.slot) p.slot = SLOTS[id] || null;
        } else if (ov === 'harmony') {
          p.role = 'harmony';
        } else if (ov === 'inner') {
          p.role = 'inner';
          if (!p.tone) p.tone = 'third';
        } else if (ov === 'comp') {
          p.role = 'comp';
        } else if (ov === 'bass') {
          p.role = 'bass';
        }
      });
    }
    if (ovLead) {
      plans.__lead = ovLead;
      ids.forEach(function (id) {
        if (id !== ovLead && plans[id].role === 'lead') {
          plans[id].role = MELODIC.indexOf(id) >= 0 ? 'harmony' : 'inner';
          if (plans[id].role === 'inner' && !plans[id].tone) plans[id].tone = 'fifth';
        }
      });
      lead = ovLead;
    }
    /* 리듬 반주는 서로 엇갈리게 (피아노 1·3박 / 기타 오프비트) */
    var comps = ids.filter(function (id) { return plans[id].role === 'comp'; });
    if (comps.length >= 2) {
      comps.sort(function (a, b) {
        var pa = ['piano', 'ep', 'organ', 'harpsi', 'marimba', 'harp', 'guitar', 'eguitar'].indexOf(a);
        var pb = ['piano', 'ep', 'organ', 'harpsi', 'marimba', 'harp', 'guitar', 'eguitar'].indexOf(b);
        return pa - pb;
      });
      comps.forEach(function (id, k) { plans[id].rhythm = k % 2 ? 'off' : 'on'; });
    }
    /* 악기가 많을수록 각 파트는 절제 */
    var dens = n >= 10 ? 0.55 : n >= 7 ? 0.7 : n >= 5 ? 0.85 : 1;
    /* 1.1.6 — 15파트 이상 큰 편성: 내성부가 각자 화음(2~3음) 통째로 치면
       성부가 겹쳐 충돌 청소에서 음이 대거 덜어져 파트가 비어 버립니다.
       내성부마다 배정된 화음 구성음 한 음(근음·3음·5음·7음)만 맡아
       실제 관현악처럼 성부를 나눠 두께를 유지합니다. */
    var singleInner = n >= 15;
    ids.forEach(function (id) {
      if (id === '__lead') return;
      plans[id].density = dens;
      if (plans[id].role === 'inner') plans[id].single = singleInner;
      plans[id].label = labelOf(id, plans[id]);
    });
    if (singleInner) {
      /* 내성부를 낮은 악기부터 정렬해 C3 위~높은 음역까지 균등한 목표 음높이를 주고,
         화음 구성음(근음·3음·5음·7음)을 번갈아 배정합니다. 각 성부가 서로 다른
         음높이 띠를 맡아 겹침·충돌 없이 관현악 내성을 채웁니다. */
      var innerIds = ids.filter(function (id) { return plans[id].role === 'inner'; });
      innerIds.sort(function (a, b) {
        var ra = S.instOf(a).range, rb = S.instOf(b).range;
        return (ra[0] + ra[1]) - (rb[0] + rb[1]);
      });
      var tLo = 49, tHi = 72, m = innerIds.length;
      var innerTones = ['root', 'third', 'fifth'];
      innerIds.forEach(function (id, k) {
        var r = S.instOf(id).range;
        var t = m === 1 ? (r[0] + r[1]) / 2 : tLo + (tHi - tLo) * k / (m - 1);
        t = clamp(t, r[0] + 2, r[1] - 2);
        plans[id].singleTarget = t;
        plans[id].tone = innerTones[k % innerTones.length];
        plans[id].label = labelOf(id, plans[id]);
      });
    }
    return plans;
  }

  function labelOf(id, plan) {
    var I = S.instOf(id);
    if (plan.role === 'lead') return I.name + ' (주선율)';
    if (plan.role === 'obligato') return I.name + ' (대선율' +
      (plan.harmonyInterval === 6 ? ' · 6도' : plan.harmonyInterval === 8 ? ' · 8도 아래' : ' · 3도') + ')';
    if (plan.role === 'harmony') {
      var hi = plan.harmonyInterval;
      return I.name + (hi === 8 ? ' (한 옥타브 아래)' : hi === 6 ? ' (6도 아래 화음)' :
        hi === -3 ? ' (3도 위 화음)' : hi === -6 ? ' (6도 위 화음)' : ' (3도 아래 화음)');
    }
    if (plan.role === 'bass') return I.name + ' (저음)';
    if (plan.role === 'inner') return I.name + ' (' + (TONE_LABEL[plan.tone] || '화성') + ')';
    if (id === 'drums') return I.name;
    return I.name + (plan.rhythm === 'off' ? ' (오프비트)' : ' (반주)');
  }

  function slotRange(I, plan) {
    var s = plan && plan.slot;
    if (!s) return I.range;
    var lo = Math.max(I.range[0], s[0]), hi = Math.min(I.range[1], s[1]);
    if (hi - lo < 12) return I.range;
    return [lo, hi];
  }

  /* --------------------------------------------------------------- 공통 재료 */

  function ev(q, dur, notes) { return { q: q, dur: dur, notes: notes || [] }; }
  function nt(midi, dur, vel) { return { midi: midi, dur: dur, vel: vel || 84 }; }

  function melodyLine(mel, I, diff, off) {
    var out = [];
    mel.forEach(function (g) {
      var midi = fit(g.midi + (off || 0), I.range);
      var dur = diff === 'easy' ? Math.max(g.dur, 1) : g.dur;
      out.push({ q: g.q, dur: dur, midi: midi });
    });
    if (diff === 'easy') {
      var simple = [];
      out.forEach(function (n) {
        var prev = simple[simple.length - 1];
        if (prev && n.q - prev.q < 0.75 && prev.dur <= 1) return;
        simple.push(n);
      });
      simple.forEach(function (n, i) {
        var next = simple[i + 1];
        n.dur = next ? Math.max(n.dur, next.q - n.q) : Math.max(n.dur, len0(simple, n));
      });
      out = simple;
    }
    return out;
  }
  function len0(list, n) { return 1; }

  function harmonyBelow(midi, ch, scale, interval) {
    if (interval === 8) return midi - 12;
    var cands = interval === 6 ? [8, 9, 7, 10, 5, 12] : [3, 4, 5, 2, 6, 7, 8, 9];
    var i, m, fallback = null;
    for (i = 0; i < cands.length; i++) {
      m = midi - cands[i];
      if (ch.pcs.indexOf(S.pcOf(m)) < 0) continue;
      var dpc = Math.abs(S.pcOf(m) - S.pcOf(midi)) % 12;
      if (dpc === 1 || dpc === 11) { if (fallback == null) fallback = m; continue; }
      return m;
    }
    if (fallback != null) return fallback;
    for (i = 0; i < cands.length; i++) { m = midi - cands[i]; if (!scale || scale.indexOf(S.pcOf(m)) >= 0) return m; }
    return midi - cands[0];
  }

  function avoidClash(midi, others, range) {
    function badAt(m) {
      for (var i = 0; i < others.length; i++) {
        var d = Math.abs(m - others[i]) % 12;
        if (d === 1 || d === 11) return true;
      }
      return false;
    }
    if (!badAt(midi)) return clamp(midi, range[0], range[1]);
    /* 성부 위치를 지키는 쪽(아래 성부면 아래 옥타브)을 먼저 시도합니다 */
    var below = others.length && midi < Math.max.apply(null, others);
    var tries = below ? [midi - 12, midi + 12] : [midi + 12, midi - 12];
    for (var k = 0; k < tries.length; k++) {
      if (tries[k] >= range[0] && tries[k] <= range[1] && !badAt(tries[k])) return tries[k];
    }
    return clamp(midi, range[0], range[1]);
  }

  /* ------------------------------------------------------------ 악기별 생성 */

  /* --- 피아노 · 일렉트릭 피아노 --- */
  function pianoBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var lh = [Math.max(I.range[0], 36), Math.min(I.range[1], 60)];
    var rh = [Math.max(I.range[0], 55), Math.min(I.range[1], 88)];
    var isLead = plan.role ? plan.role === 'lead' : true;
    var bass = rootPitch(ch, lh, st, 45);
    var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
    var fifth = relPitch(bass, ((fifthPc - ch.root) % 12 + 12) % 12, lh);
    var oct = bass + 12 <= lh[1] ? bass + 12 : bass;
    var q2, i;

    /* 왼손 */
    if (diff === 'easy') {
      out.push(ev(0, len, [nt(bass, len, 78)]));
    } else if (diff === 'orig') {
      if (step === 0.5) {
        out.push(ev(0, len, [nt(bass, len, 78)]));
        out.push(ev(len / 2, len / 2, [nt(fifth, len / 2, 66)]));
      } else if (nBeats === 3) {
        out.push(ev(0, step * 2, [nt(bass, step * 2, 78)]));
        out.push(ev(step * 2, step, [nt(mi % 2 ? oct : fifth, step, 68)]));
      } else {
        out.push(ev(0, len / 2, [nt(bass, len / 2, 78)]));
        out.push(ev(len / 2, len / 2, [nt(mi % 2 ? oct : fifth, len / 2, 68)]));
      }
    } else {
      var sub = step / 2;
      var seq = (mi % 2) ? [bass, oct, fifth, oct] : [bass, fifth, oct, fifth];
      i = 0;
      for (q2 = 0; q2 < len - 1e-6; q2 += sub) {
        out.push(ev(q2, sub * 0.92, [nt(seq[i % seq.length], sub * 0.92, i === 0 ? 82 : 66)]));
        i++;
      }
    }

    /* 오른손 */
    if (isLead) {
      var line = melodyLine(mel, I, diff, 0);
      if (!line.length) {
        var hold = voiceChord(ch, { range: rh, n: 3, prev: st.rh, center: (rh[0] + rh[1]) / 2 });
        st.rh = hold;
        out.push(ev(0, len, hold.map(function (m, k) { return nt(m, len, k === 0 ? 78 : 68); })));
      } else {
        line.forEach(function (n) {
          var dur = n.dur, top = fit(n.midi, rh);
          var inner = voiceChord(ch, { range: [rh[0], Math.max(rh[0] + 6, top - 3)],
                                       n: diff === 'easy' ? 2 : 3, prev: st.rh });
          var notes = inner.filter(function (m) { return m < top - 1; })
            .slice(-2).map(function (m) { return nt(m, dur, 64); });
          notes.push(nt(top, dur, 92));
          out.push(ev(n.q, dur, notes));
          st.rh = notes.map(function (x) { return x.midi; });
        });
      }
    } else {
      var voicing = voiceChord(ch, { range: rh, n: diff === 'easy' ? 2 : 3, prev: st.rh,
                                     center: (rh[0] + rh[1]) / 2 });
      st.rh = voicing;
      var hits = [];
      if (diff === 'easy') {
        hits = [0, len / 2];
      } else if (plan.rhythm === 'off') {
        for (q2 = step / 2; q2 < len - 1e-6; q2 += step) hits.push(q2);
      } else {
        for (q2 = 0; q2 < len - 1e-6; q2 += step) hits.push(q2);
      }
      /* 같은 화음 안에서 중심을 옮겨 보이싱을 튀게 하지 않습니다 */
      var altVoice = voiceChord(ch, { range: rh, n: diff === 'easy' ? 2 : 3, prev: voicing,
                                      center: (rh[0] + rh[1]) / 2 });
      hits.forEach(function (q3, k) {
        var d = (k + 1 < hits.length ? hits[k + 1] - q3 : len - q3);
        var vv = (k % 2 === 1 && diff !== 'easy') ? altVoice : voicing;
        out.push(ev(q3, d * 0.94, vv.map(function (m, j) { return nt(m, d * 0.94, k === 0 ? 82 : 70 - j * 3); })));
      });
      if (diff === 'rich') {
        /* 사이를 잇는 8분 아르페지오 — 같은 화음이 반복되는 느낌을 덜어 줍니다 */
        var u = (ch.pcs.length > 2) ? ch.pcs[2] : ch.root;
        var pass = nearestPitch(u, voicing[Math.floor(voicing.length / 2)], rh);
        out.push(ev(len * 0.75, len * 0.25, [nt(pass, len * 0.25, 58)]));
      }
    }
    return out;
  }

  /* --- 파이프 오르간 --- */
  function organBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var st = ctx.state();
    var plan = ctx.plan || {};
    var pedal = [Math.max(I.range[0], 36), Math.min(I.range[1], 55)];
    var up = [Math.max(I.range[0], 55), Math.min(I.range[1], 84)];
    var root = rootPitch(ch, pedal, st, 43);
    var voice = voiceChord(ch, { range: up, n: diff === 'rich' ? 3 : 2, prev: st.v, center: (up[0] + up[1]) / 2 });
    st.v = voice;
    out.push(ev(0, len, [nt(root, len, 64)]));
    if (diff === 'easy') {
      out.push(ev(0, len, voice.map(function (m, i) { return nt(m, len, 58); })));
    } else if (diff === 'orig') {
      out.push(ev(0, len / 2, voice.map(function (m) { return nt(m, len / 2, 56); })));
      out.push(ev(len / 2, len / 2, voice.map(function (m) { return nt(m, len / 2, 52); })));
    } else {
      var sub = step / 2;
      for (var q = 0; q < len - 1e-6; q += sub) {
        out.push(ev(q, sub * 0.9, voice.map(function (m, i) { return nt(m, sub * 0.9, i === 0 ? 62 : 48); })));
      }
    }
    return out;
  }

  /* --- 하프시코드 --- */
  function harpsiBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var st = ctx.state();
    var plan = ctx.plan || {};
    var slot = slotRange(I, plan);
    var voice = voiceChord(ch, { range: slot, n: diff === 'easy' ? 2 : 3, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    var expanded = voice.concat(voice.map(function (m) { return fit(m + 12, slot); }));
    if (diff === 'easy') {
      out.push(ev(0, len / 2, voice.map(function (m) { return nt(m, len / 2, 78); })));
      out.push(ev(len / 2, len / 2, expanded.slice(-2).map(function (m) { return nt(m, len / 2, 72); })));
      return out;
    }
    var unit = diff === 'rich' ? 0.25 : 0.5;
    var count = Math.round(len / unit);
    var seq = expanded.concat(expanded.slice(0, -1).reverse());
    for (var i = 0; i < count; i++) {
      var idx = (mi % 2) ? (seq.length - 1 - (i % seq.length) + seq.length) % seq.length : i % seq.length;
      var d = (diff === 'rich' && i % 2 === 0) ? unit * 1.25 : unit * 0.9;
      out.push(ev(i * unit, unit, [nt(seq[idx], d, i % 4 === 0 ? 88 : 70)]));
    }
    return out;
  }

  /* --- 하프 --- */
  function harpBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var low = [slot[0], Math.min(slot[0] + 14, slot[1])];
    var high = [Math.max(slot[0] + 10, 60), slot[1]];
    var tones = [];
    st.reg = st.reg || [];
    [low, [Math.round((slot[0] + slot[1]) / 2) - 5, Math.round((slot[0] + slot[1]) / 2) + 7], high].forEach(function (r, ri) {
      var v = voiceChord(ch, { range: [Math.max(slot[0], r[0]), Math.min(slot[1], r[1])], n: 2, prev: st.reg[ri] });
      st.reg[ri] = v;
      v.forEach(function (m) { if (tones.indexOf(m) < 0) tones.push(m); });
    });
    if (!tones.length) tones = [fit(60, slot)];
    tones.sort(function (a, b) { return a - b; });
    /* 아르페지오가 너무 넓게 튀지 않도록 2옥타브 안으로 */
    var lo0 = tones[0];
    tones = tones.filter(function (m) { return m <= lo0 + 28; });
    if (diff === 'easy') {
      out.push(ev(0, len, tones.filter(function (m, i) { return i % 2 === 0 || i === tones.length - 1; })
        .map(function (m, i) { return nt(m, len, 80 - i * 4); })));
      return out;
    }
    var unit = diff === 'rich' ? 0.25 : 0.5;
    var count = Math.round(len / unit);
    var seq = tones.concat(tones.slice(0, -1).reverse());
    for (var i = 0; i < count; i++) {
      var idx = (mi % 2) ? seq.length - 1 - (i % seq.length) : i % seq.length;
      idx = ((idx % seq.length) + seq.length) % seq.length;
      out.push(ev(i * unit, unit, [nt(seq[idx], unit * 1.3, i % 2 ? 64 : 82)]));
    }
    return out;
  }

  /* --- 어쿠스틱 기타 --- */
  function guitarBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var shape = guitarShape(ch, { frets: I.frets || 19, prevPos: st.pos || 0 });
    if (!shape.length) return out;
    st.pos = shape._pos != null ? shape._pos : (st.pos || 0);
    var bass = shape[0];
    var upper = shape.length > 1 ? shape.slice(1) : [shape[0]];
    function pick(k) { return upper[Math.min(k, upper.length - 1)]; }
    function play(n, q, d, vel) {
      out.push(ev(q, d, [{ midi: n.midi, dur: d, vel: vel, s: n.s, f: n.f }]));
    }
    var hits, i;
    if (diff === 'easy' || plan.rhythm === 'off') {
      if (plan.rhythm === 'off') hits = [];
      else if (nBeats >= 4) hits = [0, 2];
      else if (nBeats === 3) hits = [0, 2];
      else if (step === 0.5) hits = [0, 1.5];
      else hits = [0];
      if (plan.rhythm === 'off') {
        for (var qo = step / 2; qo < len - 1e-6; qo += step) hits.push(qo);
      }
      hits.forEach(function (q, k) {
        var d = (k + 1 < hits.length ? hits[k + 1] - q : len - q);
        var notes = shape.map(function (n, j) { return { midi: n.midi, dur: d * 0.92, vel: 90 - j * 3, s: n.s, f: n.f }; });
        out.push({ q: q, dur: d, notes: notes, strum: 'down' });
      });
      return out;
    }
    /* 아르페지오 — 박자표별 패턴, 마디마다 방향을 바꿉니다 */
    var unit = diff === 'rich' ? 0.25 : 0.5;
    var count = Math.round(len / unit);
    var pat44 = [0, 1, 2, 3, 2, 1, 2, 3];
    var pat3 = [0, 1, 2, 3, 2, 1];
    var pat6 = [0, 1, 2, 3, 2, 1];
    var pat2 = [0, 1, 2, 1];
    var pat12 = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1];
    var base;
    if (len / unit <= 4.5) base = pat2;
    else if (step === 0.5) base = count > 6 ? pat12 : pat6;
    else if (nBeats === 3) base = pat3;
    else if (diff === 'rich') base = [0, 1, 2, 3, 2, 1, 2, 3, 3, 2, 1, 2, 1, 2, 3, 2];
    else base = pat44;
    if (base.length < count) {
      var ext = [];
      while (ext.length < count) ext = ext.concat(base);
      base = ext;
    }
    var rot = mi % 3;
    for (i = 0; i < count; i++) {
      var idx = base[(i + rot) % base.length];
      if (i === 0) idx = 0;
      var n = idx === 0 ? bass : pick(idx - 1);
      if (i === 0 && diff !== 'rich') {
        out.push({ q: 0, dur: unit * 1.4, notes: shape.map(function (x, j) {
          return { midi: x.midi, dur: unit * 1.4, vel: 92 - j * 3, s: x.s, f: x.f };
        }), strum: 'down' });
        continue;
      }
      play(n, i * unit, unit * 0.95, i === 0 ? 92 : (i % 2 ? 74 : 84));
    }
    return out;
  }

  /* --- 일렉트릭 기타 (파워 코드·리프) --- */
  function eguitarBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var frets = I.frets || 21;
    var root = rootPitch(ch, [40, 52], st, 45);
    var shape = powerShape(root, frets);
    st.pos = shape[0] ? shape[0].f : 0;
    function power(vel) {
      return shape.map(function (n, i) { return { midi: n.midi, dur: 0.25, vel: vel - i * 4, s: n.s, f: n.f }; });
    }
    var i, q;
    if (diff === 'easy') {
      var hits = nBeats >= 4 ? [0, 2] : [0];
      hits.forEach(function (h, k) {
        var d = (k + 1 < hits.length ? hits[k + 1] - h : len - h);
        out.push({ q: h, dur: d, notes: power(94).map(function (n) { n.dur = d * 0.88; return n; }), strum: 'down' });
      });
      return out;
    }
    var mute = diff === 'rich';
    var unit = mute ? 0.25 : 0.5;
    var count = Math.round(len / unit);
    for (i = 0; i < count; i++) {
      q = i * unit;
      if (i % (mute ? 8 : 4) === 0) {
        out.push({ q: q, dur: unit, notes: power(96).map(function (n) { n.dur = unit * 2.6; return n; }), strum: 'down' });
      } else if (i % (mute ? 4 : 2) === 0) {
        out.push(ev(q, unit, [nt(root, unit * 0.55, 78)]));
      } else {
        out.push(ev(q, unit, [nt(root, unit * 0.4, mute ? 52 : 62)]));
      }
    }
    assignTab(out, I.strings, frets);
    if (diff === 'rich' && mel.length && out.length) {
      var m = fit(mel[0].midi, I.range);
      out[0].notes.push({ midi: m, dur: Math.max(0.5, mel[0].dur), vel: 86, s: null, f: null });
      assignTab([out[0]], I.strings, frets);
    }
    return out;
  }

  function powerShape(rootMidi, frets) {
    for (var i = 0; i < 3; i++) {
      var f = rootMidi - GUITAR_TUNING[i];
      if (f < 0 || f > frets) continue;
      var shape = [{ midi: rootMidi, s: 5 - i, f: f }];
      [rootMidi + 7, rootMidi + 12].forEach(function (target) {
        for (var j = i + 1; j < 6; j++) {
          var f2 = target - GUITAR_TUNING[j];
          if (f2 >= 0 && f2 <= frets) { shape.push({ midi: target, s: 5 - j, f: f2 }); break; }
        }
      });
      return shape;
    }
    return [{ midi: rootMidi, s: 5, f: clamp(rootMidi - 40, 0, frets) }];
  }

  /* --- 베이스 --- */
  function bassBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var root = rootPitch(ch, slot, st, 36);
    var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
    var fifth = relPitch(root, ((fifthPc - ch.root) % 12 + 12) % 12, slot);
    var oct = root + 12 <= slot[1] ? root + 12 : root;
    var thirdPc = ch.pcs.length > 1 ? ch.pcs[1] : (ch.root + 3) % 12;
    var third = relPitch(root, ((thirdPc - ch.root) % 12 + 12) % 12, slot);
    var i, q;
    if (diff === 'easy') {
      out.push(ev(0, len, [nt(root, len, 84)]));
    } else if (diff === 'orig') {
      if (step === 0.5) {
        out.push(ev(0, len, [nt(root, len, 86)]));
        if (nBeats >= 6) out.push(ev(len / 2, len / 2, [nt(fifth, len / 2, 74)]));
      } else if (nBeats === 3) {
        out.push(ev(0, step, [nt(root, step, 88)]));
        out.push(ev(step, step, [nt(fifth, step, 74)]));
        out.push(ev(step * 2, step, [nt(mi % 2 ? oct : fifth, step, 76)]));
      } else if (nBeats === 2) {
        out.push(ev(0, step, [nt(root, step, 88)]));
        out.push(ev(step, step, [nt(mi % 2 ? fifth : oct, step, 76)]));
      } else {
        out.push(ev(0, step, [nt(root, step, 88)]));
        out.push(ev(step, step, [nt(fifth, step, 78)]));
        out.push(ev(step * 2, step, [nt(oct, step, 80)]));
        out.push(ev(step * 3, step, [nt(mi % 2 ? third : fifth, step, 74)]));
      }
    } else {
      /* 워킹 베이스 — 접근음(화음 밖 반음)은 마디 마지막 단위에서만,
         다음 마디 근음 바로 아래에서 접근합니다.
         예전에는 패턴이 반복돼 접근음이 마디 중간 강박에도 나왔습니다. */
      var nextName = ctx.chordNext != null ? ctx.chordNext : null;
      var next = nextName ? (parseChord(nextName) || ch) : ch;
      var nextRoot = nearestPitch(next.root, root, slot);
      var approach = clamp(nextRoot - 1, slot[0], slot[1]);
      var seq = [root, third, fifth, oct];
      if (mi % 2) seq = [root, fifth, third, oct];
      var unit = step / 2 >= 0.5 ? step / 2 : step;
      var count = Math.round(len / unit);
      for (i = 0; i < count; i++) {
        q = i * unit;
        var m = (i === count - 1 && next.root !== ch.root) ? approach : seq[i % seq.length];
        out.push(ev(q, unit, [nt(m, unit * 0.92, i === 0 ? 94 : 80)]));
      }
    }
    if (I.strings && I.strings.length) assignTab(out, I.strings, I.frets || 17);
    st.last = root;
    return out;
  }

  /* --- 우쿨렐레 (4줄: A4·E4·C4·G3 로우-G) --- */
  function ukuleleBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    if (plan.role === 'lead') {
      var line = melodyLine(mel, I, diff, 0);
      if (line.length) {
        line.forEach(function (n) { out.push(ev(n.q, n.dur, [nt(fit(n.midi, slot), n.dur, 86)])); });
        assignTab(out, I.strings, I.frets || 15);
        return out;
      }
    }
    var voice = voiceChord(ch, { range: slot, n: diff === 'rich' ? 4 : 3, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    var hits;
    if (diff === 'easy') hits = nBeats >= 4 ? [0, 2] : [0];
    else if (diff === 'rich') {
      hits = [];
      for (var q4 = 0; q4 < len - 1e-6; q4 += step / 2) hits.push(q4);
    } else {
      hits = [];
      for (var q2 = 0; q2 < len - 1e-6; q2 += step) hits.push(q2);
    }
    hits.forEach(function (q, k) {
      var d = (k + 1 < hits.length ? hits[k + 1] - q : len - q);
      var notes = voice.map(function (m, j) { return nt(m, d * 0.9, k === 0 ? 88 : 76 - j * 3); });
      assignTab(notes, I.strings, I.frets || 15);
      out.push(ev(q, d, notes));
    });
    /* 4줄에 실제로 잡히지 않는 음은 덜어 냄 */
    out.forEach(function (e) {
      e.notes = (e.notes || []).filter(function (n) { return n.s != null && n.f != null; });
    });
    return out.filter(function (e) { return e.notes.length; });
  }

  /* --- 드럼 --- */
  var KICK = 36, SNARE = 38, HAT = 42, HATO = 46, CRASH = 49;
  function drumBar(diff, len, step, nBeats, phraseEnd, mi) {
    var out = [];
    var sub = step / 2;
    var n8 = nBeats * 2;
    var i;
    if (diff === 'easy') {
      for (i = 0; i < nBeats; i++) {
        var nn = [];
        if (i % 2 === 0) nn.push({ midi: KICK, dur: step });
        else nn.push({ midi: SNARE, dur: step });
        nn.push({ midi: HAT, dur: step, vel: 70 });
        out.push(ev(i * step, step, nn));
      }
      return out;
    }
    var sixteenth = diff === 'rich';
    var unit = sixteenth ? step / 4 : sub;
    var count = Math.round(len / unit);
    for (i = 0; i < count; i++) {
      var notes = [];
      if (i % 2 === 0 || sixteenth) notes.push({ midi: (i % 8 === 6) ? HATO : HAT, dur: unit, vel: i % 2 ? 58 : 72 });
      if (!sixteenth) {
        if (i === 0 || i === 4 + (mi % 2) * 2) notes.push({ midi: KICK, dur: unit });
        if (i === 2 || i === 6) notes.push({ midi: SNARE, dur: unit });
      } else {
        if (i === 0 || i === count - 2) notes.push({ midi: KICK, dur: unit });
        if (i === Math.round(count / 2) || i === count - 4) notes.push({ midi: SNARE, dur: unit });
        if (i === Math.round(count / 4)) notes.push({ midi: KICK, dur: unit });
      }
      if (i === 0 && mi % 4 === 0) notes.push({ midi: CRASH, dur: unit });
      if (sixteenth && i >= count - 4 && (phraseEnd || mi % 8 === 7)) {
        notes = notes.filter(function (n) { return n.midi !== HAT && n.midi !== HATO; });
        notes.push({ midi: 45 + (i - (count - 4)), dur: unit, vel: 92 });
      }
      out.push(ev(i * unit, unit, notes));
    }
    return out;
  }

  /* --- 첼로 --- */
  function celloBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    if (plan.role === 'lead') return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, 'cello');
    var slot = slotRange(I, plan);
    var root = rootPitch(ch, slot, st, 43);
    var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
    var fifth = relPitch(root, ((fifthPc - ch.root) % 12 + 12) % 12, slot);
    var voice = voiceChord(ch, { range: [slot[0] + 7, slot[1]], n: 2, prev: st.v, center: slot[0] + 12 });
    st.v = voice;
    if (plan.role === 'bass') {
      var sub = step;
      if (diff === 'easy') out.push(ev(0, len, [nt(root, len, 82)]));
      else if (diff === 'orig') {
        if (nBeats >= 4) {
          out.push(ev(0, step * 2, [nt(root, step * 2, 86)]));
          out.push(ev(step * 2, step, [nt(fifth, step, 74)]));
          out.push(ev(step * 3, step, [nt(mi % 2 ? root : fifth, step, 78)]));
        } else {
          out.push(ev(0, len, [nt(root, len, 84)]));
        }
      } else {
        var seq = [root, fifth, fit(root + 12, slot), fifth];
        for (var i = 0, q = 0; q < len - 1e-6; q += sub, i++) {
          out.push(ev(q, sub * 0.95, [nt(seq[i % seq.length], sub * 0.95, i === 0 ? 90 : 76)]));
        }
      }
      return out;
    }
    if (diff === 'easy') {
      out.push(ev(0, len, [nt(root, len, 78)]));
      out.push(ev(0, len, [nt(fifth, len, 66)]));
    } else if (diff === 'orig') {
      out.push(ev(0, len / 2, [nt(root, len / 2, 82)]));
      out.push(ev(len / 2, len / 2, voice.map(function (m) { return nt(m, len / 2, 70); })));
    } else {
      var tones = [root, fifth].concat(voice);
      for (var j = 0, q2 = 0; q2 < len - 1e-6; q2 += step / 2, j++) {
        out.push(ev(q2, step / 2, [nt(tones[j % tones.length], step / 2 * 0.95, j % 2 ? 68 : 78)]));
      }
    }
    return out;
  }

  /* --- 비올라 --- */
  function violaBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    if (plan.role === 'lead') return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, 'viola');
    var slot = slotRange(I, plan);
    var voice = voiceChord(ch, { range: slot, n: diff === 'rich' ? 3 : 2, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    if (diff === 'easy') {
      out.push(ev(0, len, voice.map(function (m, i) { return nt(m, len, 80 - i * 8); })));
      return out;
    }
    if (diff === 'orig') {
      var half = len / 2;
      out.push(ev(0, half, voice.map(function (m) { return nt(m, half, 80); })));
      var alt = voiceChord(ch, { range: slot, n: voice.length, prev: voice, center: (slot[0] + slot[1]) / 2 });
      st.v = alt;
      out.push(ev(half, half, alt.map(function (m) { return nt(m, half, 74); })));
      return out;
    }
    /* 풍부하게: 멜로디가 있으면 3도 아래 화음을 얹고, 없으면 알토 아르페지오.
       앙상블 내성부일 때는 주선율을 중복하지 않고 화음만 냅니다(유니슨·병행 방지). */
    if (mel.length) {
      var line = melodyLine(mel, I, 'orig', 0);
      var innerOnly = plan.role === 'inner' || plan.role === 'comp';
      line.forEach(function (n) {
        var midi = fit(n.midi, slot);
        var h = avoidClash(harmonyBelow(midi, ch, ctx.keyInfo && ctx.keyInfo.scale, 3), [midi], slot);
        if (innerOnly) {
          out.push(ev(n.q, n.dur, [nt(h, n.dur, 72)]));
          st.v = [h];
        } else {
          out.push(ev(n.q, n.dur, [nt(h, n.dur, 70), nt(midi, n.dur, 84)]));
          st.v = [h, midi];
        }
      });
      return out;
    }
    var unit = step / 2;
    var seq = voice.concat(voice.slice(0, -1).reverse());
    for (var i = 0, q = 0; q < len - 1e-6; q += unit, i++) {
      out.push(ev(q, unit, [nt(seq[i % seq.length], unit * 0.95, i % 2 ? 70 : 82)]));
    }
    return out;
  }

  /* --- 트롬본 --- */
  function tromboneBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var root = rootPitch(ch, slot, st, 43);
    var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
    var fifth = relPitch(root, ((fifthPc - ch.root) % 12 + 12) % 12, slot);
    var thirdPc2 = ch.pcs.length > 1 ? ch.pcs[1] : (ch.root + 3) % 12;
    var third = relPitch(root, ((thirdPc2 - ch.root) % 12 + 12) % 12, slot);
    if (diff === 'easy') {
      out.push(ev(0, len, [nt(root, len, 76)]));
      return out;
    }
    if (diff === 'orig') {
      out.push(ev(0, len / 2, [nt(root, len / 2, 82)]));
      out.push(ev(len / 2, len / 2, [nt(mi % 2 ? third : fifth, len / 2, 74)]));
      return out;
    }
    var seq = [root, root, fifth, third];
    var count = Math.round(len / step);
    for (var i = 0; i < count; i++) {
      var m = seq[(i + mi) % seq.length];
      out.push(ev(i * step, step, [nt(m, step * (i % 2 ? 0.7 : 0.95), i === 0 ? 86 : 76)]));
    }
    return out;
  }

  /* --- 프렌치 호른 (내성) --- */
  function hornBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    if (diff === 'rich' && mel.length && plan.role !== 'inner' && plan.role !== 'comp') {
      var line = melodyLine(mel, I, 'orig', 0);
      line.forEach(function (n) {
        var midi = fit(n.midi, slot);
        out.push(ev(n.q, n.dur, [nt(midi, n.dur, 68)]));
      });
      return out;
    }
    var voice = voiceChord(ch, { range: slot, n: diff === 'easy' ? 2 : 2, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    var hits = diff === 'easy' ? [0] : [0, len / 2];
    if (diff === 'rich') hits = [];
    if (diff === 'rich') for (var q = 0; q < len - 1e-6; q += step) hits.push(q);
    hits.forEach(function (q2, k) {
      var d = (k + 1 < hits.length ? hits[k + 1] - q2 : len - q2);
      out.push(ev(q2, d, voice.map(function (m) { return nt(m, d * 0.95, k === 0 ? 74 : 62); })));
    });
    return out;
  }

  /* --- 스트링 패드 --- */
  function padBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var n = diff === 'rich' ? Math.min(4, ch.pcs.length) : 3;
    var voice = voiceChord(ch, { range: slot, n: n, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    if (diff === 'rich' && ch.pcs.length >= 3 && (ch.q === '' || ch.q === 'maj7' || ch.q === '6')) {
      var nine = nearestPitch((ch.root + 2) % 12, voice[voice.length - 1] + 2, slot);
      var nineBad = voice.some(function (m) {
        var d = Math.abs(S.pcOf(m) - S.pcOf(nine)) % 12;
        return d === 1 || d === 11;
      });
      if (!nineBad && voice.indexOf(nine) < 0) voice = voice.concat([nine]).sort(function (a, b) { return a - b; });
    }
    var hits = diff === 'easy' ? [0] : [0, len / 2];
    hits.forEach(function (q, k) {
      var d = (k + 1 < hits.length ? hits[k + 1] - q : len - q);
      out.push(ev(q, d, voice.map(function (m, i) { return nt(m, d * (diff === 'easy' ? 1 : 0.99), 66 - i * 4); })));
    });
    return out;
  }

  /* --- 마림바 --- */
  function marimbaBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    if (plan.role === 'lead') {
      var line = melodyLine(mel, I, diff, 0);
      if (line.length) {
        line.forEach(function (n) {
          var midi = fit(n.midi, slot);
          out.push(ev(n.q, n.dur, [nt(midi, n.dur, 88)]));
        });
        return out;
      }
    }
    var voice = voiceChord(ch, { range: slot, n: 3, prev: st.v, center: (slot[0] + slot[1]) / 2 });
    st.v = voice;
    var seq = voice.concat(voice.map(function (m) { return fit(m + 12, slot); }));
    var order = [0, 1, 2, 1];
    if (mi % 3 === 1) order = [0, 1, 2, 3];
    if (mi % 3 === 2) order = [2, 1, 0, 1];
    var unit = diff === 'easy' ? 0.5 : 0.25;
    var count = Math.round(len / unit);
    for (var i = 0; i < count; i++) {
      var m = seq[order[i % order.length] % seq.length];
      out.push(ev(i * unit, unit, [nt(m, unit * 0.85, i % 4 === 0 ? 92 : (i % 2 ? 66 : 78))]));
    }
    return out;
  }

  /* --- 팀파니 --- */
  function timpaniBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var root = rootPitch(ch, slot, st, 43);
    var fifthPc = ch.pcs.length > 2 ? ch.pcs[2] : (ch.root + 7) % 12;
    var fifth = relPitch(root, ((fifthPc - ch.root) % 12 + 12) % 12, slot);
    var phraseEnd = (mi + 1) % 4 === 0;
    if (diff === 'easy') {
      for (var i = 0; i < nBeats; i++) {
        if (i % 2 === 0) out.push(ev(i * step, step, [nt(i === 0 ? root : fifth, step * 0.85, 94)]));
      }
      return out;
    }
    if (diff === 'orig') {
      out.push(ev(0, len / 2, [nt(root, len / 2 * 0.9, 96)]));
      out.push(ev(len / 2, len / 4, [nt(fifth, len / 4 * 0.8, 88)]));
      out.push(ev(len / 2 + len / 4, len / 4, [nt(root, len / 4 * 0.8, 84)]));
      return out;
    }
    var unit = step / 2;
    var count = Math.round(len / unit);
    for (var k = 0; k < count; k++) {
      var roll = phraseEnd && k >= count - 4;
      if (roll) out.push(ev(k * unit, unit, [nt(root, unit * 0.7, 60 + (k - (count - 4)) * 10)]));
      else if (k % 4 === 0) out.push(ev(k * unit, unit, [nt(root, unit * 0.9, 96)]));
      else if (k % 4 === 2) out.push(ev(k * unit, unit, [nt(fifth, unit * 0.8, 82)]));
    }
    return out;
  }

  /* 악기 음역 안에서 center 에 가장 가까운 옥타브로 옮긴다(경계에 붙어 잘리지 않게) */
  function placeInRange(midi, range, center) {
    var lo = range[0], hi = range[1], best = null;
    for (var k = -5; k <= 5; k++) {
      var m = midi + 12 * k;
      if (m < lo || m > hi) continue;
      if (best == null || Math.abs(m - center) < Math.abs(best - center)) best = m;
    }
    return best != null ? best : clamp(midi, lo, hi);
  }

  /* 화음 파트 음을 '실제 주선율 음(lead)' 기준으로 배치합니다.
     예전에는 슬롯 중심에 가장 가까운 옥타브로 옮겨, 3도 아래 화음이
     주선율보다 5도 위로 올라가는 성부 교차가 일상적이었습니다.
     이제는 목표 간격(아래/위)과 직전 화음음에서의 이동량을 함께 봅니다. */
  function placeHarmony(lead, ch, scale, interval, slot, prev) {
    var target;
    if (interval === 8) target = lead - 12;
    else if (interval < 0) {
      var iv = -interval;
      var up = iv === 6 ? [8, 9, 7, 10, 5] : [3, 4, 5, 2, 6, 7];
      target = lead + up[0];
      for (var i = 0; i < up.length; i++) {
        if (ch.pcs.indexOf(S.pcOf(lead + up[i])) >= 0) { target = lead + up[i]; break; }
      }
    } else target = harmonyBelow(lead, ch, scale, interval);
    var best = null, bestCost = 1e9;
    for (var m = slot[0]; m <= slot[1]; m++) {
      if (ch.pcs.indexOf(S.pcOf(m)) < 0) continue;
      var cost = Math.abs(m - target) * 1.6;
      if (prev != null) {
        cost += Math.abs(m - prev) * 0.55;
        if (Math.abs(m - prev) > 7) cost += (Math.abs(m - prev) - 7) * 1.2;
      }
      var dpc = Math.abs(S.pcOf(m) - S.pcOf(lead)) % 12;
      if (m === lead) cost += 30;
      if (dpc === 1 || dpc === 11) cost += 40;
      if (interval >= 0 && m > lead) cost += 25 + (m - lead) * 2;   /* 아래 화음이 위로 교차 */
      if (interval < 0 && m < lead) cost += 25 + (lead - m) * 2;
      if (cost < bestCost) { bestCost = cost; best = m; }
    }
    return best != null ? best : clamp(target, slot[0], slot[1]);
  }

  /* --- 주선율 악기 (바이올린·플루트·클라리넷·오보에·색소폰·트럼펫) --- */
  function melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    if (plan.role === 'harmony' || plan.role === 'obligato') return harmonyLeadBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
    if (plan.role === 'comp' && ctx.leadExists) return harmonyLeadBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
    var off = inst === 'flute' ? 12 : 0;
    var slot = slotRange(I, plan);
    if (!mel.length) {
      var fallback = voiceChord(ch, { range: slot, n: 2, prev: st.v, center: (slot[0] + slot[1]) / 2 });
      st.v = fallback;
      var top = fallback[fallback.length - 1];
      if (st.last != null) {
        var cand = nearestPitch(S.pcOf(top), st.last, slot);
        top = cand;
      }
      st.last = top;
      var hold = diff === 'easy' ? len : len / 2;
      out.push(ev(0, hold, [nt(top, hold, 76)]));
      if (hold < len) out.push(ev(hold, len - hold, [nt(fallback[0], len - hold, 66)]));
      return out;
    }
    var line = melodyLine(mel, I, diff, off);
    if (diff === 'easy' && inst === 'trumpet') {
      /* 팡파레: 강박의 선율음만 길게 */
      line = line.filter(function (n, k) { return n.q === Math.round(n.q) || k === 0; })
        .map(function (n) { n.dur = Math.max(n.dur, 1); return n; });
    }
    line.forEach(function (n) {
      var midi = fit(n.midi, I.range);
      /* 주선율은 바꾸지 않습니다. 예전에는 같은 음이 반복되면 +2반음으로 옮겨
         화음 밖 음(예: C 화음 위의 D)을 만들었습니다. */
      var notes = [nt(midi, n.dur, 88)];
      if (diff === 'rich' && n.dur >= 0.75) {
        var h = harmonyBelow(midi, ch, ctx.keyInfo && ctx.keyInfo.scale, 3);
        if (h >= I.range[0]) notes.push(nt(avoidClash(h, [midi], I.range), n.dur, 64));
      }
      out.push(ev(n.q, n.dur, notes));
      st.prevMidi = midi;
    });
    return out;
  }

  /* 두 번째 선율 악기 — 3도·6도 화음 또는 빈 구간의 대선율 */
  function harmonyLeadBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst) {
    var out = [];
    var plan = ctx.plan || {};
    var st = ctx.state();
    var slot = slotRange(I, plan);
    var interval = plan.harmonyInterval || 3;
    if (!mel.length) {
      /* 멜로디가 쉬는 마디 — 화성음을 따라가는 대선율 */
      var voice = voiceChord(ch, { range: slot, n: 3, prev: st.v, center: (slot[0] + slot[1]) / 2 });
      st.v = voice;
      var seq = voice.concat(voice.slice(0, 2).map(function (m) { return fit(m + 12, slot); }));
      var unit = Math.max(0.5, step / 2);
      var count = Math.round(len / unit);
      for (var i = 0; i < count; i++) {
        out.push(ev(i * unit, unit, [nt(seq[(i + mi) % seq.length], unit * 0.95, i === 0 ? 76 : 66)]));
      }
      return out;
    }
    var line = melodyLine(mel, I, diff, 0);
    var leadInst = ctx.leadInst || '';
    line.forEach(function (n) {
      /* 주선율 악기의 실제 소리 음(플루트는 +12)을 기준으로 화음을 만든다 —
         예전에는 이 악기의 음역으로 주선율을 먼저 옮겨, 주선율과 같은 음(유니슨)이나
         반대쪽 성부에 놓이는 일이 있었다. */
      var lead = n.midi + (leadInst === 'flute' ? 12 : 0);
      /* 슬롯 하한에 막혀 주선율 위로 올라가지 않도록 악기 음역 전체를 씁니다 */
      var h = placeHarmony(lead, ch, ctx.keyInfo && ctx.keyInfo.scale, interval,
                           I.range, st.hPrev != null ? st.hPrev : null);
      st.hPrev = h;
      /* rich 에서도 주선율을 중복하지 않습니다(유니슨·병행 8도의 주범) */
      out.push(ev(n.q, n.dur, [nt(h, n.dur, 74)]));
      st.v = [h];
    });
    return out;
  }

  /* (선율 악기가 주선율 외에 여럿이면 유니슨 대신 화음으로) */

  /* --- 트럼펫 --- */
  function trumpetBar(diff, len, step, nBeats, ch, mel, I, ctx, mi) {
    return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, 'trumpet');
  }

  /* --- 클라리넷·오보에·색소폰 --- */
  function clarinetBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst) {
    return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst || ctx.inst);
  }

  /* ------------------------------------------------------------ 한 마디 */

  function genMeasure(inst, diff, ts, len, step, nBeats, ch, base, mi, I, ctx) {
    var mel = melodyNotes(base.melody, mi);
    var phraseEnd = (mi + 1) % 4 === 0;
    var planRole = (ctx.plan && ctx.plan.role) || '';
    ctx.chordNext = base.chords[mi + 1] || base.chords[mi] || null;
    if (inst === 'piano' || inst === 'ep') return pianoBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'organ' || inst === 'accordion') return organBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'harpsi') return harpsiBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'harp') return harpBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'guitar' || inst === 'cguitar') return guitarBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'ukulele') return ukuleleBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'eguitar') return eguitarBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'bass') return bassBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'contrabass') {
      if (planRole === 'lead') return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
      return bassBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    }
    if (inst === 'drums') return drumBar(diff, len, step, nBeats, phraseEnd, mi);
    if (inst === 'cello') return celloBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'viola') return violaBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'clarinet' || inst === 'oboe' || inst === 'sax' || inst === 'ehorn' || inst === 'bclarinet' ||
        inst === 'ssax' || inst === 'asax' || inst === 'tsax' || inst === 'bsax' || inst === 'piccolo' ||
        inst === 'harmonica' || inst === 'flute') {
      if (inst === 'flute' && planRole === 'bass') return tromboneBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
      return clarinetBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
    }
    if (inst === 'bassoon' || inst === 'euphonium' || inst === 'tuba') {
      if (planRole === 'lead' || planRole === 'harmony' || planRole === 'obligato') {
        return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
      }
      return tromboneBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    }
    if (inst === 'trumpet') return trumpetBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'pad') return padBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'horn') return hornBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'trombone') return tromboneBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'marimba') return marimbaBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    if (inst === 'timpani') return timpaniBar(diff, len, step, nBeats, ch, mel, I, ctx, mi);
    return melodyBar(diff, len, step, nBeats, ch, mel, I, ctx, mi, inst);
  }

  /* ------------------------------------------------------------ 파트 만들기 */

  function tonePcOf(ch, tone) {
    var pcs = (ch && ch.pcs) || [];
    if (!pcs.length) return null;
    if (tone === 'root') return ch.root;
    if (tone === 'third') return pcs[1] != null ? pcs[1] : ch.root;
    if (tone === 'fifth') return pcs[2] != null ? pcs[2] : (ch.root + 7) % 12;
    if (tone === 'seventh') return pcs[3] != null ? pcs[3] : (pcs[1] != null ? pcs[1] : ch.root);
    return null;
  }

  /* 큰 편성 내성부 — 마디마다 배정된 화음 구성음 한 음만 남깁니다 */
  function singleToneEvents(evs, ch, tone, I, target) {
    var pc = tonePcOf(ch, tone);
    if (pc == null) return evs;
    var center = (target != null) ? target : (I ? (I.range[0] + I.range[1]) / 2 : 60);
    var out = [];
    (evs || []).forEach(function (e) {
      if (!e || !e.notes || !e.notes.length) { out.push(e); return; }
      var mn = e.notes.filter(function (n) { return typeof n.midi === 'number'; });
      if (!mn.length) { out.push(e); return; }
      var cands = mn.filter(function (n) { return S.pcOf(n.midi) === pc; });
      var pick = null;
      if (cands.length) {
        cands.sort(function (a, b) { return Math.abs(a.midi - center) - Math.abs(b.midi - center); });
        pick = cands[0];
      } else if (I) {
        var src = mn.slice().sort(function (a, b) { return Math.abs(a.midi - center) - Math.abs(b.midi - center); })[0];
        var delta = ((pc - S.pcOf(src.midi)) % 12 + 12) % 12;
        var opts = [src.midi + delta, src.midi + delta - 12].filter(function (m) { return m >= I.range[0] && m <= I.range[1]; });
        if (!opts.length) return;       /* 음역 안에 그 구성음이 없으면 쉼 */
        opts.sort(function (a, b) { return Math.abs(a - center) - Math.abs(b - center); });
        pick = { midi: opts[0], dur: src.dur, vel: src.vel, staff: src.staff };
      }
      if (!pick) return;
      out.push({ q: e.q, dur: e.dur, notes: [pick], strum: e.strum });
    });
    return out;
  }

  function build(base, inst, diff, octx) {
    diff = DIFFS[diff] ? diff : 'orig';
    octx = octx || {};
    var I = S.instOf(inst);
    var part = S.blankPart(inst, { name: I.name, role: inst === 'bass' ? 'bass' : 'accompaniment' });
    part.id = 'p-' + inst;
    part.inst = inst;
    if (inst === 'drums') part.clef = 'perc';
    var ctx = {
      plan: octx.plan || null,
      st: octx.st || {},
      keyInfo: base.keyInfo || null,
      inst: inst,
      leadExists: !!octx.leadExists,
      leadInst: octx.leadInst || '',
      chordNext: null
    };
    ctx.state = function (k) {
      k = k || inst;
      return ctx.st[k] || (ctx.st[k] = {});
    };
    var nbars = base.bars;
    for (var mi = 0; mi < nbars; mi++) {
      var srcM = base.melody.measures[mi];
      var ts = (srcM && srcM.ts) || base.ts || [4, 4];
      var len = S.measureLen(ts);
      var step = 4 / ts[1];
      var nBeats = Math.round(len / step);
      var chName = base.chords[mi] || base.chords[base.chords.length - 1] || 'C';
      var ch = parseChord(chName) || parseChord('C');
      var evs;
      try { evs = genMeasure(inst, diff, ts, len, step, nBeats, ch, base, mi, I, ctx); }
      catch (e) { evs = [ev(0, len, [])]; }
      if (ctx.plan && ctx.plan.role === 'inner' && ctx.plan.single) evs = singleToneEvents(evs, ch, ctx.plan.tone, I, ctx.plan.singleTarget);
      var notes = [];
      (evs || []).forEach(function (e) {
        if (!e || e.q >= len - 1e-6) return;
        var dur = Math.min(e.dur > 0 ? e.dur : (len - e.q), len - e.q);
        if (!(dur > 0)) return;
        (e.notes || []).forEach(function (n) {
          if (typeof n.midi !== 'number') return;
          var midi = Math.round(fit(n.midi, I.range));
          if (inst !== 'drums' && (midi < I.range[0] || midi > I.range[1])) return;
          if (inst === 'drums' && (midi < 35 || midi > 81)) return;
          notes.push({ start: Math.max(0, e.q), dur: dur, midi: midi, vel: n.vel || 84,
                       staff: n.staff, s: n.s, f: n.f, e: n.e || '' });
        });
      });
      var meas = S.makeMeasure(ts, notes);
      if (meas.beats.length) meas.beats[0].chord = chName;
      part.measures.push(meas);
    }
    /* 1.7.6 전문가 후처리 — 프레이즈 옥타브 보정 · 저음 한계 · 관악기 호흡 */
    part.proStats = { shifted: 0, lowFixed: 0, breath: 0 };
    if (inst !== 'drums') {
      if (!octx.noPro) {
        phraseSweetFit(part, inst, I, part.proStats);
        lowLimitPart(part, inst, I, part.proStats);
        addBreathRests(part, inst, I, part.proStats);
      }
    }
    /* 기타·베이스는 줄·프렛이 실제로 맞는지 마지막으로 확인 */
    if (part.strings && part.strings.length) {
      var frets = I.frets || 19;
      part.measures.forEach(function (m) {
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (n.s == null || n.f == null || part.strings[n.s] + n.f !== n.midi) { n.s = null; n.f = null; }
          });
          assignTab(b.notes || [], part.strings, frets);
        });
      });
    }
    if (S.isGrandInst && S.isGrandInst(inst)) {
      part.clef = 'grand'; part.staves = 2; part.strings = null;
      part.measures.forEach(function (m) {
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (n.staff !== 1 && n.staff !== 2) n.staff = S.diatonic(n.midi) >= 28 ? 1 : 2;
          });
        });
      });
    }
    return part;
  }

  /* ------------------------------------------------------------ 성부 배분 다듬기 (v1.35)

     편곡이 전체적으로 뭉쳐 들리는 원인을 마지막에 기계적으로 걷어낸다.
       ① 저음 파트가 실제로 가장 낮은 음을 낸다(반주·화음이 저음 아래로 내려가지 않음)
       ② 주선율과 반주·화음의 유니슨(같은 음)·단2도/단9도 충돌을 옥타브 이동으로 피한다
       ③ 같은 시각에 세 파트 이상이 같은 음을 겹쳐 치지 않는다(뭉침 방지)
       ④ 모든 음이 악기 음역 안에 머물고, 화음·내성부는 가능하면 스윗 스팟 안에 둔다
       ⑤ 최종 확인 뒤에도 음역을 벗어난 음은 옥타브 이동, 불가능하면 덜어 낸다 */
  function voiceSpacing(score, plans, base) {
    if (!score || !score.parts || score.parts.length < 2) return;
    var parts = score.parts;
    /* 1.1.6 — 15파트 이상 큰 편성: 19성부가 3~4옥타브에 들어가면 같은 음(유니슨)·옥타브 중복은
       실제 관현악처럼 당연한 겹침(doubling)입니다. 유니슨을 충돌로 보고 옮기다 자리가 없어
       음을 덜어 내면 파트가 통째로 비므로, 큰 편성에서는 유니슨을 허용하고
       반음 충돌(단2도·단9도)·저음 밀집만 정리합니다. */
    var bigEns = parts.length >= 15;
    /* 편성이 클수록 같은 음 더블링은 당연합니다 — 기준을 넘으면 파트가 통째로 비어 버립니다 */
    var unisonLimit = bigEns ? 99 : (parts.length >= 10 ? 5 : 3);
    var nbars = 0; parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    var leadInst = (plans && plans.__lead) || (score.meta && score.meta.lead) || '';
    var infos = parts.map(function (p) {
      var I = S.instOf(p.inst) || { range: [40, 96] };
      var P = proOf(p.inst);
      var plan = (plans && plans[p.inst]) || null;
      var role = p.planRole || p.role || (plan && plan.role) || '';
      return { p: p, I: I, range: I.range.slice(), sweet: (P && P.sweet) ? P.sweet.slice() : I.range.slice(),
               role: role, inst: p.inst, isLead: p.inst === leadInst || role === 'melody' || role === 'lead',
               isBass: role === 'bass' || (role === '' && (p.inst === 'bass' || p.inst === 'contrabass' || p.inst === 'tuba' ||
                       p.inst === 'trombone' || p.inst === 'bassoon' || p.inst === 'euphonium' || p.inst === 'bsax' ||
                       p.inst === 'timpani')) };
    });
    var bassIdx = -1;
    for (var b = 0; b < infos.length; b++) if (infos[b].isBass && !infos[b].isLead) { bassIdx = b; break; }
    if (bassIdx < 0) { for (b = 0; b < infos.length; b++) if (infos[b].isBass) { bassIdx = b; break; } }
    var leadIdx = -1;
    for (b = 0; b < infos.length; b++) if (infos[b].isLead) { leadIdx = b; break; }

    function midiOK(m, info, strictSweet) {
      var r = info.range;
      if (m < r[0] || m > r[1]) return false;
      return true;
    }
    function shiftCandidates(m, info, chord) {
      /* 충돌을 피하려고 화음 밖 음(±2·3·4·5반음)으로 옮기지 않습니다.
         옥타브 이동과 그 마디 화음음만 후보로 둡니다. */
      var out = [m - 12, m + 12, m - 24, m + 24];
      if (chord && chord.pcs) {
        chord.pcs.forEach(function (pc) {
          for (var x = info.range[0]; x <= info.range[1]; x++) {
            if ((((x % 12) + 12) % 12) === pc && x !== m) out.push(x);
          }
        });
      }
      return out.filter(function (x, i) {
        return x >= info.range[0] && x <= info.range[1] && out.indexOf(x) === i;
      });
    }
    /* 반주끼리 같은 음을 겹치는 것(더블링)은 정상적인 편곡입니다.
       예전에는 유니슨을 전부 충돌로 보고 옮겨 성부가 옥타브로 튀었습니다. */
    function badPair(d) { return d === 1 || d === 11 || d === 13; }

    for (var mi = 0; mi < nbars; mi++) {
      /* 이 마디의 모든 음 이벤트(파트별) */
      var evs = [];
      infos.forEach(function (info, pi) {
        var m = info.p.measures[mi]; if (!m || info.inst === 'drums') return;
        var q = 0;
        (m.beats || []).forEach(function (beat) {
          (beat.notes || []).forEach(function (n) {
            evs.push({ pi: pi, info: info, n: n, beat: beat, start: q,
                       end: q + Math.max(0.12, Math.min(n.dur || beat.d || 1, 16)) });
          });
          q += beat.d || 0;
        });
      });
      if (!evs.length) continue;
      var chord = null;
      try { chord = parseChord((base && base.chords && base.chords[mi]) || ''); } catch (e) { chord = null; }
      function overlaps(a, b2) { return Math.min(a.end, b2.end) - Math.max(a.start, b2.start) >= 0.10; }
      function othersAt(ev, skipPi) {
        var out = [];
        for (var i = 0; i < evs.length; i++) {
          var o = evs[i];
          if (o === ev || o.pi === ev.pi) continue;
          if (skipPi != null && o.pi === skipPi) continue;
          if (overlaps(ev, o)) out.push(o);
        }
        return out;
      }
      function numSamePitch(midi, skipPi) {
        var c = 0, seen = {};
        for (var i = 0; i < evs.length; i++) {
          var o = evs[i];
          if (o.pi === skipPi) continue;
          if (o.n.midi === midi && o._t && Math.abs(o._t - arguments[2]) < 0.12) c++;
        }
        return c;
      }
      /* 여러 번 돌며 충돌을 고친다 */
      for (var pass = 0; pass < 4; pass++) {
        var changed = false;
        /* ① 저음보다 낮은 다른 파트 음은 옥타브 위로 */
        if (bassIdx >= 0) {
          var bassEvs = evs.filter(function (e) { return e.pi === bassIdx; });
          evs.forEach(function (e) {
            if (e.pi === bassIdx) return;
            if (bassEvs.length && e.info.isLead && e.pi !== bassIdx) { /* 주선율도 저음 아래로 내려가면 올린다 */ }
            for (var k = 0; k < bassEvs.length; k++) {
              var be = bassEvs[k];
              if (!overlaps(e, be)) continue;
              if (e.n.midi < be.n.midi) {
                var up = e.n.midi + 12;
                while (up < be.n.midi && up + 12 <= e.info.range[1]) up += 12;
                if (up <= e.info.range[1]) { e.n.midi = up; changed = true; }
                break;
              }
            }
          });
        }
        /* ②③ 유니슨·단2도 충돌·삼중 유니슨 정리 — 반주·화음·내성부를 우선 옮긴다 */
        for (var i = 0; i < evs.length; i++) {
          var e = evs[i];
          if (e.info.isLead || e.pi === bassIdx) continue;      /* 주선율·저음은 고정(우선순위) */
          var near = othersAt(e, -1);
          var fix = false, strongLead = false;
          for (var j = 0; j < near.length; j++) {
            var o = near[j], d = Math.abs(e.n.midi - o.n.midi);
            if (badPair(d) || (d === 0 && o.info.isLead && !bigEns)) {
              if (o.info.isLead || o.pi === bassIdx) strongLead = true;
              fix = true;
            } else if (e.pi !== o.pi && d === 0) {
              /* 같은 음을 세 파트 이상 겹쳐 치면 뭉친다 — 2개까지는 허용(옥타브 중복), 3개째부터 옮김 */
              var cnt = 1;
              for (var t = 0; t < evs.length; t++) {
                if (evs[t].pi === e.pi || evs[t].n.midi !== e.n.midi) continue;
                if (overlaps(e, evs[t])) cnt++;
              }
              if (cnt >= unisonLimit && o.pi > e.pi) fix = true;
            }
          }
          if (!fix) continue;
          var cands = shiftCandidates(e.n.midi, e.info, chord);
          /* 원래 음에서 적게 움직이고, 주선율 위·저음 아래로 교차하지 않는 후보를 먼저 */
          var sc = (e.info.sweet[0] + e.info.sweet[1]) / 2, origM = e.n.midi;
          var leadMax = null, bassMin = null;
          near.forEach(function (o) {
            if (o.info.isLead) leadMax = leadMax == null ? o.n.midi : Math.max(leadMax, o.n.midi);
            if (o.pi === bassIdx) bassMin = bassMin == null ? o.n.midi : Math.min(bassMin, o.n.midi);
          });
          var planI = plans && plans[e.info.inst];
          var aboveOK = planI && planI.harmonyInterval < 0;
          function candCost(x) {
            var cost = Math.abs(x - origM) + Math.abs(x - sc) * 0.15;
            if (!aboveOK && leadMax != null && x > leadMax) cost += 20 + (x - leadMax) * 2;
            if (bassMin != null && x < bassMin) cost += 20 + (bassMin - x) * 2;
            return cost;
          }
          cands.sort(function (x, y) { return candCost(x) - candCost(y); });
          var placed = false;
          for (var c = 0; c < cands.length; c++) {
            var m2 = cands[c], good = true;
            for (var q = 0; q < near.length; q++) {
              var dd = Math.abs(m2 - near[q].n.midi);
              if (badPair(dd)) { good = false; break; }
              if (dd === 0 && near[q].info.isLead && !bigEns) { good = false; break; }
            }
            if (!good) continue;
            /* 옥타브 중복이 3개가 되지 않는지 */
            var same = 1;
            for (var q2 = 0; q2 < near.length; q2++) if (near[q2].n.midi === m2) same++;
            if (same >= unisonLimit) continue;
            e.n.midi = m2; placed = true; changed = true; break;
          }
          if (!placed && strongLead) {
            /* 옮길 자리가 없으면 이 반주 음은 덜어 낸다(주선율과 유니슨으로 뭉치느니 쉼이 낫다) */
            e.n._drop = true; changed = true;
          }
        }
        if (!changed) break;
      }
      /* ②-b 저음 한계(C3=48 아래)에서 두 음이 2도~3도(1~4반음)로 겹치면 위 음을 옥타브 올려 비운다.
         파트 안(같은 파트의 화음)이든 파트 사이든 모두 정리한다. */
      for (var lp = 0; lp < 4; lp++) {
        var lchanged = false;
        for (var li = 0; li < evs.length; li++) {
          var la = evs[li];
          if (la.n._drop || la.n.midi >= 48) continue;
          for (var lj = 0; lj < evs.length; lj++) {
            if (li === lj) continue;
            var lb = evs[lj];
            if (lb.n._drop || lb.n.midi >= 48) continue;
            if (!overlaps(la, lb)) continue;
            var ld = Math.abs(la.n.midi - lb.n.midi);
            if (ld < 1 || ld > 4) continue;
            /* 위쪽 음(더 높은 쪽)을 옥타브 위로 — 단, 주선율·저음은 되도록 그대로 둔다 */
            var hiE = la.n.midi >= lb.n.midi ? la : lb;
            var loE = hiE === la ? lb : la;
            function tryRaise(evx) {
              var up = evx.n.midi + 12;
              if (up > evx.info.range[1]) return false;
              for (var t = 0; t < evs.length; t++) {
                var o = evs[t];
                if (o === evx || o.n._drop || !overlaps(evx, o)) continue;
                var dd = Math.abs(up - o.n.midi);
                if (dd === 1 || dd === 13) return false;
                if (o.n.midi < 48 && up < 48 && dd >= 1 && dd <= 4) return false;
                if (dd === 0 && !evx.info.isLead && !o.info.isLead) return false;
              }
              evx.n.midi = up; evx.n.s = null; evx.n.f = null;
              return true;
            }
            var ok = false;
            if (!hiE.info.isLead && !hiE.info.isBass) ok = tryRaise(hiE);
            if (!ok && !loE.info.isLead && !loE.info.isBass) ok = tryRaise(loE);
            if (!ok && !hiE.info.isLead) ok = tryRaise(hiE);
            if (!ok && !loE.info.isLead) ok = tryRaise(loE);
            if (!ok && !hiE.info.isLead && !hiE.info.isBass) { hiE.n._drop = true; ok = true; }
            else if (!ok && !loE.info.isLead && !loE.info.isBass) { loE.n._drop = true; ok = true; }
            if (ok) lchanged = true;
          }
        }
        if (!lchanged) break;
      }
      /* 덜어 낸 음 제거 */
      var dropped = false;
      evs.forEach(function (e) { if (e.n._drop) dropped = true; });
      if (dropped) {
        infos.forEach(function (info, pi) {
          var m = info.p.measures[mi]; if (!m) return;
          (m.beats || []).forEach(function (beat) {
            if (!beat.notes) return;
            var kept = beat.notes.filter(function (n) { return !n._drop; });
            if (kept.length !== beat.notes.length) beat.notes = kept;
          });
        });
      }
    }

    /* ⑤ 최종 음역 확인 — 모든 파트 모든 음을 음역 안으로(옥타브 이동, 불가능하면 제거) */
    infos.forEach(function (info) {
      if (info.inst === 'drums') return;
      var R = info.range;
      info.p.measures.forEach(function (m) {
        (m.beats || []).forEach(function (beat) {
          if (!beat.notes || !beat.notes.length) return;
          var kept = [];
          beat.notes.forEach(function (n) {
            var x = Math.round(n.midi);
            while (x < R[0]) x += 12;
            while (x > R[1]) x -= 12;
            if (x < R[0] || x > R[1]) return;
            n.midi = x; kept.push(n);
          });
          beat.notes = kept;
          beat.rest = !kept.length;
        });
      });
    });
  }

  /* ------------------------------------------------------------ 반음 충돌 정리 */

  function resolveClashes(score, base) {
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    var prio = [];
    score.parts.forEach(function (p, i) {
      prio[i] = p.role === 'melody' ? 0 : (p.iinst === 'drums' || p.inst === 'drums') ? 4 :
               (p.inst === 'bass' ? 1 : 2);
    });
    for (var mi = 0; mi < nbars; mi++) {
      var evs = [];
      score.parts.forEach(function (p, pi) {
        var m = p.measures[mi];
        if (!m || p.inst === 'drums') return;
        var q = 0;
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            evs.push({ pi: pi, p: p, n: n, start: q, end: q + Math.max(0.12, Math.min(n.dur || b.d, 16)) });
          });
          q += b.d;
        });
      });
      for (var pass = 0; pass < 3; pass++) {
        var changed = false;
        for (var i = 0; i < evs.length; i++) {
          for (var j = i + 1; j < evs.length; j++) {
            var a = evs[i], b2 = evs[j];
            if (!a || !b2 || a.pi === b2.pi) continue;
            if (Math.min(a.end, b2.end) - Math.max(a.start, b2.start) < 0.12) continue;
            var d = Math.abs(a.n.midi - b2.n.midi);
            if (!(d === 0 || d === 1 || d === 13)) continue;   /* 단2도·단9도 충돌 */
            /* 반주끼리 같은 음(더블링)은 그대로 둡니다.
               주선율과 같은 음으로 뭉칠 때만 반주 쪽을 옮깁니다. */
            if (d === 0 && prio[a.pi] !== 0 && prio[b2.pi] !== 0) continue;
            if (d === 0 && (a.p.strings || b2.p.strings)) continue;
            var mv;
            if (d !== 0 && a.p.strings !== b2.p.strings) {
              mv = a.p.strings ? b2 : a;          /* 줄악기는 최대한 그대로 */
            } else {
              mv = prio[a.pi] > prio[b2.pi] ? a : prio[b2.pi] > prio[a.pi] ? b2 :
                   (a.n.midi < b2.n.midi ? a : b2);
            }
            if (prio[mv.pi] === 0) continue;
            var range = S.instOf(mv.p.inst).range;
            /* 화음 밖 음으로 옮기지 않습니다 — 옥타브와 그 마디 화음음만 */
            var cands = [mv.n.midi - 12, mv.n.midi + 12];
            var chR = null;
            try { chR = parseChord((base && base.chords && base.chords[mi]) || ''); } catch (e) { chR = null; }
            if (chR && chR.pcs) {
              chR.pcs.forEach(function (pc) {
                for (var x = range[0]; x <= range[1]; x++) {
                  if ((((x % 12) + 12) % 12) === pc && x !== mv.n.midi) cands.push(x);
                }
              });
            }
            var origR = mv.n.midi;
            cands.sort(function (x, y) { return Math.abs(x - origR) - Math.abs(y - origR); });
            for (var k = 0; k < cands.length; k++) {
              var m2 = cands[k];
              if (m2 < range[0] || m2 > range[1]) continue;
              var ok = true;
              for (var t = 0; t < evs.length; t++) {
                var o = evs[t];
                if (!o || o === mv || o.pi === mv.pi) continue;
                if (Math.min(o.end, mv.end) - Math.max(o.start, mv.start) < 0.12) continue;
                var dd = Math.abs(o.n.midi - m2);
                if (dd === 1 || dd === 13) { ok = false; break; }
              }
              if (ok) { mv.n.midi = m2; changed = true; break; }
            }
          }
        }
        if (!changed) break;
      }
      /* 음정이 바뀐 기타·베이스는 줄·프렛 다시 */
      score.parts.forEach(function (p) {
        if (!p.strings || !p.strings.length) return;
        var m = p.measures[mi];
        if (!m) return;
        var I = S.instOf(p.inst);
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (n.s != null && n.f != null && p.strings[n.s] + n.f === n.midi) return;
            n.s = null; n.f = null;
          });
          assignTab(b.notes || [], p.strings, I.frets || 19);
        });
      });
    }
  }

  /* ------------------------------------------------------------ 최종 충돌 청소 (v1.35)

     빌드·shapeBacking·resolveClashes·voiceSpacing·snapLowToChord 를 모두 거친 뒤에도
     남는 반음 충돌(단2도·단9도)·저음(C3 아래)의 2~3도 밀집·삼중 유니슨·같은 파트 중복음을
     한 번 더 전수 확인해 정리한다. 주선율·저음은 최대한 보존하고, 반주·화음·내성부를
     옥타브 이동(스윗 스팟 우선) → 다른 화음음 → 제거 순으로 다룬다. */
  function finalConflictSweep(score, plans, base) {
    if (!score || !score.parts) return;
    var parts = score.parts;
    var bigEns = parts.length >= 15;      /* 큰 편성: 유니슨·옥타브 중복(doubling) 허용 */
    var unisonLimit = bigEns ? 99 : (parts.length >= 10 ? 5 : 3);
    var nbars = 0; parts.forEach(function (p) { nbars = Math.max(nbars, (p.measures || []).length); });
    var leadInst = (plans && plans.__lead) || (score.meta && score.meta.lead) || '';
    var infos = parts.map(function (p) {
      var I = S.instOf(p.inst) || { range: [40, 96] };
      var P = proOf(p.inst) || {};
      var role = p.planRole || p.role || '';
      return { p: p, range: I.range.slice(), sweet: (P.sweet || I.range).slice(), role: role, inst: p.inst,
               harmonyInterval: plans && plans[p.inst] ? plans[p.inst].harmonyInterval : null,
               isLead: p.inst === leadInst || role === 'melody' || role === 'lead', isBass: role === 'bass' };
    });
    function overlap(a, b) { return Math.min(a.end, b.end) - Math.max(a.start, b.start) >= 0.12; }
    function clashD(d) { return d === 1 || d === 13; }
    for (var mi = 0; mi < nbars; mi++) {
      /* 같은 파트 같은 시작·같은 음 중복 제거(유니슨 뭉침) */
      infos.forEach(function (inf) {
        if (inf.inst === 'drums') return;
        var m = inf.p.measures[mi]; if (!m) return;
        (m.beats || []).forEach(function (b) {
          if (!b.notes || b.notes.length < 2) return;
          var seen = {}, kept = [];
          b.notes.forEach(function (n) {
            var k = n.midi + '@' + Math.round((n.dur || b.d || 0) * 48);
            if (seen[k]) return; seen[k] = 1; kept.push(n);
          });
          b.notes = kept;
        });
      });
      var evs = [];
      infos.forEach(function (inf, pi) {
        var m = inf.p.measures[mi]; if (!m || inf.inst === 'drums') return;
        var q = 0;
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            evs.push({ pi: pi, info: inf, n: n, beat: b, start: q, end: q + Math.max(0.12, Math.min(n.dur || b.d || 1, 16)) });
          });
          q += b.d || 0;
        });
      });
      if (!evs.length) continue;
      var ch = null; try { ch = parseChord((base && base.chords && base.chords[mi]) || ''); } catch (e) {}
      function badWith(evx, midi, isLow) {
        for (var t = 0; t < evs.length; t++) {
          var o = evs[t];
          if (o === evx || o.bad) continue;
          if (!overlap(evx, o)) continue;
          var dd = Math.abs(midi - o.n.midi);
          if (clashD(dd)) return true;
          if (isLow && o.n.midi < 48 && dd >= 1 && dd <= 4) return true;
          if (!evx.info.isBass && o.info.isBass && midi < o.n.midi) return true;   /* 저음보다 아래로 내려가지 않는다 */
          if (!evx.info.isLead && !(evx.info.harmonyInterval < 0)) {
            /* 주선율 파트의 최고음보다 위로 교차하지 않는다
               (피아노 주선율의 왼손 음까지 기준으로 삼으면 후보가 전부 막힙니다) */
            var leadMax = null;
            for (var t4 = 0; t4 < evs.length; t4++) {
              var o4 = evs[t4];
              if (o4.info.isLead && overlap(evx, o4)) {
                leadMax = leadMax == null ? o4.n.midi : Math.max(leadMax, o4.n.midi);
              }
            }
            if (leadMax != null && midi > leadMax) return true;
          }
          if (dd === 0 && !bigEns) {
            if (!evx.info.isLead && o.info.isLead) return true;        /* 반주가 주선율과 유니슨이면 뭉친다 */
            if (evx.info.isLead && o.info.isLead && evx.pi !== o.pi) return true;
            /* 같은 음에 세 파트 이상이 겹치면 뭉침 — 두 파트(옥타브/유니슨 중복)까지는 허용 */
            var sameCnt = 0;
            for (var t3 = 0; t3 < evs.length; t3++) {
              var o3 = evs[t3];
              if (o3 === evx || o3 === o || o3.bad || o3.n.midi !== midi) continue;
              if (overlap(evx, o3)) sameCnt++;
            }
            if (sameCnt >= unisonLimit - 1) return true;
          }
        }
        return false;
      }
      /* 완벽한 자리가 없을 때의 위반 점수 — 교차(주선율 위·저음 아래)는 금지,
         반음 충돌·유니슨·저음 밀집은 점수로 셉니다. 음을 버리는 대신
         위반이 가장 적은 화음음으로 남기기 위한 것입니다. */
      function softScore(evx, midi) {
        var score = 0, leadMax = null, same = 0;
        for (var t = 0; t < evs.length; t++) {
          var o = evs[t];
          if (o === evx || o.bad || !overlap(evx, o)) continue;
          if (o.info.isLead) leadMax = leadMax == null ? o.n.midi : Math.max(leadMax, o.n.midi);
          if (!evx.info.isBass && o.info.isBass && midi < o.n.midi) return 1e9;
          var dd = Math.abs(midi - o.n.midi);
          if (clashD(dd)) score += 3;
          if (midi < 48 && o.n.midi < 48 && dd >= 1 && dd <= 4) score += 4;
          if (dd === 0) {
            same++;
            if (!evx.info.isLead && o.info.isLead) score += 8;
          }
        }
        if (!evx.info.isLead && !(evx.info.harmonyInterval < 0) &&
            leadMax != null && midi > leadMax) return 1e9;
        if (same >= unisonLimit) score += 4;
        return score;
      }
      for (var pass = 0; pass < 8; pass++) {
        var changed = false;
        /* 삼중 이상 유니슨: 같은 음에 3파트 이상 */
        for (var t1 = 0; t1 < evs.length; t1++) {
          var e1 = evs[t1]; if (e1.bad) continue;
          if (e1.info.isLead || e1.info.isBass) continue;
          var sameN = 0;
          for (var t2 = 0; t2 < evs.length; t2++) {
            var e2 = evs[t2];
            if (e2 === e1 || e2.bad || e2.pi === e1.pi) continue;
            if (e2.n.midi === e1.n.midi && overlap(e1, e2)) sameN++;
          }
          if (sameN >= unisonLimit - 1) {
            var up0 = e1.n.midi + 12;
            if (up0 <= e1.info.range[1] && !badWith(e1, up0, up0 < 48)) { e1.n.midi = up0; changed = true; }
            else { e1.bad = true; changed = true; }
          }
        }
        for (var i = 0; i < evs.length; i++) {
          var a = evs[i]; if (a.bad) continue;
          for (var j = i + 1; j < evs.length; j++) {
            var b2 = evs[j]; if (b2.bad) continue;
            if (!overlap(a, b2)) continue;
            var d = Math.abs(a.n.midi - b2.n.midi);
            var belowA = (!a.info.isBass && b2.info.isBass && a.n.midi < b2.n.midi);
            var belowB = (!b2.info.isBass && a.info.isBass && b2.n.midi < a.n.midi);
            var conflict = clashD(d) || belowA || belowB;
            var isLow = (d >= 1 && d <= 4 && a.n.midi < 48 && b2.n.midi < 48);
            if (!conflict && !isLow) continue;
            /* 옮길 쪽: 주선율·저음이 아닌 쪽(반주·화음 우선) → 고음 쪽 */
            var mv = null, other = null;
            if (belowA) { mv = a; other = b2; }
            else if (belowB) { mv = b2; other = a; }
            else if (!a.info.isLead && !a.info.isBass) { mv = a; other = b2; }
            else if (!b2.info.isLead && !b2.info.isBass) { mv = b2; other = a; }
            else if (!a.info.isLead && !b2.info.isLead) { mv = a.n.midi >= b2.n.midi ? a : b2; other = mv === a ? b2 : a; }
            else if (!a.info.isBass) { mv = a; other = b2; }
            else if (!b2.info.isBass) { mv = b2; other = a; }
            else { mv = a.n.midi >= b2.n.midi ? a : b2; other = mv === a ? b2 : a; }
            var base0 = mv.n.midi, cands = [];
            [12, -12, 24, -24].forEach(function (dd2) { cands.push(base0 + dd2); });
            if (ch && ch.pcs) ch.pcs.forEach(function (pc) {
              for (var oct = 2; oct <= 6; oct++) {
                var m2 = oct * 12 + pc;
                if (m2 !== base0) cands.push(m2);
              }
            });
            var sm = (mv.info.sweet[0] + mv.info.sweet[1]) / 2;
            cands = cands.filter(function (m2) { return m2 >= mv.info.range[0] && m2 <= mv.info.range[1]; });
            /* 스윗 스팟 중심이 아니라 원래 음에서 적게 움직이는 쪽을 먼저 —
               예전에는 충돌 음이 중심 근처로 순간이동해 성부가 도약했습니다. */
            cands.sort(function (x, y) {
              return (Math.abs(x - base0) + Math.abs(x - sm) * 0.1) -
                     (Math.abs(y - base0) + Math.abs(y - sm) * 0.1);
            });
            var placed = false;
            for (var c = 0; c < cands.length && c < 16; c++) {
              var m2 = cands[c];
              if (m2 === other.n.midi) continue;
              if (badWith(mv, m2, m2 < 48)) continue;
              mv.n.midi = m2; mv.n.s = null; mv.n.f = null; placed = true; changed = true; break;
            }
            if (!placed && !mv.info.isLead) {
              var softBest = null, softBestScore = 1e9;
              cands.forEach(function (m2) {
                if (m2 === other.n.midi) return;
                var sc2 = softScore(mv, m2) + Math.abs(m2 - base0) * 0.1;
                if (sc2 < softBestScore) { softBestScore = sc2; softBest = m2; }
              });
              if (softBest != null && softBestScore <= 7) {
                mv.n.midi = softBest; mv.n.s = null; mv.n.f = null;
                placed = true; changed = true;
              }
            }
            if (!placed) {
              /* 옮길 자리가 없을 때 음을 덜어 내는 것은 주선율·저음과의 충돌일 때만.
                 내성부끼리의 충돌로 파트가 통째로 비는 것보다는 음을 남기는 편이 낫습니다. */
              if (!mv.info.isLead && (other.info.isLead || other.info.isBass)) {
                mv.bad = true; changed = true;
              } else if (mv.info.isLead && !other.info.isLead) {
                other.bad = true; changed = true;
              }
            }
            if (placed || mv.bad) break;
          }
          if (changed) break;
        }
        if (!changed) break;
      }
      var anyBad = false;
      evs.forEach(function (e) { if (e.bad) anyBad = true; });
      if (anyBad || true) {
        infos.forEach(function (inf) {
          var m = inf.p.measures[mi]; if (!m) return;
          (m.beats || []).forEach(function (b) {
            if (!b.notes) return;
            var kept = b.notes.filter(function (n) { return !n._bad; });
            if (kept.length !== b.notes.length) { b.notes = kept; b.rest = !kept.length; }
          });
        });
      }
      /* bad 표시를 실제 음 객체에 반영 */
      evs.forEach(function (e) { if (e.bad) e.n._bad = true; });
      infos.forEach(function (inf) {
        var m = inf.p.measures[mi]; if (!m) return;
        (m.beats || []).forEach(function (b) {
          if (!b.notes || !b.notes.length) return;
          var kept = b.notes.filter(function (n) { return !n._bad; });
          if (kept.length !== b.notes.length) { b.notes = kept; b.rest = !kept.length; }
        });
      });
    }
    /* 최종 음역 확인 */
    infos.forEach(function (inf) {
      if (inf.inst === 'drums') return;
      var R = inf.range;
      inf.p.measures.forEach(function (m) {
        (m.beats || []).forEach(function (b) {
          if (!b.notes || !b.notes.length) return;
          var kept = [];
          b.notes.forEach(function (n) {
            var x = Math.round(n.midi);
            while (x < R[0]) x += 12;
            while (x > R[1]) x -= 12;
            if (x < R[0] || x > R[1]) return;
            n.midi = x; kept.push(n);
          });
          b.notes = kept; b.rest = !kept.length;
        });
      });
    });
  }

  /* ------------------------------------------------------------ 조화 수리 (최종 패스)

     생성과 앞선 충돌 정리를 거친 뒤에도 남는 문제를 한 번에 봅니다.
       ① 반주 음이 그 마디 화음 밖이면 가장 가까운 화음음으로 (베이스 접근음 제외)
       ② 주선율과 반음 충돌·유니슨이면 다른 화음음으로
       ③ 내성·반주가 주선율 위로 교차하거나 저음 아래로 내려가면 성부 안으로
       ④ 병행 5도·8도와 내성부의 큰 도약(>9반음)을 다른 화음음/옥타브로 완화
     후보 비용에는 원래 음과의 거리뿐 아니라 직전·다음 음과의 이동량을 넣어
     수리 자체가 새 도약을 만들지 않게 합니다. 주선율과 드럼은 건드리지 않습니다. */
  function harmonyRepair(score, plans, base) {
    if (!score || !score.parts || score.parts.length < 2 || !base) return;
    var leadInst = (plans && plans.__lead) || (score.meta && score.meta.lead) || '';
    var infos = score.parts.map(function (p) {
      var I = S.instOf(p.inst) || { range: [40, 96] };
      var P = proOf(p.inst) || {};
      var role = p.planRole || p.role || '';
      return { p: p, inst: p.inst, role: role, range: I.range.slice(),
               sweet: (P.sweet || I.range).slice(),
               harmonyInterval: plans && plans[p.inst] ? plans[p.inst].harmonyInterval : null,
               isLead: p.inst === leadInst || role === 'melody' || role === 'lead',
               isBass: role === 'bass', notes: [] };
    });
    var barLens = [];
    infos.forEach(function (info) {
      (info.p.measures || []).forEach(function (m, mi) {
        var len = S.measureLen(m.ts || [4, 4]);
        if (barLens[mi] == null) barLens[mi] = len;
        var q = 0;
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            if (typeof n.midi !== 'number') return;
            var abs = 0;
            for (var k = 0; k < mi; k++) abs += barLens[k] || len;
            info.notes.push({ n: n, info: info, mi: mi, start: q, abs: abs + q,
                              dur: Math.max(0.0625, Math.min(n.dur || b.d || 1, len - q)),
                              barLen: len });
          });
          q += b.d || 0;
        });
      });
      info.notes.sort(function (a, b) { return a.abs - b.abs || a.n.midi - b.n.midi; });
    });
    var leadInfo = null, bassInfo = null;
    infos.forEach(function (info) {
      if (info.isLead && !leadInfo) leadInfo = info;
      if (info.isBass && !bassInfo) bassInfo = info;
    });
    if (!leadInfo) return;
    var allNotes = [];
    infos.forEach(function (info) { if (info.inst !== 'drums') allNotes = allNotes.concat(info.notes); });
    function chordAt(mi) {
      try { return parseChord((base.chords && base.chords[mi]) || ''); } catch (e) { return null; }
    }
    function soundingAt(info, t) {
      if (!info) return [];
      return info.notes.filter(function (x) { return x.abs <= t + 1e-6 && t < x.abs + x.dur - 1e-6; });
    }
    function leadMaxAt(t) {
      var s = soundingAt(leadInfo, t);
      return s.length ? Math.max.apply(null, s.map(function (x) { return x.n.midi; })) : null;
    }
    function bassMinAt(t) {
      var s = soundingAt(bassInfo, t);
      return s.length ? Math.min.apply(null, s.map(function (x) { return x.n.midi; })) : null;
    }
    function clashWithLead(midi, t) {
      return soundingAt(leadInfo, t).some(function (x) {
        var d = Math.abs(S.pcOf(midi) - S.pcOf(x.n.midi)) % 12;
        return d === 1 || d === 11;
      });
    }
    /* 지속되는 반주 음 위로 주선율이 움직이며 생기는 충돌·교차의 겹침 길이 */
    function overlapStats(midi, t, dur) {
      var clash = 0, above = 0, below = 0, end = t + Math.max(dur || 0, 0.0625);
      leadInfo.notes.forEach(function (x) {
        var ov = Math.min(end, x.abs + x.dur) - Math.max(t, x.abs);
        if (ov <= 0) return;
        var d = Math.abs(S.pcOf(midi) - S.pcOf(x.n.midi)) % 12;
        if (d === 1 || d === 11) clash += ov;
        if (midi > x.n.midi) above += ov;
      });
      if (bassInfo) bassInfo.notes.forEach(function (x) {
        var ov = Math.min(end, x.abs + x.dur) - Math.max(t, x.abs);
        if (ov > 0 && midi < x.n.midi) below += ov;
      });
      return { clash: clash, above: above, below: below };
    }
    function unisonWithLead(midi, t) {
      return soundingAt(leadInfo, t).some(function (x) { return x.n.midi === midi; });
    }
    /* 후보 음의 공통 비용 — 교차·충돌·저음 밀집·삼중 중복 */
    function placeCost(info, cand, t, orig, dur) {
      var cost = Math.abs(cand - orig) * 2.0;
      var ov = overlapStats(cand, t, dur || 0.5);
      var frac = Math.min(1, ov.clash / Math.max(dur || 0.5, 0.5));
      if (ov.clash > 0) cost += 50 * Math.max(frac, ov.clash >= 0.45 ? 0.7 : 0.25);
      if (!info.isLead && unisonWithLead(cand, t)) cost += 30;
      var lm = leadMaxAt(t), bm = bassMinAt(t);
      if (!info.isLead && !info.isBass && !(info.harmonyInterval < 0)) {
        if (lm != null && cand > lm) cost += 25 + (cand - lm) * 3;
        else if (ov.above >= 0.9) cost += 12 + ov.above * 4;
      }
      if (!info.isBass && bm != null && cand < bm) cost += 25 + (bm - cand) * 3;
      else if (!info.isBass && ov.below >= 0.9) cost += 12 + ov.below * 4;
      var same = 0;
      allNotes.forEach(function (x) {
        if (x.info === info) return;
        if (x.abs <= t + 1e-6 && t < x.abs + x.dur - 1e-6) {
          if (x.n.midi === cand) same++;
          if (cand < 48 && x.n.midi < 48) {
            var d = Math.abs(cand - x.n.midi);
            if (d >= 1 && d <= 4) cost += 20;
          }
        }
      });
      if (same >= 2) cost += 12; else if (same === 1) cost += 2;
      if (cand < info.sweet[0]) cost += (info.sweet[0] - cand) * 0.15;
      if (cand > info.sweet[1]) cost += (cand - info.sweet[1]) * 0.15;
      return cost;
    }
    function chordCandidates(info, ch) {
      var out = [];
      if (!ch || !ch.pcs) return out;
      for (var m = info.range[0]; m <= info.range[1]; m++) {
        if (ch.pcs.indexOf(S.pcOf(m)) >= 0) out.push(m);
      }
      return out;
    }

    /* ①②③ 화음 밖·충돌·교차 수리 — 파트별 시간순, 직전/다음 음 이동량 반영 */
    infos.forEach(function (info) {
      if (info.isLead || info.inst === 'drums') return;
      var groups = [], byKey = {};
      info.notes.forEach(function (x) {
        var k = Math.round(x.abs * 48);
        if (!byKey[k]) { byKey[k] = []; groups.push(byKey[k]); }
        byKey[k].push(x);
      });
      groups.forEach(function (g) { g.sort(function (a, b) { return a.n.midi - b.n.midi; }); });
      var prevByRank = {};
      groups.forEach(function (group, gi) {
        var nextGroup = groups[gi + 1] || null;
        group.forEach(function (x, rank) {
          var ch = chordAt(x.mi);
          if (!ch) { prevByRank[rank] = x.n.midi; return; }
          var nextCh = chordAt(x.mi + 1);
          var isApproach = info.isBass && nextCh && x.start >= x.barLen - 0.51 &&
            S.pcOf(x.n.midi) === ((nextCh.root + 11) % 12) && ch.pcs.indexOf(S.pcOf(x.n.midi)) < 0;
          var lm = leadMaxAt(x.abs), bm = bassMinAt(x.abs);
          var ov0 = overlapStats(x.n.midi, x.abs, x.dur);
          var nonChord = ch.pcs.indexOf(S.pcOf(x.n.midi)) < 0 && !isApproach;
          var needs = info.isBass ? nonChord :
            (nonChord || ov0.clash >= 0.45 || unisonWithLead(x.n.midi, x.abs) ||
             (!(info.harmonyInterval < 0) && lm != null && x.n.midi > lm) ||
             (!(info.harmonyInterval < 0) && ov0.above >= 1.4) ||
             (bm != null && x.n.midi < bm) || ov0.below >= 1.4);
          if (needs) {
            var orig = x.n.midi, best = null, bestCost = 1e9;
            var prev = prevByRank[rank];
            var next = nextGroup && nextGroup[rank] ? nextGroup[rank].n.midi : null;
            chordCandidates(info, ch).forEach(function (cand) {
              var cost = placeCost(info, cand, x.abs, orig, x.dur);
              if (prev != null) {
                cost += Math.abs(cand - prev) * 0.5;
                if (Math.abs(cand - prev) > 7) cost += (Math.abs(cand - prev) - 7) * 1.0;
              }
              if (next != null) cost += Math.abs(cand - next) * 0.35;
              group.forEach(function (o) {
                if (o !== x && o.n.midi === cand) cost += 18;
              });
              if (cost < bestCost) { bestCost = cost; best = cand; }
            });
            if (best != null && best !== orig) {
              x.n.midi = best; x.n.s = null; x.n.f = null;
            }
          }
          prevByRank[rank] = x.n.midi;
        });
      });
    });

    /* ④ 병행 5·8도 + 큰 도약 수리 */
    function buildStreams() {
      var streams = [];
      infos.forEach(function (info) {
        if (info.inst === 'drums') return;
        var byKey = {}, keys = [];
        info.notes.forEach(function (x) {
          var k = Math.round(x.abs * 48);
          if (!byKey[k]) { byKey[k] = []; keys.push(k); }
          byKey[k].push(x);
        });
        keys.sort(function (a, b) { return a - b; });
        var ranks = {};
        keys.forEach(function (k) {
          byKey[k].slice().sort(function (a, b) { return a.n.midi - b.n.midi; })
            .forEach(function (x, rank) { (ranks[rank] = ranks[rank] || []).push(x); });
        });
        Object.keys(ranks).forEach(function (rank) {
          var runs = [];
          ranks[rank].forEach(function (x) {
            var last = runs[runs.length - 1];
            if (last && last.midi === x.n.midi) { last.notes.push(x); return; }
            runs.push({ midi: x.n.midi, notes: [x], abs: x.abs, mi: x.mi, dur: x.dur });
          });
          streams.push({ info: info, rank: +rank, runs: runs });
        });
      });
      return streams;
    }
    function isParallel(aFrom, aTo, bFrom, bTo) {
      var da = aTo - aFrom, db = bTo - bFrom;
      if (!da || !db || (da > 0) !== (db > 0)) return false;
      var before = Math.abs(aFrom - bFrom) % 12, after = Math.abs(aTo - bTo) % 12;
      return (before === 7 && after === 7) || (before === 0 && after === 0);
    }
    for (var iter = 0; iter < 4; iter++) {
      var streams = buildStreams();
      var transitions = [];
      streams.forEach(function (st, si) {
        for (var i = 1; i < st.runs.length; i++) {
          transitions.push({ si: si, stream: st, runIdx: i,
                             t: Math.round(st.runs[i].abs * 48),
                             from: st.runs[i - 1].midi, to: st.runs[i].midi });
        }
      });
      var byTime = {};
      transitions.forEach(function (tr) { (byTime[tr.t] = byTime[tr.t] || []).push(tr); });
      var changed = false;
      Object.keys(byTime).forEach(function (tk) {
        var list = byTime[tk];
        for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
          var A = list[i], B = list[j];
          if (A.stream.info === B.stream.info) continue;
          /* 수리 과정에서 값이 바뀌었을 수 있어 현재 값으로 다시 확인 */
          A.from = A.stream.runs[A.runIdx - 1].midi; A.to = A.stream.runs[A.runIdx].midi;
          B.from = B.stream.runs[B.runIdx - 1].midi; B.to = B.stream.runs[B.runIdx].midi;
          if (!isParallel(A.from, A.to, B.from, B.to)) continue;
          var sides = [A, B].filter(function (tr) {
            return !tr.stream.info.isLead && !tr.stream.info.isBass;
          });
          var bestFix = null;
          sides.forEach(function (tr) {
            var other = tr === A ? B : A;
            var run = tr.stream.runs[tr.runIdx];
            var info = tr.stream.info;
            var ch = chordAt(run.mi);
            if (!ch) return;
            var spanBars = {};
            run.notes.forEach(function (x) { spanBars[x.mi] = 1; });
            var multiBar = Object.keys(spanBars).length > 1;
            var nextRun = tr.stream.runs[tr.runIdx + 1] || null;
            chordCandidates(info, ch).forEach(function (cand) {
              if (cand === run.midi) return;
              if (multiBar && S.pcOf(cand) !== S.pcOf(run.midi)) return;
              if (isParallel(tr.from, cand, other.from, other.to)) return;
              var cost = placeCost(info, cand, run.abs, run.midi, run.dur);
              cost += Math.abs(cand - tr.from) * 0.5;
              if (nextRun) cost += Math.abs(nextRun.midi - cand) * 0.35;
              list.forEach(function (o) {
                if (o === tr || o.stream.info === info) return;
                var oFrom = o.stream.runs[o.runIdx - 1].midi;
                var oTo = o.stream.runs[o.runIdx].midi;
                if (isParallel(tr.from, cand, oFrom, oTo)) cost += 25;
              });
              if (!bestFix || cost < bestFix.cost) {
                bestFix = { cost: cost, tr: tr, run: run, cand: cand };
              }
            });
          });
          if (bestFix) {
            bestFix.run.notes.forEach(function (x) {
              x.n.midi = bestFix.cand; x.n.s = null; x.n.f = null;
            });
            bestFix.run.midi = bestFix.cand;
            changed = true;
          }
        }
      });
      /* 내성·반주의 큰 도약 — 옥타브를 접어 줄일 수 있으면 접습니다 */
      streams.forEach(function (st) {
        if (st.info.isLead || st.info.isBass) return;
        if (st.info.role !== 'inner' && st.info.role !== 'comp') return;
        for (var i = 1; i < st.runs.length; i++) {
          var from = st.runs[i - 1].midi, run = st.runs[i];
          if (Math.abs(run.midi - from) <= 9 || run.dur < 0.75) continue;
          var cand = run.midi + (run.midi > from ? -12 : 12);
          if (cand < st.info.range[0] || cand > st.info.range[1]) continue;
          if (Math.abs(cand - from) > Math.abs(run.midi - from) - 6) continue;
          if (clashWithLead(cand, run.abs) || unisonWithLead(cand, run.abs)) continue;
          var lm = leadMaxAt(run.abs), bm = bassMinAt(run.abs);
          if (!(st.info.harmonyInterval < 0) && lm != null && cand > lm) continue;
          if (bm != null && cand < bm) continue;
          var nextRun = st.runs[i + 1] || null;
          if (nextRun && Math.abs(nextRun.midi - cand) > Math.abs(nextRun.midi - run.midi) + 4) continue;
          run.notes.forEach(function (x) { x.n.midi = cand; x.n.s = null; x.n.f = null; });
          run.midi = cand;
          changed = true;
        }
      });
      if (!changed) break;
    }

    /* 줄·프렛과 피아노 두 줄 배정 다시 맞추기 */
    infos.forEach(function (info) {
      var p = info.p;
      if (p.strings && p.strings.length) {
        var I = S.instOf(p.inst);
        (p.measures || []).forEach(function (m) {
          (m.beats || []).forEach(function (b) {
            (b.notes || []).forEach(function (n) {
              if (n.s == null || n.f == null || p.strings[n.s] + n.f !== n.midi) {
                n.s = null; n.f = null;
              }
            });
            assignTab(b.notes || [], p.strings, I.frets || 19);
          });
        });
      }
      if (S.isGrandInst && S.isGrandInst(p.inst)) {
        (p.measures || []).forEach(function (m) {
          (m.beats || []).forEach(function (b) {
            (b.notes || []).forEach(function (n) {
              if (typeof n.midi === 'number') n.staff = S.diatonic(n.midi) >= 28 ? 1 : 2;
            });
          });
        });
      }
    });
  }

  /* 여러 악기를 한꺼번에 → 하나의 곡(총보). 최대 32파트(S.MAX_PARTS_MIDI)까지이며,
     MIDI 내보내기에서만 General MIDI 16채널로 안전하게 접힙니다. */
  function buildSet(base, list, opts) {
    opts = opts || {};
    var max = S.MAX_PARTS_MIDI || 16;
    var use = list.slice();
    var dropped = [];
    if (use.length > max) {
      var drums0 = use.filter(function (x) { return x.inst === 'drums'; })[0];
      use = use.slice(0, max);
      if (drums0 && !use.some(function (x) { return x.inst === 'drums'; })) use[max - 1] = drums0;
      dropped = list.filter(function (x) { return use.indexOf(x) < 0; }).map(function (x) { return x.inst; });
    }
    var plans = planEnsemble(use, opts);
    var shared = {};
    var parts = use.map(function (item) {
      var plan = plans[item.inst] || null;
      var p = build(base, item.inst, item.diff, { plan: plan, st: shared, keyInfo: base.keyInfo,
        leadInst: plans.__lead || '',
        leadExists: !!(plans.__lead && plans.__lead !== item.inst) });
      /* 파트 역할 — 오디오 믹서가 이 이름으로 계층을 잡습니다.
         대선율(obligato)은 오디오 계층으로는 화음(harmony)에 들어갑니다. */
      if (plan) {
        p.planRole = plan.role;
        if (plan.role === 'lead') p.role = 'melody';
        else if (plan.role === 'obligato' || plan.role === 'harmony') p.role = 'harmony';
        else if (plan.role === 'inner' || plan.role === 'comp' || plan.role === 'bass') p.role = plan.role;
        else p.role = item.role || p.role;
      } else p.role = item.role || p.role;
      if (item.inst === 'sax') { p.inst = 'asax'; p.saxType = item.saxType || 'alto'; }
      if (plan && plan.label) p.name = plan.label;
      return p;
    });
    var concertKey = (base.keyInfo && typeof base.keyInfo.sig === 'number') ? base.keyInfo.sig :
      (typeof base.score.key === 'number' ? base.score.key : 0);
    var score = S.emptyScore({
      title: base.score.title, composer: base.score.composer,
      tempo: base.score.tempo, ts: base.ts || base.score.ts, key: concertKey,
      source: 'arrange'
    });
    score.parts = parts;
    score.meta = {
      chords: base.chords.slice(), dropped: dropped,
      key: base.keyInfo ? base.keyInfo.name : '',
      concertKey: concertKey,
      lead: plans.__lead || null, leadName: plans.__lead ? S.instOf(plans.__lead).name : '',
      roles: parts.map(function (p, i) { return { inst: p.inst, role: p.role, planRole: p.planRole || p.role, name: p.name }; })
    };
    shapeBacking(score, plans, base);
    resolveClashes(score, base);
    /* v1.35: 성부 충돌·뭉침·음역 이탈을 마지막으로 다듬는다 */
    voiceSpacing(score, plans, base);
    /* 충돌 정리 뒤 다시 한 번 저음 한계를 확인합니다 */
    parts.forEach(function (p) {
      var st = p.proStats || (p.proStats = { shifted: 0, lowFixed: 0, breath: 0 });
      lowLimitPart(p, p.inst, S.instOf(p.inst), st);
    });
    snapLowToChord(score, base.chords);
    finalConflictSweep(score, plans, base);
    harmonyRepair(score, plans, base);
    var diag = { parts: {}, shifted: 0, lowFixed: 0, breath: 0 };
    parts.forEach(function (p) {
      var st = p.proStats || {};
      diag.parts[p.inst] = { shifted: st.shifted || 0, lowFixed: st.lowFixed || 0, breath: st.breath || 0,
                             role: p.planRole || p.role };
      diag.shifted += st.shifted || 0; diag.lowFixed += st.lowFixed || 0; diag.breath += st.breath || 0;
    });
    score.meta.diag = diag;
    score.meta.viewMode = 'concert';
    score.meta.engine = '1.7.8-harmony';
    return S.normalizeGrandStaffParts ? S.normalizeGrandStaffParts(score) : score;
  }

  /* ------------------------------------------------------------ 뒤에 물러서기
     1.7.3 까지는 화음·내성부·반주가 주선율과 같은 박자를 빽빽하게 두드려
     원곡 멜로디가 반주에 파묻혔습니다. 1.7.4 는 반대로 너무 비켜 서서
     중간 음역이 텅 비고 음이 빠진 듯 들렸습니다(쉼표를 절반의 마디에 넣었음).
     1.7.5 는 ‘멜로디가 끌고 가되 반주는 끊기지 않는다’ 로 다시 잡습니다.
       · 내성부: 마디 내내 화음을 지속하고, 가운데 박에서 한 번 다시 짚습니다.
       · 리듬 반주: 1·가운데 박을 중심으로 가볍게, 빈 마디 없이.
       · 주선율이 쉬는 자리(긴 음 끝~다음 음)는 반주가 아르페지오로 메웁니다. */
  function shapeBacking(score, plans, base) {
    var lead = plans && plans.__lead;
    if (!lead) return;
    var leadPart = score.parts.filter(function (p) { return p.inst === lead; })[0] || null;

    /* 주선율 마디별 음 위치(쉼자리 계산용) — 실제 음 길이까지 반영해
       ‘긴 음이 끝나고 다음 음까지 비는 자리’도 잡아냅니다. */
    var leadSpans = [];
    if (leadPart) {
      leadPart.measures.forEach(function (m) {
        var raw = [], q = 0;
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            var d = Math.max(0.0625, Math.min(n.dur || b.d, b.d));
            raw.push({ start: q, end: q + d });
          });
          q += b.d;
        });
        raw.sort(function (a, b) { return a.start - b.start; });
        var sp = [];
        raw.forEach(function (s) {
          var last = sp[sp.length - 1];
          if (last && s.start <= last.end + 0.01) last.end = Math.max(last.end, s.end);
          else sp.push({ start: s.start, end: s.end });
        });
        leadSpans.push(sp);
      });
    }

    score.parts.forEach(function (part) {
      var plan = plans[part.inst];
      if (!plan || plan.role === 'lead' || plan.role === 'bass' || part.inst === 'drums') return;
      var role = plan.role;
      var range = (S.instOf(part.inst) || {}).range || [40, 96];
      /* 경계에 붙여 자르지 않고 옥타브를 옮겨 음역 안에 넣는다 — 같은 끝음이 뭉치지 않게 */
      var fit = function (midi) { var m = Math.round(midi); while (m < range[0]) m += 12; while (m > range[1]) m -= 12; return m; };
      part.measures.forEach(function (m, mi) {
        var ts = m.ts || [4, 4];
        var len = S.measureLen(ts);
        var notes = [];
        var q = 0;
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            notes.push({ start: q, dur: Math.max(0.0625, n.dur || b.d), midi: n.midi, vel: n.vel || 80,
                         staff: n.staff });
          });
          q += b.d;
        });
        if (!notes.length) return;
        var beat = len / Math.max(1, ts[0]);
        var mid = len / 2;
        var atStart = notes.filter(function (n) { return n.start < 0.26; });
        if (!atStart.length) atStart = [notes[0]];
        var out = [];

        if (role === 'inner') {
          /* 화음을 마디 내내 지속 — 중음역을 끊기지 않게 채웁니다 */
          atStart.forEach(function (n) {
            out.push({ start: 0, dur: len * 0.98, midi: fit(n.midi), vel: Math.min(78, (n.vel || 80) * 0.92), staff: n.staff });
          });
          /* 가운데 박에서 한 번 더 짚어 숨을 만들어 줍니다(살짝 낮게) */
          var restrike = notes.filter(function (n) { return n.start > mid - 0.6 && n.start < mid + 0.6; });
          var pick = restrike.length ? restrike : atStart;
          pick.forEach(function (n) {
            out.push({ start: mid, dur: len * 0.46, midi: fit(n.midi), vel: Math.min(70, (n.vel || 80) * 0.8), staff: n.staff });
          });
        } else if (role === 'comp') {
          /* 1박·가운데 박 중심의 가벼운 반주, 마디를 비우지 않습니다 */
          var onBeat = notes.filter(function (n) {
            var bp = n.start / beat;
            return Math.abs(bp - Math.round(bp)) < 0.09;
          });
          var use = onBeat.length ? onBeat : atStart;
          use.forEach(function (n) {
            var bp = n.start / beat, k = Math.round(bp);
            var keep = (k === 0 || k === Math.ceil(ts[0] / 2) || (plan.rhythm === 'off' && k % 2 === 1));
            if (!keep) return;
            out.push({ start: n.start, dur: Math.min(len * 0.62, Math.max(n.dur, beat) * 1.15),
                       midi: n.midi, vel: Math.min(76, (n.vel || 80) * 0.92), staff: n.staff });
          });
          if (!out.length) {
            atStart.forEach(function (n) {
              out.push({ start: 0, dur: len * 0.9, midi: n.midi, vel: 66, staff: n.staff });
            });
          }
        } else {
          out = notes;        /* 화음 선율은 그대로 (주선율을 따라갑니다) */
        }

        /* 주선율이 쉬는 자리를 반주로 메웁니다 — ‘음이 빠진’ 느낌의 큰 원인 */
        var spans = leadSpans[mi] || [];
        var gaps = [];
        var cursor = 0;
        spans.forEach(function (s) {
          if (s.start - cursor >= 0.5) gaps.push({ start: cursor, end: s.start });
          cursor = Math.max(cursor, s.end);
        });
        if (len - cursor >= 0.5) gaps.push({ start: cursor, end: len });
        if (gaps.length && !(role === 'inner' && plan.single)) {
          /* 쉼자리는 그 마디 화음음으로만 메웁니다.
             예전에는 +2/-2/+4/+7반음을 기계적으로 더해 화음 밖 음을 만들었습니다. */
          var chG = null;
          try { chG = parseChord((base && base.chords && base.chords[mi]) || ''); } catch (e) { chG = null; }
          var tones = atStart.map(function (n) {
            var m0 = fit(n.midi);
            if (!chG || !chG.pcs || chG.pcs.indexOf(S.pcOf(m0)) >= 0) return m0;
            var bestT = m0, bestD = 99;
            chG.pcs.forEach(function (pc) {
              var cand = nearestPitch(pc, m0, range);
              if (Math.abs(cand - m0) < bestD) { bestD = Math.abs(cand - m0); bestT = cand; }
            });
            return bestT;
          }).filter(function (m, i, arr) { return arr.indexOf(m) === i; })
            .sort(function (a, b) { return a - b; });
          gaps.forEach(function (g) {
            var dur = Math.min(1.5, g.end - g.start);
            tones.forEach(function (midi, ti) {
              var stagger = tones.length > 1 ? Math.min(0.25, dur / tones.length) * ti : 0;
              out.push({ start: g.start + stagger, dur: Math.max(0.25, (dur - stagger) * 0.95),
                         midi: midi,
                         vel: role === 'inner' ? 64 : 68, staff: atStart[0] ? atStart[0].staff : null });
            });
          });
        }

        part.measures[mi] = S.makeMeasure(ts, out);
        if (m.beats.length && m.beats[0].chord) part.measures[mi].beats[0].chord = m.beats[0].chord;
      });
    });
  }

  /* ---------------------------------------------------- 사진 악보(OMR) → 곡 */

  function fromOmr(om, opts) {
    opts = opts || {};
    var GTO = global.GTO;
    if (!GTO) throw new Error('사진 악보 읽기 도구를 찾지 못했어요');
    var built = GTO.build(om, {
      num: opts.num || 4, den: opts.den || 4,
      tempo: opts.tempo || 84, title: opts.title || '사진 악보',
      key: opts.key || om.key || 0
    });
    var ts = [built.num || 4, built.den || 4];
    /* 줄이 3개 이상인 총보(합주 악보)는 줄마다 파트를 나눠 전부 함께 연주합니다.
       1·2번 줄은 피아노 두 줄 한 세트, 3번 줄부터는 각각 별도 파트입니다. */
    var maxStaff = 1;
    (built.bars || []).forEach(function (beats) {
      beats.forEach(function (b) {
        (b.notes || []).forEach(function (n) {
          var st = Array.isArray(n) ? n[2] : n.staff;
          if (st > maxStaff) maxStaff = st;
        });
      });
    });
    function omrMeasures(staffFilter) {
      return (built.bars || []).map(function (beats) {
        var bs = beats.map(function (b) {
          var notes = (b.notes || []).map(function (n) {
            /* OMR 은 [기준 40 에서의 음, 길이, 줄번호] 로 줍니다 */
            var midi = Array.isArray(n) ? 40 + n[0] : (n.midi || 60);
            var staff = Array.isArray(n) ? n[2] : n.staff;
            return {
              midi: midi, dur: (Array.isArray(n) && n[1] > 0 ? n[1] : (b.d || 1)), vel: 84,
              staff: (typeof staff === 'number' && staff >= 1) ? staff :
                (S.diatonic(midi) >= 28 ? 1 : 2)
            };
          }).filter(function (n) { return staffFilter(n.staff); });
          return { d: b.d || 1, rest: !notes.length, notes: notes, chord: '' };
        });
        return { ts: ts, beats: bs };
      });
    }
    var part = S.blankPart('piano', { name: maxStaff > 2 ? '파트 1·2' : '피아노', role: 'melody' });
    part.measures = omrMeasures(function (st) { return st <= 2; });
    var extraParts = [];
    for (var sx = 3; sx <= maxStaff; sx++) {
      (function (staffNo) {
        var xp = S.blankPart('piano', { name: '파트 ' + staffNo, role: 'accompaniment' });
        xp.clef = 'treble'; xp.staves = 1;
        xp.measures = omrMeasures(function (st) { return st === staffNo; });
        xp.measures.forEach(function (m) {
          m.beats.forEach(function (b) {
            b.notes.forEach(function (n) { n.staff = 1; });
          });
        });
        extraParts.push(xp);
      })(sx);
    }
    var score = S.emptyScore({
      title: opts.title || '사진 악보', tempo: opts.tempo || 84, ts: ts,
      key: opts.key || om.key || 0, source: 'omr'
    });
    score.parts = [part].concat(extraParts);
    if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
    var sheetBars = ((built.sheet && built.sheet.bars) || []).map(function (b) {
      var r4 = function (v) { return Math.round((v || 0) * 10000) / 10000; };
      return { v: b.v, n: b.n || null, x0: r4(b.bx0), x1: r4(b.bx1), y0: r4(b.by0), y1: r4(b.by1),
               sx0: r4(b.sx0), sx1: r4(b.sx1) };
    });
    score.meta = {
      omr: true, pages: (om.pages || []).length, systems: (om.systems || []).length,
      conf: (om.conf || 0), nHeads: (om.nHeads || 0), play: !!om.play,
      pagesRead: om.pagesRead, coverage: om.coverage,
      sheets: om.sheets || (om.pages || []).length,
      pageMap: omrPages(built),
      pageSide: (om.pages || []).map(function (p) { return p.half || null; }),
      pageSrc: (om.pages || []).map(function (p) { return p.src != null ? p.src : 0; }),
      /* 재생선·마디 하이라이트용 좌표 — 쪽 폭·높이를 1로 본 비율(확대·양면 분리·한/두 쪽 어디서나 1:1) */
      sheetBars: sheetBars.length ? sheetBars : null,
      measureNos: built.measureNos || null,
      measureCheck: built.measureCheck || []
    };
    return score;
  }

  /* OMR 결과에서 마디 → 쪽 번호 (재생하며 자동으로 쪽 넘기기) */
  function omrPages(built) {
    var map = [];
    (built.sheet && built.sheet.bars || []).forEach(function (b) {
      var sys = built.sheet.systems[b.s];
      map.push(sys && sys.p != null ? sys.p : 0);
    });
    return map;
  }

  /* --------------------------------------------------------- PDF 내보내기 */

  function svgToImage(svg) {
    return new Promise(function (res, rej) {
      var text = svg.indexOf('xmlns=') < 0 ? svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ') : svg;
      var url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('악보 그림을 만들지 못했어요')); };
      img.src = url;
    });
  }

  async function pdfBytes(score, opts) {
    opts = opts || {};
    /* 화면 밖에 그려서 시스템별 SVG 를 꺼냅니다 */
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;width:' + (opts.width || 900) + 'px';
    document.body.appendChild(box);
    var view;
    try {
      view = global.ScoreRender.draw(box, score, {
        width: opts.width || 900, perRow: opts.perRow || 3, space: 8, showTab: !!opts.showTab,
        showChords: opts.showChords !== false
      });
      var pageW = 1240, pageH = 1754, margin = 70;
      var scale = (pageW - margin * 2) / view.width;
      var pages = [], cur = null, y = margin;
      for (var i = 0; i < view.systems.length; i++) {
        var svg = global.ScoreRender.svgOfSystem(view, i);
        if (!svg) continue;
        var img = await svgToImage(svg);
        var w = img.width * scale, h = img.height * scale;
        if (!cur || y + h > pageH - margin) { cur = []; pages.push(cur); y = margin; }
        cur.push({ img: img, x: margin, y: y, w: w, h: h });
        y += h + 26;
      }
      /* 첫 쪽 제목 */
      var canvases = [];
      for (var pi = 0; pi < pages.length; pi++) {
        var cv = document.createElement('canvas');
        cv.width = pageW; cv.height = pageH;
        var g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, pageW, pageH);
        g.fillStyle = '#1b1916';
        g.font = '600 34px sans-serif';
        g.fillText(score.title || '곡', margin, pi === 0 ? 62 : 62);
        g.font = '400 20px sans-serif';
        g.fillStyle = '#6b6357';
        g.fillText((score.composer || '') + (pi === 0 ? '' : '  ·  ' + (pi + 1) + '쪽'), margin + 4, pi === 0 ? 96 : 96);
        for (var k = 0; k < pages[pi].length; k++) {
          var it = pages[pi][k];
          g.drawImage(it.img, it.x, it.y + (pi === 0 ? 30 : 30), it.w, it.h);
        }
        canvases.push(cv);
      }
      return buildPdf(canvases, 0.9);
    } finally {
      box.remove();
    }
  }

  /* 1.1.13 — 편곡 합주 박자 격자 검증기:
     모든 파트의 음표 이벤트 start 가 마디 박자 격자(mStart + offset)에 정확히 맞는지,
     파트 간 마디 시작이 어긋나지 않는지, 같은 박자의 이벤트가 같은 q 로 모이는지 점검합니다.
     결과: { ok, parts, bars, events, violations: [ ... ] } */
  function gridAudit(score) {
    var S2 = global.Score;
    var out = { ok: true, parts: 0, bars: 0, events: 0, violations: [] };
    if (!score || !score.parts) return out;
    var starts = S2.measureStarts(score);
    out.parts = score.parts.length;
    out.bars = Math.max(0, starts.length - 1);
    var byQ = {};
    score.parts.forEach(function (part, pi) {
      part.measures.forEach(function (m, mi) {
        var len = S2.measureLen(m.ts || score.ts || [4, 4]);
        var off = 0;
        m.beats.forEach(function (b, bi) {
          var q = (starts[mi] || 0) + off;
          (b.notes || []).forEach(function (n) {
            out.events++;
            if (Math.abs(q - Math.round(q * 16) / 16) > 1e-6 && out.violations.length < 20) {
              out.violations.push({ part: pi, bar: mi, beat: bi, q: q, why: 'off-grid-1/16' });
            }
            var key = pi + ':' + mi + ':' + bi;
            if (byQ[key] == null) byQ[key] = q;
            else if (Math.abs(byQ[key] - q) > 1e-9 && out.violations.length < 20) {
              out.violations.push({ part: pi, bar: mi, beat: bi, q: q, why: 'inconsistent-grid' });
            }
          });
          off += b.d;
        });
        if (Math.abs(off - len) > 1e-6 && out.violations.length < 20) {
          out.violations.push({ part: pi, bar: mi, sum: off, len: len, why: 'bar-sum-mismatch' });
        }
      });
    });
    out.ok = out.violations.length === 0;
    return out;
  }

  function buildPdf(canvases, quality) {
    var enc = new TextEncoder(), parts = [], offsets = [], pos = 0;
    function push(x) {
      var b = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(b); pos += b.length;
    }
    function obj(n, body) { offsets[n] = pos; push(n + ' 0 obj\n'); push(body); push('\nendobj\n'); }
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    var imgs = canvases.map(function (cv) {
      var data = cv.toDataURL('image/jpeg', quality || 0.9);
      var b64 = data.slice(data.indexOf(',') + 1), bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes: bytes, w: cv.width, h: cv.height, jpeg: true };
    });
    var pageNums = imgs.map(function (_, i) { return 3 + i * 3; });
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pageNums.map(function (n) { return n + ' 0 R'; }).join(' ') + '] /Count ' + imgs.length + ' >>');
    var W = 595.28, H = 841.89;
    imgs.forEach(function (im, i) {
      var pageNum = 3 + i * 3, contentNum = pageNum + 1, imageNum = pageNum + 2;
      obj(pageNum, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] ' +
        '/Resources << /XObject << /Im0 ' + imageNum + ' 0 R >> >> /Contents ' + contentNum + ' 0 R >>');
      var content = 'q\n' + W + ' 0 0 ' + H + ' 0 0 cm\n/Im0 Do\nQ\n';
      obj(contentNum, '<< /Length ' + enc.encode(content).length + ' >>\nstream\n' + content + 'endstream');
      offsets[imageNum] = pos;
      push(imageNum + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n');
      push(im.bytes); push('\nendstream\nendobj\n');
    });
    var xref = pos, total = 3 + imgs.length * 3;
    push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (var n = 1; n < total; n++) push(String(offsets[n]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(pos), at = 0;
    parts.forEach(function (b) { out.set(b, at); at += b.length; });
    return out;
  }

  global.Arrange = {
    DIFFS: DIFFS,
    TECHNIQUE: TECHNIQUE,
    PRESETS: PRESETS,
    parseChord: parseChord,
    baseOf: baseOf,
    chordsOf: chordsOf,
    analyzeKey: analyzeKey,
    analyzeChordStats: function (score, melody) {
      var m = melody || melodyPartOf(score);
      var key = analyzeKey(score, m);
      var nbars = 0;
      score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
      var stats = [];
      for (var i = 0; i < nbars; i++) stats.push(barStat(score, m, i));
      return { key: key, bars: stats, chords: chordsOfAll(score, m, key) };
    },
    planEnsemble: planEnsemble,
    debugBar: function (score, melody, mi) {
      var key = analyzeKey(score, melody);
      var st = barStat(score, melody, mi);
      var cands = chordCandidates(key);
      var rows = cands.map(function (c) {
        return { name: nameOf(c.root, c.q, key), sc: +scoreCand(c, st, key).toFixed(2), bass: c.root === st.bassPc,
                 diat: c.diatonic };
      }).sort(function (a, b) { return b.sc - a.sc; });
      return { key: key, bassPc: st.bassPc, w: st.w.map(function (v) { return +v.toFixed(2); }),
               strong: st.strong.map(function (v) { return +v.toFixed(2); }), rows: rows.slice(0, 8) };
    },
    melodyPartOf: melodyPartOf,
    melodyNotes: melodyNotes,
    guitarShape: guitarShape,
    build: build,
    buildSet: buildSet,
    fromOmr: fromOmr,
    omrPages: omrPages,
    pdfBytes: pdfBytes,
    fit: fit,
    /* 1.7.7 전문가 편곡 API — 36악기 */
    PRO: PRO, SAX_TYPES: SAX_TYPES, SAX_ORDER: SAX_ORDER, SAX_ID_OF_TYPE: SAX_ID_OF_TYPE, ROLE_OPTIONS: ROLE_OPTIONS, ROLE_SHORT: ROLE_SHORT,
    LOW_LIMIT: LOW_LIMIT,
    proOf: proOf, writtenOffset: writtenOffset, fifthsDelta: fifthsDelta, normFifths: normFifths,
    keyLabelOf: keyLabelOf, transInfo: transInfo, transposeChordName: transposeChordName,
    transposeScore: transposeScore, checkArrangement: checkArrangement,
    gridAudit: gridAudit
  };
})(window);
