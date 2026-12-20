package net.twinpako.usbaudioplayer

import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * 3차 가사 소스: 웹/구글 가사 검색 결과에서 '가사 본문 줄'만 정제 추출합니다.
 *  - Dispatchers.IO 백그라운드에서 브라우저 User-Agent 로 HTTP 요청 (WebView CORS 제약 없음)
 *  - 구글은 비표시 백그라운드 WebView(GoogleLyricsExtractor)로 실제 렌더링한 뒤
 *     ① 구글 내장 가사 박스([data-lyricid] / jsname="YS01Ge" / data-attrid*="lyrics") 직접 추출
 *     ② 가사 박스가 없으면 렌더된 검색 결과 상위 링크(Bugs·Melon·Genie·Musixmatch·Genius·블로그) 본문 추출
 *  - 순서: lyrics.ovh(서양곡) → (검색어마다) Google WebView → 네이버 '가사정보' 패널 → Bugs 가사 → 다음·Bing 결과 링크
 *  - 광고·메뉴·스크립트·저작권 문구는 LyricsParser 가 걷어냅니다.
 *  - 결과는 Library.emit("lyrics", ...) 로 WebView 에 전달하고, JS가 localStorage에 캐시합니다.
 */
object LyricsFetcher {
    private const val TAG = "MW.Lyrics"
    private const val MAX_BYTES = 2_600_000
    private const val UA_MOBILE = "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
    private const val UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val requested = java.util.Collections.newSetFromMap(java.util.concurrent.ConcurrentHashMap<String, Boolean>())

    private val SKIP_HOSTS = listOf(
        "google.", "gstatic.", "googleusercontent.", "youtube.", "youtu.be", "doubleclick", "googleadservices",
        "facebook.", "twitter.", "instagram.", "pinterest.", "w3.org", "schema.org", "naver.com/main",
        "search.naver.com", "search.daum.net", "bing.com", "microsoft.com", "apple.com", "play.google",
        "android.com", "blog.naver.com/PostList", "tistory.com/manage", "daum.net/search"
    )
    private val LYRICISH = Regex("""(?i)(lyric|가사|genius|azlyrics|lyrics\.com|letras|melon|genie|bugs|flo|music|노래|song|blog|tistory|velog|brunch|post)""")

    fun fetchAsync(reqId: String, artist: String, title: String, album: String, durationSec: Long, q: String) {
        if (!requested.add(reqId)) return
        scope.launch {
            val out: JSONObject = try {
                fetchBlocking(artist, title, q)
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("message", "가사 검색 중 오류: " + (e.message ?: ""))
            } finally {
                // 같은 reqId(또는 같은 곡)로 '다시 찾기'를 눌렀을 때 막히지 않도록 완료 후 항상 해제합니다.
                requested.remove(reqId)
            }
            val matched = out.optJSONObject("matched") ?: JSONObject().put("artist", artist).put("title", title)
            // 결과는 작게 정리해서 이벤트로 전달
            Library.emit(
                "lyrics",
                "id" to reqId,
                "ok" to out.optBoolean("ok", false),
                "synced" to out.optString("synced", ""),
                "plain" to out.optString("plain", ""),
                "source" to out.optString("source", ""),
                "url" to out.optString("url", ""),
                "message" to out.optString("message", ""),
                "matched" to matched
            )
        }
    }

    private suspend fun fetchBlocking(artist: String, title: String, q: String): JSONObject {
        val (ca, ct) = LyricsParser.buildQuery(artist, title, q)
        val matched = JSONObject().put("artist", ca).put("title", ct)
        val queries = LinkedHashSet<String>()
        val both = listOf(ca, ct).filter { it.isNotBlank() }.joinToString(" ")
        if (both.isNotBlank()) queries.add(both)
        if (ca.isNotBlank() && ct.isNotBlank() && ct != both) queries.add("$ca $ct")
        if (ct.isNotBlank()) queries.add(ct)
        if (queries.isEmpty() && q.isNotBlank()) queries.add(LyricsParser.tidy(q))
        if (queries.isEmpty()) return miss("검색어를 만들 수 없습니다", matched)

        // 0) lyrics.ovh — CORS 허용 공개 가사 API(서양곡 위주)
        if (ca.isNotBlank() && ct.isNotBlank()) {
            val ovh = tryLyricsOvh(ca, ct)
            if (ovh != null) return okObject(ovh, "lyrics.ovh", "https://api.lyrics.ovh", matched)
        }

        for (query in queries) {
            // 1) Google — 백그라운드 WebView 로 실제 렌더링 → 내장 가사 박스 → 렌더된 결과 링크
            val g = tryGoogleWebView(query, ct, matched)
            if (g != null) return g
            // 2) 네이버 '가사정보' 패널 — 한국 대중가요에 가장 정확하고 깔끔 (데스크톱 → 모바일)
            val n = tryNaver(query, matched)
            if (n != null) return n
            // 3) Bugs(music.bugs.co.kr) 가사 직접 탐색 — 한국 곡 성공률 보강
            val bg = tryBugs(query, ct, matched)
            if (bg != null) return bg
            // 4) 다음 검색 결과 링크
            val d = trySearchFollow(
                "https://search.daum.net/search?w=tot&q=" + enc("$query 가사"),
                UA_DESKTOP, ct, "다음 웹 가사", matched
            )
            if (d != null) return d
            // 5) Bing 검색 결과 링크
            val b = trySearchFollow(
                "https://www.bing.com/search?q=" + enc("$query 가사") + "&setlang=ko&cc=KR",
                UA_DESKTOP, ct, "Bing 가사", matched
            )
            if (b != null) return b
        }
        return miss("웹 가사 검색에서도 가사를 찾지 못했습니다", matched)
    }

