package net.twinpako.usbaudioplayer

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private lateinit var server: StreamServer
    private var jsReady = false
    private val pendingJs = ArrayList<String>()

    private val pickFolder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) onFolderPicked(uri)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // 3,000곡 library.json 파싱은 메인 스레드를 막지 않도록 IO 스레드에서 읽습니다.
        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
            Library.load(applicationContext)
        }

        server = StreamServer(this)
        val port = server.start()

        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#07080c"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
            )
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                textZoom = 100
                useWideViewPort = false
                loadWithOverviewMode = false
                cacheMode = WebSettings.LOAD_NO_CACHE
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }
            setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url ?: return false
                    if (u.host == "127.0.0.1") return false
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, u))
                        true
                    } catch (e: Exception) {
                        true
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    jsReady = true
                    flushJs()
                }
            }
            webChromeClient = WebChromeClient()
            addJavascriptInterface(Bridge(this@MainActivity), "AndroidBridge")
            if (port > 0) {
                loadUrl("http://127.0.0.1:$port/")
            } else {
                loadDataWithBaseURL(
                    null,
                    "<body style='background:#07080c;color:#e9eef6;font:14px sans-serif;padding:24px'>" +
                        "로컬 서버를 열지 못했습니다.<br>앱을 다시 실행해 주세요.</body>",
                    "text/html", "utf-8", null
                )
            }
        }
        setContentView(web)

        // 구글 가사를 실제로 렌더링해 뽑을 비표시 백그라운드 WebView 가 Activity 에 붙을 수 있게 합니다.
        GoogleLyricsExtractor.attach(this)

        // Android 15 부터는 화면이 상태바 아래까지 그려지므로, 상태바·내비게이션바 높이만큼 안쪽으로 밀어 줍니다.
        ViewCompat.setOnApplyWindowInsetsListener(web) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        Library.eventSink = { obj: JSONObject ->
            dispatchJs("window.__uappNative&&window.__uappNative($obj);")
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!jsReady) {
                    finish()
                    return
                }
                web.evaluateJavascript("(window.__uappBack?window.__uappBack():'')") { result ->
                    val raw = result ?: ""
                    val handled = raw != "null" && raw != "\"\"" && raw.trim() != ""
                    if (!handled) {
                        moveTaskToBack(true)
                    }
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        // 저장된 폴더에 더 이상 접근할 수 없으면 화면 쪽에 알립니다.
        if (Library.isSaved(this) && Library.tracks.isNotEmpty() && !Library.hasPermission(this)) {
            dispatchJs("window.__uappNative&&window.__uappNative({type:'noFolder'});")
        } else if (Library.isSaved(this) && Library.hasPermission(this)) {
            Library.resumeEnrichment(this)
        }
    }

    override fun onDestroy() {
        Library.eventSink = null
        GoogleLyricsExtractor.detach(this)
        PlaybackService.stop(this)
        runCatching { web.destroy() }
        super.onDestroy()
    }

    /* ------------------------------------------------------------------ bridge */

    fun dispatchJs(js: String) {
        runOnUiThread {
            if (jsReady && this::web.isInitialized) {
                web.evaluateJavascript(js, null)
            } else {
                if (pendingJs.size > 40) pendingJs.removeAt(0)
                pendingJs.add(js)
            }
        }
    }

    private fun flushJs() {
        runOnUiThread {
            for (js in pendingJs) web.evaluateJavascript(js, null)
            pendingJs.clear()
        }
    }

    fun pickFolder() {
        runOnUiThread {
            try {
                pickFolder.launch(null)
            } catch (e: Exception) {
                Log.w(TAG, "폴더 선택기를 열지 못했습니다: ${e.message}")
            }
        }
    }

    private fun onFolderPicked(uri: Uri) {
        try {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (e: Exception) {
            Log.w(TAG, "폴더 권한을 영구 저장하지 못했습니다: ${e.message}")
        }
        getSharedPreferences(Library.PREFS, MODE_PRIVATE)
            .edit().putString(Library.KEY_TREE, uri.toString()).apply()
        Library.startScan(this, uri)
    }

    fun rescan() {
        val saved = getSharedPreferences(Library.PREFS, MODE_PRIVATE)
            .getString(Library.KEY_TREE, null)
        if (saved == null) {
            pickFolder()
            return
        }
        val uri = Uri.parse(saved)
        if (!Library.hasPermission(this)) {
            pickFolder()
            return
        }
        Library.startScan(this, uri)
    }

    fun clearLibrary() {
        runOnUiThread {
            Library.clear(this)
            dispatchJs("window.__uappNative&&window.__uappNative({type:'cleared'});")
        }
    }

    fun setPlaying(playing: Boolean) {
        runOnUiThread {
            if (playing) {
                PlaybackService.start(this)
                requestNotificationPermission()
            } else {
                PlaybackService.stop(this)
            }
        }
    }

    fun moveToBack() {
        runOnUiThread { moveTaskToBack(true) }
    }

    /** 유튜브 노래방 등 외부 링크를 WebView 안이 아니라 외부 앱/브라우저로 엽니다. */
    fun openExternal(url: String) {
        runOnUiThread {
            try {
                val u = Uri.parse(url)
                if (u.scheme != "https" && u.scheme != "http") return@runOnUiThread
                val host = u.host ?: ""
                if (host.contains("youtube.com") || host.contains("youtu.be")) {
                    val yt = Intent(Intent.ACTION_VIEW, u).setPackage("com.google.android.youtube")
                    try {
                        startActivity(yt)
                        return@runOnUiThread
                    } catch (e: Exception) {
                        // YouTube 앱이 없으면 기본 브라우저로 엽니다
                    }
                }
                startActivity(Intent(Intent.ACTION_VIEW, u))
            } catch (e: Exception) {
                Log.w(TAG, "외부 링크를 열지 못했습니다: ${e.message}")
            }
        }
    }

    fun enrichTrack(id: String) {
        Library.enrichAsync(applicationContext, id)
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            runCatching { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 41) }
        }
    }

    fun statusJson(): String {
        val o = JSONObject()
        o.put("scanning", Library.scanning)
        o.put("done", Library.scanDone)
        o.put("total", Library.scanTotal)
        o.put("count", Library.tracks.size)
        o.put("folder", Library.folderName)
        o.put("hasFolder", Library.isSaved(this))
        o.put("permission", Library.hasPermission(this))
        return o.toString()
    }

    companion object {
        private const val TAG = "UAP.Main"
    }
}
