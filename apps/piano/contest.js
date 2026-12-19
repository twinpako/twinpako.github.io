/* =====================================================================
   🏆 대회·콩쿠르 일정 — 피아노 홈티처 1.0.0
   · 기준일 2026-12-16, 공식 공고로 확인한 날짜만 적었습니다.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 해외 / 동호인·성인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-20",
 "instrument": "피아노",
 "items": [
  {
   "c": "kr",
   "adult": 0,
   "st": "확정",
   "n": "제22회 서울국제음악콩쿠르 2027 — 피아노 부문",
   "host": "동아일보사 · 서울특별시",
   "when": "2027년 3월 17일 ~ 3월 28일 (1차 3/17~19 · 2차 3/21~23 · 준결선 3/24~25 · 결선·시상 3/28)",
   "place": "서울아트센터 도암홀(1·2차) · 금호아트홀 연세(준결선) · 예술의전당 콘서트홀(결선)",
   "who": "2027년 3월 17일 기준 만 17~30세 (1996-03-18 ~ 2010-03-17 출생) · 국적 무관",
   "entry": "접수 마감 2027년 1월 3일 23:59 (온라인) · 참가비 25만원 · 30~35분 영상 예선(에튀드 2곡 포함)",
   "url": "http://seoulcompetition.com/schedule-2027/",
   "urlLabel": "seoulcompetition.com",
   "note": "총상금 12만 7천 달러(1위 5만 달러). 피아노·바이올린·성악이 해마다 돌아가며, 2027년은 피아노 부문입니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "확정",
   "n": "2027 음악교육신문사 콩쿠르 (피아노 부문)",
   "host": "음악교육신문사",
   "when": "2027년 5월 1일 ~ 6월 6일",
   "place": "서울교대 음악관 콘서트홀 (서울 서초구 서초중앙로 96)",
   "who": "유치·초·중·고·대학·일반부 (일반부 만 35세 이하)",
   "entry": "접수 2027년 3월 1일 ~ 4월 25일 24:00 · 참가비 유·초등 15만원 / 중·고·대·일반 17만원",
   "url": "https://www.musiced-concours.co.kr/contest/18",
   "urlLabel": "musiced-concours.co.kr",
   "note": "자유곡 1곡(암보, 반복 없이), 반주자 없이 혼자. 4월 26일 15시에 부문별 일정이 공지됩니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "예정",
   "n": "2027 제1회 피아노블콩쿠르",
   "host": "한국공연문화협회 · 피아노블 · 대구 달성예술극장",
   "when": "2027년 6월 26일(토) 17:00 (본선) · 예선 6월 7일 발표",
   "place": "대구 달성예술극장 (대구 달성군 화원읍)",
   "who": "중등부(만 15세 이하) · 고등부(만 16~18세) · 대학/일반부(만 19~28세) · 국적·지역 제한 없음",
   "entry": "접수 2027년 5월 10일 ~ 5월 31일 23:59 · 예선 4만원 / 본선 중·고 10만원·대학/일반 15만원 · 영상 예선(블라인드 심사)",
   "url": "http://koper.kr/notice/496",
   "urlLabel": "koper.kr",
   "note": "화면을 가린 블라인드 영상 심사로 공정성을 내세운 신설 콩쿠르입니다. 자유곡 1곡(대학/일반부 10분 이내), 암보."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "예정",
   "n": "2027 프리모 전국음악콩쿠르 (피아노)",
   "host": "프리모 음악예술기획",
   "when": "2027년 개최 — 접수 2026년 12월 1일 ~ 2027년 2월 23일 (집계 기준)",
   "place": "경기",
   "who": "부문별 상세는 요강 확인",
   "entry": "접수 2026년 12월 1일 ~ 2027년 2월 23일 (콩쿨가이드 집계)",
   "url": "https://conguid.com/competitions/piano",
   "urlLabel": "conguid.com",
   "note": "집계 사이트(콩쿨가이드) 기준 일정입니다 — 세부 일정·부문은 주최 공식 공고를 확인하세요."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "예정",
   "n": "2027 전국 정상음악콩쿠르 (피아노)",
   "host": "율담예술기획 · 대한음악인재개발원",
   "when": "2027년 개최 — 접수 2026년 11월 28일 ~ 2027년 1월 9일 / 2월 27일 (집계 기준)",
   "place": "경기",
   "who": "부문별 상세는 요강 확인",
   "entry": "접수 일정은 콩쿨가이드 집계 기준 — 2027년 1월·2월 마감 회차",
   "url": "https://conguid.com/competitions/piano",
   "urlLabel": "conguid.com",
   "note": "집계 사이트 기준 일정입니다 — 주최 공식 공고를 확인하세요."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "예정",
   "n": "음악춘추 콩쿠르 (피아노 부문)",
   "host": "음악춘추사 · 월간 음악춘추",
   "when": "매년 3월 말 ~ 4월경 · 2027년 요강은 1~2월 공고 예상",
   "place": "서울 (경연장 추후 공고)",
   "who": "초·중·고·대학·대학원 재학생 및 일반(동등 학력) — 부문별 상세는 요강",
   "entry": "접수는 보통 2~3월 (2027년 일정 미공고)",
   "url": "http://www.eccs.co.kr/concours",
   "urlLabel": "eccs.co.kr",
   "note": "예선·본선 모두 암보로 연주합니다. 접수와 함께 과제곡이 발표되니 월간 음악춘추 최신호를 확인하세요."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "공고 전",
   "n": "2027 빈국제음악콩쿠르 (서울·경기)",
   "host": "소리아트공연기획",
   "when": "접수 2026년 11월 18일 ~ 2027년 5월 19일 (서울) / ~ 12월 30일 (경기) — 콩쿨가이드 집계",
   "place": "서울·경기",
   "who": "부문별 상세는 요강 확인",
   "entry": "접수 기간은 콩쿨가이드 집계 기준 — 공식 공고 확인 필요",
   "url": "https://conguid.com/competitions/piano",
   "urlLabel": "conguid.com",
   "note": "집계 사이트에 올라온 민간 주최 콩쿠르입니다. 공식 요강이 확인되기 전에는 참가를 결정하지 마세요."
  }
 ]
};
  var NOTE = {
 "t": "이 일정을 읽는 법 · 확인처",
 "h": "<div class=\"card\"><h3>이 일정을 읽는 법</h3><ul class=\"mute small\"><li>기준일은 <b>2026년 12월 20일</b>입니다. 그날까지 공식 공고가 나온 대회는 날짜를 그대로 적었고(배지 <b>확정</b>), 아직 2027년 공고가 없는 대회·집계 사이트만 확인한 대회는 <b>예정</b>·<b>공고 전</b>으로 적었습니다.</li><li>확인되지 않은 날짜는 넣지 않았습니다. 접수 전에는 반드시 카드의 공식 사이트에서 그해 요강을 확인하세요.</li><li>대부분의 국제·국내 콩쿠르는 <b>만 30세 이하</b>입니다. 나이 제한과 참가비는 카드의 '참가 대상'·'접수' 항목을 먼저 보세요.</li><li>응모·접수는 대회마다 참가비와 반주자 규정이 다릅니다. 접수 마감일을 꼭 확인하고, 마감 전에 지원하세요.</li></ul><p class=\"mute small\" style=\"margin-top:8px\">가장 급한 마감은 <b>제22회 서울국제음악콩쿠르(피아노)</b> 2027년 1월 3일 23:59입니다. 국내 전국 콩쿠르 접수는 콩쿨가이드(conguid.com)에도 모여 있으니 함께 확인하세요.</p></div>"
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
