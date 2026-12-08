"use strict";
/* =========================================================
   📚 토익·다국어 스마트 단어장 — 안드로이드 설치 앱 어댑터

   이 파일은 APK 안에서만 쓰입니다. (window.AndroidBridge 가 없으면 즉시 빠져나가
   피클 앱 안의 웹 버전은 예전 그대로 동작합니다.)

   바꾸는 것
   1) api/ 요청 → 기기 안에서 처리
      · api/load          : 내장 사전 7종의 이름·표제어 수
      · api/dict/search    : 내장 표제어(3만) + 실사전(영한·일한·한중)에서 직접 찾기
      · api/vocab/item     : 표제어 데이터는 이미 기기에 있어 아무것도 하지 않음
      · api/neungryul/...  : 네이버 원문은 인터넷이 필요 → 안내 문구
      · api/tts            : 쓰지 않음(아래 2번이 대신함)
   2) 발음 → 안드로이드 TextToSpeech (WebView 의 speechSynthesis 는 무음인 기기가 많음)
   3) 뒤로가기 → 창·사전·상세를 먼저 닫고, 맨 위에서만 앱을 내림
   4) 텍스트 선택 메뉴(PROCESS_TEXT)로 들어온 낱말 검색
   ========================================================= */
(function () {
  var B = window.AndroidBridge;
  if (!B) return;

  /* ---------------------------------------------------------
     공통 도우미
     --------------------------------------------------------- */
  function tidy(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/\s+/g, " ")
      .replace(/^[－\-–—·•\s]+/, "")
      .trim();
  }
  function cut(s, n) {
    s = tidy(s);
    return s.length > n ? s.slice(0, n - 1).replace(/[ ,;.]+$/, "") + "…" : s;
  }
  function json(obj) {
    var body = JSON.stringify(obj);
    try {
      return Promise.resolve(new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      }));
    } catch (e) {
      return Promise.resolve({ ok: true, json: function () { return Promise.resolve(obj); } });
    }
  }

  /* ---------------------------------------------------------
     1) api/ — 기기 안에서 처리
     --------------------------------------------------------- */
  var DICTS = [
    { key: "enko", name: "금성뉴에이스 영한", count: 80876 },
    { key: "koen", name: "금성뉴에이스 한영", count: 49757 },
    { key: "kozh", name: "네이버 한중", count: 42940 },
    { key: "enen", name: "Collins 영영", count: 33944 },
    { key: "jpkr", name: "일한(jpKr)", count: 35950 },
    { key: "enspa", name: "영-스 (FreeDict+I2E)", count: 23098 },
    { key: "spaen", name: "스-영 (I2E)", count: 17176 }
  ];
  var DICT_TOTAL = 283741;

  /* 사전 본문(d-*.js)은 \x1e 로 나뉜 조각이다.
     h: 표제어 부가정보(발음 등) · p: 품사 · s1: 뜻 · e: 예문 · d: 활용·설명 */
  function parseBody(body) {
    var out = { reading: "", pos: [], senses: [], ex: [], def: [] };
    var toks = String(body || "").split("\x1e");
    for (var i = 0; i < toks.length; i++) {
      var m = /^([a-z])(\d{0,2}):([\s\S]*)$/i.exec(toks[i]);
      if (!m) continue;
      var k = m[1].toLowerCase(), v = tidy(m[3]);
      if (!v) continue;
      if (k === "h") { if (!out.reading) out.reading = cut(v, 60); }
      else if (k === "p") { if (out.pos.length < 2 && out.pos.indexOf(v) < 0) out.pos.push(cut(v, 20)); }
      else if (k === "s") { if (out.senses.indexOf(v) < 0) out.senses.push(cut(v, 130)); }
      else if (k === "e") { if (out.ex.length < 6) out.ex.push(cut(v, 180)); }
      else if (k === "d") { if (out.def.length < 4) out.def.push(cut(v, 150)); }
    }
    return out;
  }

  function entryFromRec(rec, lang, exact, reverse) {
    var p = parseBody(rec.b);
    /* 뜻은 s(뜻) → 짧은 뜻(m) → d(활용·설명) 순서로 고른다.
       드문 표제어는 d 한 줄에만 뜻이 적혀 있다(예: zymurgy). */
    var means = p.senses.slice(0, 6);
    if (!means.length && rec.m) means = [cut(rec.m, 130)];
    if (!means.length) means = p.def.slice(0, 3);
    var exs = p.ex.map(function (x) { return { text: x, ko: "", pinyin: "" }; });
    return {
      headword: rec.w, reading: p.reading, pos: p.pos[0] || "",
      means: means, syn: [], ant: [], related: [],
      examples: exs, source: "local", lang: lang,
      exact: !!exact, reverse: !!reverse
    };
  }

  /* 내 단어장(기기에 이미 있는 3만 표제어)에서 찾기 */
  function findWord(q, lang) {
    var arr;
    try { arr = wordsOf(lang) || []; } catch (e) { arr = []; }
    if (!arr.length) return null;
    var ql = String(q).toLowerCase(), qs = String(q).trim(), i, w;
    for (i = 0; i < arr.length; i++) {
      if (String(arr[i].w).toLowerCase() === ql) return { word: arr[i], exact: true };
    }
    var pre = null;
    for (i = 0; i < arr.length; i++) {
      w = arr[i];
      if (String(w.w).toLowerCase().indexOf(ql) === 0 && (!pre || String(w.w).length < String(pre.w).length)) pre = w;
    }
    if (pre) return { word: pre, exact: false };
    for (i = 0; i < arr.length; i++) {
      if (qs && String(arr[i].m || "").indexOf(qs) >= 0) return { word: arr[i], exact: false, byMeaning: true };
    }
    return null;
  }

  function entryFromWord(w) {
    var means = String(w.m || "").split(/;\s*|\s*·\s*|\n/).map(cut0).filter(Boolean);
    var exs = [];
    if (w.ex && String(w.ex).trim()) exs.push({ text: String(w.ex).trim(), ko: w.ko || "", pinyin: "" });
    function cut0(x) { return cut(x, 130); }
    return {
      headword: w.w, reading: w.pr || "", pos: String(w.p || "").split(/[,;]/)[0] || "",
      means: means.slice(0, 6),
      syn: w.syn ? String(w.syn).split(/[,;]/).map(tidy).filter(Boolean).slice(0, 6) : [],
      ant: w.ant ? String(w.ant).split(/[,;]/).map(tidy).filter(Boolean).slice(0, 4) : [],
      related: [],
      examples: exs, source: "local", lang: w.lang, exact: true
    };
  }

  /* 실사전(d-*.js)에서 찾기 — 영한·일한·한중 */
  var BIG = { en: "enko", ja: "jpkr", zh: "kozh" };
  function bigSearch(q, lang) {
    var key = BIG[lang];
    if (!key || typeof ensureDictData !== "function") return Promise.resolve(null);
    return ensureDictData(key).then(function (recs) {
      if (!recs || !recs.length) return null;
      var ql = String(q).toLowerCase(), qs = String(q).trim(), i, rec = null, exact = false;
      for (i = 0; i < recs.length; i++) if (recs[i].wl === ql) { rec = recs[i]; exact = true; break; }
      if (!rec) {
        var best = null;
        for (i = 0; i < recs.length; i++) {
          if (recs[i].wl.indexOf(ql) === 0 && ql && (!best || recs[i].w.length < best.w.length)) best = recs[i];
        }
        rec = best;
      }
      var reverse = false;
      if (!rec) {
        var hit = [];
        try { hit = dictSearchRecs(recs, qs, 1) || []; } catch (e) { hit = []; }
        if (hit.length) { rec = hit[0]; reverse = key === "kozh" && /[\u4e00-\u9fff]/.test(qs); }
      }
      if (!rec) return null;
      return entryFromRec(rec, lang, exact, reverse);
    }).catch(function () { return null; });
  }

  function localLookup(q, lang) {
    var exactWord = findWord(q, lang);
    if (exactWord && exactWord.exact) return Promise.resolve({ entry: entryFromWord(exactWord.word), message: "" });

    var key = BIG[lang];
    var exactBig = key
      ? bigSearch(q, lang).then(function (e) { return (e && e.exact) ? e : null; })
      : Promise.resolve(null);

    return exactBig.then(function (e) {
      if (e) return { entry: e, message: "" };
      if (exactWord) {
        return { entry: entryFromWord(exactWord.word),
                 message: exactWord.byMeaning ? "" : "‘" + q + "’의 표제어가 없어 가장 가까운 ‘" + exactWord.word.w + "’ 항목을 보여 드려요." };
      }
      return bigSearch(q, lang).then(function (n) {
        if (!n) return null;
        return { entry: n, message: n.exact ? "" : "‘" + q + "’의 표제어가 없어 가장 가까운 ‘" + n.headword + "’ 항목을 보여 드려요." };
      });
    });
  }

  var NR_OFFLINE = "오프라인 설치 앱이라 네이버 「ET-house 능률 한영사전」 원문은 불러올 수 없어요. " +
                   "‘실사전’ 탭의 금성뉴에이스 한영 사전(49,757어)에서 같은 단어를 찾아보세요.";

  function apiRoute(rawUrl) {
    var path = String(rawUrl || "").replace(/^[a-z]+:\/\/[^/]+/i, "");
    var qi = path.indexOf("?");
    var query = "";
    if (qi >= 0) { query = path.slice(qi + 1); path = path.slice(0, qi); }
    var m = /(?:^|\/)api\/([a-z0-9_\/]+)$/i.exec(path);
    if (!m) return null;
    var route = m[1].toLowerCase().replace(/\/+$/, "");
    var params = {};
    query.split("&").forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf("=");
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? "" : kv.slice(i + 1);
      try { params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); }
      catch (e) { params[k] = v; }
    });
    return { route: route, params: params };
  }

  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var hit = apiRoute(url);
    if (hit) {
      try {
        if (hit.route === "load") {
          return json({
            ok: true, offline: true,
            langs: [], dicts: DICTS, dict_total: DICT_TOTAL,
            vocab_total: (typeof WORDLIST !== "undefined" && WORDLIST) ? WORDLIST.length : 0
          });
        }
        if (hit.route === "dict/search") {
          var q = String(hit.params.q || "").trim();
          var lang = String(hit.params.lang || "").toLowerCase();
          if (!q) return json({ ok: false, error: "EMPTY", message: "찾을 단어를 입력해 주세요." });
          if (!LANGS[lang]) lang = "en";
          return localLookup(q, lang).then(function (r) {
            if (!r || !r.entry) {
              return {
                ok: false, error: "NOT_FOUND", lang: lang, query: q,
                message: "내장 사전에서 ‘" + q + "’을(를) 찾지 못했어요. ‘실사전’ 탭에서 직접 찾아보세요."
              };
            }
            return { ok: true, query: q, lang: lang, entry: r.entry, message: r.message || "", offline: true };
          }).then(json);
        }
        if (hit.route === "vocab/item") {
          /* 표제어·예문은 이미 기기에 함께 들어 있어 더 받을 것이 없다 */
          return json({ ok: false, offline: true });
        }
        if (hit.route.indexOf("neungryul") === 0) {
          return json({ ok: false, items: [], component: [], total: 0, exact: false, offline: true, message: NR_OFFLINE });
        }
        if (hit.route === "tts") {
          return json({ ok: false, offline: true, message: "기기 음성으로 재생합니다." });
        }
        return json({ ok: false, offline: true, message: "오프라인 앱에서는 이 기능을 기기 안에서 처리합니다." });
      } catch (e) {
        return json({ ok: false, error: "APP", message: String(e && e.message || e) });
      }
    }
    return nativeFetch ? nativeFetch(input, init) : Promise.reject(new Error("NO_FETCH"));
  };

  /* ---------------------------------------------------------
     2) 발음 — 안드로이드 TextToSpeech
     --------------------------------------------------------- */
  var handlers = {};
  window.__vsSpeakHandlers = handlers;
  window.__vsSpeakDone = function (id) {
    var h = handlers[id];
    if (!h) return;
    delete handlers[id];
    h(true);
  };
  window.__vsSpeakErr = function (id, msg) {
    var h = handlers[id];
    if (!h) return;
    delete handlers[id];
    h(false, msg);
  };

  var LANG_NAME = { en: "영어", ja: "일본어", zh: "중국어", ko: "한국어", es: "스페인어", de: "독일어", fr: "프랑스어" };
  function langName(tag) {
    return LANG_NAME[String(tag || "").split("-")[0].toLowerCase()] || String(tag || "");
  }

  if (typeof TTS !== "undefined") {
    TTS.supported = true;
    /* 서버 MP3 를 미리 받아 두던 동작은 쓰지 않는다 */
    TTS.prefetch = function () {};

    TTS.speak = function (text, lang, opts) {
      var o = opts || {};
      var src = String(text === undefined || text === null ? "" : text).trim();
      if (!src) { if (o.onend) setTimeout(o.onend, 0); return false; }
      this.stop();
      var seq = ++this.seq;
      var id = "vs" + seq;
      var rate = this.rateOf(o.rate === undefined ? S.rate : o.rate);
      var tag = String(lang || "en").replace(/_/g, "-");
      var done = false;
      var guard = null;
      var finish = function () {
        if (done) return;
        done = true;
        if (guard) { clearTimeout(guard); guard = null; }
        if (o.onend) o.onend();
      };
      var fallback = function (why) {
        if (done) return;
        /* 기기 음성이 없으면 웹 음성(지원되는 기기에서만) → 그래도 없으면 안내 */
        var web = false;
        try { web = TTS.synthFallback.call(TTS, src, tag, rate, { onend: finish }); } catch (e) { web = false; }
        if (web) return;
        if (!o.silent) {
          if (why === "unsupported") {
            toast("이 기기에 " + langName(tag) + " 음성이 설치돼 있지 않아요. 설정 → 언어 및 입력 → 텍스트 음성 변환에서 음성을 내려받아 주세요.", "bad");
          } else {
            toast("발음을 재생하지 못했어요. 잠시 후 다시 시도해 주세요.", "bad");
          }
        }
        finish();
      };
      handlers[id] = function (ok, why) {
        if (ok) finish(); else fallback(why);
      };
      /* 엔진이 응답하지 않는 경우에도 다음 단계로 넘어가도록 안전장치 */
      guard = setTimeout(function () {
        if (done) return;
        done = true;
        delete handlers[id];
        try { B.stopSpeak(); } catch (e) {}
        if (o.onend) o.onend();
      }, Math.max(6000, src.length * 150 + 3000));
      var started = false;
      try { started = B.speak(src, tag, rate, id); } catch (e) { started = false; }
      if (!started) {
        delete handlers[id];
        fallback("fail");
      }
      return true;
    };

    TTS.stop = function () {
      this.seq++;
      handlers = window.__vsSpeakHandlers = {};
      try { B.stopSpeak(); } catch (e) {}
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
      var a = this.el;
      if (a) {
        try { a.onended = null; a.onerror = null; } catch (e) {}
        try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) {}
      }
    };
  }

  /* ---------------------------------------------------------
     3) 뒤로가기 — 창/사전/상세를 먼저 닫는다
     --------------------------------------------------------- */
  window.__vsBack = function () {
    try {
      if (typeof OSK !== "undefined" && OSK.open && typeof oskClose === "function") { oskClose(); return "handled"; }
    } catch (e) {}
    try {
      if (typeof NR !== "undefined" && NR.on) {
        if (NR.stage === "entry" && typeof nrBack === "function") nrBack();
        else if (typeof nrClose === "function") nrClose();
        return "handled";
      }
    } catch (e) {}
    try {
      if (typeof sheetOpen !== "undefined" && sheetOpen && typeof closeSheet === "function") { closeSheet(); return "handled"; }
    } catch (e) {}
    try {
      if (typeof S !== "undefined" && S.view && S.view !== "study" && typeof go === "function") { go("study"); return "handled"; }
    } catch (e) {}
    return "exit";
  };

  /* ---------------------------------------------------------
     4) 텍스트 선택 메뉴(PROCESS_TEXT)에서 온 낱말 찾기
     --------------------------------------------------------- */
  function guessLang(text) {
    if (/[\u3040-\u30ff]/.test(text)) return "ja";
    if (/[\u4e00-\u9fff]/.test(text)) return "zh";
    if (/[\uac00-\ud7af]/.test(text)) return "";        /* 한국어는 지금 배우는 언어의 뜻으로 찾는다 */
    if (/[a-zA-Z\u00c0-\u024f]/.test(text)) return "en";
    return "";
  }
  window.__vsSearch = function (text, lang) {
    var q = String(text === undefined || text === null ? "" : text).trim();
    if (!q) return false;
    if (q.length > 60) q = q.slice(0, 60);
    var code = (lang && LANGS[lang]) ? lang : guessLang(q);
    try {
      if (code && LANGS[code] && S.lang !== code) selectLang(code);
      if (S.view !== "study") go("study");
      S.q = q;
      S.limit = 30;
      render();
      scheduleDict(q, true);
      var v = document.getElementById("view");
      if (v) v.scrollTop = 0;
      return true;
    } catch (e) {
      try { B.log("search failed: " + e); } catch (e2) {}
      return false;
    }
  };

  /* ---------------------------------------------------------
     5) 화면 표기 손보기 — 출처 이름·MP3 문구
     --------------------------------------------------------- */
  /* 능률 한영사전 창은 네이버 원문을 받아 오는 화면이라 오프라인에서는 제목부터 사실대로 */
  try {
    var nrSub = document.querySelector(".nrf-top small");
    if (nrSub) nrSub.textContent = "오프라인 · 원문은 인터넷 연결이 필요해요";
  } catch (e) {}

  if (typeof dictCardHtml === "function") {
    var cardOrig = dictCardHtml;
    window.dictCardHtml = function (e, q, lang) {
      var h = cardOrig(e, q, lang);
      if (e && e.source === "local") {
        h = h.replace(/정규사전 검색 · [^<]*/, "내장 사전 · 오프라인");
        if (e.reverse) h = h.replace(/한국어 뜻으로 찾은 결과입니다\./, "중국어 뜻으로 찾은 한국어 표제어입니다.");
      }
      return h;
    };
  }
  if (typeof dictDetailHtml === "function") {
    var detailOrig = dictDetailHtml;
    window.dictDetailHtml = function (w) {
      var h = detailOrig(w);
      if (S.detail && S.detail.dict && S.detail.dict.source === "local") {
        h = h.replace(/>다음 어학사전</, ">내장 사전<").replace(/>Free Dictionary</, ">내장 사전<");
      }
      return h;
    };
  }
})();
