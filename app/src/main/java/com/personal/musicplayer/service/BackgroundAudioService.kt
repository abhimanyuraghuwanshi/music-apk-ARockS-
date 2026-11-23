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
    private var currentTitle: String = "ARocks"
    private var currentArtist: String = "Music Player"
    private var currentDurationMs: Long = 0
    private var currentPositionMs: Long = 0
    private var currentIsPlaying: Boolean = false

    companion object {
        const val CHANNEL_ID = "a_music_playback_channel_v2"
        const val NOTIFICATION_ID = 1001

        const val ACTION_PLAY = "com.personal.musicplayer.ACTION_PLAY"
        const val ACTION_PAUSE = "com.personal.musicplayer.ACTION_PAUSE"
        const val ACTION_NEXT = "com.personal.musicplayer.ACTION_NEXT"
        const val ACTION_PREV = "com.personal.musicplayer.ACTION_PREV"
        const val ACTION_UPDATE_PROGRESS = "com.personal.musicplayer.ACTION_UPDATE_PROGRESS"

        fun start(
            context: Context,
            title: String,
            artist: String,
            isPlaying: Boolean = true,
            thumbnailUrl: String? = null,
            positionMs: Long = 0,
            durationMs: Long = 0
        ) {
            val intent = Intent(context, BackgroundAudioService::class.java).apply {
                putExtra("title", title)
                putExtra("artist", artist)
                putExtra("isPlaying", isPlaying)
                putExtra("thumbnailUrl", thumbnailUrl)
                putExtra("positionMs", positionMs)
                putExtra("durationMs", durationMs)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun updateProgress(
            context: Context,
            positionMs: Long,
            durationMs: Long,
            isPlaying: Boolean
        ) {
            val intent = Intent(context, BackgroundAudioService::class.java).apply {
                action = ACTION_UPDATE_PROGRESS
                putExtra("positionMs", positionMs)
                putExtra("durationMs", durationMs)
                putExtra("isPlaying", isPlaying)
            }
            context.startService(intent)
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

                override fun onSeekTo(pos: Long) {
                    currentPositionMs = pos
                    updateSessionPlaybackState(currentIsPlaying, pos)
                    MainActivity.instance?.seekFromNotification(pos)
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
                    return START_STICKY
                }
                ACTION_NEXT -> {
                    MainActivity.instance?.nextTrackFromNotification()
                    return START_STICKY
                }
                ACTION_PREV -> {
                    MainActivity.instance?.prevTrackFromNotification()
                    return START_STICKY
                }
                ACTION_UPDATE_PROGRESS -> {
                    val pos = intent.getLongExtra("positionMs", currentPositionMs)
                    val dur = intent.getLongExtra("durationMs", currentDurationMs)
                    val isPlaying = intent.getBooleanExtra("isPlaying", currentIsPlaying)
                    currentPositionMs = pos
                    currentIsPlaying = isPlaying

                    if (dur > 0 && dur != currentDurationMs) {
                        currentDurationMs = dur
                        updateMediaMetadata(currentTitle, currentArtist, currentArtwork, dur)
                    }
                    updateSessionPlaybackState(isPlaying, pos)
                    return START_STICKY
                }
            }
        }

        val title = intent?.getStringExtra("title") ?: currentTitle
        val artist = intent?.getStringExtra("artist") ?: currentArtist
        val isPlaying = intent?.getBooleanExtra("isPlaying", true) ?: true
        val thumbnailUrl = intent?.getStringExtra("thumbnailUrl")
        val pos = intent?.getLongExtra("positionMs", currentPositionMs) ?: currentPositionMs
        val dur = intent?.getLongExtra("durationMs", currentDurationMs) ?: currentDurationMs

        currentTitle = title
        currentArtist = artist
        currentIsPlaying = isPlaying
        currentPositionMs = pos
        if (dur > 0) currentDurationMs = dur

        // Update MediaSession PlaybackState with exact position & SEEK_TO action
        updateSessionPlaybackState(isPlaying, pos)
        updateMediaMetadata(title, artist, currentArtwork, currentDurationMs)

        val notification = createNotification(title, artist, isPlaying, currentArtwork)
        startForeground(NOTIFICATION_ID, notification)

        // Asynchronously load artwork bitmap if changed
        if (!thumbnailUrl.isNullOrEmpty() && thumbnailUrl != currentThumbnailUrl) {
            currentThumbnailUrl = thumbnailUrl
            serviceScope.launch {
                val bitmap = fetchBitmap(thumbnailUrl)
                if (bitmap != null) {
                    currentArtwork = bitmap
                    updateMediaMetadata(currentTitle, currentArtist, bitmap, currentDurationMs)
                    val updatedNotification = createNotification(currentTitle, currentArtist, currentIsPlaying, bitmap)
                    val manager = getSystemService(NotificationManager::class.java)
                    manager?.notify(NOTIFICATION_ID, updatedNotification)
                }
            }
        }

        return START_STICKY
    }

    private fun updateSessionPlaybackState(isPlaying: Boolean, positionMs: Long) {
        val state = if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED
        val playbackSpeed = if (isPlaying) 1.0f else 0.0f
        mediaSession?.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(
                    PlaybackStateCompat.ACTION_PLAY or
                    PlaybackStateCompat.ACTION_PAUSE or
                    PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                    PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
                    PlaybackStateCompat.ACTION_PLAY_PAUSE or
                    PlaybackStateCompat.ACTION_SEEK_TO
                )
                .setState(state, positionMs, playbackSpeed)
                .build()
        )
    }

    private fun updateMediaMetadata(title: String, artist: String, artwork: Bitmap?, durationMs: Long) {
        val metaBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "ARocks")

        if (durationMs > 0) {
            metaBuilder.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durationMs)
        }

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

        val prevIntent = Intent(this, BackgroundAudioService::class.java).apply {
            action = ACTION_PREV
        }
        val prevPendingIntent = PendingIntent.getService(
            this,
            1,
            prevIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val playPauseIntent = Intent(this, BackgroundAudioService::class.java).apply {
            action = if (isPlaying) ACTION_PAUSE else ACTION_PLAY
        }
        val playPausePendingIntent = PendingIntent.getService(
            this,
            2,
            playPauseIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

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