    private fun miss(msg: String, matched: JSONObject): JSONObject =
        JSONObject().put("ok", false).put("message", msg).put("matched", matched)

    private fun okObject(plainText: String, source: String, url: String, matched: JSONObject): JSONObject {
        val clean = LyricsParser.cleanLyricLines(plainText).take(120000)
        return JSONObject()
            .put("ok", clean.isNotBlank())
            .put("synced", "")
            .put("plain", clean)
            .put("source", source)
            .put("url", url)
            .put("matched", matched)
    }

    /* ---------------------------------------------------------------- sources */

    private fun tryLyricsOvh(artist: String, title: String): String? {
        val body = httpGet("https://api.lyrics.ovh/v1/" + enc(artist) + "/" + enc(title), UA_DESKTOP, "application/json") ?: return null
        val j = try { JSONObject(body) } catch (e: Exception) { return null }
        val lyr = j.optString("lyrics", "")
        if (lyr.isBlank()) return null
        val cleaned = LyricsParser.cleanLyricLines(lyr)
        return cleaned.ifEmpty { null }
    }

    private fun tryNaver(query: String, matched: JSONObject): JSONObject? {
        val desktopUrl = "https://search.naver.com/search.naver?query=" + enc("$query 가사")
        val html = httpGet(desktopUrl, UA_DESKTOP)
        if (html != null) {
            val txt = LyricsParser.extractNaverPanel(html)
            if (LyricsParser.isValidLyrics(txt, 3, 24)) return okObject(txt, "네이버 가사정보", desktopUrl, matched)
        }
        val mobileUrl = "https://m.search.naver.com/search.naver?query=" + enc("$query 가사")
        val mhtml = httpGet(mobileUrl, UA_MOBILE)
        if (mhtml != null) {
            val txt = LyricsParser.extractNaverPanel(mhtml)
            if (LyricsParser.isValidLyrics(txt, 3, 24)) return okObject(txt, "네이버 가사정보", mobileUrl, matched)
        }
        return null
    }

    /**
     * 구글 검색을 백그라운드 WebView 로 실제 렌더링해서 가사를 얻습니다.
     *  ① 렌더된 DOM 의 구글 내장 가사 박스([data-lyricid] / jsname="YS01Ge" / data-attrid*="lyrics")
     *  ② 가사 박스가 없으면 렌더된 검색 결과 상위 링크(Bugs·Melon·Genie·Musixmatch·Genius·블로그) 본문 추출
     */
    private suspend fun tryGoogleWebView(query: String, titleHint: String, matched: JSONObject): JSONObject? {
        val searchUrl = "https://www.google.com/search?q=" + enc("$query 가사") + "&hl=ko&num=10"
        val res = try {
            GoogleLyricsExtractor.search(searchUrl)
        } catch (e: Exception) {
            Log.d(TAG, "Google WebView 실패: ${e.message}")
            null
        } ?: return null

        // ① 구글 내장 가사 박스
        val boxes = res.optJSONArray("boxes")
        if (boxes != null) {
            for (i in 0 until boxes.length()) {
                val boxHtml = boxes.optString(i, "")
                val txt = LyricsParser.extractGoogleLyricsBox(boxHtml)
                if (LyricsParser.isValidLyrics(txt, 3, 24)) {
                    return okObject(txt, "Google 가사 박스", searchUrl, matched)
                }
            }
        }

        // ② 렌더된 검색 결과 링크 → 가사 페이지 본문 정제 추출
        val links = res.optJSONArray("links")
        val raw = ArrayList<String>()
        if (links != null) {
            for (i in 0 until links.length()) {
                val u = links.optString(i, "")
                if (u.isBlank()) continue
                if (SKIP_HOSTS.any { u.contains(it, ignoreCase = true) }) continue
                raw.add(u)
            }
        }
        val ordered = (raw.filter { LYRICISH.containsMatchIn(it) } + raw.filter { !LYRICISH.containsMatchIn(it) }).distinct()
        var fetched = 0
        for (link in ordered) {
            if (fetched >= 3) break
            val host = hostOf(link) ?: continue
            fetched++
            val ua = if (host.startsWith("m.") || host.contains("m.blog") || host.contains("m.tistory")) UA_MOBILE else UA_DESKTOP
            val page = httpGet(link, ua) ?: continue
            if (titleHint.isNotBlank() && !LyricsParser.containsHint(page, titleHint)) continue
            val txt = LyricsParser.extractPageLyrics(page, titleHint)
            if (!LyricsParser.isValidLyrics(txt, 4, 40)) continue
            return okObject(txt, "Google 가사 · $host", link, matched)
        }
        return null
    }

