package com.personal.musicplayer.data.model

data class Song(
    val id: String,
    val title: String,
    val artist: String,
    val durationText: String = "",
    val durationSeconds: Long = 0L,
    val thumbnailUrl: String = "",
    var streamUrl: String? = null,
    val album: String? = null
)
