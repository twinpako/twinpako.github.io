/* OCR 워커 — Tesseract 워커를 감싼다.
   · 번들에 들어 있는 언어(langPath 폴더의 <lang>.traineddata.gz)는 그대로 읽고,
   · 없으면 인터넷(jina CDN)에서 받아 온다(Tesseract 가 IndexedDB 에 저장해 두므로 다음부터는 빠르다). */
(function () {
  var href = (self.location && self.location.href) || '';
  var base = href.replace(/^blob:/, '').replace(/[^/]*$/, '');
  if (!/(^|\/)$/.test(base)) base += '/';
  var origFetch = self.fetch ? self.fetch.bind(self) : null;
  var CDN = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/';

  self.fetch = function (url, opts) {
    var u = String((url && url.url) || url || '');
    var m = u.match(/([a-zA-Z_]{2,8})\.traineddata(\.gz)?(\?.*)?$/);
    if (!m || !origFetch) {
      return origFetch ? origFetch(url, opts) : Promise.reject(new Error('fetch_unavailable'));
    }
    var lang = m[1].toLowerCase();
    function viaCdn() {
      var cdn = CDN + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz';
      return origFetch(cdn).then(function (r2) {
        if (!r2 || !r2.ok) throw new Error('lang_missing_' + lang);
        return r2;
      });
    }
    return origFetch(u, opts).then(function (r) {
      if (r && r.ok) return r;
      return viaCdn();
    }).catch(function () { return viaCdn(); });
  };

  importScripts(base + 'worker.min.js');
})();
