package com.personal.musicplayer.data.repository

import com.personal.musicplayer.data.db.FavoriteEntity
import com.personal.musicplayer.data.db.HistoryEntity
import com.personal.musicplayer.data.db.MusicDao
import com.personal.musicplayer.data.model.Song
import com.personal.musicplayer.data.network.InnerTubeClient
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

class MusicRepository(
    private val client: InnerTubeClient,
    private val dao: MusicDao
) {
    suspend fun search(query: String): List<Song> = client.search(query)

    suspend fun getSearchSuggestions(query: String): List<String> = client.getSearchSuggestions(query)

    suspend fun getTrending(): List<Song> = client.getTrending()

    suspend fun resolveStreamUrl(videoId: String): String? {
        val stream = client.getAudioStream(videoId)
        return stream?.url
    }

    val favorites: Flow<List<Song>> = dao.getAllFavorites().map { list ->
        list.map { Song(it.id, it.title, it.artist, thumbnailUrl = it.thumbnailUrl) }
    }

    val history: Flow<List<Song>> = dao.getHistory().map { list ->
        list.map { Song(it.id, it.title, it.artist, thumbnailUrl = it.thumbnailUrl) }
    }

    suspend fun toggleFavorite(song: Song): Boolean {
        val isFav = dao.isFavorite(song.id)
        if (isFav) {
            dao.removeFavorite(FavoriteEntity(song.id, song.title, song.artist, song.thumbnailUrl))
            return false
        } else {
            dao.addFavorite(FavoriteEntity(song.id, song.title, song.artist, song.thumbnailUrl))
            return true
        }
    }

    suspend fun isFavorite(songId: String): Boolean = dao.isFavorite(songId)

    suspend fun recordHistory(song: Song) {
        dao.addHistory(HistoryEntity(song.id, song.title, song.artist, song.thumbnailUrl))
    }
}
