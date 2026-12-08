package net.twinpako.usbaudioplayer

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.Log
import android.util.LruCache
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.Executors

/**
 * 127.0.0.1 전용 로컬 HTTP 서버.
 *  - /                : assets/index.html (앱 화면 — 웹 플레이어와 같은 출처에서 열려 CORS 문제가 없음)
 *  - /track?id=..     : 음원 스트리밍 (Accept-Ranges / 206 Partial Content — 탐색 가능)
 *  - /lrc?id=..       : .lrc 가사 텍스트
 *  - /art?id=..       : 파일에 내장된 앨범아트
 *  - /file?id=..      : 폴더 커버 이미지 등 일반 파일
 *  - /library.json    : 스캔 결과 캐시
 *  - /status          : 스캔 진행 상황
 */
class StreamServer(private val appCtx: Context) {

    private companion object {
        const val TAG = "UAP.Http"
        const val BASE_PORT = 8731
        const val PORT_TRIES = 24
    }

    private var serverSocket: ServerSocket? = null
    private val pool = Executors.newFixedThreadPool(8)
    private val artCache = object : LruCache<String, ByteArray>(6 * 1024 * 1024) {
        override fun sizeOf(key: String, value: ByteArray): Int = value.size
    }

    var port: Int = 0
        private set

    fun start(): Int {
        val addr = InetAddress.getByName("127.0.0.1")
        for (p in BASE_PORT until BASE_PORT + PORT_TRIES) {
            try {
                serverSocket = ServerSocket(p, 64, addr)
                port = p
                break
            } catch (e: Exception) {
                // 다른 앱이 쓰는 포트면 다음 포트로
            }
        }
        val ss = serverSocket ?: return 0
        Thread({
            while (!ss.isClosed) {
                try {
                    val client = ss.accept()
                    pool.execute {
                        try {
                            handle(client)
                        } catch (e: Exception) {
                            Log.d(TAG, "연결 처리 중 오류: ${e.message}")
                        } finally {
                            runCatching { client.close() }
                        }
                    }
                } catch (e: Exception) {
                    if (!ss.isClosed) Log.d(TAG, "accept 오류: ${e.message}")
                }
            }
        }, "uapp-http").apply { isDaemon = true }.start()
        return port
    }

    fun stop() {
        runCatching { serverSocket?.close() }
        pool.shutdownNow()
    }

    /* --------------------------------------------------------------- routing */

    private fun handle(socket: Socket) {
        socket.soTimeout = 20000
        val inp = BufferedInputStream(socket.getInputStream(), 16 * 1024)
        val out = BufferedOutputStream(socket.getOutputStream(), 64 * 1024)

        val requestLine = readLine(inp) ?: return
        val parts = requestLine.split(" ")
        if (parts.size < 2) return
        val method = parts[0].uppercase()
        val target = parts[1]

        var rangeHeader: String? = null
        while (true) {
            val line = readLine(inp) ?: break
            if (line.isEmpty()) break
            val idx = line.indexOf(':')
            if (idx > 0) {
                val name = line.substring(0, idx).trim().lowercase()
                val value = line.substring(idx + 1).trim()
                if (name == "range") rangeHeader = value
            }
        }

        val path = target.substringBefore('?')
        val query = parseQuery(target.substringAfter('?', ""))
        val headOnly = method == "HEAD"

        when {
            path == "/" || path == "/index.html" -> serveAsset(out, "index.html", "text/html; charset=utf-8", headOnly)
            path == "/library.json" -> serveBytes(
                out, "application/json; charset=utf-8",
                Library.cacheJson(appCtx).toByteArray(Charsets.UTF_8), headOnly
            )
            path == "/status" -> serveStatus(out, headOnly)
            path == "/ping" -> serveBytes(out, "text/plain; charset=utf-8", "ok".toByteArray(), headOnly)
            path == "/track" -> {
                val id = query["id"]
                val uri = if (id != null) Library.uriOf(id) else null
                if (uri == null || id == null) notFound(out) else {
                    val rec = Library.track(id)
                    serveDocument(out, uri, mimeFor(rec?.name ?: ""), rangeHeader, headOnly, rec?.size ?: -1L)
                }
            }
            path == "/file" -> {
                val id = query["id"]
                val uri = if (id != null) Library.uriOf(id) else null
                if (uri == null) notFound(out) else {
                    val nm = query["name"] ?: displayName(uri)
                    serveDocument(out, uri, mimeFor(nm), rangeHeader, headOnly, -1L)
                }
            }
            path == "/lrc" -> {
                val id = query["id"]
                val uri = if (id != null) Library.uriOf(id) else null
                val text = if (uri == null) "" else readLyrics(uri)
                serveBytes(out, "text/plain; charset=utf-8", text.toByteArray(Charsets.UTF_8), headOnly)
            }
            path == "/art" -> {
                val id = query["id"]
                if (id == null) notFound(out) else serveArt(out, id, headOnly)
            }
            path == "/favicon.ico" -> serveBytes(out, "image/x-icon", ByteArray(0), headOnly)
            else -> {
                val asset = path.removePrefix("/")
                if (asset.isEmpty() || asset.contains("..")) notFound(out)
                else serveAsset(out, asset, mimeFor(asset), headOnly)
            }
        }
        runCatching { out.flush() }
    }

