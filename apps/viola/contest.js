/* =====================================================================
   🏆 대회·콩쿠르 일정 — 비올라 홈티처 1.0.0
   · 기준일 2026-12-16, 공식 공고로 확인한 날짜만 적었습니다.
   · 목차 → 한 장씩 보기 규칙은 앱의 Pager(pager.js)를 그대로 씁니다.
   · 분류 칩: 전체 / 국내 / 해외 / 동호인·성인
   ===================================================================== */
(function () {
  'use strict';

  var DATA = {
 "updated": "2026-12-20",
 "instrument": "비올라",
 "items": [
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "프림로즈 국제 비올라 콩쿠르 2027 (Primrose International Viola Competition)",
   "host": "American Viola Society · Colburn School · 미국 로스앤젤레스",
   "when": "2027년 10월 28일 ~ 10월 31일 (쿼터파이널 10/28 · 세미파이널 10/30 · 결선 10/31)",
   "place": "미국 로스앤젤레스 Colburn School (Thayer Hall · Zipper Hall)",
   "who": "2027년 10월 31일 기준 만 30세 이하 · 국적 무관 · American Viola Society 정회원 · 참가비 $150",
   "entry": "접수 2026년 12월 1일 열림 ~ 2027년 3월 1일 (온라인 영상 예선)",
   "url": "https://www.primrosecompetition.org/primrose-2027/",
   "urlLabel": "primrosecompetition.org",
   "note": "가장 오래된 국제 비올라 콩쿠르입니다. 2027년에는 성지홍(Sungji Hong) 위촉 신곡과 힌데미트 <백조잡이> 전 악장이 과제입니다."
  },
  {
   "c": "intl",
   "adult": 0,
   "st": "확정",
   "n": "테네리페 국제 비올라 콩쿠르 2027 (Tenerife International Viola Competition)",
   "host": "Tenerife Viola Masterclass · Auditorio de Tenerife · 스페인 산타크루스데테네리페",
   "when": "2027년 9월 20일 ~ 9월 22일 (제51회 세계 비올라 콩그레스 기간)",
   "place": "스페인 테네리페 Auditorio de Tenerife 체임버홀",
   "who": "2027년 5월 1일 기준 만 30세 이하 · 국적 무관",
   "entry": "접수 마감 2027년 5월 1일 23:59 (카나리아 시간) · 참가비 €50 · 비공개 YouTube 영상 예선",
   "url": "https://www.tenerifeviolamasterclass.com/tenerife-international-viola-competition-2027",
   "urlLabel": "tenerifeviolamasterclass.com",
   "note": "예선 결과는 2027년 6월 1일 통보, 1차 라운드는 9월 20일, 결선은 9월 22일입니다. 영상은 커트 없이 원테이크로 촬영해야 합니다."
  },
  {
   "c": "kr",
   "adult": 1,
   "st": "확정",
   "n": "2027 음악교육신문사 콩쿠르 (현악·비올라 부문)",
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
   "n": "음악춘추 콩쿠르 (비올라 부문)",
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
   "st": "예정",
   "n": "통영국제음악콩쿠르 (ISANGYUN Competition) — 부문 공고 확인",
   "host": "통영국제음악재단 (TIMF)",
   "when": "해마다 부문이 다릅니다 — 2027년 부문·일정은 공식 공고 확인",
   "place": "경남 통영시 통영국제음악당",
   "who": "부문별 공고 확인",
   "entry": "접수 일정은 공식 사이트 공고 확인",
   "url": "http://www.isangyuncompetition.org/",
   "urlLabel": "isangyuncompetition.org",
   "note": "비올라 부문이 열리는 해도 있으니 공식 사이트의 연도별 부문을 확인하세요."
  }
 ]
};
  var NOTE = {
 "t": "이 일정을 읽는 법 · 확인처",
 "h": "<div class=\"card\"><h3>이 일정을 읽는 법</h3><ul class=\"mute small\"><li>기준일은 <b>2026년 12월 20일</b>입니다. 그날까지 공식 공고가 나온 대회는 날짜를 그대로 적었고(배지 <b>확정</b>), 아직 2027년 공고가 없는 대회·집계 사이트만 확인한 대회는 <b>예정</b>·<b>공고 전</b>으로 적었습니다.</li><li>확인되지 않은 날짜는 넣지 않았습니다. 접수 전에는 반드시 카드의 공식 사이트에서 그해 요강을 확인하세요.</li><li>대부분의 국제·국내 콩쿠르는 <b>만 30세 이하</b>입니다. 나이 제한과 참가비는 카드의 '참가 대상'·'접수' 항목을 먼저 보세요.</li><li>응모·접수는 대회마다 참가비와 반주자 규정이 다릅니다. 접수 마감일을 꼭 확인하고, 마감 전에 지원하세요.</li></ul><p class=\"mute small\" style=\"margin-top:8px\">비올라 전문 국제 콩쿠르는 프림로즈(미국 로스앤젤레스)와 테네리페(스페인)가 대표적입니다. 국내는 음악교육신문사 콩쿠르에 현악(비올라) 부문이 있습니다.</p></div>"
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
