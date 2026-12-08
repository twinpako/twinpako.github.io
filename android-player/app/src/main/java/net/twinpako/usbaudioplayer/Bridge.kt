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
    fun version(): String = "1.0"
}
