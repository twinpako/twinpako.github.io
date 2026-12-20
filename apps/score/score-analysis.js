/* ==========================================================================
   악보 서재 — 업로드 직후 자동 악보 분석 (v1.3.0)
   --------------------------------------------------------------------------
   서재에 악보를 올리면 업로드가 끝난 직후, 화면을 막지 않고 한 곡씩 차례로
   악보를 분석합니다.
     · 사진 · PDF      → OMR 로 읽어 마디·음을 뽑고 곡 데이터로 저장
     · Guitar Pro · 탭 → 이미 읽은 곡 데이터에서 마디·박자·코드 진행을 정리
     · MusicXML · 미디 → 같은 방식으로 마디·박자·코드 진행을 정리
   분석 결과는 곡 기록(piece.analysis)에 남고, 사진·PDF 는 곡 데이터도 함께
   저장해 뷰어·편곡·합주에서 다시 읽지 않고 바로 쓸 수 있습니다.

   바깥으로 내보내는 것: window.ScoreAnalysis
     ScoreAnalysis.enqueue(pieceId)        분석 대기열에 넣기(순서대로 처리)
     ScoreAnalysis.resume()                앱을 다시 열었을 때 남은 것 이어서
     ScoreAnalysis.get(pieceId)            저장된 분석 결과 {meta, song}
     ScoreAnalysis.info(pieceId)           기억하고 있는 분석 상태(동기)
     ScoreAnalysis.saveFromScore(id, sc)   다른 곳에서 만든 분석 결과 저장
     ScoreAnalysis.onChange = fn(id, meta) 분석 상태가 바뀔 때 알림
     ScoreAnalysis.onDone(id, fn)          그 곡 분석이 끝나면 한 번 부르기
   ========================================================================== */
