package net.twinpako.usbaudioplayer

import java.text.Normalizer

/**
 * 가사 검색·정제 추출의 순수 문자열 엔진 (Android 의존성 없음 — JVM에서 그대로 단위 시험 가능).
 *
 *  - 지저분한 파일명/제목/가수 정리
 *      "03. [2024] 이문세 - 광화문 연가 (Live Ver.) [320k].mp3"
 *         → artist "이문세", title "광화문 연가"
 *  - 검색 결과 페이지(구글·네이버 등) HTML에서 광고·메뉴·스크립트·저작권 문구를 걷어내고
 *    '실제 가사 본문 줄'만 잘라냅니다.
 */
object LyricsParser {

    private val EXT_RE = Regex("""\.(flac|wav|wave|aiff|aif|aifc|m4a|mp4|mp3|ogg|oga|opus|aac|alac|wma|zip)$""", RegexOption.IGNORE_CASE)
    private val NOISE = Regex("""(?:live|라이브|remaster(?:ed)?|리마스터(?:드|링|된)?|ver\.?|version|official|mv|m/v|뮤직\s*비디오|뮤비|가사|lyrics?|inst\.?|instrumental|mr|반주|320\s*k(?:bps)?|kbps|flac|wav|mp3|m4a|hi-?res|고음질|hd|4k|full|audio|오디오|radio\s*edit|edit|acoustic|어쿠스틱|cover|커버|feat\.?|ft\.?|with|prod\.?|ost(?:\s*part)?|single|stage|무대|방송|직캠|fancam|세로|가로)""", RegexOption.IGNORE_CASE)
    private val YEAR_ONLY = Regex("""^(?:19[5-9]\d|20[0-4]\d)(?:년?(?:\s*\d{1,2}월(?:\s*\d{1,2}일)?)?)?$""")
    private val QUALITY_ONLY = Regex("""^(?:\d{2,4}\s*k(?:bps)?|kbps|\d+(?:\.\d+)?\s*(?:k|khz|hz)|flac|wav|mp3|m4a|alac|aac|ogg|opus|hi-?res|고음질|hd|4k|lq|hq)$""", RegexOption.IGNORE_CASE)
    private val BRACKET = Regex("""[\(\[\{（【〔<＜]([^\(\)\[\]\{\}（）【】〔〕<>＜＞]{0,60})[\)\]\}）】〕>＞]""")
    private val TRACK_LEAD = Regex("""^\s*(?:\[\s*\d{1,3}\s*\]|\(\s*\d{1,3}\s*\))\s*[\s._\-–—:)]*""")
    private val TRACK_LEAD2 = Regex("""^\s*\d{1,3}\s*(?:[._)\-–—:]\s*|\s+)(?=\D)""")
    private val EMOJI = Regex("""[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{FE0F}]""")
    private val PUNCT = Regex("""[★☆♥♡♪♬♩#@&*~^_`"'“”‘’<>\[\]{}|\\/]+""")
    private val SPACES = Regex("""\s+""")
    private val EDGE = Regex("""^[\s\-–—:·•.,]+|[\s\-–—:·•.,]+$""")
    private val FEAT_TAIL = Regex("""\s*(?:feat\.?|ft\.?|with)\s+[-A-Za-z0-9가-힣].*$""", RegexOption.IGNORE_CASE)
    private val TRAIL_NOISE = Regex("""\s*[-–—:·]?\s*(?:가사|lyrics?|official(?:\s*(?:mv|audio|video))?|뮤직\s*비디오|뮤비|audio|고음질|320\s*k(?:bps)?|flac|wav|mp3|live|라이브|remaster(?:ed)?|리마스터)\s*$""", RegexOption.IGNORE_CASE)
    private val ARTIST_SPLIT = Regex("""\s*(?:feat\.?|ft\.?|&|,|/| x |×|와\s|과\s)\s*""", RegexOption.IGNORE_CASE)

