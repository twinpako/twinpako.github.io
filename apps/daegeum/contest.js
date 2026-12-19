/* =====================================================================
   🏆 국악 대회·경연 일정 — 대금 홈티처 1.0.0
   · 기준일 2026-12-20. 2026년 공식 공고·보도자료로 확인한 일정만 적었습니다.
   · 2027년 요강은 공고 전 — 매년 비슷한 시기에 열리므로 지난 회차를 기준으로 준비하세요.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 학생·청소년 / 일반·동호인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-20",
 "instrument": "대금",
 "items": [
  {
   "c": "kr",
   "student": 0,
   "adult": 1,
   "st": "공고 전",
   "n": "제46회 온나라 국악경연대회 — 대금 종목 (국립국악원)",
   "host": "국립국악원",
   "when": "2026년 4월 14일 ~ 6월 4일 (예선 4/14~16 · 본선 5/6·5/12~14 · 대상경연 6/4)",
   "place": "국립국악원 (서울 서초구)",
   "who": "예선 시작일 기준 만 18세 이상(2008년 4월 14일 이전 출생), 금상 이상 수상자·국가무형유산 보유자 제외",
   "entry": "접수 2026년 3월 9일 10:00 ~ 3월 13일 17:00 · 국립국악원 누리집",
   "url": "https://www.gugak.go.kr/",
   "urlLabel": "gugak.go.kr",
   "note": "11개 종목에 대금이 단독 종목으로 들어 있습니다. 대상에 대통령상, 최우수상에 국무총리상, 종목 1위에 문화체육관광부장관상. 대금 연주자의 최고 권위 대회이니 일정(3월 초 접수)을 미리 달력에 적어 두세요."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제42회 동아국악콩쿠르 — 대금 부문",
   "host": "동아일보사",
   "when": "2026년 6월 27일 ~ 7월 1일 예선 · 7월 18일 ~ 20일 본선",
   "place": "서울교육대학교 (서울 서초구)",
   "who": "일반부(대학 재학생·일반) / 학생부(고등학생 및 2008~2010년생 청소년), 해외 동포·외국인 참가 가능",
   "entry": "접수 2026년 6월 1일 09:00 ~ 6월 17일 24:00 · 참가비 25만원 · donga.com/concours",
   "url": "https://www.donga.com/concours/classical/",
   "urlLabel": "donga.com/concours",
   "note": "부문: 작곡·판소리·정가·가야금·거문고·피리·대금·해금·아쟁. 일반부 금상 100만원·은상 70만원·동상 50만원, 학생부 금상 70만원. 관악 분야는 피리-대금-해금 순으로 경연합니다."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제10회 영산국악콩쿠르 — 관악(대금·피리·해금·아쟁)",
   "host": "(재)영산문화재단 · 영산양재홀",
   "when": "2026년 8월 22일(토) (공지 당초 6월 → 8월로 변경)",
   "place": "영산양재홀",
   "who": "유치부·초등부(1·2/3·4/5·6학년)·중등부·고등부·대학부·일반부",
   "entry": "접수 2026년 7월 1일 ~ 8월 12일 · 참가비 유·초등 12만원 / 중·고·대학·일반 15만원",
   "url": "http://youngsanhall.co.kr/",
   "urlLabel": "youngsanhall.co.kr",
   "note": "관악부문에 대금이 포함됩니다. 과제곡은 초등부 자유곡(3분), 중등부 중모리(3분), 고등부 진양+자진모리(5분), 대학·일반부 진양+자진모리(7분, 최옥삼류는 늦은 자진모리 포함). 부문 대상에 장학금 50만원+독주회 지원. 관악부문 지원자가 5명 이하면 취소될 수 있어요."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 0,
   "st": "공고 전",
   "n": "제37회 대구국악제 전국국악경연대회 — 관악 대금",
   "host": "(사)한국국악협회 대구광역시지회",
   "when": "2026년 5월 30일(토) 예선 ~ 5월 31일(일) 본선",
   "place": "대구문화예술관 팔공홀·비슬홀",
   "who": "초·중·고등부(학생부), 신인부(성악), 일반부(전공자), 명인부",
   "entry": "접수 2026년 5월 1일 ~ 5월 22일 18:00 · 참가비 없음(일부 고수비)",
   "url": "https://dggukak.imweb.me/",
   "urlLabel": "dggukak.imweb.me",
   "note": "기악부문: 가야금·거문고·대금·피리·아쟁·해금(초등부 단소 포함). 학생부 종합대상에 교육부장관상. 참가비가 없어 학생·일반 모두 부담이 적습니다."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제52회 전주대사습놀이 전국대회 · 제44회 학생전국대회",
   "host": "전주시 · (사)전주대사습놀이보존회 · 전주MBC",
   "when": "2026년 5월 9일 ~ 6월 8일 (본 경연 5/22~6/8 · 종합 본선 6/8)",
   "place": "전주대사습청 · 국립무형유산원 등 전주시 일원",
   "who": "일반대회 13개 부문(기악 명인부 등) / 학생대회 10개 부문(관악부·현악부)",
   "entry": "접수 마감 2026년 5월 18일 18:00 · (사)전주대사습놀이조직위원회 (063-252-6792)",
   "url": "https://jjdssch.or.kr/",
   "urlLabel": "jjdssch.or.kr",
   "note": "대한민국 최고 권위의 국악 등용문. 학생전국대회 관악부에 대금 학습자가 참가합니다. 일반대회 기악 명인부는 전국대회 입상·독주회·이수자 등 경력 요건이 있어요."
  },
  {
   "c": "kr",
   "student": 0,
   "adult": 1,
   "st": "공고 전",
   "n": "제44회 전국국악경연대회 (전남) — 기악 관악",
   "host": "전라남도 · (사)한국국악협회 전라남도지회",
   "when": "2026년 9월 5일(토) ~ 9월 6일(일) (2일간)",
   "place": "여수시민회관 · 진남문예회관 (여수)",
   "who": "일반부 만 18세 이상 / 신인부 제한 없음(전공자 제외) / 학생부(초·중·고)",
   "entry": "접수 2026년 7월 1일 ~ 9월 3일 17:00 (이메일) · 일반부 5만원, 신인부·학생부 무료",
   "url": "https://www.jeonnam.go.kr/",
   "urlLabel": "jeonnam.go.kr 공고",
   "note": "기악부문은 관악·현악산조·가야금병창으로, 관악에 대금·피리 등이 들어갑니다. 모든 참가자 경연 의상은 한복 원칙."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제31회 완산 전국 국악 대제전 — 기악 대금",
   "host": "(사)완산국악제전진흥회",
   "when": "2026년 11월 14일(토) 단심제·예선 ~ 11월 15일(일) 본선",
   "place": "전주 기접놀이 전수관 (전북 전주시 완산구)",
   "who": "일반부(만 20세 이상·대학 포함) / 신인부(전공 대학생 제외) / 학생부(초·중·고)",
   "entry": "인터넷 접수 2026년 11월 2일 ~ 11월 13일 17:00 · 학생부·신인부 무료, 고등부·일반부 지정고수비 5만원",
   "url": "http://xn--3e0b787aukdc3a.kr/",
   "urlLabel": "완산국악.kr",
   "note": "기악부문: 대금·피리·해금·거문고·가야금·아쟁. 기악 과제는 산조(초·중등·신인부는 산조와 정악 중 자유곡). 고등부·일반부는 예선+본선, 초·중등·신인부는 단심제. 일반부 예선 8분·본선 10분 이내."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제34회 임방울국악제 전국대회 — 기악 관악",
   "host": "전남광주통합특별시 · (사)임방울국악진흥회 (조선일보 후원)",
   "when": "2026년 9월 4일 ~ 5일(학생부) · 9월 12일 ~ 13일(일반·명창부)",
   "place": "빛고을시민문화관 · 5·18기념문화센터 · 광산문화예술회관 (광주)",
   "who": "대한민국 국민 만 19세 이상 및 초·중·고 학생 (판소리 명창부는 만 30세 이상)",
   "entry": "접수 학생부 2026년 8월 10일 ~ 9월 3일 18:00 · 일반부 8월 18일 ~ 9월 10일 18:00 · 신청금 없음",
   "url": "http://imbangul.or.kr/",
   "urlLabel": "imbangul.or.kr",
   "note": "기악 고등부(관악·현악), 기악 중등부, 일반부 기악(관악·현악)이 있습니다. 퓨전국악·시조·농악 부문도 있어요."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "공고 전",
   "n": "제11회 벽파국악대제전 전국국악경연대회",
   "host": "(사)국가무형유산 선소리산타령 보존회",
   "when": "2026년 11월 29일(일) 소월아트홀",
   "place": "소월아트홀 (서울)",
   "who": "전국 국악인·학생 (부문별 요강 확인)",
   "entry": "신청서 접수 2026년 11월 2일 ~ 11월 26일 18:00",
   "url": "https://www.kculture.or.kr/",
   "urlLabel": "전통문화포털",
   "note": "2026년 제11회 기준 일정입니다. 기악 부문과 2027년 접수 일정은 공식 공고에서 확인하세요."
  },
  {
   "c": "kr",
   "student": 1,
   "adult": 1,
   "st": "예정",
   "n": "제29회 경남전국국악대제전",
   "host": "경남전국국악대제전 조직위원회 · 경상남도무형유산 총연합회",
   "when": "2026년 12월 하순 (접수 마감 12월 23일 17:00)",
   "place": "경상남도",
   "who": "전국 국악인·학생 (신인 참가 가능)",
   "entry": "접수 마감 2026년 12월 23일(수) 17:00 · 참가비 없음",
   "url": "https://yesulgadeul.com/music/competition",
   "urlLabel": "예술가들 콩쿠르 일정",
   "note": "상금 최고 100만원·참가비 없음. 2026년 접수는 12월 23일 마감이지만 대회 일정과 2027년 요강은 주최 공고를 확인하세요."
  }
 ]
};

  var NOTE = {
 "t": "이 일정을 읽는 법 · 확인처",
 "h": "<div class=\"card\"><h3>ℹ️ 이 일정을 읽는 법</h3>\n<ul class=\"mute small\">\n<li>기준일은 2026년 12월 20일입니다. 2026년 공식 공고로 확인한 일정을 그대로 적었고(배지 예정·공고 전), 2027년 요강은 아직 공고 전인 대회가 대부분이에요.</li>\n<li>매년 비슷한 시기에 열리므로 2027년 준비는 카드의 ‘일정·접수’를 지난 회차 기준으로 삼아 공식 사이트 공고를 확인하세요. 확인되지 않은 날짜는 넣지 않았습니다.</li>\n<li>국악 대회는 대부분 학생부·신인부·일반부(대학 포함)·명인부로 나뉘고, 기악부문에 대금·피리 등 관악이 들어갑니다. 초등부에 단소를 두는 대회도 있어요(대구국악제).</li>\n<li>기악 경연은 보통 산조 또는 정악 1곡, 시간 제한(5~10분)이 있어요. 접수 전 카드의 공식 사이트에서 그해 요강을 꼭 확인하세요.</li>\n</ul></div>"
};
  var CAT = 'all';
  var HOST = null;

  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }

  var CATS = [['all', '전체'], ['kr', '국내'], ['student', '학생·청소년'], ['adult', '일반·동호인']];

  var STLBL = { '확정': '', '예정': '', '공고 전': 'w' };

  function pass(it) {
    if (CAT === 'all') return true;
    if (CAT === 'student') return !!it.student;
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
      title: '🏆 국악 대회 일정',
      intro: chipHtml() + '기준일 ' + DATA.updated + ' · 2026년 공식 공고로 확인한 일정입니다. 장을 누르면 하나씩 넘겨 볼 수 있어요.',
      items: items,
      search: true,
      searchHint: '대회 이름·지역·부문으로 찾기',
      meta: '전체 ' + items.length + '장 · ' + (CAT === 'all' ? '국내 국악 대회' : CATS.filter(function (c) { return c[0] === CAT; })[0][1]) + '만 보기',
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
