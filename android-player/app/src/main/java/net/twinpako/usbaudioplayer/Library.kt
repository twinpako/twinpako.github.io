package net.twinpako.usbaudioplayer

import android.content.Context
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * 음악 폴더(SAF DocumentTree)를 한 번 고르면 그 권한이 영구 보존된다(takePersistableUriPermission).
 * 여기서는 폴더를 재귀 탐색해 곡 목록을 만들고, 목록/메타데이터를 filesDir/library.json 에 캐시한다.
 */
object Library {

    private const val TAG = "UAP.Library"
    const val PREFS = "uapp"
    const val KEY_TREE = "treeUri"
    private const val CACHE_NAME = "library.json"

    val AUDIO_EXT = setOf(
        "flac", "wav", "wave", "aiff", "aif", "aifc", "m4a", "mp4", "mp3",
        "ogg", "oga", "opus", "aac", "alac", "wma"
    )

    class Track(
        val id: String,
        val name: String,
        val rel: String,
        val folder: String,
        val size: Long,
        val mtime: Long
    ) {
        var title = ""
        var artist = ""
        var albumArtist = ""
        var album = ""
        var genre = ""
        var year = ""
        var trackNo = ""
        var durationMs = 0L
        var bitrate = 0L
        var sampleRate = 0
        var bits = 0
        var channels = 0
        var codec = ""
        var enriched = false

        fun copyMetaFrom(o: Track) {
            title = o.title
            artist = o.artist
            albumArtist = o.albumArtist
            album = o.album
            genre = o.genre
            year = o.year
            trackNo = o.trackNo
            durationMs = o.durationMs
            bitrate = o.bitrate
            sampleRate = o.sampleRate
            bits = o.bits
            channels = o.channels
            codec = o.codec
            enriched = o.enriched
        }

        fun toJson(): JSONObject = JSONObject().apply {
            put("id", id)
            put("n", name)
            put("r", rel)
            put("f", folder)
            put("sz", size)
            put("mt", mtime)
            if (title.isNotEmpty()) put("ti", title)
            if (artist.isNotEmpty()) put("ar", artist)
            if (albumArtist.isNotEmpty()) put("aa", albumArtist)
            if (album.isNotEmpty()) put("al", album)
            if (genre.isNotEmpty()) put("g", genre)
            if (year.isNotEmpty()) put("y", year)
            if (trackNo.isNotEmpty()) put("tn", trackNo)
            if (durationMs > 0) put("du", durationMs)
            if (bitrate > 0) put("br", bitrate)
            if (sampleRate > 0) put("sr", sampleRate)
            if (bits > 0) put("bi", bits)
            if (channels > 0) put("ch", channels)
            if (codec.isNotEmpty()) put("co", codec)
            if (enriched) put("en", 1)
        }

        companion object {
            fun fromJson(o: JSONObject) = Track(
                id = o.getString("id"),
                name = o.optString("n"),
                rel = o.optString("r"),
                folder = o.optString("f"),
                size = o.optLong("sz"),
                mtime = o.optLong("mt")
            ).apply {
                title = o.optString("ti")
                artist = o.optString("ar")
                albumArtist = o.optString("aa")
                album = o.optString("al")
                genre = o.optString("g")
                year = o.optString("y")
                trackNo = o.optString("tn")
                durationMs = o.optLong("du")
                bitrate = o.optLong("br")
                sampleRate = o.optInt("sr")
                bits = o.optInt("bi")
                channels = o.optInt("ch")
                codec = o.optString("co")
                enriched = o.optInt("en") == 1
            }
        }
    }

    class LrcFile(val id: String, val name: String, val rel: String, val folder: String)

    @Volatile var treeUri: Uri? = null
    @Volatile var folderName: String = ""
    @Volatile var tracks: List<Track> = emptyList()
        private set
    @Volatile var lrcs: List<LrcFile> = emptyList()
        private set
    @Volatile var covers: Map<String, String> = emptyMap()
        private set
    @Volatile private var byId: Map<String, Track> = emptyMap()

    @Volatile var scanning = false
        private set
    @Volatile var scanDone = 0
        private set
    @Volatile var scanTotal = 0
        private set
    @Volatile var scanPhase = ""
        private set

    /** WebView로 보낼 이벤트(메인 스레드에서 evaluateJavascript 로 전달됨). */
    @Volatile var eventSink: ((JSONObject) -> Unit)? = null

    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private var scanJob: Job? = null

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun cacheFile(ctx: Context) = File(ctx.filesDir, CACHE_NAME)