    /* 가사가 아닌 줄 — 저작권·메뉴·곡정보·광고 */
    private val LINE_NOISE = Regex("""(?:저작권|무단\s*(?:복제|전재|배포|사용)|복제\s*금지|배포\s*금지|copyright|all\s+rights\s+reserved|©|Ⓒ|가사\s*제공|제공\s*[:：]|출처\s*[:：]|기사\s*제보|광고\s*[:：]?|로그인|회원가입|댓글|공유하기|신고하기|좋아요|구독|플레이리스트|앨범\s*정보|발매일|곡\s*정보|관련\s*검색|많이\s*본|추천\s*가사|이\s*곡의\s*가사|가수\s*[:：]|아티스트\s*[:：]|작사\s*[:：]?|작곡\s*[:：]?|편곡\s*[:：]?|재생\s*목록|바로\s*재생|듣기|구매하기|MP3|FLAC|가사\s*더보기|가사\s*정보|^더\s*보기$|^접기$|^펼치기$|^가사$|^lyrics?$|^뮤직비디오$|^\d{1,2}:\d{2}(?::\d{2})?$|^(?:곡|노래)\s*정보$|^[가-힣]{1,6}\s*(?:뮤직|음악|엔터테인먼트)$)""", RegexOption.IGNORE_CASE)
    private val URLISH = Regex("""(?:https?://|www\.|\.com\b|\.co\.kr\b|\.net\b|\.org\b)""", RegexOption.IGNORE_CASE)
    private val MENU_WORDS = setOf(
        "홈", "메뉴", "검색", "로그인", "회원가입", "장바구니", "마이페이지", "고객센터", "이용약관",
        "개인정보처리방침", "공지사항", "뉴스", "스포츠", "연예", "경제", "쇼핑", "동영상", "이미지", "지도",
        "전체메뉴", "본문 바로가기", "메뉴 바로가기", "바로가기", "닫기", "열기", "목록", "이전", "다음",
        "재생", "일시정지", "좋아요", "공유", "더보기", "접기", "펼치기", "가사", "Lyrics", "LYRICS",
        "Genius", "genius", "Musixmatch", "musixmatch", "Melon", "melone", "지니뮤직", "벅스", "Bugs", "FLO"
    )

    fun nfkc(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFKC)

    private fun isNoiseBracket(inner: String): Boolean {
        val x = nfkc(inner).trim()
        if (x.isEmpty()) return true
        if (YEAR_ONLY.matches(x)) return true
        if (QUALITY_ONLY.matches(x)) return true
        if (Regex("""^[\d\s._\-~+,/]+$""").matches(x)) return true
        return NOISE.containsMatchIn(x)
    }

    fun stripNoiseBrackets(s: String): String {
        var out = s
        repeat(8) {
            val next = BRACKET.replace(out) { m -> if (isNoiseBracket(m.groupValues[1])) " " else m.value }
            if (next == out) return out
            out = next
        }
        return out
    }

    private fun stripTrackNumber(s: String): String =
        TRACK_LEAD2.replace(TRACK_LEAD.replace(s.trim(), ""), "").trim()

    private fun stripEmojiPunct(s: String): String = PUNCT.replace(EMOJI.replace(s, " "), " ")

    fun tidy(s: String): String = EDGE.replace(SPACES.replace(s, " "), "").trim()

    fun hasChar(s: String): Boolean = Regex("""[가-힣a-zA-Z0-9]""").containsMatchIn(s)

    fun cleanTitle(raw: String): String {
        var t = nfkc(raw).replace(EXT_RE, "")
        t = stripTrackNumber(t)
        t = stripNoiseBrackets(t)
        t = stripTrackNumber(t)
        t = FEAT_TAIL.replace(t, " ")
        repeat(3) {
            val nx = TRAIL_NOISE.replace(t, "")
            if (nx != t) t = nx
        }
        return tidy(stripEmojiPunct(t))
    }

