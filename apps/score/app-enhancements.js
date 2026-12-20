/* 악보 서재 1.7.3 — 세 파트(서재·연주·편곡합주), 설정은 서재 위쪽 버튼, 악기 지원(간판), 한국어·영어
 *
 * 악기 소리: FluidR3_GM by Frank Wen, per-note MP3 renderings by
 * Benjamin Gleitzman (midi-js-soundfonts), CC BY 3.0.
 * 드럼만 기존 합성음을 쓰고, 샘플을 못 불러오면 모든 악기가 합성음으로 폴백합니다.
 * 이 앱은 저작권 악보를 제공·배포하지 않습니다. 사용자가 가져온 악보만 다룹니다.
 */
(function (root) {
  'use strict';

  var STR = {
    ko: {
      'app.title': '악보 서재',
      'tab.library': '서재', 'tab.perform': '원곡 연주', 'tab.arrange': '편곡·연주', 'tab.settings': '설정',
      'hero.badge': '22개 악기',
      'hero.title': '악기 골라 바로 듣기',
      'hero.desc': '악기를 한 번 누르면 그 악기 소리로 바뀌고 짧게 들려줍니다. 서재 분류가 있으면 함께 골라줍니다.',
      'hero.play': '▶ 소리 듣기',
      'hero.sample': '실제 샘플 음원', 'hero.synth': '합성음',
      'hero.range': '음역 {range}',
      'hero.noTranspose': '이조 없음 · 악보 음 그대로',
      'hero.transpose': '이조 악기 · 악보 음 → 실제 소리 {semitones}반음',
      'hero.saxSoprano': '소프라노 Bb', 'hero.saxAlto': '알토 Eb', 'hero.saxTenor': '테너 Bb',
      'hero.statusReady': '{instrument} 샘플 준비 완료 · 분류 악보를 열면 이 소리로 연주합니다.',
      'hero.statusLoading': '{instrument} 샘플을 불러오는 중입니다. 그전에는 합성음으로 들립니다.',
      'hero.statusSynth': '{instrument}은 합성음으로 연주합니다.',
      'hero.statusFallback': '샘플을 불러오지 못해 합성음으로 연주합니다. 인터넷 연결 후 다시 눌러보세요.',
      'settings.language': '언어', 'settings.languageDesc': '한국어·영어 2개 언어. 자동은 폰 언어를 따르고, 지원하지 않는 언어는 영어로 표시합니다.',
      'settings.auto': '자동 (폰 설정)', 'settings.korean': '한국어', 'settings.english': 'English',
      'settings.sound': '분류 연주 소리', 'settings.soundDesc': '분류나 악기 카드를 고르면 그 악기 소리로 연주합니다.',
      'settings.soundCategory': '자동 (분류 따름)', 'settings.soundOriginal': '악보 파트 그대로',
      'settings.sax': '색소폰 종류', 'settings.saxDesc': '소프라노 Bb는 2반음, 알토 Eb는 9반음, 테너 Bb는 14반음 낮게 냅니다. 소프라노+알토 이중주는 두 줄을 합쳐 함께 연주합니다.',
      'settings.transpose': '이조 적용', 'settings.transposeDesc': '색소폰·클라리넷·트럼펫·호른 분류 악보의 악보 음을 실제 소리로 바꿉니다.',
      'settings.on': '켬', 'settings.off': '끔',
      'settings.preview': '미리듣기',
      'settings.creditTitle': '악기 음원과 저작권',
      'settings.credit': '악기 샘플은 FluidR3_GM(Frank Wen)을 Benjamin Gleitzman의 midi-js-soundfonts가 음별 MP3로 만든 것으로, CC BY 3.0 조건으로 사용합니다. 드럼은 합성음입니다. 이 앱은 저작권 악보를 제공·배포하지 않으며, 사용자가 가져온 악보만 다룹니다.',
      'settings.version': '악보 서재 1.7.11',
    },
    en: {
      'app.title': 'Score Library',
      'tab.library': 'Library', 'tab.perform': 'Play Original', 'tab.arrange': 'Arrange & Play', 'tab.settings': 'Settings',
      'hero.badge': '22 instruments',
      'hero.title': 'Pick an instrument, hear it now',
      'hero.desc': 'Tap an instrument to switch the playback sound and hear a short preview. A matching library category is selected too.',
      'hero.play': '▶ Hear it',
      'hero.sample': 'Sampled sound', 'hero.synth': 'Synthesized sound',
      'hero.range': 'Range {range}',
      'hero.noTranspose': 'Non-transposing · written pitch sounds as written',
      'hero.transpose': 'Transposing instrument · written pitch to concert pitch {semitones} semitones',
      'hero.saxSoprano': 'Soprano Bb', 'hero.saxAlto': 'Alto Eb', 'hero.saxTenor': 'Tenor Bb',
      'hero.statusReady': '{instrument} samples are ready. Scores in this category will play with this sound.',
      'hero.statusLoading': 'Loading {instrument} samples. Until then, a synthesized sound is used.',
      'hero.statusSynth': '{instrument} uses a synthesized sound.',
      'hero.statusFallback': 'Samples could not be loaded, so a synthesized sound is used. Tap again when online.',
      'settings.language': 'Language', 'settings.languageDesc': 'Korean and English. Auto follows the phone language; unsupported languages fall back to English.',
      'settings.auto': 'Auto (phone setting)', 'settings.korean': '한국어', 'settings.english': 'English',
      'settings.sound': 'Category playback sound', 'settings.soundDesc': 'Choosing a category or instrument card plays with that instrument sound.',
      'settings.soundCategory': 'Auto (follow category)', 'settings.soundOriginal': 'Original score parts',
      'settings.sax': 'Saxophone type', 'settings.saxDesc': 'Soprano Bb sounds 2, alto Eb 9, tenor Bb 14 semitones below written pitch. Soprano+alto duets play both staves together.',
      'settings.transpose': 'Apply transposition', 'settings.transposeDesc': 'Converts written pitch to concert pitch for saxophone, clarinet, trumpet, and horn category scores.',
      'settings.on': 'On', 'settings.off': 'Off',
      'settings.preview': 'Preview',
      'settings.creditTitle': 'Instrument sounds and copyright',
      'settings.credit': 'Instrument samples are FluidR3_GM by Frank Wen, rendered as per-note MP3 files by Benjamin Gleitzman (midi-js-soundfonts), used under CC BY 3.0. Drums are synthesized. This app does not provide or distribute copyrighted sheet music; it only handles scores you bring in.',
      'settings.version': 'Score Library 1.7.11',
    }
  };

  var INSTRUMENTS = [
    { id:'piano', icon:'🎹', ko:'피아노', en:'Piano', cats:['피아노'], introKo:'넓은 음역과 화음을 한 번에 다루는 건반 악기입니다.', introEn:'A keyboard instrument covering a wide range and full harmony.' },
    { id:'guitar', icon:'🎸', ko:'기타', en:'Guitar', cats:['클래식 기타','통기타','기타'], introKo:'손가락으로 줄을 튕겨 선율과 화음을 함께 연주합니다.', introEn:'Plucked strings for melody and harmony together.' },
    { id:'sax', icon:'🎷', ko:'색소폰', en:'Saxophone', cats:['색소폰','관악기'], introKo:'숨과 리드로 노래하듯 연주하는 목관 악기입니다. 알토와 테너를 고를 수 있습니다.', introEn:'A reed woodwind with a singing tone. Choose alto or tenor.' },
    { id:'trumpet', icon:'🎺', ko:'트럼펫', en:'Trumpet', cats:['트럼펫','관악기'], introKo:'밝고 힘찬 소리의 금관 악기입니다. 보통 Bb 이조 악기입니다.', introEn:'A bright, powerful brass instrument, usually in Bb.' },
    { id:'violin', icon:'🎻', ko:'바이올린', en:'Violin', cats:['바이올린/현악','바이올린'], introKo:'활로 줄을 문질러 높은 선율을 연주합니다.', introEn:'A bowed string instrument for high melodic lines.' },
    { id:'cello', icon:'🎻', ko:'첼로', en:'Cello', cats:['첼로','바이올린/현악'], introKo:'깊고 따뜻한 저음부터 노래하는 고음까지 냅니다.', introEn:'Warm low tones through singing high lines.' },
    { id:'flute', icon:'🪈', ko:'플루트', en:'Flute', cats:['플루트','관악기'], introKo:'맑고 가벼운 고음을 내는 목관 악기입니다.', introEn:'A clear, light woodwind for high lines.' },
    { id:'clarinet', icon:'🎵', ko:'클라리넷', en:'Clarinet', cats:['클라리넷','관악기'], introKo:'부드러운 저음과 밝은 고음을 오가는 목관 악기입니다. 보통 Bb 이조 악기입니다.', introEn:'A woodwind from mellow lows to bright highs, usually in Bb.' },
    { id:'viola', icon:'🎻', ko:'비올라', en:'Viola', cats:['비올라','바이올린/현악'], introKo:'바이올린보다 낮고 따뜻한 중간 음역의 현악기입니다.', introEn:'A warm middle-range bowed string instrument.' },
    { id:'bass', icon:'🎸', ko:'베이스', en:'Bass', cats:['베이스'], introKo:'곡의 바닥을 받치는 낮은 음을 연주합니다.', introEn:'Low notes that support the whole piece.' },
    { id:'eguitar', icon:'⚡', ko:'일렉트릭 기타', en:'Electric Guitar', cats:['일렉트릭 기타','통기타'], introKo:'앰프 소리로 선율과 리듬을 연주하는 기타입니다.', introEn:'Amplified guitar for melody and rhythm.' },
    { id:'ep', icon:'🎹', ko:'일렉트릭 피아노', en:'Electric Piano', cats:['피아노'], introKo:'부드럽고 둥근 전자 건반 소리입니다.', introEn:'A soft, rounded electric keyboard sound.' },
    { id:'organ', icon:'🎹', ko:'파이프 오르간', en:'Pipe Organ', cats:['오르간'], introKo:'긴 지속음과 웅장한 울림의 건반 악기입니다.', introEn:'Sustained, majestic keyboard sound.' },
    { id:'harp', icon:'🎵', ko:'하프', en:'Harp', cats:['하프'], introKo:'줄을 튕겨 맑은 아르페지오를 만듭니다.', introEn:'Plucked strings for clear arpeggios.' },
    { id:'oboe', icon:'🎵', ko:'오보에', en:'Oboe', cats:['오보에','관악기'], introKo:'또렷하고 애절한 소리의 겹리드 목관 악기입니다.', introEn:'A double-reed woodwind with a focused, expressive tone.' },
    { id:'horn', icon:'📯', ko:'프렌치 호른', en:'French Horn', cats:['호른','관악기'], introKo:'둥글고 깊은 금관 소리입니다. 보통 F 이조 악기입니다.', introEn:'Round, deep brass sound, usually in F.' },
    { id:'trombone', icon:'🎺', ko:'트롬본', en:'Trombone', cats:['트롬본','관악기'], introKo:'슬라이드로 음을 바꾸는 힘찬 금관 악기입니다.', introEn:'Powerful brass played with a slide.' },
    { id:'harpsi', icon:'🎼', ko:'하프시코드', en:'Harpsichord', cats:['하프시코드','피아노'], introKo:'줄을 튕기는 옛 건반 악기로 또렷한 소리를 냅니다.', introEn:'An early keyboard instrument with a bright plucked tone.' },
    { id:'pad', icon:'✨', ko:'스트링 앙상블', en:'String Ensemble', cats:['바이올린/현악','성악/합창'], introKo:'여러 현악기가 함께 지속음을 깔아줍니다.', introEn:'Layered strings for sustained ensemble pads.' },
    { id:'marimba', icon:'🎶', ko:'마림바', en:'Marimba', cats:['마림바'], introKo:'나무 건반을 두드려 따뜻한 타악 선율을 냅니다.', introEn:'Wooden bars struck for warm melodic percussion.' },
    { id:'timpani', icon:'🥁', ko:'팀파니', en:'Timpani', cats:['팀파니'], introKo:'음높이를 바꿀 수 있는 큰 북으로 곡에 무게를 더합니다.', introEn:'Tuned drums that add weight and drama.' },
    { id:'drums', icon:'🥁', ko:'드럼·퍼커션', en:'Drums', cats:['드럼'], introKo:'박자와 리듬을 만드는 타악기입니다. 이 악기는 합성음으로 냅니다.', introEn:'Percussion for beat and rhythm. This one is synthesized.' }
  ];
  var INST_BY_ID = {};
  INSTRUMENTS.forEach(function (x) { INST_BY_ID[x.id] = x; });

  var PHRASES = {
    '악보 서재':'Score Library', '내 악보를 한 곳에':'All your scores in one place',
    '전체 화면':'Full screen', '설정':'Settings', '곡 제목 · 작곡가로 찾기':'Search by title or composer',
    '최근 본 악보':'Recently viewed', '모든 악보':'All scores', '최근':'Recent', '가나다':'Title', '추가순':'Added',
    '아직 악보가 없어요':'No scores yet', '첫 악보 올리기':'Add your first score',
    '서재':'Library', '연주':'Perform', '편곡합주':'Arrange', '원곡 연주':'Play Original', '편곡·연주':'Arrange & Play', '편곡 · 합주':'Arrange & Ensemble', '편곡·합주':'Arrange',
    '읽고 분류해서 모아 둔 악보입니다. 악기를 고르고 곡을 누르면 실제로 연주합니다.':'Scores you imported, grouped by category. Pick an instrument and tap a piece to play it.', '지금 분류':'Category', '전체 보기':'Show all', '눌러서 연주':'Tap to play', '아직 연주할 악보가 없어요':'No scores to perform yet', '서재에 악보를 올리면 분류별로 여기에 모입니다.':'Add scores in the library and they will be grouped here.', '서재에서 악보 올리기':'Add a score in the library', '이 분류에는 악보가 없어요':'No scores in this category', '다른 악기를 고르거나 전체 보기를 눌러 주세요.':'Pick another instrument or show all.', '← 서재':'← Library',
    '편곡 · 합주':'Arrange & Ensemble', '1. 곡':'1. Piece', '아직 없음':'None yet',
    '서재에서 고르기':'Choose from library', '📂 파일':'📂 File', '🖼 사진·PDF':'🖼 Photo · PDF', '예제 곡':'Demo piece',
    '2. 악기별 편곡':'2. Arrange by instrument', '난이도':'Difficulty', '쉽게':'Easy', '원곡':'Original', '풍부하게':'Rich',
    '편곡 만들기':'Create arrangement', '3. 악보 · 합주':'3. Score · Ensemble', '서재에':'Save',
    '🥁 메트로놈만':'🥁 Metronome only', '악기 소리를 모두 끄고 강박·약박만 셉니다 (빠르기 연동)':'Mutes instruments and counts beats only (tempo linked)',
    '펜':'Pen', '형광펜':'Highlighter', '지우개':'Eraser', '전체 지우기':'Clear all', '완료':'Done', '홈':'Home',
    '악보':'Score', '이전':'Previous', '다음':'Next', '사진에서 음 읽기':'Read notes from photo',
    '악보 올리기':'Add score', '파일 고르기':'Choose files', '폴더 통째로':'Whole folder',
    '곡 제목':'Title', '작곡가 · 편곡자 (선택)':'Composer · arranger (optional)', '악기':'Instrument',
    '취소':'Cancel', '올리기':'Add', '작곡가':'Composer', '닫기':'Close', '저장':'Save',
    '페이지 추가':'Add pages', '쪽 순서 · 삭제':'Page order · delete', '+ 곡 삭제':'Delete piece', '삭제':'Delete',
    '연주에 필요한 설정은 이 기기에 저장됩니다.':'Performance settings are saved on this device.',
    '다음 페이지 키':'Next page key', '이전 페이지 키':'Previous page key', '학습':'Learn',
    '보기 방식':'View mode', '한 쪽':'One page', '두 쪽':'Two pages', '양면 악보 분리':'Split two-page scans',
    '자동':'Auto', '켬':'On', '끔':'Off', '볼륨 키로 넘기기':'Turn pages with volume keys', '사용':'Use',
    '자동 넘김':'Auto page turn', '초 (0=끔)':'sec (0=off)', '연주 표현':'Performance expression',
    '자연 연주':'Natural', '정박대로':'Strict tempo', '화면 모드':'Screen mode',
    '종이':'Paper', '세피아':'Sepia', '야간':'Night', '진하게':'Contrast',
    '기기에 저장된 악보 양':'Score storage on this device', '확인 중…':'Checking…',
    '백업 파일 내려받기':'Download backup', '백업에서 되살리기':'Restore backup',
    '악기 관리':'Instrument categories', '새 악기 이름':'New instrument name', '추가':'Add',
    '즐겨찾기':'Favorites', '미분류':'Uncategorized', '⚙️ 분류 관리':'⚙️ Categories', '전체':'All',
    '제목 없음':'Untitled', '총보':'Full score', '이름 바꾸기':'Rename', '연주 시작':'Start playing',
    '이름':'Name', '확인':'OK', '더 보기':'More', '클래식 기타':'Classical Guitar', '통기타':'Acoustic Guitar',
    '피아노':'Piano', '색소폰':'Saxophone', '트럼펫':'Trumpet', '플루트':'Flute', '클라리넷':'Clarinet',
    '바이올린/현악':'Violin / Strings', '관악기':'Winds', '성악/합창':'Voice / Choir', '기타':'Other',
    '일렉트릭 피아노':'Electric Piano', '파이프 오르간':'Pipe Organ', '하프시코드':'Harpsichord',
    '어쿠스틱 기타':'Acoustic Guitar', '일렉트릭 기타':'Electric Guitar', '하프':'Harp',
    '바이올린':'Violin', '비올라':'Viola', '첼로':'Cello', '베이스':'Bass', '스트링 앙상블':'String Ensemble',
    '오보에':'Oboe', '프렌치 호른':'French Horn', '트롬본':'Trombone', '마림바':'Marimba',
    '팀파니':'Timpani', '드럼·퍼커션':'Drums'
  };

  function storageGet(key, fallback) {
    try { var v = root.localStorage.getItem(key); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function storageSet(key, value) {
    try { root.localStorage.setItem(key, String(value)); } catch (e) {}
  }
  function detectLanguage(mode, locale) {
    if (mode === 'ko' || mode === 'en') return mode;
    var loc = String(locale || (root.navigator && root.navigator.language) || 'en').toLowerCase();
    return loc.indexOf('ko') === 0 ? 'ko' : 'en';
  }
  var state = {
    languageMode: storageGet('sm.language', 'auto'),
    lang: 'ko',
    playbackMode: storageGet('sm.playbackSound', 'category'),
    selectedInst: storageGet('sm.selectedInstrument', 'sax'),
    categoryInst: null,
    saxType: ['soprano','alto','tenor'].indexOf(storageGet('sm.saxType', 'alto')) >= 0 ? storageGet('sm.saxType', 'alto') : 'alto',
    transposeOn: storageGet('sm.transposeOn', '1') !== '0'
  };
  state.lang = detectLanguage(state.languageMode);
  if (!INST_BY_ID[state.selectedInst]) state.selectedInst = 'sax';
  if (['category', 'original'].indexOf(state.playbackMode) < 0 && !INST_BY_ID[state.playbackMode]) state.playbackMode = 'category';
  if (INST_BY_ID[state.playbackMode]) state.selectedInst = state.playbackMode;

  function t(key, vars) {
    var text = (STR[state.lang] && STR[state.lang][key]) || STR.en[key] || key;
    Object.keys(vars || {}).forEach(function (k) { text = text.split('{' + k + '}').join(vars[k]); });
    return text;
  }
  function instName(id) {
    var x = INST_BY_ID[id];
    return x ? x[state.lang] : id;
  }
  function formatNumber(n) {
    try { return new Intl.NumberFormat(state.lang).format(n); } catch (e) { return String(n); }
  }
  function formatDate(date) {
    try {
      return new Intl.DateTimeFormat(state.lang, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    } catch (e) { return date.toLocaleString(); }
  }
  function midiName(midi) {
    if (root.Score && Score.midiName) return Score.midiName(midi);
    var names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }
  function instrumentRange(id) {
    var info = root.Score && Score.INSTRUMENTS && Score.INSTRUMENTS[id];
    var range = info && info.range ? info.range : [36, 84];
    return midiName(range[0]) + '–' + midiName(range[1]);
  }
  function writtenTranspose(id) {
    if (!state.transposeOn) return 0;
    if (id === 'sax') return state.saxType === 'soprano' ? -2 : state.saxType === 'tenor' ? -14 : -9;
    if (id === 'clarinet' || id === 'trumpet') return -2;
    if (id === 'horn') return -7;
    return 0;
  }
  function categoryToInstrument(name) {
    var n = String(name || '').toLowerCase();
    var rules = [
      ['sax', /색소폰|sax/], ['trumpet', /트럼펫|trumpet/], ['clarinet', /클라리넷|clarinet/],
      ['flute', /플루트|flute/], ['oboe', /오보에|oboe/], ['horn', /호른|horn/],
      ['trombone', /트롬본|trombone/], ['violin', /바이올린|violin/], ['viola', /비올라|viola/],
      ['cello', /첼로|cello/], ['piano', /피아노|piano/], ['eguitar', /일렉트릭 기타|electric guitar/],
      ['guitar', /기타|guitar/], ['harp', /하프|harp/], ['organ', /오르간|organ/],
      ['bass', /베이스|bass/], ['marimba', /마림바|marimba/], ['timpani', /팀파니|timpani/],
      ['drums', /드럼|drum/], ['pad', /성악|합창|현악|strings|choir/], ['flute', /관악기|wind/]
    ];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(n)) return rules[i][0];
    return null;
  }

  function currentPlaybackInstrument() {
    if (state.playbackMode === 'original') return null;
    if (INST_BY_ID[state.playbackMode]) return state.playbackMode;
    return state.categoryInst;
  }
  function applyPlayback(opts) {
    opts = opts || {};
    var inst = currentPlaybackInstrument();
    if (!root.ScoreAudio) return Promise.resolve(null);
    return ScoreAudio.setCategoryInstrument(inst, {
      saxType: state.saxType,
      writtenTranspose: inst ? writtenTranspose(inst) : 0,
      preload: opts.preload
    }).then(function (st) {
      updateInstrumentStatus(st);
      return st;
    }).catch(function () { return null; });
  }
  function clearPlaybackForArrange() {
    if (root.ScoreAudio) ScoreAudio.setCategoryInstrument(null, { saxType: state.saxType });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
    });
  }

  /* ---------- 첫 화면 악기 히어로 ---------- */
  function injectInstrumentHero() {
    if (document.getElementById('instHero')) return;
    var mount = document.getElementById('performHeroMount');
    if (!mount) return;
    var section = document.createElement('section');
    section.id = 'instHero';
    section.className = 'inst-hero';
    section.setAttribute('aria-label', t('hero.title'));
    section.innerHTML =
      '<div class="inst-hero-head"><div style="flex:1;min-width:0">' +
        '<h2 data-i18n="hero.title"></h2><p data-i18n="hero.desc"></p></div>' +
        '<span class="inst-hero-badge" data-i18n="hero.badge"></span></div>' +
      '<div class="inst-strip" id="instStrip"></div>' +
      '<div class="inst-info"><div class="inst-info-main">' +
        '<h3 id="instInfoTitle"></h3><p id="instInfoDesc"></p>' +
        '<div class="inst-meta" id="instInfoMeta"></div>' +
        '<div class="inst-status" id="instStatus"></div></div>' +
        '<div class="inst-actions">' +
          '<div class="inst-sax" id="instSax">' +
            '<button type="button" data-sax="soprano"></button>' +
            '<button type="button" data-sax="alto"></button>' +
            '<button type="button" data-sax="tenor"></button></div>' +
          '<button type="button" class="inst-play" id="instPlay"></button>' +
        '</div></div>';
    mount.appendChild(section);
    section.addEventListener('click', function (e) {
      var saxBtn = e.target.closest('[data-sax]');
      if (saxBtn) {
        setSaxType(saxBtn.dataset.sax, true);
        return;
      }
      if (e.target.closest('#instPlay')) {
        previewSelected();
        return;
      }
      var card = e.target.closest('[data-hero-inst]');
      if (card) selectInstrument(card.dataset.heroInst, { preview: true, filter: true });
    });
    renderInstrumentHero();
  }
  function renderInstrumentHero() {
    var strip = document.getElementById('instStrip');
    if (!strip) return;
    strip.innerHTML = INSTRUMENTS.map(function (x) {
      var sample = x.id !== 'drums';
      return '<button type="button" class="inst-card' + (x.id === state.selectedInst ? ' on' : '') +
        '" data-hero-inst="' + x.id + '" aria-pressed="' + (x.id === state.selectedInst) + '">' +
        '<span class="ic" aria-hidden="true">' + x.icon + '</span><b>' + esc(x[state.lang]) + '</b>' +
        '<span>' + esc(t(sample ? 'hero.sample' : 'hero.synth')) + '</span></button>';
    }).join('');
    var x = INST_BY_ID[state.selectedInst];
    var title = document.getElementById('instInfoTitle');
    var desc = document.getElementById('instInfoDesc');
    var meta = document.getElementById('instInfoMeta');
    if (title) title.textContent = x.icon + ' ' + x[state.lang];
    if (desc) desc.textContent = state.lang === 'ko' ? x.introKo : x.introEn;
    var tr = writtenTranspose(x.id);
    if (meta) {
      meta.innerHTML =
        '<span>' + esc(t('hero.range', { range: instrumentRange(x.id) })) + '</span>' +
        '<span>' + esc(tr ? t('hero.transpose', { semitones: tr }) : t('hero.noTranspose')) + '</span>' +
        '<span>' + esc(t(x.id === 'drums' ? 'hero.synth' : 'hero.sample')) + '</span>';
    }
    var sax = document.getElementById('instSax');
    if (sax) {
      sax.classList.toggle('show', x.id === 'sax');
      sax.querySelector('[data-sax="soprano"]').textContent = t('hero.saxSoprano');
      sax.querySelector('[data-sax="alto"]').textContent = t('hero.saxAlto');
      sax.querySelector('[data-sax="tenor"]').textContent = t('hero.saxTenor');
      sax.querySelectorAll('[data-sax]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.sax === state.saxType);
      });
    }
    var play = document.getElementById('instPlay');
    if (play) play.textContent = t('hero.play');
    applyI18n(document.getElementById('instHero'));
  }
  function updateInstrumentStatus(st) {
    var el = document.getElementById('instStatus');
    if (!el) return;
    var id = state.selectedInst;
    var status = st && st.inst === id ? st : (root.ScoreAudio ? ScoreAudio.sampleStatus(id) : null);
    if (id === 'drums' || !status || status.status === 'synth') {
      el.textContent = t('hero.statusSynth', { instrument: instName(id) });
    } else if (status.status === 'ready') {
      el.textContent = t('hero.statusReady', { instrument: instName(id) });
    } else if (status.status === 'error') {
      el.textContent = t('hero.statusFallback');
    } else {
      el.textContent = t('hero.statusLoading', { instrument: instName(id) });
    }
  }
  function filterLibraryForInstrument(id) {
    try {
      if (typeof S === 'undefined' || !S.instruments) return;
      var cats = INST_BY_ID[id].cats;
      var found = null;
      for (var i = 0; i < cats.length && !found; i++) {
        found = S.instruments.find(function (x) { return x.name === cats[i]; });
      }
      S.filter = found ? String(found.id) : 'all';
      try { sessionStorage.setItem('sm.filter', S.filter); } catch (e) {}
      if (root.renderLibrary) root.renderLibrary();
      if (root.renderPerform) root.renderPerform();
    } catch (e) {}
  }
  function selectInstrument(id, opts) {
    opts = opts || {};
    if (!INST_BY_ID[id]) return;
    state.selectedInst = id;
    state.categoryInst = id;
    state.playbackMode = id;
    storageSet('sm.selectedInstrument', id);
    storageSet('sm.playbackSound', id);
    renderInstrumentHero();
    syncSettingsControls();
    if (opts.filter) filterLibraryForInstrument(id);
    applyPlayback();
    if (opts.preview) previewSelected();
  }
  function previewSelected() {
    if (!root.ScoreAudio) return;
    updateInstrumentStatus({ inst: state.selectedInst, status: 'loading' });
    ScoreAudio.previewInstrument(state.selectedInst, { saxType: state.saxType }).then(function (st) {
      updateInstrumentStatus(st);
    }).catch(function () {
      updateInstrumentStatus({ inst: state.selectedInst, status: 'error' });
    });
  }
  function setSaxType(type, preview) {
    state.saxType = ['soprano','alto','tenor'].indexOf(type) >= 0 ? type : 'alto';
    storageSet('sm.saxType', state.saxType);
    renderInstrumentHero();
    syncSettingsControls();
    if (root.ScoreAudio) ScoreAudio.setSaxType(state.saxType);
    applyPlayback();
    if (preview && state.selectedInst === 'sax') previewSelected();
  }

  /* ---------- 설정 ---------- */
  function injectSettings() {
    var sheet = document.getElementById('sheetSettings');
    if (!sheet || document.getElementById('enhSettings')) return;
    var box = document.createElement('div');
    box.id = 'enhSettings';
    box.innerHTML =
      row('settings.language', 'settings.languageDesc',
        '<select class="enh-select" id="enhLanguage">' +
          '<option value="auto"></option><option value="ko"></option><option value="en"></option></select>') +
      row('settings.sound', 'settings.soundDesc',
        '<select class="enh-select" id="enhSound"></select>') +
      row('settings.sax', 'settings.saxDesc',
        '<select class="enh-select" id="enhSax">' +
          '<option value="soprano"></option><option value="alto"></option><option value="tenor"></option></select>') +
      row('settings.transpose', 'settings.transposeDesc',
        '<select class="enh-select" id="enhTranspose">' +
          '<option value="1"></option><option value="0"></option></select>') +
      '<div class="sheet-row" style="display:block">' +
        '<div class="lab" style="margin-bottom:4px" data-i18n="settings.creditTitle"></div>' +
        '<div class="enh-note" data-i18n="settings.credit"></div>' +
        '<div class="enh-status"><span data-i18n="settings.version"></span> · ' +
        '<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a></div>' +
      '</div>';
    var hint = sheet.querySelector('.hint');
    if (hint) hint.insertAdjacentElement('afterend', box);
    else sheet.appendChild(box);

    box.querySelector('#enhLanguage').addEventListener('change', function (e) {
      state.languageMode = e.target.value;
      storageSet('sm.language', state.languageMode);
      state.lang = detectLanguage(state.languageMode);
      applyLanguage();
    });
    box.querySelector('#enhSound').addEventListener('change', function (e) {
      state.playbackMode = e.target.value;
      storageSet('sm.playbackSound', state.playbackMode);
      if (INST_BY_ID[state.playbackMode]) {
        state.selectedInst = state.playbackMode;
        state.categoryInst = state.playbackMode;
        storageSet('sm.selectedInstrument', state.selectedInst);
        renderInstrumentHero();
      }
      applyPlayback();
    });
    box.querySelector('#enhSax').addEventListener('change', function (e) {
      setSaxType(e.target.value, false);
    });
    box.querySelector('#enhTranspose').addEventListener('change', function (e) {
      state.transposeOn = e.target.value === '1';
      storageSet('sm.transposeOn', state.transposeOn ? '1' : '0');
      renderInstrumentHero();
      applyPlayback();
    });
    syncSettingsControls();
  }
  function row(labelKey, descKey, control) {
    return '<div class="sheet-row"><div><div class="lab" data-i18n="' + labelKey + '"></div>' +
      '<div class="sub" data-i18n="' + descKey + '"></div></div>' + control + '</div>';
  }
  function syncSettingsControls() {
    var lang = document.getElementById('enhLanguage');
    if (lang) {
      lang.options[0].textContent = t('settings.auto');
      lang.options[1].textContent = t('settings.korean');
      lang.options[2].textContent = t('settings.english');
      lang.value = state.languageMode;
    }
    var sound = document.getElementById('enhSound');
    if (sound) {
      sound.innerHTML =
        '<option value="category">' + esc(t('settings.soundCategory')) + '</option>' +
        '<option value="original">' + esc(t('settings.soundOriginal')) + '</option>' +
        INSTRUMENTS.map(function (x) {
          return '<option value="' + x.id + '">' + esc(x.icon + ' ' + x[state.lang]) + '</option>';
        }).join('');
      sound.value = state.playbackMode;
    }
    var sax = document.getElementById('enhSax');
    if (sax) {
      sax.options[0].textContent = t('hero.saxSoprano');
      sax.options[1].textContent = t('hero.saxAlto');
      sax.options[2].textContent = t('hero.saxTenor');
      sax.value = state.saxType;
    }
    var tr = document.getElementById('enhTranspose');
    if (tr) {
      tr.options[0].textContent = t('settings.on');
      tr.options[1].textContent = t('settings.off');
      tr.value = state.transposeOn ? '1' : '0';
    }
  }

  /* ---------- 한국어·영어 ---------- */
  var originalText = new WeakMap();
  var originalAttrs = new WeakMap();
  function translatePhrase(text) {
    var trimmed = text.trim();
    if (!trimmed) return text;
    var m;
    if ((m = /^(\d+)곡 · (\d+)가지 악기$/.exec(trimmed))) {
      return formatNumber(Number(m[1])) + ' scores · ' + formatNumber(Number(m[2])) + ' instrument categories';
    }
    if ((m = /^'(.+)' 검색 결과$/.exec(trimmed))) return 'Results for “' + m[1] + '”';
    if ((m = /^(\d+)(쪽|트랙|마디|파트|악기|곡)$/.exec(trimmed))) {
      var unit = { '쪽':'pages', '트랙':'tracks', '마디':'bars', '파트':'parts', '악기':'instruments', '곡':'scores' }[m[2]];
      return formatNumber(Number(m[1])) + ' ' + unit;
    }
    if (PHRASES[trimmed]) return text.replace(trimmed, PHRASES[trimmed]);
    var out = text;
    Object.keys(PHRASES).sort(function (a, b) { return b.length - a.length; }).forEach(function (ko) {
      if (ko.length >= 3 && out.indexOf(ko) >= 0) out = out.split(ko).join(PHRASES[ko]);
    });
    return out;
  }
  function shouldSkip(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    return !!el.closest('#instHero,#enhSettings,#grid,#recentStrip,#performList,#sBody,#arScore,script,style');
  }
  function translateTree(rootNode) {
    if (!rootNode) return;
    var walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      if (shouldSkip(node)) return;
      if (!originalText.has(node)) originalText.set(node, node.nodeValue);
      var original = originalText.get(node);
      node.nodeValue = state.lang === 'en' ? translatePhrase(original) : original;
    });
    var els = rootNode.querySelectorAll ? rootNode.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    els.forEach(function (el) {
      if (shouldSkip(el)) return;
      ['placeholder', 'title', 'aria-label'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) return;
        var saved = originalAttrs.get(el) || {};
        if (!(attr in saved)) { saved[attr] = el.getAttribute(attr); originalAttrs.set(el, saved); }
        el.setAttribute(attr, state.lang === 'en' ? translatePhrase(saved[attr]) : saved[attr]);
      });
    });
  }
  function applyI18n(scope) {
    (scope || document).querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.dataset.i18n);
    });
  }
  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.title = t('app.title') + ' 1.7.11';
    applyI18n(document);
    renderInstrumentHero();
    syncSettingsControls();
    translateTree(document.body);
    if (root.renderPerform) root.renderPerform();
    var subline = document.getElementById('subline');
    if (subline && typeof S !== 'undefined' && S.pieces) {
      subline.textContent = state.lang === 'ko'
        ? S.pieces.length + '곡 · ' + S.instruments.length + '가지 악기'
        : formatNumber(S.pieces.length) + ' scores · ' + formatNumber(S.instruments.length) + ' instrument categories';
    }
  }
  var observer = null;
  function watchLanguage() {
    if (!root.MutationObserver || observer) return;
    observer = new MutationObserver(function (records) {
      if (state.lang !== 'en') return;
      observer.disconnect();
      records.forEach(function (r) {
        r.addedNodes.forEach(function (node) {
          if (node.nodeType === 1) translateTree(node);
          else if (node.nodeType === 3 && !shouldSkip(node)) {
            if (!originalText.has(node)) originalText.set(node, node.nodeValue);
            node.nodeValue = translatePhrase(originalText.get(node));
          }
        });
        if (r.type === 'characterData' && !shouldSkip(r.target)) {
          if (!originalText.has(r.target)) originalText.set(r.target, r.target.nodeValue);
          var translated = translatePhrase(originalText.get(r.target));
          if (r.target.nodeValue !== translated) r.target.nodeValue = translated;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- 기존 화면과 연결 ---------- */
  function bindExistingUi() {
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('[data-filter]');
      if (chip && state.playbackMode === 'category') {
        var inst = null;
        try {
          var found = typeof S !== 'undefined' && S.instruments.find(function (x) {
            return String(x.id) === String(chip.dataset.filter);
          });
          if (found) inst = categoryToInstrument(found.name);
        } catch (err) {}
        state.categoryInst = inst;
        if (inst) {
          state.selectedInst = inst;
          storageSet('sm.selectedInstrument', inst);
          renderInstrumentHero();
        }
        setTimeout(applyPlayback, 0);
      }
      var card = e.target.closest && e.target.closest('.card[data-id],[data-open],[data-perform-id]');
      if (card && state.playbackMode === 'category') {
        try {
          var id = card.dataset.id || card.dataset.open || card.dataset.performId;
          var piece = typeof S !== 'undefined' && S.byId && S.byId.get(id);
          var category = piece && S.instruments.find(function (x) { return x.id === piece.inst; });
          var mapped = category && categoryToInstrument(category.name);
          if (mapped && piece.file_kind !== 'arrange') {
            state.categoryInst = mapped;
            state.selectedInst = mapped;
            storageSet('sm.selectedInstrument', mapped);
            renderInstrumentHero();
            applyPlayback();
          }
        } catch (err) {}
      }
      if (e.target.closest && e.target.closest('#tbScore')) clearPlaybackForArrange();
      if (e.target.closest && e.target.closest('#tbLib,#tbPerform')) setTimeout(applyPlayback, 0);
      var arrangeInst = e.target.closest && e.target.closest('[data-inst]');
      if (arrangeInst && root.ScoreAudio) ScoreAudio.preloadInstrument(arrangeInst.dataset.inst);
    }, true);
    document.addEventListener('change', function (e) {
      if (e.target && e.target.dataset && e.target.dataset.act === 'inst' && root.ScoreAudio) {
        ScoreAudio.preloadInstrument(e.target.value);
      }
    }, true);
  }

  function installEmbeddedAssets() {
    if (root.__AKBO_ROMANZA_B64 && root.fetch && !root.__AKBO_FETCH_WRAPPED) {
      var originalFetch = root.fetch.bind(root);
      root.__AKBO_FETCH_WRAPPED = true;
      root.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        if (/(^|\/)midi\/romanza\.mid($|\?)/.test(url)) {
          var bin = root.atob(root.__AKBO_ROMANZA_B64);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return Promise.resolve(new Response(bytes.buffer, {
            status: 200, headers: { 'Content-Type': 'audio/midi' }
          }));
        }
        return originalFetch(input, init);
      };
    }
  }

  function init() {
    installEmbeddedAssets();
    injectInstrumentHero();
    injectSettings();
    bindExistingUi();
    applyLanguage();
    watchLanguage();
    applyPlayback({ preload: false });
    updateInstrumentStatus();
  }

  root.AkboEnhancements = {
    STR: STR,
    INSTRUMENTS: INSTRUMENTS,
    state: state,
    t: t,
    detectLanguage: detectLanguage,
    categoryToInstrument: categoryToInstrument,
    writtenTranspose: writtenTranspose,
    selectInstrument: selectInstrument,
    setSaxType: setSaxType,
    applyLanguage: applyLanguage
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
