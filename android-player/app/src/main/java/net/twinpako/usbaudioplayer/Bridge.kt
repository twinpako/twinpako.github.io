package net.twinpako.usbaudioplayer

import android.webkit.JavascriptInterface

/**
 * 웹 플레이어(assets/index.html)와 네이티브 사이의 다리.
 * 웹 버전(GitHub Pages)에서는 이 객체가 없으므로 플레이어는 평소처럼 동작합니다.
 */
class Bridge(private val act: MainActivity) {

    @JavascriptInterface
    fun isAndroid(): Boolean = true

    @JavascriptInterface
    fun pickFolder() = act.pickFolder()

    @JavascriptInterface
    fun hasFolder(): Boolean = Library.isSaved(act)

    @JavascriptInterface
    fun folderName(): String = Library.folderName

    @JavascriptInterface
    fun rescan() = act.rescan()

    @JavascriptInterface
    fun clearLibrary() = act.clearLibrary()

    @JavascriptInterface
    fun setPlaying(playing: Boolean) = act.setPlaying(playing)

    @JavascriptInterface
    fun moveToBack() = act.moveToBack()

    @JavascriptInterface
    fun status(): String = act.statusJson()

    @JavascriptInterface
    fun version(): String = "1.2"

    /** 유튜브 노래방·Google 가사 검색 같은 외부 링크를 외부 앱/브라우저로 깔끔하게 엽니다. */
    @JavascriptInterface
    fun openExternal(url: String) = act.openExternal(url)

    /** 3차 가사 소스(Google 백그라운드 WebView·네이버·Bugs 등) 본문 정제 추출 — Dispatchers.IO 백그라운드에서 실행되고 결과는 이벤트로 옵니다. */
    @JavascriptInterface
    fun fetchLyrics(reqId: String, artist: String, title: String, album: String, duration: String, q: String) {
        LyricsFetcher.fetchAsync(reqId, artist, title, album, duration.toLongOrNull() ?: 0L, q)
    }

    /** 아직 태그를 읽지 않은 곡 하나만 그때그때 읽습니다. */
    @JavascriptInterface
    fun enrichTrack(id: String) = act.enrichTrack(id)
}
