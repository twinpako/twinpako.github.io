/* ==========================================================================
   악보 서재 — 악보 데이터(모델)와 파일 해석
   --------------------------------------------------------------------------
   하나의 모델로 Guitar Pro·MusicXML·MIDI·사진(OMR)·편곡 결과를 모두 다룹니다.

     곡(Score) = {
       title, composer, tempo, ts:[4,4], key, source,
       parts: [ 파트(Part) ]
     }
     파트(Part) = {
       id, name, inst, role, clef:'treble'|'bass'|'grand'|'perc', staves?:1|2,
       strings:[midi,...]|null, capo,
       measures: [ 마디 ]
     }
     마디 = { ts:[n,d], beats:[ 박 ] }
     박   = { d:4분음표 기준 길이, rest:bool, chord:'C', notes:[ 음 ] }
     음   = { midi, dur, vel, staff?:1|2, s?(줄), f?(프렛), e?(주법) }

   피아노처럼 두 줄이 한 세트인 악기는 높은음자리(staff 1)와
   낮은음자리(staff 2)를 별도 파트로 두지 않고 하나의 grand 파트로 묶습니다.
   두 줄의 음은 같은 마디·같은 박자 위치를 공유하므로 동시에 울립니다.

   바깥으로 내보내는 것: window.Score
     SCORE.INSTRUMENTS            악기 목록(피아노·기타·바이올린·플루트·첼로·베이스·드럼)
     SCORE.fromSong(song)         TabParse/저장소의 곡 → 모델
     SCORE.fromMusicXML(text)     MusicXML(.xml/.musicxml/.mxl) → 모델
     SCORE.fromMidi(buffer)       표준 미디(.mid/.midi/.kar) → 모델
     SCORE.parseFile(buffer,name) 업로드용: 확장자에 맞춰 저장소 곡 모양으로
     SCORE.emptyScore(opts)       빈 곡
     SCORE.partEvents(part)       음표를 시간(4분음표) 순서로 편 목록
     SCORE.measureStarts(score)   마디 시작 위치
     SCORE.chordsFor(part)        마디별 코드 이름
     SCORE.transpose(score, n)    조옮김한 새 곡
     SCORE.toMidi(score, opts)    미디 파일 바이트
     SCORE.toMusicXML(score)      MusicXML 문자열
     SCORE.stats(score)           검증용 요약
   ========================================================================== */
