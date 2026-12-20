package net.twinpako.usbaudioplayer

import android.app.Activity
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONTokener
import java.lang.ref.WeakReference
import kotlin.coroutines.resume

/**
 * 구글 검색 결과를 '실제 브라우저(WebView)'로 렌더링해서 가사를 뽑는 백그라운드 도우미.
 *
 * HttpURLConnection 으로 www.google.com/search 를 부르면 구글이 JS 챌린지(로봇 차단) 페이지를
 * 내려주기 때문에 검색 결과도, 구글 내장 가사 박스도 얻을 수 없습니다.
 * 그래서 화면에 보이지 않는 1×1 WebView(JS 켜짐, 모바일 Chrome UA)를 Activity 에 붙여 두고
 * 구글 검색 페이지를 실제로 렌더링한 뒤, 렌더된 DOM 에서
 *   ① [data-lyricid] / div[jsname="YS01Ge"] / div[data-attrid*="lyrics"] 가사 박스 HTML
 *   ② 렌더된 검색 결과의 외부 링크 목록
 * 을 회수해 돌려줍니다. 정제·파싱은 LyricsParser 가 합니다.
 *
 * - 검색은 한 번에 하나씩(Mutex)만 돌립니다.
 * - 한 번 검색에 최대 8초(timeout)만 기다리고, 가사 박스가 보이거나 결과 링크가 잡히면 일찍 끝냅니다.
 */
object GoogleLyricsExtractor {
    private const val TAG = "MW.GoogleLyrics"
    private const val TIMEOUT_MS = 8000L
    private const val POLL_MS = 400L
    private const val SETTLE_MS = 350L
    private const val EARLY_LINK_MS = 2200L

    private const val UA_MOBILE =
        "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"

    private val main = Handler(Looper.getMainLooper())
    private val mutex = Mutex()

    private var activityRef: WeakReference<Activity>? = null
    private var holder: FrameLayout? = null
    private var web: WebView? = null

    /** Activity 가 살아 있는 동안만 WebView 를 만들 수 있도록 Activity 를 기억해 둡니다. */
    fun attach(activity: Activity) {
        activityRef = WeakReference(activity)
    }

    /** Activity 가 끝날 때 WebView 를 정리합니다. */
    fun detach(activity: Activity) {
        if (activityRef?.get() !== activity) return
        activityRef = null
        postMain {
            runCatching { holder?.removeAllViews() }
            runCatching { web?.destroy() }
            web = null
            holder = null
        }
    }