    fun cleanArtist(raw: String): String {
        var a = stripNoiseBrackets(nfkc(raw))
        a = Regex("""\s*[-–—]\s*topic\s*$""", RegexOption.IGNORE_CASE).replace(a, " ")
        a = a.split(ARTIST_SPLIT)[0]
        return tidy(stripEmojiPunct(a))
    }

    /** 파일명/제목 문자열에서 (가수, 곡명)을 뽑습니다. */
    fun parseArtistTitle(raw: String): Pair<String, String> {
        var base = nfkc(raw).replace(EXT_RE, "")
        base = base.substringAfterLast('/')
        var work = stripTrackNumber(stripNoiseBrackets(base))
        work = Regex("""^\s*(?:(?:19[5-9]|20[0-4])\d\s*[-._:)]\s*)+""").replace(work, "")
        work = tidy(work)
        var artist = ""
        var title = work
        val parts = work.split(Regex("""\s+[-–—~]\s+"""))
        if (parts.size >= 2) {
            artist = parts[0]
            title = parts.drop(1).joinToString(" - ")
        } else {
            val m = Regex("""^(.+?)\s*[-–—_]\s*(.+)$""").find(work)
            if (m != null && hasChar(m.groupValues[1]) && hasChar(m.groupValues[2])) {
                artist = m.groupValues[1]
                title = m.groupValues[2]
            }
        }
        artist = cleanArtist(artist)
        val cleanedTitle = cleanTitle(title).ifEmpty { cleanTitle(work) }
        return Pair(artist, cleanedTitle)
    }

    /** 가사 검색에 넘길 핵심 검색어: '가수 + 곡명' */
    fun buildQuery(artist: String, title: String, q: String): Pair<String, String> {
        var a = cleanArtist(artist)
        var t = cleanTitle(title)
        if (a.isEmpty() && t.isEmpty() && q.isNotBlank()) {
            val p = parseArtistTitle(q)
            a = p.first
            t = p.second.ifEmpty { tidy(nfkc(q)) }
        } else if (a.isEmpty() && q.isNotBlank()) {
            val ql = tidy(nfkc(q)).lowercase()
            val al = t.lowercase()
            // 검색어가 "가수 곡명"인데 가수만 비어 있으면 곡명 앞부분을 가수로 추정하지 않고 그대로 씁니다
            if (t.isEmpty()) t = tidy(nfkc(q))
            if (ql == al) { /* keep */ }
        }
        return Pair(a, t)
    }

    fun googleSearchUrl(q: String): String =
        "https://www.google.com/search?q=" + java.net.URLEncoder.encode("$q 가사", "UTF-8") + "&hl=ko&num=10"

    fun youtubeKaraokeUrl(artist: String, title: String): String {
        val base = tidy(listOf(artist, title).filter { it.isNotBlank() }.joinToString(" "))
        val q = if (base.contains("노래방") || base.contains("가사")) base else "$base 노래방 가사"
        return "https://www.youtube.com/results?search_query=" + java.net.URLEncoder.encode(q, "UTF-8")
    }

    /* ------------------------------------------------------------------ HTML 정제 */

    private val ENTITIES = mapOf(
        "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to " ",
        "rsquo" to "’", "lsquo" to "‘", "rdquo" to "”", "ldquo" to "“", "hellip" to "…",
        "mdash" to "—", "ndash" to "–", "middot" to "·", "times" to "×", "copy" to "©",
        "reg" to "®", "trade" to "™", "bull" to "•", "ensp" to " ", "emsp" to " ", "thinsp" to " "
    )

    fun htmlUnescape(input: String): String {
        if (input.indexOf('&') < 0) return input
        var out = input
        out = Regex("""&#x([0-9a-fA-F]{1,6});""").replace(out) { m ->
            val cp = m.groupValues[1].toIntOrNull(16) ?: return@replace m.value
            if (Character.isValidCodePoint(cp)) String(Character.toChars(cp)) else m.value
        }
        out = Regex("""&#(\d{1,7});""").replace(out) { m ->
            val cp = m.groupValues[1].toIntOrNull() ?: return@replace m.value
            if (Character.isValidCodePoint(cp)) String(Character.toChars(cp)) else m.value
        }
        out = Regex("""&([a-zA-Z]{2,8});""").replace(out) { m ->
            ENTITIES[m.groupValues[1].lowercase()] ?: m.value
        }
        return out
    }