    /**
     * Bugs(music.bugs.co.kr) 가사 직접 탐색.
     *  - 검색 페이지에서 트랙 ID 를 찾고
     *  - 웹 플레이어 가사 JSON(https://music.bugs.co.kr/player/lyrics/N/{id}) → 실패 시 트랙 페이지의 <xmp> 가사
     */
    private fun tryBugs(query: String, titleHint: String, matched: JSONObject): JSONObject? {
        val searchUrl = "https://music.bugs.co.kr/search/integrated?q=" + enc(query)
        val html = httpGet(searchUrl, UA_DESKTOP) ?: return null
        val snippets = LinkedHashMap<String, String>()
        val re = Regex("""(?i)(?:https?://music\.bugs\.co\.kr)?/track/(\d+)""")
        for (m in re.findAll(html)) {
            val id = m.groupValues[1]
            if (snippets.containsKey(id)) continue
            val st = maxOf(0, m.range.first - 400)
            val en = minOf(html.length, m.range.last + 700)
            snippets[id] = html.substring(st, en)
        }
        if (snippets.isEmpty()) return null
        val hinted = snippets.filterValues { titleHint.isBlank() || LyricsParser.containsHint(it, titleHint) }.keys
        val ordered = (if (hinted.isNotEmpty()) hinted else snippets.keys).take(4)
        var tries = 0
        for (id in ordered) {
            if (tries >= 3) break
            tries++
            val jsonUrl = "https://music.bugs.co.kr/player/lyrics/N/$id"
            val body = httpGet(jsonUrl, UA_DESKTOP, "application/json, text/plain, */*", referer = "https://music.bugs.co.kr/")
            if (body != null) {
                val lyr = try { JSONObject(body).optString("lyrics", "") } catch (e: Exception) { "" }
                val cleaned = LyricsParser.cleanLyricLines(lyr)
                if (LyricsParser.isValidLyrics(cleaned, 3, 24)) {
                    return okObject(cleaned, "Bugs 가사", "https://music.bugs.co.kr/track/$id", matched)
                }
            }
            val trackUrl = "https://music.bugs.co.kr/track/$id"
            val page = httpGet(trackUrl, UA_DESKTOP) ?: continue
            if (titleHint.isNotBlank() && !LyricsParser.containsHint(page, titleHint)) continue
            val txt = LyricsParser.extractPageLyrics(page, titleHint)
            if (LyricsParser.isValidLyrics(txt, 4, 40)) {
                return okObject(txt, "Bugs 가사", trackUrl, matched)
            }
        }
        return null
    }

    /** 검색 결과 페이지에서 링크를 뽑아 상위 3개 페이지를 열어 가사 본문을 정제 추출합니다. */
    private fun trySearchFollow(searchUrl: String, ua: String, titleHint: String, label: String, matched: JSONObject): JSONObject? {
        val html = httpGet(searchUrl, ua) ?: return null
        val links = extractResultLinks(html)
        if (links.isEmpty()) return null
        var fetched = 0
        for (link in links) {
            if (fetched >= 3) break
            val host = hostOf(link) ?: continue
            fetched++
            val page = httpGet(link, if (host.contains("m.blog") || host.contains("m.tistory")) UA_MOBILE else UA_DESKTOP) ?: continue
            // 엉뚱한 곡 페이지 거르기: 페이지 안에 곡명이 있어야 합니다
            if (titleHint.isNotBlank() && !LyricsParser.containsHint(page, titleHint)) continue
            val txt = LyricsParser.extractPageLyrics(page, titleHint)
            if (!LyricsParser.isValidLyrics(txt, 4, 40)) continue
            return okObject(txt, "$label · $host", link, matched)
        }
        return null
    }