    fun emit(type: String, vararg pairs: Pair<String, Any?>) {
        val o = JSONObject()
        try {
            o.put("type", type)
            for ((k, v) in pairs) if (v != null) o.put(k, v)
        } catch (e: Exception) {
            return
        }
        try {
            eventSink?.invoke(o)
        } catch (e: Exception) {
            Log.w(TAG, "emit fail", e)
        }
    }

    /* ------------------------------------------------------------------ load */

    fun load(ctx: Context) {
        treeUri = prefs(ctx).getString(KEY_TREE, null)?.let { runCatching { Uri.parse(it) }.getOrNull() }
        val f = cacheFile(ctx)
        if (!f.exists()) return
        try {
            val o = JSONObject(f.readText())
            folderName = o.optString("folder", "")
            val ta = o.optJSONArray("tracks") ?: JSONArray()
            val list = ArrayList<Track>(ta.length())
            for (i in 0 until ta.length()) {
                runCatching { Track.fromJson(ta.getJSONObject(i)) }.getOrNull()?.let { list.add(it) }
            }
            val la = o.optJSONArray("lrcs") ?: JSONArray()
            val lrcList = ArrayList<LrcFile>(la.length())
            for (i in 0 until la.length()) {
                val x = la.getJSONObject(i)
                lrcList.add(LrcFile(x.getString("id"), x.optString("n"), x.optString("r"), x.optString("f")))
            }
            val ca = o.optJSONArray("covers") ?: JSONArray()
            val coverMap = HashMap<String, String>()
            for (i in 0 until ca.length()) {
                val x = ca.getJSONObject(i)
                coverMap[x.optString("f")] = x.getString("id")
            }
            tracks = list
            lrcs = lrcList
            covers = coverMap
            byId = list.associateBy { it.id }
            scanTotal = list.size
        } catch (e: Exception) {
            Log.w(TAG, "캐시를 읽지 못했습니다", e)
        }
    }

    private fun save(ctx: Context) {
        try {
            val o = JSONObject()
            o.put("v", 1)
            o.put("tree", treeUri?.toString() ?: "")
            o.put("folder", folderName)
            o.put("savedAt", System.currentTimeMillis())
            val ta = JSONArray()
            for (t in tracks) ta.put(t.toJson())
            o.put("tracks", ta)
            val la = JSONArray()
            for (l in lrcs) la.put(JSONObject().put("id", l.id).put("n", l.name).put("r", l.rel).put("f", l.folder))
            o.put("lrcs", la)
            val ca = JSONArray()
            for ((folder, id) in covers) ca.put(JSONObject().put("f", folder).put("id", id))
            o.put("covers", ca)
            val f = cacheFile(ctx)
            val tmp = File(f.parentFile, CACHE_NAME + ".tmp")
            tmp.writeText(o.toString())
            if (f.exists()) f.delete()
            if (!tmp.renameTo(f)) {
                tmp.copyTo(f, overwrite = true)
                tmp.delete()
            }
        } catch (e: Exception) {
            Log.w(TAG, "캐시를 저장하지 못했습니다", e)
        }
    }

    fun cacheJson(ctx: Context): String {
        val f = cacheFile(ctx)
        if (!f.exists()) return "{\"tracks\":[],\"lrcs\":[],\"covers\":[]}"
        return runCatching { f.readText() }.getOrElse { "{\"tracks\":[],\"lrcs\":[],\"covers\":[]}" }
    }

    fun track(id: String): Track? = byId[id]

    fun uriOf(id: String): Uri? {
        val tree = treeUri ?: return null
        return runCatching { DocumentsContract.buildDocumentUriUsingTree(tree, id) }.getOrNull()
    }

    fun hasPermission(ctx: Context): Boolean {
        val t = treeUri
            ?: prefs(ctx).getString(KEY_TREE, null)?.let { runCatching { Uri.parse(it) }.getOrNull() }
            ?: return false
        return runCatching {
            ctx.contentResolver.persistedUriPermissions.any { it.uri == t && it.isReadPermission }
        }.getOrDefault(false)
    }

    fun isSaved(ctx: Context): Boolean = prefs(ctx).getString(KEY_TREE, null) != null

    /* ------------------------------------------------------------------ scan */