    /** HTML 조각을 줄바꿈이 살아있는 순수 텍스트로 바꿉니다(<br>, 블록 태그 → 개행). */
    fun htmlFragmentToText(fragment: String): String {
        var h = fragment
        h = Regex("""(?is)<(script|style|noscript|svg|iframe|template)\b[^>]*>.*?</\1>""").replace(h, "\n")
        h = Regex("""(?is)<!--.*?-->""").replace(h, "\n")
        h = Regex("""(?i)<br\s*/?>""").replace(h, "\n")
        h = Regex("""(?i)</(p|div|li|h[1-6]|tr|section|article|blockquote|dd|dt|pre)>""").replace(h, "\n")
        h = Regex("""<[^>]+>""").replace(h, " ")
        return htmlUnescape(h)
    }

    /** 문서 전체에서 스크립트·스타일·내비게이션 등을 걷어낸 텍스트 */
    fun documentToText(html: String): String {
        var h = html
        for (tag in listOf("script", "style", "noscript", "svg", "iframe", "template", "nav", "header", "footer", "aside", "form", "button", "select", "textarea")) {
            h = Regex("""(?is)<$tag\b[^>]*>.*?</$tag>""").replace(h, "\n")
        }
        h = Regex("""(?is)<!--.*?-->""").replace(h, "\n")
        h = Regex("""(?i)<br\s*/?>""").replace(h, "\n")
        h = Regex("""(?i)</(p|div|li|h[1-6]|tr|section|article|blockquote|dd|dt|pre|title)>""").replace(h, "\n")
        h = Regex("""<[^>]+>""").replace(h, " ")
        return htmlUnescape(h)
    }

    /** openIdx의 여는 태그부터 짝이 맞는 닫는 태그까지(중첩 div 대응) 잘라냅니다. */
    private fun extractElementAt(html: String, openIdx: Int): String {
        if (openIdx < 0 || openIdx >= html.length) return ""
        val tagMatch = Regex("""^<([a-zA-Z0-9]+)""").find(html.substring(openIdx, minOf(html.length, openIdx + 40))) ?: return ""
        val tag = tagMatch.groupValues[1].lowercase()
        val openRe = Regex("""(?i)<$tag\b[^>]*>""")
        val closeRe = Regex("""(?i)</$tag\s*>""")
        var depth = 0
        var pos = openIdx
        val endLimit = minOf(html.length, openIdx + 260000)
        while (pos < endLimit) {
            val no = openRe.find(html, pos)
            val nc = closeRe.find(html, pos)
            if (nc == null) return ""
            if (no != null && no.range.first < nc.range.first) {
                depth++
                pos = no.range.first + 1
            } else {
                depth--
                if (depth == 0) return html.substring(openIdx, nc.range.last + 1)
                pos = nc.range.first + 1
            }
        }
        return ""
    }

    private val CONTAINER_HINTS = listOf(
        "data-lyrics-container", "_content_text", "area_song_lyric", "songLyrics", "lyric-content",
        "lyrics-content", "id=\"lyric", "class=\"lyric", "class=\"lyrics", "id=\"lyrics", "class=\"song-lyric",
        "class=\"lyric_box", "class=\"txt_lyric", "class=\"lyrics_txt", "class=\"box-lyric", "class=\"lyrics_area",
        "class=\"lyric_area", "id=\"songLyrics"
    )

