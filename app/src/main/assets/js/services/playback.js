    // --- Playback Management ---
    function playSong(song, addToQueue = true, context = null) {
      if (offlineAudioPlayer && offlineAudioPlayer.src) {
        try {
          offlineAudioPlayer.pause();
          offlineAudioPlayer.src = '';
        } catch (e) {}
      }

      currentSong = song;

      hasPlayedMusicThisSession = true;
      const continueBox = document.getElementById('continueListeningContainer');
      if (continueBox) continueBox.style.display = 'none';

      if (context !== undefined) {
        activePlaybackContext = context;
        localStorage.setItem('my_music_active_context', JSON.stringify(activePlaybackContext));
      }

      if (addToQueue) {
        const idx = queue.findIndex(s => s.id === song.id);
        if (idx !== -1) {
          queueIndex = idx;
        } else {
          queue.push(song);
          queueIndex = queue.length - 1;
        }
      }

      saveLastListened(song);
      saveHistory(song);
      recordPlayCount(song);
      recordPlayedQueueItem(song);

      // Update UI
      document.getElementById('miniThumb').src = song.thumbnail;
      document.getElementById('miniTitle').textContent = song.title;
      document.getElementById('miniArtist').textContent = song.artist;
      document.getElementById('miniPlayer').classList.add('active');

      document.getElementById('fullAlbumImg').src = song.thumbnail;
      document.getElementById('fullTitle').textContent = song.title;
      document.getElementById('fullArtist').textContent = song.artist;

      // Update ambient blurred artwork background on full cover screen
      const bgArtwork = document.getElementById('fullPlayerBgArtwork');
      if (bgArtwork) {
        if (song.thumbnail) {
          bgArtwork.style.backgroundImage = `url("${song.thumbnail}")`;
          bgArtwork.classList.add('loaded');
        } else {
          bgArtwork.classList.remove('loaded');
        }
      }

      updateHeartUI();
      updateHDQualityUI();
      renderQueueList();
      if (typeof renderRecentCarousel === 'function') renderRecentCarousel(false);

      if (player && isPlayerReady) {
        player.loadVideoById({
          videoId: song.id,
          suggestedQuality: isHDQuality ? 'hd1080' : 'default'
        });
      }

      notifyNativePlayback(true);
      highlightActiveRows();
    }

    function setAsPlayNext(song) {
      if (!currentSong) {
        playSong(song, true);
        showToast('Playing now');
        return;
      }
      const insertAt = queueIndex + 1;
      queue = queue.filter((s, idx) => idx === queueIndex || s.id !== song.id);
      queue.splice(insertAt, 0, song);

      renderQueueList();
      showToast('Added to Play Next');
    }

    function togglePlayPause() {
      // If offline HTML5 audio is active
      if (offlineAudioPlayer && offlineAudioPlayer.src) {
        if (isPlaying) {
          offlineAudioPlayer.pause();
        } else {
          offlineAudioPlayer.play().catch(e => console.warn(e));
        }
        return;
      }

      if (!player) return;
      if (isPlaying) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    }

    function playNext() {
      if (queue.length === 0) {
        if (autoplayEnabled && currentSong && (!activePlaybackContext || activePlaybackContext.type === 'general')) {
          fetchNextSuggestedTrack();
        }
        return;
      }
      if (isShuffle) {
        queueIndex = Math.floor(Math.random() * queue.length);
      } else {
        queueIndex = (queueIndex + 1) % queue.length;
      }
      playSong(queue[queueIndex], false, activePlaybackContext);
    }

    function playPrev() {
      if (queue.length === 0) return;
      queueIndex = (queueIndex - 1 + queue.length) % queue.length;
      playSong(queue[queueIndex], false, activePlaybackContext);
    }

    function toggleShuffle() {
      isShuffle = !isShuffle;
      document.getElementById('shuffleBtn').classList.toggle('active', isShuffle);
    }

    function updateRepeatUI() {
      const btn = document.getElementById('repeatModeBtn');
      const badge = document.getElementById('repeatOneBadge');
      if (!btn) return;

      if (repeatMode === 'one') {
        btn.classList.add('active');
        btn.style.color = 'var(--spotify-green)';
        btn.innerHTML = '<i class="fa-solid fa-repeat"></i><span style="position:absolute; font-size:9px; font-weight:900; background:var(--spotify-green); color:#000; border-radius:50%; width:13px; height:13px; line-height:13px; text-align:center; top:4px; right:4px;">1</span>';
        btn.title = 'Repeat Current';
        showToast('Repeat Current');
      } else if (repeatMode === 'all') {
        btn.classList.add('active');
        btn.style.color = 'var(--spotify-green)';
        btn.innerHTML = '<i class="fa-solid fa-repeat"></i>';
        btn.title = 'Repeat All';
        showToast('Repeat All');
      } else {
        btn.classList.remove('active');
        btn.style.color = '';
        btn.innerHTML = '<i class="fa-solid fa-repeat"></i>';
        btn.title = 'Repeat Off';
        showToast('Repeat Off');
      }
    }

    function cycleRepeatMode() {
      const modes = ['off', 'one', 'all'];
      const nextIdx = (modes.indexOf(repeatMode) + 1) % modes.length;
      repeatMode = modes[nextIdx];
      updateRepeatUI();
    }

    function toggleAutoplay() {
      autoplayEnabled = !autoplayEnabled;
      const btn = document.getElementById('nowPlayingAutoplayBtn');
      const text = document.getElementById('autoplayStatusText');
      btn.classList.toggle('active', autoplayEnabled);
      text.textContent = autoplayEnabled ? 'Autoplay: ON' : 'Autoplay: OFF';
    }

    function stopAndDismissPlayback() {
      if (player && player.stopVideo) player.stopVideo();
      isPlaying = false;
      stopProgressTracking();
      updatePlayIcons();
      notifyNativePlayback(false);

      document.getElementById('fullPlayer').classList.remove('open');
      document.getElementById('miniPlayer').classList.remove('active');
    }

    function switchPlayerView(viewName) {
      const coverView = document.getElementById('playerCoverView');
      const queueView = document.getElementById('playerQueueView');
      const coverBtn = document.getElementById('tabCoverBtn');
      const queueBtn = document.getElementById('tabQueueBtn');
      const slider = document.getElementById('modeTabSlider');

      if (viewName === 'queue') {
        coverView.classList.add('view-hidden');
        queueView.classList.add('view-active');
        coverBtn.classList.remove('active');
        queueBtn.classList.add('active');
        if (slider) slider.classList.add('slide-right');
        renderQueueList();

        // Scroll cleanly to the Currently Playing song in the queue (even if it is at the bottom or top)
        requestAnimationFrame(() => {
          const listEl = document.getElementById('queueListScroll');
          const currentItem = listEl ? listEl.querySelector('.queue-item.current-now') : null;
          if (currentItem) {
            currentItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (listEl) {
            listEl.scrollTop = 0;
          }
        });
      } else {
        coverView.classList.remove('view-hidden');
        queueView.classList.remove('view-active');
        coverBtn.classList.add('active');
        queueBtn.classList.remove('active');
        if (slider) slider.classList.remove('slide-right');
      }
    }

    function recordPlayedQueueItem(song) {
      if (!song || !song.id) return;
      // Keep in chronological order: oldest at top, most recently played down (at bottom)
      playedQueueHistory = [...playedQueueHistory.filter(s => s.id !== song.id), song].slice(-30);
      localStorage.setItem('my_music_played_queue', JSON.stringify(playedQueueHistory));
    }

    function removePlayedQueueItem(songId) {
      playedQueueHistory = playedQueueHistory.filter(s => s.id !== songId);
      localStorage.setItem('my_music_played_queue', JSON.stringify(playedQueueHistory));
      renderQueueList();
      showToast('Removed from previously played');
    }

    function clearPlayedQueueHistory() {
      playedQueueHistory = [];
      localStorage.removeItem('my_music_played_queue');
      renderQueueList();
      showToast('Previously played cleared');
    }

    function updateHDQualityUI() {
      const btn = document.getElementById('coverHDBtn');
      if (!btn) return;
      if (isHDQuality) {
        btn.classList.add('active');
        btn.innerHTML = '<i class="fa-solid fa-bolt"></i> HD';
        btn.title = 'HD Audio: Active (High Bitrate)';
      } else {
        btn.classList.remove('active');
        btn.innerHTML = '<i class="fa-solid fa-bolt"></i> HD';
        btn.title = 'HD Audio: Off (Auto / Standard)';
      }
    }

    function toggleHDAudio() {
      isHDQuality = !isHDQuality;
      localStorage.setItem('my_music_hd_quality', JSON.stringify(isHDQuality));
      updateHDQualityUI();

      if (player && isPlayerReady) {
        try {
          if (isHDQuality) {
            player.setPlaybackQuality('hd1080');
          } else {
            player.setPlaybackQuality('default');
          }
        } catch (e) {}
      }

      showToast(isHDQuality ? 'HD Audio Enabled (Highest Quality)' : 'HD Audio Off (Auto / Standard Quality)');
    }

