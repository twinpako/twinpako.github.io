/* ==========================================================================
   악보 서재 — 기기 안 저장소 (IndexedDB) 와 파일 변환
   --------------------------------------------------------------------------
   서버 없이 브라우저 안에서만 돌아갑니다.
     pieces : 곡 정보            {id,title,composer,inst,kind,file_kind,pages,tracks,tempo,created,source}
     pages  : 쪽 그림(Blob)      {id,piece_id,idx,blob,w,h}
     tabs   : 탭 곡 데이터(JSON) {id, song}
     kv     : 악기 목록 등 잡동사니 {k,v}

   바깥으로 내보내는 것
     window.api(path, opts)   — 예전 서버 주소를 그대로 받아 주는 함수
     window.Store             — 파일 가져오기·쪽 그림·썸네일·백업
   ========================================================================== */
(function () {
  'use strict';

  var DB_NAME = 'score-library';
  var DB_VER = 1;
  var MAX_PAGE_SIDE = 2600;      // 사진 쪽 긴 변(px) — 가는 오선·마디 번호 숫자를 살린다
  var MAX_PDF_SIDE = 2400;       // PDF 쪽 긴 변(px)
  var JPEG_Q = 0.88;
  var PDF_JPEG_Q = 0.92;         // PDF 는 압축 자국이 오선 판단을 흐려 더 곱게 저장

  var BUILTIN_INSTRUMENTS = ['클래식 기타', '통기타', '피아노', '색소폰', '트럼펫',
                             '플루트', '클라리넷', '바이올린/현악', '관악기', '성악/합창', '기타'];
  var INSTRUMENTS_150 = ['색소폰', '트럼펫', '플루트', '클라리넷'];

  /* ---------------------------------------------------------------- 기본 도구 */

  function uid() {
    var a = new Uint8Array(6);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function now() { return Date.now() / 1000; }
  function fail(msg) { var e = new Error(msg); e.friendly = true; return e; }

  /* ---------------------------------------------------------------- DB 열기 */

  var dbP = null;
  function openDB() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(fail('이 브라우저에서는 기기 저장소를 쓸 수 없습니다.')); return; }
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('pieces')) db.createObjectStore('pieces', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('pages')) {
          var s = db.createObjectStore('pages', { keyPath: 'id' });
          s.createIndex('piece', 'piece_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('tabs')) db.createObjectStore('tabs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      };
      req.onsuccess = function () { res(req.result); };
      req.onerror = function () { rej(req.error || fail('저장소를 열지 못했습니다.')); };
      req.onblocked = function () { rej(fail('다른 창에서 악보 서재를 쓰고 있습니다. 그 창을 닫고 다시 해 주세요.')); };
    });
    return dbP;
  }

  function tx(name, mode) {
    return openDB().then(function (db) { return db.transaction(name, mode).objectStore(name); });
  }
  // 한 트랜잭션 안에서 여러 요청을 한꺼번에
  function bulk(storeName, fn) {
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(storeName, 'readwrite');
        var s = t.objectStore(storeName);
        var out;
        try { out = fn(s); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out); };
        t.onerror = function () { rej(t.error || fail('저장하지 못했습니다.')); };
        t.onabort = function () { rej(t.error || fail('저장하지 못했습니다.')); };
      });
    });
  }
  function getOne(store, key) {
    return tx(store, 'readonly').then(function (s) {
      return new Promise(function (res, rej) {
        var r = s.get(key);
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
    });
  }
  function getAll(store) {
    return tx(store, 'readonly').then(function (s) {
      return new Promise(function (res, rej) {
        var r = s.getAll();
        r.onsuccess = function () { res(r.result || []); };
        r.onerror = function () { rej(r.error); };
      });
    });
  }
  function delKey(store, key) {
    return bulk(store, function (s) { s.delete(key); });
  }

  function kvGet(k, dflt) {
    return getOne('kv', k).then(function (row) { return row ? row.v : dflt; });
  }
  function kvSet(k, v) {
    return bulk('kv', function (s) { s.put({ k: k, v: v }); });
  }

  /* ---------------------------------------------------------------- 악기 */

  function getInstruments() {
    return Promise.all([kvGet('instruments', null), kvGet('instruments150', 0)]).then(function (vals) {
      var list = vals[0], migrated = vals[1];
      if (!Array.isArray(list) || !list.length) {
        list = BUILTIN_INSTRUMENTS.map(function (name, i) { return { id: i + 1, name: name }; });
        return Promise.all([kvSet('instruments', list), kvSet('instruments150', 1)]).then(function () { return list; });
      }
      if (!migrated) {
        var names = {};
        var nextId = 1;
        list.forEach(function (i) { names[i.name] = true; nextId = Math.max(nextId, Number(i.id || 0) + 1); });
        INSTRUMENTS_150.forEach(function (name) {
          if (!names[name]) list.push({ id: nextId++, name: name });
        });
        return Promise.all([kvSet('instruments', list), kvSet('instruments150', 1)]).then(function () { return list; });
      }
      return list;
    });
  }

  /* ---------------------------------------------------------------- 쪽 · 썸네일 그림 */

  var pageURLs = new Map();     // page id  → objectURL
  var thumbURLs = new Map();    // piece id → objectURL
  var pageBlobs = new Map();    // page id  → Blob (편집기에서 바로 쓰려고)

  function revokePage(id) {
    var u = pageURLs.get(id);
    if (u) { try { URL.revokeObjectURL(u); } catch (e) {} pageURLs.delete(id); }
    pageBlobs.delete(id);
  }
  function revokeThumb(pid) {
    var u = thumbURLs.get(pid);
    if (u) { try { URL.revokeObjectURL(u); } catch (e) {} thumbURLs.delete(pid); }
  }

  function pageUrl(id) { return pageURLs.get(id) || ''; }
  function thumbUrl(pid) { return thumbURLs.get(pid) || ''; }

  function warmPages(ids) {
    var todo = ids.filter(function (id) { return !pageURLs.has(id); });
    if (!todo.length) return Promise.resolve();
    return Promise.all(todo.map(function (id) {
      return getOne('pages', id).then(function (rec) {
        if (!rec || !rec.blob) return;
        pageBlobs.set(id, rec.blob);
        pageURLs.set(id, URL.createObjectURL(rec.blob));
      }).catch(function () {});
    }));
  }

  function warmThumbs(pieces) {
    var todo = pieces.filter(function (p) { return p.hasThumb && !thumbURLs.has(p.id); });
    if (!todo.length) return Promise.resolve();
    return Promise.all(todo.map(function (p) {
      return getOne('pieces', p.id).then(function (rec) {
        if (rec && rec.thumb) thumbURLs.set(p.id, URL.createObjectURL(rec.thumb));
        else p.hasThumb = false;
      }).catch(function () {});
    }));
  }

  /* ---------------------------------------------------------------- 그림 만들기 */

  function canvasToBlob(canvas, q) {
    return new Promise(function (res) {
      if (canvas.toBlob) canvas.toBlob(function (b) { res(b); }, 'image/jpeg', q || JPEG_Q);
      else res(null);
    });
  }

  function fitted(w, h, maxSide) {
    var r = Math.min(1, maxSide / Math.max(w, h));
    return [Math.max(1, Math.round(w * r)), Math.max(1, Math.round(h * r))];
  }

  function drawToCanvas(src, w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d', { alpha: false });
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    return c;
  }

  // 사진 한 장 → 쪽 그림(JPEG Blob)
  async function imageToPageBlob(file) {
    var bmp = null;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      bmp = await createImageBitmap(file);
    }
    var wh = fitted(bmp.width, bmp.height, MAX_PAGE_SIDE);
    var c = drawToCanvas(bmp, wh[0], wh[1]);
    if (bmp.close) bmp.close();
    var blob = await canvasToBlob(c, JPEG_Q);
    if (!blob) throw fail('사진을 변환하지 못했습니다.');
    return { blob: blob, w: wh[0], h: wh[1] };
  }

  // PDF 한 쪽 → 쪽 그림
  async function pdfPageToBlob(page) {
    var base = page.getViewport({ scale: 1 });
    var wh = fitted(base.width, base.height, MAX_PDF_SIDE);
    var viewport = page.getViewport({ scale: wh[0] / base.width });
    var c = document.createElement('canvas');
    c.width = Math.round(viewport.width);
    c.height = Math.round(viewport.height);
    var g = c.getContext('2d', { alpha: false });
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: viewport, background: '#ffffff' }).promise;
    var blob = await canvasToBlob(c, PDF_JPEG_Q);
    if (!blob) throw fail('PDF 쪽을 그림으로 만들지 못했습니다.');
    /* 벡터 PDF(악보 프로그램 출력)면 글자 정보를 함께 뽑아 둔다.
       마디 번호·제목 같은 글자를 그림에서 추측하지 않고 정확히 판단할 수 있다.
       좌표는 쪽 폭·높이를 1로 본 비율. 스캔 PDF 면 비어 있다. */
    var texts = null;
    try {
      var tc = await page.getTextContent();
      var items = [];
      (tc.items || []).forEach(function (it) {
        var str = String(it.str || '').trim();
        if (!str || !it.transform) return;
        var pt = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
        var fh = Math.hypot(it.transform[2], it.transform[3]) * (viewport.scale || 1);
        items.push({
          str: str.slice(0, 60),
          x: Math.round((pt[0] / c.width) * 10000) / 10000,
          y: Math.round((pt[1] / c.height) * 10000) / 10000,
          w: Math.round(((it.width || 0) * (viewport.scale || 1) / c.width) * 10000) / 10000,
          h: Math.round((fh / c.height) * 10000) / 10000
        });
      });
      if (items.length) texts = items.slice(0, 400);
    } catch (e) { texts = null; }
    return { blob: blob, w: c.width, h: c.height, texts: texts };
  }

  /* 편곡·합주에서 PDF 를 바로 사진처럼 쓸 수 있게 쪽 그림으로 */
  async function pdfToImages(file, maxPages) {
    var doc = await openPdf(file);
    var out = [];
    /* 기본은 ‘모든 쪽’ — 아주 긴 책도 끝까지 읽도록 60쪽까지 처리합니다. */
    var n = Math.min(doc.numPages, Math.max(1, maxPages || 60));
    var texts = [];
    for (var i = 1; i <= n; i++) {
      var page = await doc.getPage(i);
      var r = await pdfPageToBlob(page);
      page.cleanup && page.cleanup();
      out.push(r.blob);
      texts.push(r.texts || null);
    }
    out.texts = texts;
    return out;
  }

  /* ---------------------------------------------------------------- 손필기(쪽별) */
  /* 쪽 그림 위에 그린 획을 쪽 단위로 보관합니다. 좌표는 쪽 폭·높이를 1로 본
     비율(0~1)이라 양면 분리·1/2쪽 보기·반쪽 넘기기 어디서든 같은 자리에 그렸습니다. */
  function inkKey(pieceId, pageId) { return 'ink:' + pieceId + ':' + pageId; }
  function inkGet(pieceId, pageId) {
    return kvGet(inkKey(pieceId, pageId), null).then(function (v) {
      return (v && Array.isArray(v.strokes)) ? v : { strokes: [] };
    });
  }
  function inkSet(pieceId, pageId, data) {
    var strokes = (data && data.strokes) || [];
    if (!strokes.length) return delKey('kv', inkKey(pieceId, pageId));
    return kvSet(inkKey(pieceId, pageId), { strokes: strokes, at: now() });
  }
  function inkClearPiece(pieceId) {
    return openDB().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction('kv', 'readwrite');
        var s = t.objectStore('kv');
        var pre = 'ink:' + pieceId + ':';
        s.openCursor().onsuccess = function (e) {
          var c = e.target.result;
          if (!c) return;
          if (typeof c.key === 'string' && c.key.indexOf(pre) === 0) c.delete();
          c.continue();
        };
        t.oncomplete = function () { res({ ok: true }); };
        t.onerror = function () { res({ ok: false }); };
      });
    });
  }

  async function makeThumb(blob) {
    var bmp = await createImageBitmap(blob);
    var wh = fitted(bmp.width, bmp.height, 360);
    var c = drawToCanvas(bmp, wh[0], wh[1]);
    if (bmp.close) bmp.close();
    return await canvasToBlob(c, 0.72);
  }

  /* ---------------------------------------------------------------- pdf.js */

  var pdfReady = null;
  function loadPdf() {
    if (pdfReady) return pdfReady;
    pdfReady = new Promise(function (res, rej) {
      var tries = 0;
      (function wait() {
        if (window.pdfjsLib) {
          try {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = window.__AKBO_PDF_WORKER_URL || 'vendor/pdf.worker.min.js';
          } catch (e) {}
          res(window.pdfjsLib);
          return;
        }
        if (++tries > 80) { rej(fail('PDF 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.')); return; }
        setTimeout(wait, 120);
      })();
    });
    return pdfReady;
  }

  async function openPdf(file) {
    var lib = await loadPdf();
    var buf = await file.arrayBuffer();
    return await lib.getDocument({ data: buf, isEvalSupported: false }).promise;
  }

  /* ---------------------------------------------------------------- 곡 만들기 */

  function extOf(name) {
    var m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }
  var TAB_EXTS = ['gp3', 'gp4', 'gp5', 'gpx', 'gp', 'tg', 'tab', 'txt',
                  'xml', 'musicxml', 'mxl', 'mid', 'midi', 'kar'];

  /* 탭(Guitar Pro·TuxGuitar·텍스트) · MusicXML · 미디를 모두 같은 곡 모양으로 */
  async function parseTabLike(buf, name) {
    var ext = extOf(name);
    var Sc = window.Score;
    if ((ext === 'mid' || ext === 'midi' || ext === 'kar') && Sc) {
      return Sc.scoreToSong(Sc.fromMidi(buf, name));
    }
    if ((ext === 'xml' || ext === 'musicxml') && Sc) {
      var text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
      return Sc.scoreToSong(Sc.fromMusicXML(text, name));
    }
    if (ext === 'mxl' && Sc && window.TabParse && window.TabParse.readZip) {
      var entries = await window.TabParse.readZip(new Uint8Array(buf));
      var pick = entries.filter(function (e) { return /\.xml$/i.test(e.name); })
        .sort(function (a, b) { return a.name.length - b.name.length; })[0];
      if (pick) {
        var t2 = new TextDecoder('utf-8').decode(pick.bytes);
        return Sc.scoreToSong(Sc.fromMusicXML(t2, name));
      }
    }
    return await window.TabParse.parseTab(buf, name);
  }
  var IMG_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

  function naturalCmp(a, b) {
    return String(a).localeCompare(String(b), 'ko', { numeric: true, sensitivity: 'base' });
  }

  async function addScorePiece(opts) {
    // opts: {id?, title, composer, inst, source, files:[{name,file}], append}
    var pieceId = opts.id;
    var created = now();
    if (!pieceId) {
      pieceId = uid();
      var piece = {
        id: pieceId,
        title: (opts.title || '').slice(0, 120) || '이름 없는 악보',
        composer: (opts.composer || '').slice(0, 120),
        inst: opts.inst || null,
        kind: 'score',
        file_kind: opts.file_kind || 'pdf',
        pages: 0,
        tracks: 0,
        tempo: 0,
        created: created,
        source: opts.source || '',
        hasThumb: false,
        analysis: { status: 'queued', at: created }
      };
      await bulk('pieces', function (s) { s.put(piece); });
    }
    var existing = (await pagesOf(pieceId)).length;
    var idx = existing;
    var added = 0;
    var progress = opts.onProgress || function () {};
    var totalFiles = opts.files.length;

    for (var fi = 0; fi < totalFiles; fi++) {
      var f = opts.files[fi];
      var ext = extOf(f.name);
      if (ext === 'pdf') {
        progress(fi / totalFiles, 'PDF 읽는 중 · ' + f.name);
        var doc = await openPdf(f.file);
        for (var p = 1; p <= doc.numPages; p++) {
          progress((fi + (p - 1) / doc.numPages) / totalFiles, f.name + ' · ' + p + '/' + doc.numPages + '쪽');
          var page = await doc.getPage(p);
          var made = await pdfPageToBlob(page);
          page.cleanup && page.cleanup();
          await bulk('pages', function (s) {
            s.put({ id: uid(), piece_id: pieceId, idx: idx++, blob: made.blob, w: made.w, h: made.h, texts: made.texts || null });
          });
          added++;
        }
        try { doc.destroy(); } catch (e) {}
      } else {
        progress(fi / totalFiles, f.name + ' 변환 중');
        var img = await imageToPageBlob(f.file);
        await bulk('pages', function (s) {
          s.put({ id: uid(), piece_id: pieceId, idx: idx++, blob: img.blob, w: img.w, h: img.h });
        });
        added++;
      }
    }

    var total = existing + added;
    var first = (await pagesOf(pieceId))[0];
    var thumb = null;
    if (first) {
      try {
        thumb = await makeThumb(first.blob);
        thumbURLs.delete(pieceId);
      } catch (e) {}
    }
    await bulk('pieces', function (s) {
      var req = s.get(pieceId);
      req.onsuccess = function () {
        var rec = req.result;
        if (!rec) return;
        rec.pages = total;
        if (thumb) { rec.thumb = thumb; rec.hasThumb = true; }
        if (opts.title && rec.title === '이름 없는 악보') rec.title = opts.title.slice(0, 120);
        s.put(rec);
      };
    });
    return { id: pieceId, pages: total, added: added };
  }

  async function addTabPiece(opts) {
    // opts: {name, file, title, composer, inst}
    var name = opts.name || 'tab';
    var song;
    try {
      var buf = await opts.file.arrayBuffer();
      song = await parseTabLike(buf, name);
    } catch (e) {
      throw fail('탭을 읽지 못했습니다: ' + (e && e.message ? e.message : e));
    }
    if (!song || !(song.tracks || []).length) throw fail('탭에서 트랙을 찾지 못했습니다.');
    if (opts.title) song.title = opts.title;
    if (opts.composer) song.artist = opts.composer;
    if (!song.title) song.title = String(name).replace(/\.[^.]+$/, '');
    var id = uid();
    var piece = {
      id: id,
      title: song.title || '이름 없는 탭',
      composer: song.artist || '',
      inst: opts.inst || null,
      kind: 'tab',
      file_kind: extOf(name) || 'txt',
      pages: 0,
      tracks: song.tracks.length,
      tempo: song.tempo || 0,
      created: now(),
      source: name,
      hasThumb: false,
      analysis: { status: 'queued', at: now() }
    };
    await bulk('pieces', function (s) { s.put(piece); });
    await bulk('tabs', function (s) { s.put({ id: id, song: song }); });
    return { id: id, kind: 'tab', title: piece.title, tracks: piece.tracks };
  }

  /* 편곡·합주 결과처럼 곡 데이터를 바로 한 곡으로 저장합니다 */
  async function addSongPiece(opts) {
    opts = opts || {};
    var song = opts.song;
    if (!song || !(song.tracks || []).length) throw fail('저장할 악보가 없습니다.');
    if (opts.title) song.title = opts.title;
    if (opts.composer) song.artist = opts.composer;
    var id = uid();
    var piece = {
      id: id,
      title: song.title || '편곡',
      composer: song.artist || '',
      inst: opts.inst || null,
      kind: 'tab',
      file_kind: opts.file_kind || 'arrange',
      pages: 0,
      tracks: song.tracks.length,
      tempo: song.tempo || 0,
      created: now(),
      source: opts.source || '편곡·합주',
      hasThumb: false
    };
    await bulk('pieces', function (s) { s.put(piece); });
    await bulk('tabs', function (s) { s.put({ id: id, song: song }); });
    return { id: id, kind: 'tab', title: piece.title, tracks: piece.tracks };
  }

  /* ------------------------------------------------------------ 자동 분석 */

  /* 업로드 직후 돌린 악보 분석 결과를 곡 기록에 붙입니다.
     meta = {status:'queued'|'running'|'done'|'failed', engine, bars, notes, parts,
             tempo, ts, key, chords, conf, play, pageMap, at, error} */
  async function analysisSave(id, meta, song) {
    var piece = await getOne('pieces', id);
    if (!piece) throw fail('곡을 찾지 못했습니다.');
    piece.analysis = meta;
    if (meta && meta.tempo) piece.tempo = meta.tempo;
    if (meta && meta.tracks) piece.tracks = meta.tracks;
    await bulk('pieces', function (s) { s.put(piece); });
    /* 사진·PDF 는 분석한 곡 데이터를 따로 넣어 두면 편곡·합주에서 바로 씁니다.
       (탭·MusicXML·미디는 원래 곡 데이터가 있으므로 덮어쓰지 않습니다) */
    if (song && piece.kind !== 'tab') {
      await bulk('tabs', function (s) { s.put({ id: id, song: song, meta: meta }); });
    }
    return { ok: true };
  }

  async function analysisOf(id) {
    var piece = await getOne('pieces', id);
    var row = await getOne('tabs', id);
    return {
      kind: piece ? piece.kind : null,
      meta: (piece && piece.analysis) || (row && row.meta) || null,
      song: (row && row.song) || null
    };
  }

  async function analysisPending() {
    var pieces = await getAll('pieces');
    return pieces.filter(function (p) {
      var a = p.analysis;
      return a && (a.status === 'queued' || a.status === 'running' ||
        (a.engine === 'omr' && a.status === 'done' && (a.omrVersion || 0) < 6 /* score-analysis.js OMR_VERSION 과 동기 */));
    }).map(function (p) { return p.id; });
  }

  /* ---------------------------------------------------------------- 조회 */

  async function pagesOf(pieceId) {
    var db = await openDB();
    return await new Promise(function (res, rej) {
      var t = db.transaction('pages', 'readonly');
      var s = t.objectStore('pages');
      var r = s.index('piece').getAll(pieceId);
      r.onsuccess = function () {
        var list = (r.result || []).slice();
        list.sort(function (a, b) { return a.idx - b.idx; });
        res(list);
      };
      r.onerror = function () { rej(r.error); };
    });
  }

  // 화면에 보여 줄 때 blob 은 빼고 보냅니다(카드·목록이 가벼워야 해서)
  function slimPage(p) { return { id: p.id, idx: p.idx, texts: p.texts || null }; }

  async function apiLoad() {
    var instruments = await getInstruments();
    var pieces = await getAll('pieces');
    pieces.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
    var counts = {};
    pieces.forEach(function (p) {
      var k = p.inst == null ? 'none' : String(p.inst);
      counts[k] = (counts[k] || 0) + 1;
    });
    var slim = pieces.map(function (p) {
      return {
        id: p.id, title: p.title || '', composer: p.composer || '',
        inst: p.inst, kind: p.kind, file_kind: p.file_kind,
        pages: p.pages || 0, tracks: p.tracks || 0, tempo: p.tempo || 0,
        created: p.created || 0, hasThumb: !!p.hasThumb,
        analysis: p.analysis ? {
          status: p.analysis.status, engine: p.analysis.engine || '',
          bars: p.analysis.bars || 0, notes: p.analysis.notes || 0,
          parts: p.analysis.parts || 0, play: !!p.analysis.play,
          conf: p.analysis.conf || 0, at: p.analysis.at || 0
        } : null
      };
    });
    instruments = instruments.map(function (it) {
      return { id: it.id, name: it.name, count: counts[String(it.id)] || 0 };
    });
    await warmThumbs(slim);
    return { ok: true, instruments: instruments, pieces: slim };
  }

  async function apiPiece(id) {
    var p = await getOne('pieces', id);
    if (!p) throw fail('곡을 찾지 못했습니다.');
    var pages = await pagesOf(id);
    var out = {
      id: p.id, title: p.title || '', composer: p.composer || '', inst: p.inst,
      kind: p.kind, file_kind: p.file_kind, pages: pages.length,
      tracks: p.tracks || 0, tempo: p.tempo || 0, created: p.created || 0,
      analysis: p.analysis || null,
      pages_detail: pages.map(slimPage)
    };
    if (p.kind === 'tab') {
      var row = await getOne('tabs', id);
      var song = row && row.song;
      if (song) {
        out.title = song.title || out.title;
        out.composer = song.artist || out.composer;
        out.tempo = song.tempo || out.tempo;
        out.tracks_detail = (song.tracks || []).map(function (t, i) {
          return { name: t.name || ('트랙 ' + (i + 1)), strings: (t.strings || []).length, measures: (t.measures || []).length };
        });
      }
    }
    await warmPages(out.pages_detail.map(function (x) { return x.id; }));
    return { ok: true, piece: out };
  }

  async function apiTabInfo(id) {
    var row = await getOne('tabs', id);
    if (!row || !row.song) throw fail('탭 데이터를 찾지 못했습니다.');
    var song = row.song;
    return {
      ok: true, title: song.title || '', artist: song.artist || '',
      tempo: song.tempo || 120, source: song.source || '',
      tracks: (song.tracks || []).map(function (t, i) {
        return {
          i: i, name: t.name || ('트랙 ' + (i + 1)),
          strings: (t.strings || []).length, tuning: t.strings || [],
          measures: (t.measures || []).length
        };
      })
    };
  }

  async function apiTabTrack(id, trackIdx, from, count) {
    var row = await getOne('tabs', id);
    if (!row || !row.song) throw fail('탭 데이터를 찾지 못했습니다.');
    var tracks = row.song.tracks || [];
    if (trackIdx < 0 || trackIdx >= tracks.length) throw fail('트랙 번호가 범위를 벗어났습니다.');
    var t = tracks[trackIdx];
    var measures = t.measures || [];
    var start = Math.max(0, from | 0);
    var take = Math.min(64, Math.max(1, count | 0));
    var part = measures.slice(start, start + take);
    return {
      ok: true, from_: start, count: part.length, total: measures.length,
      name: t.name || '', strings: t.strings || [], frets: t.frets || 24,
      measures: part
    };
  }

  /* ---------------------------------------------------------------- 고치기 · 지우기 */

  async function apiPieceUpdate(id, body) {
    var changed = false;
    await bulk('pieces', function (s) {
      var req = s.get(id);
      req.onsuccess = function () {
        var rec = req.result;
        if (!rec) return;
        if ('title' in body) rec.title = String(body.title || '').trim().slice(0, 120);
        if ('composer' in body) rec.composer = String(body.composer || '').trim().slice(0, 120);
        if ('inst' in body) rec.inst = body.inst ? Number(body.inst) : null;
        s.put(rec);
        changed = true;
      };
    });
    if (!changed) throw fail('곡을 찾지 못했습니다.');
    return { ok: true };
  }

  async function apiPieceDelete(id) {
    var pages = await pagesOf(id);
    pages.forEach(function (p) { revokePage(p.id); });
    revokeThumb(id);
    await new Promise(function (res, rej) {
      openDB().then(function (db) {
        var t = db.transaction(['pieces', 'pages', 'tabs'], 'readwrite');
        t.objectStore('pieces').delete(id);
        var ip = t.objectStore('pages').index('piece');
        var cur = ip.openKeyCursor(IDBKeyRange.only(id));
        cur.onsuccess = function () {
          var c = cur.result;
          if (c) { t.objectStore('pages').delete(c.primaryKey); c.continue(); }
        };
        t.objectStore('tabs').delete(id);
        t.oncomplete = res;
        t.onerror = function () { rej(t.error); };
      }).catch(rej);
    });
    return { ok: true };
  }

  async function apiReorder(id, order) {
    var pages = await pagesOf(id);
    if (pages.length !== order.length) throw fail('쪽 목록이 맞지 않습니다.');
    var map = new Map(pages.map(function (p) { return [p.id, p]; }));
    for (var i = 0; i < order.length; i++) if (!map.has(order[i])) throw fail('쪽 목록이 맞지 않습니다.');
    await bulk('pages', function (s) {
      order.forEach(function (pid, i) {
        var rec = map.get(pid);
        rec.idx = i;
        s.put(rec);
      });
    });
    return { ok: true };
  }

  async function apiPageDelete(pageId) {
    var rec = await getOne('pages', pageId);
    if (!rec) throw fail('쪽을 찾지 못했습니다.');
    var siblings = await pagesOf(rec.piece_id);
    if (siblings.length <= 1) throw fail('마지막 한 쪽은 지울 수 없습니다. 곡을 지워 주세요.');
    revokePage(pageId);
    await delKey('pages', pageId);
    var left = siblings.filter(function (p) { return p.id !== pageId; });
    await bulk('pages', function (s) {
      left.forEach(function (p, i) { p.idx = i; s.put(p); });
    });
    var piece = await getOne('pieces', rec.piece_id);
    if (piece) {
      piece.pages = left.length;
      // 첫 쪽이 바뀌었으면 썸네일 새로
      revokeThumb(piece.id);
      try {
        var t = await makeThumb(left[0].blob);
        if (t) { piece.thumb = t; piece.hasThumb = true; }
        else piece.hasThumb = false;
      } catch (e) { piece.hasThumb = false; }
      await bulk('pieces', function (s) { s.put(piece); });
    }
    return { ok: true, left: left.length };
  }

  async function apiInstrumentAdd(name) {
    name = String(name || '').trim().slice(0, 24);
    if (!name) throw fail('악기 이름을 적어 주세요.');
    var list = await getInstruments();
    var found = list.find(function (i) { return i.name === name; });
    if (found) return { ok: true, id: found.id };
    var id = list.reduce(function (m, i) { return Math.max(m, i.id); }, 0) + 1;
    list.push({ id: id, name: name });
    await kvSet('instruments', list);
    return { ok: true, id: id };
  }

  async function apiInstrumentEdit(id, body) {
    var list = await getInstruments();
    var it = list.find(function (i) { return i.id === Number(id); });
    if (!it) throw fail('악기를 찾지 못했습니다.');
    if (body && body.delete) {
      var pieces = await getAll('pieces');
      var move = body.move_to ? Number(body.move_to) : 0;
      await bulk('pieces', function (s) {
        pieces.forEach(function (p) {
          if (p.inst === Number(id)) { p.inst = move || null; s.put(p); }
        });
      });
      await kvSet('instruments', list.filter(function (i) { return i.id !== Number(id); }));
      return { ok: true };
    }
    var name = String((body && body.name) || '').trim().slice(0, 24);
    if (!name) throw fail('이름을 적어 주세요.');
    it.name = name;
    await kvSet('instruments', list);
    return { ok: true };
  }

  /* ---------------------------------------------------------------- 업로드 */

  // body: {uploads:[{name,file}], mode:'new'|'append', piece_id, title, composer, inst}
  // progress: (0~1, 설명)
  async function finishUpload(body, progress) {
    var uploads = (body.uploads || []).filter(function (u) { return u && u.file; });
    if (!uploads.length) throw fail('올릴 파일이 없습니다.');
    var report = progress || function () {};
    var first = uploads[0];
    var ext = extOf(first.name);
    var isTab = TAB_EXTS.indexOf(ext) >= 0;

    if (isTab) {
      if (uploads.length > 1) throw fail('탭 파일은 한 개씩 올려 주세요.');
      report(0.05, '탭 읽는 중 · ' + first.name);
      var made = await addTabPiece({
        name: first.name, file: first.file,
        title: body.title, composer: body.composer, inst: body.inst
      });
      report(1, '완료');
      return made;
    }

    var mode = body.mode === 'append' ? 'append' : 'new';
    var pieceId = mode === 'append' ? body.piece_id : null;
    if (mode === 'append') {
      var target = await getOne('pieces', pieceId);
      if (!target || target.kind !== 'score') throw fail('쪽을 더할 곡을 찾지 못했습니다.');
    }
    var title = (body.title || '').trim();
    if (!title) title = String(first.name).replace(/\.[^.]+$/, '').slice(0, 80);
    var res = await addScorePiece({
      id: pieceId,
      title: title,
      composer: body.composer,
      inst: body.inst,
      source: first.name,
      file_kind: ext,
      files: uploads,
      onProgress: report
    });
    report(1, '완료');
    return { ok: true, id: res.id, kind: 'score', pages: res.pages, added: res.added };
  }

  /* ---------------------------------------------------------------- 저장 공간 */

  async function storageInfo() {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    try {
      var est = await navigator.storage.estimate();
      return { usage: est.usage || 0, quota: est.quota || 0, persisted: navigator.storage.persisted ? await navigator.storage.persisted() : false };
    } catch (e) { return null; }
  }
  async function askPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
    } catch (e) {}
    return false;
  }

  /* ---------------------------------------------------------------- 백업 */

  async function exportBackup() {
    var pieces = await getAll('pieces');
    var pages = await getAll('pages');
    var tabs = await getAll('tabs');
    var instruments = await getInstruments();
    /* 쪽별 손필기도 함께 담습니다(백업·복원에서 사라지지 않게) */
    var inks = await new Promise(function (res) {
      openDB().then(function (db) {
        var s = db.transaction('kv', 'readonly').objectStore('kv');
        var out = [];
        var req = s.openCursor();
        req.onsuccess = function (e) {
          var c = e.target.result;
          if (!c) return res(out);
          if (typeof c.key === 'string' && c.key.indexOf('ink:') === 0) {
            out.push({ key: c.key, v: c.value && c.value.v });
          }
          c.continue();
        };
        req.onerror = function () { res(out); };
      }).catch(function () { res([]); });
    });
    function b64(blob) {
      return new Promise(function (res) {
        if (!blob) return res('');
        var fr = new FileReader();
        fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
        fr.readAsDataURL(blob);
      });
    }
    var outPages = [];
    for (var i = 0; i < pages.length; i++) {
      outPages.push({
        id: pages[i].id, piece_id: pages[i].piece_id, idx: pages[i].idx,
        w: pages[i].w, h: pages[i].h, type: pages[i].blob ? pages[i].blob.type : 'image/jpeg',
        data: await b64(pages[i].blob)
      });
    }
    var outPieces = [];
    for (var j = 0; j < pieces.length; j++) {
      var p = pieces[j];
      outPieces.push({
        id: p.id, title: p.title, composer: p.composer, inst: p.inst, kind: p.kind,
        file_kind: p.file_kind, pages: p.pages, tracks: p.tracks, tempo: p.tempo,
        created: p.created, source: p.source,
        analysis: p.analysis || null,
        thumb: p.thumb ? { type: p.thumb.type, data: await b64(p.thumb) } : null
      });
    }
    return {
      app: 'score-library', version: 1, at: new Date().toISOString(),
      instruments: instruments, pieces: outPieces, pages: outPages,
      inks: inks,
      tabs: tabs.map(function (t) { return { id: t.id, song: t.song }; })
    };
  }

  function b64ToBlob(data, type) {
    var bin = atob(data || '');
    var n = bin.length;
    var u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: type || 'application/octet-stream' });
  }

  async function importBackup(obj) {
    if (!obj || obj.app !== 'score-library') throw fail('악보 서재 백업 파일이 아닙니다.');
    var pieces = obj.pieces || [], pages = obj.pages || [], tabs = obj.tabs || [];
    pageURLs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    thumbURLs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    pageURLs.clear(); thumbURLs.clear(); pageBlobs.clear();
    await new Promise(function (res, rej) {
      openDB().then(function (db) {
        var t = db.transaction(['pieces', 'pages', 'tabs'], 'readwrite');
        t.objectStore('pieces').clear();
        t.objectStore('pages').clear();
        t.objectStore('tabs').clear();
        t.oncomplete = res;
        t.onerror = function () { rej(t.error); };
      }).catch(rej);
    });
    if (Array.isArray(obj.instruments) && obj.instruments.length) await kvSet('instruments', obj.instruments);
    await bulk('pieces', function (s) {
      pieces.forEach(function (p) {
        var rec = {
          id: p.id, title: p.title || '', composer: p.composer || '', inst: p.inst || null,
          kind: p.kind || 'score', file_kind: p.file_kind || '', pages: p.pages || 0,
          tracks: p.tracks || 0, tempo: p.tempo || 0, created: p.created || 0,
          source: p.source || '', hasThumb: !!(p.thumb && p.thumb.data),
          analysis: p.analysis || null
        };
        if (p.thumb && p.thumb.data) rec.thumb = b64ToBlob(p.thumb.data, p.thumb.type || 'image/jpeg');
        s.put(rec);
      });
    });
    await bulk('pages', function (s) {
      pages.forEach(function (g) {
        s.put({
          id: g.id, piece_id: g.piece_id, idx: g.idx || 0, w: g.w || 0, h: g.h || 0,
          blob: b64ToBlob(g.data, g.type || 'image/jpeg')
        });
      });
    });
    await bulk('tabs', function (s) {
      tabs.forEach(function (t) { if (t && t.id && t.song) s.put({ id: t.id, song: t.song }); });
    });
    if (Array.isArray(obj.inks) && obj.inks.length) {
      await bulk('kv', function (s) {
        obj.inks.forEach(function (row) {
          if (row && typeof row.key === 'string' && row.key.indexOf('ink:') === 0) s.put({ k: row.key, v: row.v });
        });
      });
    }
    await kvSet('seeded', 1);
    return { ok: true, pieces: pieces.length, pages: pages.length };
  }

  async function clearAll() {
    pageURLs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    thumbURLs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    pageURLs.clear(); thumbURLs.clear(); pageBlobs.clear();
    await new Promise(function (res, rej) {
      openDB().then(function (db) {
        var t = db.transaction(['pieces', 'pages', 'tabs', 'kv'], 'readwrite');
        t.objectStore('pieces').clear();
        t.objectStore('pages').clear();
        t.objectStore('tabs').clear();
        t.objectStore('kv').clear();
        t.oncomplete = res; t.onerror = function () { rej(t.error); };
      }).catch(rej);
    });
    await kvSet('seeded', 0);
    await seedIfEmpty();
    return { ok: true };
  }

  /* ---------------------------------------------------------------- 첫 화면 채우기 */

  var SAMPLE_TAB = 'TITLE: 아르페지오 연습 (샘플)\n' +
    'ARTIST: 샘플\n' +
    '\n' +
    'e|-------0-------0-------0-------0-|\n' +
    'B|-----1---1---1---1---1---1---1---|\n' +
    'G|---2-------2-------2-------2-----|\n' +
    'D|-2-------2-------2-------2-------|\n' +
    'A|---------------------------------|\n' +
    'E|---------------------------------|\n';

  async function seedIfEmpty() {
    var pieces = await getAll('pieces');
    if (pieces.length) { if (!(await kvGet('seeded', 0))) await kvSet('seeded', 1); return; }
    if (await kvGet('seeded', 0)) return;
    {
      try {
        var file = new File([SAMPLE_TAB], '아르페지오 연습 (샘플).tab', { type: 'text/plain' });
        var song = await window.TabParse.parseTab(await file.arrayBuffer(), file.name);
        song.title = '아르페지오 연습 (샘플)';
        song.artist = '샘플';
        var id = uid();
        await bulk('pieces', function (s) {
          s.put({
            id: id, title: song.title, composer: song.artist, inst: 1, kind: 'tab',
            file_kind: 'tab', pages: 0, tracks: (song.tracks || []).length,
            tempo: song.tempo || 0, created: now() - 1, source: file.name, hasThumb: false
          });
        });
        await bulk('tabs', function (s) { s.put({ id: id, song: song }); });
        await kvSet('seeded', 1);
      } catch (e) {
        console.warn('샘플을 만들지 못했습니다', e);
      }
    }
  }

  /* ---------------------------------------------------------------- api 가짜 서버 */

  function parseBody(opts) {
    if (!opts || !opts.body) return {};
    try { return JSON.parse(opts.body); } catch (e) { return {}; }
  }

  async function api(path, opts) {
    opts = opts || {};
    var method = (opts.method || 'GET').toUpperCase();
    var url = String(path || '');
    var qs = '';
    var qi = url.indexOf('?');
    if (qi >= 0) { qs = url.slice(qi + 1); url = url.slice(0, qi); }
    var parts = url.split('/').filter(Boolean);   // ['api','piece','abc','pages','reorder']
    if (parts[0] !== 'api') throw fail('알 수 없는 요청입니다.');
    var body = parseBody(opts);

    // api/load
    if (parts[1] === 'load') return await apiLoad();

    // api/piece/...
    if (parts[1] === 'piece' && parts[2]) {
      var pid = decodeURIComponent(parts[2]);
      if (parts[3] === 'delete') return await apiPieceDelete(pid);
      if (parts[3] === 'pages' && parts[4] === 'reorder') {
        return await apiReorder(pid, (body.order || []));
      }
      if (method === 'DELETE') return await apiPieceDelete(pid);
      if (method === 'POST') return await apiPieceUpdate(pid, body);
      return await apiPiece(pid);
    }

    // api/page/{id} DELETE
    if (parts[1] === 'page' && parts[2]) return await apiPageDelete(decodeURIComponent(parts[2]));

    // api/tab/{id}[/{track}]
    if (parts[1] === 'tab' && parts[2]) {
      if (parts[3] == null) return await apiTabInfo(decodeURIComponent(parts[2]));
      var q = new URLSearchParams(qs);
      return await apiTabTrack(decodeURIComponent(parts[2]), parseInt(parts[3], 10) || 0,
        parseInt(q.get('from') || '0', 10) || 0, parseInt(q.get('count') || '24', 10) || 24);
    }

    // api/analysis/...
    if (parts[1] === 'analysis') {
      if (parts[2] === 'pending') return { ok: true, ids: await analysisPending() };
      var aid = decodeURIComponent(parts[2] || '');
      if (method === 'POST') return await analysisSave(aid, body.meta || body, body.song || null);
      return await analysisOf(aid);
    }

    // api/instrument
    if (parts[1] === 'instrument') {
      if (parts[2] == null) return await apiInstrumentAdd(body.name);
      return await apiInstrumentEdit(parts[2], body);
    }

    // api/upload/finish (파일 객체를 넘길 때는 Store.finishUpload 직접 호출)
    if (parts[1] === 'upload' && parts[2] === 'finish') return await finishUpload(body, null);

    throw fail('알 수 없는 요청입니다: ' + path);
  }

  /* ---------------------------------------------------------------- 내보내기 */

  window.api = api;
  window.Store = {
    open: openDB,
    pageUrl: pageUrl,
    thumbUrl: thumbUrl,
    warmPages: warmPages,
    warmThumbs: warmThumbs,
    lazyPage: function (id) { return pageBlobs.get(id) || null; },
    finishUpload: finishUpload,
    seedIfEmpty: seedIfEmpty,
    storageInfo: storageInfo,
    askPersist: askPersist,
    exportBackup: exportBackup,
    importBackup: importBackup,
    clearAll: clearAll,
    imageToPageBlob: imageToPageBlob,
    makeThumb: makeThumb,
    addScorePiece: addScorePiece,
    addTabPiece: addTabPiece,
    addSongPiece: addSongPiece,
    analysisSave: analysisSave,
    analysisOf: analysisOf,
    analysisPending: analysisPending,
    pdfToImages: pdfToImages,
    inkOf: inkGet,
    inkSave: inkSet,
    inkClearPiece: inkClearPiece,
    pagesOf: pagesOf,
    tabOf: function (id) {
      return getOne('tabs', id).then(function (row) { return (row && row.song) || null; });
    },
    TAB_EXTS: TAB_EXTS,
    IMG_EXTS: IMG_EXTS,
    extOf: extOf,
    naturalCmp: naturalCmp,
    uid: uid
  };
})();