    /** 클래스/속성에 lyric 힌트가 있는 컨테이너(중첩 div 포함)를 찾아 텍스트를 뽑습니다. */
    fun extractContainerText(html: String): String {
        for (hint in CONTAINER_HINTS) {
            var from = 0
            var tries = 0
            while (tries < 3) {
                val idx = html.indexOf(hint, from, ignoreCase = true)
                if (idx < 0) break
                tries++
                from = idx + hint.length
                val lt = html.lastIndexOf('<', idx)
                if (lt < 0 || idx - lt > 400) continue
                val tag = html.substring(lt, minOf(html.length, lt + 12)).lowercase()
                if (!(tag.startsWith("<div") || tag.startsWith("<p") || tag.startsWith("<section") || tag.startsWith("<article") || tag.startsWith("<span"))) continue
                val block = extractElementAt(html, lt)
                if (block.isEmpty()) continue
                val cleaned = cleanLyricLines(htmlFragmentToText(block))
                if (isValidLyrics(cleaned, 3, 24)) return cleaned
            }
        }
        return ""
    }

    /** 네이버 검색의 '가사정보' 패널만 콕 집어 뽑습니다. */
    fun extractNaverPanel(html: String): String {
        val marker = html.indexOf("_cm_content_area_song_lyric")
        val searchFrom = if (marker >= 0) marker else 0
        val spanEnd = minOf(html.length, searchFrom + 40000)
        val scope = if (marker >= 0) html.substring(searchFrom, spanEnd) else html
        val pRegex = Regex("""(?is)<p\b[^>]*_content_text[^>]*>(.*?)</p>""")
        val candidates = pRegex.findAll(scope).map { it.groupValues[1] }.toList()
        for (inner in candidates.sortedByDescending { it.length }) {
            val txt = cleanLyricLines(htmlFragmentToText(inner))
            if (isValidLyrics(txt, 3, 24)) return txt
        }
        // 백업: _content_text 클래스가 아니어도 lyric 힌트 컨테이너
        return extractContainerText(scope)
    }

    /**
     * 구글 검색 결과에 렌더링된 '구글 내장 가사 박스'를 추출합니다.
     *  - div[data-lyricid] / div[data-attrid*="lyrics"] 같은 컨테이너
     *  - div[jsname="YS01Ge"] 줄들 (구글 가사 박스의 한 줄 한 줄)
     * 광고·출처 표기 등 잡음 줄은 cleanLyricLines 가 걷어냅니다.
     */
    fun extractGoogleLyricsBox(html: String): String {
        if (html.isBlank()) return ""
        // 구글 가사 박스는 한 줄 = 한 div 라서 마크업 줄바꿈으로 생기는 빈 줄은 걷어냅니다.
        fun compact(t: String): String = t.replace("\r", "").split('\n')
            .map { it.trim() }.filter { it.isNotEmpty() }.joinToString("\n")
        // 1) data-lyricid / data-attrid="...lyrics..." 컨테이너
        for (attr in listOf("data-lyricid", "data-attrid")) {
            var from = 0
            var tries = 0
            while (tries < 8) {
                val idx = html.indexOf(attr, from, ignoreCase = true)
                if (idx < 0) break
                tries++
                from = idx + attr.length
                if (attr == "data-attrid") {
                    val seg = html.substring(idx, minOf(html.length, idx + 90)).lowercase()
                    if (!seg.contains("lyric")) continue
                }
                val lt = html.lastIndexOf('<', idx)
                if (lt < 0 || idx - lt > 600) continue
                val block = extractElementAt(html, lt)
                if (block.isEmpty()) continue
                val txt = compact(cleanLyricLines(htmlFragmentToText(block)))
                if (isValidLyrics(txt, 3, 24)) return txt
            }
        }
        // 2) jsname="YS01Ge" 줄들 (컨테이너를 못 찾았을 때) — WebView 추출기가 합쳐 준 mw-gl-line 도 같게 처리
        val lines = Regex("""(?is)<(div|span)[^>]*(?:jsname\s*=\s*["']YS01Ge["']|class\s*=\s*["'][^"']*mw-gl-line[^"']*["'])[^>]*>(.*?)</\1>""").findAll(html)
            .map { htmlFragmentToText(it.groupValues[2]).trim() }
            .filter { it.isNotEmpty() }
            .joinToString("\n")
        val fromLines = compact(cleanLyricLines(lines))
        if (isValidLyrics(fromLines, 3, 24)) return fromLines
        return ""
    }

