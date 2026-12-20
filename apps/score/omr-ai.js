/* ==========================================================================
   악보 서재 1.7.3 — AI 정밀 인식 (Gemini Vision)
   --------------------------------------------------------------------------
   기본은 오프라인 엔진(omr.js, window.GTO)입니다. 이 파일은 ‘인터넷이 있을 때
   더 정확히 읽는’ 선택 기능만 담당합니다.

     · 사용자가 직접 발급한 Google AI Studio 무료 키를 설정 화면에서 넣으면
       localStorage(sm.aiKey)에만 저장합니다.  ← 코드에 키를 박지 않습니다.
     · 사진·PDF 쪽을 Gemini Flash 에 보내 마디·박자표·조표·템포·음표(MIDI)·
       음길이를 구조화된 JSON 으로 받아 기존 Score 모델로 바꿉니다.
     · 한도 초과(429)·키 없음·네트워크 오류·JSON 깨짐이면 조용히 null 을 돌려주고
       부르는 쪽이 오프라인 엔진(GTO)으로 넘어갑니다.

   바깥으로 내보내는 것: window.ScoreAI
     ScoreAI.enabled()/setEnabled(b)      AI 정밀 인식 켜기/끄기
     ScoreAI.key()/setKey(k)/clearKey()   API 키(이 기기에만)
     ScoreAI.model()/setModel(m)          gemini-2.5-flash | gemini-2.5-flash-lite
     ScoreAI.state()                      설정 화면 표시용 요약
     ScoreAI.recognize(imgs, opts)        → {score, model, pages} | null(폴백)
     ScoreAI.parseResponse(json)          (순수 함수 — 테스트)
     ScoreAI.buildScore(data, opts)       (순수 함수 — 테스트)
     ScoreAI.fetchImpl                    (테스트에서 모의 응답 주입)
   ========================================================================== */
