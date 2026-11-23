package com.personal.musicplayer.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.app.NotificationCompat.MediaStyle
import com.personal.musicplayer.MainActivity
import com.personal.musicplayer.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

class BackgroundAudioService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var mediaSession: MediaSessionCompat? = null
    private val serviceJob = Job()
    private val serviceScope = CoroutineScope(Dispatchers.Main + serviceJob)
    private var currentArtwork: Bitmap? = null
    private var currentThumbnailUrl: String? = null

    companion object {
        const val CHANNEL_ID = "a_music_playback_channel_v2"
        const val NOTIFICATION_ID = 1001

        const val ACTION_PLAY = "com.personal.musicplayer.ACTION_PLAY"
        const val ACTION_PAUSE = "com.personal.musicplayer.ACTION_PAUSE"
        const val ACTION_NEXT = "com.personal.musicplayer.ACTION_NEXT"
        const val ACTION_PREV = "com.personal.musicplayer.ACTION_PREV"

        fun start(context: Context, title: String, artist: String, isPlaying: Boolean = true, thumbnailUrl: String? = null) {
            val intent = Intent(context, BackgroundAudioService::class.java).apply {
                putExtra("title", title)
                putExtra("artist", artist)
                putExtra("isPlaying", isPlaying)
                putExtra("thumbnailUrl", thumbnailUrl)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, BackgroundAudioService::class.java)
            context.stopService(intent)
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ARocks:PlaybackWakeLock").apply {
            setReferenceCounted(false)
            acquire(24 * 60 * 60 * 1000L)
        }

        mediaSession = MediaSessionCompat(this, "ARocksMediaSession").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() {
                    MainActivity.instance?.togglePlayFromNotification()
                }

                override fun onPause() {
                    MainActivity.instance?.togglePlayFromNotification()
                }

                override fun onSkipToNext() {
                    MainActivity.instance?.nextTrackFromNotification()
                }

                override fun onSkipToPrevious() {
                    MainActivity.instance?.prevTrackFromNotification()
                }
            })
            isActive = true
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        if (action != null) {
            when (action) {
                ACTION_PLAY, ACTION_PAUSE -> {
                    MainActivity.instance?.togglePlayFromNotification()
                }
                ACTION_NEXT -> {
                    MainActivity.instance?.nextTrackFromNotification()
                }
                ACTION_PREV -> {
                    MainActivity.instance?.prevTrackFromNotification()
                }
            }
            return START_STICKY
        }

        val title = intent?.getStringExtra("title") ?: "ARocks"
        val artist = intent?.getStringExtra("artist") ?: "Music Player"
        val isPlaying = intent?.getBooleanExtra("isPlaying", true) ?: true
        val thumbnailUrl = intent?.getStringExtra("thumbnailUrl")

        // Update MediaSession PlaybackState
        val playbackState = if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED
        mediaSession?.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(
                    PlaybackStateCompat.ACTION_PLAY or
                    PlaybackStateCompat.ACTION_PAUSE or
                    PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                    PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
                    PlaybackStateCompat.ACTION_PLAY_PAUSE
                )
                .setState(playbackState, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1.0f)
                .build()
        )

        updateMediaMetadata(title, artist, currentArtwork)

        val notification = createNotification(title, artist, isPlaying, currentArtwork)
        startForeground(NOTIFICATION_ID, notification)

        // Asynchronously load artwork bitmap for MediaSession metadata & notification icon if changed
        if (!thumbnailUrl.isNullOrEmpty() && thumbnailUrl != currentThumbnailUrl) {
            currentThumbnailUrl = thumbnailUrl
            serviceScope.launch {
                val bitmap = fetchBitmap(thumbnailUrl)
                if (bitmap != null) {
                    currentArtwork = bitmap
                    updateMediaMetadata(title, artist, bitmap)
                    val updatedNotification = createNotification(title, artist, isPlaying, bitmap)
                    val manager = getSystemService(NotificationManager::class.java)
                    manager?.notify(NOTIFICATION_ID, updatedNotification)
                }
            }
        }

        return START_STICKY
    }

    private fun updateMediaMetadata(title: String, artist: String, artwork: Bitmap?) {
        val metaBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "ARocks")

        if (artwork != null) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artwork)
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, artwork)
        }
        mediaSession?.setMetadata(metaBuilder.build())
    }

    private suspend fun fetchBitmap(urlStr: String): Bitmap? = withContext(Dispatchers.IO) {
        try {
            val url = URL(urlStr)
            val connection = url.openConnection() as HttpURLConnection
            connection.doInput = true
            connection.connectTimeout = 4000
            connection.readTimeout = 4000
            connection.connect()
            val input = connection.inputStream
            BitmapFactory.decodeStream(input)
        } catch (e: Exception) {
            null
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceJob.cancel()
        mediaSession?.isActive = false
        mediaSession?.release()
        mediaSession = null
        wakeLock?.let {
            if (it.isHeld) it.release()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "ARocks Music Player",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Music playback controls on lock screen and status bar"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun createNotification(title: String, artist: String, isPlaying: Boolean, artwork: Bitmap? = null): Notification {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            openAppIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // Previous Action Intent
        val prevIntent = Intent(this, BackgroundAudioService::class.java).apply {
            action = ACTION_PREV
        }
        val prevPendingIntent = PendingIntent.getService(
            this,
            1,
            prevIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // Play/Pause Action Intent
        val playPauseIntent = Intent(this, BackgroundAudioService::class.java).apply {
            action = if (isPlaying) ACTION_PAUSE else ACTION_PLAY
        }
        val playPausePendingIntent = PendingIntent.getService(
            this,
            2,
            playPauseIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // Next Action Intent
        val nextIntent = Intent(this, BackgroundAudioService::class.java).apply {
            action = ACTION_NEXT
        }
        val nextPendingIntent = PendingIntent.getService(
            this,
            3,
            nextIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val playPauseIcon = if (isPlaying) R.drawable.ic_media_pause else R.drawable.ic_media_play
        val playPauseTitle = if (isPlaying) "Pause" else "Play"

        val mediaStyle = MediaStyle()
            .setShowActionsInCompactView(0, 1, 2)
        mediaSession?.sessionToken?.let { token ->
            mediaStyle.setMediaSession(token)
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(artist)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setOngoing(isPlaying)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setStyle(mediaStyle)
            .addAction(R.drawable.ic_media_prev, "Previous", prevPendingIntent)
            .addAction(playPauseIcon, playPauseTitle, playPausePendingIntent)
            .addAction(R.drawable.ic_media_next, "Next", nextPendingIntent)

        if (artwork != null) {
            builder.setLargeIcon(artwork)
        }

        return builder.build()
    }
}
