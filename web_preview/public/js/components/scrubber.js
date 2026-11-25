    // --- FULLY RESPONSIVE DRAG-AND-LEAVE SCRUBBER BAR ---
    function setupScrubberDrag() {
      const track = document.getElementById('scrubberTrack');
      const tooltip = document.getElementById('scrubTooltip');

      function calculateProgress(e) {
        const rect = track.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        let totalDuration = 0;
        if (typeof isUsingAudioOnly !== 'undefined' && isUsingAudioOnly && audioOnlyPlayer && audioOnlyPlayer.duration) {
          totalDuration = audioOnlyPlayer.duration;
        } else if (player && player.getDuration) {
          totalDuration = player.getDuration() || 0;
        }
        return { ratio, seconds: ratio * totalDuration };
      }

      function updateScrubVisual(ratio, seconds) {
        document.getElementById('scrubberFill').style.width = `${ratio * 100}%`;
        document.getElementById('currentTime').textContent = formatTime(seconds);

        const trackRect = track.getBoundingClientRect();
        tooltip.style.left = `${ratio * trackRect.width}px`;
        tooltip.textContent = formatTime(seconds);
      }

      function onPointerDown(e) {
        const hasAudio = typeof isUsingAudioOnly !== 'undefined' && isUsingAudioOnly && audioOnlyPlayer && audioOnlyPlayer.duration;
        if (!hasAudio && (!player || !player.getDuration)) return;
        isScrubbing = true;
        track.classList.add('scrubbing');

        const { ratio, seconds } = calculateProgress(e);
        scrubTargetSec = seconds;
        updateScrubVisual(ratio, seconds);

        window.addEventListener('mousemove', onPointerMove);
        window.addEventListener('touchmove', onPointerMove, { passive: false });
        window.addEventListener('mouseup', onPointerUp);
        window.addEventListener('touchend', onPointerUp);
      }

      function onPointerMove(e) {
        if (!isScrubbing) return;
        if (e.cancelable && e.type.startsWith('touch')) e.preventDefault();

        const { ratio, seconds } = calculateProgress(e);
        scrubTargetSec = seconds;
        updateScrubVisual(ratio, seconds);
      }

      function onPointerUp(e) {
        if (!isScrubbing) return;
        isScrubbing = false;
        track.classList.remove('scrubbing');

        window.removeEventListener('mousemove', onPointerMove);
        window.removeEventListener('touchmove', onPointerMove);
        window.removeEventListener('mouseup', onPointerUp);
        window.removeEventListener('touchend', onPointerUp);

        if (typeof isUsingAudioOnly !== 'undefined' && isUsingAudioOnly && audioOnlyPlayer) {
          audioOnlyPlayer.currentTime = scrubTargetSec;
        } else if (player && player.seekTo) {
          player.seekTo(scrubTargetSec, true);
        }
      }

      track.addEventListener('mousedown', onPointerDown);
      track.addEventListener('touchstart', onPointerDown, { passive: false });
    }

    let lastSavedTime = 0;
    function startProgressTracking() {
      stopProgressTracking();
      if (document.hidden) return; // Battery optimization: skip UI polling when backgrounded

      const fillEl = document.getElementById('scrubberFill');
      const bufferEl = document.getElementById('scrubberBuffer');
      const curTimeEl = document.getElementById('currentTime');
      const totalTimeEl = document.getElementById('totalTime');

      progressTimer = setInterval(() => {
        if (isScrubbing || document.hidden) return;
        let cur = 0;
        let total = 0;
        let loaded = 0;

        if (typeof isUsingAudioOnly !== 'undefined' && isUsingAudioOnly && audioOnlyPlayer) {
          cur = audioOnlyPlayer.currentTime || 0;
          total = audioOnlyPlayer.duration || 0;
          if (total > 0 && audioOnlyPlayer.buffered && audioOnlyPlayer.buffered.length > 0) {
            loaded = audioOnlyPlayer.buffered.end(audioOnlyPlayer.buffered.length - 1) / total;
          }
        } else if (player && player.getCurrentTime) {
          cur = player.getCurrentTime() || 0;
          total = player.getDuration() || 0;
          if (player.getVideoLoadedFraction) {
            loaded = player.getVideoLoadedFraction() || 0;
          }
        } else {
          return;
        }

        if (total > 0) {
          const pct = (cur / total) * 100;
          if (fillEl) fillEl.style.width = `${pct}%`;
          if (bufferEl) {
            bufferEl.style.width = `${Math.min(100, Math.max(0, loaded * 100))}%`;
          }
          if (curTimeEl) curTimeEl.textContent = formatTime(cur);
          if (totalTimeEl) totalTimeEl.textContent = formatTime(total);
          reportNativeProgress(cur, total);

          // Battery optimization: throttle localStorage writes to at most once every 5 seconds
          const now = Date.now();
          if (currentSong && (now - lastSavedTime >= 5000)) {
            lastSavedTime = now;
            lastPlayed = {
              ...currentSong,
              position: cur,
              duration: total,
              playbackContext: activePlaybackContext,
              cachedQueue: queue,
              queueIndex: queueIndex
            };
            localStorage.setItem('my_music_last_played', JSON.stringify(lastPlayed));
          }
        }
      }, 1000);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopProgressTracking();
      } else if (isPlaying) {
        startProgressTracking();
      }
    });

    function stopProgressTracking() {
      if (progressTimer) clearInterval(progressTimer);
    }

    function formatTime(sec) {
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    function updatePlayIcons() {
      const playIcon = '<i class="fa-solid fa-play"></i>';
      const pauseIcon = '<i class="fa-solid fa-pause"></i>';
      document.getElementById('miniPlayBtn').innerHTML = isPlaying ? pauseIcon : playIcon;
      document.getElementById('fullPlayBtn').innerHTML = isPlaying ? pauseIcon : playIcon;

      document.getElementById('miniEqualizer').style.display = isPlaying ? 'flex' : 'none';
      document.getElementById('fullEqualizer').style.display = isPlaying ? 'flex' : 'none';
      document.getElementById('fullAlbumImg').classList.toggle('playing', isPlaying);
    }

