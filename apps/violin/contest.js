/* =====================================================================
   🏆 대회·콩쿠르 일정 — 바이올린 홈티처 1.0.0
   · 기준일 2026-12-16, 공식 공고로 확인한 날짜만 적었습니다.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 해외 / 동호인·성인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-20",
 "instrument": "바이올린",
 "items": [
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "요제프 요아힘 국제 바이올린 콩쿠르 2027",
   "host": "Joseph Joachim Violin Competition · 독일 하노버",
   "when": "2027년 9월 20일 ~ 10월 2일",
   "place": "독일 하노버",
   "who": "바이올린 부문 — 연령·자격은 공식 공고 확인",
   "entry": "접수 마감 2027년 3월 31일 (온라인)",
   "url": "https://www.jjv-hannover.de/",
   "urlLabel": "jjv-hannover.de",
   "note": "3년마다 열리는 권위 있는 국제 바이올린 콩쿠르입니다. 영상 예선 여부와 곡목은 공식 공고를 확인하세요."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "티보르 바르가 국제 바이올린 콩쿠르 2027",
   "host": "Fondation Sion Violon Musique · 스위스 시옹",
   "when": "2027년 8월 23일 ~ 8월 31일 (1차 온라인 영상 예선)",
   "place": "스위스 시옹",
   "who": "바이올린 부문 — 연령·자격은 공식 공고 확인",
   "entry": "접수 마감 2027년 4월 21일 (온라인 영상 접수)",
   "url": "https://www.sion-violon-musique.ch/",
   "urlLabel": "sion-violon-musique.ch",
   "note": "1차 예선을 연주 영상으로 보기 때문에 해외에서도 먼저 영상으로 도전할 수 있습니다."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "텔레만 국제 바이올린 콩쿠르 2027 (제24회)",
   "host": "International Georg Philipp Telemann Violin Competition · 폴란드 포즈난",
   "when": "2027년 6월 26일 ~ 6월 28일",
   "place": "폴란드 포즈난",
   "who": "바이올린 부문 — 연령·자격은 공식 공고 확인",
   "entry": "접수 마감 2027년 3월 15일",
   "url": "https://telemann.art.pl/",
   "urlLabel": "telemann.art.pl",
   "note": "바로크·고전 중심의 국제 콩쿠르입니다. 2027년 24회 대회 일정이 공고되었습니다."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "ARD 국제음악콩쿠르 2027 — 바이올린 부문",
   "host": "독일 공영방송연합(ARD) · 바이에른방송 주관",
   "when": "2027년 8월 28일 ~ 9월 17일 (부문별 세부 일정은 요강 참고)",
   "place": "독일 뮌헨",
   "who": "1998~2010년생 (플루트·바이올린), 국적 무관",
   "entry": "영상 예선 접수 마감 2027년 3월 31일 (온라인)",
   "url": "https://www.ard-musikwettbewerb.de/en/competition-2027/",
   "urlLabel": "ard-musikwettbewerb.de",
   "note": "2027년 제76회 부문은 플루트·성악·피아노트리오·바이올린입니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "확정",
   "n": "2027 음악교육신문사 콩쿠르 (현악·바이올린 부문)",
   "host": "음악교육신문사",
   "when": "2027년 5월 1일 ~ 6월 6일",
   "place": "서울교대 음악관 콘서트홀 (서울 서초구 서초중앙로 96)",
   "who": "유치·초·중·고·대학·일반부 (일반부 만 35세 이하)",
   "entry": "접수 2027년 3월 1일 ~ 4월 25일 24:00 · 참가비 중·고·대·일반 17만원",
   "url": "https://www.musiced-concours.co.kr/contest/18",
   "urlLabel": "musiced-concours.co.kr",
   "note": "현악 부문은 바이올린·비올라·첼로·콘트라베이스입니다. 자유곡 1곡(암보, 반복 없이), 반주자 동반."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "예정",
   "n": "통영국제음악콩쿠르 (ISANGYUN Competition) 2027 — 바이올린",
   "host": "통영국제음악재단 (TIMF)",
   "when": "2027년 바이올린 부문 개최 — 세부 일정은 공식 공고 확인",
   "place": "경남 통영시 통영국제음악당",
   "who": "바이올린 부문 — 연령·자격은 공고 확인",
   "entry": "접수 일정은 공식 사이트 공고 확인",
   "url": "http://www.isangyuncompetition.org/",
   "urlLabel": "isangyuncompetition.org",
   "note": "통영국제음악재단이 주최하는 국제 콩쿠르입니다. 2027년 바이올린 부문 페이지가 열려 있습니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "예정",
   "n": "음악춘추 콩쿠르 (바이올린 부문)",
   "host": "음악춘추사 · 월간 음악춘추",
   "when": "매년 3월 말 ~ 4월경 · 2027년 요강은 1~2월 공고 예상",
   "place": "서울 (경연장 추후 공고)",
   "who": "초·중·고·대학·대학원 재학생 및 일반(동등 학력) — 부문별 상세는 요강",
   "entry": "접수는 보통 2~3월 (2027년 일정 미공고)",
   "url": "http://www.eccs.co.kr/concours",
   "urlLabel": "eccs.co.kr",
   "note": "예선·본선 모두 암보로 연주합니다. 접수와 함께 과제곡이 발표되니 월간 음악춘추 최신호를 확인하세요."
  }
 ]
};
  var NOTE = {
 "t": "이 일정을 읽는 법 · 확인처",
 "h": "<div class=\"card\"><h3>이 일정을 읽는 법</h3><ul class=\"mute small\"><li>기준일은 <b>2026년 12월 20일</b>입니다. 그날까지 공식 공고가 나온 대회는 날짜를 그대로 적었고(배지 <b>확정</b>), 아직 2027년 공고가 없는 대회·집계 사이트만 확인한 대회는 <b>예정</b>·<b>공고 전</b>으로 적었습니다.</li><li>확인되지 않은 날짜는 넣지 않았습니다. 접수 전에는 반드시 카드의 공식 사이트에서 그해 요강을 확인하세요.</li><li>대부분의 국제·국내 콩쿠르는 <b>만 30세 이하</b>입니다. 나이 제한과 참가비는 카드의 '참가 대상'·'접수' 항목을 먼저 보세요.</li><li>응모·접수는 대회마다 참가비와 반주자 규정이 다릅니다. 접수 마감일을 꼭 확인하고, 마감 전에 지원하세요.</li></ul><p class=\"mute small\" style=\"margin-top:8px\">바이올린 부문은 2027년에 ARD(뮌헨)·요아힘(하노버)·티보르 바르가(시옹)·텔레만(포즈난) 등 국제 콩쿠르가 이어서 열립니다. 마감이 3~4월에 몰려 있으니 미리 준비하세요.</p></div>"
};
  var CAT = 'all';
  var HOST = null;

  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }

  var CATS = [['all', '전체'], ['kr', '국내'], ['intl', '해외'], ['adult', '동호인·성인']];

  var STLBL = { '확정': '', '예정': '', '공고 전': 'w' };

  function pass(it) {
    if (CAT === 'all') return true;
    if (CAT === 'adult') return !!it.adult;
    return it.c === CAT;
  }

  function chipHtml() {
    var h = '<span class="chips" style="display:flex;flex-wrap:wrap;gap:6px">';
    for (var i = 0; i < CATS.length; i++) {
      h += '<button class="chip' + (CAT === CATS[i][0] ? ' on' : '') + '" data-ccat="' + CATS[i][0] + '">' + CATS[i][1] + '</button>';
    }
    return h + '</span>';
  }

  function cardHtml(it) {
    var h = '<div class="card"><h3>' + E(it.n) + '</h3>';
    h += '<div class="lbl">주최</div><div>' + E(it.host) + '</div>';
    h += '<div class="lbl">일정</div><div>' + E(it.when) + '</div>';
    h += '<div class="lbl">장소</div><div>' + E(it.place) + '</div>';
    h += '<div class="lbl">참가 대상</div><div>' + E(it.who) + '</div>';
    h += '<div class="lbl">접수·참가비</div><div>' + E(it.entry) + '</div>';
    h += '<div class="lbl">공식 사이트</div><div><a href="' + E(it.url) + '" target="_blank" rel="noopener">' + E(it.urlLabel) + '</a></div>';
    if (it.note) h += '<p class="mute small" style="margin-top:8px">' + E(it.note) + '</p>';
    return h + '</div>';
  }

  function itemsFor() {
    var out = [], i, it;
    for (i = 0; i < DATA.items.length; i++) {
      it = DATA.items[i];
      if (!pass(it)) continue;
      out.push({
        t: it.n,
        s: it.when.length > 46 ? it.when.slice(0, 45) + '…' : it.when,
        badge: it.st,
        k: it.n + ' ' + it.host + ' ' + it.when + ' ' + it.place + ' ' + it.who,
        h: cardHtml(it)
      });
    }
    out.push({ t: NOTE.t, s: '기준일 ' + DATA.updated, k: '안내 확인 주의', h: NOTE.h });
    return out;
  }

  function mount(host) {
    if (!host || !window.Pager) return;
    HOST = host;
    var items = itemsFor();
    window.Pager.mount(host, 'contest', {
      title: '🏆 대회 일정',
      intro: chipHtml() + '기준일 ' + DATA.updated + ' · 공식 공고로 확인한 날짜만 적었습니다. 장을 누르면 하나씩 넘겨 볼 수 있어요.',
      items: items,
      search: true,
      searchHint: '대회 이름·지역으로 찾기',
      meta: '전체 ' + items.length + '장 · ' + (CAT === 'all' ? '국내·해외·동호인 대회' : CATS.filter(function (c) { return c[0] === CAT; })[0][1]) + '만 보기',
      after: function () {
        var bs = host.querySelectorAll('[data-ccat]');
        for (var i = 0; i < bs.length; i++) {
          bs[i].onclick = function () {
            var v = this.getAttribute('data-ccat');
            if (v === CAT) return;
            CAT = v;
            var st = window.Pager.state('contest');
            if (st) { st.i = 0; st.view = 'toc'; }
            mount(host);
          };
        }
      }
    });
  }

  window.Contest = {
    mount: mount,
    items: function () { return itemsFor(); },
    count: function () { return DATA.items.length; },
    updated: DATA.updated
  };
})();
