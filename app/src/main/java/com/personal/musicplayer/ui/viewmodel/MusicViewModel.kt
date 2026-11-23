package com.personal.musicplayer.ui.viewmodel

import android.content.ComponentName
import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.personal.musicplayer.data.model.Song
import com.personal.musicplayer.data.repository.MusicRepository
import com.personal.musicplayer.service.PlaybackService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class MusicViewModel(
    private val repository: MusicRepository
) : ViewModel() {

    private val _trendingSongs = MutableStateFlow<List<Song>>(emptyList())
    val trendingSongs: StateFlow<List<Song>> = _trendingSongs.asStateFlow()

    private val _searchResults = MutableStateFlow<List<Song>>(emptyList())
    val searchResults: StateFlow<List<Song>> = _searchResults.asStateFlow()

    private val _suggestions = MutableStateFlow<List<String>>(emptyList())
    val suggestions: StateFlow<List<String>> = _suggestions.asStateFlow()

    private val _currentSong = MutableStateFlow<Song?>(null)
    val currentSong: StateFlow<Song?> = _currentSong.asStateFlow()

    private val _isPlaying = MutableStateFlow(false)
    val isPlaying: StateFlow<Boolean> = _isPlaying.asStateFlow()

    private val _playbackPosition = MutableStateFlow(0L)
    val playbackPosition: StateFlow<Long> = _playbackPosition.asStateFlow()

    private val _duration = MutableStateFlow(0L)
    val duration: StateFlow<Long> = _duration.asStateFlow()

    private val _isLoadingStream = MutableStateFlow(false)
    val isLoadingStream: StateFlow<Boolean> = _isLoadingStream.asStateFlow()

    val favorites = repository.favorites
    val history = repository.history

    private var controllerFuture: ListenableFuture<MediaController>? = null
    var controller: MediaController? = null

    init {
        loadTrending()
    }

    fun initMediaController(context: Context) {
        val sessionToken = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture?.addListener({
            controller = controllerFuture?.get()
            controller?.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(playing: Boolean) {
                    _isPlaying.value = playing
                }

                override fun onPlaybackStateChanged(playbackState: Int) {
                    if (playbackState == Player.STATE_READY) {
                        _duration.value = controller?.duration?.coerceAtLeast(0L) ?: 0L
                    }
                }
            })
        }, context.mainExecutor)
    }

    fun loadTrending() {
        viewModelScope.launch {
            _trendingSongs.value = repository.getTrending()
        }
    }

    fun onSearchQueryChanged(query: String) {
        if (query.isBlank()) {
            _suggestions.value = emptyList()
            return
        }
        viewModelScope.launch {
            _suggestions.value = repository.getSearchSuggestions(query)
        }
    }

    fun performSearch(query: String) {
        viewModelScope.launch {
            _suggestions.value = emptyList()
            _searchResults.value = repository.search(query)
        }
    }

    fun playSong(song: Song) {
        _currentSong.value = song
        _isLoadingStream.value = true

        viewModelScope.launch {
            repository.recordHistory(song)
            val streamUrl = repository.resolveStreamUrl(song.id)
            _isLoadingStream.value = false

            if (streamUrl != null) {
                song.streamUrl = streamUrl
                controller?.let { player ->
                    val metadata = MediaMetadata.Builder()
                        .setTitle(song.title)
                        .setArtist(song.artist)
                        .setArtworkUri(android.net.Uri.parse(song.thumbnailUrl))
                        .build()

                    val mediaItem = MediaItem.Builder()
                        .setUri(streamUrl)
                        .setMediaMetadata(metadata)
                        .build()

                    player.setMediaItem(mediaItem)
                    player.prepare()
                    player.play()
                }
            }
        }
    }

    fun togglePlayPause() {
        controller?.let {
            if (it.isPlaying) it.pause() else it.play()
        }
    }

    fun seekTo(position: Long) {
        controller?.seekTo(position)
    }

    fun toggleFavorite(song: Song) {
        viewModelScope.launch {
            repository.toggleFavorite(song)
        }
    }

    fun releaseController() {
        controller?.stop()
        controllerFuture?.let { MediaController.releaseFuture(it) }
    }

    override fun onCleared() {
        super.onCleared()
        releaseController()
    }
}
