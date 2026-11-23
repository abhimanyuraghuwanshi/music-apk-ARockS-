package com.personal.musicplayer.data.model

data class StreamAudio(
    val url: String,
    val mimeType: String,
    val bitrate: Int,
    val contentLength: Long = 0L,
    val audioQuality: String = "AUDIO_QUALITY_MEDIUM"
)
