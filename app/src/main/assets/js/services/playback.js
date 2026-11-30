    // --- Playback Management (Audio-Only First, YT Fallback) ---
    let audioOnlyPlayer = new Audio();
    audioOnlyPlayer.preload = 'auto';
    let isUsingAudioOnly = false;

    audioOnlyPlayer.addEventListener('play', () => {
      if (!isUsingAudioOnly) return;
      isPlaying = true;
      updatePlayIcons();
      startProgressTracking();
      notifyNativePlayback(true);
    });
    audioOnlyPlayer.addEventListener('pause', () => {
      if (!isUsingAudioOnly) return;
      isPlaying = false;
      updatePlayIcons();
      stopProgressTracking();
      notifyNativePlayback(false);
    });
    audioOnlyPlayer.addEventListener('ended', () => {
      if (!isUsingAudioOnly) return;
      notifyNativePlayback(false);
      handleTrackFinished();
    });
    audioOnlyPlayer.addEventListener('error', () => {
      if (!isUsingAudioOnly || !currentSong) return;
      console.warn('Audio-only stream error, falling back to YT player');
      isUsingAudioOnly = false;
      audioOnlyPlayer.src = '';
      if (player && isPlayerReady) {
        player.loadVideoById({
          videoId: currentSong.id,
          suggestedQuality: isHDQuality ? 'hd720' : 'default'
        });
      }
    });

    function playSong(song, addToQueue = true, context = null) {
      isUsingAudioOnly = false;
      try {
        audioOnlyPlayer.pause();
        audioOnlyPlayer.src = '';
      } catch (e) {}
      if (player && isPlayerReady && player.pauseVideo) {
        try { player.pauseVideo(); } catch (e) {}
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

      if (queue.slice(queueIndex + 1).length < 3) {
        autoPopulateRelatedQueue(song, 5);
      }

      saveLastListened(song);
      saveHistory(song);
      recordPlayCount(song);
      recordPlayedQueueItem(song);

      // Update UI
      document.getElementById('miniThumb').src = song.thumbnail;
      document.getElementById('miniTitle').textContent = song.title;
      document.getElementById('miniArtist').textContent = song.artist;
      const miniBg = document.getElementById('miniHeroBg');
      if (miniBg) {
        miniBg.style.backgroundImage = song.thumbnail ? `url("${song.thumbnail}")` : 'none';
      }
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

      const bufEl = document.getElementById('scrubberBuffer');
      if (bufEl) bufEl.style.width = '0%';
      const fillEl = document.getElementById('scrubberFill');
      if (fillEl) fillEl.style.width = '0%';

      // Try audio-only stream first to eliminate video data consumption
      const targetId = song.id;
      fetch('/api/stream?id=' + encodeURIComponent(targetId))
        .then(r => r.json())
        .then(data => {
          if (!currentSong || currentSong.id !== targetId) return;
          if (data && data.url) {
            isUsingAudioOnly = true;
            audioOnlyPlayer.src = data.url;
            audioOnlyPlayer.play().catch(() => {
              isUsingAudioOnly = false;
              audioOnlyPlayer.src = '';
              if (player && isPlayerReady) {
                player.loadVideoById({ videoId: targetId, suggestedQuality: isHDQuality ? 'hd720' : 'default' });
              }
            });
          } else if (player && isPlayerReady) {
            player.loadVideoById({ videoId: targetId, suggestedQuality: isHDQuality ? 'hd720' : 'default' });
          }
        })
        .catch(() => {
          if (!currentSong || currentSong.id !== targetId) return;
          if (player && isPlayerReady) {
            player.loadVideoById({ videoId: targetId, suggestedQuality: isHDQuality ? 'hd720' : 'default' });
          }
        });

      notifyNativePlayback(true);
      highlightActiveRows();
    }

    let isGeneratingQueueSuggestions = false;

    function extractMovieOrAlbumQuery(seedSong) {
      const title = (seedSong.title || '').trim();
      // Check for common movie/album patterns: "Song | Movie", "Song (From \"Movie\")", "Song - Movie"
      const fromMatch = title.match(/\(?\s*from\s+["']?([^"')]+)["']?\)?/i);
      if (fromMatch && fromMatch[1]) return `${fromMatch[1].trim()} movie songs`;
      const pipeParts = title.split('|').map(p => p.trim()).filter(Boolean);
      if (pipeParts.length >= 2) return `${pipeParts[1]} songs`;
      const dashParts = title.split(' - ').map(p => p.trim()).filter(Boolean);
      if (dashParts.length >= 2) return `${dashParts[1]} songs`;
      return `${title} related songs`;
    }

    async function autoPopulateRelatedQueue(seedSong, limit = 5) {
      if (!seedSong || !seedSong.id) return;
      if (isGeneratingQueueSuggestions) return;
      isGeneratingQueueSuggestions = true;
      renderQueueList();

      try {
        let related = [];
        // 1. Priority 1: Related movie/album songs + YouTube related mix
        const movieQuery = extractMovieOrAlbumQuery(seedSong);
        const [relRes, movieRes] = await Promise.allSettled([
          fetch('/api/related?id=' + encodeURIComponent(seedSong.id)).then(r => r.ok ? r.json() : null),
          fetch('/api/search?q=' + encodeURIComponent(movieQuery)).then(r => r.ok ? r.json() : null)
        ]);
        if (movieRes.status === 'fulfilled' && movieRes.value?.results) {
          related.push(...movieRes.value.results.slice(0, 6));
        }
        if (relRes.status === 'fulfilled' && relRes.value?.results) {
          related.push(...relRes.value.results);
        }

        // 2. Priority 2: Genre / mood / language relevance
        if (related.length < limit + 3) {
          const genreQuery = `${seedSong.title.split('|')[0].trim()} ${seedSong.category || 'music'} songs`;
          try {
            const res = await fetch('/api/search?q=' + encodeURIComponent(genreQuery));
            if (res.ok) {
              const data = await res.json();
              related.push(...(data.results || []).slice(0, 6));
            }
          } catch (e) {}
        }

        // 3. Priority 3: Artist songs last
        if (related.length < limit + 5 && seedSong.artist && seedSong.artist !== 'Unknown Artist') {
          try {
            const res = await fetch('/api/search?q=' + encodeURIComponent(`${seedSong.artist} songs`));
            if (res.ok) {
              const data = await res.json();
              related.push(...(data.results || []).slice(0, 6));
            }
          } catch (e) {}
        }

        // Ignore if user switched to a different seed song while fetching
        if (!currentSong || currentSong.id !== seedSong.id) return;

        const existingIds = new Set(queue.map(s => s.id));
        existingIds.add(seedSong.id);
        playedQueueHistory.slice(-10).forEach(s => existingIds.add(s.id));

        const filtered = [];
        for (const item of related) {
          if (item && item.id && !existingIds.has(item.id)) {
            existingIds.add(item.id);
            filtered.push(item);
            if (filtered.length >= limit) break;
          }
        }

        if (filtered.length > 0) {
          queue.push(...filtered);
          saveLastListened(currentSong);
        }
      } finally {
        isGeneratingQueueSuggestions = false;
        renderQueueList();
      }
    }

    function setAsPlayNext(song) {
      if (!currentSong) {
        playSong(song, true);
        showToast('Playing now');
        return;
      }
      const currentTrackId = (queue[queueIndex] && queue[queueIndex].id) || currentSong.id;
      queue = queue.filter((s, idx) => idx === queueIndex || s.id !== song.id);
      const updatedIdx = queue.findIndex(s => s.id === currentTrackId);
      if (updatedIdx !== -1) {
        queueIndex = updatedIdx;
      }
      const insertAt = queueIndex + 1;
      queue.splice(insertAt, 0, song);

      playedQueueHistory = playedQueueHistory.filter(s => s.id !== song.id);
      localStorage.setItem('my_music_played_queue', JSON.stringify(playedQueueHistory));

      saveLastListened(currentSong);
      renderQueueList();
      showToast('Added to Play Next');
    }

    function togglePlayPause() {
      if (isUsingAudioOnly && audioOnlyPlayer.src) {
        if (isPlaying) {
          audioOnlyPlayer.pause();
        } else {
          audioOnlyPlayer.play().catch(e => console.warn(e));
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
      if (!btn) return;

      const repeatSvg = `
        <svg class="ui-ctrl-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="17 1 21 5 17 9"></polyline>
          <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
          <polyline points="7 23 3 19 7 15"></polyline>
          <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
        </svg>
      `;

      if (repeatMode === 'one') {
        btn.classList.add('active');
        btn.style.color = 'var(--spotify-green)';
        btn.innerHTML = `${repeatSvg}<span style="position:absolute; font-size:9px; font-weight:900; background:var(--spotify-green); color:#000; border-radius:50%; width:13px; height:13px; line-height:13px; text-align:center; top:4px; right:4px;">1</span>`;
        btn.title = 'Repeat Current';
        showToast('Repeat Current');
      } else if (repeatMode === 'all') {
        btn.classList.add('active');
        btn.style.color = 'var(--spotify-green)';
        btn.innerHTML = repeatSvg;
        btn.title = 'Repeat All';
        showToast('Repeat All');
      } else {
        btn.classList.remove('active');
        btn.style.color = '';
        btn.innerHTML = repeatSvg;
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
          if (currentItem && listEl) {
            const itemOffset = currentItem.offsetTop;
            const itemHeight = currentItem.offsetHeight;
            const containerHeight = listEl.clientHeight;
            listEl.scrollTo({
              top: Math.max(0, itemOffset - (containerHeight / 2) + (itemHeight / 2)),
              behavior: 'smooth'
            });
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
            player.setPlaybackQuality('hd720');
          } else {
            player.setPlaybackQuality('default');
          }
        } catch (e) {}
      }

      showToast(isHDQuality ? 'HD Audio Enabled (Highest Quality)' : 'HD Audio Off (Auto / Standard Quality)');
    }

