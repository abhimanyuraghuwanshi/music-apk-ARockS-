    // --- State & Storage ---
    let player = null;
    let isPlayerReady = false;
    let currentSong = null;
    let isPlaying = false;
    let queue = [];
    let queueIndex = -1;
    let playedQueueHistory = JSON.parse(localStorage.getItem('my_music_played_queue') || '[]');
    let isShuffle = false;
    let repeatMode = 'off';
    let autoplayEnabled = true;
    let isHDQuality = JSON.parse(localStorage.getItem('my_music_hd_quality') || 'false');

    // Scrubber drag-and-seek state
    let isScrubbing = false;
    let scrubTargetSec = 0;

    let activePlaybackContext = JSON.parse(localStorage.getItem('my_music_active_context') || 'null');
    let hasPlayedMusicThisSession = false;

    let playlists = JSON.parse(localStorage.getItem('my_music_playlists') || '[]');
    let favorites = JSON.parse(localStorage.getItem('my_music_favs') || '[]');
    let history = JSON.parse(localStorage.getItem('my_music_history') || '[]');
    let lastPlayed = JSON.parse(localStorage.getItem('my_music_last_played') || 'null');
    let searchHistory = JSON.parse(localStorage.getItem('my_music_search_history') || '[]');

    let viewingPlaylistId = null;
    let selectedSongForPlaylist = null;
    let progressTimer = null;
    let searchDebounce = null;
    let dragSourceIndex = null;

    if (playlists.length === 0) {
      playlists = [{
        id: 'pl_' + Date.now(),
        name: 'My Chill Vibes',
        songs: []
      }];
      localStorage.setItem('my_music_playlists', JSON.stringify(playlists));
    }

    function showToast(text) {
      const el = document.getElementById('toastMsg');
      document.getElementById('toastText').textContent = text;
      el.className = 'toast-msg show';
      setTimeout(() => {
        el.className = 'toast-msg';
      }, 2200);
    }