    fun startScan(ctx: Context, tree: Uri) {
        val app = ctx.applicationContext
        scanJob?.cancel()
        scanJob = scope.launch {
            scanning = true
            scanPhase = "list"
            scanDone = 0
            scanTotal = 0
            treeUri = tree
            emit("scanStart")
            try {
                val rootId = DocumentsContract.getTreeDocumentId(tree)
                val folder = rootDisplayName(app, tree, rootId)
                folderName = folder
                val foundTracks = ArrayList<Track>()
                val foundLrcs = ArrayList<LrcFile>()
                val foundCovers = LinkedHashMap<String, String>()
                walk(app, tree, rootId, folder, foundTracks, foundLrcs, foundCovers)

                // 이전에 읽어 둔 태그는 그대로 물려받아, 다시 훑어도 2,800곡을 또 읽지 않게 합니다.
                val old = byId
                if (old.isNotEmpty()) {
                    for (t in foundTracks) {
                        val o = old[t.id] ?: continue
                        if (o.size != t.size || o.mtime != t.mtime) continue
                        t.copyMetaFrom(o)
                    }
                }

                tracks = foundTracks
                lrcs = foundLrcs
                covers = foundCovers
                byId = foundTracks.associateBy { it.id }
                scanTotal = foundTracks.size
                save(app)
                emit("listed", "count" to foundTracks.size)

                if (foundTracks.isEmpty()) {
                    scanning = false
                    emit("done", "count" to 0)
                    return@launch
                }

                scanPhase = "meta"
                var i = 0
                var sinceSave = 0
                for (t in foundTracks) {
                    if (!isActive) break
                    if (!t.enriched) enrich(app, t)
                    i++
                    scanDone = i
                    sinceSave++
                    if (sinceSave >= 150) {
                        sinceSave = 0
                        save(app)
                        emit("progress", "done" to i, "total" to foundTracks.size)
                    }
                }
                save(app)
                scanPhase = ""
                scanning = false
                emit("done", "count" to foundTracks.size)
            } catch (e: Exception) {
                Log.w(TAG, "스캔 실패", e)
                scanning = false
                scanPhase = ""
                emit("error", "message" to (e.message ?: "폴더를 읽지 못했습니다"))
            }
        }
    }

    /** 앱을 다시 켰을 때 아직 태그를 읽지 못한 곡만 이어서 채웁니다(캐시는 그대로 바로 사용). */
    fun resumeEnrichment(ctx: Context) {
        val app = ctx.applicationContext
        if (scanning) return
        if (treeUri == null || !hasPermission(app)) return
        if (tracks.none { !it.enriched }) return
        scanJob?.cancel()
        scanJob = scope.launch {
            scanning = true
            scanPhase = "meta"
            var i = 0
            var sinceSave = 0
            val total = tracks.size
            scanTotal = total
            for (t in tracks) {
                if (!isActive) break
                if (!t.enriched) enrich(app, t)
                i++
                scanDone = i
                sinceSave++
                if (sinceSave >= 150) {
                    sinceSave = 0
                    save(app)
                    emit("progress", "done" to i, "total" to total)
                }
            }
            save(app)
            scanPhase = ""
            scanning = false
            emit("done", "count" to total)
        }
    }

