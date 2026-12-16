/* =====================================================================
   🏆 대회·콩쿠르 일정 — 색소폰 홈티처 1.0.6
   · 기준일 2026-12-16, 공식 공고로 확인한 날짜만 적었습니다.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 해외 / 동호인·성인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-16",
 "instrument": "색소폰",
 "items": [
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "클래식 윈즈 국제 콩쿠르 2027 (색소폰·클라리넷·플루트)",
   "host": "Classic Winds International Competition · 오스트리아 빈",
   "when": "2027년 4월 26일 ~ 5월 5일 (1차 4/26~28 · 2차 4/30~5/2 · 결선 5/3~5, MuTh 콘서트홀)",
   "place": "오스트리아 빈 (Kleine Ehrbar Saal · MuTh)",
   "who": "2027년 4월 26일 기준 만 35세 이하, 국적 무관",
   "entry": "영상 예선 접수 마감 2027년 1월 15일 · 참가비 영상심사 €50 + 본선 €50",
   "url": "https://classicwinds.eu/",
   "urlLabel": "classicwinds.eu",
   "note": "색소폰 부문 1위 €20,000. 영상 예선은 12~15분, 지정곡 1곡 이상 포함."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "제9회 아돌프 삭스 국제 콩쿠르 (디낭)",
   "host": "국제 아돌프 삭스 협회 · 벨기에 디낭",
   "when": "2027년 10월 25일 ~ 11월 6일 (디낭 공개 라운드)",
   "place": "벨기에 디낭",
   "who": "만 31세 미만 (요강 확인)",
   "entry": "영상 예선 접수 2026년 10월 15일 ~ 2027년 2월 24일 13:00 GMT · 영상 결과 4월 20일까지 통보 · 본선 등록·참가비 마감 5월 20일",
   "url": "https://sax-dinant.be/EN/news",
   "urlLabel": "sax-dinant.be",
   "note": "색소폰을 만든 아돌프 삭스의 고향에서 4년마다 열리는 색소폰 최고 권위 대회입니다. 지금 접수 중인 것이 2027년 회차입니다."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "확정",
   "n": "2027 음악교육신문사 콩쿠르 (관악·색소폰 부문)",
   "host": "음악교육신문사",
   "when": "2027년 5월 1일 ~ 6월 6일",
   "place": "서울교대 콘서트홀 (서울 서초구 서초중앙로 96)",
   "who": "유치·초·중·고·대학·일반부 (일반부 만 35세 이하)",
   "entry": "접수 2027년 3월 1일 ~ 4월 25일 24:00 · 참가비 중·고·대·일반 17만원",
   "url": "https://www.musiced-concours.co.kr/contest/18",
   "urlLabel": "musiced-concours.co.kr",
   "note": "관악 부문에 색소폰이 포함됩니다. 자유곡 1곡(암보), 반주자 동반."
  },
  {
   "c": "kr",
   "adult": 0,
   "st": "확정",
   "n": "2027 제22회 제주국제관악제 · 제주국제관악콩쿠르",
   "host": "제주국제관악제조직위원회",
   "when": "2027년 8월 6일 ~ 8월 14일 (1차 예선 8/9 · 2차 8/11 · 결선 8/13 · 시상·입상자 음악회 8/14)",
   "place": "제주",
   "who": "1996년 1월 1일 이후 출생, 국적 무관 — 2027년 콩쿠르 부문은 트럼펫·호른·테너트롬본·금관5중주",
   "entry": "접수 2027년 5월 1일 ~ 5월 31일 17:00 · 온라인(jiwef.org) · 독주 참가비 $250",
   "url": "https://jiwef.org/ko/competition/overview",
   "urlLabel": "jiwef.org",
   "note": "2027년 콩쿠르에는 색소폰 부문이 없습니다. 다만 8월 제주 관악 축제·마스터클래스·앙상블 무대는 색소폰 연주자에게도 열려 있으니 관람·참가 일정으로 챙겨 두세요."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "예정",
   "n": "전국아마추어색소폰경연대회 (문화체육관광부장관상)",
   "host": "사단법인 한국색소폰협회",
   "when": "2026년 제15회는 영상 예선 7월 1일~8월 7일 · 본선 8월 22일 부여국립박물관 사비마루 → 2027년 제16회는 여름(7~8월) 예상, 공고 전",
   "place": "부여국립박물관 사비마루 공연장 (2026년)",
   "who": "전국 아마추어 색소폰 연주인 — 개인·단체, 타 대회 대상(팀) 제외",
   "entry": "협회 홈페이지(ksasa.co.kr) 신청서 작성 후 이메일 접수 · 자유곡 1곡",
   "url": "https://ksasa.co.kr/bbs/board.php?bo_table=s_event",
   "urlLabel": "ksasa.co.kr",
   "note": "아마추어 색소폰 연주자에게 가장 문이 넓은 전국 대회입니다. 예선이 동영상 심사라 부담이 적습니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "예정",
   "n": "지역 전국 아마추어 색소폰 경연대회 (부안 · 태안 · 연수구청장배 등)",
   "host": "(사)한국색소폰협회와 지역 지부·지자체",
   "when": "가을에 몰려 있습니다 — 2026년 부안(접수 9/26~10/31, 본선 11/7) · 태안사랑(9월 말 공고) · 연수구청장배(봄 공고) → 2027년 일정은 공고 전",
   "place": "부안예술회관 · 태안 · 인천 연수구 등",
   "who": "전국 아마추어 색소폰 연주인 (개인·단체)",
   "entry": "협회 공연/행사 게시판의 대회별 공고문 확인 · 자유곡 1곡, MR·CD 지참 가능",
   "url": "https://ksasa.co.kr/bbs/board.php?bo_table=s_event&sca=%EB%8C%80%ED%9A%8C",
   "urlLabel": "ksasa.co.kr 대회 게시판",
   "note": "지역별로 1년에 여러 번 열려 가까운 곳을 골라 나갈 수 있습니다. 접수는 대회 1~1.5개월 전에 열립니다."
  }
 ]
};
  var NOTE = {
 "t": "이 일정을 읽는 법 · 확인처",
 "h": "<div class=\"card\"><h3>ℹ️ 이 일정을 읽는 법</h3>\n<ul class=\"mute small\">\n<li>기준일은 <b>2026년 12월 16일</b>입니다. 공식 공고가 나온 대회는 날짜를 그대로 적었고(배지 <b>확정</b>), 아직 2027년 공고가 없는 대회는 <b>지난 회차 날짜 + '매년 O월경'</b>으로 적었습니다(배지 <b>예정</b>).</li>\n<li>색소폰은 <b>아마추어 대회가 많은 악기</b>입니다. 한국색소폰협회 게시판에 전국·지역 대회 공고가 올라오니 봄·가을에 한 번씩 확인하세요.</li>\n<li>국제 콩쿠르(아돌프 삭스·클래식 윈즈)는 만 31~35세 제한이라 동호인은 관람 쪽이 현실적입니다.</li>\n<li>접수 전에는 카드의 공식 사이트에서 그해 요강을 확인하세요. 확인되지 않은 날짜는 넣지 않았습니다.</li>\n</ul></div>"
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
