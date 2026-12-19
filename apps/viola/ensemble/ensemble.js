/* ==========================================================================
   🎻 합주·편곡 — 악기 홈티처 3종(클래식기타·플루트·색소폰) + 서양악기 4종(바이올린·비올라·첼로·피아노) 공용 모듈
   --------------------------------------------------------------------------
   악보 서재 1.7.7 의 전문가 편곡·합주·이조 엔진을 각 악기 앱의
   「🎻 합주·편곡」 탭 안에서 그대로 씁니다.

     · 곡: 내장 예제곡 7곡(퍼블릭 도메인 멜로디 + 로망스 미디) · MIDI/MusicXML 파일
     · 36악기(악기군 필터 7칩) · 앙상블 프리셋 15종 · 주선율 악기 · 난이도 3종
     · 편곡 만들기 → 악보(실음 / 이조 악보 보기 토글) + 편곡 원리 체크 + 합주 믹서
     · 재생: ScoreAudio(내장 VSCO 2 CE 녹음 15악기 + 합성 폴백 · 36악기 사운드폰트
       매핑/합성 프로필) · 메트로놈만 · 빠르기 · 파트별 M/S/음량/음색/역할/옥타브/조옮김
     · 앱 정체성: 클래식기타(+12 기보) / 플루트(C 실음) / 색소폰(알토·테너·소프라노·바리톤 연동)

   바깥으로 내보내는 것: window.Ensemble
     Ensemble.mount(hostEl, { app: 'guitar'|'flute'|'sax' })
   ========================================================================== */
