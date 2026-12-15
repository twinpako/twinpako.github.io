/* OCR 워커 — Tesseract 워커를 감싸서, 학습 데이터(.traineddata.gz) 요청을
   같은 폴더의 langdata_<lang>.js(로컬 파일)로 돌려준다.
   미니앱은 페이지 폴더의 파일만 실어 나르므로 큰 .gz 대신 .js로 넣어 둔다. */
(function () {
  var origFetch = self.fetch ? self.fetch.bind(self) : null;
  self.fetch = function (url, opts) {
    var u = String(url || "");
    var m = u.match(/([a-z]{3})\.traineddata(\.gz)?(\?.*)?$/);
    if (m) {
      var lang = m[1];
      try {
        importScripts("./langdata_" + lang + ".js");
      } catch (e) {}
      var b64 = self["LANGDATA_" + lang.toUpperCase()];
      if (b64) {
        var bin = atob(b64);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return Promise.resolve(new Response(arr, {
          status: 200,
          headers: { "Content-Type": "application/gzip" }
        }));
      }
    }
    if (origFetch) return origFetch(url, opts);
    return Promise.reject(new Error("fetch unavailable"));
  };
  importScripts("./worker.min.js");
})();