(function (global) {
  'use strict';

  var DIA = [0, 2, 4, 5, 7, 9, 11];
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  /* 표시 이름 → 줄임표기
     program 은 미디 프로그램 번호(0부터)입니다. */
  var INSTRUMENTS = {
    /* 건반 (4) */
    piano:   { id: 'piano',   name: '그랜드 피아노',  short: 'Pno.', clef: 'grand',  family: 'piano',   group: 'keys',     program: 0,  range: [21, 108] },
    ep:      { id: 'ep',      name: '일렉트릭 피아노', short: 'E.Pno.', clef: 'grand', family: 'piano',  group: 'keys',     program: 4,  range: [28, 100] },
    harpsi:  { id: 'harpsi',  name: '하프시코드',    short: 'Hps.', clef: 'grand',  family: 'piano',   group: 'keys',     program: 6,  range: [36, 96] },
    organ:   { id: 'organ',   name: '파이프 오르간', short: 'Org.', clef: 'grand',  family: 'piano',   group: 'keys',     program: 19, range: [36, 96] },
    /* 기타·발현 (6) */
    cguitar: { id: 'cguitar', name: '클래식 기타',   short: 'C.Gtr.', clef: 'treble', family: 'guitar',  group: 'guitar',   program: 24, range: [40, 88],
               strings: [64, 59, 55, 50, 45, 40], frets: 19 },
    guitar:  { id: 'guitar',  name: '어쿠스틱 기타', short: 'A.Gtr.', clef: 'treble', family: 'guitar',  group: 'guitar',   program: 25, range: [40, 88],
               strings: [64, 59, 55, 50, 45, 40], frets: 19 },
    eguitar: { id: 'eguitar', name: '일렉트릭 기타', short: 'E.Gtr.', clef: 'treble', family: 'guitar',  group: 'guitar',   program: 27, range: [40, 88],
               strings: [64, 59, 55, 50, 45, 40], frets: 21 },
    bass:    { id: 'bass',    name: '베이스 기타',   short: 'E.Bass', clef: 'bass',  family: 'bass',    group: 'guitar',   program: 33, range: [28, 67],
               strings: [43, 38, 33, 28], frets: 17 },
    ukulele: { id: 'ukulele', name: '우쿨렐레',      short: 'Uke.',  clef: 'treble', family: 'guitar',  group: 'guitar',   program: 24, range: [55, 84],
               strings: [69, 64, 60, 55], frets: 15 },
    harp:    { id: 'harp',    name: '콘서트 하프',   short: 'Hp.',   clef: 'grand',  family: 'guitar',  group: 'guitar',   program: 46, range: [26, 100] },
    /* 현악 (5) */
    violin:  { id: 'violin',  name: '바이올린',      short: 'Vln.', clef: 'treble', family: 'strings', group: 'strings',  program: 40, range: [55, 100] },
    viola:   { id: 'viola',   name: '비올라',        short: 'Vla.', clef: 'alto',   family: 'strings', group: 'strings',  program: 41, range: [48, 88] },
    cello:   { id: 'cello',   name: '첼로',          short: 'Vc.',  clef: 'bass',   family: 'strings', group: 'strings',  program: 42, range: [36, 76] },
    contrabass:{ id: 'contrabass', name: '콘트라베이스', short: 'C.B.', clef: 'bass', family: 'strings', group: 'strings', program: 43, range: [28, 57] },
    pad:     { id: 'pad',     name: '스트링 앙상블', short: 'Str.', clef: 'treble', family: 'strings',group: 'strings',  program: 48, range: [43, 84] },
    /* 목관 (11) */
    piccolo: { id: 'piccolo', name: '피콜로',        short: 'Picc.', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 72, range: [74, 108] },
    flute:   { id: 'flute',   name: '플루트',        short: 'Fl.',  clef: 'treble', family: 'woodwind', group: 'woodwind', program: 73, range: [60, 96] },
    oboe:    { id: 'oboe',    name: '오보에',        short: 'Ob.',  clef: 'treble', family: 'woodwind', group: 'woodwind', program: 68, range: [58, 91] },
    ehorn:   { id: 'ehorn',   name: '잉글리시 호른', short: 'E.Hn.', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 69, range: [52, 84] },
    clarinet:{ id: 'clarinet', name: 'Bb 클라리넷',  short: 'Cl.',  clef: 'treble', family: 'woodwind', group: 'woodwind', program: 71, range: [50, 91] },
    bclarinet:{ id: 'bclarinet', name: '베이스 클라리넷', short: 'B.Cl.', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 71, range: [38, 79] },
    bassoon: { id: 'bassoon', name: '바순',          short: 'Bsn.', clef: 'bass',   family: 'woodwind', group: 'woodwind', program: 70, range: [34, 75] },
    ssax:    { id: 'ssax',    name: '소프라노 색소폰', short: 'S.Sax', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 64, range: [56, 88] },
    asax:    { id: 'asax',    name: '알토 색소폰',   short: 'A.Sax', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 65, range: [49, 84] },
    tsax:    { id: 'tsax',    name: '테너 색소폰',   short: 'T.Sax', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 66, range: [44, 79] },
    bsax:    { id: 'bsax',    name: '바리톤 색소폰', short: 'B.Sax', clef: 'treble', family: 'woodwind', group: 'woodwind', program: 67, range: [36, 67] },
    /* 금관 (5) */
    horn:    { id: 'horn',    name: '프렌치 호른',   short: 'Hn.',  clef: 'treble', family: 'brass',   group: 'brass',    program: 60, range: [40, 77] },
    trumpet: { id: 'trumpet', name: 'Bb 트럼펫',     short: 'Tpt.', clef: 'treble', family: 'brass',   group: 'brass',    program: 56, range: [55, 84] },
    trombone:{ id: 'trombone', name: '트롬본',       short: 'Trb.', clef: 'bass',   family: 'brass',   group: 'brass',    program: 57, range: [40, 72] },
    euphonium:{ id: 'euphonium', name: '유포니움',   short: 'Euph.', clef: 'bass',   family: 'brass',   group: 'brass',    program: 58, range: [40, 72] },
    tuba:    { id: 'tuba',    name: '튜바',          short: 'Tba.', clef: 'bass',   family: 'brass',   group: 'brass',    program: 58, range: [28, 60] },
    /* 리드·타악 (5) */
    accordion:{ id: 'accordion', name: '아코디언',   short: 'Acc.', clef: 'treble', family: 'reed',    group: 'reedperc', program: 21, range: [45, 84] },
    harmonica:{ id: 'harmonica', name: '하모니카',   short: 'Hrm.', clef: 'treble', family: 'reed',    group: 'reedperc', program: 22, range: [60, 96] },
    marimba: { id: 'marimba', name: '마림바',        short: 'Mar.', clef: 'treble', family: 'mallet',  group: 'reedperc', program: 12, range: [45, 96] },
    timpani: { id: 'timpani', name: '팀파니',        short: 'Timp.', clef: 'bass',  family: 'mallet',  group: 'reedperc', program: 47, range: [36, 57] },
    drums:   { id: 'drums',   name: '드럼·퍼커션',   short: 'Drs.', clef: 'perc',   family: 'drums',   group: 'reedperc', program: 0,  range: [35, 81] }
  };

  /* 36악기 순서 — 화면·편곡·내보내기가 같은 순서를 씁니다(악기군별).
     합주·재생은 최대 32파트(MAX_PARTS)까지 그대로. General MIDI 16채널 제한은
     MIDI 파일 내보내기에만 적용되어 같은 프로그램·악기군끼리 채널을 공유합니다. */
  var INSTRUMENT_ORDER = ['piano', 'ep', 'harpsi', 'organ',
    'cguitar', 'guitar', 'eguitar', 'bass', 'ukulele', 'harp',
    'violin', 'viola', 'cello', 'contrabass', 'pad',
    'piccolo', 'flute', 'oboe', 'ehorn', 'clarinet', 'bclarinet', 'bassoon', 'ssax', 'asax', 'tsax', 'bsax',
    'horn', 'trumpet', 'trombone', 'euphonium', 'tuba',
    'accordion', 'harmonica', 'marimba', 'timpani', 'drums'];

  /* 악기군 필터 칩 — 편곡 화면이 이 순서로 36악기를 걸러 보여 줍니다 */
  var INSTRUMENT_GROUPS = [
    { id: 'all', name: '전체' }, { id: 'keys', name: '건반' },
    { id: 'guitar', name: '기타·발현' }, { id: 'strings', name: '현악' },
    { id: 'woodwind', name: '목관' }, { id: 'brass', name: '금관' },
    { id: 'reedperc', name: '리드·타악' }
  ];

  /* 예전 1.7.6 이하의 단일 '색소폰' id → 알토 색소폰(기본값) */
  var INST_ALIAS = { sax: 'asax' };

  /* 편곡 총보 파트 상한 — 재생 자체는 파트 수 제한이 없습니다.
     (MIDI 내보내기만 General MIDI 16채널로 접힙니다) */
  var MAX_PARTS = 32;
  var GM_MELODIC_CH = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];  // 9는 드럼
  var GM_DRUM_CH = 9;                                                       // 규격상 10번 채널

  function instOf(id) { return INSTRUMENTS[id] || INSTRUMENTS[INST_ALIAS[id]] || INSTRUMENTS.piano; }
  function midiName(m, flat) {
    m = Math.round(m);
    var pc = ((m % 12) + 12) % 12, oct = Math.floor(m / 12) - 1;
    return (flat ? FLAT : SHARP)[pc] + oct;
  }
  function pcOf(m) { return ((Math.round(m) % 12) + 12) % 12; }
  /* 오선 위 세로 위치(온음 단위) — C4 = 0, D4 = 1 … */
  function diatonic(m) {
    m = Math.round(m);
    var oct = Math.floor(m / 12) - 1;
    return oct * 7 + DIA.indexOf(pcOf(m));
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function flattenTs(ts) { return ts && ts[0] && ts[1] ? [ts[0], ts[1]] : [4, 4]; }
  function chordFromText(text) {
    var m = /^\s*([A-G](?:#|b)?(?:maj7|m7b5|m7|maj|m|dim7|dim|aug|sus[24]|add9|7|6|5)?(?:\/[A-G](?:#|b)?)?)\b/.exec(String(text || ''));
    return m ? m[1] : '';
  }
  function measureLen(ts) { ts = flattenTs(ts); return ts[0] * 4 / ts[1]; }

  /* ------------------------------------------------------------------ 곡 틀 */

  function emptyMeasure(ts) {
    return { ts: flattenTs(ts), beats: [{ d: measureLen(ts), rest: true, notes: [] }] };
  }

  function emptyScore(opts) {
    opts = opts || {};
    return {
      title: opts.title || '이름 없는 곡',
      composer: opts.composer || '',
      tempo: opts.tempo || 88,
      ts: flattenTs(opts.ts),
      key: opts.key || 0,
      source: opts.source || '',
      parts: []
    };
  }

  /* ------------------------------------------------------- TabParse 곡 → 모델 */

  /* 저장소·TabParse 가 주는 곡 모양
       { title, tempo, tracks:[ { name, strings, drum, measures:[ { ts, beats:[ { d, rest, notes:[{s,f,e}] } ] } ] } ] } */
  function fromSong(song, opts) {
    opts = opts || {};
    song = song || {};
    var score = emptyScore({
      title: opts.title || song.title || '이름 없는 곡',
      composer: opts.composer || song.artist || '',
      tempo: song.tempo || 88,
      ts: (song.tracks && song.tracks[0] && song.tracks[0].measures &&
         song.tracks[0].measures[0] && song.tracks[0].measures[0].ts) || [4, 4],
      source: opts.source || song.source || 'tab'
    });
    (song.tracks || []).forEach(function (t, ti) {
      var strings = (t.strings || []).slice();
      var drum = !!t.drum || /드럼|drum/i.test(t.name || '');
      var inst = drum ? 'drums' : (INSTRUMENTS[t.instrument] ? t.instrument : guessInst(t, strings));
      var part = {
        id: t.id || ('p' + (ti + 1)),
        name: t.name || (drum ? '드럼' : instOf(inst).name),
        inst: inst,
        saxType: null,
        role: t.role || (ti === 0 ? 'melody' : 'accompaniment'),
        clef: t.clef || instOf(inst).clef,
        staves: t.staves || (t.clef === 'grand' ? 2 : 1),
        /* 피아노 트랙도 s/f 음을 midi로 바꾸는 동안은 튜닝이 필요합니다.
           strings가 비어 있으면 음이 통째로 버려져 한쪽 손이 안 울립니다. */
        strings: strings.length ? strings : (instOf(inst).strings || [64, 59, 55, 50, 45, 40]),
        capo: t.capo || 0,
        sourceGroup: t.sourceGroup || null,
        channel: t.channel != null ? t.channel : null,
        measures: []
      };
      (t.measures || []).forEach(function (m) {
        var ts = flattenTs(m.ts);
        var beats = [];
        (m.beats || []).forEach(function (b) {
          var notes = [];
          (b.notes || []).forEach(function (n) {
            var midi = null;
            if (typeof n.midi === 'number') midi = n.midi;
            else if (typeof n.s === 'number' && part.strings && part.strings[n.s] != null) midi = part.strings[n.s] + (n.f || 0);
            if (midi == null) return;
            notes.push({
              midi: midi, dur: n.dur || b.d || 1, vel: n.vel || 90,
              staff: (typeof n.staff === 'number' && n.staff >= 1) ? n.staff : null,
              voice: n.voice || null,
              s: (typeof n.s === 'number' ? n.s : null),
              f: (typeof n.f === 'number' ? n.f : null),
              e: n.e || '', ar: n.ar || ''
            });
          });
          beats.push({ d: b.d || 1, rest: !notes.length, notes: notes, chord: b.chord || chordFromText(b.text), text: b.text || '', strum: b.strum || '' });
        });
        if (!beats.length) beats = emptyMeasure(ts).beats;
        part.measures.push({ ts: ts, beats: beats });
      });
      if (part.measures.length) score.parts.push(part);
    });
    if (!score.parts.length) score.parts.push(blankPart('piano'));
    return normalizeGrandStaffParts(score);
  }

  /* 색소폰 종류 — 소프라노 Bb(-2)·알토 Eb(-9)·테너 Bb(-14)·바리톤 Eb(-21).
     파트 이름에 종류가 있으면 그 종류의 이조와 음원으로 연주합니다. */
  function saxTypeOf(name) {
    var nm = String(name || '');
    if (/소프라노|soprano/i.test(nm)) return 'soprano';
    if (/바리톤|baritone|bari\b/i.test(nm)) return 'baritone';
    if (/테너|tenor/i.test(nm)) return 'tenor';
    if (/알토|alto/i.test(nm)) return 'alto';
    return null;
  }

  function guessInst(t, strings) {
    if (t.drum) return 'drums';
    return instFromName((t.name || '') + ' ' + (t.instrument || ''), strings);
  }

  /* 이름·줄 수로 악기를 짖작합니다 (탭·MusicXML 공통) */
  function instFromName(nm, strings, clef) {
    nm = String(nm || '');
    if (/드럼|drum|percussion|타악/i.test(nm)) return 'drums';
    if (/팀파니|timpani/i.test(nm)) return 'timpani';
    if (/마림바|실로폰|marimba|xylophone|비브라폰/i.test(nm)) return 'marimba';
    if (/피콜로|piccolo/i.test(nm)) return 'piccolo';
    if (/잉글리시\s*호른|english\s*horn/i.test(nm)) return 'ehorn';
    if (/베이스\s*클라리넷|bass\s*clarinet/i.test(nm)) return 'bclarinet';
    if (/바순|bassoon|파곳/i.test(nm)) return 'bassoon';
    if (/소프라노\s*색소폰|soprano\s*sax/i.test(nm)) return 'ssax';
    if (/테너\s*색소폰|tenor\s*sax/i.test(nm)) return 'tsax';
    if (/바리톤\s*색소폰|baritone\s*sax|bari\s*sax/i.test(nm)) return 'bsax';
    if (/색소폰|sax/i.test(nm)) return 'asax';
    if (/유포니움|euphonium/i.test(nm)) return 'euphonium';
    if (/튜바|tuba/i.test(nm)) return 'tuba';
    if (/트롬본|trombone/i.test(nm)) return 'trombone';
    if (/호른|horn/i.test(nm)) return 'horn';
    if (/오보에|oboe/i.test(nm)) return 'oboe';
    if (/하프시|harpsichord/i.test(nm)) return 'harpsi';
    if (/오르간|organ|교회|church/i.test(nm)) return 'organ';
    if (/아코디언|accordion/i.test(nm)) return 'accordion';
    if (/하모니카|harmonica/i.test(nm)) return 'harmonica';
    if (/일렉\.?\s*피아노|electric piano|e\.?piano|EP/i.test(nm)) return 'ep';
    if (/콘트라|contrabass|더블\s*베이스|double\s*bass/i.test(nm)) return 'contrabass';
    if (/우쿨렐레|ukulele/i.test(nm)) return 'ukulele';
    if (/클래식\s*기타|classical\s*guitar|나일론|nylon/i.test(nm)) return 'cguitar';
    if (/하프|harp/i.test(nm)) return 'harp';
    if (/일렉|이렉|electric/i.test(nm)) return 'eguitar';
    if (/비올라|viola/i.test(nm)) return 'viola';
    if (/첼로|cello/i.test(nm)) return 'cello';
    if (/베이스|bass/i.test(nm)) return 'bass';
    if (/바이올린|violin/i.test(nm)) return 'violin';
    if (/클라리넷|clarinet/i.test(nm)) return 'clarinet';
    if (/트럼펫|trumpet|브라스|brass/i.test(nm)) return 'trumpet';
    if (/패드|pad|신스|synth|스트링|strings/i.test(nm)) return 'pad';
    if (/플루트|flute/i.test(nm)) return 'flute';
    if (/기타|guitar/i.test(nm)) return 'guitar';
    if (/피아노|piano|키보드|keyboard/i.test(nm)) return 'piano';
    if (strings && strings.length === 4) return 'bass';
    if (strings && strings.length) return 'guitar';
    if (clef === 'bass') return 'cello';
    return 'piano';
  }

  function blankPart(inst, opts) {
    opts = opts || {};
    var I = instOf(inst);
    return {
      id: opts.id || ('p' + Math.random().toString(36).slice(2, 7)),
      name: opts.name || I.name,
      inst: inst,
      saxType: null,
      role: opts.role || 'melody',
      clef: I.clef,
      staves: I.clef === 'grand' ? 2 : 1,
      strings: I.strings ? I.strings.slice() : null,
      capo: 0,
      measures: []
    };
  }

  /* ------------------------------------------------ 피아노 두 줄 한 세트 */

  function isGrandInst(inst) {
    return ['piano', 'ep', 'organ', 'harpsi', 'harp'].indexOf(inst) >= 0;
  }

  function partPitchStats(part) {
    var notes = [];
    (part.measures || []).forEach(function (m) {
      /* 두 줄/두 성부가 한 마디 안에서 차례로 이어 붙어 있으면(합계가 마디 길이 초과)
         줄·성부별 타임라인을 마디 시작점에 겹쳐 양손이 동시에 울리게 복구합니다. */
      var total = (m.beats || []).reduce(function (acc, b) { return acc + (b.d || 0); }, 0);
      if (total > measureLen(m.ts) + 0.01) {
        var layers = {};
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            var key = n.staff === 2 ? 's2' : n.staff === 1 ? 's1' : (n.voice ? 'v' + n.voice : 's1');
            (layers[key] = layers[key] || []).push({ b: b, n: n });
          });
        });
        var keys = Object.keys(layers);
        if (keys.length >= 2) {
          var evs = [];
          keys.forEach(function (key) {
            var q = 0, lastBeat = null;
            layers[key].forEach(function (it) {
              if (it.b !== lastBeat) { if (lastBeat) q += lastBeat.d || 0; lastBeat = it.b; }
              evs.push({ start: q, dur: Math.max(0.0625, it.n.dur || it.b.d || 1), midi: it.n.midi,
                vel: it.n.vel || 88, staff: key === 's2' ? 2 : 1, voice: it.n.voice || (key === 's2' ? 2 : 1),
                s: it.n.s, f: it.n.f, e: it.n.e || '', ar: it.n.ar || '' });
            });
          });
          m.beats = makeMeasure(m.ts, evs).beats;
        }
      }
      (m.beats || []).forEach(function (b) {
        (b.notes || []).forEach(function (n) { if (typeof n.midi === 'number') notes.push(n); });
      });
    });
    var midis = notes.map(function (n) { return n.midi; }).sort(function (a, b) { return a - b; });
    var below = midis.filter(function (m) { return m < 60; }).length;
    var above = midis.filter(function (m) { return m >= 60; }).length;
    return {
      notes: notes,
      count: midis.length,
      median: midis.length ? midis[Math.floor(midis.length / 2)] : 60,
      belowShare: midis.length ? below / midis.length : 0,
      aboveShare: midis.length ? above / midis.length : 0,
      hasStaff1: notes.some(function (n) { return n.staff === 1; }),
      hasStaff2: notes.some(function (n) { return n.staff === 2; })
    };
  }

  function explicitHand(part) {
    var nm = String(part.name || '');
    if (/lower|left\s*hand|bass\s*staff|staff\s*2|\bLH\b|낮은음자리|왼손|하단|아래쪽/i.test(nm)) return 2;
    if (/upper|right\s*hand|treble\s*staff|staff\s*1|\bRH\b|높은음자리|오른손|상단|위쪽/i.test(nm)) return 1;
    return 0;
  }

  function handHint(part) {
    var hand = explicitHand(part);
    if (hand) return hand;
    var st = partPitchStats(part);
    if (part.staves >= 2 || (st.hasStaff1 && st.hasStaff2)) return 0;
    if (st.hasStaff2 && !st.hasStaff1) return 2;
    if (part.clef === 'grand' && st.belowShare >= 0.18 && st.aboveShare >= 0.18) return 0;
    if (part.clef === 'bass') return 2;
    if (st.hasStaff1 && !st.hasStaff2) return 1;
    if (part.clef === 'treble') return 1;
    if (st.median >= 62) return 1;
    if (st.median <= 55) return 2;
    return 0;
  }

  function grandNameKey(name) {
    return String(name || '').toLowerCase()
      .replace(/upper|lower|right\s*hand|left\s*hand|treble|bass|staff|grand|piano|keyboard/g, '')
      .replace(/높은음자리|낮은음자리|오른손|왼손|피아노|건반|상단|하단|위쪽|아래쪽/g, '')
      .replace(/\b(rh|lh)\b/g, '')
      .replace(/^(part|track|파트|트랙)\s*\d+$/, '')
      .replace(/[^a-z0-9가-힣]+/g, '');
  }

  function cleanGrandName(name, inst) {
    var nm = String(name || '')
      .replace(/[,(\[]?\s*(upper|lower|right\s*hand|left\s*hand|treble\s*staff|bass\s*staff|staff\s*[12]|RH|LH)\s*[)\]]?/ig, '')
      .replace(/[,(\[]?\s*(높은음자리|낮은음자리|오른손|왼손|상단|하단)\s*[)\]]?/g, '')
      .replace(/\s+/g, ' ').replace(/[\s,·-]+$/, '').trim();
    if (!nm || /^(파트|트랙|part|track)\s*\d+$/i.test(nm)) return instOf(inst).name;
    return nm;
  }

  function canMergeGrandParts(a, b, totalParts) {
    if (!a || !b || a.inst === 'drums' || b.inst === 'drums') return false;
    var complementary = (a.clef === 'treble' && b.clef === 'bass') || (a.clef === 'bass' && b.clef === 'treble');
    var explicitOther = /violin|viola|cello|flute|clarinet|trumpet|sax|oboe|horn|trombone|바이올린|비올라|첼로|플루트|클라리넷|트럼펫|색소폰|오보에|호른|트롬본/i.test(String(a.name || '') + ' / ' + String(b.name || ''));
    /* MusicXML 두 파트 피아노는 아래 줄이 첼로/베이스로 잘못 분류되기도 합니다.
       높은음자리+낮은음자리 조합이면 한 피아노로 묶습니다(명시적 다른 악기 이름 제외). */
    if (!(isGrandInst(a.inst) && isGrandInst(b.inst)) &&
        !(complementary && (isGrandInst(a.inst) || isGrandInst(b.inst)) && !explicitOther)) return false;
    var as = partPitchStats(a), bs = partPitchStats(b);
    if (a.staves >= 2 || b.staves >= 2) return false;
    if ((as.hasStaff1 && as.hasStaff2) || (bs.hasStaff1 && bs.hasStaff2)) return false;
    if (a.clef === 'grand' && as.belowShare >= 0.18 && as.aboveShare >= 0.18) return false;
    if (b.clef === 'grand' && bs.belowShare >= 0.18 && bs.aboveShare >= 0.18) return false;

    var names = String(a.name || '') + ' / ' + String(b.name || '');
    if (!explicitHand(a) && !explicitHand(b) &&
        /(primo|secondo|piano\s*[12]|피아노\s*[12])/i.test(names)) return false;

    var ha = handHint(a), hb = handHint(b);
    if (!ha || !hb || ha === hb) return false;
    if (Math.abs(as.median - bs.median) < 5 && !(explicitHand(a) && explicitHand(b))) return false;

    if (a.sourceGroup && a.sourceGroup === b.sourceGroup) return true;
    var ka = grandNameKey(a.name), kb = grandNameKey(b.name);
    if (a.inst !== b.inst && !complementary && !(explicitHand(a) && explicitHand(b)) && !(ka && ka === kb)) return false;
    if (!ka || !kb || ka === kb) return true;
    if (explicitHand(a) && explicitHand(b)) return true;
    return totalParts === 2 && ka === kb;
  }

  function measureNoteEvents(part, mi, staff) {
    var m = (part.measures || [])[mi];
    if (!m) return [];
    var out = [], q = 0;
    (m.beats || []).forEach(function (b) {
      (b.notes || []).forEach(function (n) {
        out.push({
          start: q,
          dur: Math.max(0.0625, n.dur || b.d || 1),
          midi: n.midi,
          vel: n.vel || 88,
          staff: (n.staff === 1 || n.staff === 2) ? n.staff : staff,
          voice: n.voice || staff,
          s: n.s, f: n.f, e: n.e || '', ar: n.ar || ''
        });
      });
      q += b.d || 0;
    });
    return out;
  }

  function mergeGrandParts(a, b, score) {
    var upper = handHint(a) === 1 ? a : b;
    var lower = upper === a ? b : a;
    var inst = upper.inst === lower.inst ? upper.inst :
      (upper.inst === 'piano' || lower.inst === 'piano' ? 'piano' : upper.inst);
    var nbars = Math.max((upper.measures || []).length, (lower.measures || []).length);
    var measures = [];
    for (var mi = 0; mi < nbars; mi++) {
      var um = (upper.measures || [])[mi], lm = (lower.measures || [])[mi];
      var ts = (um && um.ts) || (lm && lm.ts) || (score && score.ts) || [4, 4];
      /* 두 줄의 음을 같은 마디 시작점 기준으로 합칩니다.
         같은 start의 오른손 본음과 왼손 화음은 한 박에 함께 들어갑니다. */
      var upperNotes = measureNoteEvents(upper, mi, 1);
      var lowerNotes = measureNoteEvents(lower, mi, 2);
      upperNotes.forEach(function (n) { n.staff = 1; });
      lowerNotes.forEach(function (n) { n.staff = 2; });
      var notes = upperNotes.concat(lowerNotes);
      measures.push(makeMeasure(ts, notes));
    }
    return {
      id: upper.id || lower.id,
      name: cleanGrandName(upper.name || lower.name, inst),
      inst: inst,
      role: upper.role || lower.role || 'accompaniment',
      clef: 'grand',
      staves: 2,
      strings: null,
      capo: 0,
      sourceGroup: upper.sourceGroup || lower.sourceGroup || null,
      channels: [upper.channel, lower.channel].filter(function (x) { return x != null; }),
      measures: measures
    };
  }

  function annotateGrandPart(part) {
    if (!isGrandInst(part.inst) && part.staves < 2) return part;
    part.clef = 'grand';
    part.staves = 2;
    part.strings = null;
    (part.measures || []).forEach(function (m) {
      /* 두 줄/두 성부가 한 마디 안에서 차례로 이어 붙어 있으면(합계가 마디 길이 초과)
         줄·성부별 타임라인을 마디 시작점에 겹쳐 양손이 동시에 울리게 복구합니다. */
      var total = (m.beats || []).reduce(function (acc, b) { return acc + (b.d || 0); }, 0);
      if (total > measureLen(m.ts) + 0.01) {
        var layers = {};
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            var key = n.staff === 2 ? 's2' : n.staff === 1 ? 's1' : (n.voice ? 'v' + n.voice : 's1');
            (layers[key] = layers[key] || []).push({ b: b, n: n });
          });
        });
        var keys = Object.keys(layers);
        if (keys.length >= 2) {
          var evs = [];
          keys.forEach(function (key) {
            var q = 0, lastBeat = null;
            layers[key].forEach(function (it) {
              if (it.b !== lastBeat) { if (lastBeat) q += lastBeat.d || 0; lastBeat = it.b; }
              evs.push({ start: q, dur: Math.max(0.0625, it.n.dur || it.b.d || 1), midi: it.n.midi,
                vel: it.n.vel || 88, staff: key === 's2' ? 2 : 1, voice: it.n.voice || (key === 's2' ? 2 : 1),
                s: it.n.s, f: it.n.f, e: it.n.e || '', ar: it.n.ar || '' });
            });
          });
          m.beats = makeMeasure(m.ts, evs).beats;
        }
      }
      (m.beats || []).forEach(function (b) {
        (b.notes || []).forEach(function (n) {
          if (n.staff !== 1 && n.staff !== 2) n.staff = diatonic(n.midi) >= 28 ? 1 : 2;
        });
      });
    });
    return part;
  }

  /* 가져온 악보에서 갈라진 피아노 오른손·왼손 파트를 한 세트로 정규화합니다.
     이미 한 파트인 피아노도 grand/staff 정보를 채워 표시와 재생이 같은 구조를 씁니다. */
  function normalizeGrandStaffParts(score) {
    if (!score || !Array.isArray(score.parts)) return score;
    score.parts.forEach(function (p) {
      var st = partPitchStats(p);
      if (p.staves >= 2 || (st.hasStaff1 && st.hasStaff2) ||
          (p.clef === 'grand' && st.belowShare >= 0.18 && st.aboveShare >= 0.18)) {
        annotateGrandPart(p);
      }
    });
    for (var i = 0; i + 1 < score.parts.length; i++) {
      if (canMergeGrandParts(score.parts[i], score.parts[i + 1], score.parts.length)) {
        score.parts.splice(i, 2, mergeGrandParts(score.parts[i], score.parts[i + 1], score));
        i = Math.max(-1, i - 2);
      }
    }
    /* 오른손·왼손 사이에 다른 파트가 끼어 있어도 같은 출처/이름이면 묶습니다. */
    var mergedAny = true;
    while (mergedAny) {
      mergedAny = false;
      outer: for (var a2 = 0; a2 < score.parts.length; a2++) {
        for (var b2 = a2 + 2; b2 < score.parts.length; b2++) {
          var pa = score.parts[a2], pb = score.parts[b2];
          var sameGroup = pa.sourceGroup && pa.sourceGroup === pb.sourceGroup;
          var ka2 = grandNameKey(pa.name), kb2 = grandNameKey(pb.name);
          if ((sameGroup || (explicitHand(pa) && explicitHand(pb)) || (ka2 && ka2 === kb2)) &&
              canMergeGrandParts(pa, pb, score.parts.length)) {
            var merged = mergeGrandParts(pa, pb, score);
            score.parts.splice(b2, 1);
            score.parts.splice(a2, 1, merged);
            mergedAny = true;
            break outer;
          }
        }
      }
    }
    score.parts.forEach(function (p) {
      if (isGrandInst(p.inst)) annotateGrandPart(p);
    });
    return score;
  }

  /* ------------------------------------------------------------ MusicXML */

  function fromMusicXML(text, name) {
    var doc;
    try { doc = new DOMParser().parseFromString(text, 'application/xml'); }
    catch (e) { throw new Error('MusicXML 을 읽지 못했습니다'); }
    if (!doc || !doc.documentElement) throw new Error('MusicXML 모양이 아닙니다');
    if (doc.querySelector('parsererror')) throw new Error('MusicXML 안에 잘못된 부분이 있습니다');
    var rootName = (doc.documentElement.nodeName || '').toLowerCase();
    if (rootName.indexOf('score') < 0) throw new Error('MusicXML 악보(score-partwise)가 아닙니다');

    var title = textOf(doc, 'work > work-title') || textOf(doc, 'movement-title') || (name || '').replace(/\.[^.]+$/, '');
    var composers = Array.prototype.map.call(doc.querySelectorAll('identification creator'), function (c) {
      return (c.getAttribute('type') === 'composer' ? c.textContent.trim() : '');
    }).filter(Boolean);
    var composer = composers[0] || '';
    var partNames = {}, partInstruments = {};
    Array.prototype.forEach.call(doc.querySelectorAll('part-list score-part'), function (sp) {
      var id = sp.getAttribute('id');
      partNames[id] = textOf(sp, 'part-name') || '';
      partInstruments[id] = textOf(sp, 'instrument-name') ||
        textOf(sp, 'midi-instrument midi-name') || textOf(sp, 'score-instrument instrument-name') || '';
    });

    var score = emptyScore({ title: title, composer: composer, ts: [4, 4], tempo: 0, source: 'xml' });
    var tempo = 0, firstTs = [4, 4], key = 0;

    Array.prototype.forEach.call(doc.querySelectorAll('part'), function (pEl, pi) {
      var pid = pEl.getAttribute('id');
      var part = {
        id: 'p' + (pi + 1), name: partNames[pid] || ('파트 ' + (pi + 1)),
        inst: 'piano', role: pi === 0 ? 'melody' : 'accompaniment', clef: 'treble', staves: 1,
        strings: null, capo: 0, measures: []
      };
      var div = 1, ts = firstTs, clefSign = 'G', clefSigns = {}, staffCount = 1;
      var lastStart = 0, cursor = 0;
      var partQ = 0;                 /* 파트 시작부터 이 마디까지의 4분음표 위치 */
      part.dyn = [];                 /* [{q, v}] 셈여림(pp~ff) */
      var dynNow = 1, wedgeFrom = null;
      Array.prototype.forEach.call(pEl.querySelectorAll('measure'), function (mEl) {
        cursor = 0;
        var notes = [];   // {start, dur, midi, vel, staff}
        var harmonies = [];
        Array.prototype.forEach.call(mEl.querySelectorAll('attributes'), function (t) {
          var dvs = t.querySelector('divisions');
          if (dvs) div = Math.max(1, parseInt(dvs.textContent, 10) || 1);
          var tt = t.querySelector('time');
          if (tt) {
            var b = parseInt(textOf(tt, 'beats') || '4', 10) || 4;
            var bt = parseInt(textOf(tt, 'beat-type') || '4', 10) || 4;
            ts = [b, bt];
            if (!firstTs.set) { firstTs = ts; firstTs.set = true; }
          }
          var kf = t.querySelector('key fifths');
          if (kf) { key = parseInt(kf.textContent, 10) || 0; }
          var stEl = t.querySelector('staves');
          if (stEl) staffCount = Math.max(staffCount, parseInt(stEl.textContent, 10) || 1);
          Array.prototype.forEach.call(t.querySelectorAll('clef'), function (clefEl) {
            var sign = textOf(clefEl, 'sign').toUpperCase() || 'G';
            var number = parseInt(clefEl.getAttribute('number') || '1', 10) || 1;
            clefSigns[number] = sign;
            if (number === 1) clefSign = sign;
            staffCount = Math.max(staffCount, number);
          });
        });
        var sound = mEl.querySelector('sound[tempo]');
        if (sound && !tempo) tempo = parseFloat(sound.getAttribute('tempo')) || 0;
        if (!tempo) {
          var met = mEl.querySelector('direction-type metronome per-minute');
          if (met) tempo = parseFloat(met.textContent) || 0;
        }

        Array.prototype.forEach.call(mEl.children, function (ch) {
          var nm = (ch.nodeName || '').toLowerCase();
          if (nm === 'note') {
            var durEl = ch.querySelector('duration');
            var dur = durEl ? (parseInt(durEl.textContent, 10) || 0) / div : 0;
            var isChord = !!ch.querySelector('chord');
            var isRest = !!ch.querySelector('rest');
            var start = isChord ? lastStart : cursor;
            if (!isChord) { cursor += dur; lastStart = start; } else { cursor = Math.max(cursor, start + dur); }
            if (isRest) return;
            var p = ch.querySelector('pitch');
            if (!p) return;
            var step = (textOf(p, 'step') || 'C').toUpperCase();
            var alter = parseFloat(textOf(p, 'alter') || '0') || 0;
            var oct = parseInt(textOf(p, 'octave') || '4', 10);
            var stepIx = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }[step];
            if (stepIx == null) return;
            var midi = 12 * (oct + 1) + DIA[stepIx] + Math.round(alter);
            var vel = 88;
            var velEl = ch.querySelector('velocity');
            if (velEl) vel = parseInt(velEl.textContent, 10) || 88;
            var staff = parseInt(textOf(ch, 'staff') || '1', 10) || 1;
            staffCount = Math.max(staffCount, staff);
            notes.push({
              start: start, dur: dur || 0.25, midi: midi, vel: vel,
              staff: staff >= 1 ? staff : 1,
              voice: parseInt(textOf(ch, 'voice') || String(staff), 10) || staff,
              ar: articOf(ch)
            });
          } else if (nm === 'direction') {
            /* 셈여림(p·mp·mf·f·ff…)과 크레센도/디미누엔도 — 연주 세기에 반영합니다 */
            var dyEl = ch.querySelector('dynamics');
            if (dyEl && dyEl.firstElementChild) {
              var lv = String(dyEl.firstElementChild.nodeName || '').toLowerCase();
              if (DYN_VEL[lv]) {
                dynNow = DYN_VEL[lv];
                part.dyn.push({ q: partQ + cursor, v: dynNow });
              }
            }
            var wg = ch.querySelector('wedge');
            if (wg) {
              var wt = String(wg.getAttribute('type') || '').toLowerCase();
              if (wt === 'crescendo' || wt === 'diminuendo') {
                wedgeFrom = { q: partQ + cursor, v: dynNow, dir: wt };
              } else if (wt === 'stop' && wedgeFrom) {
                var target = wedgeFrom.dir === 'crescendo'
                  ? Math.min(1.4, dynNow * 1.3) : Math.max(0.45, dynNow * 0.78);
                part.dyn.push({ q: partQ + cursor, v: target });
                dynNow = target;
                wedgeFrom = null;
              }
            }
          } else if (nm === 'harmony') {            var rootStep = textOf(ch, 'root root-step').toUpperCase();
            if (rootStep) {
              var rootAlter = parseFloat(textOf(ch, 'root root-alter') || '0') || 0;
              var kindEl = ch.querySelector('kind');
              var kind = kindEl ? (kindEl.getAttribute('text') || (kindEl.textContent || '').trim()) : '';
              var kindMap = { major:'', minor:'m', dominant:'7', 'major-seventh':'maj7',
                'minor-seventh':'m7', diminished:'dim', augmented:'aug',
                'suspended-fourth':'sus4', 'suspended-second':'sus2',
                'major-sixth':'6', 'minor-sixth':'m6', 'half-diminished':'m7b5',
                'diminished-seventh':'dim7' };
              var suffix = kindMap[kind] != null ? kindMap[kind] : (kind || '');
              var bassStep = textOf(ch, 'bass bass-step').toUpperCase();
              var bassAlter = parseFloat(textOf(ch, 'bass bass-alter') || '0') || 0;
              harmonies.push({
                start: cursor,
                chord: rootStep + (rootAlter > 0 ? '#' : rootAlter < 0 ? 'b' : '') + suffix +
                  (bassStep ? '/' + bassStep + (bassAlter > 0 ? '#' : bassAlter < 0 ? 'b' : '') : '')
              });
            }
          } else if (nm === 'backup') {
            var bd = ch.querySelector('duration');
            cursor = Math.max(0, cursor - (bd ? (parseInt(bd.textContent, 10) || 0) / div : 0));
          } else if (nm === 'forward') {
            var fd = ch.querySelector('duration');
            cursor += (fd ? (parseInt(fd.textContent, 10) || 0) / div : 0);
          }
        });
        var mts = (ts && ts[0]) ? ts : [4, 4];
        var made = makeMeasure(mts, notes);
        partQ += measureLen(mts);
        harmonies.forEach(function (h) {
          var q = 0;
          for (var bi = 0; bi < made.beats.length; bi++) {
            var beat = made.beats[bi];
            if (h.start >= q - 1e-6 && h.start < q + beat.d - 1e-6) { beat.chord = h.chord; break; }
            q += beat.d;
          }
        });
        part.measures.push(made);
      });
      var clefValues = Object.keys(clefSigns).map(function (k) { return clefSigns[k]; });
      var isGrand = staffCount >= 2 || (clefValues.indexOf('G') >= 0 && clefValues.indexOf('F') >= 0);
      part.staves = isGrand ? Math.max(2, staffCount) : 1;
      part.clef = isGrand ? 'grand' :
        (/F/i.test(clefSign) ? 'bass' : (/C/i.test(clefSign) ? 'alto' : 'treble'));
      part.inst = instFromName((part.name || '') + ' ' + (partInstruments[pid] || ''), null, part.clef);
      part.saxType = null;
      if (isGrand && !isGrandInst(part.inst)) part.inst = 'piano';
      if (INSTRUMENTS[part.inst].strings && !part.strings) part.strings = INSTRUMENTS[part.inst].strings.slice();
      if (part.measures.length) score.parts.push(part);
    });
    if (!score.parts.length) throw new Error('MusicXML 안에서 파트를 찾지 못했습니다');
    score.tempo = Math.round(tempo) || 88;
    score.ts = firstTs.set ? firstTs : (score.parts[0].measures[0] || {}).ts || [4, 4];
    score.key = key || 0;
    score.clefHint = null;
    return normalizeGrandStaffParts(score);
  }

  /* 음표 목록(start·dur, 4분음표 기준) → 마디(박) */
  function makeMeasure(ts, notes) {
    ts = flattenTs(ts);
    var len = measureLen(ts);
    notes = notes.filter(function (n) { return n.start < len - 1e-6; })
      .slice().sort(function (a, b) { return a.start - b.start || b.midi - a.midi; });
    var beats = [];
    if (!notes.length) {
      beats.push({ d: len, rest: true, notes: [] });
      return { ts: ts, beats: beats };
    }
    var i = 0;
    while (i < notes.length) {
      var start = notes[i].start;
      var group = [];
      while (i < notes.length && Math.abs(notes[i].start - start) < 1e-6) { group.push(notes[i++]); }
      var next = i < notes.length ? notes[i].start : len;
      var span = Math.max(0.0625, next - start);
      beats.push({
        d: span, rest: false, chord: '',
        notes: group.map(function (n) {
          return {
            midi: n.midi,
            /* 왼손 화음처럼 다음 오른손 음보다 길게 울리는 음은 길이를 줄이지 않습니다. */
            dur: Math.max(0.0625, Math.min(n.dur || span, Math.max(span, len - start))),
            vel: n.vel || 88,
            staff: (typeof n.staff === 'number' && n.staff >= 1) ? n.staff : null,
            voice: n.voice || null,
            s: n.s, f: n.f, e: n.e || '', ar: n.ar || ''
          };
        })
      });
    }
    /* 앞이 비어 있으면 쉼표로 채웁니다 */
    if (beats[0] && notes[0].start > 1e-6) beats.unshift({ d: notes[0].start, rest: true, notes: [] });
    var sum = beats.reduce(function (a, b) { return a + b.d; }, 0);
    if (sum < len - 1e-6) beats.push({ d: len - sum, rest: true, notes: [] });
    /* 너무 길면(붙임줄 등) 마디 길이에 맞춰 자릅니다 */
    var acc = 0, out = [];
    for (var k = 0; k < beats.length; k++) {
      var b = beats[k];
      if (acc >= len - 1e-6) break;
      if (acc + b.d > len) b.d = len - acc;
      out.push(b); acc += b.d;
    }
    return { ts: ts, beats: out };
  }

  function textOf(root, sel) {
    var n = root.querySelector ? root.querySelector(sel) : null;
    return n ? (n.textContent || '').trim() : '';
  }

  /* ------------------------------------------------ 셈여림·아티큘레이션 표
     1.7.4 — MusicXML 의 pp~ff, 스타카토·악센트·페르마타·붙임줄·꾸밈음 표시를
     읽어 실제 연주(세기·음 길이)에 반영합니다. */
  var DYN_VEL = { pppp: 0.34, ppp: 0.4, pp: 0.52, p: 0.7, mp: 0.85, mf: 1.0, f: 1.16, ff: 1.3, fff: 1.42, ffff: 1.5 };
  var ART_MAP = [
    ['staccatissimo', 'st'], ['staccato', 'st'], ['tenuto', 'te'], ['detached-legato', 'te'],
    ['accent', 'ac'], ['strong-accent', 'ac'], ['marcato', 'ac'], ['fermata', 'fe'],
    ['trill-mark', 'tr'], ['mordent', 'gr'], ['turn', 'gr'], ['inverted-mordent', 'gr']
  ];
  function articOf(noteEl) {
    var root = noteEl.querySelector('notations');
    var ar = '';
    function add(f) { if (ar.indexOf(f) < 0) ar += f; }
    if (root) {
      var kids = root.querySelectorAll('*');
      for (var i = 0; i < kids.length; i++) {
        var nm = String(kids[i].nodeName || '').toLowerCase();
        for (var k = 0; k < ART_MAP.length; k++) {
          if (ART_MAP[k][0] === nm) { add(ART_MAP[k][1]); break; }
        }
        if (nm === 'slur') add('sl');
      }
    }
    var tie = noteEl.querySelector('tie');
    if (tie && String(tie.getAttribute('type') || '') === 'start') add('tie');
    return ar;
  }

  /* ---------------------------------------------------------------- 미디 */

  function readVLQ(dv, p) {
    var b, v = 0, n = 0;
    do { b = dv.getUint8(p++); v = (v << 7) | (b & 0x7f); n++; } while ((b & 0x80) && n < 5);
    return [v, p];
  }
  function readStr(dv, p, len) {
    var s = '';
    for (var i = 0; i < len; i++) s += String.fromCharCode(dv.getUint8(p + i));
    return s;
  }
  function decodeBytes(dv, p, len) {
    var bytes = [];
    for (var i = 0; i < len; i++) bytes.push(dv.getUint8(p + i));
    try { return new TextDecoder('utf-8').decode(new Uint8Array(bytes)); }
    catch (e) { return String.fromCharCode.apply(null, bytes); }
  }

  function parseTrack(dv, start, len) {
    var p = start, end = start + len, tick = 0, run = 0, ev = [], name = '';
    while (p < end) {
      var d = readVLQ(dv, p); tick += d[0]; p = d[1];
      if (p >= end) break;
      var b = dv.getUint8(p);
      if (b === 0xff) {
        var type = dv.getUint8(p + 1);
        var l = readVLQ(dv, p + 2), mlen = l[0]; p = l[1];
        if (type === 0x03 && !name) name = decodeBytes(dv, p, mlen);
        else if (type === 0x51 && mlen === 3) {
          var us = (dv.getUint8(p) << 16) | (dv.getUint8(p + 1) << 8) | dv.getUint8(p + 2);
          ev.push({ tick: tick, type: 'tempo', us: us || 500000 });
        } else if (type === 0x58 && mlen >= 2) {
          ev.push({ tick: tick, type: 'timesig', num: dv.getUint8(p) || 4, den: 1 << dv.getUint8(p + 1) });
        }
        p += mlen; run = 0;
      } else if (b === 0xf0 || b === 0xf7) {
        var sl = readVLQ(dv, p + 1); p = sl[1] + sl[0]; run = 0;
      } else {
        if (b & 0x80) { run = b; p++; } else { b = run; }
        var hi = b & 0xf0, ch = b & 0x0f;
        if (hi === 0x90 || hi === 0x80) {
          var pitch = dv.getUint8(p), vel = dv.getUint8(p + 1); p += 2;
          if (hi === 0x90 && vel > 0) ev.push({ tick: tick, type: 'on', ch: ch, pitch: pitch, vel: vel });
          else ev.push({ tick: tick, type: 'off', ch: ch, pitch: pitch });
        } else if (hi === 0xc0) {
          ev.push({ tick: tick, type: 'program', ch: ch, program: dv.getUint8(p) }); p += 1;
        } else { p += 1; }
      }
    }
    return { name: name, events: ev };
  }

  var FAMILY_INST = [
    [0, 3, 'piano'], [4, 5, 'ep'], [6, 7, 'harpsi'], [8, 15, 'piano'], [16, 20, 'organ'],
    [21, 21, 'accordion'], [22, 22, 'harmonica'], [23, 23, 'accordion'],
    [24, 24, 'cguitar'], [25, 25, 'guitar'], [26, 31, 'eguitar'],
    [32, 39, 'bass'],
    [40, 40, 'violin'], [41, 41, 'viola'], [42, 42, 'cello'], [43, 43, 'contrabass'], [44, 46, 'harp'], [47, 47, 'timpani'],
    [48, 51, 'pad'], [52, 55, 'pad'],
    [56, 56, 'trumpet'], [57, 57, 'trombone'], [58, 58, 'tuba'], [59, 59, 'trumpet'], [60, 60, 'horn'], [61, 63, 'trumpet'],
    [64, 64, 'ssax'], [65, 65, 'asax'], [66, 66, 'tsax'], [67, 67, 'bsax'], [68, 68, 'oboe'], [69, 69, 'ehorn'], [70, 70, 'bassoon'],
    [71, 71, 'clarinet'], [72, 72, 'piccolo'], [73, 79, 'flute'],
    [80, 103, 'piano'], [104, 127, 'piano']
  ];
  function instOfProgram(p) {
    for (var i = 0; i < FAMILY_INST.length; i++) if (p >= FAMILY_INST[i][0] && p <= FAMILY_INST[i][1]) return FAMILY_INST[i][2];
    return 'piano';
  }

  function fromMidi(buf, name) {
    var dv = new DataView(buf);
    if (dv.byteLength < 14) throw new Error('미디 파일이 너무 작아요');
    if (dv.getUint32(0) !== 0x4d546864) throw new Error('미디(MThd) 파일이 아니에요');
    var hlen = dv.getUint32(4);
    var ntrk = dv.getUint16(10), div = dv.getInt16(12);
    if (div & 0x8000 || !div) div = 480;
    var p = 8 + hlen, tracks = [];
    while (p + 8 <= dv.byteLength && tracks.length < Math.max(1, ntrk)) {
      var id = readStr(dv, p, 4), len = dv.getUint32(p + 4);
      if (id !== 'MTrk') { p += 8 + len; continue; }
      tracks.push(parseTrack(dv, p + 8, len));
      p += 8 + len;
    }
    if (!tracks.length) throw new Error('미디 안에서 트랙을 찾지 못했어요');

    var tempo = 0, ts = [4, 4];
    tracks.forEach(function (tr) {
      tr.events.forEach(function (e) {
        if (e.type === 'tempo' && !tempo) tempo = Math.round(60000000 / e.us);
        if (e.type === 'timesig' && !ts.set) { ts = [e.num || 4, e.den || 4]; ts.set = true; }
      });
    });
    var score = emptyScore({
      title: name ? String(name).replace(/\.[^.]+$/, '') : '미디 곡',
      tempo: tempo || 120, ts: ts.set ? ts : [4, 4], source: 'midi'
    });

    tracks.forEach(function (tr, ti) {
      var stack = {}, programs = {}, notesByChannel = {};
      tr.events.forEach(function (e) {
        if (e.type === 'program' && programs[e.ch] == null) programs[e.ch] = e.program;
      });
      function addNote(on, endTick) {
        var ch = on.ch || 0;
        (notesByChannel[ch] || (notesByChannel[ch] = [])).push({
          start: on.tick / div,
          dur: Math.max(0.125, (endTick - on.tick) / div),
          midi: on.pitch, vel: on.vel, channel: ch
        });
      }
      tr.events.forEach(function (e) {
        if (e.type === 'on') {
          var k = e.ch + ':' + e.pitch;
          (stack[k] = stack[k] || []).push(e);
        } else if (e.type === 'off') {
          var kk = e.ch + ':' + e.pitch;
          var on = stack[kk] && stack[kk].shift();
          if (on) addNote(on, e.tick);
        }
      });
      Object.keys(stack).forEach(function (k) {
        stack[k].forEach(function (on) { addNote(on, on.tick + div / 2); });
      });

      var channels = Object.keys(notesByChannel).map(Number).sort(function (a, b) { return a - b; });
      channels.forEach(function (ch) {
        var notes = notesByChannel[ch];
        if (!notes.length) return;
        var drum = ch === 9;
        var inst = drum ? 'drums' : instOfProgram(programs[ch] || 0);
        /* 이름이 악기를 분명히 말하면 프로그램 번호보다 이름을 우선합니다. */
        if (!drum && tr.name && /피아노|piano|keyboard/i.test(tr.name) && isGrandInst(inst)) inst = 'piano';
        if (!drum && tr.name && /유포니움|euphonium/i.test(tr.name)) inst = 'euphonium';
        if (!drum && tr.name && /바리톤\s*색소폰|baritone\s*sax/i.test(tr.name)) inst = 'bsax';
        if (!drum && tr.name && /테너\s*색소폰|tenor\s*sax/i.test(tr.name)) inst = 'tsax';
        if (!drum && tr.name && /소프라노\s*색소폰|soprano\s*sax/i.test(tr.name)) inst = 'ssax';
        var part = {
          id: 'p' + (score.parts.length + 1),
          name: tr.name || (drum ? '드럼' : instOf(inst).name),
          inst: inst,
          saxType: null,
          role: score.parts.length === 0 ? 'melody' : (inst === 'bass' ? 'bass' : 'accompaniment'),
          clef: instOf(inst).clef,
          staves: 1,
          strings: instOf(inst).strings ? instOf(inst).strings.slice() : null,
          capo: 0,
          sourceGroup: channels.length > 1 ? ('midi-track-' + ti) : null,
          channel: ch,
          measures: splitMeasures(notes, ts)
        };
        score.parts.push(part);
      });
    });
    if (!score.parts.length) throw new Error('미디 안에서 음표를 찾지 못했어요');
    return normalizeGrandStaffParts(score);
  }

  /* 음표를 마디로 나눕니다(템포·박자 변화는 첫 박자로 단순화) */
  function splitMeasures(notes, ts) {
    ts = flattenTs(ts);
    var len = measureLen(ts);
    var maxQ = notes.reduce(function (a, n) { return Math.max(a, n.start + n.dur); }, 0);
    var nbars = Math.max(1, Math.ceil(maxQ / len - 1e-6));
    var measures = [];
    for (var i = 0; i < nbars; i++) {
      var from = i * len, to = from + len;
      var inside = notes.filter(function (n) { return n.start >= from - 1e-6 && n.start < to - 1e-6; })
        .map(function (n) {
          return {
            start: n.start - from, dur: Math.min(n.dur, to - n.start),
            midi: n.midi, vel: n.vel, staff: n.staff, voice: n.voice
          };
        });
      measures.push(makeMeasure(ts, inside));
    }
    return measures;
  }

  /* ------------------------------------------------- 업로드: 파일 → 저장소 곡 */

  function parseFile(buf, name) {
    var ext = String(name || '').split('.').pop().toLowerCase();
    if (ext === 'mid' || ext === 'midi' || ext === 'kar' || ext === 'smf') {
      return scoreToSong(fromMidi(buf, name));
    }
    if (ext === 'xml' || ext === 'musicxml' || ext === 'mxl') {
      var text;
      try { text = new TextDecoder('utf-8').decode(new Uint8Array(buf)); }
      catch (e) { text = ''; }
      return scoreToSong(fromMusicXML(text, name));
    }
    return null;
  }

  /* 모델 → 저장소 곡 모양(재생·보관용) */
  function scoreToSong(score) {
    return {
      title: score.title, artist: score.composer, tempo: score.tempo,
      source: score.source || 'score',
      tracks: score.parts.map(function (p) {
        return {
          id: p.id, name: p.name, instrument: p.inst, drum: p.inst === 'drums',
          role: p.role, clef: p.clef, staves: p.staves || (p.clef === 'grand' ? 2 : 1),
          sourceGroup: p.sourceGroup || null, channel: p.channel != null ? p.channel : null,
          strings: p.strings || [], frets: 19, capo: p.capo || 0,
          measures: p.measures.map(function (m) {
            return {
              ts: m.ts, tempo: 0, rep: [false, 0],
              beats: m.beats.map(function (b) {
                return {
                  d: b.d, rest: !!b.rest, chord: b.chord || '', text: b.text || '', strum: b.strum || '',
                  notes: (b.notes || []).map(function (n) {
                    var o = { midi: n.midi, dur: n.dur || b.d, vel: n.vel || 88 };
                    if (typeof n.staff === 'number' && n.staff >= 1) o.staff = n.staff;
                    if (n.voice) o.voice = n.voice;
                    if (n.s != null) { o.s = n.s; o.f = n.f || 0; }
                    if (n.e) o.e = n.e;
                    return o;
                  })
                };
              })
            };
          })
        };
      })
    };
  }

  /* ------------------------------------------------------------- 계산 도구 */

  function measureStarts(score) {
    /* 모든 파트를 합친 마디 시작 위치(4분음표) — 마디 수는 가장 긴 파트 기준 */
    var maxBars = 0;
    score.parts.forEach(function (p) { maxBars = Math.max(maxBars, p.measures.length); });
    var starts = [], acc = 0;
    for (var i = 0; i < maxBars; i++) {
      starts.push(acc);
      var ts = null;
      for (var k = 0; k < score.parts.length; k++) {
        var m = score.parts[k].measures[i];
        if (m) { ts = m.ts; break; }
      }
      acc += measureLen(ts || score.ts);
    }
    starts.push(acc);
    return starts;
  }

  function partEvents(part) {
    var out = [], q = 0;
    part.measures.forEach(function (m, mi) {
      m.beats.forEach(function (b) {
        (b.notes || []).forEach(function (n) {
          out.push({
            q: q, dur: Math.max(0.0625, n.dur || b.d), midi: n.midi, vel: n.vel || 88,
            measure: mi, barQ: q - measureStartOf(part, mi),
            staff: n.staff || null, voice: n.voice || null,
            s: n.s, f: n.f, e: n.e || '', ar: n.ar || ''
          });
        });
        q += b.d;
      });
    });
    return out;
  }
  function measureStartOf(part, mi) {
    var q = 0;
    for (var i = 0; i < mi && i < part.measures.length; i++) {
      part.measures[i].beats.forEach(function (b) { q += b.d; });
    }
    return q;
  }

  /* 마디별 코드 이름 — 음표들의 음이름을 모아 다이어토닉 3화음 추정 */
  function chordsFor(part) {
    var out = [];
    part.measures.forEach(function (m) {
      var pcs = {};
      (m.beats || []).forEach(function (b) {
        (b.notes || []).forEach(function (n) { pcs[pcOf(n.midi)] = (pcs[pcOf(n.midi)] || 0) + 1; });
      });
      var list = Object.keys(pcs).map(Number).sort(function (a, b) { return pcs[b] - pcs[a]; });
      if (!list.length) { out.push(''); return; }
      out.push(chordName(list));
    });
    return out;
  }
  var CHORD_SHAPES = [
    { ix: [0, 4, 7], name: '' }, { ix: [0, 3, 7], name: 'm' },
    { ix: [0, 4, 7, 11], name: 'maj7' }, { ix: [0, 4, 7, 10], name: '7' },
    { ix: [0, 3, 7, 10], name: 'm7' }, { ix: [0, 5, 7], name: 'sus4' },
    { ix: [0, 2, 7], name: 'sus2' }, { ix: [0, 3, 6], name: 'dim' },
    { ix: [0, 4, 8], name: 'aug' }, { ix: [0, 5, 9], name: '6' }
  ];
  function chordName(pcs) {
    var root = pcs[0];
    var rel = {};
    pcs.forEach(function (pc) { rel[((pc - root) + 12) % 12] = 1; });
    for (var i = 0; i < CHORD_SHAPES.length; i++) {
      var sh = CHORD_SHAPES[i];
      var ok = sh.ix.every(function (x) { return rel[x]; });
      if (ok && pcs.length <= sh.ix.length + 1) return SHARP[root] + sh.name;
    }
    /* 3화음이 안 맞으면 루트 + 5도만이라도 */
    if (rel[7]) return SHARP[root] + '5';
    return SHARP[root];
  }

  function transpose(score, semis) {
    if (!semis) return score;
    var out = JSON.parse(JSON.stringify(score, function (k, v) {
      if (k === 'midi' && typeof v === 'number') return v + semis;
      return v;
    }));
    return out;
  }

  function stats(score) {
    var notes = 0, bars = 0, min = 200, max = 0;
    score.parts.forEach(function (p) {
      bars = Math.max(bars, p.measures.length);
      p.measures.forEach(function (m) {
        (m.beats || []).forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            notes++; min = Math.min(min, n.midi); max = Math.max(max, n.midi);
          });
        });
      });
    });
    return {
      parts: score.parts.length, bars: bars, notes: notes,
      tempo: score.tempo, source: score.source || '',
      range: notes ? [min, max] : null
    };
  }

  /* ------------------------------------------------------- 미디 파일 쓰기 */

  function toMidi(score, opts) {
    opts = opts || {};
    var ppq = 480, ntrk = score.parts.length + 1;
    var usPerQ = Math.round(60000000 / Math.max(20, score.tempo || 90));
    var chunks = [];

    function vlq(n) {
      var buf = [n & 0x7f], v = n >> 7;
      while (v > 0) { buf.unshift((v & 0x7f) | 0x80); v >>= 7; }
      return buf;
    }
    function str(s) {
      var out = [];
      for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
      return out;
    }
    function u32(n) { return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]; }
    function u16(n) { return [(n >> 8) & 0xff, n & 0xff]; }
    function track(name, events) {
      /* events: {tick, bytes[]} 정렬 */
      events.sort(function (a, b) { return a.tick - b.tick || a.order - b.order; });
      var body = [], last = 0;
      events.forEach(function (e) {
        body = body.concat(vlq(Math.max(0, e.tick - last)), e.bytes);
        last = e.tick;
      });
      body = body.concat([0x00, 0xff, 0x2f, 0x00]);
      return [].concat(str('MTrk'), u32(body.length), body);
    }

    var ts = flattenTs(score.ts || (score.parts[0] && score.parts[0].measures[0] && score.parts[0].measures[0].ts));
    var meta = [
      { tick: 0, order: 0, bytes: [0xff, 0x51, 0x03, (usPerQ >> 16) & 0xff, (usPerQ >> 8) & 0xff, usPerQ & 0xff] },
      { tick: 0, order: 0, bytes: [0xff, 0x58, 0x04, ts[0], Math.round(Math.log2(ts[1])), 24, 8] }
    ];
    meta.unshift({ tick: 0, order: 0, bytes: [0xff, 0x03].concat(vlq(0)) && [0xff, 0x03, 0] });
    var titleBytes = str(score.title || '곡');
    meta[0] = { tick: 0, order: 0, bytes: [0xff, 0x03, titleBytes.length].concat(titleBytes) };
    chunks.push(track('title', meta));

    /* General MIDI 16채널 배분 — 드럼은 10번(인덱스 9), 나머지는 0~8·10~15번(15채널).
       1.1.6 — 파트가 16개를 넘는 큰 편성(최대 32파트):
         ① 같은 GM 프로그램(예: 클라리넷+베이스 클라리넷)은 한 채널을 그대로 함께 씁니다.
         ② 프로그램이 서로 다른데 채널이 모자라면, 같은 악기군 안에서 GM 프로그램 번호가
            가장 가까운 악기끼리 한 채널을 공유하고, 그 채널의 프로그램 변경은 대표 파트가
            한 번만 보냅니다(뒤 파트가 프로그램을 덮어써 음색이 바뀌지 않게).
       재생·편곡은 파트 수 제한이 없고, 이 접기(channel folding)는 MIDI 파일 내보내기에만 씁니다. */
    var chOf = {}, channelOwner = {};
    var melodic = [];
    score.parts.forEach(function (p, pi) { if (p.inst !== 'drums') melodic.push(pi); });
    /* 같은 GM 프로그램(클라리넷↔베이스 클라리넷, 트롬본↔유포니움·튜바 등)은 한 묶음 */
    var groups = [], gByProg = {};
    melodic.forEach(function (pi) {
      var I = instOf(score.parts[pi].inst), prog = I.program & 0x7f;
      var g = gByProg[prog];
      if (!g) { g = { prog: prog, family: I.family || '', members: [], first: pi }; gByProg[prog] = g; groups.push(g); }
      g.members.push(pi);
    });
    /* 묶음이 15채널보다 많으면 같은 악기군 안에서 프로그램 번호가 가까운 것부터 합칩니다 */
    while (groups.length > GM_MELODIC_CH.length) {
      var bi = -1, bj = -1, bc = 1e9;
      for (var ga = 0; ga < groups.length; ga++) for (var gb = ga + 1; gb < groups.length; gb++) {
        var same = groups[ga].family === groups[gb].family;
        var cost = (same ? 0 : 1000) + Math.abs(groups[ga].prog - groups[gb].prog);
        if (cost < bc) { bc = cost; bi = ga; bj = gb; }
      }
      if (bi < 0) break;
      var keep = groups[bi], drop = groups[bj];
      if (drop.first < keep.first) { var tmp = keep; keep = drop; drop = tmp; }
      keep.members = keep.members.concat(drop.members);   /* 대표 프로그램은 먼저 나온 묶음(앞 파트) 유지 */
      groups.splice(groups.indexOf(drop), 1);
    }
    groups.sort(function (a, b) { return a.first - b.first; });
    groups.forEach(function (g, k) {
      var ch = GM_MELODIC_CH[k % GM_MELODIC_CH.length];
      var own = g.members.filter(function (pi) { return (instOf(score.parts[pi].inst).program & 0x7f) === g.prog; })[0];
      if (own == null) own = g.members[0];
      channelOwner[ch] = own;
      g.members.forEach(function (pi) { chOf[pi] = ch; });
    });
    score.parts.forEach(function (p, pi) { if (p.inst === 'drums') chOf[pi] = GM_DRUM_CH; });
    /* 같은 채널을 쓰는 파트 중 대표(owner)만 프로그램 변경·채널 음량을 보냅니다 */
    var drumOwnerSet = false;
    score.parts.forEach(function (p, pi) {
      var ch = chOf[pi];
      var I = instOf(p.inst);
      var nameB = str(p.name || I.name);
      var evs = [{ tick: 0, order: 0, bytes: [0xff, 0x03, nameB.length].concat(nameB) }];
      var isOwner;
      if (p.inst === 'drums') { isOwner = !drumOwnerSet; drumOwnerSet = true; }
      else isOwner = (channelOwner[ch] === pi);
      if (isOwner) {
        evs.push({ tick: 0, order: 0, bytes: [0xc0 | ch, I.program & 0x7f] });
        evs.push({ tick: 0, order: 0, bytes: [0xb0 | ch, 7, 100] });   // 채널 음량(CC7)
      }
      var q = 0;
      p.measures.forEach(function (m) {
        m.beats.forEach(function (b) {
          (b.notes || []).forEach(function (n) {
            var t0 = Math.round(q * ppq), t1 = Math.round((q + Math.max(0.0625, n.dur || b.d)) * ppq);
            var vel = clamp(Math.round(n.vel || 90), 1, 127);
            evs.push({ tick: t0, order: 1, bytes: [0x90 | ch, clamp(Math.round(n.midi), 0, 127), vel] });
            evs.push({ tick: t1, order: 0, bytes: [0x80 | ch, clamp(Math.round(n.midi), 0, 127), 0] });
          });
          q += b.d;
        });
      });
      chunks.push(track(p.name, evs));
    });

    var header = [].concat(str('MThd'), u32(6), u16(1), u16(chunks.length), u16(ppq));
    var all = header;
    chunks.forEach(function (c) { all = all.concat(c); });
    return new Uint8Array(all);
  }

  /* --------------------------------------------------- MusicXML 파일 쓰기 */

  function toMusicXML(score) {
    score = normalizeGrandStaffParts(score);
    var esc = function (s) {
      return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    };
    var div = 4;
    function harmonyXml(chord) {
      var m = /^([A-G])(#|b)?(.*?)(?:\/([A-G])(#|b)?)?$/.exec(String(chord || ''));
      if (!m) return '';
      var kindMap = { '':'major', m:'minor', '7':'dominant', maj7:'major-seventh',
        m7:'minor-seventh', dim:'diminished', aug:'augmented', sus4:'suspended-fourth',
        sus2:'suspended-second', '6':'major-sixth', m6:'minor-sixth',
        m7b5:'half-diminished', dim7:'diminished-seventh' };
      var kind = kindMap[m[3] || ''] || 'major';
      return '        <harmony><root><root-step>' + m[1] + '</root-step>' +
        (m[2] ? '<root-alter>' + (m[2] === '#' ? 1 : -1) + '</root-alter>' : '') +
        '</root><kind>' + kind + '</kind>' +
        (m[4] ? '<bass><bass-step>' + m[4] + '</bass-step>' +
          (m[5] ? '<bass-alter>' + (m[5] === '#' ? 1 : -1) + '</bass-alter>' : '') + '</bass>' : '') +
        '</harmony>';
    }
    function noteXml(n, durQ, voice, staff, chordTone) {
      var nm = midiParts(n.midi);
      return '        <note>' + (chordTone ? '<chord/>' : '') +
        '<pitch><step>' + nm.step + '</step>' + (nm.alter ? '<alter>' + nm.alter + '</alter>' : '') +
        '<octave>' + nm.oct + '</octave></pitch>' +
        '<duration>' + Math.max(1, Math.round(durQ * div)) + '</duration>' +
        '<voice>' + voice + '</voice>' +
        (staff ? '<staff>' + staff + '</staff>' : '') +
        (n.vel ? '<velocity>' + Math.round(n.vel) + '</velocity>' : '') + '</note>';
    }
    function writeMeasureStaff(out, p, m, staff, includeHarmony) {
      var len = measureLen(m.ts);
      var events = [], chords = [], q = 0;
      (m.beats || []).forEach(function (b) {
        if (includeHarmony && b.chord) chords.push({ start: q, chord: b.chord });
        (b.notes || []).forEach(function (n) {
          var nStaff = (n.staff === 1 || n.staff === 2) ? n.staff :
            (p.clef === 'grand' ? (diatonic(n.midi) >= 28 ? 1 : 2) : 1);
          if (!staff || nStaff === staff) {
            events.push({ start: q, dur: n.dur || b.d, midi: n.midi, vel: n.vel, staff: nStaff });
          }
        });
        q += b.d || 0;
      });
      events.sort(function (a, b) { return a.start - b.start || b.midi - a.midi; });
      var groups = [];
      events.forEach(function (e) {
        var g = groups[groups.length - 1];
        if (g && Math.abs(g.start - e.start) < 1e-6) g.notes.push(e);
        else groups.push({ start: e.start, notes: [e] });
      });
      var cursor = 0, ci = 0;
      function emitChords(until) {
        while (ci < chords.length && chords[ci].start <= until + 1e-6) {
          var hx = harmonyXml(chords[ci].chord);
          if (hx) out.push(hx);
          ci++;
        }
      }
      groups.forEach(function (g, gi) {
        emitChords(g.start);
        if (g.start > cursor + 1e-6) {
          out.push('        <note><rest/><duration>' +
            Math.max(1, Math.round((g.start - cursor) * div)) + '</duration><voice>' +
            (staff || 1) + '</voice>' + (staff ? '<staff>' + staff + '</staff>' : '') + '</note>');
          cursor = g.start;
        }
        var next = gi + 1 < groups.length ? groups[gi + 1].start : len;
        var span = Math.max(0.0625, Math.min(next, len) - g.start);
        g.notes.forEach(function (n, ni) {
          out.push(noteXml(n, span, staff || 1, staff || null, ni > 0));
        });
        cursor = Math.max(cursor, g.start + span);
      });
      emitChords(len);
      if (cursor < len - 1e-6) {
        out.push('        <note><rest/><duration>' +
          Math.max(1, Math.round((len - cursor) * div)) + '</duration><voice>' +
          (staff || 1) + '</voice>' + (staff ? '<staff>' + staff + '</staff>' : '') + '</note>');
      }
    }

    var out = [];
    out.push('<?xml version="1.0" encoding="UTF-8"?>');
    out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
    out.push('<score-partwise version="3.1">');
    out.push('  <work><work-title>' + esc(score.title) + '</work-title></work>');
    if (score.composer) out.push('  <identification><creator type="composer">' + esc(score.composer) + '</creator></identification>');
    out.push('  <part-list>');
    score.parts.forEach(function (p, i) {
      out.push('    <score-part id="P' + (i + 1) + '"><part-name>' + esc(p.name) +
        '</part-name><score-instrument id="P' + (i + 1) + '-I1"><instrument-name>' +
        esc(instOf(p.inst).name) + '</instrument-name></score-instrument></score-part>');
    });
    out.push('  </part-list>');
    score.parts.forEach(function (p, pi) {
      out.push('  <part id="P' + (pi + 1) + '">');
      p.measures.forEach(function (m, mi) {
        out.push('    <measure number="' + (mi + 1) + '">');
        if (mi === 0) {
          var clefs;
          if (p.clef === 'grand') {
            clefs = '<staves>2</staves>' +
              '<clef number="1"><sign>G</sign><line>2</line></clef>' +
              '<clef number="2"><sign>F</sign><line>4</line></clef>';
          } else {
            var sign = p.clef === 'bass' ? 'F' : (p.clef === 'alto' ? 'C' : 'G');
            var line = p.clef === 'bass' ? 4 : (p.clef === 'alto' ? 3 : 2);
            clefs = '<clef><sign>' + sign + '</sign><line>' + line + '</line></clef>';
          }
          out.push('      <attributes><divisions>' + div + '</divisions>' +
            '<key><fifths>' + (score.key || 0) + '</fifths></key>' +
            '<time><beats>' + m.ts[0] + '</beats><beat-type>' + m.ts[1] + '</beat-type></time>' +
            clefs + '</attributes>');
          out.push('      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' +
            Math.round(score.tempo) + '</per-minute></metronome></direction-type><sound tempo="' + Math.round(score.tempo) + '"/></direction>');
        }
        if (p.clef === 'grand') {
          writeMeasureStaff(out, p, m, 1, true);
          out.push('        <backup><duration>' + Math.round(measureLen(m.ts) * div) + '</duration></backup>');
          writeMeasureStaff(out, p, m, 2, false);
        } else {
          writeMeasureStaff(out, p, m, null, true);
        }
        out.push('    </measure>');
      });
      out.push('  </part>');
    });
    out.push('</score-partwise>');
    return out.join('\n');
  }
  function midiParts(m) {
    m = Math.round(m);
    var pc = pcOf(m), oct = Math.floor(m / 12) - 1;
    var sharps = { 0: ['C', 0], 1: ['C', 1], 2: ['D', 0], 3: ['D', 1], 4: ['E', 0], 5: ['F', 0], 6: ['F', 1], 7: ['G', 0], 8: ['G', 1], 9: ['A', 0], 10: ['A', 1], 11: ['B', 0] };
    return { step: sharps[pc][0], alter: sharps[pc][1], oct: oct };
  }

  global.Score = {
    INSTRUMENTS: INSTRUMENTS,
    INSTRUMENT_ORDER: INSTRUMENT_ORDER,
    INSTRUMENT_GROUPS: INSTRUMENT_GROUPS,
    INST_ALIAS: INST_ALIAS,
    MAX_PARTS_MIDI: MAX_PARTS,
    GM_MELODIC_CH: GM_MELODIC_CH,
    GM_DRUM_CH: GM_DRUM_CH,
    instOf: instOf,
    instFromName: instFromName,
    saxTypeOf: saxTypeOf,
    midiName: midiName,
    diatonic: diatonic,
    pcOf: pcOf,
    measureLen: measureLen,
    emptyScore: emptyScore,
    emptyMeasure: emptyMeasure,
    blankPart: blankPart,
    isGrandInst: isGrandInst,
    normalizeGrandStaffParts: normalizeGrandStaffParts,
    mergeGrandParts: mergeGrandParts,
    chordFromText: chordFromText,
    fromSong: fromSong,
    fromMusicXML: fromMusicXML,
    fromMidi: fromMidi,
    parseFile: parseFile,
    scoreToSong: scoreToSong,
    measureStarts: measureStarts,
    partEvents: partEvents,
    chordsFor: chordsFor,
    chordName: chordName,
    CHORD_SHAPES: CHORD_SHAPES,
    transpose: transpose,
    stats: stats,
    toMidi: toMidi,
    toMusicXML: toMusicXML,
    makeMeasure: makeMeasure,
    midiParts: midiParts,
    DIA: DIA
  };
})(window);
