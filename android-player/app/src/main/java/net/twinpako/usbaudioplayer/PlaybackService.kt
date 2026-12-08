package net.twinpako.usbaudioplayer

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * 화면을 꺼도 재생이 끊기지 않도록 앱을 포그라운드로 유지합니다.
 * (WebView 의 <audio> 재생 + 이 서비스 + 부분 wake lock)
 */
class PlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID, "재생 중", NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "음악이 재생되는 동안 표시됩니다"
                setShowBadge(false)
            }
            runCatching { nm.createNotificationChannel(ch) }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        val contentIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val noti = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_music)
            .setContentTitle("USB Audio Player")
            .setContentText("재생 중")
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setSilent(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()
        try {
            startForeground(NOTIF_ID, noti)
        } catch (e: Exception) {
            Log.w(TAG, "포그라운드 전환 실패: ${e.message}")
        }
        acquire()
        return START_NOT_STICKY
    }

    private fun acquire() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "UAP:playback").apply {
                    setReferenceCounted(false)
                }
            }
            // 재생 중에만 잡고, 길게 잡혀도 3시간 뒤 자동 해제됩니다(트랙이 바뀔 때마다 갱신).
            wakeLock?.acquire(3 * 60 * 60 * 1000L)
        } catch (e: Exception) {
            Log.d(TAG, "wake lock 실패: ${e.message}")
        }
    }

    private fun release() {
        runCatching { if (wakeLock?.isHeld == true) wakeLock?.release() }
        wakeLock = null
    }

    override fun onDestroy() {
        release()
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        }
        super.onDestroy()
    }

    companion object {
        private const val TAG = "UAP.Playback"
        private const val CHANNEL_ID = "uapp_playback"
        private const val NOTIF_ID = 1001
        private const val ACTION_STOP = "net.twinpako.usbaudioplayer.action.STOP"

        fun start(ctx: Context) {
            val i = Intent(ctx, PlaybackService::class.java)
            try {
                ContextCompat.startForegroundService(ctx, i)
            } catch (e: Exception) {
                Log.w(TAG, "서비스 시작 실패: ${e.message}")
            }
        }

        fun stop(ctx: Context) {
            try {
                ctx.stopService(Intent(ctx, PlaybackService::class.java))
            } catch (e: Exception) {
            }
        }
    }
}
