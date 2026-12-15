/* 한글맞춤법·표준어사전 — 오프라인 사전 엔진
 *
 * 미니앱(Flask)이 /api/* 로 돌려주던 응답을 화면 안에서 그대로 다시 만든다.
 * 데이터는 assets/data/*.json (국립국어원 어문규정 자료에서 뽑은 spell_dict.db 를
 *  build 시점에 내보낸 것)이고, 서버·인터넷 없이 동작한다.
 *
 *   window.HSP.api('load')            머리말 수치·헷갈리는 말·오늘의 표제어
 *   window.HSP.api('search?q=며칠')    검색(정확 > 앞부분 > 포함, 오타 제안 포함)
 *   window.HSP.api('suggest?q=며칠')   비슷한 표제어만
 *   window.HSP.api('entry/6514')       항목 본문(예문·해설·관련 규정·관련어)
 *   window.HSP.api('rules')            규정 목록
 *   window.HSP.api('rule/166?offset=0') 규정별 항목
 */
(function () {
  'use strict';

  var DATA = 'data/';
  var db = { meta: null, entries: null, rules: null, notes: null, search: null, blocks: null };
  var pending = {};
  var idx = null;              /* entries·rules 로 만든 찾아보기 표 */
  var coreReady = null;        /* entries + search + rules + notes */

  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  var JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  var JONG = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅃㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  var JAMO = {};
  (function () {
    for (var i = 0; i < CHO.length; i++) JAMO[0x1100 + i] = CHO.charAt(i);
    for (var j = 0; j < JUNG.length; j++) JAMO[0x1161 + j] = JUNG.charAt(j);
    for (var k = 0; k < JONG.length; k++) JAMO[0x11A8 + k] = JONG.charAt(k);
  })();

  /* ── 데이터 불러오기 ──────────────────────────────────────── */
  function load(name) {
    if (db[name]) return Promise.resolve(db[name]);
    if (pending[name]) return pending[name];
    pending[name] = fetch(DATA + name + '.json', { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error(name + ' ' + r.status);
        return r.json();
      })
      .then(function (v) { db[name] = v; return v; })
      .catch(function (e) { delete pending[name]; throw e; });
    return pending[name];
  }

  function ensureCore() {
    if (coreReady) return coreReady;
    coreReady = Promise.all([load('entries'), load('search'), load('rules'), load('notes')])
      .then(function () { buildIndex(); return true; });
    return coreReady;
  }

  function ensureBlocks() {
    return ensureCore().then(function () { return load('blocks'); });
  }

  function ensureMeta() {
    return load('meta');
  }

  /* ── 찾아보기 표 ─────────────────────────────────────────── */
  function pushTo(map, key, val) {
    var a = map.get(key);
    if (a) a.push(val); else map.set(key, [val]);
  }

  function byHeadLen(a, b) {
    var E = db.entries, la = E[a][0].length, lb = E[b][0].length;
    return (la - lb) || (a - b);
  }

  function buildIndex() {
    if (idx) return idx;
    var E = db.entries, R = db.rules;
    var byHead = new Map(), byRule = new Map(), byArt = new Map();
    var ruleById = new Map(), notes = db.notes || [];
    for (var r = 0; r < R.length; r++) ruleById.set(R[r][0], R[r]);
    for (var id = 0; id < E.length; id++) {
      var e = E[id];
      if (!e) continue;
      pushTo(byHead, e[0], id);
      var rid = e[3];
      if (rid !== null && rid !== undefined && rid >= 0) pushTo(byRule, rid, id);
    }
    byHead.forEach(function (arr) { arr.sort(function (a, b) { return a - b; }); });
    byRule.forEach(function (arr, rid) {
      arr.sort(byHeadLen);
      var rule = ruleById.get(rid);
      if (rule && rule[3]) {
        var list = byArt.get(rule[3]);
        if (!list) byArt.set(rule[3], arr.slice());
        else byArt.set(rule[3], list.concat(arr));
      }
    });
    byArt.forEach(function (arr) { arr.sort(byHeadLen); });
    idx = { byHead: byHead, byRule: byRule, byArt: byArt, ruleById: ruleById, notes: notes };
    return idx;
  }

  /* ── 정규화·자모 ─────────────────────────────────────────── */
  function norm(s) {
    var out = '', i, ch, c;
    s = String(s == null ? '' : s);
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      ch = JAMO[c];
      out += ch ? ch : s.charAt(i);
    }
    out = out.normalize('NFKC').toLowerCase();
    out = out.replace(/[\s\u00a0·・,.'"`‘’“”?!]/g, '');
    return out.replace(/-/g, '');
  }

  function jamo(s) {
    var out = '', i, o, n;
    for (i = 0; i < s.length; i++) {
      o = s.charCodeAt(i);
      if (o >= 0xAC00 && o <= 0xD7A3) {
        n = o - 0xAC00;
        out += String.fromCharCode(0x1100 + Math.floor(n / 588));
        out += String.fromCharCode(0x1161 + Math.floor((n % 588) / 28));
        out += String.fromCharCode(0x11A7 + (n % 28));
      } else {
        out += s.charAt(i);
      }
    }
    return out;
  }

  /* ── difflib.SequenceMatcher / get_close_matches 옮김 ──────
   *  파이썬은 비교 대상(검색어) 쪽 표(b2j)를 한 번만 만들어 두고 후보를 하나씩
   *  set_seq1 로 넣어 본다. 여기서도 같은 순서로 계산해야 점수가 같아진다. */
  function matcherOf(b) {
    var pos = new Map(), counts = new Map(), i;
    for (i = 0; i < b.length; i++) {
      var ch = b.charAt(i), arr = pos.get(ch);
      if (arr) arr.push(i); else pos.set(ch, [i]);
      counts.set(ch, (counts.get(ch) || 0) + 1);
    }
    return { b: b, pos: pos, counts: counts };
  }

  function ratioOf(a, mt) {
    var b = mt.b;
    if (!a.length || !b.length) return 0;
    var la = a.length, lb = b.length, total = la + lb;
    if (a === b) return 1;
    var pos = mt.pos, i;
    var blocks = [];
    var queue = [[0, la, 0, lb]];
    while (queue.length) {
      var q = queue.pop(), alo = q[0], ahi = q[1], blo = q[2], bhi = q[3];
      var besti = alo, bestj = blo, bestsize = 0;
      var j2len = new Map();
      for (i = alo; i < ahi; i++) {
        var newj2len = new Map();
        var js = pos.get(a.charAt(i));
        if (js) {
          for (var t = 0; t < js.length; t++) {
            var j = js[t];
            if (j < blo) continue;
            if (j >= bhi) break;
            var k = (j2len.get(j - 1) || 0) + 1;
            newj2len.set(j, k);
            if (k > bestsize) { besti = i - k + 1; bestj = j - k + 1; bestsize = k; }
          }
        }
        j2len = newj2len;
      }
      if (bestsize) {
        blocks.push([besti, bestj, bestsize]);
        if (alo < besti && blo < bestj) queue.push([alo, besti, blo, bestj]);
        if (besti + bestsize < ahi && bestj + bestsize < bhi) {
          queue.push([besti + bestsize, ahi, bestj + bestsize, bhi]);
        }
      }
    }
    var m = 0;
    for (i = 0; i < blocks.length; i++) m += blocks[i][2];
    return 2.0 * m / total;
  }

  function quickRatio(a, mt) {
    var la = a.length, lb = mt.b.length, total = la + lb;
    if (!total) return 1;
    var counts = new Map(), i, ch, c;
    mt.counts.forEach(function (v, k) { counts.set(k, v); });
    var matches = 0;
    for (i = 0; i < la; i++) {
      ch = a.charAt(i);
      c = counts.get(ch);
      if (c) { matches++; counts.set(ch, c - 1); }
    }
    return 2.0 * matches / total;
  }

  /** 자모로 풀어 비교해 비슷한 표제어를 고른다(오타·발음나는 대로 적은 말). */
  function closeHeads(q, heads) {
    var cutoff = 0.62, n = 10;
    var jq = jamo(q);
    var table = new Map(), order = [];
    for (var i = 0; i < heads.length; i++) {
      var jh = jamo(heads[i]);
      if (!table.has(jh)) { table.set(jh, heads[i]); order.push(jh); }
    }
    var mt = matcherOf(jq);
    var hits = [];
    for (var k = 0; k < order.length; k++) {
      var cand = order[k];
      var la = cand.length, lb = jq.length, total = la + lb;
      if (!total) continue;
      if (2.0 * Math.min(la, lb) / total < cutoff) continue;      /* real_quick_ratio */
      if (quickRatio(cand, mt) < cutoff) continue;                /* quick_ratio */
      var rr = ratioOf(cand, mt);
      if (rr >= cutoff) hits.push([rr, cand]);
    }
    hits.sort(function (a, b) {
      return (b[0] - a[0]) || (a[1] < b[1] ? 1 : (a[1] > b[1] ? -1 : 0));
    });
    hits = hits.slice(0, n);
    var scored = [];
    for (var h = 0; h < hits.length; h++) {
      var head = table.get(hits[h][1]);
      var ratio = ratioOf(jq, matcherOf(hits[h][1]));
      if (head.charAt(0) === q.charAt(0)) ratio += 0.06;
      scored.push([ratio, head]);
    }
    scored.sort(function (a, b) {
      return (b[0] - a[0]) || (a[1] < b[1] ? 1 : (a[1] > b[1] ? -1 : 0));
    });
    return scored.slice(0, 5).map(function (x) { return x[1]; });
  }

  /* ── 항목 표현 ───────────────────────────────────────────── */
  function shortRule(txt, cat) {
    var s = String(txt || '');
    if (cat && s.indexOf(cat) === 0) s = s.slice(cat.length).trim();
    var t = s.replace(/제\s+(\d)/g, '제$1').trim();
    return t || txt;
  }

  function item(eid, pri) {
    var e = db.entries[eid], I = idx || buildIndex();
    var rule = (e[3] !== null && e[3] !== undefined && e[3] >= 0) ? I.ruleById.get(e[3]) : null;
    var note = (e[4] !== null && e[4] !== undefined && e[4] >= 0) ? (I.notes[e[4]] || '') : '';
    return {
      id: eid, head: e[0], ok: e[1] || [], bad: e[2] || [],
      rule: rule ? rule[1] : '', cat: rule ? rule[2] : '', art: rule ? rule[3] : '',
      note: note || '', pri: pri || 0
    };
  }

  function cmpCand(a, b) {
    return (a.rank - b.rank) || (a.pri - b.pri) || (a.tlen - b.tlen) || (a.eid - b.eid);
  }

  /* ── /api/search ─────────────────────────────────────────── */
  function doSearch(qRaw) {
    var q = String(qRaw == null ? '' : qRaw).trim();
    var empty = { q: q, n: 0, total: 0, items: [], suggest: [], rule: null };
    if (!q) return empty;
    var nq = norm(q);
    if (!nq) return empty;
    var I = idx, E = db.entries, S = db.search, limit = 40, i;

    /* 1) '제57항' 처럼 규정 번호를 적으면 그 규정 항목들 */
    var m = /^제?(\d{1,3})항$/.exec(nq);
    if (m) {
      var art = '제' + m[1] + '항';
      var ids = I.byArt.get(art) || [];
      var list = [];
      for (i = 0; i < ids.length && list.length < limit; i++) list.push(item(ids[i], 0));
      return { q: q, n: list.length, total: list.length, items: list, suggest: [], rule: art };
    }

    /* 2) 표제어·관련어 검색: 일치 > 앞부분 > 포함 */
    var norms = S.norm, seids = S.eid, spris = S.pri, sterms = S.term;
    var cand = [], total = 0, seenTotal = new Set();
    for (i = 0; i < norms.length; i++) {
      var n = norms[i], pos = n.indexOf(nq);
      if (pos < 0) continue;
      if (spris[i] < 2 && !seenTotal.has(seids[i])) { seenTotal.add(seids[i]); total++; }
      cand.push({
        i: i, rank: n.length === nq.length ? 0 : (pos === 0 ? 1 : 2),
        pri: spris[i], tlen: sterms[i].length, eid: seids[i]
      });
    }
    cand.sort(cmpCand);
    if (cand.length > 400) cand.length = 400;

    var grouped = new Map(), body = [];
    for (i = 0; i < cand.length; i++) {
      var c = cand[i];
      if (c.pri === 2) { if (c.rank < 2) body.push(c); continue; }
      var prev = grouped.get(c.eid);
      if (!prev || cmpCand(c, prev) < 0) grouped.set(c.eid, c);
    }
    var ordered = [];
    grouped.forEach(function (v) { ordered.push(v); });
    ordered.sort(cmpCand);

    var items = [], byhead = new Map();
    for (i = 0; i < ordered.length; i++) {
      if (items.length >= limit) break;
      var row = ordered[i], eid = row.eid, head = E[eid][0];
      var dup = byhead.get(head);
      if (dup) { dup.dups += 1; continue; }
      var it = item(eid, row.pri);
      it.dups = 0;
      byhead.set(head, it);
      items.push(it);
    }

    /* 표제어·관련어에서 못 찾았을 때만 해설 본문에 인용된 표기를 보여 준다 */
    if (!items.length) {
      var seenB = new Set();
      for (i = 0; i < body.length; i++) {
        var b = body[i];
        if (seenB.has(b.eid)) continue;
        seenB.add(b.eid);
        var itb = item(b.eid, 2);
        itb.dups = 0;
        itb.body = true;
        items.push(itb);
        if (items.length >= 12) break;
      }
      if (total < items.length) total = items.length;
    }

    var suggest = [];
    if (!items.length) suggest = suggestFor(q);
    return { q: q, n: items.length, total: total, items: items, suggest: suggest, rule: null };
  }

  function suggestFor(q) {
    var I = idx, heads = [];
    I.byHead.forEach(function (ids, head) { heads.push(head); });
    heads.sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
    var out = [];
    closeHeads(q, heads).forEach(function (h) {
      var ids = I.byHead.get(h);
      if (ids && ids.length) out.push(item(ids[0], 0));
    });
    return out;
  }

  /* ── /api/entry/<id> ─────────────────────────────────────── */
  function doEntry(eid) {
    var E = db.entries, e = E[eid];
    if (!e) return null;
    var I = idx, B = db.blocks || [], S = db.search;
    var data = item(eid, 0);
    var eids = e[5] || [], pids = e[6] || [], i;

    data.examples = [];
    for (i = 0; i < eids.length; i++) if (B[eids[i]]) data.examples.push(B[eids[i]]);
    data.explain = [];
    for (i = 0; i < pids.length; i++) if (B[pids[i]]) data.explain.push(B[pids[i]]);

    data.rule = null;
    if (e[3] !== null && e[3] !== undefined && e[3] >= 0) {
      var r = I.ruleById.get(e[3]);
      if (r) {
        data.rule = { id: r[0], txt: r[1], cat: r[2], art: r[3], short: shortRule(r[1], r[2]) };
      }
    }

    /* 관련어(이 표제어로 모이는 다른 표기) */
    var rel = [];
    for (i = 0; i < S.eid.length; i++) {
      if (S.eid[i] !== eid || S.pri[i] !== 1) continue;
      var term = S.term[i];
      if (term !== e[0]) rel.push(term);
    }
    rel.sort(function (a, b) { return (a.length - b.length) || (a < b ? -1 : (a > b ? 1 : 0)); });
    data.related = rel.slice(0, 14);

    /* 같은 표제어의 다른 항목 */
    var ids = I.byHead.get(e[0]) || [], dups = [];
    for (i = 0; i < ids.length; i++) {
      if (ids[i] === eid) continue;
      var er = E[ids[i]], rr = (er[3] >= 0) ? I.ruleById.get(er[3]) : null;
      dups.push({ id: ids[i], art: (rr && rr[3]) ? rr[3] : '' });
    }
    data.dups = dups;

    /* 같은 규정의 다른 말 */
    var same = [];
    if (e[3] !== null && e[3] !== undefined && e[3] >= 0) {
      var sids = I.byRule.get(e[3]) || [];
      for (i = 0; i < sids.length && same.length < 8; i++) {
        if (sids[i] === eid) continue;
        same.push({ id: sids[i], head: E[sids[i]][0] });
      }
    }
    data.same_rule = same;
    return data;
  }

  /* ── /api/rules · /api/rule/<id> ─────────────────────────── */
  function doRules() {
    var R = db.rules.slice().sort(function (a, b) { return a[1] < b[1] ? -1 : (a[1] > b[1] ? 1 : 0); });
    var groups = new Map(), order = [];
    for (var i = 0; i < R.length; i++) {
      var r = R[i], cat = r[2];
      var arr = groups.get(cat);
      if (!arr) { arr = []; groups.set(cat, arr); order.push(cat); }
      arr.push({ id: r[0], txt: r[1], short: shortRule(r[1], r[2]), art: r[3], n: r[4] });
    }
    var out = order.map(function (cat) { return { cat: cat, items: groups.get(cat) }; });
    out.sort(function (a, b) { return sum(b) - sum(a); });
    return { groups: out };
    function sum(g) { var s = 0; for (var i = 0; i < g.items.length; i++) s += (g.items[i].n || 0); return s; }
  }

  function doRule(rid, offset) {
    var r = (idx || buildIndex()).ruleById.get(rid);
    if (!r) return null;
    var ids = (idx.byRule.get(rid) || []).slice(offset, offset + 120);
    var items = ids.map(function (id) { return item(id, 0); });
    return {
      id: r[0], txt: r[1], cat: r[2], art: r[3], n: r[4],
      short: shortRule(r[1], r[2]), offset: offset, items: items
    };
  }

  /* ── 오늘의 표제어 (날짜로 고정) ─────────────────────────── */
  function pickToday(meta) {
    var pool = meta.pool || [];
    if (!pool.length) return null;
    var now = new Date();
    var days = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    var ordinal = days + 719163;                 /* 1970-01-01 = 719163 (파이썬 date.toordinal) */
    var it = pool[((ordinal % pool.length) + pool.length) % pool.length];
    var copy = {};
    for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k) && k !== 'w') copy[k] = it[k];
    return copy;
  }

  /* ── 바깥에서 부르는 주소 ────────────────────────────────── */
  function parseQuery(s) {
    var out = {};
    if (!s) return out;
    s.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); }
      catch (e) { out[k] = v; }
    });
    return out;
  }

  function api(path) {
    var parts = String(path || '').split('?');
    var route = parts[0].replace(/^\/+/, '').replace(/^api\//, '');
    var qs = parseQuery(parts[1] || '');

    if (route === 'load') {
      return ensureMeta().then(function (meta) {
        return {
          head: meta.head, syn: meta.syn, uniq: meta.uniq, rules: meta.rules,
          chips: meta.chips || [], today: pickToday(meta)
        };
      });
    }
    if (route === 'search') {
      return ensureCore().then(function () { return doSearch(qs.q || ''); });
    }
    if (route === 'suggest') {
      return ensureCore().then(function () {
        var q = String(qs.q || '').trim();
        return { items: q ? suggestFor(q) : [] };
      });
    }
    if (route.indexOf('entry/') === 0) {
      return ensureBlocks().then(function () {
        var d = doEntry(parseInt(route.slice(6), 10));
        if (!d) { var err = new Error('not_found'); err.code = 404; throw err; }
        return d;
      });
    }
    if (route === 'rules') {
      return ensureCore().then(function () { return doRules(); });
    }
    if (route.indexOf('rule/') === 0) {
      return ensureCore().then(function () {
        var d = doRule(parseInt(route.slice(5), 10), parseInt(qs.offset || '0', 10) || 0);
        if (!d) { var err = new Error('not_found'); err.code = 404; throw err; }
        return d;
      });
    }
    return Promise.reject(new Error('unknown route: ' + route));
  }

  window.HSP = {
    api: api,
    norm: norm,
    jamo: jamo,
    closeHeads: closeHeads,
    /** 첫 화면이 뜬 뒤 미리 받아 두기 — 첫 검색이 기다리지 않게 */
    prefetch: function () {
      ensureCore().then(function () { return load('blocks'); }).catch(function () {});
    },
    /** 화면 검사용 — 데이터가 어디까지 올라왔는지 */
    state: function () {
      return {
        meta: !!db.meta, entries: !!db.entries, search: !!db.search,
        rules: !!db.rules, blocks: !!db.blocks, indexed: !!idx
      };
    }
  };
})();