    private fun extractResultLinks(html: String): List<String> {
        val out = LinkedHashMap<String, String>()   // url → 정렬 점수 키
        fun add(raw: String?) {
            if (raw.isNullOrBlank()) return
            var u = LyricsParser.htmlUnescape(raw.trim())
            // Google 리다이렉트(/url?q=...)의 값은 이미 디코딩돼 들어옵니다
            if (u.startsWith("/url?q=")) u = u.substring(7).substringBefore("&")
            if (u.startsWith("http://") || u.startsWith("https://")) {
                if (SKIP_HOSTS.any { u.contains(it, ignoreCase = true) }) return
                if (u.contains("google.com/") || u.contains("gstatic")) return
                out.putIfAbsent(u, u)
            }
        }
        // Google: /url?q=...  (HTML 엔티티 &amp; 포함)
        Regex("""/url\?q=([^"'&<>]+)""").findAll(html).forEach { add(it.groupValues[1]) }
        // 일반 링크 href="https://..."  / Daum data-href
        Regex("""(?:href|data-href)="(https?://[^"<>]+)""").findAll(html).forEach { m ->
            add(m.groupValues[1])
        }
        // Bing 리다이렉트(ck/a) 안의 base64 URL 은 건너뛰고, 눈에 보이는 직접 링크만 사용
        val list = out.keys.toList()
        val preferred = list.filter { LYRICISH.containsMatchIn(it) }
        val others = list.filter { !LYRICISH.containsMatchIn(it) }
        return (preferred + others).distinct().take(8)
    }

    private fun hostOf(url: String): String? = try {
        val h = URL(url).host ?: return null
        h.removePrefix("www.").lowercase()
    } catch (e: Exception) { null }

    /* ------------------------------------------------------------------ HTTP */

    private fun enc(s: String): String = try { URLEncoder.encode(s, "UTF-8") } catch (e: Exception) { s }

    private fun httpGet(url: String, ua: String, accept: String = "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", referer: String? = null): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 6500
                readTimeout = 9500
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", ua)
                setRequestProperty("Accept", accept)
                setRequestProperty("Accept-Language", "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.6")
                setRequestProperty("Cache-Control", "no-cache")
                if (!referer.isNullOrBlank()) runCatching { setRequestProperty("Referer", referer) }
            }
            val code = conn.responseCode
            if (code !in 200..299) return null
            val ctype = conn.contentType ?: ""
            val bytes = conn.inputStream.use { input ->
                val bos = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                while (total < MAX_BYTES) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    val take = minOf(n, MAX_BYTES - total)
                    bos.write(buf, 0, take)
                    total += take
                }
                bos.toByteArray()
            }
            decodeBody(bytes, ctype)
        } catch (e: Exception) {
            Log.d(TAG, "HTTP 실패: ${url.substringBefore('?')} (${e.message})")
            null
        } finally {
            runCatching { conn?.disconnect() }
        }
    }

    private fun decodeBody(bytes: ByteArray, contentType: String): String {
        var charset = Regex("""(?i)charset=([\w\-]+)""").find(contentType)?.groupValues?.get(1)
        if (charset.isNullOrBlank()) {
            val head = String(bytes, 0, minOf(bytes.size, 4096), Charsets.ISO_8859_1)
            charset = Regex("""(?i)<meta[^>]+charset=["']?([\w\-]+)""").find(head)?.groupValues?.get(1)
        }
        val cs = try { if (!charset.isNullOrBlank()) java.nio.charset.Charset.forName(charset) else Charsets.UTF_8 } catch (e: Exception) { Charsets.UTF_8 }
        var text = String(bytes, cs)
        if (text.contains('\uFFFD') && cs != Charsets.UTF_8) {
            runCatching { String(bytes, Charsets.UTF_8) }.getOrNull()?.let { if (!it.contains('\uFFFD')) text = it }
        } else if (text.contains('\uFFFD')) {
            runCatching { String(bytes, charset("EUC-KR")) }.getOrNull()?.let { if (!it.contains('\uFFFD')) text = it }
        }
        return text
    }
}
