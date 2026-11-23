package com.personal.musicplayer.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "favorites")
data class FavoriteEntity(
    @PrimaryKey val id: String,
    val title: String,
    val artist: String,
    val thumbnailUrl: String,
    val addedAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "history")
data class HistoryEntity(
    @PrimaryKey val id: String,
    val title: String,
    val artist: String,
    val thumbnailUrl: String,
    val playedAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "playlists")
data class PlaylistEntity(
    @PrimaryKey val id: String,
    val name: String,
    val songsJson: String = "[]",
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "last_played")
data class LastPlayedEntity(
    @PrimaryKey val id: Int = 1,
    val songId: String,
    val title: String,
    val artist: String,
    val thumbnailUrl: String,
    val playlistName: String?,
    val playlistId: String?,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val queueJson: String = "[]",
    val queueIndex: Int = 0,
    val timestamp: Long = System.currentTimeMillis()
)