(function (global) {
  'use strict';

  var Sc = global.Score, A = global.Arrange;

  var OMR_VERSION = 5; /* 1.7.11: OMR 122(박자표 2/4·3/4·4/4·6/8 · 붙임줄 병합 · 멀티마디 쉼표 · 속빈머리 headHeightOk 0.30 · 앞 쉼표) — 옛 OMR 결과는 다시 읽는다 */
  var queue = [];
  var queued = {};
  var busy = false;
  var mem = {};          // pieceId -> 마지막으로 안 분석 상태
  var watchers = {};     // pieceId -> [fn]

  function now() { return Math.round(Date.now() / 100) / 10; }
  function errText(e) { return String((e && (e.message || e.reason || e)) || '알 수 없는 문제'); }

  var API = {
    onChange: null,
    onDone: function (id, fn) {
      if (typeof fn !== 'function') return;
      (watchers[id] = watchers[id] || []).push(fn);
    }
  };

  function notify(id, meta) {
    mem[id] = meta;
    if (API.onChange) { try { API.onChange(id, meta); } catch (e) {} }
    var list = watchers[id] || [];
    if (meta && (meta.status === 'done' || meta.status === 'failed')) {
      watchers[id] = [];
      list.forEach(function (fn) { try { fn(meta); } catch (e) {} });
    }
  }

  function engineOf(fileKind) {
    var k = String(fileKind || '').toLowerCase();
    if (k === 'mid' || k === 'midi' || k === 'kar' || k === 'smf') return 'midi';
    if (k === 'xml' || k === 'musicxml' || k === 'mxl') return 'musicxml';
    if (k === 'arrange') return 'arrange';
    if (k === 'pdf' || global.Store.IMG_EXTS.indexOf(k) >= 0) return 'omr';
    return 'tab';
  }

  function chordsOf(score) {
    try {
      var base = A.baseOf(score);
      return (base.chords || []).filter(Boolean).slice(0, 96);
    } catch (e) { return []; }
  }

  function metaOf(score, extra) {
    var st = Sc.stats(score);
    var m = {
      status: 'done', engine: extra.engine, bars: st.bars, notes: st.notes,
      parts: st.parts, tracks: st.parts, tempo: score.tempo || 0,
      ts: score.ts || [4, 4], key: score.key || 0,
      chords: chordsOf(score), play: st.notes > 0, at: now()
    };
    Object.keys(extra).forEach(function (k) { if (k !== 'engine') m[k] = extra[k]; });
    if (extra.engine === 'omr') m.omrVersion = OMR_VERSION;
    return m;
  }

  /* ---------------------------------------------------------------- 분석 */

  async function analyzeTab(piece, kind, label) {
    var song = await global.Store.tabOf(piece.id);
    if (!song || !(song.tracks || []).length) throw new Error('악보 데이터를 찾지 못했습니다');
    var score = Sc.fromSong(song, { title: piece.title, composer: piece.composer });
    var meta = metaOf(score, { engine: kind });
    return { meta: meta, song: null, label: label };
  }

  async function analyzeOmr(piece) {
    var d = await global.api('api/piece/' + piece.id);
    var pages = (d.piece && d.piece.pages_detail) || [];
    if (!pages.length) throw new Error('이 곡에는 읽을 쪽이 없습니다');
    var imgs = [];
    for (var i = 0; i < pages.length; i++) {
      imgs.push(await loadImg(global.Store.pageUrl(pages[i].id)));
    }
    var om = await global.GTO.analyze(imgs, null, { texts: pages.map(function (p) { return p.texts || null; }) });
    /* 1.7.11 — 박자표를 OMR 이 읽은 값으로 (4/4 고정 제거) */
    var score = A.fromOmr(om, {
      title: piece.title, tempo: piece.tempo || 84
    });
    var meta = metaOf(score, {
      engine: 'omr', conf: Math.round((om.conf || 0) * 1000) / 1000,
      pageMap: (score.meta && score.meta.pageMap) || null,
      pageSide: (score.meta && score.meta.pageSide) || null,
      pageSrc: (score.meta && score.meta.pageSrc) || null,
      sheetBars: (score.meta && score.meta.sheetBars) || null,
      sheets: om.sheets || (om.pages || []).length,
      nHeads: om.nHeads || 0,
      pages: (om.pages || []).length,
      pagesRead: om.pagesRead != null ? om.pagesRead : (om.pages || []).filter(function (p) { return p.systems > 0; }).length,
      systems: om.systems ? om.systems.length : 0,
      coverage: Math.round((om.coverage || 0) * 1000) / 1000,
      measureNos: om.measureNos || [],
      tsFound: !!om.tsFound, omrV: om.omrV || 0
    });
    if (!(meta.notes > 0) || !om.play) {
      meta.status = 'failed';
      meta.error = '음을 충분히 읽지 못했습니다';
      meta.play = false;
      return { meta: meta, song: null };
    }
    var song = Sc.scoreToSong(score);
    song.title = piece.title || song.title;
    return { meta: meta, song: song };
  }

  function loadImg(url) {
    return new Promise(function (res, rej) {
      if (!url) { rej(new Error('쪽 그림을 찾지 못했습니다')); return; }
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('쪽 그림을 열지 못했습니다')); };
      im.src = url;
    });
  }

  async function analyzePiece(piece) {
    var kind = engineOf(piece.file_kind);
    if (piece.kind === 'tab') return await analyzeTab(piece, kind, kind);
    return await analyzeOmr(piece);
  }

  /* ---------------------------------------------------------------- 대기열 */

  async function setStatus(id, meta) {
    try { await global.Store.analysisSave(id, meta, null); } catch (e) {}
    notify(id, meta);
  }

  async function runOne(id) {
    var d = await global.api('api/piece/' + id);
    var piece = d.piece;
    if (!piece) throw new Error('곡을 찾지 못했습니다');
    await setStatus(id, { status: 'running', at: now() });
    var out;
    try {
      out = await analyzePiece(piece);
    } catch (e) {
      await setStatus(id, { status: 'failed', error: errText(e), at: now() });
      return;
    }
    try {
      await global.Store.analysisSave(id, out.meta, out.song);
      notify(id, out.meta);
    } catch (e) {
      notify(id, { status: 'failed', error: errText(e), at: now() });
    }
  }

  async function kick() {
    if (busy) return;
    busy = true;
    try {
      while (queue.length) {
        var id = queue.shift();
        delete queued[id];
        try { await runOne(id); } catch (e) {
          notify(id, { status: 'failed', error: errText(e), at: now() });
        }
        /* 한 곡씩 천천히 — 화면 조작이 끊기지 않게 잠깐 쉬어 갑니다 */
        await new Promise(function (r) { setTimeout(r, 60); });
      }
    } finally { busy = false; }
  }

  function enqueue(id, opts) {
    if (!id) return;
    if (queued[id]) return;
    if (opts && opts.force) { /* 다시 분석 */ }
    queued[id] = 1;
    queue.push(id);
    if (!mem[id] || mem[id].status !== 'running') {
      mem[id] = { status: 'queued', at: now() };
      if (API.onChange) { try { API.onChange(id, mem[id]); } catch (e) {} }
    }
    kick();
    return id;
  }

  async function resume() {
    try {
      var ids = await global.Store.analysisPending();
      ids.forEach(function (id) { enqueue(id); });
      return ids.length;
    } catch (e) { return 0; }
  }

  async function get(id) {
    try { return await global.Store.analysisOf(id); }
    catch (e) { return { meta: mem[id] || null, song: null }; }
  }

  function info(id) { return mem[id] || null; }

  /* 뷰어에서 직접 읽은 OMR 결과도 분석 기록으로 남깁니다 */
  async function saveFromScore(id, score, engine) {
    var meta = metaOf(score, {
      engine: engine || 'omr',
      conf: (score.meta && score.meta.conf) || 0,
      pageMap: (score.meta && score.meta.pageMap) || null,
      pageSide: (score.meta && score.meta.pageSide) || null,
      pageSrc: (score.meta && score.meta.pageSrc) || null,
      sheetBars: (score.meta && score.meta.sheetBars) || null
    });
    var song = Sc.scoreToSong(score);
    try {
      await global.Store.analysisSave(id, meta, song);
      notify(id, meta);
    } catch (e) {}
    return meta;
  }

  /* 분석 완료 곡으로 바로 편곡할 때 쓰는 곡 모델 */
  function isStaleOmr(meta) {
    return !!(meta && meta.engine === 'omr' && (meta.omrVersion || 0) < OMR_VERSION);
  }

  async function scoreOf(id, opts) {
    var got = await get(id);
    /* 옛 OMR 분석은 왼손 마디가 뒤에 붙은 채 저장돼 있을 수 있어 쓰지 않는다.
       null을 돌려주면 편곡 쪽이 사진·PDF를 새로 읽는다. */
    if (isStaleOmr(got.meta)) return null;
    if (!got.song || !(got.meta && got.meta.play)) return null;
    var piece = (opts && opts.piece) || {};
    var score = Sc.fromSong(got.song, { title: piece.title, composer: piece.composer });
    score.meta = score.meta || {};
    score.meta.omr = got.meta.engine === 'omr';
    score.meta.auto = true;
    score.meta.pageMap = got.meta.pageMap || null;
    score.meta.pageSide = got.meta.pageSide || null;
    score.meta.pageSrc = got.meta.pageSrc || null;
    score.meta.sheetBars = got.meta.sheetBars || null;
    score.meta.play = true;
    score.meta.chords = got.meta.chords || null;
    return { score: score, meta: got.meta };
  }

  API.enqueue = enqueue;
  API.resume = resume;
  API.get = get;
  API.info = info;
  API.scoreOf = scoreOf;
  API.saveFromScore = saveFromScore;
  API.engineOf = engineOf;
  API.omrVersion = OMR_VERSION;
  API.isStaleOmr = isStaleOmr;
  API.statusLabel = function (meta) {
    if (!meta) return '';
    if (meta.status === 'queued') return '분석 대기';
    if (meta.status === 'running') return '분석 중…';
    if (meta.status === 'failed') return '분석 안 됨';
    return '분석 완료';
  };

  global.ScoreAnalysis = API;
})(window);