(function (global) {
  'use strict';

  var S = global.Score;
  var A = global.Arrange;
  var SA = global.ScoreAudio;
  var R = global.ScoreRender;
  var ES = global.EnsembleSongs;

  var SAX_ID = { soprano: 'ssax', alto: 'asax', tenor: 'tsax', baritone: 'bsax' };
  var SAX_NAME = { soprano: '소프라노 색소폰', alto: '알토 색소폰', tenor: '테너 색소폰', baritone: '바리톤 색소폰' };
  var SAX_ORDER = ['soprano', 'alto', 'tenor', 'baritone'];

  var CFG = {
    guitar: {
      app: 'guitar', name: '클래식기타 홈티처', emoji: '🎸',
      myInst: 'cguitar', myLabel: '클래식 기타',
      myNote: '기보 +12 — 소리보다 한 옥타브 높게 적는 악기라 [이조 악보 보기]에서 기보음(+12)과 8vb 표기를 확인할 수 있어요',
      defaultSong: 'romanza',
      sel: ['cguitar', 'guitar', 'harp', 'cello', 'flute'],
      lead: 'cguitar',
      intro: '클래식기타를 주선율로 세우고 어쿠스틱 기타·하프·첼로·플루트를 함께 편곡합니다. 36가지 악기를 골라 클래식기타 앙상블부터 풀 오케스트라까지 합주시켜 보세요.'
    },
    flute: {
      app: 'flute', name: '플루트 홈티처', emoji: '🪈',
      myInst: 'flute', myLabel: '플루트',
      myNote: 'C 실음(이조 없음) — 기보음과 실음이 같아요',
      defaultSong: 'minuet',
      sel: ['flute', 'oboe', 'clarinet', 'bassoon', 'horn'],
      lead: 'flute',
      intro: '플루트를 주선율로 세우고 목관 5중주·관악 합주·풀 오케스트라까지 편곡합니다. 호흡 쉼표·음역·스윗 스팟을 편곡 원리 체크로 확인하며 합주로 들어 보세요.'
    },
    sax: {
      app: 'sax', name: '색소폰 홈티처', emoji: '🎷',
      myInst: 'asax', myLabel: '색소폰',
      myNote: '내 색소폰(알토 +9 · 테너 +14 · 소프라노 +2 · 바리톤 +21)에 맞춰 주선율을 세우고, [이조 악보 보기]로 기보음·기조표를 확인해요',
      defaultSong: 'ode',
      sel: ['ssax', 'asax', 'tsax', 'bsax'],
      lead: 'asax', saxSync: true,
      intro: '지금 고른 내 색소폰을 주선율로 세우고 색소폰 4중주·재즈 빅밴드·재즈 합주로 편곡합니다. 색소폰 종류를 바꾸면 주선율 악기와 이조 기보가 함께 바뀝니다.'
    }
,
    violin: {
      app: 'violin', name: '바이올린 홈티처', emoji: '🎻',
      myInst: 'violin', myLabel: '바이올린',
      myNote: 'C 실음(이조 없음) — 기보음과 실음이 같아요. G3·D4·A4·E5 4현을 주선율로 세웁니다',
      defaultSong: 'minuet',
      sel: ['violin', 'viola', 'cello', 'contrabass', 'piano'],
      lead: 'violin',
      intro: '바이올린을 주선율로 세우고 현악 4중주·현악 합주·풀 오케스트라까지 편곡합니다. 현악 음역·스윗 스폿을 편곡 원리 체크로 확인하며 합주로 들어 보세요.'
    },
    viola: {
      app: 'viola', name: '비올라 홈티처', emoji: '🎻',
      myInst: 'viola', myLabel: '비올라',
      myNote: 'C 실음(이조 없음) — 가온음자리표(알토 보표) 악기라 악보 위 가운데 줄이 가운데 도(C4)예요',
      defaultSong: 'minuet',
      sel: ['viola', 'violin', 'cello', 'contrabass', 'piano'],
      lead: 'viola',
      intro: '비올라를 주선율로 세우고 현악 4중주·현악 합주·실내악 4중주까지 편곡합니다. 알토 음역(중음역)의 내성부와 화음을 편곡 원리 체크로 확인해 보세요.'
    },
    cello: {
      app: 'cello', name: '첼로 홈티처', emoji: '🎻',
      myInst: 'cello', myLabel: '첼로',
      myNote: 'C 실음(이조 없음) — 낮은음자리표(베이스)·테너자리표 악기예요',
      defaultSong: 'ode',
      sel: ['cello', 'violin', 'viola', 'contrabass', 'piano'],
      lead: 'cello',
      intro: '첼로를 주선율로 세우고 현악 4중주·현악 합주·어쿠스틱 트리오까지 편곡합니다. 깊은 저음(C2~E4)과 노래하는 음색을 편곡 원리 체크로 확인해 보세요.'
    },
    piano: {
      app: 'piano', name: '피아노 홈티처', emoji: '🎹',
      myInst: 'piano', myLabel: '그랜드 피아노',
      myNote: 'C 실음(이조 없음) — 88건반(A0~C8) 전 음역. 양손·화음 편곡에 좋아요',
      defaultSong: 'twinkle',
      sel: ['piano', 'ep', 'organ', 'harpsi', 'violin'],
      lead: 'piano',
      intro: '피아노를 주선율로 세우고 건반 앙상블·실내악 4중주·재즈 빅밴드까지 편곡합니다. 코드 보이싱과 저음 한계(C3)를 편곡 원리 체크로 확인해 보세요.'
    }
  };

  var INST_ICON = {
    piano: '🎹', ep: '🎹', organ: '🎹', harpsi: '🎼',
    cguitar: '🎸', guitar: '🎸', eguitar: '⚡', bass: '🎸', ukulele: '🪕', harp: '🎵',
    violin: '🎻', viola: '🎼', cello: '🎻', contrabass: '🎻', pad: '✨',
    piccolo: '🪈', flute: '🪈', oboe: '🎵', ehorn: '🎵', clarinet: '🎵', bclarinet: '🎵', bassoon: '🎺',
    ssax: '🎷', asax: '🎷', tsax: '🎷', bsax: '🎷',
    trumpet: '🎺', horn: '📯', trombone: '🎺', euphonium: '🎺', tuba: '🎺',
    accordion: '🪗', harmonica: '🎵', marimba: '🎶', timpani: '🥁', drums: '🥁'
  };
  var ROLE_LABEL = { melody: '주선율', lead: '주선율', obligato: '대선율', harmony: '화음', inner: '내성부',
    comp: '반주', bass: '저음', accompaniment: '반주' };

  var E = {
    cfg: null, host: null, built: false,
    songId: null, score: null, label: '', base: null,
    diff: 'orig', sel: {}, lead: null, leadManual: false, roles: {}, saxType: 'alto',
    hornSeen: null, group: 'all',
    outScore: null, engine: null, view: null, viewMode: 'concert',
    only: null, showAll: false, metroOnly: false, rate: 1,
    lastW: 0, miniKey: ''
  };

  /* ---------- 도우미 ---------- */
  function q(sel, root) { return (root || E.host || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || E.host || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function mmss(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }
  function instOf(id) { return (S && S.instOf && S.instOf(id)) || { id: id, name: id, range: [40, 96], group: '' }; }
  function instOrder() {
    return (S.INSTRUMENT_ORDER || ['piano', 'ep', 'harpsi', 'organ', 'cguitar', 'guitar', 'eguitar', 'bass', 'ukulele', 'harp',
      'violin', 'viola', 'cello', 'contrabass', 'pad', 'piccolo', 'flute', 'oboe', 'ehorn', 'clarinet', 'bclarinet', 'bassoon',
      'ssax', 'asax', 'tsax', 'bsax', 'horn', 'trumpet', 'trombone', 'euphonium', 'tuba', 'accordion', 'harmonica', 'marimba',
      'timpani', 'drums']).slice();
  }
  function groups() {
    return S.INSTRUMENT_GROUPS || [
      { id: 'all', name: '전체' }, { id: 'keys', name: '건반' }, { id: 'guitar', name: '기타·발현' },
      { id: 'strings', name: '현악' }, { id: 'woodwind', name: '목관' }, { id: 'brass', name: '금관' },
      { id: 'reedperc', name: '리드·타악' }
    ];
  }
  function readHorn() {
    try {
      var h = global.localStorage && global.localStorage.getItem('ht.horn');
      if (h && SAX_ID[h]) return h;
    } catch (e) {}
    return 'alto';
  }
  function hasSel() {
    for (var k in E.sel) if (E.sel[k]) return true;
    return false;
  }
  function arMsg(text, err) {
    var el = q('#enMsg');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('err', !!err);
  }
  function playMsg(text, err) {
    var el = q('#enPlayMsg');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('err', !!err);
  }

  /* ---------- 뼈대 ---------- */
  function buildSkeleton(host, cfg) {
    host.innerHTML =
      '<div class="en-wrap">' +
        '<div class="en-head">' +
          '<h2>🎻 합주·편곡</h2>' +
          '<p>' + esc(cfg.intro) + '</p>' +
          '<div class="en-mine">' + cfg.emoji + ' 내 악기: ' + esc(cfg.myLabel) + ' — ' + esc(cfg.myNote) + '</div>' +
        '</div>' +

        '<section class="en-card" id="enCardSong">' +
          '<div class="en-cardhead"><b>1. 곡 고르기</b><span class="grow"></span><span class="en-badge warn" id="enSrcBadge">아직 없음</span></div>' +
          '<div class="en-songrow" id="enSongs"></div>' +
          '<div class="en-filerow">' +
            '<label class="en-filebtn">📂 악보 파일 열기 (MIDI · MusicXML)' +
              '<input type="file" id="enFile" accept=".mid,.midi,.kar,.xml,.musicxml">' +
            '</label>' +
            '<span class="en-hint">음높이·길이가 들어 있는 파일이라 정확하게 읽어요</span>' +
          '</div>' +
          '<div class="en-srcinfo" id="enSrcInfo" hidden></div>' +
          '<div class="en-msg" id="enMsg"></div>' +
        '</section>' +

        '<section class="en-card" id="enCardInst">' +
          '<div class="en-cardhead"><b>2. 악기 구성 · 36악기</b><span class="grow"></span><span class="en-hint" id="enCardHint"></span></div>' +
          (cfg.saxSync
            ? '<div class="en-saxrow" id="enSaxRow"><span class="lb">🎷 내 색소폰</span>' +
              '<select id="enSaxSel" aria-label="내 색소폰 종류">' +
              SAX_ORDER.map(function (t) {
                return '<option value="' + t + '">' + esc(SAX_NAME[t]) + ' (기보 +' + A.SAX_TYPES[t].written + ')</option>';
              }).join('') + '</select>' +
              '<span class="en-hint">바꾸면 주선율 악기와 이조 기보가 함께 바뀝니다</span></div>'
            : '') +
          '<div class="en-groups" id="enGroups"></div>' +
          '<div class="en-inst" id="enInstruments"></div>' +
          '<div class="en-presets" id="enPresets"></div>' +
          '<div class="en-leadrow">' +
            '<span class="lb">🎯 주선율 악기</span>' +
            '<select id="enLeadSel" aria-label="주선율 악기"></select>' +
            '<span class="en-hint" id="enLeadNote"></span>' +
          '</div>' +
          '<div class="en-diffrow" id="enDiff">' +
            '<span class="lb">난이도</span>' +
            '<button class="en-diff" data-diff="easy">쉽게</button>' +
            '<button class="en-diff on" data-diff="orig">원곡</button>' +
            '<button class="en-diff" data-diff="rich">풍부하게</button>' +
            '<button class="en-go" id="enMake">🎼 편곡 만들기</button>' +
          '</div>' +
        '</section>' +

        '<section class="en-card en-now" id="enNowCard">' +
          '<div class="en-cardhead"><b>3. 합주 재생 · 악보</b><span class="grow"></span><span class="en-badge warn" id="enNowBadge">곡을 고르세요</span></div>' +
          '<div class="en-nowinfo" id="enNowInfo"></div>' +
          '<div class="en-tp" id="enTp">' +
            '<button class="en-tp-play" data-tp="play" aria-label="재생">▶</button>' +
            '<button class="en-tp-stop" data-tp="stop" aria-label="정지">■</button>' +
            '<div class="en-tp-pos"><b id="enTpMeasure">–</b><span id="enTpTime">0:00 / 0:00</span></div>' +
            '<button class="en-tp-btn" data-tp="metroonly" id="enMoBtn" aria-pressed="false">🥁 메트로놈만</button>' +
            '<div class="en-tp-rate"><span>빠르기</span>' +
              '<input type="range" min="50" max="150" step="5" value="100" id="enRate" aria-label="빠르기">' +
              '<span id="enRateL">100%</span></div>' +
          '</div>' +
          '<div class="en-msg" id="enPlayMsg"></div>' +
          '<div class="en-scorehead"><b>악보</b>' +
            '<div class="en-viewmode" id="enViewMode" role="group" aria-label="악보 표시 방식">' +
              '<button data-vm="concert" class="on" aria-pressed="true">🎼 실음 보기</button>' +
              '<button data-vm="written" aria-pressed="false">🎷 이조 악보 보기</button>' +
            '</div>' +
          '</div>' +
          '<div class="en-viewnote" id="enViewNote"></div>' +
          '<div class="en-chips" id="enViewChips"></div>' +
          '<div class="en-foldnote" id="enFoldNote" hidden></div>' +
          '<div class="en-score" id="enScore"></div>' +
          '<div class="en-check" id="enCheck" hidden></div>' +
          '<div class="en-mixer" id="enMixer"></div>' +
        '</section>' +
      '</div>';
  }

  /* ---------- 선택 초기값 ---------- */
  function initSelection(cfg) {
    E.sel = {};
    instOrder().forEach(function (id) { E.sel[id] = cfg.sel.indexOf(id) >= 0; });
    E.lead = cfg.lead || null;
    E.leadManual = false;
    E.roles = {};
    E.diff = 'orig';
    E.group = 'all';
    E.viewMode = 'concert';
    E.metroOnly = false;
    E.rate = 1;
    if (cfg.saxSync) {
      var h = readHorn();
      E.hornSeen = h;
      E.saxType = h;
      E.lead = SAX_ID[h] || 'asax';
      if (!E.sel[E.lead]) E.sel[E.lead] = true;
    }
  }

  /* ---------- 1. 곡 ---------- */
  function renderSongRow() {
    var box = q('#enSongs');
    if (!box) return;
    box.innerHTML = (ES ? ES.list() : []).map(function (s) {
      return '<button class="en-song' + (E.songId === s.id ? ' on' : '') + '" data-song="' + esc(s.id) + '">' +
        esc(s.title) + '<span>' + esc((s.level || '예제') + (s.bars ? ' · ' + s.bars + '마디' : '')) + '</span></button>';
    }).join('');
  }

  function loadSong(id) {
    if (!ES) { arMsg('예제곡을 불러오지 못했어요.', true); return; }
    var score = null;
    try { score = ES.toScore(id); } catch (e) { score = null; }
    if (!score) { arMsg('예제곡을 불러오지 못했어요.', true); return; }
    E.songId = id;
    renderSongRow();
    setSource(score, '내장 예제곡');
  }

  function setSource(score, label) {
    E.score = score;
    E.label = label || '악보';
    try { E.base = A.baseOf(score); }
    catch (e) { E.base = null; arMsg('곡을 분석하지 못했어요: ' + (e.message || e), true); return; }
    var st = S.stats(score);
    var badge = q('#enSrcBadge');
    if (badge) { badge.textContent = label || '불러옴'; badge.classList.remove('warn'); }
    var info = q('#enSrcInfo');
    if (info) {
      info.hidden = false;
      var chords = (E.base.chords || []).filter(Boolean);
      info.innerHTML = '<b>' + esc(score.title || '곡') + '</b>' +
        '<div class="row"><span>' + st.bars + '마디</span><span>' + st.notes + '음</span>' +
        '<span>' + score.parts.length + '파트</span><span>' + (score.tempo || 0) + ' BPM</span>' +
        '<span>' + (score.ts ? score.ts.join('/') : '4/4') + ' 박자</span>' +
        '<span>코드 ' + chords.length + '개</span></div>' +
        '<div class="row">' + esc(chords.slice(0, 12).join(' · ') || '코드를 찾지 못했습니다') + '</div>';
    }
    if (E.songId && label !== '내장 예제곡') { E.songId = null; renderSongRow(); }
    arMsg('악기를 골라 [편곡 만들기]를 누르세요.');
    updateNowBar();
    if (hasSel()) makeArrangement();
  }

  function onFile(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    arMsg('‘' + f.name + '’ 를 읽는 중…');
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    if (ext === 'xml' || ext === 'musicxml') {
      f.text().then(function (text) {
        try {
          var sc = S.fromMusicXML(text, f.name);
          sc.title = sc.title || f.name.replace(/\.[^.]+$/, '');
          E.songId = null;
          setSource(sc, 'MusicXML');
        } catch (err) { arMsg('악보를 읽지 못했습니다: ' + (err.message || err), true); }
      }).catch(function (err) { arMsg('파일을 읽지 못했습니다: ' + (err.message || err), true); });
      return;
    }
    f.arrayBuffer().then(function (buf) {
      try {
        var sc = S.fromMidi(buf, f.name);
        sc.title = sc.title || f.name.replace(/\.[^.]+$/, '');
        E.songId = null;
        setSource(sc, 'MIDI');
      } catch (err) { arMsg('미디를 읽지 못했습니다: ' + (err.message || err), true); }
    }).catch(function (err) { arMsg('파일을 읽지 못했습니다: ' + (err.message || err), true); });
  }

  /* ---------- 2. 악기 구성 ---------- */
  function renderGroups() {
    var box = q('#enGroups');
    if (!box) return;
    var order = instOrder();
    var counts = { all: order.length };
    order.forEach(function (id) {
      var g = (instOf(id) || {}).group || '';
      counts[g] = (counts[g] || 0) + 1;
    });
    box.innerHTML = groups().map(function (g) {
      return '<button class="en-group' + (E.group === g.id ? ' on' : '') + '" data-group="' + g.id + '" aria-pressed="' +
        (E.group === g.id ? 'true' : 'false') + '">' + esc(g.name) + ' <span>' + (counts[g.id] || 0) + '</span></button>';
    }).join('');
  }

  function renderCards() {
    renderGroups();
    var box = q('#enInstruments');
    if (!box) return;
    var list = instOrder().filter(function (id) {
      if (E.group === 'all' || !E.group) return true;
      return ((instOf(id) || {}).group || '') === E.group;
    });
    box.innerHTML = list.map(function (id) {
      var I = instOf(id);
      var tech = (A.TECHNIQUE || {})[id] || {};
      var ti = A.transInfo(id, null, 0);
      return '<button class="en-instrument' + (E.sel[id] ? ' on' : '') + '" data-inst="' + id + '" aria-pressed="' +
        (E.sel[id] ? 'true' : 'false') + '">' +
        '<span class="ic">' + (INST_ICON[id] || '🎵') + '</span>' +
        '<span class="nm"><b>' + esc(I.name) +
        (ti.offset ? ' <em class="trmini">' + esc((ti.offset > 0 ? '+' : '') + ti.offset) + '</em>' : '') +
        '</b><span>' + esc(tech[E.diff] || '') + '</span></span></button>';
    }).join('');
  }

  function renderPresets() {
    var box = q('#enPresets');
    if (!box) return;
    var chosen = instOrder().filter(function (id) { return !!E.sel[id]; });
    box.innerHTML = (A.PRESETS || []).map(function (p) {
      var same = chosen.length === p.insts.length && p.insts.every(function (id) { return chosen.indexOf(id) >= 0; });
      return '<button class="en-preset' + (same ? ' on' : '') + '" data-preset="' + esc(p.id) + '">' + esc(p.name) +
        '<span>' + p.insts.length + '악기</span></button>';
    }).join('');
  }

  function autoLead() {
    return (E.outScore && E.outScore.meta && E.outScore.meta.lead) || null;
  }

  function renderLeadRow() {
    var sel = q('#enLeadSel'), note = q('#enLeadNote');
    if (!sel) return;
    var chosen = instOrder().filter(function (id) { return E.sel[id] && id !== 'drums'; });
    if (E.lead && chosen.indexOf(E.lead) < 0) E.lead = null;
    var auto = autoLead();
    var autoLabel = auto ? instOf(auto).name + ')' : '악기 구성에 맞춰)';
    sel.innerHTML = '<option value="auto">자동 (' + esc(autoLabel) + '</option>' +
      chosen.map(function (id) {
        return '<option value="' + id + '"' + (E.lead === id ? ' selected' : '') + '>' + esc(instOf(id).name) + '</option>';
      }).join('');
    sel.value = E.lead || 'auto';
    if (note) {
      var leadNow = E.lead || auto;
      note.textContent = leadNow
        ? instOf(leadNow).name + '이(가) 멜로디를 끌고 갑니다 · 반주는 뒤로 물러납니다'
        : '멜로디를 끌고 갈 악기 — 자동이면 악기 구성에서 고릅니다';
    }
  }

  function applyPreset(p) {
    E.sel = {};
    instOrder().forEach(function (id) { E.sel[id] = false; });
    p.insts.forEach(function (id) { if (E.sel[id] !== undefined) E.sel[id] = true; });
    E.lead = null;
    E.leadManual = false;
    E.roles = {};
    E.group = 'all';
    if (E.cfg && E.cfg.saxSync && p.insts.indexOf(SAX_ID[E.saxType]) >= 0) E.lead = SAX_ID[E.saxType];
    renderCards();
    renderPresets();
    renderLeadRow();
    if (E.base) makeArrangement();
    else arMsg('‘' + p.name + '’ 악기를 골랐습니다 · 곡을 고르면 이 조합으로 편곡합니다.');
  }

  /* ---------- 편곡 ---------- */
  function leadPartIndex() {
    if (!E.outScore) return 0;
    var idx = -1;
    E.outScore.parts.forEach(function (p, i) { if (p.role === 'melody' || p.role === 'lead') idx = i; });
    if (idx < 0) {
      var name = E.outScore.meta && E.outScore.meta.lead;
      E.outScore.parts.forEach(function (p, i) { if (name && p.inst === name) idx = i; });
    }
    return idx < 0 ? 0 : idx;
  }

  function makeArrangement() {
    if (!E.base) { arMsg('먼저 곡을 골라 주세요.', true); return; }
    var list = instOrder().filter(function (id) { return E.sel[id]; }).map(function (id) {
      return { inst: id, diff: E.diff };
    });
    if (!list.length) { arMsg('악기를 하나 이상 골라 주세요.', true); return; }
    try {
      E.outScore = A.buildSet(E.base, list, { lead: E.lead, roles: E.roles, saxType: E.saxType });
    } catch (err) {
      arMsg('편곡을 만들지 못했습니다: ' + (err.message || err), true);
      return;
    }
    E.outScore.title = (E.score && E.score.title) || '편곡';
    E.outScore.composer = (E.score && E.score.composer) || '';
    E.only = leadPartIndex();
    E.showAll = false;
    bindEngine();
    renderPresets();
    renderLeadRow();
    renderViewChips();
    redrawScore();
    renderCheck();
    updateNowBar();
    var nb = 0;
    E.outScore.parts.forEach(function (p) { nb = Math.max(nb, p.measures.length); });
    var leadName = (E.outScore.meta && E.outScore.meta.leadName) || '';
    arMsg(E.outScore.parts.length + '개 악기로 편곡했습니다 · ' + nb + '마디 전체 · 난이도 ' +
      ((A.DIFFS || {})[E.diff] || E.diff) + (leadName ? ' · 주선율 ' + leadName : '') +
      ' · ▶ 로 함께 들어 보세요.');
    paintTp(E.engine ? E.engine.state() : null);
  }

  /* ---------- 3. 재생 ---------- */
  function bindEngine() {
    if (!E.outScore) return;
    if (!E.engine) {
      E.engine = SA.create();
      try { E.engine.onTick = function (s) { onTick(s); }; } catch (e) {}
    }
    E.engine.setScore(E.outScore);
    E.engine.setMetroOnly(E.metroOnly);
    E.engine.setRate(E.rate);
    E.engine.setMetronome(true);
    E.engine.setCountIn(0);
  }

  function onTick(s) {
    try {
      if (!s) return;
      paintTp(s);
      if (!E.view) return;
      if (E.engine && E.engine.playing) R.focus(E.view, s.measure, s.frac);
    } catch (e) {}
  }

  function paintTp(s) {
    var play = q('#enTp [data-tp="play"]');
    if (play && E.engine) {
      var pl = !!E.engine.playing;
      play.textContent = pl ? '❚❚' : '▶';
      play.classList.toggle('on', pl);
      play.setAttribute('aria-label', pl ? '일시정지' : '재생');
    }
    var mEl = q('#enTpMeasure'), tEl = q('#enTpTime');
    if (s) {
      if (mEl) mEl.textContent = (s.measure + 1) + ' / ' + Math.max(1, (s.measureCount || 1));
      if (tEl) tEl.textContent = mmss(s.sec) + ' / ' + mmss(s.total);
      if (q('#enRateL') && s.rate) q('#enRateL').textContent = Math.round(s.rate * 100) + '%';
    } else if (E.outScore) {
      if (mEl) mEl.textContent = '1마디';
    }
  }

  function tpAction(act, btn) {
    if (!E.engine) { playMsg('먼저 [편곡 만들기]로 편곡을 만들어 주세요.', true); return; }
    if (act === 'play') {
      if (E.engine.playing) E.engine.pause();
      else E.engine.play();
      paintTp(E.engine.state());
    } else if (act === 'stop') {
      E.engine.stop();
      if (E.view) { try { R.clearFocus(E.view); } catch (e) {} }
      playMsg('');
      paintTp(E.engine.state());
    } else if (act === 'metroonly') {
      E.metroOnly = !E.metroOnly;
      E.engine.setMetroOnly(E.metroOnly);
      if (btn) { btn.classList.toggle('on', E.metroOnly); btn.setAttribute('aria-pressed', E.metroOnly ? 'true' : 'false'); }
      syncMoUI();
      paintTp(E.engine.state());
      playMsg(E.metroOnly ? '악기 소리는 모두 꺼졌습니다 · 강박·약박 클릭만 울립니다' : '');
    }
  }

  function syncMoUI() {
    qa('#enMixer .en-mixrow').forEach(function (r) { r.classList.toggle('silent', E.metroOnly); });
  }

  /* ---------- 악보 ---------- */
  function transBadgeOf(p) {
    if (!p || p.inst === 'drums') return '';
    var ti = A.transInfo(p.inst, p.saxType, (E.outScore && E.outScore.meta && E.outScore.meta.concertKey) || 0);
    return ti.offset ? (ti.offset > 0 ? ' +' + ti.offset : ' ' + ti.offset) : '';
  }

  function renderViewChips() {
    var box = q('#enViewChips');
    if (!box) return;
    if (!E.outScore) { box.innerHTML = ''; return; }
    var all = !!E.showAll;
    var html = '<button class="en-chip wide' + (all ? ' on' : '') + '" data-pt="toggle" aria-pressed="' + (all ? 'true' : 'false') + '">' +
      (all ? '📕 편곡 악보 접기 (주선율만 보기)' : '📖 편곡 전체 악보 보기 (' + E.outScore.parts.length + '개 악기)') + '</button>';
    var written = E.viewMode === 'written';
    if (!all) {
      E.outScore.parts.forEach(function (p, i) {
        var tb = written ? transBadgeOf(p) : '';
        html += '<button class="en-chip' + (E.only === i ? ' on' : '') + '" data-pt="' + i + '">' + esc(p.name) +
          (tb ? ' <span class="trmini">' + esc(tb.trim()) + '</span>' : '') + '</button>';
      });
    }
    box.innerHTML = html;
    var fn = q('#enFoldNote');
    if (fn) {
      fn.hidden = !E.outScore;
      fn.textContent = all
        ? '모든 악기의 악보를 펼쳤습니다 — 다시 접으려면 위 버튼을 누르세요.'
        : '지금은 ' + ((E.outScore.parts[E.only == null ? leadPartIndex() : E.only] || {}).name || '한 파트') +
          ' 악보만 보입니다 (' + (written ? '이조 악보 · 기보음' : '실음') + '). 전체 악보는 [📖 편곡 전체 악보 보기]로.';
    }
    syncViewNote();
  }

  function syncViewNote() {
    var note = q('#enViewNote');
    if (note) note.textContent = E.viewMode === 'written'
      ? '이조악기는 기보음·기조표로 표시 · 재생 소리는 항상 실음(Concert) 그대로'
      : '편곡·화성은 항상 실음(Concert) 기준 · 이조악기는 [🎷 이조 악보 보기]로 기보음 표시';
    qa('#enViewMode button').forEach(function (b) {
      var on = b.dataset.vm === E.viewMode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setView(mode) {
    E.viewMode = mode === 'written' ? 'written' : 'concert';
    syncViewNote();
    if (E.outScore) { renderViewChips(); redrawScore(); renderCheck(); }
  }

  function redrawScore() {
    var box = q('#enScore');
    if (!box || !E.outScore) return;
    var all = !!E.showAll, written = E.viewMode === 'written';
    var src = written ? A.transposeScore(E.outScore, 'written', { chords: all ? 'concert' : 'written' }) : E.outScore;
    var score = src;
    if (!all) {
      var idx = E.only == null ? leadPartIndex() : E.only;
      if (!src.parts[idx]) idx = 0;
      score = JSON.parse(JSON.stringify(src));
      score.parts = [src.parts[idx]];
      score.title = src.title;
    }
    var width = box.clientWidth || (E.host && E.host.clientWidth) || 340;
    E.lastW = width;
    try {
      E.view = R.draw(box, score, {
        width: Math.max(240, width - 4), scrollBox: box, showTab: true,
        showChords: all && !written,
        perRow: width >= 700 ? (score.parts.length > 3 ? 2 : 3) : (score.parts.length > 3 ? 1 : 2)
      });
    } catch (e) { box.innerHTML = '<div class="en-msg err">악보를 그리지 못했습니다: ' + esc(e.message || e) + '</div>'; }
    renderMixer();
  }

  /* ---------- 편곡 원리 체크 ---------- */
  function renderCheck() {
    var box = q('#enCheck');
    if (!box) return;
    if (!E.outScore) { box.hidden = true; return; }
    var chk = A.checkArrangement(E.outScore);
    var roleOrder = ['lead', 'obligato', 'harmony', 'inner', 'comp', 'bass'];
    var roleTxt = roleOrder.filter(function (r) { return chk.roleCounts[r]; }).map(function (r) {
      return (A.ROLE_SHORT[r] || r) + ' ' + chk.roleCounts[r];
    }).join(' · ') || '—';
    var trans = chk.transposing || [];
    var pct = chk.range.total ? Math.round(100 * chk.range.inRange / chk.range.total) : 100;
    var items = [
      { k: '실음/이조', ok: true, t: (E.viewMode === 'written' ? '이조 악보 보기' : '실음 보기') +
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
    box.innerHTML = '<div class="en-checkhead"><b>🔎 편곡 원리 체크</b>' +
      '<span class="en-checkstate ' + (allOk ? 'ok' : 'warn') + '">' + (allOk ? '모든 원리 통과' : '확인 필요') + '</span></div>' +
      '<div class="en-checkgrid">' + items.map(function (it) {
        return '<div class="en-checkitem ' + (it.ok ? 'ok' : 'warn') + '"><b>' + (it.ok ? '✓ ' : '! ') +
          esc(it.k) + '</b><span>' + esc(it.t) + '</span></div>';
      }).join('') + '</div>';
  }

  /* ---------- 합주 믹서 ---------- */
  function renderMixer() {
    var box = q('#enMixer');
    if (!box || !E.engine) return;
    var parts = E.engine.parts();
    var order = instOrder();
    box.innerHTML = parts.map(function (p, i) {
      var opts = order.map(function (id) {
        return '<option value="' + id + '"' + (p.inst === id ? ' selected' : '') + '>' + esc(instOf(id).name) + '</option>';
      }).join('');
      var isLead = p.role === 'melody' || p.role === 'lead';
      var curRole = p.planRole || (p.role === 'melody' ? 'lead' : p.role);
      var rl = ROLE_LABEL[curRole] || '';
      var roleSel = (A.ROLE_OPTIONS || []).map(function (o) {
        return '<option value="' + o.id + '"' + (curRole === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>';
      }).join('');
      var ti = A.transInfo(p.inst, p.saxType, (E.outScore && E.outScore.meta && E.outScore.meta.concertKey) || 0);
      return '<div class="en-mixrow' + (isLead ? ' lead' : '') + (E.metroOnly ? ' silent' : '') + '" data-i="' + i + '">' +
        '<div class="top">' +
          '<div class="nm">' + esc(p.name) +
          (rl ? ' <span class="rolebadge' + (isLead ? ' lead' : '') + '">' + esc(rl) + '</span>' : '') +
          '<span>' + esc(instOf(p.inst).name) + ' · ' + esc((A.TECHNIQUE[p.inst] || {})[E.diff] || '') + '</span></div>' +
          '<button class="en-tiny ' + (p.mute ? 'on' : '') + '" data-act="mute" aria-label="끄기" aria-pressed="' + (p.mute ? 'true' : 'false') + '">M</button>' +
          '<button class="en-tiny solo ' + (p.solo ? 'on' : '') + '" data-act="solo" aria-label="단독" aria-pressed="' + (p.solo ? 'true' : 'false') + '">S</button>' +
          '<button class="en-tiny" data-act="off" aria-label="파트 빼기">✕</button>' +
        '</div>' +
        '<div class="row2">' +
          '<input type="range" min="0" max="200" value="' + Math.round((p.volume || 0.8) * 100) + '" data-act="vol" aria-label="음량">' +
          '<select data-act="inst" aria-label="음색">' + opts + '</select>' +
        '</div>' +
        '<div class="ctl">' +
          '<span class="lbl">역할</span><select data-act="role" aria-label="역할">' + roleSel + '</select>' +
          '<span class="lbl">이조</span><span class="trinfo">' + esc(ti.text) + '</span>' +
        '</div>' +
        '<div class="ctl">' +
          '<span class="lbl">옥타브</span>' +
          '<button class="en-tiny oct" data-act="octd" aria-label="옥타브 내리기">−8</button>' +
          '<b class="num">' + (p.octave || 0) + '</b>' +
          '<button class="en-tiny oct" data-act="octu" aria-label="옥타브 올리기">+8</button>' +
          '<span class="lbl">연주 조옮김</span>' +
          '<button class="en-tiny tr" data-act="trd" aria-label="반음 내리기">♭</button>' +
          '<b class="num">' + (p.transpose || 0) + '</b>' +
          '<button class="en-tiny tr" data-act="tru" aria-label="반음 올리기">♯</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function mixerClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b || !E.engine) return;
    var row = b.closest('.en-mixrow');
    if (!row) return;
    var i = Number(row.dataset.i);
    var p = E.engine.parts()[i];
    if (!p) return;
    var act = b.dataset.act;
    if (act === 'mute') E.engine.setPart(i, { mute: !p.mute });
    else if (act === 'solo') E.engine.setPart(i, { solo: !p.solo });
    else if (act === 'octd') E.engine.setPart(i, { octave: Math.max(-2, (p.octave || 0) - 1) });
    else if (act === 'octu') E.engine.setPart(i, { octave: Math.min(2, (p.octave || 0) + 1) });
    else if (act === 'trd') E.engine.setPart(i, { transpose: Math.max(-12, (p.transpose || 0) - 1) });
    else if (act === 'tru') E.engine.setPart(i, { transpose: Math.min(12, (p.transpose || 0) + 1) });
    else if (act === 'off') { E.sel[p.inst] = false; renderCards(); makeArrangement(); return; }
    renderMixer();
  }

  function mixerInput(e) {
    var r = e.target.closest('[data-act="vol"]');
    if (!r || !E.engine) return;
    var i = Number(r.closest('.en-mixrow').dataset.i);
    E.engine.setPart(i, { volume: Number(r.value) / 100 });
  }

  function mixerChange(e) {
    if (!E.engine) return;
    var rs = e.target.closest('[data-act="role"]');
    if (rs) {
      var ri = Number(rs.closest('.en-mixrow').dataset.i);
      var rp = E.engine.parts()[ri];
      if (!rp) return;
      E.roles[rp.inst] = rs.value;
      if (rs.value === 'lead') { E.lead = rp.inst; E.leadManual = true; }
      else if (E.lead === rp.inst) E.lead = null;
      makeArrangement();
      return;
    }
    var s = e.target.closest('[data-act="inst"]');
    if (!s) return;
    var i = Number(s.closest('.en-mixrow').dataset.i);
    E.engine.setPart(i, { inst: s.value });
    renderMixer();
  }

  /* ---------- 요약 ---------- */
  function updateNowBar() {
    var info = q('#enNowInfo'), badge = q('#enNowBadge');
    if (!info) return;
    if (!E.outScore) {
      info.textContent = E.score
        ? '악기를 고르고 [편곡 만들기]를 누르면 여기서 바로 들어 볼 수 있습니다.'
        : '곡을 고르면 여기서 바로 합주를 들어 볼 수 있습니다.';
      if (badge) { badge.textContent = E.score ? '악기 고르는 중' : '곡을 고르세요'; badge.classList.add('warn'); }
      return;
    }
    var parts = E.outScore.parts, nb = 0;
    parts.forEach(function (p) { nb = Math.max(nb, p.measures.length); });
    var names = parts.slice(0, 4).map(function (p) { return instOf(p.inst).name; }).join(' · ');
    if (parts.length > 4) names += ' 외 ' + (parts.length - 4) + '개';
    info.innerHTML = '<b>' + esc(E.outScore.title || '편곡') + '</b>' +
      '<div class="tags"><span>' + parts.length + '악기</span><span>' + nb + '마디</span>' +
      '<span>' + (E.outScore.tempo || 0) + ' BPM</span><span>' + esc((A.DIFFS || {})[E.diff] || '원곡') + '</span>' +
      '<span>' + (E.viewMode === 'written' ? '이조 악보' : '실음') + '</span></div>' +
      '<div style="margin-top:4px">' + esc(names) + '</div>';
    if (badge) { badge.textContent = '재생 준비됨'; badge.classList.remove('warn'); }
  }

  /* ---------- 이벤트 연결 ---------- */
  function wire() {
    var host = E.host;
    if (!host || host._enWired) return;
    host._enWired = true;

    host.addEventListener('click', function (e) {
      try {
        var t = e.target;
        var sg = t.closest && t.closest('[data-song]');
        if (sg) { loadSong(sg.dataset.song); return; }
        var gb = t.closest && t.closest('[data-group]');
        if (gb) { E.group = gb.dataset.group || 'all'; renderCards(); return; }
        var ib = t.closest && t.closest('[data-inst]');
        if (ib) {
          var id = ib.dataset.inst;
          E.sel[id] = !E.sel[id];
          renderCards(); renderPresets(); renderLeadRow();
          return;
        }
        var pb = t.closest && t.closest('[data-preset]');
        if (pb) {
          var p = (A.PRESETS || []).filter(function (x) { return x.id === pb.dataset.preset; })[0];
          if (p) applyPreset(p);
          return;
        }
        var db = t.closest && t.closest('[data-diff]');
        if (db) {
          E.diff = db.dataset.diff;
          qa('#enDiff [data-diff]').forEach(function (x) { x.classList.toggle('on', x === db); });
          renderCards();
          if (E.base) makeArrangement();
          return;
        }
        if (t.closest && t.closest('#enMake')) { makeArrangement(); return; }
        var tb = t.closest && t.closest('#enTp [data-tp]');
        if (tb) { tpAction(tb.dataset.tp, tb); return; }
        var vb = t.closest && t.closest('#enViewMode [data-vm]');
        if (vb) { setView(vb.dataset.vm); updateNowBar(); return; }
        var cb = t.closest && t.closest('#enViewChips [data-pt]');
        if (cb) {
          var pt = cb.dataset.pt;
          if (pt === 'toggle') {
            E.showAll = !E.showAll;
            if (E.showAll) E.only = null; else E.only = leadPartIndex();
          } else {
            E.showAll = false;
            E.only = Number(pt);
          }
          renderViewChips(); redrawScore(); renderCheck();
          return;
        }
      } catch (err) { try { console.warn('ensemble click', err); } catch (e2) {} }
    });

    host.addEventListener('change', function (e) {
      try {
        if (e.target && e.target.id === 'enFile') { onFile(e); return; }
        if (e.target && e.target.id === 'enLeadSel') {
          E.lead = e.target.value === 'auto' ? null : e.target.value;
          E.leadManual = true;
          if (E.base) makeArrangement(); else renderLeadRow();
          return;
        }
        if (e.target && e.target.id === 'enSaxSel') {
          var h = e.target.value;
          if (SAX_ID[h]) {
            E.hornSeen = h; E.saxType = h; E.lead = SAX_ID[h]; E.leadManual = true;
            if (!E.sel[E.lead]) E.sel[E.lead] = true;
            renderCards(); renderPresets(); renderLeadRow();
            if (E.base) makeArrangement(); else arMsg(SAX_NAME[h] + '을(를) 주선율로 골랐습니다.');
          }
          return;
        }
        mixerChange(e);
      } catch (err) { try { console.warn('ensemble change', err); } catch (e2) {} }
    });

    host.addEventListener('input', function (e) {
      try {
        if (e.target && e.target.id === 'enRate') {
          E.rate = Math.max(0.5, Math.min(1.5, Number(e.target.value) / 100));
          if (q('#enRateL')) q('#enRateL').textContent = Math.round(E.rate * 100) + '%';
          if (E.engine) { E.engine.setRate(E.rate); }
          return;
        }
        mixerInput(e);
      } catch (err) { try { console.warn('ensemble input', err); } catch (e2) {} }
    });

    var mixer = q('#enMixer');
    if (mixer) {
      mixer.addEventListener('click', mixerClick);
      mixer.addEventListener('input', mixerInput);
      mixer.addEventListener('change', mixerChange);
    }
  }

  /* ---------- 색소폰 앱: 튜너의 내 색소폰과 연동 ---------- */
  function syncHorn() {
    var h = readHorn();
    var sel = q('#enSaxSel');
    if (sel) sel.value = h;
    if (h === E.hornSeen) return;
    var prevId = SAX_ID[E.hornSeen];
    E.hornSeen = h;
    if (E.leadManual) return;
    E.saxType = h;
    if (E.lead === prevId || E.lead == null) E.lead = SAX_ID[h];
    if (E.lead && !E.sel[E.lead]) E.sel[E.lead] = true;
    renderCards(); renderPresets(); renderLeadRow();
    if (E.base) makeArrangement();
  }

  /* ---------- 탭에 들어올 때 ---------- */
  function mount(host, opts) {
    if (!host) return;
    if (!S || !A || !SA || !R) {
      host.innerHTML = '<div class="en-wrap"><div class="en-card"><b>🎻 합주·편곡</b>' +
        '<p class="en-msg err">편곡 엔진을 불러오지 못했어요.</p></div></div>';
      return;
    }
    var app = (opts && opts.app) || 'flute';
    var cfg = CFG[app] || CFG.flute;
    if (E.host !== host || E.cfg !== cfg || !E.built) {
      E.host = host;
      E.cfg = cfg;
      buildSkeleton(host, cfg);
      E.built = true;
      initSelection(cfg);
      wire();
      var ch = q('#enCardHint');
      if (ch) ch.textContent = '앱의 내 악기 ' + cfg.myLabel + ' 중심 기본 구성';
      if (cfg.saxSync) { var ss = q('#enSaxSel'); if (ss) ss.value = E.saxType; }
      renderSongRow();
      renderCards();
      renderPresets();
      renderLeadRow();
      syncViewNote();
      if (!E.songId) loadSong(cfg.defaultSong);
    } else {
      if (cfg.saxSync) syncHorn();
      /* 탭이 보이기 시작한 뒤 실제 폭으로 다시 그립니다 */
      var box = q('#enScore');
      var w = box ? (box.clientWidth || host.clientWidth) : 0;
      if (E.outScore && w && Math.abs(w - E.lastW) > 2) redrawScore();
      else if (!E.outScore && !E.songId) loadSong(cfg.defaultSong);
    }
  }

  global.Ensemble = {
    mount: mount,
    state: function () { return E; },
    _E: E
  };
})(window);
