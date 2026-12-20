/* =====================================================================
   한 장씩 보기(장 넘김) 공용 모듈 — 플루트·색소폰 홈티처 1.0.7 / 1.0.4
   · 탭에 들어가면 먼저 **목차**(전체 장 목록)가 나오고,
   · 장을 누르면 그 장 하나만 보이며 ◀ / N / M / ▶ 로 넘긴다.
   · 목차 로 목록으로 돌아가고, 전체 로 모든 장을 이어 볼 수 있다.
   사용:
     Pager.mount(hostEl, 'lv1', {
       title: '기본기', intro: '설명(HTML 허용)',
       items: [{ t:'제목', s:'부제', h:'본문 HTML', badge:'', k:'검색어' }],
       search: true, searchHint: '용어 찾기',
       meta: '전체 6장',          // 목차 위 안내 문구
       extra: '페이지 밖에 늘 붙어 있을 HTML',
       after: function (host) {}  // 내부 버튼 연결 (매번 다시 호출됨)
     });
   ===================================================================== */
(function () {
  'use strict';

  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }

  var ST = {};      /* key → { i, view } */
  var OPTS = {};    /* key → opts */
  var HOSTS = {};   /* key → host element */

  function st(key) {
    if (!ST[key]) ST[key] = { i: 0, view: 'toc' };
    return ST[key];
  }

  function headTop() {
    var h = document.querySelector('header.top');
    return h ? Math.max(0, h.offsetHeight - 4) : 0;
  }

  function scrollToHost(host) {
    try {
      var y = host.getBoundingClientRect().top + (window.pageYOffset || 0) - headTop() - 6;
      window.scrollTo(0, y < 0 ? 0 : y);
    } catch (e) { window.scrollTo(0, 0); }
  }

  /* 슬림 바 — 본문을 가리지 않도록 30px 안쪽의 작은 한 줄 */
  function barHtml(key, s, n, all) {
    if (!n) return '';
    if (all) {
      return '<div class="pgbar">' +
        '<button class="pgb on" data-pg="one">한 장씩</button>' +
        '<button class="pgb" data-pg="toc">목차</button>' +
        '<span class="pgsp"></span><span class="pgcap">전체 ' + n + '장</span></div>';
    }
    return '<div class="pgbar">' +
      '<button class="pgb" data-pg="prev"' + (s.i <= 0 ? ' disabled' : '') + ' aria-label="이전 장">◀</button>' +
      '<button class="pgb num" data-pg="toc" title="목차 열기">' + (s.i + 1) + ' / ' + n + '</button>' +
      '<button class="pgb" data-pg="next"' + (s.i >= n - 1 ? ' disabled' : '') + ' aria-label="다음 장">▶</button>' +
      '<button class="pgb" data-pg="toc">목차</button>' +
      '<span class="pgsp"></span>' +
      '<button class="pgb" data-pg="all">전체</button></div>';
  }

  function lowBar(key, s, n) {
    if (!n) return '';
    return '<div class="pgbar low">' +
      '<button class="pgb" data-pg="prev"' + (s.i <= 0 ? ' disabled' : '') + ' aria-label="이전 장">◀</button>' +
      '<button class="pgb num" data-pg="toc">' + (s.i + 1) + ' / ' + n + '</button>' +
      '<button class="pgb" data-pg="next"' + (s.i >= n - 1 ? ' disabled' : '') + ' aria-label="다음 장">▶</button>' +
      '<span class="pgsp"></span>' +
      '<button class="pgb" data-pg="toc">목차</button></div>';
  }

  function tocHtml(key, o, items, n) {
    var h = '<div class="pgtoc">';
    if (o.search) {
      h += '<input type="search" class="pgq" placeholder="' + E(o.searchHint || '목차에서 찾기') + '">';
    }
    h += '<div class="pgmeta">' + (o.meta || ('전체 ' + n + '장 · 장을 누르면 하나씩 넘겨 볼 수 있어요')) + '</div>';
    if (!n) return h + '<div class="card"><p class="mute">아직 장이 없어요.</p></div></div>';
    h += '<div class="pglist">';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      h += '<button class="pgrow" data-pgi="' + i + '">' +
        '<span class="pgn">' + (i + 1) + '</span>' +
        '<span class="pgtx"><b>' + E(it.t) + '</b>' + (it.s ? '<small>' + E(it.s) + '</small>' : '') + '</span>' +
        (it.badge ? '<span class="badge">' + E(it.badge) + '</span>' : '') +
        '<span class="pgar">›</span></button>';
    }
    return h + '</div>' +
      '<div class="pgfoot"><button class="pgb on" data-pgi="0">1장부터 보기</button></div></div>';
  }

  function draw(key) {
    var host = HOSTS[key], o = OPTS[key];
    if (!host || !o) return;
    var s = st(key), items = o.items || [], n = items.length;
    if (s.i < 0) s.i = 0;
    if (s.i > n - 1) s.i = n - 1;

    var head = '<div class="pgh"><h2>' + E(o.title) + '</h2>' +
      (o.intro ? '<p class="mute">' + o.intro + '</p>' : '') + '</div>';
    var body;

    if (s.view === 'all' && n) {
      body = barHtml(key, s, n, true);
      for (var i = 0; i < n; i++) {
        body += '<div class="pgany" data-pga="' + i + '">' + items[i].h + '</div>';
      }
    } else if (s.view === 'page' && n) {
      body = barHtml(key, s, n, false) + '<div class="pgone">' + items[s.i].h + '</div>' + lowBar(key, s, n);
    } else {
      s.view = 'toc';
      body = tocHtml(key, o, items, n);
    }

    host.innerHTML = head + body + (o.extra || '');
    if (typeof o.after === 'function') {
      try { o.after(host, s); } catch (e) { if (window.console) console.warn('pager after', e); }
    }
    wire(key, host, o, s, n);
  }

  function wire(key, host, o, s, n) {
    var i, els = host.querySelectorAll('[data-pg]');
    for (i = 0; i < els.length; i++) {
      els[i].onclick = function () {
        var a = this.getAttribute('data-pg');
        if (a === 'prev') { if (s.i > 0) { s.i--; s.view = 'page'; draw(key); scrollToHost(host); } }
        else if (a === 'next') { if (s.i < n - 1) { s.i++; s.view = 'page'; draw(key); scrollToHost(host); } }
        else if (a === 'toc') { s.view = 'toc'; draw(key); scrollToHost(host); }
        else if (a === 'all') { s.view = 'all'; draw(key); scrollToHost(host); }
        else if (a === 'one') { s.view = 'page'; draw(key); scrollToHost(host); }
      };
    }
    els = host.querySelectorAll('[data-pgi]');
    for (i = 0; i < els.length; i++) {
      els[i].onclick = function () {
        s.i = +this.getAttribute('data-pgi');
        s.view = 'page';
        draw(key);
        scrollToHost(host);
      };
    }
    var q = host.querySelector('.pgq');
    if (q) {
      q.oninput = function () {
        var v = this.value.trim().toLowerCase();
        var rows = host.querySelectorAll('.pgrow');
        for (var r = 0; r < rows.length; r++) {
          var it = o.items[+rows[r].getAttribute('data-pgi')] || {};
          var txt = String((it.t || '') + ' ' + (it.s || '') + ' ' + (it.k || '')).toLowerCase();
          rows[r].style.display = (!v || txt.indexOf(v) >= 0) ? '' : 'none';
        }
      };
    }
    /* 좌우로 밀어 넘기기 (악보·표처럼 가로로 스크롤하는 곳은 건드리지 않는다) */
    if (o.swipe !== false && n > 1 && !host.__pgswipe) {
      host.__pgswipe = 1;
      var sx = 0, sy = 0, ok = false;
      host.addEventListener('touchstart', function (e) {
        ok = false;
        if (s.view !== 'page' || e.touches.length !== 1) return;
        var t = e.target;
        while (t && t !== host) {
          if (t.classList && (t.classList.contains('scorewrap') || t.classList.contains('zoomwrap') ||
              t.classList.contains('imgview'))) return;
          if (t.getAttribute && t.getAttribute('data-noswipe') !== null) return;
          if (t.tagName === 'TABLE' || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
          t = t.parentNode;
        }
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; ok = true;
      }, { passive: true });
      host.addEventListener('touchend', function (e) {
        if (!ok) return;
        ok = false;
        var t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        var dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
        if (dx < 0 && s.i < n - 1) { s.i++; s.view = 'page'; draw(key); scrollToHost(host); }
        else if (dx > 0 && s.i > 0) { s.i--; s.view = 'page'; draw(key); scrollToHost(host); }
      }, { passive: true });
    }
    /* 키보드 좌우 (데스크톱·태블릿 키보드) */
    if (!window.__pgkeys) {
      window.__pgkeys = 1;
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        var tg = e.target && e.target.tagName;
        if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
        for (var k in ST) {
          if (ST[k].view !== 'page') continue;
          var hh = HOSTS[k];
          if (!hh || !hh.offsetParent) continue;   /* 화면에 보이는 페이저만 */
          var cnt = (OPTS[k].items || []).length;
          if (e.key === 'ArrowRight' && ST[k].i < cnt - 1) { ST[k].i++; draw(k); scrollToHost(hh); }
          else if (e.key === 'ArrowLeft' && ST[k].i > 0) { ST[k].i--; draw(k); scrollToHost(hh); }
          return;
        }
      });
    }
  }

  window.Pager = {
    mount: function (host, key, opts) {
      if (!host) return;
      HOSTS[key] = host;
      OPTS[key] = opts || {};
      if (!OPTS[key].items) OPTS[key].items = [];
      if (OPTS[key].start === 'page' && !ST[key]) ST[key] = { i: 0, view: 'page' };
      draw(key);
    },
    /* 특정 장으로 바로 열기 */
    open: function (key, i) {
      if (!ST[key]) return;
      ST[key].i = i || 0;
      ST[key].view = 'page';
      if (HOSTS[key]) { draw(key); scrollToHost(HOSTS[key]); }
    },
    /* 1.1.10 — 상세(한 장 보기·전체 보기)를 닫고 목차(메뉴 목록)로 돌아간다.
       상단 탭을 누를 때마다(이미 활성화된 탭을 다시 눌러도) 이 함수로 목차를 펼친다. */
    toc: function (key, opts) {
      if (!OPTS[key] && !HOSTS[key]) return false;
      if (!ST[key]) ST[key] = { i: 0, view: 'toc' };
      ST[key].view = 'toc';
      if (HOSTS[key]) {
        draw(key);
        if (!(opts && opts.noScroll)) scrollToHost(HOSTS[key]);
      }
      return true;
    },
    state: function (key) { return st(key); },
    reset: function () { ST = {}; }
  };
})();
