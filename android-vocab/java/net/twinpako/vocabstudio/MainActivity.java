package net.twinpako.vocabstudio;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * 📚 토익·다국어 스마트 단어장 — 안드로이드 설치 앱
 *
 * assets/ 에 들어 있는 웹 앱(원본 미니앱 그대로)을 https://appassets.androidplatform.net
 * 출처로 내려 준다. 이 출처는 늘 같으므로 학습 진도(localStorage)가 앱을 껐다 켜도 남는다.
 *
 * android-native.js 가 api/ 요청을 기기 안에서 처리하고, 발음은 아래 Bridge 의
 * TextToSpeech 로 재생한다. 뒤로가기·상태바 인셋·텍스트 선택 메뉴도 여기서 맡는다.
 */
public class MainActivity extends Activity {

    private static final String TAG = "VocabStudio";
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/assets/index.html";
    private static final int BG = 0xFFF3F5FB;

    private FrameLayout container;
    private WebView web;

    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private Runnable pendingSpeak = null;

    private final Handler main = new Handler(Looper.getMainLooper());

    private String pendingQuery = null;
    private boolean pageReady = false;

    // ------------------------------------------------------------------ life

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setupWindow();
        buildUi();
        initTts();
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) { }
            try { tts.shutdown(); } catch (Exception ignored) { }
            tts = null;
        }
        ttsReady = false;
        if (web != null) {
            try {
                container.removeView(web);
                web.destroy();
            } catch (Exception ignored) { }
            web = null;
        }
        super.onDestroy();
    }

    /** 상태바·내비게이션바를 앱 배경색에 맞추고 아이콘을 어둡게 */
    private void setupWindow() {
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(BG));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Api30.windowBars(this);
        } else {
            getWindow().setStatusBarColor(BG);
            getWindow().setNavigationBarColor(BG);
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    /** API 30 이상 전용 코드 — 예전 기기에서 클래스 검증에 걸리지 않도록 따로 둔다. */
    private static final class Api30 {
        static void windowBars(Activity a) {
            a.getWindow().setStatusBarColor(Color.TRANSPARENT);
            a.getWindow().setNavigationBarColor(Color.TRANSPARENT);
            WindowInsetsController c = a.getWindow().getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(mask, mask);
            }
        }

        static int[] padding(WindowInsets insets) {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsets.Type.ime());
            return new int[]{bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom)};
        }
    }

    private void buildUi() {
        container = new FrameLayout(this);
        container.setBackgroundColor(BG);
        container.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        container.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = 0, top = 0, right = 0, bottom = 0;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                int[] p = Api30.padding(insets);
                left = p[0]; top = p[1]; right = p[2]; bottom = p[3];
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });
        setContentView(container);
        createWebView();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        WebView w = new WebView(this);
        w.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.setBackgroundColor(BG);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // 학습 진도(localStorage) 영구 보관
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(true);
        }

        w.addJavascriptInterface(new Bridge(), "AndroidBridge");

        w.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl() == null ? "" : request.getUrl().toString();
                return intercept(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u == null) return false;
                if (HOST.equals(u.getHost())) return false;          // 앱 안 문서
                String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
                if (!"http".equals(scheme) && !"https".equals(scheme)) return true;   // intent:// 등은 열지 않는다
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "이 링크를 열 수 있는 앱이 없어요.", Toast.LENGTH_SHORT).show();
                }
                return true;                                         // 밖의 링크는 브라우저로
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                main.postDelayed(MainActivity.this::flushQuery, 250);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                Log.w(TAG, "WebView render process gone (crashed=" + detail.didCrash() + ")");
                // 죽은 WebView 는 다시 쓸 수 없으니 걷어내고 새로 만든다. 진도는 localStorage 에 남아 있다.
                try {
                    if (container != null && view.getParent() == container) container.removeView(view);
                    view.destroy();
                } catch (Exception ignored) { }
                pageReady = false;
                main.post(() -> {
                    if (!isFinishing()) {
                        createWebView();
                        Toast.makeText(MainActivity.this, "화면을 다시 불러왔어요.", Toast.LENGTH_SHORT).show();
                    }
                });
                return true;
            }
        });

        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, "console " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // 마이크(음성 인식)는 이 앱에서 쓰지 않는다
                request.deny();
            }
        });

        web = w;
        container.addView(w);
        w.loadUrl(START_URL);
    }

    // ------------------------------------------------------------- assets/api

    private WebResourceResponse intercept(String url) {
        Uri u;
        try { u = Uri.parse(url); } catch (Exception e) { return null; }
        if (!HOST.equals(u.getHost())) return null;
        String path = u.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) path = "/assets/index.html";

        if (path.startsWith("/api/")) return apiResponse(path);
        if (path.startsWith("/assets/")) return assetResponse(path.substring("/assets/".length()));
        return notFound();
    }

    /** api/load 는 정적 JSON 으로, 나머지는 android-native.js 가 먼저 가로챈다(여기는 안전망). */
    private WebResourceResponse apiResponse(String path) {
        if ("/api/load".equals(path)) return assetResponse("api-load.json");
        return jsonResponse("{\"ok\":false,\"offline\":true,\"message\":\"오프라인 앱에서는 기기 안에서 처리합니다.\"}");
    }

    private WebResourceResponse assetResponse(String assetPath) {
        try {
            InputStream in = getAssets().open(assetPath);
            String mime = mimeOf(assetPath);
            WebResourceResponse r = new WebResourceResponse(
                    mime, isText(mime) ? "utf-8" : null, in);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            r.setResponseHeaders(headers);
            return r;
        } catch (IOException e) {
            Log.w(TAG, "asset not found: " + assetPath);
            return notFound();
        }
    }

    private WebResourceResponse jsonResponse(String body) {
        WebResourceResponse r = new WebResourceResponse(
                "application/json", "utf-8", new ByteArrayInputStream(body.getBytes()));
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-cache");
        headers.put("Access-Control-Allow-Origin", "*");
        r.setResponseHeaders(headers);
        return r;
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                new HashMap<>(), new ByteArrayInputStream("not found".getBytes()));
    }

    private static boolean isText(String mime) {
        return mime.startsWith("text/") || mime.contains("javascript")
                || mime.contains("json") || mime.contains("svg") || mime.contains("xml");
    }

    private static String mimeOf(String p) {
        String s = p.toLowerCase(Locale.ROOT);
        if (s.endsWith(".html") || s.endsWith(".htm")) return "text/html";
        if (s.endsWith(".js") || s.endsWith(".mjs")) return "application/javascript";
        if (s.endsWith(".json")) return "application/json";
        if (s.endsWith(".css")) return "text/css";
        if (s.endsWith(".svg")) return "image/svg+xml";
        if (s.endsWith(".png")) return "image/png";
        if (s.endsWith(".jpg") || s.endsWith(".jpeg")) return "image/jpeg";
        if (s.endsWith(".webp")) return "image/webp";
        if (s.endsWith(".woff2")) return "font/woff2";
        if (s.endsWith(".woff")) return "font/woff";
        if (s.endsWith(".ttf")) return "font/ttf";
        if (s.endsWith(".ico")) return "image/x-icon";
        if (s.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    // ------------------------------------------------------------------- tts

    private void initTts() {
        tts = new TextToSpeech(getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) {
                Log.w(TAG, "TTS init failed: " + status);
                ttsReady = false;
                return;
            }
            try {
                tts.setLanguage(Locale.US);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) { }

                    @Override
                    public void onDone(String utteranceId) {
                        notifyJs(true, utteranceId, null);
                    }

                    @Override
                    public void onError(String utteranceId) {
                        notifyJs(false, utteranceId, "error");
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        notifyJs(false, utteranceId, "error");
                    }
                });
            } catch (Exception e) {
                Log.w(TAG, "TTS setup failed", e);
            }
            ttsReady = true;
            Runnable r = pendingSpeak;
            pendingSpeak = null;
            if (r != null) main.post(r);
        });
    }

    private void notifyJs(final boolean ok, final String id, final String why) {
        if (id == null) return;
        main.post(() -> {
            WebView w = web;
            if (w == null) return;
            String js = "window." + (ok ? "__vsSpeakDone" : "__vsSpeakErr") + "&&window."
                    + (ok ? "__vsSpeakDone" : "__vsSpeakErr") + "("
                    + JSONObject.quote(id) + (ok ? "" : "," + JSONObject.quote(why == null ? "error" : why))
                    + ")";
            try { w.evaluateJavascript(js, null); } catch (Exception ignored) { }
        });
    }

    private void startSpeak(String text, String lang, float rate, String id) {
        if (tts == null) { notifyJs(false, id, "no-tts"); return; }
        Locale loc = parseLocale(lang);
        int avail = tts.isLanguageAvailable(loc);
        if (avail < 0) {
            Locale base = new Locale(loc.getLanguage());
            if (tts.isLanguageAvailable(base) >= 0) loc = base;
            else avail = -1;
        }
        if (avail < 0 || tts.setLanguage(loc) < 0) {
            notifyJs(false, id, "unsupported");
            return;
        }
        float r = rate;
        if (!(r > 0.1f)) r = 1f;
        if (r > 2f) r = 2f;
        tts.setSpeechRate(r);
        tts.setPitch(1f);
        int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
        if (res != TextToSpeech.SUCCESS) notifyJs(false, id, "speak-failed");
    }

    private static Locale parseLocale(String tag) {
        if (tag == null || tag.trim().isEmpty()) return Locale.US;
        String t = tag.trim().replace('_', '-');
        Locale l;
        try {
            l = Locale.forLanguageTag(t);
        } catch (Exception e) {
            return Locale.US;
        }
        if (l == null || l.getLanguage() == null || l.getLanguage().isEmpty()) return Locale.US;
        return l;
    }

    // ---------------------------------------------------------------- bridge

    public class Bridge {
        @JavascriptInterface
        public boolean speak(final String text, final String lang, final float rate, final String id) {
            if (text == null || text.trim().isEmpty() || id == null) return false;
            final String body = text.length() > 4000 ? text.substring(0, 4000) : text;
            main.post(() -> {
                if (ttsReady) {
                    startSpeak(body, lang, rate, id);
                    return;
                }
                pendingSpeak = () -> startSpeak(body, lang, rate, id);
                main.postDelayed(() -> {
                    if (!ttsReady && pendingSpeak != null) {
                        pendingSpeak = null;
                        notifyJs(false, id, "not-ready");
                    }
                }, 5000);
            });
            return true;
        }

        @JavascriptInterface
        public void stopSpeak() {
            main.post(() -> {
                pendingSpeak = null;
                if (tts != null) {
                    try { tts.stop(); } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public boolean isOfflineApp() {
            return true;
        }

        @JavascriptInterface
        public String appVersion() {
            return "1.0";
        }

        @JavascriptInterface
        public void log(String msg) {
            Log.i(TAG, "js: " + msg);
        }
    }

    // ------------------------------------------------------------ back / text

    @Override
    public void onBackPressed() {
        WebView w = web;
        if (w == null) {
            moveTaskToBack(true);
            return;
        }
        String js = "(function(){try{return (window.__vsBack&&window.__vsBack())||'exit';}catch(e){return 'exit';}})()";
        try {
            w.evaluateJavascript(js, value -> {
                if (value == null || value.indexOf("handled") < 0) {
                    moveTaskToBack(true);
                }
            });
        } catch (Exception e) {
            moveTaskToBack(true);
        }
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_PROCESS_TEXT.equals(intent.getAction())) return;
        CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
        if (cs == null) return;
        String q = cs.toString().trim();
        if (q.isEmpty()) return;
        pendingQuery = q;
        flushQuery();
    }

    private void flushQuery() {
        if (pendingQuery == null || !pageReady || web == null) return;
        final String q = pendingQuery;
        pendingQuery = null;
        runSearch(q, true);
    }

    private void runSearch(final String q, final boolean retry) {
        WebView w = web;
        if (w == null) return;
        String js = "(function(){try{return window.__vsSearch?window.__vsSearch("
                + JSONObject.quote(q) + "):false}catch(e){return false}})()";
        try {
            w.evaluateJavascript(js, value -> {
                if (value != null && value.contains("false") && retry) {
                    main.postDelayed(() -> runSearch(q, false), 900);
                }
            });
        } catch (Exception ignored) { }
    }
}