(function (global) {
  'use strict';

  var S = global.Score;

  var LS_ENABLED = 'sm.aiOmr';
  var LS_KEY = 'sm.aiKey';
  var LS_MODEL = 'sm.aiModel';
  var LS_USED = 'sm.aiUsed';

  var MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  var DEFAULT_MODEL = 'gemini-2.5-flash';
  var ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';

  var NOTE_FREE_DAY = 50;      /* 무료 등급 하루 요청 수(모델마다 다름) */

  /* --------------------------------------------------------------- 저장소 */
  function ls() {
    try { return global.localStorage || null; } catch (e) { return null; }
  }
  function get(k, dflt) {
    var l = ls(); if (!l) return dflt;
    var v = l.getItem(k);
    return v == null ? dflt : v;
  }
  function set(k, v) {
    var l = ls(); if (!l) return;
    try { if (v == null) l.removeItem(k); else l.setItem(k, v); } catch (e) {}
  }

  function enabled() { return get(LS_ENABLED, '0') === '1'; }
  function setEnabled(b) { set(LS_ENABLED, b ? '1' : '0'); return !!b; }
  function key() { return String(get(LS_KEY, '') || '').trim(); }
  function setKey(k) {
    var v = String(k || '').trim();
    set(LS_KEY, v || null);
    return v;
  }
  function clearKey() { set(LS_KEY, null); set(LS_USED, null); return ''; }
  function model() {
    var m = get(LS_MODEL, DEFAULT_MODEL);
    return MODELS.indexOf(m) >= 0 ? m : DEFAULT_MODEL;
  }
  function setModel(m) { set(LS_MODEL, MODELS.indexOf(m) >= 0 ? m : DEFAULT_MODEL); return model(); }
  function maskKey() {
    var k = key();
    if (!k) return '';
    if (k.length <= 8) return '••••';
    return k.slice(0, 4) + '…' + k.slice(-4);
  }
  function state() {
    return {
      enabled: enabled(), hasKey: !!key(), keyMask: maskKey(), model: model(),
      models: MODELS.slice(), freePerDay: NOTE_FREE_DAY,
      usedToday: usedToday()
    };
  }

  /* 오늘 몇 번 썼는지 — 무료 한도를 사용자가 눈으로 확인할 수 있게 */
  function usedToday() {
    try {
      var raw = get(LS_USED, '');
      if (!raw) return 0;
      var o = JSON.parse(raw);
      var d = todayKey();
      return o && o.d === d ? (o.n | 0) : 0;
    } catch (e) { return 0; }
  }
  function bumpUsed() {
    var n = usedToday() + 1;
    try { set(LS_USED, JSON.stringify({ d: todayKey(), n: n })); } catch (e) {}
    return n;
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* ------------------------------------------------------------- 프롬프트 */
  var PROMPT = [
    'You are a music OCR engine. Transcribe the attached sheet music page into strict JSON.',
    'Return ONLY JSON, no markdown fences, no comments, matching this schema:',
    '{',
    '  "title": string, "composer": string, "tempo": number,',
    '  "timeSignature": [beats, beatUnit],   // e.g. [4,4], [3,4], [6,8]',
    '  "keyFifths": number,                  // sharps positive, flats negative, -7..7',
    '  "dynamics": [ { "measure": integer, "start": number, "type": "ppp"|"pp"|"p"|"mp"|"mf"|"f"|"ff"|"fff" } ],',
    '  "parts": [ {',
    '     "name": string,',
    '     "instrument": "piano"|"guitar"|"violin"|"viola"|"cello"|"flute"|"oboe"|',
    '                   "clarinet"|"sax"|"trumpet"|"horn"|"trombone"|"bass"|"harp"|',
    '                   "organ"|"marimba"|"drums",',
    '     "clef": "treble"|"bass"|"alto"|"grand",',
    '     "measures": [ {',
    '        "number": integer,              // printed measure number if visible, else order',
    '        "page": integer,                // 1-based page of this image for multi-page input',
    '        "timeSignature": [n,d] or null, // only when it changes',
    '        "pickup": true|false,         // true only for an incomplete first pickup bar',
    '        "multiMeasureRest": integer,  // N when this bar is a multi-measure rest with printed number N (no notes); else 0',
    '        "notes": [ {',
    '           "midi": integer, "start": number, "duration": number, "staff": 1|2,',
    '           "alter": -2|-1|0|1|2,        // written accidental: # = 1, b = -1, natural = 0',
    '           "voice": integer,            // 1 = upper voice, 2 = lower voice on the same staff',
    '           "tie": true|false,           // tied into the next note of the same pitch',
    '           "articulation": "staccato"|"accent"|"tenuto"|"fermata"|"marcato"|null',
    '           "slur": true|false,          // under a slur with the next note',
    '           "velocity": integer          // 1..127 if the printed dynamic is clear',
    '        } ]',
    '     } ]',
    '  } ]',
    '}',
    'Rules:',
    '- midi is the sounding pitch as written (C4 = 60). Apply the key signature AND any written accidental; also report alter so the app can draw it.',
    '- start and duration are in quarter notes from the start of the measure (sixteenth = 0.25, eighth = 0.5, half = 2, whole = 4, dotted quarter = 1.5, triplet eighth = 0.333).',
    '- Chords are several notes sharing the same start and staff. Read EVERY notehead, including inner voices, seconds, and notes on ledger lines above or below the staff.',
    '- Do not omit notes because they are close together or share a stem. Do not invent notes that are not printed.',
    '- Use voice 1 for the stem-up voice and voice 2 for the stem-down voice when a staff has two independent voices.',
    '- Read the clef of each staff (treble, bass, alto). Do not assume the lower staff is bass when its clef is treble.',
    '- Report repeats, first/second endings and tempo changes only through the measures you can see; never invent measures that are not there.',
    '- TIES: a note tied to the next note of the same pitch (including across a barline) must be returned as ONE event whose duration is the summed length (e.g. two tied quarters = 2, half tied to half = 4). Do not return tied notes as separate short notes. Distinguish ties (same pitch, curved line) from slurs (different pitches).',
    '- LEADING RESTS: include every printed rest at the start of a bar as a gap before the first note start; the first note after a leading rest starts at the cumulative rest length, NOT at 0.',
    '- MULTI-MEASURE RESTS: a long thick horizontal bar with a number above (e.g. "8", "3") is a multi-measure rest, NOT notes. Return one measure with "multiMeasureRest": N and "notes": []. Never transcribe the number as a note.',
    '- TIME SIGNATURE: read the printed time signature (2/4, 3/4, 4/4, 6/8, 9/8, 12/8). For 6/8 a bar holds 3 quarter-note beats (six eighth notes). Set timeSignature at top level and per measure when it changes; set pickup=true for an incomplete first bar.',
    '- KEY SIGNATURE and accidentals: apply the printed key signature (sharps/flats) to every note of that letter name, plus local sharps/flats/naturals beside a notehead. Report keyFifths and alter.',
    '- LONG NOTES: read notehead fill, stem and dots — hollow head with stem = half (2 beats), hollow without stem = whole (4 beats), hollow with dot = dotted half (3), filled with dot = dotted quarter (1.5). Never shorten a long note or fill its blank space with rests.',
    '- Determine durations from the actual notation (hollow/filled heads, stems, beams: 1 beam = eighth, 2 beams = sixteenth, flags, dots, printed rests), not from horizontal spacing alone. Triplet eighth = 0.333, triplet quarter = 0.667.',
    '- If something is unreadable, use your best reading.',
    '- IGNORE everything that is not music on a five-line staff: page titles, composer/arranger names, page numbers, lyrics syllables, chord-letter names above the staff, dynamics text, instructions, captions in blank margins, and any empty area. Never turn letters, digits or ruled lines outside the staves into notes or measures.',
    '- Transcribe only what lies inside detected staves (the five-line bounding box and its normal note margins). If a region has no staff, it has no notes — do not create a part, measure or note for it.',
    '- If the page contains no readable staff music at all, return { "parts": [] } rather than inventing notes.',
    '- Keep the JSON compact: numbers only where the schema asks for numbers.'
  ].join('\n');

  /* 모델에 함께 보내는 역할 지시 — 출력 형식을 지키게 하는 상위 규칙 */
  var SYSTEM = 'You convert printed sheet music images into machine-readable notes for a music player. ' +
    'You never answer with prose. When the page is rotated, photographed at an angle, or partly in shadow, ' +
    'correct for it in your reading rather than refusing.';

  /* --------------------------------------------------------- 이미지 준비 */
  function toInline(img, maxW) {
    maxW = maxW || 1400;
    var w = img.naturalWidth || img.width || 0;
    var h = img.naturalHeight || img.height || 0;
    if (!w || !h) return null;
    var scale = Math.min(1, maxW / w);
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var c = global.document.createElement('canvas');
    c.width = cw; c.height = ch;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    g.drawImage(img, 0, 0, cw, ch);
    var url;
    try { url = c.toDataURL('image/jpeg', 0.86); } catch (e) { return null; }
    var comma = url.indexOf(',');
    return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null;
  }

  /* ------------------------------------------------------------- API 호출 */
  function err(code, message, extra) {
    var e = new Error(message || code);
    e.code = code;
    if (extra) { e.status = extra.status; e.model = extra.model; }
    return e;
  }

  function doFetch(url, opt) {
    var f = api.fetchImpl || (typeof global.fetch === 'function' ? global.fetch.bind(global) : null);
    if (!f) return Promise.reject(err('net', '이 기기에서 인터넷 요청을 할 수 없습니다'));
    return f(url, opt);
  }

  function requestOnce(mdl, image, opts) {
    var k = key();
    if (!k) return Promise.reject(err('nokey', 'API 키가 없습니다'));
    var body = {
      systemInstruction: { role: 'system', parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [
        { inline_data: { mime_type: image.mime, data: image.data } },
        { text: PROMPT }
      ] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        maxOutputTokens: 8192
      }
    };
    var url = ENDPOINT + encodeURIComponent(mdl) + ':generateContent';
    return doFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.text().then(function (text) {
        if (res.ok) return text;
        var code = res.status === 429 ? 'quota'
          : (res.status === 401 || res.status === 403) ? 'auth'
          : res.status === 400 ? 'badrequest' : 'http';
        var e = err(code, 'API 오류 ' + res.status, { status: res.status, model: mdl });
        e.body = String(text || '').slice(0, 400);
        throw e;
      });
    }, function () {
      throw err('net', '인터넷에 연결하지 못했습니다', { model: mdl });
    });
  }

  /* flash → flash-lite → 포기. 두 모델의 무료 한도는 따로 셉니다. */
  function requestModel(image, opts) {
    var first = (opts && opts.model) || model();
    var order = [first].concat(MODELS.filter(function (m) { return m !== first; }));
    var i = 0;
    function next(lastErr) {
      if (i >= order.length) return Promise.reject(lastErr || err('http', 'AI 인식 실패'));
      var mdl = order[i++];
      return requestOnce(mdl, image, opts).then(function (text) {
        bumpUsed();
        return { text: text, model: mdl };
      }, function (e) {
        /* 키 문제·요청 형식 문제면 다른 모델로도 같으니 바로 멈춥니다 */
        if (e.code === 'auth' || e.code === 'nokey' || e.code === 'badrequest') throw e;
        return next(e);
      });
    }
    return next(null);
  }

  /* --------------------------------------------------------------- 파싱 */
  function stripFences(text) {
    var t = String(text || '').trim();
    if (t.slice(0, 3) === '```') {
      t = t.replace(/^```[a-zA-Z]*\s*/, '');
      t = t.replace(/```\s*$/, '');
    }
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a > 0 || (b >= 0 && b < t.length - 1)) t = t.slice(a >= 0 ? a : 0, b >= 0 ? b + 1 : t.length);
    return t.trim();
  }

  /* Gemini 응답(문자열 또는 이미 파싱된 객체) → 곡 데이터 객체 */
  function parseResponse(input) {
    var data = input;
    if (typeof input === 'string') {
      var text = input;
      /* generateContent 응답 JSON 이면 후보 텍스트를 꺼냅니다 */
      try {
        var env = JSON.parse(text);
        if (env && env.candidates) data = env;
      } catch (e) { /* 곡 JSON 문자열 자체일 수 있습니다 */ }
      if (data === input) {
        try { return JSON.parse(stripFences(text)); }
        catch (e) { throw err('badjson', 'AI 응답을 이해하지 못했습니다'); }
      }
    }
    if (data && data.candidates) {
      var cand = data.candidates[0] || {};
      var parts = (cand.content && cand.content.parts) || [];
      var buf = '';
      for (var i = 0; i < parts.length; i++) if (parts[i] && parts[i].text) buf += parts[i].text;
      if (!buf) {
        var fr = cand.finishReason || (data.promptFeedback && data.promptFeedback.blockReason);
        throw err('badjson', 'AI 응답이 비었습니다' + (fr ? ' (' + fr + ')' : ''));
      }
      try { return JSON.parse(stripFences(buf)); }
      catch (e) { throw err('badjson', 'AI 응답을 이해하지 못했습니다'); }
    }
    if (data && typeof data === 'object') return data;
    throw err('badjson', 'AI 응답이 비었습니다');
  }

  /* ---------------------------------------------------------- 곡 만들기 */
  /* 셈여림 표시 → 세기 배율 (score-model 의 값과 같은 기준) */
  var DYN_VEL = { pppp: 0.34, ppp: 0.4, pp: 0.52, p: 0.7, mp: 0.85, mf: 1.0, f: 1.16, ff: 1.3, fff: 1.42, ffff: 1.5 };

  function num(v, dflt, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) return dflt;
    if (lo != null && n < lo) n = lo;
    if (hi != null && n > hi) n = hi;
    return n;
  }
  function normTs(ts) {
    if (!ts || ts.length < 2) return null;
    var a = Math.round(Number(ts[0])), b = Math.round(Number(ts[1]));
    if (!(a >= 1 && a <= 16)) return null;
    if ([1, 2, 4, 8, 16].indexOf(b) < 0) return null;
    return [a, b];
  }
  function normInst(name, clef) {
    var id = String(name || '').toLowerCase();
    var S2 = S;
    if (S2 && S2.INSTRUMENTS && S2.INSTRUMENTS[id]) return id;
    var guess = S2 && S2.instFromName ? S2.instFromName(String(name || '') + ' ' + id) : 'piano';
    if (guess && S2.INSTRUMENTS && S2.INSTRUMENTS[guess]) return guess;
    return clef === 'bass' ? 'piano' : 'piano';
  }

  /* 파싱된 AI 데이터 → Score. 순수 함수라 키 없이도 시험할 수 있습니다. */
  function buildScore(data, opts) {
    opts = opts || {};
    if (!data || !Array.isArray(data.parts) || !data.parts.length) throw err('badjson', '악보를 찾지 못했습니다');
    /* 1.7.10 — 음이 하나도 없는 파트(글자·가사·빈 곳에서 잘못 생긴 것)는 버립니다 */
    var hadParts = data.parts.length;
    data.parts = data.parts.filter(function (p) {
      return p && Array.isArray(p.measures) && p.measures.length &&
        p.measures.some(function (m) { return m && Array.isArray(m.notes) && m.notes.length; });
    });
    if (!data.parts.length) throw err(hadParts ? 'empty' : 'badjson', '음표를 찾지 못했습니다');
    var ts0 = normTs(data.timeSignature) || [4, 4];
    var tempo = Math.round(num(data.tempo, opts.tempo || 84, 30, 260));
    var keyF = Math.round(num(data.keyFifths, 0, -7, 7));
    var score = S.emptyScore({
      title: opts.title || data.title || 'AI로 읽은 악보',
      tempo: tempo, ts: ts0, key: keyF, source: 'omr'
    });
    score.composer = data.composer || '';
    var pageMap = [];
    var totalNotes = 0, totalMeasures = 0;

    data.parts.forEach(function (p, pi) {
      if (!p || !p.measures || !p.measures.length) return;
      var clef = p.clef === 'bass' ? 'bass' : (p.clef === 'grand' ? 'grand' : 'treble');
      var inst = normInst(p.instrument || p.name, clef);
      var part;
      if (clef === 'grand' && S.isGrandInst && S.isGrandInst(inst)) {
        part = S.blankPart(inst, { name: p.name || '피아노' });
        part.clef = 'grand'; part.staves = 2;
      } else {
        part = S.blankPart(inst, { name: p.name || null });
        part.clef = clef;
        part.staves = 1;
      }
      part.role = pi === 0 ? 'melody' : 'accompaniment';

      /* 1.7.11 — 멀티마디 쉼표(multiMeasureRest:N)는 N개의 빈(쉼표) 마디로 펼칩니다 */
      var expanded = [];
      (p.measures || []).forEach(function (m) {
        var mm = Math.round(num(m && m.multiMeasureRest, 0, 0, 64));
        if (mm > 1) {
          for (var k = 0; k < mm; k++) expanded.push({ number: m.number, page: m.page, timeSignature: m.timeSignature || null, notes: [] });
        } else expanded.push(m);
      });
      p.measures = expanded;
      var lastTs = ts0;
      part.measures = p.measures.map(function (m, mi) {
        var ts = normTs(m && m.timeSignature) || lastTs;
        lastTs = ts;
        var len = S.measureLen(ts);
        var notes = [];
        ((m && m.notes) || []).forEach(function (n) {
          var midi = Math.round(num(n && n.midi, NaN));
          if (!isFinite(midi) || midi < 12 || midi > 108) return;
          var start = num(n.start, 0, 0, len - 0.0001);
          var dur = num(n.duration, 1, 0.0625, len * 2);
          /* 임시표 표시(#, b, ♮) — 소리(midi)는 모델이 이미 반영해 줍니다 */
          var alter = Math.round(num(n.alter, 0, -2, 2));
          var e = alter > 0 ? new Array(alter + 1).join('#') : (alter < 0 ? new Array(-alter + 1).join('b') : '');
          /* 아티큘레이션·붙임줄·슬러 */
          var ar = '';
          var a = String(n.articulation || n.artic || '').toLowerCase();
          if (/staccat|marcato/.test(a)) ar += 'st';
          if (/accent|marcato|strong/.test(a)) ar += 'ac';
          if (/tenuto|detached/.test(a)) ar += 'te';
          if (/fermata/.test(a)) ar += 'fe';
          if (n.tie) ar += 'tie';
          if (n.slur) ar += 'sl';
          var vel = Math.round(num(n.velocity, 0, 0, 127));
          notes.push({
            midi: midi, start: start, dur: dur,
            staff: (n.staff === 2 ? 2 : (n.staff === 1 ? 1 : (clef === 'grand' ? 1 : null))),
            voice: (n.voice === 2 ? 2 : (n.voice === 1 ? 1 : null)),
            e: e, ar: ar, vel: vel || 88
          });
        });
        /* 붙임줄(tie)로 이어진 같은 음은 하나로 잇습니다 */
        var merged = [];
        notes.slice().sort(function (x, y) { return x.start - y.start || x.midi - y.midi; }).forEach(function (n) {
          var prev = null;
          if (n.ar.indexOf('tie') >= 0 || true) {
            for (var q = merged.length - 1; q >= 0 && q >= merged.length - 8; q--) {
              var c = merged[q];
              if (c.midi === n.midi && (c.staff || 0) === (n.staff || 0) &&
                  Math.abs(c.start + c.dur - n.start) < 1e-3) { prev = c; break; }
            }
          }
          if (prev && prev.ar.indexOf('tie') >= 0) {
            prev.dur = Math.min(len * 8, prev.dur + n.dur);
            prev.ar = prev.ar.replace('tie', '') + (n.ar.indexOf('tie') >= 0 ? 'tie' : '');
            return;
          }
          merged.push(n);
        });
        notes = merged;
        /* 셈여림(dynamics) — 마디 안에서 가장 가까운 표시의 세기를 씁니다 */
        var dyn = (data.dynamics || []).filter(function (d) { return d && Math.round(num(d.measure, 0)) === (Math.round(num(m && m.number, mi + 1))); });
        if (dyn.length) {
          notes.forEach(function (n) {
            var best = null;
            dyn.forEach(function (d) {
              var st = num(d.start, 0, 0, 99);
              if (st <= n.start + 0.01 && (!best || st >= best.start)) best = { start: st, type: String(d.type || '') };
            });
            var f = DYN_VEL[best ? best.type : ''] || 0;
            if (f) n.vel = Math.max(8, Math.min(127, Math.round(88 * f)));
          });
        }
        totalNotes += notes.length;
        totalMeasures++;
        /* 1.7.11 — 못갖춘마디(pickup): 첫 마디가 짧으면 그 길이 그대로 둡니다(마디를 늘이지 않음) */
        var made = S.makeMeasure(ts, notes);
        if (mi === 0 && m && m.pickup && notes.length) {
          var sumD = 0;
          notes.forEach(function (n) { if (n.start + n.dur > sumD) sumD = n.start + n.dur; });
          var bq = S.measureLen(ts);
          if (sumD > 0 && sumD < bq - 1e-6) made.ts = ts;   /* ts 는 그대로, 길이만 확인 — 모델은 빈 자리를 쉼표로 채워 연주 */
        }
        var page = Math.max(1, Math.round(num(m && m.page, 1, 1, 999)));
        pageMap.push(page - 1);
        return made;
      });
      if (part.measures.length) score.parts.push(part);
    });

    if (!score.parts.length) throw err('badjson', '악보를 찾지 못했습니다');
    if (!totalNotes) throw err('empty', '음표를 찾지 못했습니다');
    var out = S.normalizeGrandStaffParts ? S.normalizeGrandStaffParts(score) : score;
    out.meta = {
      omr: true, ai: true, model: opts.model || '', play: true,
      pages: Math.max(1, Math.round(num(opts.pages, 1, 1, 999))),
      sheets: Math.max(1, Math.round(num(opts.pages, 1, 1, 999))),
      pagesRead: Math.max(1, Math.round(num(opts.pages, 1, 1, 999))),
      pageMap: pageMap.length ? pageMap : null,
      notes: totalNotes, measures: totalMeasures,
      coverage: 1
    };
    return out;
  }

  /* ------------------------------------------------------------- 인식 실행
     imgs: Image/Canvas 배열. 쪽마다 한 번씩 요청하고 파트를 이어 붙입니다. */
  function recognize(imgs, opts) {
    opts = opts || {};
    if (!enabled() || !key()) return Promise.resolve(null);
    if (!imgs || !imgs.length) return Promise.resolve(null);
    var pages = [];
    var i = 0;
    var merged = null;
    function step() {
      if (i >= imgs.length) return Promise.resolve(merged);
      var idx = i++;
      var image = null;
      try { image = toInline(imgs[idx], opts.maxWidth || 1400); } catch (e) { image = null; }
      if (!image) return step();
      if (opts.onProgress) { try { opts.onProgress(idx, imgs.length); } catch (e) {} }
      return requestModel(image, opts).then(function (r) {
        var data;
        try { data = parseResponse(r.text); }
        catch (e) { throw e; }
        data.parts = Array.isArray(data.parts) ? data.parts.filter(Boolean) : [];
        data.parts.forEach(function (p) { /* 쪽 번호를 붙여 둡니다 */
          if (!p || !Array.isArray(p.measures)) return;
          p.measures.forEach(function (m) { if (m && m.page == null) m.page = idx + 1; });
        });
        if (!merged) merged = data;
        else {
          merged.parts = merged.parts || [];
          data.parts.forEach(function (p, pi) {
            if (!p) return;
            if (!merged.parts[pi]) { merged.parts[pi] = p; return; }
            merged.parts[pi].measures = (merged.parts[pi].measures || []).concat(p.measures || []);
          });
        }
        pages.push(r.model);
        return step();
      }, function (e) {
        /* 첫 쪽부터 실패하면 그대로 알리고, 중간 쪽이면 읽은 데까지만 씁니다 */
        if (!merged) throw e;
        return merged;
      });
    }
    return step().then(function (data) {
      if (!data) return null;
      var score = buildScore(data, {
        title: opts.title, tempo: opts.tempo, pages: Math.max(pages.length, 1),
        model: pages[0] || model()
      });
      return { score: score, model: pages[0] || model(), pages: pages.length, used: usedToday() };
    });
  }

  var api = {
    MODELS: MODELS,
    DEFAULT_MODEL: DEFAULT_MODEL,
    NOTE_FREE_DAY: NOTE_FREE_DAY,
    PROMPT: PROMPT,
    SYSTEM: SYSTEM,
    enabled: enabled, setEnabled: setEnabled,
    key: key, setKey: setKey, clearKey: clearKey, maskKey: maskKey,
    model: model, setModel: setModel,
    state: state, usedToday: usedToday,
    recognize: recognize,
    parseResponse: parseResponse,
    buildScore: buildScore,
    toInline: toInline,
    fetchImpl: null
  };
  global.ScoreAI = api;
})(window);