    /**
     * [url] 을 백그라운드 WebView 로 열어 렌더링 결과를 돌려줍니다.
     * 반환 JSON: { ok, url, title, boxes: [가사 박스 outerHTML...], links: [검색 결과 링크...] }
     * 실패(타임아웃·Activity 종료 등)면 null.
     */
    suspend fun search(url: String, timeoutMs: Long = TIMEOUT_MS): JSONObject? = mutex.withLock {
        withContext(Dispatchers.Main) {
            val w = ensureWeb() ?: return@withContext null
            suspendCancellableCoroutine<JSONObject?> { cont ->
                var finished = false
                var startedAt = System.currentTimeMillis()
                var pollRunnable: Runnable? = null
                var timeoutRunnable: Runnable? = null

                fun cleanup() {
                    pollRunnable?.let { runCatching { main.removeCallbacks(it) } }
                    timeoutRunnable?.let { runCatching { main.removeCallbacks(it) } }
                    runCatching { w.stopLoading() }
                    // 이전 요청의 페이지 콜백이 새 요청에 끼어들지 않게 분리
                    runCatching { w.webViewClient = WebViewClient() }
                }

                fun finish(result: JSONObject?) {
                    if (finished) return
                    finished = true
                    cleanup()
                    if (cont.isActive) cont.resume(result)
                }

                val poll = object : Runnable {
                    override fun run() {
                        if (finished) return
                        w.evaluateJavascript(EXTRACT_JS) { raw ->
                            if (finished) return@evaluateJavascript
                            val obj = parseEvalResult(raw)
                            val boxes = obj?.optJSONArray("boxes")
                            val links = obj?.optJSONArray("links")
                            val hasBox = boxes != null && boxes.length() > 0
                            val hasLinks = links != null && links.length() > 0
                            val elapsed = System.currentTimeMillis() - startedAt
                            if (obj != null && obj.optBoolean("ok", false) &&
                                (hasBox || (hasLinks && elapsed >= EARLY_LINK_MS))
                            ) {
                                finish(obj)
                            } else if (!finished) {
                                main.postDelayed(this, POLL_MS)
                            }
                        }
                    }
                }
                pollRunnable = poll

                timeoutRunnable = Runnable {
                    if (!finished) {
                        Log.d(TAG, "Google WebView 시간 초과(${timeoutMs}ms)")
                        finish(null)
                    }
                }
                main.postDelayed(timeoutRunnable, timeoutMs)

                w.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        val scheme = request?.url?.scheme ?: return true
                        return scheme != "http" && scheme != "https"
                    }

                    override fun onPageFinished(view: WebView?, pageUrl: String?) {
                        if (!finished) {
                            startedAt = System.currentTimeMillis()
                            pollRunnable?.let { main.postDelayed(it, SETTLE_MS) }
                        }
                    }
                }

                try {
                    w.loadUrl(url)
                } catch (e: Exception) {
                    Log.d(TAG, "Google WebView load 실패: ${e.message}")
                    finish(null)
                }
            }
        }
    }

    /* ------------------------------------------------------------ webview */

    private fun ensureWeb(): WebView? {
        val act = activityRef?.get() ?: return null
        if (act.isFinishing || act.isDestroyed) return null
        web?.let { return it }
        return try {
            val w = WebView(act).apply {
                setBackgroundColor(Color.TRANSPARENT)
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    databaseEnabled = true
                    javaScriptCanOpenWindowsAutomatically = false
                    setSupportMultipleWindows(false)
                    loadsImagesAutomatically = false      // 가사 텍스트만 필요합니다 — 이미지는 받지 않아 빠릅니다
                    blockNetworkImage = true
                    cacheMode = WebSettings.LOAD_NO_CACHE
                    userAgentString = UA_MOBILE
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    allowFileAccess = false
                    allowContentAccess = false
                }
            }
            runCatching {
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
            }
            val box = FrameLayout(act).apply {
                alpha = 0f
                isClickable = false
                isFocusable = false
                addView(w, FrameLayout.LayoutParams(1, 1))
            }
            // 화면 맨 위 1×1 픽셀(투명)에 붙여 WebView 가 실제로 렌더링·실행되게 합니다.
            act.addContentView(box, ViewGroup.LayoutParams(1, 1))
            holder = box
            web = w
            w
        } catch (e: Exception) {
            Log.w(TAG, "백그라운드 WebView를 만들지 못했습니다: ${e.message}")
            null
        }
    }

    private fun parseEvalResult(raw: String?): JSONObject? {
        if (raw.isNullOrBlank() || raw == "null") return null
        return try {
            when (val v = JSONTokener(raw).nextValue()) {
                is JSONObject -> v
                is String -> JSONObject(v)
                else -> null
            }
        } catch (e: Exception) {
            null
        }
    }

    private fun postMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post(block)
    }

    /** 렌더된 구글 검색 페이지에서 가사 박스 HTML 과 결과 링크를 회수하는 스크립트. */
    private const val EXTRACT_JS = """
(function(){
  try {
    var boxes = [];
    var seen = {};
    function pushBox(el){
      try {
        if (!el || !el.outerHTML) return;
        var h = el.outerHTML;
        if (h.length < 40 || h.length > 200000) return;
        if (seen[h]) return;
        seen[h] = 1;
        boxes.push(h);
      } catch(e){}
    }
    var lyr = document.querySelectorAll('[data-lyricid]');
    for (var i=0;i<lyr.length;i++) pushBox(lyr[i]);
    var lines = document.querySelectorAll('[jsname="YS01Ge"]');
    if (lines.length) {
      var buf = '<div class="mw-gl-box">';
      for (var j=0;j<lines.length && j<120;j++) {
        var el = lines[j];
        var t = (el.innerText || el.textContent || '').trim();
        if (t) buf += '<div class="mw-gl-line" jsname="YS01Ge">' + (el.innerHTML || t) + '</div>';
      }
      buf += '</div>';
      if (buf.length > 40) boxes.push(buf);
    }
    var attrs = document.querySelectorAll('[data-attrid]');
    for (var k=0;k<attrs.length;k++) {
      var a = attrs[k].getAttribute('data-attrid') || '';
      if (/lyric/i.test(a)) pushBox(attrs[k]);
    }
    var links = [];
    var seenL = {};
    var skip = /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|youtube\.com|youtu\.be|facebook\.com|twitter\.com|instagram\.com|pinterest\.com|accounts\.[a-z.]+|support\.google\.[a-z.]+|policies\.google\.[a-z.]+|play\.google\.com|android\.com|apple\.com)$/i;
    var anchors = document.querySelectorAll('a[href]');
    for (var m=0;m<anchors.length && links.length<40;m++) {
      var href = '';
      try { href = anchors[m].href || ''; } catch(e){ continue; }
      if (!/^https?:/i.test(href)) continue;
      try {
        var u = new URL(href);
        if (/(^|\.)google\./i.test(u.hostname) && u.pathname === '/url') {
          var t = u.searchParams.get('q') || u.searchParams.get('url');
          if (t) href = t;
        }
      } catch(e){}
      if (!/^https?:/i.test(href)) continue;
      var host = '';
      try { host = new URL(href).hostname.toLowerCase().replace(/^www\./, ''); } catch(e){ continue; }
      if (skip.test(host)) continue;
      if (seenL[href]) continue;
      seenL[href] = 1;
      links.push(href);
    }
    return JSON.stringify({ ok: true, url: String(location.href), title: String(document.title || ''), boxes: boxes, links: links });
  } catch (e) {
    return JSON.stringify({ ok: false, error: String(e), boxes: [], links: [] });
  }
})()
"""
}
