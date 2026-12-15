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
  var QUALITY = {
    '': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11],
    'm7': [0, 3, 7, 10], 'sus4': [0, 5, 7], 'sus2': [0, 2, 7], 'dim': [0, 3, 6],
    'aug': [0, 4, 8], '6': [0, 4, 7, 9], '5': [0, 7], 'm6': [0, 3, 7, 9],
    'dim7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10], 'M7': [0, 4, 7, 11]
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* 코드 이름 → 루트(피치클래스) + 구성음(피치클래스) */
  function parseChord(name) {
    if (!name) return null;
    var m = /^([A-G])([#b]?)(.*)$/.exec(String(name).trim());
    if (!m) return null;
    var base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    if (m[2] === '#') base += 1;
    if (m[2] === 'b') base -= 1;
    base = ((base % 12) + 12) % 12;
    var q = m[3] || '';
    var ixs = QUALITY[q];
    if (!ixs) {
      if (/^m/.test(q)) ixs = QUALITY['m'];
      else if (/7/.test(q)) ixs = QUALITY['7'];
      else ixs = QUALITY[''];
    }
    return {
      root: base, name: name,
      pcs: ixs.map(function (x) { return (base + x) % 12; })
    };
  }

  /* ------------------------------------------------------------ 기본 정보 */

  function melodyPartOf(score) {
    var best = null, bestN = -1e9;
    score.parts.forEach(function (p, i) {
      if (p.inst === 'drums') return;
      var ev = S.partEvents(p);
      if (!ev.length) return;
      /* 주선율은 대개 가장 높은 음역에 있고 이름에 '멜로디'가 들어갑니다 */
      var avg = ev.reduce(function (a, e) { return a + e.midi; }, 0) / ev.length;
      var nameBonus = /멜로디|melody|lead|주선율/i.test(p.name || '') ? 12 : 0;
      var scoreN = avg * 2 + Math.min(ev.length, 400) * 0.05 + nameBonus - i * 0.5;
      if (scoreN > bestN) { bestN = scoreN; best = p; }
    });
    return best || score.parts[0];
  }

  function baseOf(score, opts) {
    opts = opts || {};
    if (S.normalizeGrandStaffParts) score = S.normalizeGrandStaffParts(score);
    var melody = opts.melody || melodyPartOf(score);
    var chords = opts.chords || chordsOfAll(score, melody);
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    return { score: score, melody: melody, chords: chords, bars: nbars, ts: melody.measures[0] ? melody.measures[0].ts : score.ts };
  }

  /* 모든 파트의 음을 모아 마디별 화음을 짐작합니다.
     반주 파트(피아노·기타 등)가 있으면 그 화음을 그대로 쓰고,
     없으면(멜로디 하나뿐이면) 온 음을 모아 짐작합니다. */
  function chordsOfAll(score, melody) {
    var nbars = 0;
    score.parts.forEach(function (p) { nbars = Math.max(nbars, p.measures.length); });
    var accomp = score.parts.filter(function (p) {
      return p !== melody && p.inst !== 'drums' && p.inst !== 'bass' && p.measures.length;
    });
    var sources = accomp.length ? accomp : score.parts.filter(function (p) { return p.inst !== 'drums' && p.measures.length; });
    var out = [];
    for (var i = 0; i < nbars; i++) {
      var w = {};
      var lowest = null;
      sources.forEach(function (p) {
        var m = p.measures[i];
        if (!m) return;
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            var pc = S.pcOf(n.midi);
            w[pc] = (w[pc] || 0) + 1;
            if (lowest == null || n.midi < lowest) lowest = n.midi;
          });
        });
      });
      out.push(chordFromWeights(w, lowest == null ? null : S.pcOf(lowest)));
    }
    return out;
  }

  function chordFromWeights(w, rootPc) {
    var pcs = Object.keys(w).map(Number).sort(function (a, b) { return w[b] - w[a]; });
    if (!pcs.length) return '';
    var main = pcs.slice(0, 4);
    var candidates = [];
    if (rootPc != null) candidates.push(rootPc);
    main.forEach(function (p) { if (candidates.indexOf(p) < 0) candidates.push(p); });
    var best = null;
    candidates.forEach(function (root, ci) {
      var rel = {};
      main.forEach(function (pc) { rel[((pc - root) + 12) % 12] = 1; });
      SHAPES.forEach(function (sh) {
        var matched = sh.ix.filter(function (x) { return rel[x]; }).length;
        if (matched < 2) return;
        var extra = Object.keys(rel).filter(function (k) { return sh.ix.indexOf(Number(k)) < 0; }).length;
        var triad = (sh.ix.length === 3) ? 4 : 0;
        var sc = matched * matched * 6 - extra * 6 + triad + (ci === 0 ? 8 : 0);
        if (!best || sc > best.sc) best = { sc: sc, name: SHARP[root] + sh.name, matched: matched, shape: sh.name, root: root };
      });
    });
    if (best) {
      /* 3도 없이 뿌리·5도만 있으면 5화음으로 적습니다 */
      if (best.matched === 2 && (best.shape === '' || best.shape === 'm')) return SHARP[best.root] + '5';
      return best.name;
    }
    return SHARP[rootPc != null ? rootPc : main[0]];
  }
  function candidateBonus(sh) {
    if (sh.name === '' || sh.name === 'm') return 2;
    if (sh.name === '7' || sh.name === 'm7') return 1;
    return 0;
  }

  function chordsOf(base) { return base.chords; }

  function measureLen(m) {
    return (m.beats || []).reduce(function (a, b) { return a + b.d; }, 0) || S.measureLen(m.ts);
  }

  /* 멜로디를 마디별로 {q, midi, dur} 로 */
  function melodyNotes(part, mi) {
    var m = part.measures[mi];
    if (!m) return [];
    var out = [], q = 0;
    m.beats.forEach(function (b) {
      (b.notes || []).forEach(function (n) {
        out.push({ q: q, dur: Math.max(0.125, n.dur || b.d), midi: n.midi });
      });
      q += b.d;
    });
    return out;
  }

  /* 음을 악기 음역에 맞춥니다 */
  function fit(midi, range) {
    var lo = range[0], hi = range[1];
    while (midi < lo) midi += 12;
    while (midi > hi) midi -= 12;
    if (midi < lo) midi = lo;
    if (midi > hi) midi = hi;
    return midi;
  }

  function chordMidis(ch, oct, range) {
    var root = 12 * (oct + 1) + ch.root;
    var out = [fit(root, range)];
    ch.pcs.slice(1).forEach(function (pc) {
      var m = root;
      /* 루트 위로 올려 쌓기 */
      while ((((m % 12) + 12) % 12) !== pc || m === out[0]) m++;
      out.push(fit(m, range));
    });
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function nearestChordTone(pcList, midi) {
    var best = null, bd = 1e9;
    pcList.forEach(function (pc) {
      for (var oct = 2; oct <= 7; oct++) {
        var m = 12 * (oct + 1) + pc;
        var d = Math.abs(m - midi);
        if (d < bd) { bd = d; best = m; }
      }
    });
    return best == null ? midi : best;
  }

  /* ------------------------------------------------------------ 편곡 만들기 */

  var SHAPES = S.CHORD_SHAPES;

  var DIFFS = { easy: '쉽게', orig: '원곡', rich: '풍부하게' };

  var TECHNIQUE = {
    piano: { easy: '블록 반주', orig: '베이스 + 화음', rich: '아르페지오' },
    ep: { easy: '지속 화음', orig: '베이스 + 화음', rich: '아르페지오' },
    organ: { easy: '온음 지속', orig: '반마디 화음', rich: '8분 화음 + 페달' },
    harpsi: { easy: '화음 반주', orig: '고전 아르페지오', rich: '16분 부점 아르페지오' },
    guitar: { easy: '코드 스트로크', orig: '아르페지오', rich: '16분 아르페지오' },
    eguitar: { easy: '파워 코드', orig: '8분 리프', rich: '16분 처킹 + 리드' },
    harp: { easy: '넓은 화음', orig: '아르페지오', rich: '3옥타브 글리산도' },
    violin: { easy: '주선율 (단순)', orig: '주선율', rich: '주선율 + 화음' },
    viola: { easy: '두 줄 화음', orig: '알토 화음', rich: '알토 아르페지오' },
    cello: { easy: '낮은 화음', orig: '화음 + 주선율', rich: '저음 아르페지오' },
    bass: { easy: '루트', orig: '루트 · 5도', rich: '워킹 베이스' },
    pad: { easy: '온음 지속 화음', orig: '2분음표 화음', rich: '넓은 화음 + 9도' },
    flute: { easy: '주선율 (단순)', orig: '주선율', rich: '주선율 + 화음' },
    oboe: { easy: '긴 음 주선율', orig: '주선율', rich: '주선율 + 3도' },
    clarinet: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 화음' },
    sax: { easy: '긴 음 선율', orig: '주선율', rich: '주선율 + 3도' },
    trumpet: { easy: '팡파레', orig: '주선율', rich: '주선율 + 3도 화음' },
    horn: { easy: '화음 지속', orig: '내성 화음', rich: '넓은 내성 + 5도' },
    trombone: { easy: '긴 저음', orig: '루트 · 5도', rich: '저음 리듬 + 글리산도' },
    marimba: { easy: '8분 아르페지오', orig: '16분 오스티나토', rich: '16분 + 멜로디' },
    timpani: { easy: '강박 타격', orig: '루트 · 5도', rich: '타격 + 말림(롤)' },
    drums: { easy: '기본 리듬', orig: '8비트', rich: '16비트 · 필인' }
  };

  /* 앙상블 프리셋 — 16채널(드럼 포함) 안에서 고르는 원클릭 조합 */
  var PRESETS = [
    { id: 'full16', name: '16채널 풀 오케스트라', insts: ['piano', 'harp', 'violin', 'viola', 'cello', 'bass', 'flute', 'oboe', 'clarinet', 'trumpet', 'horn', 'trombone', 'timpani', 'marimba', 'pad', 'drums'] },
    { id: 'band', name: '밴드·재즈 합주', insts: ['piano', 'ep', 'eguitar', 'guitar', 'bass', 'sax', 'trumpet', 'trombone', 'drums'] },
    { id: 'strings', name: '현악 합주', insts: ['violin', 'viola', 'cello', 'bass', 'pad'] },
    { id: 'wind', name: '관악 합주', insts: ['flute', 'oboe', 'clarinet', 'sax', 'trumpet', 'horn', 'trombone'] },
    { id: 'quartet', name: '실내악 4중주', insts: ['violin', 'viola', 'cello', 'piano'] },
    { id: 'acoustic', name: '어쿠스틱 트리오', insts: ['guitar', 'flute', 'cello'] },
    { id: 'keys', name: '건반 앙상블', insts: ['piano', 'ep', 'organ', 'harpsi'] },
    { id: 'perc', name: '타악 앙상블', insts: ['marimba', 'timpani', 'drums'] },
    { id: 'full12', name: '12악기 풀 합주', insts: ['piano', 'guitar', 'eguitar', 'violin', 'viola', 'cello', 'bass', 'flute', 'clarinet', 'trumpet', 'pad', 'drums'] }
  ];

  function build(base, inst, diff) {
    diff = diff || 'orig';
    var I = S.instOf(inst);
    var part = S.blankPart(inst, {
      name: I.name,
      role: inst === 'bass' ? 'bass' : 'accompaniment'
    });
    part.id = 'p-' + inst;
    part.inst = inst;
    if (inst === 'drums') part.clef = 'perc';
    var nbars = base.bars;
    for (var mi = 0; mi < nbars; mi++) {
      var m = base.melody.measures[mi] || { ts: base.ts || [4, 4], beats: [] };
      var ts = m.ts || base.ts || [4, 4];
      var len = S.measureLen(ts);
      var chName = base.chords[mi] || base.chords[base.chords.length - 1] || 'C';
      var ch = parseChord(chName) || parseChord('C');
      var beats = genMeasure(inst, diff, ts, len, ch, base, mi);
      if (beats.length && !beats[0].chord) beats[0].chord = chName;
      beats.forEach(function (b) {
        if (!b.strum && (b.notes || []).length >= 3) b.strum = 'down';
      });
      part.measures.push({ ts: ts, beats: beats });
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

  function mkBeat(d, notes, opts) {
    opts = opts || {};
    return {
      d: d, rest: !(notes && notes.length), chord: opts.chord || '', strum: opts.strum || '',
      notes: (notes || []).map(function (n) {
        return {
          midi: Math.round(n.midi), dur: n.dur != null ? n.dur : d, vel: n.vel || 84,
          s: n.s, f: n.f, staff: (n.staff === 1 || n.staff === 2) ? n.staff : null,
          voice: n.voice || null
        };
      })
    };
  }

  /* 한 마디를 악기 패턴으로 */
  function genMeasure(inst, diff, ts, len, ch, base, mi) {
    var beats = [], step = 4 / ts[1];
    var nBeats = Math.round(len / step);
    var I = S.instOf(inst);
    var mel = melodyNotes(base.melody, mi);
    var phraseEnd = (mi + 1) % 4 === 0;

    if (inst === 'piano') return pianoBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'ep') return pianoBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'organ') return organBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'harpsi') return harpsiBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'harp') return harpBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'guitar') return guitarBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'eguitar') return eguitarBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'bass') return bassBar(diff, len, step, nBeats, ch, mel, I.range, base, mi);
    if (inst === 'drums') return drumBar(diff, len, step, nBeats, phraseEnd, mi);
    if (inst === 'cello') return celloBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'viola') return violaBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'clarinet') return clarinetBar(diff, len, step, nBeats, ch, mel, I);
    if (inst === 'oboe') return clarinetBar(diff, len, step, nBeats, ch, mel, I);
    if (inst === 'sax') return clarinetBar(diff, len, step, nBeats, ch, mel, I);
    if (inst === 'trumpet') return trumpetBar(diff, len, step, nBeats, ch, mel, I);
    if (inst === 'pad') return padBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'horn') return hornBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'trombone') return tromboneBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'marimba') return marimbaBar(diff, len, step, nBeats, ch, mel, I.range);
    if (inst === 'timpani') return timpaniBar(diff, len, step, nBeats, ch, mel, I.range, phraseEnd);
    /* violin · flute */
    return melodyBar(diff, len, step, nBeats, ch, mel, I, inst);
  }

  function push(beats, d, notes, opts) { beats.push(mkBeat(d, notes, opts)); }

  /* --- 피아노 --- */
  function pianoBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var bass = fit(12 * 3 + ch.root, [43, 62]);          // 낮은 베이스(휴대폰 스피커에서도 들리는 음역)
    var mid = chordMidis(ch, 4, [55, 84]);
    if (diff === 'easy') {
      push(beats, len, [{ midi: bass, dur: len, staff: 2 }]
        .concat(mid.map(function (m) { return { midi: m, dur: len, staff: 1 }; })));
    } else if (diff === 'orig') {
      /* 왼손 베이스와 오른손 화음을 같은 박자에 함께 친다 */
      var half = len / 2;
      push(beats, half, [{ midi: bass, dur: half, staff: 2 }]
        .concat(mid.map(function (m) { return { midi: m, dur: half, staff: 1 }; })));
      push(beats, half, [{ midi: fit(bass + 7, range), dur: half, staff: 2 }]
        .concat(mid.map(function (m) { return { midi: m, dur: half, staff: 1 }; })));
    } else {
      /* 아르페지오: 왼손 베이스 지속 + 오른손 8분 */
      var tones = chordMidis(ch, 4, [57, 88]);
      var seq = [tones[0], tones[1] != null ? tones[1] : tones[0], tones[2] != null ? tones[2] : tones[0], tones[1] != null ? tones[1] : tones[0]];
      var sub = step / 2;
      for (var b = 0; b < nBeats; b++) {
        for (var k = 0; k < 2; k++) {
          var idx = (b * 2 + k) % seq.length;
          var notes = [{ midi: seq[idx], dur: sub, staff: 1 }];
          if (b === 0 && k === 0) notes.push({ midi: bass, dur: len, vel: 78, staff: 2 });
          push(beats, sub, notes);
        }
      }
    }
    return beats;
  }

  /* --- 기타 --- */
  function guitarBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var v = guitarVoicing(ch, diff === 'easy' ? 0 : 2);     // [{midi,s,f}] 낮은 줄 → 높은 줄
    if (!v.length) return beats;
    var low = v.slice().sort(function (a, b) { return a.midi - b.midi; });
    if (diff === 'easy') {
      /* 코드를 한 번에 스트로크 */
      var strs = low.map(function (n, i) { return { midi: n.midi, dur: len, vel: 88 - i * 3, s: n.s, f: n.f }; });
      push(beats, len, strs);
    } else if (diff === 'orig') {
      /* 베이스 + 아르페지오(8분) */
      var pat = [low[0]];
      var upper = low.slice(1);
      if (!upper.length) upper = [{ midi: low[0].midi + 7 }];
      var seq = [upper[0], upper[upper.length - 1], upper[Math.min(1, upper.length - 1)], upper[0]];
      var sub = step / 2;
      for (var b = 0; b < nBeats; b++) {
        for (var k = 0; k < 2; k++) {
          if (b === 0 && k === 0) {
            push(beats, sub, [{ midi: pat[0].midi, dur: sub, vel: 92, s: pat[0].s, f: pat[0].f }]);
            continue;
          }
          var picked = seq[((b * 2 + k) - 1) % seq.length];
          push(beats, sub, [{ midi: picked.midi, dur: sub, vel: k === 0 ? 84 : 76, s: picked.s, f: picked.f }]);
        }
      }
    } else {
      /* 16분 아르페지오 + 첫 박 코드 */
      var sub4 = step / 4;
      var tones = low.slice();
      var pattern = [tones[0], tones[1] != null ? tones[1] : tones[0], tones[2] != null ? tones[2] : tones[0],
                     tones[1] != null ? tones[1] : tones[0]];
      if (tones.length > 3) pattern.push(tones[3]);
      for (var b2 = 0; b2 < nBeats; b2++) {
        for (var k2 = 0; k2 < 4; k2++) {
          var nm = pattern[(b2 * 4 + k2) % pattern.length];
          if (b2 === 0 && k2 === 0) {
            push(beats, sub4, tones.map(function (m2, i2) {
              return { midi: m2.midi, dur: sub4, vel: 90 - i2 * 4, s: m2.s, f: m2.f };
            }), { strum: 'down' });
            continue;
          }
          push(beats, sub4, [{ midi: nm.midi, dur: sub4, vel: k2 === 0 ? 88 : 74, s: nm.s, f: nm.f }]);
        }
      }
    }
    toTab(beats, S.INSTRUMENTS.guitar.strings, 19);
    return beats;
  }

  /* 기타 코드 잡기 — 줄·프렛이 실제로 잡히는 모양으로 */
  var GUITAR_TUNING = [40, 45, 50, 55, 59, 64];    // 낮은 E → 높은 e
  function guitarVoicing(ch, baseFret) {
    var pcs = ch.pcs;
    var rootFret = ((ch.root - (GUITAR_TUNING[1] % 12)) + 12) % 12;
    while (rootFret < baseFret) rootFret += 12;
    var startString = 1;                                  // A 줄에서 뿌리
    if (rootFret > 7) { startString = 0; rootFret = ((ch.root - (GUITAR_TUNING[0] % 12)) + 12) % 12; while (rootFret < baseFret) rootFret += 12; }
    if (rootFret > 9) { startString = 1; rootFret = ((ch.root - (GUITAR_TUNING[1] % 12)) + 12) % 12; }
    var out = [];
    for (var i = startString; i < 6; i++) {
      var open = GUITAR_TUNING[i];
      var cands = [];
      for (var f = Math.max(0, rootFret - 1); f <= rootFret + 5 && f <= 12; f++) {
        var pc = ((open + f) % 12 + 12) % 12;
        if (pcs.indexOf(pc) < 0) continue;
        cands.push({ f: f, pc: pc, pri: (pc === ch.root ? 0 : 1) });
      }
      if (!cands.length) {
        if (i === startString) { out.push({ midi: open + rootFret, s: 5 - i, f: rootFret }); }
        continue;
      }
      cands.sort(function (a, b) {
        return (a.pri - b.pri) || (Math.abs(a.f - rootFret) - Math.abs(b.f - rootFret)) || (a.f - b.f);
      });
      out.push({ midi: open + cands[0].f, s: 5 - i, f: cands[0].f });
    }
    if (!out.length) out.push({ midi: 40 + rootFret, s: 5, f: rootFret });
    return out;
  }

  /* --- 베이스 --- */
  function bassBar(diff, len, step, nBeats, ch, mel, range, base, mi) {
    var beats = [];
    var root = fit(12 * 2 + ch.root, range);
    var fifth = fit(root + 7, range);
    var third = fit(root + (ch.pcs.indexOf((ch.root + 4) % 12) >= 0 ? 4 : 3), range);
    if (diff === 'easy') {
      push(beats, len, [{ midi: root, dur: len }]);
    } else if (diff === 'orig') {
      for (var b = 0; b < nBeats; b++) {
        push(beats, step, [{ midi: b % 2 === 0 ? root : fifth, dur: step }]);
      }
    } else {
      var nextName = base.chords[mi + 1] || base.chords[mi] || 'C';
      var nextCh = parseChord(nextName) || ch;
      var approach = fit(12 * 2 + nextCh.root + (nextCh.root > ch.root ? -1 : 1), range);
      var seq = [root, third, fifth, approach];
      for (var b2 = 0; b2 < nBeats; b2++) {
        push(beats, step, [{ midi: seq[b2 % seq.length], dur: step, vel: b2 === 0 ? 94 : 82 }]);
      }
    }
    /* 베이스 줄에 붙이기 — E줄(3) 또는 A줄(2) */
    beats.forEach(function (b) {
      (b.notes || []).forEach(function (n) {
        var open = S.INSTRUMENTS.bass.strings;   // [43,38,33,28] G D A E
        var best = -1, bf = 99;
        for (var s = 0; s < open.length; s++) {
          var f = n.midi - open[s];
          if (f >= 0 && f <= 17 && Math.abs(f - 3) < bf) { bf = Math.abs(f - 3); best = s; }
        }
        if (best >= 0) { n.s = best; n.f = n.midi - open[best]; }
      });
    });
    return beats;
  }

  /* --- 드럼 --- */
  var KICK = 36, SNARE = 38, HAT = 42, HATO = 46, CRASH = 49;
  function drumBar(diff, len, step, nBeats, phraseEnd, mi) {
    var beats = [];
    var sub = step / 2;
    var n8 = nBeats * 2;
    if (diff === 'easy') {
      for (var b = 0; b < nBeats; b++) {
        var notes = [];
        if (b % 2 === 0) notes.push({ midi: KICK, dur: step });
        else notes.push({ midi: SNARE, dur: step });
        notes.push({ midi: HAT, dur: step, vel: 70 });
        push(beats, step, notes);
      }
      return beats;
    }
    var sixteenth = diff === 'rich';
    var unit = sixteenth ? step / 4 : sub;
    var count = Math.round(len / unit);
    for (var i = 0; i < count; i++) {
      var notes2 = [];
      var pos = i * unit;
      /* 하이햇 */
      if (i % 2 === 0 || sixteenth) notes2.push({ midi: (i % 8 === 6) ? HATO : HAT, dur: unit, vel: i % 2 ? 58 : 72 });
      /* 킥·스네어 */
      if (!sixteenth) {
        if (i === 0 || i === 4 + (mi % 2) * 2) notes2.push({ midi: KICK, dur: unit });
        if (i === 2 || i === 6) notes2.push({ midi: SNARE, dur: unit });
      } else {
        if (i === 0) notes2.push({ midi: KICK, dur: unit });
        if (i === count - 2) notes2.push({ midi: KICK, dur: unit });
        if (i === Math.round(count / 2) || i === count - 4) notes2.push({ midi: SNARE, dur: unit });
        if (i === Math.round(count / 4)) notes2.push({ midi: KICK, dur: unit });
      }
      if (i === 0 && mi % 4 === 0) notes2.push({ midi: CRASH, dur: unit });
      /* 필인: 마디 끝 */
      if (phraseEnd && sixteenth && i >= count - 4) {
        notes2 = notes2.filter(function (n) { return n.midi !== HAT && n.midi !== HATO; });
        notes2.push({ midi: 45 + (i - (count - 4)), dur: unit, vel: 92 });
      }
      push(beats, unit, notes2);
    }
    return beats;
  }

  /* --- 첼로 --- */
  function celloBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var tones = chordMidis(ch, 3, [40, 76]);
    if (diff === 'easy') {
      push(beats, len, [{ midi: fit(12 * 2 + ch.root, range), dur: len }]);
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: fit(12 * 2 + ch.root, range), dur: half }]);
      push(beats, half, tones.map(function (m) { return { midi: m, dur: half }; }));
    } else {
      var sub = step / 2;
      var seq = [tones[0], tones[1] != null ? tones[1] : tones[0], tones[2] != null ? tones[2] : tones[0] - 12, tones[1] != null ? tones[1] : tones[0]];
      for (var i = 0; i < nBeats * 2; i++) {
        push(beats, sub, [{ midi: fit(seq[i % seq.length], range), dur: sub }]);
      }
    }
    return beats;
  }

  /* --- 일렉트릭 기타 (파워 코드·리프) --- */
  function eguitarBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var root = fit(12 * 2 + ch.root, [40, 52]);          // 낮은 E·A 줄 근처
    var power = [root, root + 7, root + 12];               // 뿌리·5도·옥타브
    var i, notes;
    if (diff === 'easy') {
      for (i = 0; i < nBeats; i++) {
        var full = i % 2 === 0;
        notes = (full ? power : [root]).map(function (m, k) {
          return { midi: m, dur: step * 0.9, vel: 92 - k * 5 };
        });
        push(beats, step, notes);
      }
    } else if (diff === 'orig') {
      var sub = step / 2;
      for (i = 0; i < nBeats * 2; i++) {
        if (i % 4 === 0) {
          notes = power.map(function (m, k) { return { midi: m, dur: sub * 0.85, vel: 94 - k * 5 }; });
        } else {
          notes = [{ midi: root, dur: sub * 0.55, vel: i % 2 ? 72 : 80 }];
        }
        push(beats, sub, notes);
      }
    } else {
      var sub4 = step / 4;
      for (i = 0; i < nBeats * 4; i++) {
        if (i % 8 === 0) {
          notes = power.map(function (m, k) { return { midi: m, dur: sub4 * 3, vel: 96 - k * 5 }; });
        } else if (i % 4 === 0) {
          notes = power.map(function (m, k) { return { midi: m, dur: sub4 * 2, vel: 88 - k * 5 }; });
        } else {
          notes = [{ midi: root, dur: sub4 * 0.5, vel: 64 }];
        }
        push(beats, sub4, notes);
      }
      /* 마디 머리에 멜로디를 리드 톤으로 한 음 */
      if (mel.length && beats[0]) {
        beats[0].notes.push({ midi: fit(mel[0].midi, range), dur: Math.max(step, mel[0].dur), vel: 88 });
      }
    }
    toTab(beats, S.INSTRUMENTS.eguitar.strings, 21);
    return beats;
  }

  /* --- 비올라 (알토 음역의 두 줄 화음) --- */
  function violaBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var root = fit(12 * 3 + ch.root, [48, 64]);            // C4 근처가 비올라의 가운데
    var fifth = fit(root + 7, range);
    var third = fit(root + (ch.pcs.indexOf((ch.root + 4) % 12) >= 0 ? 4 : 3), range);
    if (diff === 'easy') {
      push(beats, len, [{ midi: root, dur: len, vel: 80 }, { midi: fifth, dur: len, vel: 68 }]);
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: root, dur: half, vel: 82 }, { midi: fifth, dur: half, vel: 70 }]);
      push(beats, half, [{ midi: third, dur: half, vel: 80 }, { midi: fit(root + 12, range), dur: half, vel: 70 }]);
    } else {
      var sub = step / 2;
      var seq = [root, fifth, third, fifth];
      for (var i = 0; i < nBeats * 2; i++) {
        var notes = [{ midi: seq[i % seq.length], dur: sub, vel: i % 2 ? 74 : 84 }];
        if (i === 0) notes.push({ midi: fit(root - 12, range), dur: len, vel: 60 });
        push(beats, sub, notes);
      }
    }
    return beats;
  }

  /* --- 클라리넷 (긴 음 선율 · 숨표를 살렸습니다) --- */
  function clarinetBar(diff, len, step, nBeats, ch, mel, I) {
    if (diff !== 'easy') return melodyBar(diff, len, step, nBeats, ch, mel, I, 'clarinet');
    var beats = [];
    if (!mel.length) {
      var tones = chordMidis(ch, 4, I.range);
      push(beats, len, [{ midi: fit(tones[tones.length - 1], I.range), dur: len, vel: 72 }]);
      return beats;
    }
    /* 반 마디마다 한 음씩 골라 길게 붑니다 */
    var half = len / 2;
    for (var h = 0; h < 2; h++) {
      var from = h * half;
      var pick = null;
      mel.forEach(function (n) { if (pick == null && n.q >= from - 1e-6 && n.q < from + half - 1e-6) pick = n.midi; });
      push(beats, half, [{ midi: fit(pick != null ? pick : mel[0].midi, I.range), dur: half, vel: 80 }]);
    }
    return beats;
  }

  /* --- 트럼펫 (팡파레 · 주선율) --- */
  function trumpetBar(diff, len, step, nBeats, ch, mel, I) {
    if (diff !== 'easy') return melodyBar(diff, len, step, nBeats, ch, mel, I, 'trumpet');
    var beats = [];
    var root = fit(12 * 3 + ch.root, I.range);
    var fifth = fit(root + 7, I.range);
    var oct = fit(root + 12, I.range);
    var seq = [root, fifth, oct, fifth];
    for (var b = 0; b < nBeats; b++) {
      push(beats, step, [{ midi: seq[b % seq.length], dur: step * (b === 0 ? 1.2 : 0.85), vel: b === 0 ? 96 : 84 }]);
    }
    return beats;
  }

  /* --- 스트링 패드 (지속 화음) --- */
  function padBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var low = fit(12 * 2 + ch.root, [43, 60]);
    var mid = chordMidis(ch, 4, [55, 84]);
    if (diff === 'easy') {
      push(beats, len, [{ midi: low, dur: len, vel: 66 }].concat(
        mid.map(function (m) { return { midi: m, dur: len, vel: 56 }; })));
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: low, dur: half, vel: 64 }].concat(
        mid.map(function (m) { return { midi: m, dur: half, vel: 54 }; })));
      /* 뒤 반 마디는 3도를 위로 올린 넓은 화음 */
      var wide = mid.slice();
      if (wide.length > 1) wide[1] = fit(wide[1] + 12, range);
      push(beats, half, [{ midi: fit(low + 7, range), dur: half, vel: 62 }].concat(
        wide.map(function (m) { return { midi: m, dur: half, vel: 52 }; })));
    } else {
      var sub = step / 2;
      var tones = mid.slice();
      tones.push(fit(12 * 4 + ((ch.root + 2) % 12), range));      // 9도
      for (var i = 0; i < nBeats * 2; i++) {
        var notes = tones.map(function (m) { return { midi: m, dur: sub * 1.6, vel: 48 }; });
        if (i % 4 === 0) notes.push({ midi: low, dur: sub * 1.9, vel: 60 });
        push(beats, sub, notes);
      }
    }
    return beats;
  }

  /* --- 파이프 오르간 (드로우바처럼 두텁게 지속) --- */
  function organBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var pedal = fit(12 * 2 + ch.root, [36, 55]);
    var mid = chordMidis(ch, 4, [55, 84]);
    if (diff === 'easy') {
      push(beats, len, [{ midi: pedal, dur: len, vel: 62 }].concat(
        mid.map(function (m) { return { midi: m, dur: len, vel: 58 }; })));
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: pedal, dur: len, vel: 60 }].concat(
        mid.map(function (m) { return { midi: m, dur: half, vel: 56 }; })));
      var wide = mid.slice();
      if (wide.length > 1) wide[1] = fit(wide[1] + 12, range);
      push(beats, half, wide.map(function (m) { return { midi: m, dur: half, vel: 52 }; }));
    } else {
      var sub = step / 2;
      var count = Math.round(len / sub);
      push(beats, 0, []);
      for (var i = 0; i < count; i++) {
        var notes = mid.map(function (m) { return { midi: m, dur: sub * 0.9, vel: i === 0 ? 60 : 48 }; });
        if (i === 0) notes.push({ midi: pedal, dur: len, vel: 62 });
        push(beats, sub, notes);
      }
      beats = beats.filter(function (b) { return b.d > 0; });
    }
    return beats;
  }

  /* --- 하프시코드 (바로크식 부점 아르페지오) --- */
  function harpsiBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var tones = chordMidis(ch, 3, range);
    if (!tones.length) tones = [fit(60, range)];
    var expanded = tones.concat(tones.map(function (m) { return fit(m + 12, range); }));
    if (diff === 'easy') {
      push(beats, len, expanded.slice(0, 3).map(function (m) { return { midi: m, dur: len, vel: 78 }; }));
      return beats;
    }
    var sub = diff === 'rich' ? step / 4 : step / 2;
    var count = Math.round(len / sub);
    /* 상행 → 하행이 반복되는 고전 아르페지오 */
    var seq = expanded.concat(expanded.slice(0, -1).reverse());
    for (var i = 0; i < count; i++) {
      var m2 = seq[i % seq.length];
      /* 부점 느낌: 강박을 조금 길게 */
      var d = (diff === 'rich' && i % 2 === 0) ? sub * 1.35 : sub * 0.92;
      push(beats, sub, [{ midi: m2, dur: d, vel: i % 4 === 0 ? 88 : 72 }]);
    }
    return beats;
  }

  /* --- 하프 (넓은 음역 아르페지오) --- */
  function harpBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var low = chordMidis(ch, 2, [26, 55]);
    var high = chordMidis(ch, 5, [55, 100]);
    var tones = low.concat(chordMidis(ch, 3, [40, 70]), high);
    var uniq = [];
    tones.forEach(function (m) { m = fit(m, range); if (uniq.indexOf(m) < 0) uniq.push(m); });
    uniq.sort(function (a, b) { return a - b; });
    if (!uniq.length) uniq = [fit(60, range)];
    if (diff === 'easy') {
      var pick = [uniq[0]];
      [0.35, 0.65, 1].forEach(function (f2) { pick.push(uniq[Math.min(uniq.length - 1, Math.round(f2 * (uniq.length - 1)))]); });
      push(beats, len, pick.map(function (m, i) { return { midi: m, dur: len, vel: 82 - i * 4 }; }));
      return beats;
    }
    var sub = diff === 'rich' ? step / 4 : step / 2;
    var count = Math.round(len / sub);
    var seq = uniq.concat(uniq.slice().reverse().slice(1));
    for (var i = 0; i < count; i++) {
      push(beats, sub, [{ midi: seq[i % seq.length], dur: sub * 1.4, vel: i % 2 ? 66 : 82 }]);
    }
    return beats;
  }

  /* --- 프렌치 호른 (둥근 내성 화음) --- */
  function hornBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var root = fit(12 * 3 + ch.root, [43, 67]);
    var third = fit(root + (ch.pcs.indexOf((ch.root + 4) % 12) >= 0 ? 4 : 3), range);
    var fifth = fit(root + 7, range);
    if (diff === 'easy') {
      push(beats, len, [{ midi: root, dur: len, vel: 62 }, { midi: fifth, dur: len, vel: 54 }]);
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: root, dur: half, vel: 64 }, { midi: third, dur: half, vel: 56 }]);
      push(beats, half, [{ midi: root + 7 > range[1] ? root : fit(root + 7, range), dur: half, vel: 62 }, { midi: fifth, dur: half, vel: 54 }]);
    } else {
      var tones = [root, third, fifth, fit(root + 12, range)];
      var count = Math.round(len / step);
      for (var i = 0; i < count; i++) {
        var notes = tones.slice(0, 3).map(function (m, k) { return { midi: m, dur: step * 0.95, vel: (i === 0 ? 66 : 56) - k * 3 }; });
        if (i === 0) notes.push({ midi: tones[3], dur: len, vel: 48 });
        push(beats, step, notes);
      }
    }
    return beats;
  }

  /* --- 트롬본 (낮은 금관, 글리산도 느낌) --- */
  function tromboneBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var root = fit(12 * 2 + ch.root, [40, 62]);
    var fifth = fit(root + 7, range);
    var third = fit(root + (ch.pcs.indexOf((ch.root + 4) % 12) >= 0 ? 4 : 3), range);
    if (diff === 'easy') {
      push(beats, len, [{ midi: root, dur: len, vel: 74 }]);
    } else if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: root, dur: half, vel: 80 }]);
      push(beats, half, [{ midi: fifth, dur: half, vel: 74 }]);
    } else {
      var count = Math.round(len / step);
      var seq = [root, root, fifth, third];
      for (var i = 0; i < count; i++) {
        var notes = [{ midi: seq[i % seq.length], dur: step * (i % 2 ? 0.7 : 0.95), vel: i === 0 ? 86 : 76 }];
        /* 다음 마디로 미는 글리산도(슬라이드)를 반음 두 개로 표현 */
        if (i === count - 1) notes.push({ midi: fit(seq[i % seq.length] + 2, range), dur: step * 0.45, vel: 70 });
        push(beats, step, notes);
      }
    }
    return beats;
  }

  /* --- 마림바 (나무 타격의 16분 오스티나토) --- */
  function marimbaBar(diff, len, step, nBeats, ch, mel, range) {
    var beats = [];
    var tones = chordMidis(ch, 4, range);
    if (!tones.length) tones = [fit(60, range)];
    var seq = tones.concat(tones.map(function (m) { return fit(m + 12, range); }));
    if (diff === 'easy') {
      var sub2 = step / 2;
      var n2 = Math.round(len / sub2);
      for (var i2 = 0; i2 < n2; i2++) push(beats, sub2, [{ midi: seq[i2 % seq.length], dur: sub2 * 0.9, vel: i2 % 2 ? 70 : 84 }]);
      return beats;
    }
    var sub = diff === 'rich' ? step / 4 : step / 4;
    var count = Math.round(len / sub);
    var order = [0, 1, 2, 1];
    for (var i = 0; i < count; i++) {
      var midi = seq[order[i % order.length] % seq.length];
      var notes = [{ midi: midi, dur: sub * 0.85, vel: i % 4 === 0 ? 92 : (i % 2 ? 66 : 78) }];
      if (diff === 'rich' && i % 8 === 0 && mel.length) {
        notes.push({ midi: fit(mel[Math.min(mel.length - 1, Math.floor(i / 8))].midi, range), dur: sub * 3.5, vel: 86 });
      }
      push(beats, sub, notes);
    }
    return beats;
  }

  /* --- 팀파니 (강박 타격 · 말림) --- */
  function timpaniBar(diff, len, step, nBeats, ch, mel, range, phraseEnd) {
    var beats = [];
    var root = fit(12 * 1 + ch.root, range);
    var fifth = fit(root + 7, range);
    if (diff === 'easy') {
      for (var b = 0; b < nBeats; b++) {
        push(beats, step, b % 2 === 0 ? [{ midi: root, dur: step * 0.9, vel: 92 }] : []);
      }
      return beats;
    }
    if (diff === 'orig') {
      var half = len / 2;
      push(beats, half, [{ midi: root, dur: half * 0.9, vel: 96 }]);
      push(beats, half, nBeats >= 4 ? [{ midi: fifth, dur: half * 0.5, vel: 88 }, { midi: root, dur: half * 0.4, vel: 80 }]
        : [{ midi: fifth, dur: half * 0.9, vel: 88 }]);
      return beats;
    }
    var sub = step / 2;
    var count = Math.round(len / sub);
    for (var i = 0; i < count; i++) {
      var roll = phraseEnd && i >= count - 4;
      var notes = [];
      if (roll) notes.push({ midi: root, dur: sub * 0.7, vel: 60 + (i - (count - 4)) * 10 });
      else if (i % 4 === 0) notes.push({ midi: root, dur: sub * 0.9, vel: 96 });
      else if (i % 4 === 2) notes.push({ midi: fifth, dur: sub * 0.8, vel: 82 });
      push(beats, sub, notes);
    }
    return beats;
  }

  /* --- 바이올린 · 플루트 (주선율) --- */
  function melodyBar(diff, len, step, nBeats, ch, mel, I, inst) {
    var beats = [];
    if (!mel.length) {
      /* 멜로디가 없는 마디는 화음 위쪽 음으로 채웁니다 */
      var tones = chordMidis(ch, 4, I.range);
      var top = tones[tones.length - 1];
      push(beats, len, [{ midi: fit(top, I.range), dur: len, vel: 76 }]);
      return beats;
    }
    var off = inst === 'flute' ? 12 : 0;
    var q = 0;
    mel.forEach(function (n) {
      var start = n.q;
      if (start > q + 1e-6) { push(beats, start - q, []); q = start; }
      var dur = Math.max(0.125, n.dur);
      var midi = fit(n.midi + off, I.range);
      var notes = [{ midi: midi, dur: dur, vel: 88 }];
      if (diff === 'rich' && dur >= 1) {
        /* 화음의 구성음 중 가까운 음을 한 음 아래에 더합니다 */
        var below = nearestChordTone(ch.pcs, midi - 4);
        if (below != null && below < midi && below >= I.range[0]) notes.push({ midi: below, dur: dur, vel: 66 });
      }
      if (diff === 'easy') {
        /* 쉽게: 반 박 미만은 한 박으로 늘려 단순하게 */
        notes[0].dur = Math.max(dur, 1);
      }
      push(beats, dur, notes);
      q = start + dur;
    });
    if (q < len - 1e-6) push(beats, len - q, []);
    return beats;
  }

  /* 기타·베이스: 줄·프렛 붙이기 */
  function toTab(beats, strings, frets) {
    if (!strings) return;
    beats.forEach(function (b) {
      (b.notes || []).forEach(function (n) {
        var best = -1, bf = 99;
        for (var s = 0; s < strings.length; s++) {
          var f = n.midi - strings[s];
          if (f >= 0 && f <= frets && f < bf) { bf = f; best = s; }
        }
        if (best >= 0) { n.s = best; n.f = bf; }
        else { for (var s2 = 0; s2 < strings.length; s2++) { var f2 = n.midi - strings[s2]; if (f2 >= 0 && f2 <= frets) { n.s = s2; n.f = f2; break; } } }
      });
    });
  }

  /* 여러 악기를 한꺼번에 → 하나의 곡(총보). General MIDI 16채널을 넘지 않습니다. */
  function buildSet(base, list) {
    var max = S.MAX_PARTS_MIDI || 16;
    var use = list.slice();
    var dropped = [];
    if (use.length > max) {
      var drums0 = use.filter(function (x) { return x.inst === 'drums'; })[0];
      use = use.slice(0, max);
      if (drums0 && !use.some(function (x) { return x.inst === 'drums'; })) use[max - 1] = drums0;
      dropped = list.filter(function (x) { return use.indexOf(x) < 0; }).map(function (x) { return x.inst; });
    }
    var parts = use.map(function (item) {
      var p = build(base, item.inst, item.diff);
      p.role = item.role || p.role;
      return p;
    });
    var score = S.emptyScore({
      title: base.score.title, composer: base.score.composer,
      tempo: base.score.tempo, ts: base.ts || base.score.ts, key: base.score.key,
      source: 'arrange'
    });
    score.parts = parts;
    score.meta = { chords: base.chords.slice(), dropped: dropped };
    return S.normalizeGrandStaffParts ? S.normalizeGrandStaffParts(score) : score;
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
        width: opts.width || 900, perRow: opts.perRow || 3, space: 8, showTab: !!opts.showTab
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
    melodyPartOf: melodyPartOf,
    build: build,
    buildSet: buildSet,
    fromOmr: fromOmr,
    omrPages: omrPages,
    pdfBytes: pdfBytes,
    fit: fit
  };
})(window);