    /** 일반 웹 페이지: 알려진 가사 컨테이너 → 문서 전체의 '가사' 이후 본문 순으로 시도 */
    fun extractPageLyrics(html: String, titleHint: String): String {
        // Bugs 등 일부 음악 사이트는 <xmp> 안에 가사를 그대로 담습니다
        val xmp = Regex("""(?is)<xmp\b[^>]*>(.*?)</xmp>""").find(html)?.groupValues?.get(1)
        if (xmp != null) {
            val t = cleanLyricLines(htmlFragmentToText(xmp))
            if (isValidLyrics(t, 3, 24)) return t
        }
        val fromContainer = extractContainerText(html)
        if (isValidLyrics(fromContainer, 4, 32)) return fromContainer
        val doc = documentToText(html)
        val lines = doc.replace("\r", "").split('\n').map { it.replace('\u00A0', ' ').replace(Regex("""[ \t]+"""), " ").trim() }
        // '가사' / 'LYRICS' 제목 줄이 있으면 그 뒤부터
        var startAt = 0
        for (i in 0 until minOf(lines.size, 800)) {
            val l = lines[i]
            if (l == "가사" || l.equals("LYRICS", true) || l.equals("Lyrics", true) || l == "가사 정보" || l == "노래 가사") { startAt = i + 1; break }
        }
        val tail = lines.subList(startAt, lines.size).joinToString("\n")
        val cleaned = cleanLyricLines(tail)
        return if (isValidLyrics(cleaned, 6, 60)) cleaned else ""
    }

    fun isValidLyrics(text: String, minLines: Int = 3, minChars: Int = 24): Boolean {
        if (text.isBlank()) return false
        val ne = text.split('\n').map { it.trim() }.filter { it.isNotEmpty() }
        if (ne.size < minLines) return false
        if (ne.joinToString("").replace(SPACES, "").length < minChars) return false
        return true
    }

    /** 광고·메뉴·저작권·빈 줄 정리 — 사람이 읽을 가사 본문 줄만 남깁니다. */
    fun cleanLyricLines(text: String): String {
        val raw = text.replace("\r\n", "\n").replace('\r', '\n').split('\n')
        val out = ArrayList<String>()
        for (lineRaw in raw) {
            var line = lineRaw.replace('\u00A0', ' ').replace(Regex("""[ \t]+"""), " ").trim()
            if (line.isEmpty()) {
                if (out.isNotEmpty() && out[out.size - 1] != "") out.add("")
                continue
            }
            if (LINE_NOISE.containsMatchIn(line)) continue
            if (Regex("""^[-=_*·•]{2,}$""").matches(line)) continue
            if (URLISH.containsMatchIn(line)) continue
            if (MENU_WORDS.contains(line)) continue
            if (line.length > 140 && !line.take(20).contains(' ')) continue
            if (line.length > 120) continue
            if (out.size >= 2 && out[out.size - 1] == line && out[out.size - 2] == line) continue
            out.add(line)
            if (out.size >= 240) break
        }
        while (out.isNotEmpty() && out[0].isEmpty()) out.removeAt(0)
        while (out.isNotEmpty() && out[out.size - 1].isEmpty()) out.removeAt(out.size - 1)
        val ne = out.filter { it.isNotEmpty() }
        if (ne.size < 3) return ""
        if (ne.joinToString("").replace(SPACES, "").length < 24) return ""
        return out.joinToString("\n")
    }

    /** HTML 문서 안에 곡명/가수 단서가 있는지(엉뚱한 노래 페이지를 거르는 용도). */
    fun containsHint(html: String, hint: String): Boolean {
        if (hint.isBlank()) return true
        val key = normalKey(hint)
        if (key.length < 2) return true
        return normalKey(html).contains(key)
    }

    fun normalKey(s: String): String = nfkc(s).lowercase().replace(Regex("""[^\p{L}\p{N}]"""), "")
}
