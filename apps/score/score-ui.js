/* ==========================================================================
   악보 서재 1.3.0 — 화면 컨트롤러
   --------------------------------------------------------------------------
   · 악보 화면(기호 악보): 악보를 보면서 바로 재생, 마디 하이라이트, 자동 스크롤
   · 사진·PDF 뷰어: 재생 막대(메트로놈 + OMR 로 읽은 곡 재생)와 쪽 자동 넘김
   · 편곡·합주: 곡 → 악기별 편곡 → 합주 믹서(켜기/끄기·솔로·음량·음색·옥타브·조옮김)
                → PDF · MIDI 내보내기, 서재에 저장
   ========================================================================== */
(function (global) {
  'use strict';

  var Sc = global.Score, R = global.ScoreRender, A = global.Arrange, SA = global.ScoreAudio;

  /* 자연 연주(강약·호흡·콘서트홀 울림) — 기본은 켜짐, 기기에 기억합니다 */
  var NAT = (function () {
    try { var v = localStorage.getItem('sm.natural'); return v === null ? true : v !== '0'; } catch (e) { return true; }
  })();
  function saveNatural(on) {
    try { localStorage.setItem('sm.natural', on ? '1' : '0'); } catch (e) {}
  }

  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function mk(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function mmss(sec) {
    sec = Math.max(0, sec || 0);
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function toast(msg) { try { global.toast ? global.toast(msg) : null; } catch (e) {} }
  function andCall(fn, v) {
    try { if (typeof ScoreBridge !== 'undefined' && ScoreBridge && typeof ScoreBridge[fn] === 'function') ScoreBridge[fn](v); } catch (e) {}
  }

  /* ==========================================================================
     1) 재생 막대 — 악보 화면 · 편곡·합주 · 사진 뷰어가 함께 씁니다
     ========================================================================== */

  function makeTransport(host, opts) {
    opts = opts || {};
    host.className = 'tp' + (opts.cls ? ' ' + opts.cls : '');
    host.innerHTML =
      '<button class="tp-play" data-tp="play" aria-label="재생">▶</button>' +
      '<button class="tp-stop" data-tp="stop" aria-label="정지">■</button>' +
      '<div class="tp-pos"><b data-tp="measure">–</b><span data-tp="time">0:00 / 0:00</span></div>' +
      (opts.metro === false ? '' : '<button class="tp-btn" data-tp="metro" aria-label="메트로놈">메트로놈</button>') +
      (opts.metroOnly === false ? '' : '<button class="tp-btn tp-mo" data-tp="metroonly" aria-label="메트로놈만" aria-pressed="false">🥁 메트로놈만</button>') +
      (opts.humanize === false ? '' : '<button class="tp-btn tp-hm" data-tp="humanize" aria-label="자연 연주" aria-pressed="true">🎹 자연 연주</button>') +
      (opts.transpose === false ? '' :
        '<div class="tp-stepper"><button data-tp="tdown" aria-label="반음 내리기">♭</button>' +
        '<b data-tp="trans">0</b><button data-tp="tup" aria-label="반음 올리기">♯</button></div>') +
      (opts.rate === false ? '' :
        '<div class="tp-rate"><span>빠르기</span><input type="range" min="50" max="150" step="5" value="100" data-tp="rate" aria-label="빠르기">' +
        '<span data-tp="ratel">100%</span></div>') +
      (opts.practice === false ? '' :
        '<div class="tp-prac">' +
        '<button class="tp-btn tp-ci" data-tp="countin" aria-label="예비박" aria-pressed="false">🥁 예비박</button>' +
        '<span class="tp-loop"><span class="lb">A-B 반복</span>' +
        '<button class="tp-btn" data-tp="loopa" aria-label="반복 시작">A</button>' +
        '<button class="tp-btn" data-tp="loopb" aria-label="반복 끝">B</button>' +
        '<button class="tp-btn tp-loff" data-tp="loopclear" aria-label="반복 해제">해제</button></span>' +
        '<b class="tp-loopinfo" data-tp="loopinfo"></b></div>');

    var T = { host: host, engine: null, metro: true, trans: 0, rate: 1, opts: opts, metroOnly: false,
              humanize: NAT, countIn: false, loop: { on: false, a: null, b: null } };

    function st() { return T.engine ? T.engine.state() : null; }
    var lastPaintKey = '';
    function paint(s) {
      s = s || st();
      if (!s) return;
      /* 재생 중에는 초·마디·상태가 바뀔 때만 다시 그립니다.
         매 프레임 DOM을 만지면 메인 스레드가 밀려 박자가 흔들립니다. */
      var key = [s.playing ? 1 : 0, s.measure, Math.floor(s.sec), s.rate,
        s.metroOnly ? 1 : 0, s.humanize ? 1 : 0, s.counting ? 1 : 0,
        T.loop.on ? 1 : 0, T.loop.a, T.loop.b].join('|');
      if (key === lastPaintKey) return;
      lastPaintKey = key;
      var play = host.querySelector('[data-tp="play"]');
      play.textContent = (T.engine && T.engine.playing) ? '❚❚' : '▶';
      play.classList.toggle('on', !!(T.engine && T.engine.playing));
      var mEl = host.querySelector('[data-tp="measure"]');
      var tEl = host.querySelector('[data-tp="time"]');
      if (mEl) mEl.textContent = opts.label ? opts.label(s) : ((s.measure + 1) + '마디');
      if (tEl) tEl.textContent = mmss(s.sec) + ' / ' + mmss(s.total);
      var rEl = host.querySelector('[data-tp="ratel"]');
      if (rEl) rEl.textContent = Math.round(s.rate * 100) + '%';
      var moEl = host.querySelector('[data-tp="metroonly"]');
      if (moEl) {
        var on = s.metroOnly != null ? !!s.metroOnly : T.metroOnly;
        moEl.classList.toggle('on', on);
        moEl.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      var hmEl = host.querySelector('[data-tp="humanize"]');
      if (hmEl) {
        var hon = s.humanize != null ? !!s.humanize : T.humanize;
        hmEl.classList.toggle('on', hon);
        hmEl.setAttribute('aria-pressed', hon ? 'true' : 'false');
        hmEl.textContent = hon ? '🎹 자연 연주' : '🎹 정박대로';
      }
      paintPractice(s);
    }

    /* 예비박 · A-B 반복 상태 표시 */
    function paintPractice(s) {
      var ci = host.querySelector('[data-tp="countin"]');
      if (ci) {
        var on = !!(T.engine && T.engine.countIn);
        ci.classList.toggle('on', on);
        ci.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      var a = host.querySelector('[data-tp="loopa"]'), b = host.querySelector('[data-tp="loopb"]');
      var info = host.querySelector('[data-tp="loopinfo"]');
      var lc = host.querySelector('[data-tp="loopclear"]');
      var L = T.loop;
      if (a) {
        a.classList.toggle('on', L.a != null);
        a.textContent = L.a != null ? ('A' + (L.a + 1)) : 'A';
      }
      if (b) {
        b.classList.toggle('on', L.b != null);
        b.textContent = L.b != null ? ('B' + (L.b + 1)) : 'B';
      }
      if (lc) lc.classList.toggle('on', L.on);
      if (info) {
        info.textContent = (L.a != null && L.b != null)
          ? (L.a + 1) + '~' + (L.b + 1) + '마디 반복' + (L.on ? '' : ' (A·B 눌러 시작)')
          : (s && s.counting ? '예비박 ' + (s.countIn || 1) + '마디' : '');
      }
    }

    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tp]');
      if (!b) return;
      var act = b.dataset.tp;
      if (act === 'play') {
        if (!T.engine) return;
        if (T.engine.playing) T.engine.pause();
        else {
          if (opts.beforePlay) { try { opts.beforePlay(T.engine); } catch (e) {} }
          /* 반복 구간 밖에서 누르면 A마디부터 시작합니다 */
          var L0 = T.loop;
          if (L0.on && L0.a != null && L0.b != null) {
            var sc0 = T.engine.state();
            if (sc0.measure < L0.a - 0 || sc0.measure > L0.b) {
              T.engine.seekQ(T.engine.measureQ(L0.a), { noCount: true });
            }
          }
          T.engine.play();
        }
        paint();
        if (opts.onPlay) opts.onPlay();
      } else if (act === 'stop') {
        if (T.engine) T.engine.stop();
        paint();
        if (opts.onStop) opts.onStop();
        if (opts.onTick) opts.onTick(T.engine ? T.engine.state() : null, true);
      } else if (act === 'metro') {
        T.metro = !T.metro;
        if (T.engine) T.engine.setMetronome(T.metro);
        b.classList.toggle('on', T.metro);
      } else if (act === 'metroonly') {
        /* 악기 없이 메트로놈만 — 악기 파트는 무음, 마디·쪽 진행은 그대로 */
        T.metroOnly = !T.metroOnly;
        b.classList.toggle('on', T.metroOnly);
        b.setAttribute('aria-pressed', T.metroOnly ? 'true' : 'false');
        if (T.engine) T.engine.setMetroOnly(T.metroOnly);
        if (opts.onMetroOnly) opts.onMetroOnly(T.metroOnly);
      } else if (act === 'humanize') {
        /* 강약·호흡·울림을 끄면 정박·같은 세기로 — 설정에도 기억됩니다 */
        applyNatural(!T.humanize);
        paint();
        if (opts.onHumanize) opts.onHumanize(NAT);
      } else if (act === 'tdown' || act === 'tup') {
        T.trans = Math.max(-6, Math.min(6, T.trans + (act === 'tup' ? 1 : -1)));
        host.querySelector('[data-tp="trans"]').textContent = (T.trans > 0 ? '+' : '') + T.trans;
        if (T.engine) T.engine.setGlobalTranspose(T.trans);
      } else if (act === 'countin') {
        /* 예비박 — 재생 전 한 마디를 메트로놈으로 셉니다 */
        T.countIn = !T.countIn;
        b.classList.toggle('on', T.countIn);
        b.setAttribute('aria-pressed', T.countIn ? 'true' : 'false');
        if (T.engine) T.engine.setCountIn(T.countIn ? 1 : 0);
        paintPractice();
      } else if (act === 'loopa') {
        var s0 = st() || { measure: 0 };
        T.loop.a = Math.max(0, s0.measure | 0);
        if (T.loop.b != null && T.loop.b < T.loop.a) T.loop.b = T.loop.a;
        if (T.loop.b == null) T.loop.b = T.loop.a;
        T.loop.on = true;
        paintPractice();
      } else if (act === 'loopb') {
        var s1 = st() || { measure: 0 };
        T.loop.b = Math.max(0, s1.measure | 0);
        if (T.loop.a == null || T.loop.a > T.loop.b) T.loop.a = T.loop.b;
        T.loop.on = true;
        paintPractice();
      } else if (act === 'loopclear') {
        T.loop.on = false; T.loop.a = null; T.loop.b = null;
        paintPractice();
      }
    });
    host.addEventListener('input', function (e) {
      var r = e.target.closest('[data-tp="rate"]');
      if (!r || !T.engine) return;
      var pct = Number(r.value) / 100;
      T.engine.setRate(pct);
      host.querySelector('[data-tp="ratel"]').textContent = Math.round(pct * 100) + '%';
    });

    T.use = function (engine) {
      T.engine = engine;
      if (!engine) return T;
      engine.setMetronome(T.metro);
      engine.setMetroOnly(T.metroOnly);
      if (engine.setHumanize) engine.setHumanize(NAT);
      T.humanize = NAT;
      engine.onTick = function (s) {
        paint(s);
        if (opts.onTick) opts.onTick(s);
        watchLoop(s);
      };
      /* 처음 상태 */
      try { engine.setGlobalTranspose(T.trans); } catch (e) {}
      try { engine.setCountIn(T.countIn ? 1 : 0); } catch (e) {}
      paint(engine.state());
      return T;
    };

    /* A-B 반복 — B마디 끝에 닿으면 A마디로 되돌립니다 */
    function watchLoop(s) {
      if (!s || !s.playing || !T.engine) return;
      var L = T.loop;
      if (!L.on || L.a == null || L.b == null) return;
      var endQ = T.engine.measureQ(L.b + 1);
      if (s.q >= endQ - 0.02) {
        T.engine.seekQ(T.engine.measureQ(L.a), { noCount: true });
        paint(T.engine.state());
      }
    }
    T.paint = paint;
    T.state = st;
    T.setMetroOnly = function (on) {
      T.metroOnly = !!on;
      var b = host.querySelector('[data-tp="metroonly"]');
      if (b) { b.classList.toggle('on', T.metroOnly); b.setAttribute('aria-pressed', T.metroOnly ? 'true' : 'false'); }
      if (T.engine) T.engine.setMetroOnly(T.metroOnly);
    };
    T.isMetroOnly = function () { return T.metroOnly; };
    T.setNatural = function (on) { T.humanize = !!on; paint(); };
    host._transport = T;
    return T;
  }

  /* 자연 연주 설정 — 열려 있는 모든 재생기와 재생 막대에 함께 적용 */
  function applyNatural(on) {
    NAT = !!on;
    saveNatural(NAT);
    [SV.engine, PV.engine, AR.engine].forEach(function (e) {
      if (e && e.setHumanize) { try { e.setHumanize(NAT); } catch (err) {} }
    });
    [SV.tp, PV.tp, AR.tp].forEach(function (t) {
      if (t && t.setNatural) { try { t.setNatural(NAT); } catch (err) {} }
    });
    if (global.SM_naturalChanged) { try { global.SM_naturalChanged(NAT); } catch (err) {} }
  }

  /* ==========================================================================
     2) 악보 화면 (Guitar Pro · MusicXML · 미디 · 편곡 결과)
     ========================================================================== */

  var SV = { piece: null, score: null, view: null, engine: null, tp: null, hidden: {}, only: null, open: false };

  function openScore(piece, opts) {
    opts = opts || {};
    return (async function () {
      var song = await global.Store.tabOf(piece.id);
      if (!song) { toast('악보 데이터를 찾지 못했어요'); return; }
      var score = Sc.fromSong(song, { title: piece.title, composer: piece.composer, source: piece.file_kind });
      SV.piece = piece; SV.score = score; SV.hidden = {}; SV.only = null;
      SV.open = true;
      if (global.markRecent) global.markRecent(piece.id);
      var bars = 0;
      score.parts.forEach(function (p) { bars = Math.max(bars, p.measures.length); });
      q('#sTitle').textContent = piece.title || score.title || '악보';
      q('#sSub').textContent = [piece.composer || score.composer || '',
        score.parts.length + '파트', bars + '마디', score.tempo + ' BPM',
        /^(xml|musicxml|mxl)$/i.test(piece.file_kind || '') ? 'MusicXML' :
        /^(mid|midi|kar)$/i.test(piece.file_kind || '') ? '미디' : '탭'].filter(Boolean).join(' · ');
      q('#scoreView').hidden = false;
      document.body.style.overflow = 'hidden';
      try { history.pushState({ view: 'score' }, ''); } catch (e) {}
      if (global.updateStar) global.updateStar(q('#sStar'), piece.id);
      andCall('viewer', true);
      try { andCall('volumeKeys', !!(S.settings && S.settings.volKeys)); } catch (e) {}
      renderPartChips();
      drawScore();
      bindEngine();
      try { window.scrollTo(0, 0); } catch (e) {}
    })();
  }

  function renderPartChips() {
    var box = q('#sParts');
    if (!box || !SV.score) return;
    var html = '<button class="sv-chip ' + (SV.only == null ? 'on' : '') + '" data-part="all">총보</button>';
    SV.score.parts.forEach(function (p, i) {
      html += '<button class="sv-chip ' + (SV.only === i ? 'on' : '') + '" data-part="' + i + '">' +
        esc(p.name) + ' · ' + p.measures.length + '마디</button>';
    });
    box.innerHTML = html;
  }

  function drawScore() {
    var body = q('#sBody');
    if (!body || !SV.score) return;
    var score = SV.score;
    if (SV.only != null) {
      var one = JSON.parse(JSON.stringify(score));
      one.parts = [score.parts[SV.only]];
      score = one;
    }
    var width = body.clientWidth || 360;
    SV.view = R.draw(body, score, {
      width: width - 4, scrollBox: body,
      showTab: true, showChords: true,
      perRow: width >= 700 ? (score.parts.length > 3 ? 2 : 3) : (score.parts.length > 3 ? 1 : 2)
    });
  }

  function bindEngine() {
    var e = SA.create();
    e.setScore(SV.score);
    SV.engine = e;
    if (!SV.tp) {
      SV.tp = makeTransport(q('#sTransport'), {
        onTick: function (s) {
          if (!s || !SV.view) return;
          if (SV.engine && SV.engine.playing) R.focus(SV.view, s.measure, s.frac);
          else if (!s.playing) R.focus(SV.view, s.measure, 0);
        },
        onStop: function () { if (SV.view) { R.clearFocus(SV.view); } }
      });
    }
    SV.tp.use(e);
    if (global.hookTempo) { try { global.hookTempo('s', e); } catch (err) {} }
  }

  function closeScore() {
    if (!SV.open) return;
    if (SV.engine) { try { SV.engine.stop(); } catch (e) {} }
    if (SV.view) R.clearFocus(SV.view);
    q('#scoreView').hidden = true;
    document.body.style.overflow = '';
    andCall('viewer', false);
    SV.open = false; SV.piece = null; SV.score = null; SV.view = null;
    if (global.refresh) global.refresh();
  }

  /* 악보 화면 키보드/페달 */
  function scoreKey(k) {
    if (!SV.open) return false;
    if (k === ' ' || k === 'Enter' || k === 'NumpadEnter') {
      if (SV.engine) { if (SV.engine.playing) SV.engine.pause(); else SV.engine.play(); SV.tp && SV.tp.paint(); }
      return true;
    }
    if (k === 'ArrowRight' || k === 'PageDown' || k === 'ArrowDown' || k === 'MediaNext') {
      stepMeasure(1); return true;
    }
    if (k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp' || k === 'MediaPrevious') {
      stepMeasure(-1); return true;
    }
    return false;
  }
  function stepMeasure(dir) {
    if (!SV.engine) return;
    var s = SV.engine.state();
    var m = Math.max(0, Math.min(s.measureCount - 1, s.measure + dir));
    SV.engine.seekMeasure(m);
    if (SV.view) R.focus(SV.view, m, 0);
    SV.tp && SV.tp.paint();
  }

  /* ==========================================================================
     3) 사진·PDF 뷰어 위의 재생 (메트로놈 · OMR · 쪽 자동 넘김)
     ========================================================================== */

  var PV = {
    piece: null, engine: null, tp: null, score: null, pageMap: null, pageSide: null, pageSrc: null,
    sheetBars: null, barsPerPage: 8, reading: false, om: null, mode: 'metronome',
    leadSkipQ: 0   /* 1.7.11 — 맨 앞 쉼표·빈 마디 건너뛰기(OMR 122 첫 음 위치) */
  };

  function viewerOpened(piece) {
    PV.piece = piece || null;
    PV.om = null; PV.score = null; PV.pageMap = null; PV.pageSide = null; PV.pageSrc = null; PV.sheetBars = null; PV.mode = 'metronome';
    PV.leadSkipQ = 0;
    if (PV.engine) { try { PV.engine.stop(); } catch (e) {} PV.engine = null; }
    var host = q('#vpBar');
    if (!host) return;
    if (!PV.tp) {
      PV.tp = makeTransport(host, {
        cls: 'vp-bar',
        label: function (s) {
          var pg = pageOfMeasure(s.measure);
          return (pg + 1) + '쪽 · ' + (s.measure + 1) + '마디';
        },
        /* 1.7.11 — 앞 쉼표·빈 마디(멀티마디 쉼표)는 건너뛰고 첫 음부터 재생 */
        beforePlay: function (eng) {
          if (!PV.leadSkipQ || !eng) return;
          try {
            var s0 = eng.state();
            if (!s0.playing && !s0.counting && s0.q < 0.001) { eng.seekQ(PV.leadSkipQ, { noCount: true }); PV.leadSkipQ = 0; }
          } catch (e) {}
        },
        onTick: function (s, stopped) {
          if (!s) return;
          /* 정지 버튼은 onStop 다음에 한 번 더 onTick(값=true)을 부릅니다 — 이때는 감춥니다 */
          if (stopped) { if (global.SMPlay) { try { global.SMPlay.clear(); } catch (e) {} } return; }
          /* 사진·PDF 악보 위 재생선 — 마디 안 진행률까지 반영해 부드럽게 움직입니다 */
          if (global.SMPlay) { try { global.SMPlay.tick(s); } catch (e) {} }
          if (s.playing && s.measure !== PV.lastMeasure) {
            PV.lastMeasure = s.measure;
            var slot = slotOfMeasure(s.measure);
            var now = global.currentSlotIndex ? global.currentSlotIndex() : 0;
            if (V.piece && slot !== now) {
              try { global.gotoPage ? global.gotoPage(slot, { silent: true, force: true }) : null; } catch (e) {}
            }
          }
        },
        onStop: function () {
          PV.lastMeasure = -1;
          if (global.SMPlay) { try { global.SMPlay.clear(); } catch (e) {} }
        }
      });
    }
    setViewerMode('metronome');
    autoUseAnalysis(PV.piece);
    /* AI 정밀 인식이 켜져 있으면 이 화면에서도 분명히 알려 줍니다 */
    var AIx = global.ScoreAI;
    var aiOn = !!(AIx && AIx.enabled() && AIx.key());
    var btn = q('#vpOmrBtn'), hint = q('#vpAiHint');
    if (btn) btn.textContent = aiOn ? 'AI 정밀 인식으로 읽기' : '사진에서 음 읽기';
    if (hint) {
      hint.hidden = !aiOn;
      hint.innerHTML = aiOn
        ? 'AI 정밀 인식 켬 · 무료 하루 약 50회 · 한도를 넘기거나 인터넷이 없으면 <b>자체 엔진</b>으로 자동 전환됩니다'
        : '';
    }
  }

  /* 자동 분석해 둔 악보가 있으면 다시 읽지 않고 바로 재생 모드로 */
  function autoUseAnalysis(piece) {
    if (!piece || piece.kind === 'tab' || !global.ScoreAnalysis) return;
    var SA2 = global.ScoreAnalysis;
    var meta = piece.analysis || SA2.info(piece.id);
    var note = q('#vpNote');
    if (meta && meta.status === 'done' && meta.play && SA2.isStaleOmr && SA2.isStaleOmr(meta)) {
      /* 1.5.3 이전 OMR 결과는 피아노 두 줄이 갈라진 채 저장됐을 수 있어 다시 읽는다 */
      if (note) note.textContent = '피아노 두 줄 동시 연주 수정으로 악보를 다시 읽는 중입니다…';
      SA2.enqueue(piece.id, { force: true });
    } else if (meta && meta.status === 'done' && meta.play) { applyStoredAnalysis(piece, meta); return; }
    if (meta && (meta.status === 'queued' || meta.status === 'running')) {
      if (note) note.textContent = '악보를 자동으로 분석하는 중입니다… 끝나면 바로 재생할 수 있습니다';
    } else if (!meta || meta.status === 'failed') {
      /* 저장된 분석이 없거나 실패했으면 한 번 더 걸어 둡니다 */
      SA2.enqueue(piece.id);
    }
    SA2.onDone(piece.id, function (m) {
      if (m && m.status === 'done' && m.play) applyStoredAnalysis(piece, m);
    });
  }

  async function applyStoredAnalysis(piece, meta) {
    if (!global.ScoreAnalysis || !PV.piece || PV.piece.id !== piece.id) return;
    var saved = await global.ScoreAnalysis.scoreOf(piece.id, { piece: piece });
    if (!saved || !PV.piece || PV.piece.id !== piece.id) return;
    setViewerMode('omr', saved.score);
    var note = q('#vpNote');
    if (note) {
      note.textContent = '자동 분석한 악보입니다 · ' + coverageText(saved.meta, saved.score) + ' · 재생하면 쪽이 저절로 넘어갑니다';
    }
  }

  /* "총 N쪽 · M마디 전체 처리" — 읽은 범위를 숨기지 않고 그대로 보여 줍니다 */
  function coverageText(meta, score) {
    meta = meta || {};
    var bars = meta.bars || (score && score.parts && score.parts[0] ? score.parts[0].measures.length : 0);
    var pages = meta.pages || (score && score.meta && score.meta.pages) || 0;
    var sheets = meta.sheets || (score && score.meta && score.meta.sheets) || 0;
    var head = pages > 1 ? ('총 ' + pages + '쪽 · ') : '';
    if (sheets && pages > sheets) head = '양면 ' + sheets + '장 → ' + pages + '쪽 · ';
    var tail = (meta.pagesRead && meta.pages && meta.pagesRead < meta.pages)
      ? (' (' + meta.pagesRead + '쪽만 읽힘)')
      : '전체 처리됨';
    return head + bars + '마디 ' + tail;
  }

  function currentPage() {
    try { return global.currentPageIndex ? global.currentPageIndex() : 0; } catch (e) { return 0; }
  }
  function pageOfMeasure(mi) {
    if (PV.pageMap && PV.pageMap.length) return Math.min(PV.pageMap[Math.max(0, Math.min(PV.pageMap.length - 1, mi))], 99);
    return Math.floor(mi / Math.max(1, PV.barsPerPage));
  }
  /* 양면(2쪽 합본)을 반으로 나눠 읽었으면 가상 쪽 → 원본 종이 쪽 + 좌/오른쪽 */
  function physicalOf(vp) {
    var a = PV.pageSrc;
    if (a && a.length) return a[Math.max(0, Math.min(a.length - 1, vp))];
    return vp;
  }
  function sideOf(vp) {
    var a = PV.pageSide;
    if (a && a.length) return a[Math.max(0, Math.min(a.length - 1, vp))] || null;
    return null;
  }
  function slotOfMeasure(mi) {
    var vp = pageOfMeasure(mi);
    var pp = physicalOf(vp), half = sideOf(vp);
    /* OMR 은 한 장으로 읽었는데 뷰어가 좌/우로 나눠 보여 주는 경우(가로로 넓은 사진 등)에는
       지금 마디가 있는 반쪽으로 넘어가야 재생선이 보입니다 */
    if (!half && PV.sheetBars && global.slotOfPageHalf) {
      var b = PV.sheetBars[Math.max(0, Math.min(PV.sheetBars.length - 1, mi))];
      if (b) {
        try { return global.slotOfPageHalf(pp, (b.x0 >= 0.5 ? 'R' : 'L')); } catch (e) {}
      }
    }
    if (global.slotOfPageHalf) { try { return global.slotOfPageHalf(pp, half); } catch (e) {} }
    return pp;
  }

  function setViewerMode(mode, score) {
    PV.mode = mode;
    var note = q('#vpNote');
    if (mode === 'omr' && score) {
      PV.score = score;
      PV.pageMap = (score.meta && score.meta.pageMap) || null;
      PV.pageSide = (score.meta && score.meta.pageSide) || null;
      PV.pageSrc = (score.meta && score.meta.pageSrc) || null;
      PV.sheetBars = (score.meta && score.meta.sheetBars) || null;
      PV.engine = SA.create();
      PV.engine.setScore(score);
      PV.engine.setMetronome(true);
      PV.tp.use(PV.engine);
      if (global.hookTempo) { try { global.hookTempo('v', PV.engine); } catch (err) {} }
      PV.leadSkipQ = (score.meta && score.meta.leadSkipQ) || 0;
      if (global.SMPlay) {
        try {
          global.SMPlay.setGeom({
            bars: (score.meta && score.meta.sheetBars) || null,
            pageSrc: PV.pageSrc, pageSide: PV.pageSide
          });
        } catch (e) {}
      }
      if (note) note.textContent = '사진에서 읽은 멜로디로 재생합니다 · 쪽은 마디에 맞춰 자동으로 넘어갑니다';
    } else {
      /* 메트로놈만: 쪽마다 마디 수만큼 빈 마디를 만들어 셉니다 */
      var pages = V.pages ? V.pages.length : 1;
      var score2 = Sc.emptyScore({ title: '박자 세기', tempo: (PV.piece && PV.piece.tempo) || 84, ts: [4, 4] });
      var part = Sc.blankPart('piano', { name: '박자' });
      part.measures = [];
      for (var i = 0; i < Math.max(1, pages) * PV.barsPerPage; i++) part.measures.push(Sc.emptyMeasure([4, 4]));
      score2.parts = [part];
      PV.score = score2; PV.pageMap = null; PV.pageSide = null; PV.pageSrc = null; PV.sheetBars = null;
      PV.engine = SA.create();
      PV.engine.setScore(score2);
      PV.engine.setMetronome(true);
      PV.tp.use(PV.engine);
      if (global.hookTempo) { try { global.hookTempo('v', PV.engine); } catch (err) {} }
      PV.leadSkipQ = 0;
      if (global.SMPlay) { try { global.SMPlay.setGeom(null); } catch (e) {} }
      if (note) note.textContent = '아직 악보를 읽지 않았습니다 · [사진 악보 읽기]를 누르면 악보의 음으로 재생합니다';
    }
  }

  /* 사진·PDF 악보 읽기(OMR) → 편곡에도 씁니다
     1.7.3 — 설정에서 ‘AI 정밀 인식’을 켜 두었으면 Gemini 가 먼저 읽고,
     키가 없거나 한도(하루 약 50회)를 넘거나 오류가 나면 자체 엔진으로 넘어갑니다. */
  async function readPageImages(pieceId) {
    var d = await global.api('api/piece/' + pieceId);
    var pages = (d.piece && d.piece.pages_detail) || [];
    if (!pages.length) throw new Error('이 곡에는 읽을 쪽이 없습니다');
    var imgs = [];
    for (var i = 0; i < pages.length; i++) {
      imgs.push(await loadPageImage(global.Store.pageUrl(pages[i].id)));
    }
    return { imgs: imgs, pages: pages };
  }

  /* AI 인식이 안 된 이유를 사람 말로 */
  function aiReason(e) {
    if (!e) return '알 수 없는 오류';
    var c = e.code;
    if (c === 'quota') return '무료 한도(하루 약 50회)를 넘었습니다';
    if (c === 'nokey') return 'API 키가 없습니다';
    if (c === 'auth' || c === 'badrequest') return 'API 키가 올바르지 않습니다';
    if (c === 'net') return '인터넷에 연결하지 못했습니다';
    if (c === 'empty') return '음표를 찾지 못했습니다';
    if (c === 'badjson') return 'AI 응답을 이해하지 못했습니다';
    return e.message || '오류';
  }

  /* AI 정밀 인식 시도 — 실패하면 null 을 돌려주고 부르는 쪽이 오프라인으로 */
  async function aiRead(imgs, opts) {
    opts = opts || {};
    var AI = global.ScoreAI;
    if (!AI || !AI.enabled() || !AI.key() || !imgs || !imgs.length) return null;
    try {
      var r = await AI.recognize(imgs, {
        title: opts.title, tempo: opts.tempo,
        onProgress: function (i, n) { if (opts.onProgress) opts.onProgress(i, n); }
      });
      if (r && r.score) {
        toast('AI 정밀 인식(' + (r.model || 'Gemini') + ')으로 읽었습니다');
        return r.score;
      }
      return null;
    } catch (e) {
      var why = aiReason(e);
      toast('AI 인식 불가(' + why + ') · 자체 엔진으로 읽습니다');
      return null;
    }
  }

  async function readOmr(pieceId, onProgress, aiOpts) {
    var got = await readPageImages(pieceId);
    /* 1) AI 정밀 인식 */
    var aiScore = await aiRead(got.imgs, {
      title: (aiOpts && aiOpts.title) || (PV.piece && PV.piece.title),
      tempo: aiOpts && aiOpts.tempo,
      onProgress: function (i, n) { if (onProgress) onProgress(i + 1, n); }
    });
    if (aiScore) return { score: aiScore, ai: true };
    /* 2) 자체 오프라인 엔진 */
    var om = await global.GTO.analyze(got.imgs, function (i, n) { if (onProgress) onProgress(i, n); },
      { texts: got.pages.map(function (p) { return p.texts || null; }) });
    return { om: om };
  }

  function loadPageImage(url) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('쪽 그림을 열지 못했습니다')); };
      im.src = url;
    });
  }

  async function viewerReadOmr() {
    if (!PV.piece || PV.reading) return;
    PV.reading = true;
    var note = q('#vpNote');
    var aiOn = !!(global.ScoreAI && global.ScoreAI.enabled() && global.ScoreAI.key());
    if (note) note.textContent = aiOn ? 'AI 정밀 인식(Gemini)으로 읽는 중…' : '악보를 읽는 중… (쪽마다 조금 걸립니다)';
    try {
      var r = await readOmr(PV.piece.id, function (i, n) {
        if (note) note.textContent = (aiOn ? 'AI 정밀 인식 중… ' : '악보를 읽는 중… ') + i + '/' + n + '쪽';
      }, { title: PV.piece.title, tempo: PV.piece.tempo });
      if (r.score) {
        /* AI 정밀 인식 결과 */
        var bars = r.score.parts[0].measures.length;
        setViewerMode('omr', r.score);
        if (note) note.textContent = 'AI 정밀 인식(Gemini) 결과 · ' + bars + '마디 · 재생하면 쪽이 저절로 넘어갑니다';
        toast('AI 정밀 인식 · ' + bars + '마디');
        if (global.ScoreAnalysis) global.ScoreAnalysis.saveFromScore(PV.piece.id, r.score, 'omr');
        PV.reading = false;
        return;
      }
      var om = r.om;
      PV.om = om;
      var built = global.GTO.score(om);
      if (!om.play) {
        if (note) note.textContent = '이 악보에서는 음을 충분히 읽지 못했습니다 · 박자 세기로 재생합니다';
        setViewerMode('metronome');
      } else {
        var score = A.fromOmr(om, {
          title: PV.piece.title, tempo: (PV.piece && PV.piece.tempo) || 84
        });
        setViewerMode('omr', score);
        if (note) note.textContent = '악보에서 ' + coverageText({ bars: score.parts[0].measures.length, pages: (om.pages || []).length, pagesRead: om.pagesRead }, score) + ' · 재생하면 쪽이 저절로 넘어갑니다';
        toast('악보를 읽었습니다 · ' + score.parts[0].measures.length + '마디');
        /* 읽은 결과를 분석 기록으로 남겨 편곡·합주에서 다시 읽지 않게 합니다 */
        if (global.ScoreAnalysis) global.ScoreAnalysis.saveFromScore(PV.piece.id, score, 'omr');
      }
    } catch (e) {
      if (note) note.textContent = '악보를 읽지 못했습니다: ' + (e.message || e);
    }
    PV.reading = false;
  }

  function viewerClosed() {
    if (PV.engine) { try { PV.engine.stop(); } catch (e) {} }
    if (global.SMPlay) { try { global.SMPlay.setGeom(null); } catch (e) {} }
    PV.engine = null; PV.piece = null; PV.om = null; PV.score = null;
  }

  /* ==========================================================================
     4) 편곡 · 합주
     ========================================================================== */

  var AR = {
    source: null, score: null, base: null, diff: 'orig',
    sel: { piano: true, guitar: true, eguitar: false, violin: false, viola: false, cello: false,
           bass: true, flute: false, clarinet: false, trumpet: false, pad: false, drums: true },
    outScore: null, engine: null, tp: null, view: null, only: null, showAll: false, mounted: false, om: null,
    metroOnly: false, preset: null, lead: null,
    /* 1.7.6 — 실음/이조 보기, 파트별 역할 조정, 색소폰 종류, 편곡 원리 진단
       1.7.7 — 36악기 악기군 필터(group) */
    viewMode: 'concert', roles: {}, saxType: 'alto', check: null, group: 'all'
  };

  /* 36악기 — 악기 카드·믹서·내보내기가 모두 이 순서를 씁니다 */
  var INST_ORDER = (Sc.INSTRUMENT_ORDER || ['piano', 'ep', 'harpsi', 'organ',
    'cguitar', 'guitar', 'eguitar', 'bass', 'ukulele', 'harp',
    'violin', 'viola', 'cello', 'contrabass', 'pad',
    'piccolo', 'flute', 'oboe', 'ehorn', 'clarinet', 'bclarinet', 'bassoon', 'ssax', 'asax', 'tsax', 'bsax',
    'horn', 'trumpet', 'trombone', 'euphonium', 'tuba',
    'accordion', 'harmonica', 'marimba', 'timpani', 'drums']).slice();
  var GROUPS = Sc.INSTRUMENT_GROUPS || [
    { id: 'all', name: '전체' }, { id: 'keys', name: '건반' }, { id: 'guitar', name: '기타·발현' },
    { id: 'strings', name: '현악' }, { id: 'woodwind', name: '목관' }, { id: 'brass', name: '금관' },
    { id: 'reedperc', name: '리드·타악' }
  ];
  var INST_ICON = {
    piano: '🎹', ep: '🎹', organ: '🎹', harpsi: '🎼',
    cguitar: '🎸', guitar: '🎸', eguitar: '⚡', bass: '🎸', ukulele: '🪕', harp: '🎵',
    violin: '🎻', viola: '🎼', cello: '🎻', contrabass: '🎻', pad: '✨',
    piccolo: '🪈', flute: '🪈', oboe: '🎵', ehorn: '🎵', clarinet: '🎵', bclarinet: '🎵', bassoon: '🎺',
    ssax: '🎷', asax: '🎷', tsax: '🎷', bsax: '🎷',
    trumpet: '🎺', horn: '📯', trombone: '🎺', euphonium: '🎺', tuba: '🎺',
    accordion: '🪗', harmonica: '🎵', marimba: '🎶', timpani: '🥁', drums: '🥁'
  };

  /* 1.7.5 — 사진·그림 읽기 카드 아래에 ‘지금 어느 엔진으로 읽는지’를 적어 둡니다 */
  function refreshAiWayNote() {
    var el = q('#arAiWayNote');
    if (!el) return;
    var AI = global.ScoreAI;
    if (!AI) { el.textContent = '자체 엔진으로 읽습니다'; return; }
    var st = AI.state ? AI.state() : { enabled: false, hasKey: false, usedToday: 0, freePerDay: 50 };
    if (st.enabled && st.hasKey) {
      el.classList.add('on');
      el.textContent = 'AI 정밀 인식 켜짐 (Gemini) · 오늘 ' + (st.usedToday || 0) + '/' + (st.freePerDay || 50) + '회 사용';
    } else {
      el.classList.remove('on');
      el.textContent = st.hasKey ? '자체 엔진으로 읽습니다 · AI 정밀 인식이 꺼져 있어요 (설정에서 켜기)'
        : '자체 엔진으로 읽습니다 · AI 정밀 인식은 무료 Gemini 키를 넣으면 켜집니다';
    }
  }

  function mountPane() {
    refreshAiWayNote();
    if (!AR.mounted) {
      AR.mounted = true;
      renderInstrumentCards();
      refreshAiWayNote();
      var gbox = q('#arGroups');
      if (gbox) gbox.addEventListener('click', function (e) {
        var b = e.target.closest('[data-group]');
        if (!b) return;
        AR.group = b.dataset.group || 'all';
        renderInstrumentCards();
      });
      q('#arDiff').addEventListener('click', function (e) {
        var b = e.target.closest('[data-diff]');
        if (!b) return;
        AR.diff = b.dataset.diff;
        qa('#arDiff button').forEach(function (x) { x.classList.toggle('on', x === b); });
        if (AR.base) makeArrangement();
      });
      q('#arInstruments').addEventListener('click', function (e) {
        var b = e.target.closest('[data-inst]');
        if (!b) return;
        var id = b.dataset.inst;
        AR.sel[id] = !AR.sel[id];
        b.classList.toggle('on', AR.sel[id]);
        renderPresets();
        renderLeadRow();
      });
      var lsel = q('#arLeadSel');
      if (lsel) lsel.addEventListener('change', function () {
        AR.lead = this.value === 'auto' ? null : this.value;
        if (AR.base) makeArrangement();
        else renderLeadRow();
      });
      var pbox = q('#arPresets');
      if (pbox) pbox.addEventListener('click', function (e) {
        var b = e.target.closest('[data-preset]');
        if (!b) return;
        var p = (A.PRESETS || []).filter(function (x) { return x.id === b.dataset.preset; })[0];
        if (!p) return;
        applyPreset(p);
      });
      var mo = q('#arMetroOnly');
      if (mo) mo.addEventListener('click', function () { setArrangeMetroOnly(!AR.metroOnly); });
      q('#arPickLib').addEventListener('click', openLibraryPicker);
      q('#arDemo').addEventListener('click', loadDemo);
      q('#arMake').addEventListener('click', function () { makeArrangement(); });
      q('#arExportPdf').addEventListener('click', exportPdf);
      q('#arExportMidi').addEventListener('click', exportMidi);
      q('#arSave').addEventListener('click', saveToLibrary);
      q('#arFile').addEventListener('change', onArrangeFile);
      q('#arImg').addEventListener('change', onArrangeImage);
      var vmbox = q('#arViewMode');
      if (vmbox) vmbox.addEventListener('click', function (e) {
        var b = e.target.closest('[data-vm]');
        if (!b) return;
        setArrangeView(b.dataset.vm);
      });
      q('#arViewChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-pt]');
        if (!b) return;
        var pt = b.dataset.pt;
        if (pt === 'toggle') {
          AR.showAll = !AR.showAll;
          if (AR.showAll) AR.only = null;
          else AR.only = leadPartIndex();
        } else {
          AR.showAll = false;
          AR.only = Number(pt);
        }
        renderArrangeChips();
        drawArrangeScore();
      });
      AR.tp = makeTransport(q('#arTransport'), {
        onTick: function (s) {
          if (!s || !AR.view) return;
          paintMini(s);
          if (AR.engine && AR.engine.playing) R.focus(AR.view, s.measure, s.frac);
          else R.focus(AR.view, s.measure, 0);
        },
        onStop: function () { if (AR.view) R.clearFocus(AR.view); paintMini(AR.engine ? AR.engine.state() : null); },
        onMetroOnly: function (on) { setArrangeMetroOnly(on, true); }
      });
      wireMiniPlay();
      updateNowBar();
      renderPresets();
      renderLeadRow();
      setArrangeMetroOnly(AR.metroOnly);
      syncArrangeViewUI();
    }
    return AR;
  }

  /* 1.7.6 — 실음 보기 ↔ 이조 악보 보기 */
  function syncArrangeViewUI() {
    var btns = qa('#arViewMode button');
    btns.forEach(function (b) {
      b.classList.toggle('on', b.dataset.vm === AR.viewMode);
      b.setAttribute('aria-pressed', b.dataset.vm === AR.viewMode ? 'true' : 'false');
    });
    var note = q('#arViewModeNote');
    if (note) note.textContent = AR.viewMode === 'written'
      ? '이조악기는 기보음·기조표로 표시 · 재생 소리는 항상 실음(Concert) 그대로'
      : '편곡·화성은 항상 실음(Concert) 기준 · 이조악기는 [이조 악보 보기]로 기보음 표시';
  }
  function setArrangeView(mode) {
    AR.viewMode = mode === 'written' ? 'written' : 'concert';
    syncArrangeViewUI();
    if (AR.outScore) {
      renderArrangeChips();
      drawArrangeScore();
      renderCheck();
      updateNowBar();
    }
  }
  function transBadgeOf(p) {
    if (!p || p.inst === 'drums') return '';
    var ti = A.transInfo(p.inst, p.saxType, (AR.outScore && AR.outScore.meta && AR.outScore.meta.concertKey) || 0);
    return ti.offset ? (ti.offset > 0 ? ' +' + ti.offset : ' ' + ti.offset) : '';
  }

  /* ---- 곡 바로 아래 재생 막대의 요약 · 악보 아래 작은 재생 막대 ----
     1.7.3 — 사용자 요청: “곡 선택 후 편곡한 것 재생할 때 악기가 먼저 나와
     불편하니 재생버튼이 곡 바로 아래 있어야 편해”. */
  function updateNowBar() {
    var info = q('#arNowInfo'), badge = q('#arNowBadge');
    if (!info) return;
    if (!AR.outScore) {
      info.textContent = AR.score
        ? '악기를 고르고 [편곡 만들기]를 누르면 여기서 바로 들어 볼 수 있습니다.'
        : '서재에서 곡을 고르거나 파일을 불러오면 여기서 바로 들어 볼 수 있습니다.';
      if (badge) { badge.textContent = AR.score ? '악기 고르는 중' : '곡을 고르세요'; badge.classList.add('warn'); }
      return;
    }
    var parts = AR.outScore.parts, nb = 0;
    parts.forEach(function (p) { nb = Math.max(nb, p.measures.length); });
    var names = parts.slice(0, 4).map(function (p) { return Sc.instOf(p.inst).name; }).join(' · ');
    if (parts.length > 4) names += ' 외 ' + (parts.length - 4) + '개';
    info.innerHTML = '<b>' + esc(AR.outScore.title || '편곡') + '</b>' +
      '<div class="tags"><span>' + parts.length + '악기</span><span>' + nb + '마디</span>' +
      '<span>' + (AR.outScore.tempo || 0) + ' BPM</span><span>' + esc((A.DIFFS || {})[AR.diff] || '원곡') + '</span></div>' +
      '<div style="margin-top:4px">' + esc(names) + '</div>';
    if (badge) { badge.textContent = '재생 준비됨'; badge.classList.remove('warn'); }
  }

  function wireMiniPlay() {
    var box = q('#arMiniPlay');
    if (!box || box._wired) return;
    box._wired = true;
    box.innerHTML = '<button data-mp="play" aria-label="재생">▶</button>' +
      '<button data-mp="stop" aria-label="정지">■</button>' +
      '<span class="mp-pos" data-mp="pos">—</span>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mp]');
      if (!b || !AR.engine) return;
      var act = b.dataset.mp;
      if (act === 'play') { if (AR.engine.playing) AR.engine.pause(); else AR.engine.play(); }
      else if (act === 'stop') { AR.engine.stop(); if (AR.view) R.clearFocus(AR.view); }
      if (AR.tp) AR.tp.paint();
      paintMini(AR.engine.state());
    });
  }

  /* 악보 아래 작은 막대는 큰 막대와 같은 재생기를 띄웁니다(상태만 같이 그림) */
  var miniKey = '';
  function paintMini(s) {
    var box = q('#arMiniPlay');
    if (!box || !box._wired) return;
    var playing = !!(AR.engine && AR.engine.playing);
    var key = (playing ? 1 : 0) + '|' + (s ? s.measure : '') + '|' + (s ? s.rate : '') + '|' + (s ? s.tempo : '');
    if (key === miniKey) return;
    miniKey = key;
    var pb = box.querySelector('[data-mp="play"]');
    if (pb) { pb.textContent = playing ? '❚❚' : '▶'; pb.classList.toggle('on', playing); }
    var pos = box.querySelector('[data-mp="pos"]');
    if (pos) {
      pos.innerHTML = s
        ? '<b>' + ((s.measure || 0) + 1) + '마디</b> · ' + Math.round((s.rate || 1) * 100) + '% · ' + (s.tempo || '') + ' BPM'
        : '—';
    }
  }

  function renderGroupChips() {
    var box = q('#arGroups');
    if (!box) return;
    var counts = { all: INST_ORDER.length };
    INST_ORDER.forEach(function (id) {
      var g = (Sc.instOf(id) || {}).group || 'all';
      counts[g] = (counts[g] || 0) + 1;
    });
    box.innerHTML = GROUPS.map(function (g) {
      var n = counts[g.id] || 0;
      return '<button class="ar-group' + (AR.group === g.id ? ' on' : '') + '" data-group="' + g.id + '" aria-pressed="' +
        (AR.group === g.id ? 'true' : 'false') + '">' + esc(g.name) + ' <span>' + n + '</span></button>';
    }).join('');
  }

  function renderInstrumentCards() {
    renderGroupChips();
    var box = q('#arInstruments');
    if (!box) return;
    var list = INST_ORDER.filter(function (id) {
      if (AR.group === 'all' || !AR.group) return true;
      return ((Sc.instOf(id) || {}).group || '') === AR.group;
    });
    box.innerHTML = list.map(function (id) {
      var I = Sc.instOf(id);
      var tech = A.TECHNIQUE[id] || {};
      var ti = A.transInfo(id, null, 0);
      return '<button class="ar-instrument ' + (AR.sel[id] ? 'on' : '') + '" data-inst="' + id + '">' +
        '<span class="ic">' + (INST_ICON[id] || '🎵') + '</span>' +
        '<span class="nm"><b>' + esc(I.name) +
        (ti.offset ? ' <em class="trmini">' + esc(ti.offset > 0 ? '+' + ti.offset : '' + ti.offset) + '</em>' : '') +
        '</b><span>' + esc(tech[AR.diff] || '') + '</span></span>' +
        '</button>';
    }).join('');
  }

  /* 앙상블 프리셋 버튼 — 지금 고른 악기가 프리셋과 같으면 켜진 모양 */
  function renderPresets() {
    var box = q('#arPresets');
    if (!box) return;
    var list = A.PRESETS || [];
    var chosen = INST_ORDER.filter(function (id) { return !!AR.sel[id]; });
    box.innerHTML = list.map(function (p) {
      var same = chosen.length === p.insts.length && p.insts.every(function (id) { return chosen.indexOf(id) >= 0; });
      return '<button class="ar-preset' + (same ? ' on' : '') + '" data-preset="' + p.id + '">' + esc(p.name) +
        '<span>' + p.insts.length + '악기</span></button>';
    }).join('');
  }

  function applyPreset(p) {
    AR.sel = {};
    INST_ORDER.forEach(function (id) { AR.sel[id] = false; });
    p.insts.forEach(function (id) { if (AR.sel[id] !== undefined) AR.sel[id] = true; });
    AR.preset = p.id;
    AR.lead = null;
    AR.roles = {};
    AR.group = 'all';
    renderInstrumentCards();
    renderPresets();
    renderLeadRow();
    if (AR.base) makeArrangement();
    else arMsg('‘' + p.name + '’ 악기를 골랐습니다 · 곡을 불러오면 이 조합으로 편곡합니다.');
  }

  /* 1.7.4 — 주선율 악기 고르기. 고르지 않으면 악기 구성에서 자동으로 정합니다. */
  function renderLeadRow() {
    var sel = q('#arLeadSel'), note = q('#arLeadNote');
    if (!sel) return;
    var chosen = INST_ORDER.filter(function (id) { return AR.sel[id] && id !== 'drums'; });
    if (AR.lead && chosen.indexOf(AR.lead) < 0) AR.lead = null;
    var auto = (AR.outScore && AR.outScore.meta && AR.outScore.meta.lead) || null;
    var autoName = auto ? Sc.instOf(auto).name : '자동';
    var autoLabel = auto ? autoName + ')' : '악기 구성에 맞춰)';
    sel.innerHTML = '<option value="auto">자동 (' + esc(autoLabel) + '</option>' +
      chosen.map(function (id) {
        return '<option value="' + id + '"' + (AR.lead === id ? ' selected' : '') + '>' +
          esc(Sc.instOf(id).name) + '</option>';
      }).join('');
    sel.value = AR.lead || 'auto';
    if (note) {
      var leadNow = AR.lead || auto;
      note.textContent = leadNow
        ? Sc.instOf(leadNow).name + '이(가) 멜로디를 끌고 갑니다 · 반주는 뒤로 물러납니다'
        : '멜로디를 끌고 갈 악기 — 자동이면 악기 구성에서 고릅니다';
    }
  }

  /* 메트로놈만 모드 — 악기 소리를 모두 끄고 클릭만 (마디·쪽 진행은 그대로) */
  function setArrangeMetroOnly(on, fromTransport) {
    AR.metroOnly = !!on;
    if (AR.engine) AR.engine.setMetroOnly(AR.metroOnly);
    if (AR.tp && !fromTransport) AR.tp.setMetroOnly(AR.metroOnly);
    syncMoUI();
  }

  function syncMoUI() {
    var b = q('#arMetroOnly');
    if (b) {
      b.classList.toggle('on', AR.metroOnly);
      b.setAttribute('aria-pressed', AR.metroOnly ? 'true' : 'false');
    }
    var note = q('#arMoNote');
    if (note) {
      note.textContent = AR.metroOnly
        ? '악기 소리는 모두 꺼졌습니다 · 강박·약박 클릭만 울립니다'
        : '악기 소리를 모두 끄고 강박·약박만 셉니다 (빠르기 연동)';
    }
    var rows = qa('#arMixer .ar-mixrow');
    rows.forEach(function (r) { r.classList.toggle('silent', AR.metroOnly); });
  }

  function arMsg(msg, err) {
    var el = q('#arMsg');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('err', !!err);
  }

  function setSource(score, label) {
    AR.score = score;
    AR.base = A.baseOf(score);
    AR.source = label || (score.title || '악보');
    var st = Sc.stats(score);
    var info = q('#arSrcInfo');
    var badge = q('#arSrcBadge');
    if (badge) { badge.textContent = label || '불러옴'; badge.classList.remove('warn'); }
    if (info) {
      info.hidden = false;
      var chords = (AR.base.chords || []).filter(Boolean);
      var pgN = (score.meta && score.meta.pages) || 0;
      info.innerHTML = '<b>' + esc(score.title || '곡') + '</b>' +
        '<div class="row"><span>' + st.bars + '마디</span><span>' + st.notes + '음</span>' +
        '<span>' + (score.parts.length) + '파트</span><span>' + (score.tempo) + ' BPM</span>' +
        (pgN ? '<span>총 ' + pgN + '쪽</span>' : '') +
        '<span>코드 ' + chords.length + '개</span>' +
        (score.meta && score.meta.auto ? '<span>자동 분석</span>' : '') +
        (score.meta && score.meta.omr ? '<span>사진에서 읽음</span>' : '') + '</div>' +
        '<div class="row">' + esc((chords.slice(0, 12).join(' · ') || '코드를 찾지 못했습니다')) + '</div>';
    }
    arMsg('악기를 골라 [편곡 만들기]를 누르세요.');
    updateNowBar();
    if (Object.keys(AR.sel).some(function (k) { return AR.sel[k]; })) makeArrangement();
  }

  function makeArrangement() {
    if (!AR.base) { arMsg('먼저 곡을 불러와 주세요.', true); return; }
    var list = INST_ORDER.filter(function (id) { return AR.sel[id]; }).map(function (id) {
      return { inst: id, diff: AR.diff };
    });
    if (!list.length) { arMsg('악기를 하나 이상 골라 주세요.', true); return; }
    AR.outScore = A.buildSet(AR.base, list, { lead: AR.lead, roles: AR.roles, saxType: AR.saxType });
    AR.outScore.title = (AR.score && AR.score.title) || '편곡';
    AR.outScore.composer = (AR.score && AR.score.composer) || '';
    /* 1.7.5 — 사용자 요청: “편곡 후 연주 시 굳이 악보에 모든 편곡 악보가 보일
       필요가 없고 필요할 때만 보이는 게 깔끔”. 기본은 주선율 한 줄만 보여 주고,
       전체 악보는 [📖 편곡 전체 악보 보기]로 펼칩니다. */
    AR.only = leadPartIndex();
    AR.showAll = false;
    bindArrangeEngine();
    renderArrangeChips();
    drawArrangeScore();
    renderCheck();
    renderPresets();
    var nparts = AR.outScore.parts.length;
    var nb = 0;
    AR.outScore.parts.forEach(function (p) { nb = Math.max(nb, p.measures.length); });
    var dropped = (AR.outScore.meta && AR.outScore.meta.dropped) || [];
    var leadName = (AR.outScore.meta && AR.outScore.meta.leadName) || '';
    arMsg(nparts + '개 악기로 편곡했습니다 · ' + nb + '마디 전체 · 난이도 ' + (A.DIFFS[AR.diff] || AR.diff) +
      (leadName ? (' · 주선율 ' + leadName) : '') +
      (dropped.length ? (' · MIDI 16채널이라 ' + dropped.length + '파트는 내보내기에서 빠집니다') : '') +
      ' · 합주로 들어 보거나 PDF·MIDI로 내보내세요.');
    renderLeadRow();
    updateNowBar();
    paintMini(AR.engine ? AR.engine.state() : null);
    /* 재생 버튼이 있는 곳(곡 바로 아래)으로 — 악기를 지나 내려가지 않게 */
    var now = q('#arNowCard');
    if (now) { try { now.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { try { now.scrollIntoView(); } catch (e2) {} } }
  }

  /* 주선율 파트의 자리 — 없으면 첫 파트 */
  function leadPartIndex() {
    if (!AR.outScore) return 0;
    var idx = -1;
    AR.outScore.parts.forEach(function (p, i) {
      if (p.role === 'melody' || p.role === 'lead') idx = i;
    });
    if (idx < 0) {
      var name = AR.outScore.meta && AR.outScore.meta.lead;
      AR.outScore.parts.forEach(function (p, i) { if (name && p.inst === name) idx = i; });
    }
    return idx < 0 ? 0 : idx;
  }

  function renderArrangeChips() {
    var box = q('#arViewChips');
    if (!box || !AR.outScore) return;
    var all = !!AR.showAll;
    var html = '<button class="ar-partchip wide' + (all ? ' on' : '') + '" data-pt="toggle" aria-pressed="' + (all ? 'true' : 'false') + '">' +
      (all ? '📕 편곡 악보 접기 (주선율만 보기)' : '📖 편곡 전체 악보 보기 (' + AR.outScore.parts.length + '개 악기)') +
      '</button>';
    var written = AR.viewMode === 'written';
    if (!all) {
      AR.outScore.parts.forEach(function (p, i) {
        var tb = written ? transBadgeOf(p) : '';
        html += '<button class="ar-partchip ' + (AR.only === i ? 'on' : '') + '" data-pt="' + i + '">' + esc(p.name) +
          (tb ? ' <span class="trmini">' + esc(tb.trim()) + '</span>' : '') + '</button>';
      });
    }
    box.innerHTML = html;
    var note = all
      ? '모든 악기의 악보를 펼쳤습니다 — 다시 접으려면 위 버튼을 누르세요.'
      : '지금은 ' + esc((AR.outScore.parts[AR.only == null ? leadPartIndex() : AR.only] || {}).name || '한 파트') +
        ' 악보만 보입니다 (' + (written ? '이조 악보 · 기보음' : '실음') + '). 전체 악보는 [📖 편곡 전체 악보 보기]로.';
    box.insertAdjacentHTML('afterend', '');
    var fn = q('#arFoldNote');
    if (!fn) {
      fn = document.createElement('div');
      fn.id = 'arFoldNote'; fn.className = 'ar-foldnote';
      box.parentNode.insertBefore(fn, box.nextSibling);
    }
    fn.textContent = note;
    fn.hidden = !AR.outScore;
  }

  function drawArrangeScore() {
    var box = q('#arScore');
    if (!box || !AR.outScore) return;
    var all = !!AR.showAll, written = AR.viewMode === 'written';
    /* 1.7.6 — 표시 단계에서만 이조 사본을 만듭니다. 재생은 실음 AR.outScore 그대로. */
    var src = written ? A.transposeScore(AR.outScore, 'written', { chords: all ? 'concert' : 'written' }) : AR.outScore;
    var score = src;
    if (!all) {
      var idx = AR.only == null ? leadPartIndex() : AR.only;
      score = JSON.parse(JSON.stringify(src));
      score.parts = [src.parts[idx]];
      score.title = src.title;
    }
    var width = box.clientWidth || 360;
    AR.view = R.draw(box, score, {
      width: width - 4, scrollBox: box, showTab: true, showChords: all && !written,
      perRow: width >= 700 ? (score.parts.length > 3 ? 2 : 3) : (score.parts.length > 3 ? 1 : 2)
    });
    renderMixer();
  }

  /* 편곡 원리 체크 — 실음/이조 · 음역 적합 · 저음 한계 · 성부 균형 · 호흡 · 충돌 */
  function renderCheck() {
    var box = q('#arCheck');
    if (!box) return;
    if (!AR.outScore) { box.hidden = true; return; }
    var chk = A.checkArrangement(AR.outScore);
    AR.check = chk;
    var roleOrder = ['lead', 'obligato', 'harmony', 'inner', 'comp', 'bass'];
    var roleTxt = roleOrder.filter(function (r) { return chk.roleCounts[r]; }).map(function (r) {
      return (A.ROLE_SHORT[r] || r) + ' ' + chk.roleCounts[r];
    }).join(' · ') || '—';
    var trans = chk.transposing || [];
    var pct = chk.range.total ? Math.round(100 * chk.range.inRange / chk.range.total) : 100;
    var items = [
      { k: '실음/이조', ok: true, t: (AR.viewMode === 'written' ? '이조 악보 보기' : '실음 보기') +
        ' · 편곡은 C 실음 기준' + (trans.length
          ? ' · 이조악기 ' + trans.length + '개 (' + trans.map(function (x) { return x.name + (x.offset < 0 ? '' : '+') + x.offset; }).join(', ') + ')'
          : ' · 이조악기 없음') },
      { k: '음역 적합', ok: chk.range.inRange === chk.range.total,
        t: '연주 가능 음역 ' + chk.range.inRange + '/' + chk.range.total + ' (' + pct + '%) · 스윗 스팟 ' +
          chk.range.sweetPct + '%' + (chk.shifted ? ' · 옥타브 보정 ' + chk.shifted + '음' : '') },
      { k: '저음 탁함 방지', ok: chk.lowLimit.violations === 0,
        t: 'C3(48) 아래 2·3도 밀집 ' + chk.lowLimit.violations + '곳 · 근음·5도·옥타브 위주' +
          (chk.lowFixed ? ' (정리 ' + chk.lowFixed + '음)' : '') },
      { k: '성부 균형', ok: !!chk.roleCounts.lead, t: roleTxt },
      { k: '관악 호흡', ok: true, t: chk.breath ? '호흡 쉼표 ' + chk.breath + '곳' : '호흡 필요 없음' },
      { k: '성부 충돌', ok: chk.clashes === 0, t: '단2도·단9도 동시 충돌 ' + chk.clashes + '곳' }
    ];
    var allOk = items.every(function (x) { return x.ok; });
    box.hidden = false;
    box.innerHTML = '<div class="ar-checkhead"><b>🔎 편곡 원리 체크</b>' +
      (window.SCILLUS ? SCILLUS.check() : '') +
      '<span class="ar-checkstate ' + (allOk ? 'ok' : 'warn') + '">' + (allOk ? '모든 원리 통과' : '확인 필요') + '</span></div>' +
      '<div class="ar-checkgrid">' + items.map(function (it) {
        return '<div class="ar-checkitem ' + (it.ok ? 'ok' : 'warn') + '"><b>' + (it.ok ? '✓ ' : '! ') +
          esc(it.k) + '</b><span>' + esc(it.t) + '</span></div>';
      }).join('') + '</div>';
  }

  function bindArrangeEngine() {
    if (!AR.outScore) return;
    if (!AR.engine) AR.engine = SA.create();
    /* 지금 믹서 상태를 유지한 채 곡만 바꿉니다 */
    AR.engine.setScore(AR.outScore);
    AR.engine.setMetroOnly(AR.metroOnly);
    AR.tp.use(AR.engine);
  }

  var ROLE_LABEL = { melody: '주선율', lead: '주선율', obligato: '대선율', harmony: '화음', inner: '내성부',
    comp: '반주', bass: '저음', accompaniment: '반주' };
  function renderMixer() {
    var box = q('#arMixer');
    if (!box || !AR.engine) return;
    var parts = AR.engine.parts();
    box.innerHTML = parts.map(function (p, i) {
      var opts = INST_ORDER.map(function (id) {
        return '<option value="' + id + '"' + (p.inst === id ? ' selected' : '') + '>' + esc(Sc.instOf(id).name) + '</option>';
      }).join('');
      var isLead = p.role === 'melody' || p.role === 'lead';
      var curRole = p.planRole || (p.role === 'melody' ? 'lead' : p.role);
      var rl = ROLE_LABEL[curRole] || '';
      var roleSel = (A.ROLE_OPTIONS || []).map(function (o) {
        return '<option value="' + o.id + '"' + (curRole === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>';
      }).join('');
      var ti = A.transInfo(p.inst, p.saxType, (AR.outScore && AR.outScore.meta && AR.outScore.meta.concertKey) || 0);
      var saxSel = p.inst === 'sax' ? '<span class="lbl">색소폰</span><select data-act="sax" aria-label="색소폰 종류">' +
        (A.SAX_ORDER || ['soprano', 'alto', 'tenor', 'baritone']).map(function (id) {
          var st = A.SAX_TYPES[id];
          return '<option value="' + id + '"' + ((p.saxType || AR.saxType) === id ? ' selected' : '') + '>' + esc(st.name) + '</option>';
        }).join('') + '</select>' : '';
      return '<div class="ar-mixrow' + (isLead ? ' lead' : '') + '" data-i="' + i + '">' +
        '<div class="top">' +
        '<div class="nm">' + esc(p.name) +
        (rl ? ' <span class="rolebadge' + (isLead ? ' lead' : '') + '">' + esc(rl) + '</span>' : '') +
        '<span>' + esc(Sc.instOf(p.inst).name) + (p.inst === 'sax' ? ' (' + esc(ti.name) + ')' : '') +
        ' · ' + esc((A.TECHNIQUE[p.inst] || {})[AR.diff] || '') + '</span></div>' +
        '<button class="tiny ' + (p.mute ? 'on' : '') + '" data-act="mute" aria-label="끄기">M</button>' +
        '<button class="tiny solo ' + (p.solo ? 'on' : '') + '" data-act="solo" aria-label="단독">S</button>' +
        '<button class="mini" data-act="off" aria-label="파트 빼기">✕</button>' +
        '</div>' +
        '<div class="row2">' +
        '<input type="range" min="0" max="200" value="' + Math.round((p.volume || 0.8) * 100) + '" data-act="vol" aria-label="음량">' +
        '<select data-act="inst" aria-label="음색">' + opts + '</select>' +
        '</div>' +
        '<div class="ctl">' +
        '<span class="lbl">역할</span><select data-act="role" aria-label="역할">' + roleSel + '</select>' +
        saxSel +
        '<span class="lbl">이조</span><span class="trinfo">' + esc(ti.text) + '</span>' +
        '</div>' +
        '<div class="ctl">' +
        '<span class="lbl">옥타브</span>' +
        '<button class="tiny oct" data-act="octd" aria-label="옥타브 내리기">−8</button>' +
        '<b class="num">' + (p.octave || 0) + '</b>' +
        '<button class="tiny oct" data-act="octu" aria-label="옥타브 올리기">+8</button>' +
        '<span class="lbl" style="margin-left:4px">연주 조옮김</span>' +
        '<button class="tiny tr" data-act="trd" aria-label="반음 내리기">♭</button>' +
        '<b class="num">' + (p.transpose || 0) + '</b>' +
        '<button class="tiny tr" data-act="tru" aria-label="반음 올리기">♯</button>' +
        '</div>' +
        '</div>';
    }).join('');
    if (!box._wired) {
      box._wired = true;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        var row = b.closest('.ar-mixrow');
        var i = Number(row.dataset.i);
        var p = AR.engine.parts()[i];
        if (!p) return;
        var act = b.dataset.act;
        if (act === 'mute') AR.engine.setPart(i, { mute: !p.mute });
        else if (act === 'solo') AR.engine.setPart(i, { solo: !p.solo });
        else if (act === 'octd') AR.engine.setPart(i, { octave: Math.max(-2, (p.octave || 0) - 1) });
        else if (act === 'octu') AR.engine.setPart(i, { octave: Math.min(2, (p.octave || 0) + 1) });
        else if (act === 'trd') AR.engine.setPart(i, { transpose: Math.max(-12, (p.transpose || 0) - 1) });
        else if (act === 'tru') AR.engine.setPart(i, { transpose: Math.min(12, (p.transpose || 0) + 1) });
        else if (act === 'off') { AR.sel[p.inst] = false; renderInstrumentCards(); makeArrangement(); return; }
        renderMixer();
      });
      box.addEventListener('input', function (e) {
        var r = e.target.closest('[data-act="vol"]');
        if (!r) return;
        var i = Number(r.closest('.ar-mixrow').dataset.i);
        AR.engine.setPart(i, { volume: Number(r.value) / 100 });
      });
      box.addEventListener('change', function (e) {
        var rs = e.target.closest('[data-act="role"]');
        if (rs) {
          var ri = Number(rs.closest('.ar-mixrow').dataset.i);
          var rp = AR.engine.parts()[ri];
          if (!rp) return;
          AR.roles[rp.inst] = rs.value;
          if (rs.value === 'lead') AR.lead = rp.inst;
          else if (AR.lead === rp.inst) AR.lead = null;
          makeArrangement();
          return;
        }
        var ss = e.target.closest('[data-act="sax"]');
        if (ss) {
          AR.saxType = ss.value;
          makeArrangement();
          return;
        }
        var s = e.target.closest('[data-act="inst"]');
        if (!s) return;
        var i = Number(s.closest('.ar-mixrow').dataset.i);
        AR.engine.setPart(i, { inst: s.value });
        renderMixer();
      });
    }
    syncMoUI();
  }

  /* --- 곡 불러오기 --- */

  function openLibraryPicker() {
    if (!S.pieces) return;
    var wrap = mk('div', 'picksheet');
    wrap.innerHTML = '<div class="pick-box"><div class="pick-head"><b>서재에서 고르기</b>' +
      '<button class="mini" data-close="1" aria-label="닫기">✕</button></div>' +
      '<div class="pick-list">' +
      S.pieces.map(function (p) {
        var kind = p.kind === 'tab'
          ? (/^(xml|musicxml|mxl)$/i.test(p.file_kind || '') ? 'MusicXML' : /^(mid|midi|kar)$/i.test(p.file_kind || '') ? '미디' : '탭')
          : (p.pages || 0) + '쪽';
        return '<button class="pick-row" data-id="' + p.id + '"><span class="t">' + esc(p.title || '제목 없음') + '</span>' +
          '<span class="k">' + esc(kind) + '</span></button>';
      }).join('') +
      '</div></div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.closest('[data-close]')) { wrap.remove(); return; }
      var row = e.target.closest('[data-id]');
      if (!row) return;
      var p = S.byId.get(row.dataset.id);
      wrap.remove();
      if (p) loadPieceIntoArrange(p);
    });
  }

  async function loadPieceIntoArrange(p) {
    arMsg('‘' + p.title + '’ 를 불러오는 중…');
    try {
      if (p.kind === 'tab') {
        var song = await global.Store.tabOf(p.id);
        if (!song) throw new Error('악보 데이터를 찾지 못했습니다');
        var score = Sc.fromSong(song, { title: p.title, composer: p.composer });
        setSource(score, /^(xml|musicxml|mxl)$/i.test(p.file_kind || '') ? 'MusicXML' :
          /^(mid|midi|kar)$/i.test(p.file_kind || '') ? '미디' : '탭 악보');
      } else {
        /* 서재에 올릴 때 자동 분석해 둔 곡이 있으면 다시 읽지 않고 바로 편곡 */
        var saved = global.ScoreAnalysis ? await global.ScoreAnalysis.scoreOf(p.id, { piece: p }) : null;
        if (saved) {
          setSource(saved.score, '자동 분석 · 사진 악보');
          return;
        }
        arMsg('사진·PDF 악보를 읽는 중… (쪽마다 조금 걸립니다)');
        var got = await readOmr(p.id, function (i, n) { arMsg('사진 악보를 읽는 중… ' + i + '/' + n + '쪽'); },
          { title: p.title, tempo: p.tempo || 84 });
        if (got.score) {
          setSource(got.score, 'AI 정밀 인식 · 사진 악보');
          if (global.ScoreAnalysis) global.ScoreAnalysis.saveFromScore(p.id, got.score, 'omr');
          return;
        }
        var om = got.om;
        AR.om = om;
        var built = global.GTO.score(om);
        if (!built.play) {
          arMsg('이 악보에서는 음을 충분히 읽지 못했습니다. 다른 쪽을 쓰거나 파일을 직접 열어 주세요.', true);
        }
        var sc = A.fromOmr(om, { title: p.title, tempo: p.tempo || 84 });
        setSource(sc, 'OMR · 사진 악보');
        if (built.play && global.ScoreAnalysis) global.ScoreAnalysis.saveFromScore(p.id, sc, 'omr');
      }
    } catch (e) {
      arMsg('불러오지 못했습니다: ' + (e.message || e), true);
    }
  }

  async function loadDemo() {
    try {
      arMsg('예제 곡을 불러오는 중…');
      var res = await fetch('midi/romanza.mid');
      var buf = await res.arrayBuffer();
      var score = Sc.fromMidi(buf, '로망스 (예제)');
      setSource(score, '미디 · 예제');
    } catch (e) {
      arMsg('예제 곡을 불러오지 못했습니다: ' + (e.message || e), true);
    }
  }

  async function onArrangeFile(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    arMsg('‘' + f.name + '’ 를 읽는 중…');
    try {
      var buf = await f.arrayBuffer();
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      var song = null;
      if (ext === 'mid' || ext === 'midi' || ext === 'kar') {
        setSource(Sc.fromMidi(buf, f.name), '미디');
        return;
      }
      if (ext === 'xml' || ext === 'musicxml') {
        var text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
        setSource(Sc.fromMusicXML(text, f.name), 'MusicXML');
        return;
      }
      song = await global.TabParse.parseTab(buf, f.name);
      var score = Sc.fromSong(song, { title: song.title, composer: song.artist });
      score.title = score.title || f.name.replace(/\.[^.]+$/, '');
      setSource(score, '탭 악보');
    } catch (err) {
      arMsg('읽지 못했습니다: ' + (err.message || err), true);
    }
  }

  async function onArrangeImage(e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    try {
      arMsg('사진·PDF 악보를 읽는 중…');
      var blobs = [], pageTexts = [];
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
          var pages = await global.Store.pdfToImages(f, 60);
          blobs = blobs.concat(pages);
          pageTexts = pageTexts.concat(pages.texts || pages.map(function () { return null; }));
        } else {
          blobs.push(f);
          pageTexts.push(null);
        }
      }
      var imgs = [];
      for (var k = 0; k < blobs.length; k++) imgs.push(await loadBlobImage(blobs[k]));
      var title = files[0].name.replace(/\.[^.]+$/, '');
      /* 1) AI 정밀 인식(설정에서 켠 경우) */
      var aiScore = await aiRead(imgs, {
        title: title, tempo: 84,
        onProgress: function (a, b2) { arMsg('AI 정밀 인식 중… ' + (a + 1) + '/' + b2 + '쪽'); }
      });
      if (aiScore) { setSource(aiScore, 'AI 정밀 인식 · 사진 악보'); return; }
      /* 2) 자체 엔진 */
      var om = await global.GTO.analyze(imgs, function (a, b2) { arMsg('악보를 읽는 중… ' + a + '/' + b2 + '쪽'); },
        { texts: pageTexts });
      AR.om = om;
      var built = global.GTO.score(om);
      if (!built.play) arMsg('음을 충분히 읽지 못했습니다. 악보가 흐리면 더 밝게 찍은 사진으로 해 보세요.', true);
      var score = A.fromOmr(om, { title: title, tempo: 84 });
      setSource(score, 'OMR · 사진 악보');
    } catch (err) {
      arMsg('읽지 못했습니다: ' + (err.message || err), true);
    }
  }

  function loadBlobImage(blob) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('그림을 열지 못했습니다')); };
      im.src = u;
    });
  }

  /* --- 내보내기 · 저장 --- */

  function fileBase() {
    var t = (AR.outScore && AR.outScore.title) || '편곡';
    return String(t).replace(/[\\/:*?"<>|]/g, '_').slice(0, 50);
  }

  async function exportPdf() {
    if (!AR.outScore) { arMsg('먼저 편곡을 만들어 주세요.', true); return; }
    arMsg('PDF를 만드는 중…');
    try {
      var src = AR.viewMode === 'written'
        ? A.transposeScore(AR.outScore, 'written', { chords: 'concert' })
        : AR.outScore;
      var bytes = await A.pdfBytes(src, { width: 900, perRow: 3, showTab: true,
        showChords: AR.viewMode !== 'written' });
      var blob = new Blob([bytes], { type: 'application/pdf' });
      var msg = await global.saveBlobFile(blob, fileBase() + '-편곡.pdf');
      arMsg('PDF · ' + Math.round(blob.size / 1024) + 'KB · ' + msg);
      toast('PDF를 만들었습니다');
    } catch (e) {
      arMsg('PDF를 만들지 못했습니다: ' + (e.message || e), true);
    }
  }

  async function exportMidi() {
    if (!AR.outScore) { arMsg('먼저 편곡을 만들어 주세요.', true); return; }
    try {
      var bytes = Sc.toMidi(AR.outScore);
      var blob = new Blob([bytes], { type: 'audio/midi' });
      var msg = await global.saveBlobFile(blob, fileBase() + '-편곡.mid');
      arMsg('MIDI · ' + Math.round(blob.size / 1024) + 'KB · ' + msg);
      toast('MIDI를 만들었습니다');
    } catch (e) {
      arMsg('MIDI를 만들지 못했습니다: ' + (e.message || e), true);
    }
  }

  async function saveToLibrary() {
    if (!AR.outScore) { arMsg('먼저 편곡을 만들어 주세요.', true); return; }
    try {
      var song = Sc.scoreToSong(AR.outScore);
      song.title = fileBase() + ' · 편곡';
      var r = await global.Store.addSongPiece({
        title: song.title, composer: AR.outScore.composer || '',
        song: song, source: '편곡·합주', file_kind: 'arrange'
      });
      if (global.refresh) await global.refresh();
      arMsg('서재에 저장했습니다 · ' + r.tracks + '파트 (서재 탭에서 열 수 있습니다)');
      toast('서재에 저장했습니다');
    } catch (e) {
      arMsg('저장하지 못했습니다: ' + (e.message || e), true);
    }
  }

  /* 편곡 화면을 서재의 곡에서 바로 열 때 */
  function sendPiece(pieceId) {
    var p = S.byId ? S.byId.get(pieceId) : null;
    if (!p) return;
    if (global.setView) global.setView('score');
    mountPane();
    setTimeout(function () { loadPieceIntoArrange(p); }, 60);
  }

  /* ==========================================================================
     5) 내보내기
     ========================================================================== */

  global.ScoreUI = {
    openScore: openScore,
    closeScore: closeScore,
    isScoreOpen: function () { return SV.open; },
    scoreKey: scoreKey,
    refreshScore: function () {
      renderPartChips();
      drawScore();
      if (SV.engine) {
        try { SV.engine.onTick(SV.engine.state()); } catch (e) {}
      }
    },
    resizeScore: function () {
      if (!SV.open) return;
      var m = SV.engine ? SV.engine.state().measure : 0;
      drawScore();
      if (SV.view) R.focus(SV.view, m, 0);
    },
    viewerOpened: viewerOpened,
    viewerClosed: viewerClosed,
    viewerReadOmr: viewerReadOmr,
    mountPane: mountPane,
    sendPiece: sendPiece,
    loadPiece: loadPieceIntoArrange,
    exportPdf: exportPdf,
    exportMidi: exportMidi,
    setNatural: applyNatural,
    isNatural: function () { return NAT; },
    _sv: SV, _ar: AR, _pv: PV
  };
})(window);
