/* 스페인어 사전 — 오프라인 사전 엔진
 *
 * 미니앱(Flask)이 /api/* 로 돌려주던 응답을 화면 안에서 그대로 다시 만든다.
 *   window.SDP.api('load')                       수록 수·회화 298·시작 단어·주제
 *   window.SDP.api('search', {q,mode,limit})     스페인어/한국어 검색
 *   window.SDP.api('translate', {q,dir})         구글 번역(인터넷이 있을 때만)
 *
 * 사전 표제어 2,694·역검색 4,175는 assets/data/*.json 에 들어 있어
 * 인터넷 없이도 열린다. 인터넷을 쓰는 것은 번역 한 가지뿐이다.
 */
(function () {
  'use strict';

  var DIR = 'data/';
  var cache = {};
  var idx = null;                  /* entries·koindex 로 만든 찾아보기 표 */

  function get(name) {
    if (cache[name]) return Promise.resolve(cache[name]);
    return fetch(DIR + name + '.json', { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error(name + ' ' + r.status);
        return r.json();
      })
      .then(function (v) { cache[name] = v; return v; });
  }

  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/\s+/g, ' ').trim();
  }

  /* 표제어 한 줄(배열) → 화면이 쓰는 모양 */
  function item(row) {
    if (!row) return null;
    return {
      id: row[0], es: row[1], ko: row[2], pron: row[3], pos: row[4],
      en: row[5], level: row[6], topic: row[7],
      ex: row[8], exko: row[9], conj: row[10]
    };
  }

  function build() {
    if (idx) return Promise.resolve(idx);
    return Promise.all([get('entries'), get('koindex')]).then(function (a) {
      var rows = a[0], ko = a[1], byId = {}, byLow = {}, byFold = [], tokens = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        byId[r[0]] = r;
        if (!byLow[r[1].toLowerCase()]) byLow[r[1].toLowerCase()] = r;
        byFold.push(r);
      }
      byFold.sort(function (x, y) {          /* SQL: ORDER BY length(es), es */
        return (x[1].length - y[1].length) || (x[1] < y[1] ? -1 : (x[1] > y[1] ? 1 : 0));
      });
      for (var k = 0; k < ko.length; k++) tokens.push([ko[k][0], ko[k][1], ko[k][2]]);
      idx = { rows: rows, byId: byId, byLow: byLow, byFold: byFold, ko: tokens };
      return idx;
    });
  }

  /* ── 스페인어 검색: 정확 → 앞부분 → 포함 ─────────────────── */
  function esSearch(q, limit) {
    var ql = q.toLowerCase(), fq = fold(q);
    var out = [], seen = {}, i, r;
    for (i = 0; i < idx.byFold.length && out.length < limit; i++) {
      r = idx.byFold[i];
      if (r[1].toLowerCase() === ql) { out.push(r); seen[r[0]] = 1; }
    }
    for (i = 0; i < idx.byFold.length && out.length < limit; i++) {
      r = idx.byFold[i];
      if (r[11] && r[11].indexOf(fq) === 0 && !seen[r[0]]) { out.push(r); seen[r[0]] = 1; }
    }
    for (i = 0; i < idx.byFold.length && out.length < limit; i++) {
      r = idx.byFold[i];
      if (r[11] && r[11].indexOf(fq) >= 0 && !seen[r[0]]) { out.push(r); seen[r[0]] = 1; }
    }
    return out.slice(0, limit);
  }

  /* ── 한국어 역검색: 뜻 조각 일치 → 앞부분 → 포함 ─────────── */
  function koSearch(q, limit) {
    var order = {}, ids = [], i, t;
    var pats = [0, 1, 2], max = limit * 4;
    for (var p = 0; p < pats.length; p++) {
      var weight = pats[p], hit = 0;
      for (i = 0; i < idx.ko.length && hit < max; i++) {
        t = idx.ko[i][0];
        var ok = weight === 0 ? t === q
          : (weight === 1 ? t.indexOf(q) === 0 : t.indexOf(q) >= 0);
        if (!ok) continue;
        hit++;
        var eid = idx.ko[i][1];
        if (order[eid] === undefined) { order[eid] = weight; ids.push(eid); }
      }
    }
    var rows = [];
    for (i = 0; i < ids.length; i++) if (idx.byId[ids[i]]) rows.push(idx.byId[ids[i]]);
    rows.sort(function (x, y) {
      return (order[x[0]] - order[y[0]]) || (x[1].length - y[1].length);
    });
    return rows.slice(0, limit);
  }

  function search(params) {
    var q = (params && params.q ? String(params.q) : '').trim();
    var mode = (params && params.mode ? String(params.mode) : 'auto').toLowerCase();
    var limit = Math.max(1, Math.min(50, parseInt((params && params.limit) || 30, 10) || 30));
    if (!q) return Promise.resolve({ q: q, mode: mode, items: [], total: 0 });
    if (mode === 'auto') mode = /[가-힣]/.test(q) ? 'ko' : 'es';
    return build().then(function () {
      var rows = mode === 'ko' ? koSearch(q, limit) : esSearch(q, limit);
      var items = rows.map(item);
      return { q: q, mode: mode, items: items, total: items.length };
    });
  }

  /* ── 번역 (인터넷이 있을 때만) ─────────────────────────── */
  function translate(params) {
    var q = String((params && params.q) || '').trim().slice(0, 400);
    if (!q) return Promise.reject(new Error('empty'));
    var d = String((params && params.dir) || 'es-ko').toLowerCase();
    var ko2es = d.indexOf('ko') === 0;
    var sl = ko2es ? 'ko' : 'es', tl = ko2es ? 'es' : 'ko';
    var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t'
      + '&sl=' + sl + '&tl=' + tl + '&q=' + encodeURIComponent(q);
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('translate_unavailable');
      return r.json();
    }).then(function (data) {
      var out = '';
      try {
        for (var i = 0; i < data[0].length; i++) if (data[0][i] && data[0][i][0]) out += data[0][i][0];
      } catch (e) { }
      out = (out || '').trim();
      if (!out) throw new Error('translate_empty');
      return { q: q, t: out, dir: sl + '-' + tl, src: (data && data[2]) || sl };
    }).catch(function (e) {
      throw new Error((e && e.message) || 'translate_unavailable');
    });
  }

  function api(path, params) {
    var route = String(path || '').split('?')[0].replace(/^\/+/, '').replace(/^api\//, '');
    if (route === 'load') return get('load');
    if (route === 'search') return search(params);
    if (route === 'translate') return translate(params);
    return Promise.reject(new Error('unknown route: ' + route));
  }

  window.SDP = {
    api: api,
    fold: fold,
    /** 화면 검사용 */
    state: function () {
      return { load: !!cache.load, entries: !!cache.entries, ko: !!cache.koindex };
    }
  };
})();
