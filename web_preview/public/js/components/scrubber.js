    // --- FULLY RESPONSIVE DRAG-AND-LEAVE SCRUBBER BAR ---
    function setupScrubberDrag() {
      const track = document.getElementById('scrubberTrack');
      const tooltip = document.getElementById('scrubTooltip');

      function calculateProgress(e) {
        const rect = track.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        let totalDuration = 0;
        if (offlineAudioPlayer && offlineAudioPlayer.src && offlineAudioPlayer.duration) {
          totalDuration = offlineAudioPlayer.duration;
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
        if (!player || !player.getDuration) return;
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

        if (offlineAudioPlayer && offlineAudioPlayer.src) {
          offlineAudioPlayer.currentTime = scrubTargetSec;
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
      progressTimer = setInterval(() => {
        if (isScrubbing) return;
        if (!player || !player.getCurrentTime) return;
        const cur = player.getCurrentTime() || 0;
        const total = player.getDuration() || 0;
        if (total > 0) {
          const pct = (cur / total) * 100;
          document.getElementById('scrubberFill').style.width = `${pct}%`;
          document.getElementById('currentTime').textContent = formatTime(cur);
          document.getElementById('totalTime').textContent = formatTime(total);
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