    private fun rootDisplayName(ctx: Context, tree: Uri, rootId: String): String {
        return runCatching {
            val doc = DocumentsContract.buildDocumentUriUsingTree(tree, rootId)
            ctx.contentResolver.query(
                doc,
                arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME),
                null, null, null
            )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        }.getOrNull().orEmpty().ifEmpty {
            rootId.substringAfterLast(':').substringAfterLast('/').ifEmpty { "음악" }
        }
    }

    private fun walk(
        ctx: Context,
        tree: Uri,
        parentId: String,
        prefix: String,
        outTracks: MutableList<Track>,
        outLrcs: MutableList<LrcFile>,
        outCovers: MutableMap<String, String>
    ) {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED
        )
        val cursor = try {
            ctx.contentResolver.query(children, projection, null, null, null)
        } catch (e: Exception) {
            Log.w(TAG, "query 실패: $parentId", e)
            null
        } ?: return

        try {
            while (cursor.moveToNext()) {
                val id = cursor.getString(0) ?: continue
                val name = cursor.getString(1) ?: continue
                val mime = cursor.getString(2) ?: ""
                if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                    walk(ctx, tree, id, prefix + "/" + name, outTracks, outLrcs, outCovers)
                    continue
                }
                val size = if (cursor.isNull(3)) 0L else cursor.getLong(3)
                val mtime = if (cursor.isNull(4)) 0L else cursor.getLong(4)
                val ext = extOf(name)
                val rel = "$prefix/$name"
                when {
                    ext == "lrc" -> outLrcs.add(LrcFile(id, name, rel, prefix))
                    isCoverName(name) -> if (!outCovers.containsKey(prefix)) outCovers[prefix] = id
                    ext in AUDIO_EXT -> {
                        outTracks.add(Track(id, name, rel, prefix, size, mtime))
                        if (outTracks.size % 400 == 0) {
                            emit("progress", "done" to outTracks.size, "total" to 0)
                        }
                    }
                }
            }
        } finally {
            runCatching { cursor.close() }
        }
    }

    private fun extOf(name: String): String {
        val i = name.lastIndexOf('.')
        return if (i < 0 || i == name.length - 1) "" else name.substring(i + 1).lowercase()
    }

    private fun isCoverName(name: String): Boolean {
        val n = name.lowercase()
        return n.matches(Regex("^(cover|folder|front|album|art|앨범|커버)\\.(jpe?g|png|webp)$"))
    }

    /* -------------------------------------------------------------- metadata */

    private fun enrich(ctx: Context, t: Track) {
        val uri = uriOf(t.id)
        if (uri != null) {
            val mmr = MediaMetadataRetriever()
            try {
                mmr.setDataSource(ctx, uri)
                t.title = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE).orEmpty().trim()
                t.artist = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST).orEmpty().trim()
                t.albumArtist = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUMARTIST).orEmpty().trim()
                t.album = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM).orEmpty().trim()
                t.genre = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_GENRE).orEmpty().trim()
                t.year = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_YEAR).orEmpty().trim()
                t.trackNo = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CD_TRACK_NUMBER).orEmpty().trim()
                t.durationMs = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
                t.bitrate = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE)?.toLongOrNull() ?: 0L
                // API 31+ 에서만 값이 나옵니다(그 아래에서는 아래 헤더 파서가 채웁니다).
                t.sampleRate = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_SAMPLERATE)?.toIntOrNull() ?: 0
                t.bits = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITS_PER_SAMPLE)?.toIntOrNull() ?: 0
            } catch (e: Exception) {
                Log.d(TAG, "태그를 읽지 못함: ${t.name} (${e.message})")
            } finally {
                runCatching { mmr.release() }
            }
        }
        if (t.codec.isEmpty()) t.codec = codecOf(t.name)
        if (t.sampleRate == 0 || t.bits == 0) {
            runCatching { readHeaderSpec(ctx, t) }
        }
        t.enriched = true
    }

    private fun codecOf(name: String): String = when (val e = extOf(name)) {
        "flac" -> "FLAC"
        "wav", "wave" -> "WAV"
        "aiff", "aif", "aifc" -> "AIFF"
        "m4a", "mp4" -> "M4A"
        "mp3" -> "MP3"
        "ogg", "oga" -> "OGG"
        "opus" -> "OPUS"
        "aac" -> "AAC"
        "alac" -> "ALAC"
        "wma" -> "WMA"
        else -> e.uppercase()
    }

    /* 샘플레이트·비트뎁스: 컨테이너 헤더에서 직접 읽습니다(FLAC·WAV·AIFF). */
    private fun readHeaderSpec(ctx: Context, t: Track) {
        val ext = extOf(t.name)
        if (ext !in setOf("flac", "wav", "wave", "aiff", "aif", "aifc")) return
        val uri = uriOf(t.id) ?: return
        val buf = ByteArray(65536)
        var read = 0
        ctx.contentResolver.openInputStream(uri)?.use { inp ->
            while (read < buf.size) {
                val n = inp.read(buf, read, buf.size - read)
                if (n <= 0) break
                read += n
            }
        } ?: return
        when (ext) {
            "flac" -> parseFlac(buf, read, t)
            "wav", "wave" -> parseWav(buf, read, t)
            else -> parseAiff(buf, read, t)
        }
    }

    private fun parseFlac(b: ByteArray, n: Int, t: Track) {
        if (n < 42) return
        if (b[0] != 'f'.code.toByte() || b[1] != 'L'.code.toByte() ||
            b[2] != 'a'.code.toByte() || b[3] != 'C'.code.toByte()
        ) return
        if ((b[4].toInt() and 0x7f) != 0) return   // STREAMINFO 가 첫 블록이어야 함
        val d = 8
        val sr = ((b[d + 10].toInt() and 0xFF) shl 12) or
            ((b[d + 11].toInt() and 0xFF) shl 4) or
            ((b[d + 12].toInt() and 0xFF) ushr 4)
        if (sr <= 0) return
        t.sampleRate = sr
        t.channels = ((b[d + 12].toInt() ushr 1) and 0x07) + 1
        t.bits = (((b[d + 12].toInt() and 0x01) shl 4) or ((b[d + 13].toInt() and 0xF0) ushr 4)) + 1
    }

    private fun parseWav(b: ByteArray, n: Int, t: Track) {
        if (n < 44) return
        if (String(b, 0, 4, Charsets.US_ASCII) != "RIFF") return
        var p = 12
        while (p + 8 <= n) {
            val id = String(b, p, 4, Charsets.US_ASCII)
            val sz = le32(b, p + 4)
            if (id == "fmt ") {
                if (p + 24 <= n) {
                    t.channels = le16(b, p + 10)
                    val sr = le32(b, p + 12)
                    if (sr > 0) t.sampleRate = sr
                    val bits = le16(b, p + 22)
                    if (bits > 0) t.bits = bits
                }
                return
            }
            if (sz < 0 || sz > n) return
            p += 8 + sz + (sz and 1)
        }
    }

    private fun parseAiff(b: ByteArray, n: Int, t: Track) {
        if (n < 34) return
        if (String(b, 0, 4, Charsets.US_ASCII) != "FORM") return
        var p = 12
        while (p + 8 <= n) {
            val id = String(b, p, 4, Charsets.US_ASCII)
            val sz = be32(b, p + 4)
            if (id == "COMM") {
                if (p + 26 <= n) {
                    t.channels = be16(b, p + 8)
                    val bits = be16(b, p + 14)
                    if (bits > 0) t.bits = bits
                    val sr = extFloat(b, p + 16)
                    if (sr > 0) t.sampleRate = sr.toInt()
                }
                return
            }
            if (sz < 0 || sz > n) return
            p += 8 + sz + (sz and 1)
        }
    }

    private fun le16(b: ByteArray, o: Int) = (b[o].toInt() and 0xFF) or ((b[o + 1].toInt() and 0xFF) shl 8)
    private fun le32(b: ByteArray, o: Int): Int =
        (b[o].toInt() and 0xFF) or ((b[o + 1].toInt() and 0xFF) shl 8) or
            ((b[o + 2].toInt() and 0xFF) shl 16) or ((b[o + 3].toInt() and 0xFF) shl 24)

    private fun be16(b: ByteArray, o: Int) = ((b[o].toInt() and 0xFF) shl 8) or (b[o + 1].toInt() and 0xFF)
    private fun be32(b: ByteArray, o: Int): Int = ((b[o].toInt() and 0xFF) shl 24) or
        ((b[o + 1].toInt() and 0xFF) shl 16) or ((b[o + 2].toInt() and 0xFF) shl 8) or (b[o + 3].toInt() and 0xFF)

    /** 80비트 IEEE 754 확장 배도(AIFF sampleRate). */
    private fun extFloat(b: ByteArray, o: Int): Double {
        val sign = if (b[o].toInt() and 0x80 != 0) -1.0 else 1.0
        val exp = ((b[o].toInt() and 0x7F) shl 8) or (b[o + 1].toInt() and 0xFF)
        var mant = 0L
        for (i in 0 until 8) mant = (mant shl 8) or (b[o + 2 + i].toLong() and 0xFF)
        if (exp == 0 || exp == 0x7FFF) return 0.0
        val m = mant.toDouble() / 9.2233720368547758E18   // 2^63
        return sign * Math.pow(2.0, (exp - 16383).toDouble()) * m
    }

    /** 아직 태그를 읽지 않은 곡 하나만 그때그때 백그라운드에서 읽어 화면에 알려줍니다. */
    fun enrichAsync(ctx: Context, id: String) {
        val app = ctx.applicationContext
        val t = byId[id] ?: return
        if (t.enriched) return
        scope.launch {
            try {
                enrich(app, t)
                emit("trackMeta", "id" to t.id, "track" to t.toJson())
            } catch (e: Exception) {
                Log.d(TAG, "태그 보충 실패: ${t.name}")
            }
        }
    }

    /* ----------------------------------------------------------------- clear */

    fun clear(ctx: Context) {
        scanJob?.cancel()
        val t = treeUri
        if (t != null) {
            runCatching {
                ctx.contentResolver.releasePersistableUriPermission(
                    t, Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
        }
        prefs(ctx).edit().remove(KEY_TREE).apply()
        treeUri = null
        folderName = ""
        tracks = emptyList()
        lrcs = emptyList()
        covers = emptyMap()
        byId = emptyMap()
        scanning = false
        scanTotal = 0
        scanDone = 0
        cacheFile(ctx).delete()
    }
}
