/* ============================================================================
   ANDROID APP BRIDGE
   ----------------------------------------------------------------------------
   설치형 앱(assets/index.html)에서만 동작합니다.
   웹 버전(GitHub Pages)에는 window.AndroidBridge 가 없으므로 이 블록은 즉시 끝나고,
   플레이어는 원래 코드 그대로 움직입니다.
   ========================================================================== */
(function () {
  const AB = window.AndroidBridge;
  if (!AB) return;
  let uaOn = false;
  try { uaOn = !!AB.isAndroid(); } catch (e) { uaOn = false; }
  if (!uaOn) return;

  const enc = encodeURIComponent;
  const nf = (n) => Number(n || 0).toLocaleString('ko-KR');
  const safe = (fn, dflt) => { try { return fn(); } catch (e) { return dflt; } };

  /* ---- 0) 서비스워커는 앱에서 쓰지 않습니다(업데이트가 바로 반영되도록) ---- */
  try {
    if (navigator.serviceWorker) {
      try {
        Object.defineProperty(navigator.serviceWorker, 'register', {
          value: () => Promise.resolve(), configurable: true
        });
      } catch (e) {}
      if (navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations()
          .then((rs) => rs.forEach((r) => { try { r.unregister(); } catch (e) {} }))
          .catch(() => {});
      }
    }
  } catch (e) {}

  /* ---- 1) IndexedDB 저장은 앱에서 쓰지 않습니다(앱 폴더 캐시가 원본) ---- */
  idbRestoreLibrary = async function () {};
  idbSaveTracks = async function () { return { ok: false, reason: 'android' }; };
  idbSaveMeta = async function () { return { ok: false, reason: 'android' }; };
  idbSaveLrc = async function () {};
  idbSaveDirHandle = async function () {};
  idbClearAll = async function () {};

  /* ---- 2) 로컬 HTTP 서버로 읽는 '원격 파일' 스텁 ---- */
  function streamUrlOf(rec) { return '/track?id=' + enc(rec.id); }

  function remoteFile(rec) {
    const size = rec.sz || 0;
    const url = streamUrlOf(rec);
    const stub = {
      name: rec.n, size: size, lastModified: rec.mt || 0, type: '',
      slice: function (s, e) {
        let a = Math.floor(s || 0);
        let b = (e === undefined || e === null) ? size : Math.floor(e);
        if (a < 0) a = 0;
        if (a > size) a = size;
        if (b < a) b = a;
        if (b > size) b = size;
        return {
          size: b - a,
          arrayBuffer: function () {
            if (b <= a) return Promise.resolve(new ArrayBuffer(0));
            return fetch(url, { headers: { Range: 'bytes=' + a + '-' + (b - 1) } })
              .then((r) => r.arrayBuffer());
          }
        };
      }
    };
    stub.arrayBuffer = function () { return stub.slice(0, size).arrayBuffer(); };
    return stub;
  }

  function metaOf(rec) {
    const ext = (rec.n.split('.').pop() || '').toLowerCase();
    const m = {
      codec: rec.co || ext.toUpperCase(),
      lossless: /^(flac|wav|wave|aiff|aif|aifc|alac)$/.test(ext),
      title: rec.ti || '',
      artist: rec.ar || '',
      albumArtist: rec.aa || '',
      album: rec.al || '',
      genre: rec.g || '',
      year: rec.y || '',
      trackNo: rec.tn || '',
      bitrate: rec.br || 0,
      sampleRate: rec.sr || 0,
      bits: rec.bi || 0,
      channels: rec.ch || 0
    };
    // AIFF는 안드로이드 기본 재생기가 못 읽습니다 — 재생 직전에 브라우저가 WAV로 변환합니다.
    if (ext === 'aiff' || ext === 'aif' || ext === 'aifc') m.aiff = true;
    return m;
  }

  function makeAndroidTrack(rec, idx) {
    const rel = rec.r || rec.n;
    const folder = rec.f || '';
    const ext = (rec.n.split('.').pop() || '').toLowerCase();
    const t = {
      id: S.seq++, key: rel, rel: rel, name: rec.n, folder: folder, ext: ext,
      file: remoteFile(rec), url: null, artUrl: null, artShared: false,
      order: idx, meta: metaOf(rec), err: false,
      duration: rec.du ? rec.du / 1000 : 0,
      size: rec.sz || 0, lastModified: rec.mt || 0,
      needsRelink: false, docId: rec.id, streamUrl: streamUrlOf(rec), artPending: true
    };
    if (folder && S.covers.has(folder)) {
      t.artUrl = S.covers.get(folder);
      t.artShared = true;
      t.artPending = false;
    }
    return t;
  }

  /* ---- 3) 스트림 / 앨범아트 / 가사 연결 ---- */
  /* ---- 3-1) 태그 보충: 네이티브가 비워 둔 값만 파일에서 다시 읽습니다 ---- */
  const audioFilling = new Set();
  function fillMetaFromFile(t) {
    if (audioFilling.has(t.key)) return;
    audioFilling.add(t.key);
    PMETA.analyzeFile(t.file, { skipArt: true }).then(function (m) {
      if (!m) return;
      t.duration = t.duration || m.duration || 0;
      t.meta = Object.assign({}, t.meta, {
        codec: t.meta.codec || m.codec,
        sampleRate: t.meta.sampleRate || m.sampleRate || 0,
        bits: t.meta.bits || m.bits || 0,
        channels: t.meta.channels || m.channels || 0,
        bitrate: t.meta.bitrate || m.bitrate || 0,
        title: t.meta.title || m.title,
        artist: t.meta.artist || m.artist,
        albumArtist: t.meta.albumArtist || m.albumArtist,
        album: t.meta.album || m.album,
        genre: t.meta.genre || m.genre,
        year: t.meta.year || m.year,
        trackNo: t.meta.trackNo || m.trackNo,
        aiff: t.meta.aiff || m.aiff
      });
      if (S.cur === t) { try { updateDeck(t); markPlayingRow(); } catch (e) {} }
    }).catch(function () {}).then(function () { audioFilling.delete(t.key); });
  }

  const _ensurePlayUrl = ensurePlayUrl;
  ensurePlayUrl = async function (t) {
    if (!t) return _ensurePlayUrl(t);

    // 네이티브가 태그를 못 읽은 곡은 재생하는 순간 브라우저 파서로 한 번 더 읽어 채웁니다.
    if (t.file && (!t.duration || !t.meta || !t.meta.sampleRate)) fillMetaFromFile(t);

    if (t.meta && t.meta.aiff === true && t.file) {
      try {
        const m = await PMETA.analyzeFile(t.file);
        if (m && m.aiff) {
          t.meta = Object.assign({}, t.meta, {
            aiff: m.aiff,
            codec: m.codec || t.meta.codec,
            sampleRate: t.meta.sampleRate || m.sampleRate || 0,
            bits: t.meta.bits || m.bits || 0,
            channels: t.meta.channels || m.channels || 0,
            bitrate: t.meta.bitrate || m.bitrate || 0
          });
          if (!t.duration && m.duration) t.duration = m.duration;
          if (S.cur === t) { try { updateDeck(t); } catch (e) {} }
        }
      } catch (e) {}
    }
    if (t.streamUrl && !(t.meta && t.meta.aiff)) return t.streamUrl;
    return _ensurePlayUrl(t);
  };

  const _maybeLoadArt = maybeLoadArt;
  maybeLoadArt = function (t) {
    if (!t) return;
    if (t.artUrl || !t.docId || t.artPending === false) { if (_maybeLoadArt) { try { _maybeLoadArt(t); } catch (e) {} } return; }
    const u = '/art?id=' + enc(t.docId);
    const img = new Image();
    img.onload = function () {
      if (!img.naturalWidth) { t.artPending = false; return; }
      t.artUrl = u;
      t.artPending = false;
      if (S.cur === t) { updateDeck(t); markPlayingRow(); }
    };
    img.onerror = function () { t.artPending = false; };
    img.src = u;
  };

  const _lrcText = lrcText;
  lrcText = async function (entry) {
    if (entry && entry.url && (entry.text == null || entry.text === '')) {
      try {
        const r = await fetch(entry.url, { cache: 'no-store' });
        entry.text = (await r.text()).replace(/^\uFEFF/, '');
      } catch (e) { entry.text = ''; }
    }
    if (entry && entry.text != null) return entry.text;
    return _lrcText(entry);
  };

  /* ---- 4) 폴더 선택 / 불러오기 시트 ---- */
  pickTopFolder = function () { AB.pickFolder(); };
  openFolderPicker = function () { AB.pickFolder(); };

  function openAndroidImport() {
    const n = S.tracks.length;
    const savedName = safe(() => AB.folderName(), '');
    openSheet({
      title: '음악 폴더',
      sub: '폰·USB 저장소의 폴더를 한 번만 고르면 됩니다 — 앱을 껐다 켜거나 폰을 다시 켜도 그대로 연결됩니다',
      items: [
        {
          icon: '📂',
          label: savedName ? '폴더 다시 고르기 — ' + savedName : '음악 폴더 고르기',
          hint: '하위 폴더까지 한 번에 읽습니다',
          onClick: function () { closeSheet(); AB.pickFolder(); }
        },
        {
          icon: '↻',
          label: '같은 폴더 다시 훑기',
          hint: '새로 넣은 곡을 찾습니다',
          onClick: function () { closeSheet(); AB.rescan(); }
        },
        {
          icon: '♫',
          label: '테스트 톤 재생 (덱 점검)',
          hint: '스펙트럼·VU·EQ가 움직이는지 확인',
          onClick: function () { closeSheet(); loadTestTone(); }
        },
        n ? {
          icon: '⌫',
          label: '목록 비우기',
          hint: n + '곡 · 폴더 연결도 함께 해제합니다',
          danger: true,
          onClick: function () { closeSheet(); AB.clearLibrary(); }
        } : null
      ].filter(Boolean)
    });
  }
  openImportSheet = openAndroidImport;

  /* ---- 5) 목록 비우기 ---- */
  function resetAll() {
    try { audio.pause(); audio.removeAttribute('src'); } catch (e) {}
    S.cur = null; S.queue = []; S.order = []; S.pos = -1; S.lyr = null; S.lyrFor = null;
    S.tracks = []; S.byKey.clear(); S.covers.clear(); S.lrcFiles = []; S.seq = 1;
    if (scanEl && scanEl.parentNode) scanEl.parentNode.removeChild(scanEl);
    scanEl = null;
    try { if (typeof invalidateLibrary === 'function') invalidateLibrary(); } catch (e) {}
    renderLibrary(); updateStats(); renderLyrics(); setPlayUI(false);
    $('#npTitle').textContent = '음원을 불러와 주세요';
    $('#npArtist').textContent = '폰 폴더를 한 번만 골라 주세요';
    $('#npMeta').textContent = 'READY · ANDROID';
    $('#npPath').textContent = '';
    $('#artImg').hidden = true; $('#artPh').style.opacity = '.5';
    $('#dock').classList.remove('show');
    $('#btnPlay').disabled = true;
  }
  const _clearLibrary = clearLibrary;
  clearLibrary = function () { try { AB.clearLibrary(); } catch (e) { resetAll(); } };

  /* ---- 6) 스캔 진행 표시 ---- */
  let scanEl = null;
  function scanBar(text) {
    const body = document.getElementById('libBody');
    if (!body) return;
    if (!scanEl || !scanEl.parentNode) {
      scanEl = document.createElement('div');
      scanEl.className = 'imp';
      scanEl.innerHTML = '<span class="mono">SCAN</span><div class="bar"><i></i></div><span class="n mono"></span>';
      body.prepend(scanEl);
    }
    const n = scanEl.querySelector('.n');
    if (n) n.textContent = text || '';
  }
  function hideScan() {
    if (scanEl && scanEl.parentNode) scanEl.parentNode.removeChild(scanEl);
    scanEl = null;
  }

  /* ---- 7) 라이브러리 읽기 ---- */
  let loadingLib = false;
  let autoScan = false;
  let lastSavedAt = 0;

  /* 곡 목록을 화면에 먼저 띄우고, 3,000곡 JSON도 청크마다 프레임을 양보하며 만듭니다(UI 멈춤 방지) */
  async function applyLibrary(lib) {
    const curKey = S.cur ? S.cur.key : null;
    const tracks = [];
    const byKey = new Map();
    const covers = new Map();
    const lrcFiles = [];
    for (const c of (lib.covers || [])) {
      if (c && c.id) covers.set(c.f || '', '/file?id=' + enc(c.id) + (c.n ? '&name=' + enc(c.n) : ''));
    }
    for (const l of (lib.lrcs || [])) {
      const nm = l.n || '';
      lrcFiles.push({
        rel: l.r || nm,
        base: nm.replace(/\.[^.]+$/, '').toLowerCase().trim(),
        folder: l.f || '',
        text: null,
        url: '/lrc?id=' + enc(l.id)
      });
    }
    // 새 커버 맵을 먼저 갈아끼워, makeAndroidTrack이 이전 라이브러리의 커버를 물려받지 않게 합니다
    S.covers = covers;
    const src = lib.tracks || [];
    const CH = 300;
    let i = 0;
    let lastYield = performance.now();
    for (const rec of src) {
      if (!rec || !rec.id) continue;
      const t = makeAndroidTrack(rec, i++);
      if (t.folder && covers.has(t.folder)) {
        t.artUrl = covers.get(t.folder);
        t.artShared = true;
        t.artPending = false;
      }
      tracks.push(t);
      byKey.set(t.key, t);
      if (tracks.length % CH === 0 && performance.now() - lastYield > 6) {
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    }
    S.tracks = tracks;
    S.byKey = byKey;
    S.covers = covers;
    S.lrcFiles = lrcFiles;
    S.seq = i + 1;
    if (curKey && byKey.has(curKey)) {
      S.cur = byKey.get(curKey);
      updateDeck(S.cur);
    }
    if (typeof invalidateLibrary === 'function') invalidateLibrary();
    renderLibrary();
    updateStats();
    const list = currentViewTracks();
    if (list.length) setQueue(list.map((x) => x.id), S.cur ? S.cur.id : list[0].id);
  }

  let loadSeq = 0;
  async function loadLibrary(showToast) {
    if (loadingLib) return false;
    loadingLib = true;
    const seq = ++loadSeq;
    try {
      const r = await fetch('/library.json?ts=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return false;
      const lib = await r.json();
      if (seq !== loadSeq) return false;
      lastSavedAt = Number(lib.savedAt) || 0;
      await applyLibrary(lib);
      if (showToast && S.tracks.length) toast(nf(S.tracks.length) + '곡을 불러왔습니다');
      return true;
    } catch (e) {
      return false;
    } finally {
      if (seq === loadSeq) loadingLib = false;
    }
  }

  /* ---- 7-b) 안드로이드 네이티브 가사 헬퍼(Google 백그라운드 WebView·네이버·Bugs 가사 정제 추출) 비동기 요청 ---- */
  /* '다시 찾기'마다 새 reqId('ly1','ly2',...)로 요청합니다 — 네이티브가 같은 곡이라도 새로 검색합니다. */
  const pendingLyrics = new Map();
  let lyricReqSeq = 1;
  window.__MWNativeLyrics = function (p) {
    return new Promise(function (resolve) {
      let id = null;
      try {
        id = 'ly' + (lyricReqSeq++);
        pendingLyrics.set(id, resolve);
        AB.fetchLyrics(id, p.artist || '', p.title || '', p.album || '', String(p.duration || 0), p.q || '');
      } catch (e) { if (id) pendingLyrics.delete(id); resolve(null); return; }
      setTimeout(function () {
        if (pendingLyrics.has(id)) { pendingLyrics.delete(id); resolve(null); }
      }, 45000);
    });
  };

  /* ---- 8) 네이티브 → 화면 이벤트 ---- */
  window.__uappNative = function (ev) {
    try {
      if (!ev) return;
      const type = ev.type;
      if (type === 'lyrics') {
        const fn = pendingLyrics.get(ev.id);
        if (fn) { pendingLyrics.delete(ev.id); fn(ev); }
        return;
      }
      if (type === 'trackMeta' && ev.track) {
        const rec = ev.track;
        const t = S.tracks.find((x) => x.docId === rec.id) || (typeof trackById === 'function' ? trackById(rec.id) : null);
        if (t) {
          const m = Object.assign({}, t.meta || {}, metaOf(rec));
          t.meta = m;
          t.duration = rec.du ? rec.du / 1000 : (t.duration || 0);
          if (rec.ti) t.titleFromTag = rec.ti;
          try { if (typeof invalidateLibrary === 'function') invalidateLibrary(); } catch (e) {}
          try { if (S.cur === t) updateDeck(t); } catch (e) {}
          try { if (typeof updateDeck === 'function' && S.cur === t) updateDeck(t); } catch (e) {}
          try { renderLibrary(); updateStats(); } catch (e) {}
        }
        return;
      }
      if (type === 'scanStart') {
        scanBar('폴더를 읽는 중…');
      } else if (type === 'listed') {
        hideScan();
        loadLibrary(false);
        if (!autoScan) toast(nf(ev.count) + '곡을 찾았습니다 · 태그 읽는 중…');
      } else if (type === 'progress') {
        const d = Number(ev.done) || 0;
        const t = Number(ev.total) || 0;
        scanBar(t ? (nf(d) + ' / ' + nf(t) + ' 태그 읽는 중…') : (nf(d) + '곡 찾는 중…'));
        const fill = scanEl && scanEl.querySelector('.bar i');
        if (fill && t) fill.style.width = Math.round((d / t) * 100) + '%';
      } else if (type === 'done') {
        hideScan();
        loadLibrary(!autoScan);
        autoScan = false;
        if (!S.tracks.length) setTimeout(openAndroidImport, 300);
      } else if (type === 'error') {
        hideScan();
        autoScan = false;
        toast(ev.message || '폴더를 읽지 못했습니다');
      } else if (type === 'cleared') {
        hideScan();
        autoScan = false;
        resetAll();
        toast('목록을 비웠습니다');
      } else if (type === 'noFolder') {
        toast('저장된 폴더에 접근할 수 없습니다 — 폴더를 다시 골라 주세요');
      }
    } catch (e) {}
  };

  /* ---- 9) 안드로이드 뒤로가기 ---- */
  window.__uappBack = function () {
    try {
      const bg = document.getElementById('sheetBg');
      if (bg && bg.classList.contains('on')) { closeSheet(); return 'sheet'; }
      if (document.body.dataset.view === 'player') { backToLib(); return 'player'; }
    } catch (e) {}
    return '';
  };

  /* ---- 10) 재생 중에는 포그라운드 서비스로 화면 꺼짐을 막습니다 ---- */
  function syncPlayback() {
    try { AB.setPlaying(!audio.paused && !!audio.src && !audio.ended); } catch (e) {}
  }
  audio.addEventListener('play', syncPlayback);
  audio.addEventListener('playing', syncPlayback);
  audio.addEventListener('pause', syncPlayback);
  audio.addEventListener('ended', syncPlayback);
  audio.addEventListener('error', syncPlayback);
  window.addEventListener('pagehide', function () { try { AB.setPlaying(false); } catch (e) {} });

  /* ---- 11) 부팅 ---- */
  async function androidBoot() {
    const ok = await loadLibrary(false);
    let hasFolder = false;
    try { hasFolder = !!AB.hasFolder(); } catch (e) {}
    if (!ok || !S.tracks.length) {
      if (!hasFolder) setTimeout(openAndroidImport, 500);
      else toast('저장된 폴더를 다시 여는 중…');
      return;
    }
    // 캐시로 목록을 먼저 띄운 뒤, 캐시가 오래됐으면 조용히 폴더를 다시 훑어 새로 넣은 곡을 반영합니다.
    const stale = !lastSavedAt || (Date.now() - lastSavedAt) > 6 * 60 * 60 * 1000;
    if (!stale) return;
    setTimeout(function () {
      autoScan = true;
      try { AB.rescan(); } catch (e) { autoScan = false; }
    }, 1500);
  }

  // init() 이 끝난 뒤(목록·EQ·재생목록 준비 후) 부팅합니다.
  (function waitInit(n) {
    if (window.UAPP || n > 120) { androidBoot(); return; }
    setTimeout(function () { waitInit(n + 1); }, 50);
  })(0);
})();
