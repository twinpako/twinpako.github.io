/* =====================================================================
   🏆 대회·콩쿠르 일정 — 첼로 홈티처 1.0.0
   · 기준일 2026-12-16, 공식 공고로 확인한 날짜만 적었습니다.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 해외 / 동호인·성인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-20",
 "instrument": "첼로",
 "items": [
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "다비드 게링가스 국제 첼로 콩쿠르 2027 (International Klaipėda David Geringas Cello Competition)",
   "host": "Klaipėda Concert Hall · 리투아니아 클라이페다",
   "when": "2027년 5월 3일 ~ 5월 9일",
   "place": "리투아니아 클라이페다",
   "who": "주니어 A(10세 이하)·B(14세 이하)·C(18세 이하) / 프로페셔널 D(2027년 5월 3일 기준 만 30세 이하) · 국적 무관",
   "entry": "접수 마감 2027년 3월 31일 (artistdb.eu) · 참가비 주니어 €60~90 / 프로페셔널 €120",
   "url": "https://koncertusale.lt/",
   "urlLabel": "koncertusale.lt",
   "note": "심사위원장은 다비드 게링가스 교수입니다. 2년마다 열리며 주니어부와 프로페셔널부로 나뉩니다."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "에마누엘 포이어만 국제 첼로 콩쿠르 2027 (Emanuel Feuermann International Cello Competition)",
   "host": "Universität der Künste Berlin (UdK 베를린) · 독일 베를린",
   "when": "2027년 (영상 예선 후 본선 — 세부 일정은 공고 확인)",
   "place": "독일 베를린",
   "who": "2027년 9월 30일 이후 출생(만 29세 이하)",
   "entry": "온라인 신청 2027년 3월 1일 열림 ~ 2027년 4월 30일 23:59 · 참가비 €30 · 영상 예선",
   "url": "https://www.udk-berlin.de/universitaet/fakultaet-musik/veranstaltungen-und-projekte/wettbewerbe-fakultaet-musik/bundesweite-internationale-wettbewerbe/emanuel-feuermann-festival-berlin/emanuel-feuermann-international-cello-competition/ausschreibung/",
   "urlLabel": "udk-berlin.de",
   "note": "영상은 신청 시점 기준 6개월 이내에 촬영해야 하며, 곡목·시간 규정은 공고를 확인하세요."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "국제 K. 다비도프 첼로 콩쿠르 2027 (제12회)",
   "host": "Kuldīga District Municipality · Jāzeps Vītols Latvian Academy of Music · 라트비아 쿨디가",
   "when": "2027년 3월 7일 ~ 3월 13일",
   "place": "라트비아 쿨디가",
   "who": "젊은 첼리스트 — 연령·자격은 공고 확인",
   "entry": "접수 마감 2027년 1월 11일",
   "url": "https://www.kuldigacello.com/",
   "urlLabel": "kuldigacello.com",
   "note": "작곡가 카를 다비도프의 고향 쿨디가에서 열립니다. 입상자는 마스터클래스에 참여합니다."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "덴마크 국제 첼로 콩쿠르 2027 (Danish International Cello Competition)",
   "host": "Danish International Cello Competition · 덴마크",
   "when": "2027년 6월 26일 ~ 7월 3일",
   "place": "덴마크",
   "who": "2027년 6월 27일 기준 만 30세 이하 · 국적 무관",
   "entry": "접수 마감 2026년 10월 25일 (마감됨) · 참가비 DKK 750",
   "url": "https://www.dicc.dk/dicc-2027/application-process",
   "urlLabel": "dicc.dk",
   "note": "2027년 접수는 이미 마감되었습니다. 다음 대회는 2030년이며 2029년에 접수가 시작됩니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "확정",
   "n": "2027 음악교육신문사 콩쿠르 (현악·첼로 부문)",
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
   "adult": 1,
   "st": "예정",
   "n": "음악춘추 콩쿠르 (첼로 부문)",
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
 "h": "<div class=\"card\"><h3>이 일정을 읽는 법</h3><ul class=\"mute small\"><li>기준일은 <b>2026년 12월 20일</b>입니다. 그날까지 공식 공고가 나온 대회는 날짜를 그대로 적었고(배지 <b>확정</b>), 아직 2027년 공고가 없는 대회·집계 사이트만 확인한 대회는 <b>예정</b>·<b>공고 전</b>으로 적었습니다.</li><li>확인되지 않은 날짜는 넣지 않았습니다. 접수 전에는 반드시 카드의 공식 사이트에서 그해 요강을 확인하세요.</li><li>대부분의 국제·국내 콩쿠르는 <b>만 30세 이하</b>입니다. 나이 제한과 참가비는 카드의 '참가 대상'·'접수' 항목을 먼저 보세요.</li><li>응모·접수는 대회마다 참가비와 반주자 규정이 다릅니다. 접수 마감일을 꼭 확인하고, 마감 전에 지원하세요.</li></ul><p class=\"mute small\" style=\"margin-top:8px\">첼로는 2027년 상반기에 게링가스(리투아니아)·다비도프(라트비아)·포이어만(독일 베를린) 콩쿠르가 이어집니다. 다비도프는 2027년 1월 11일 마감으로 가장 빠릅니다.</p></div>"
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