    private fun serveStatus(out: BufferedOutputStream, headOnly: Boolean) {
        val o = JSONObject()
        o.put("scanning", Library.scanning)
        o.put("done", Library.scanDone)
        o.put("total", Library.scanTotal)
        o.put("phase", Library.scanPhase)
        o.put("folder", Library.folderName)
        o.put("count", Library.tracks.size)
        o.put("hasFolder", Library.isSaved(appCtx))
        o.put("permission", Library.hasPermission(appCtx))
        serveBytes(out, "application/json; charset=utf-8", o.toString().toByteArray(Charsets.UTF_8), headOnly)
    }

    /* --------------------------------------------------------------- resourcess */

    private fun serveBytes(out: BufferedOutputStream, mime: String, bytes: ByteArray, headOnly: Boolean) {
        val sb = StringBuilder()
        sb.append("HTTP/1.1 200 OK\r\n")
        sb.append("Content-Type: ").append(mime).append("\r\n")
        sb.append("Content-Length: ").append(bytes.size).append("\r\n")
        sb.append("Cache-Control: no-store\r\n")
        sb.append("Access-Control-Allow-Origin: *\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.US_ASCII))
        if (!headOnly) out.write(bytes)
    }

    private fun notFound(out: BufferedOutputStream) {
        val body = "not found".toByteArray()
        val sb = StringBuilder()
        sb.append("HTTP/1.1 404 Not Found\r\n")
        sb.append("Content-Type: text/plain; charset=utf-8\r\n")
        sb.append("Content-Length: ").append(body.size).append("\r\n")
        sb.append("Cache-Control: no-store\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.US_ASCII))
        out.write(body)
    }

    private fun serveAsset(out: BufferedOutputStream, name: String, mime: String, headOnly: Boolean) {
        val bytes = try {
            appCtx.assets.open(name).use { it.readBytes() }
        } catch (e: Exception) {
            notFound(out)
            return
        }
        val sb = StringBuilder()
        sb.append("HTTP/1.1 200 OK\r\n")
        sb.append("Content-Type: ").append(mime).append("\r\n")
        sb.append("Content-Length: ").append(bytes.size).append("\r\n")
        sb.append("Cache-Control: no-store\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.US_ASCII))
        if (!headOnly) out.write(bytes)
    }

    /* ----------------------------------------------------------------- audio */

    private fun sizeOf(uri: Uri, hint: Long): Long {
        if (hint > 0) return hint
        var size = -1L
        try {
            appCtx.contentResolver.query(
                uri, arrayOf(android.provider.DocumentsContract.Document.COLUMN_SIZE),
                null, null, null
            )?.use { c -> if (c.moveToFirst() && !c.isNull(0)) size = c.getLong(0) }
        } catch (e: Exception) {
        }
        if (size > 0) return size
        try {
            appCtx.contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                if (afd.length > 0) size = afd.length
            }
        } catch (e: Exception) {
        }
        return size
    }

    private fun serveDocument(
        out: BufferedOutputStream,
        uri: Uri,
        mime: String,
        rangeHeader: String?,
        headOnly: Boolean,
        sizeHint: Long
    ) {
        val total = sizeOf(uri, sizeHint)
        var start = 0L
        var end = if (total > 0) total - 1 else -1L
        var partial = false

        if (rangeHeader != null && total > 0 && rangeHeader.startsWith("bytes=")) {
            val spec = rangeHeader.removePrefix("bytes=").split(",")[0].trim()
            val dash = spec.indexOf('-')
            if (dash >= 0) {
                val a = spec.substring(0, dash).trim()
                val b = spec.substring(dash + 1).trim()
                if (a.isEmpty()) {
                    val n = b.toLongOrNull() ?: 0L
                    start = maxOf(0L, total - n)
                } else {
                    start = a.toLongOrNull() ?: 0L
                    if (b.isNotEmpty()) {
                        val e = b.toLongOrNull()
                        if (e != null) end = minOf(total - 1, e)
                    }
                }
                partial = true
            }
        }

        if (total > 0 && (start >= total || start > end)) {
            val sb = StringBuilder()
            sb.append("HTTP/1.1 416 Range Not Satisfiable\r\n")
            sb.append("Content-Range: bytes */").append(total).append("\r\n")
            sb.append("Content-Length: 0\r\n")
            sb.append("Connection: close\r\n\r\n")
            out.write(sb.toString().toByteArray(Charsets.US_ASCII))
            return
        }

        val count: Long = if (total > 0) (end - start + 1) else -1L
        val sb = StringBuilder()
        if (partial && total > 0) {
            sb.append("HTTP/1.1 206 Partial Content\r\n")
            sb.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(total).append("\r\n")
            sb.append("Content-Length: ").append(count).append("\r\n")
        } else {
            sb.append("HTTP/1.1 200 OK\r\n")
            if (total > 0) sb.append("Content-Length: ").append(total).append("\r\n")
        }
        sb.append("Content-Type: ").append(mime).append("\r\n")
        sb.append("Accept-Ranges: bytes\r\n")
        sb.append("Cache-Control: no-store\r\n")
        sb.append("Access-Control-Allow-Origin: *\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.US_ASCII))
        if (headOnly) return

        val input: InputStream = try {
            appCtx.contentResolver.openInputStream(uri) ?: run { return }
        } catch (e: Exception) {
            Log.d(TAG, "열기 실패: $uri (${e.message})")
            return
        }
        input.use { streamRange(it, start, count, out) }
    }

    private fun streamRange(input: InputStream, start: Long, count: Long, out: OutputStream): Boolean {
        var toSkip = start
        while (toSkip > 0) {
            val skipped = try {
                input.skip(toSkip)
            } catch (e: Exception) {
                0L
            }
            if (skipped <= 0) {
                if (input.read() < 0) return false
                toSkip -= 1
            } else {
                toSkip -= skipped
            }
        }
        val buf = ByteArray(64 * 1024)
        var left = count
        while (count < 0 || left > 0) {
            val want = if (count < 0) buf.size else minOf(buf.size.toLong(), left).toInt()
            val n = input.read(buf, 0, want)
            if (n <= 0) break
            out.write(buf, 0, n)
            if (count >= 0) left -= n
        }
        return true
    }

    /* ------------------------------------------------------------------- art */

    private fun serveArt(out: BufferedOutputStream, id: String, headOnly: Boolean) {
        val cached = artCache.get(id)
        if (cached != null) {
            serveImage(out, cached, headOnly)
            return
        }
        val uri = Library.uriOf(id)
        if (uri == null) {
            notFound(out)
            return
        }
        var pic: ByteArray? = null
        val mmr = MediaMetadataRetriever()
        try {
            mmr.setDataSource(appCtx, uri)
            pic = mmr.embeddedPicture
        } catch (e: Exception) {
            Log.d(TAG, "앨범아트를 읽지 못함: $id (${e.message})")
        } finally {
            runCatching { mmr.release() }
        }
        if (pic == null) {
            notFound(out)
            return
        }
        artCache.put(id, pic)
        serveImage(out, pic, headOnly)
    }

    private fun serveImage(out: BufferedOutputStream, bytes: ByteArray, headOnly: Boolean) {
        val mime = when {
            bytes.size > 8 && bytes[0] == 0x89.toByte() && bytes[1] == 'P'.code.toByte() -> "image/png"
            bytes.size > 12 && bytes[0] == 'R'.code.toByte() && bytes[8] == 'W'.code.toByte() -> "image/webp"
            else -> "image/jpeg"
        }
        val sb = StringBuilder()
        sb.append("HTTP/1.1 200 OK\r\n")
        sb.append("Content-Type: ").append(mime).append("\r\n")
        sb.append("Content-Length: ").append(bytes.size).append("\r\n")
        sb.append("Cache-Control: max-age=86400\r\n")
        sb.append("Connection: close\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.US_ASCII))
        if (!headOnly) out.write(bytes)
    }

    /* --------------------------------------------------------------- helpers */

    private fun readLyrics(uri: Uri): String {
        val bytes = try {
            appCtx.contentResolver.openInputStream(uri)?.use { it.readBytes() }
        } catch (e: Exception) {
            null
        } ?: return ""
        var text = String(bytes, Charsets.UTF_8)
        if (text.contains('\uFFFD')) {
            runCatching { String(bytes, charset("EUC-KR")) }.getOrNull()?.let { if (!it.contains('\uFFFD')) text = it }
        }
        return text.removePrefix("\uFEFF")
    }

    private fun displayName(uri: Uri): String = try {
        appCtx.contentResolver.query(
            uri, arrayOf(android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME),
            null, null, null
        )?.use { c -> if (c.moveToFirst()) c.getString(0) else "" } ?: ""
    } catch (e: Exception) {
        ""
    }

    private fun mimeFor(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html; charset=utf-8"
        "js" -> "application/javascript; charset=utf-8"
        "json", "webmanifest" -> "application/json; charset=utf-8"
        "css" -> "text/css; charset=utf-8"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        "svg" -> "image/svg+xml"
        "ico" -> "image/x-icon"
        "flac" -> "audio/flac"
        "wav", "wave" -> "audio/wav"
        "mp3" -> "audio/mpeg"
        "m4a", "mp4", "alac" -> "audio/mp4"
        "aac" -> "audio/aac"
        "ogg", "oga", "opus" -> "audio/ogg"
        "aiff", "aif", "aifc" -> "audio/aiff"
        "wma" -> "audio/x-ms-wma"
        else -> "application/octet-stream"
    }

    private fun readLine(inp: InputStream): String? {
        val sb = StringBuilder()
        while (true) {
            val b = inp.read()
            if (b < 0) return if (sb.isEmpty()) null else sb.toString()
            if (b == '\n'.code) break
            if (b != '\r'.code) sb.append(b.toChar())
            if (sb.length > 8192) break
        }
        return sb.toString()
    }

    private fun parseQuery(q: String): Map<String, String> {
        if (q.isEmpty()) return emptyMap()
        val m = HashMap<String, String>()
        for (pair in q.split('&')) {
            if (pair.isEmpty()) continue
            val i = pair.indexOf('=')
            val k = if (i < 0) pair else pair.substring(0, i)
            val v = if (i < 0) "" else pair.substring(i + 1)
            m[decode(k)] = decode(v)
        }
        return m
    }

    private fun decode(s: String): String = try {
        URLDecoder.decode(s, "UTF-8")
    } catch (e: Exception) {
        s
    }
}
