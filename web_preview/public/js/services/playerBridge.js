    // --- YouTube API Bridge with Automatic Ad-Skipping & Crystal Clear Audio ---
    function onYouTubeIframeAPIReady() {
      player = new YT.Player('yt-hidden-player', {
        height: '10',
        width: '10',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          rel: 0,
          origin: window.location.origin
        },
        events: {
          onReady: () => { isPlayerReady = true; },
          onStateChange: onPlayerStateChange,
          onError: onPlayerError
        }
      });
    }

    function notifyNativePlayback(playing) {
      try {
        if (window.AndroidBridge && window.AndroidBridge.onPlaybackStateChanged) {
          const curPos = (player && player.getCurrentTime) ? Math.floor(player.getCurrentTime() * 1000) : 0;
          const dur = (player && player.getDuration) ? Math.floor(player.getDuration() * 1000) : 0;
          window.AndroidBridge.onPlaybackStateChanged(
            playing,
            currentSong ? currentSong.title : 'ARocks',
            currentSong ? currentSong.artist : 'Playing in Background',
            currentSong && currentSong.thumbnail ? currentSong.thumbnail : '',
            curPos,
            dur
          );
        }
      } catch (e) {
        console.warn('Bridge playback state error:', e);
      }
    }

    let lastReportedSec = -1;
    function reportNativeProgress(curSec, durSec) {
      try {
        const floorSec = Math.floor(curSec);
        if (floorSec !== lastReportedSec) {
          lastReportedSec = floorSec;
          if (window.AndroidBridge && window.AndroidBridge.updatePlaybackProgress) {
            window.AndroidBridge.updatePlaybackProgress(
              Math.floor(curSec * 1000),
              Math.floor(durSec * 1000),
              isPlaying
            );
          }
        }
      } catch (e) {}
    }

    function onPlayerStateChange(event) {
      if (event.data === YT.PlayerState.PLAYING) {
        isPlaying = true;
        updatePlayIcons();
        startProgressTracking();
        checkAndBypassAds();
        if (isHDQuality && player && player.setPlaybackQuality) {
          try { player.setPlaybackQuality('hd1080'); } catch(e) {}
        }
        notifyNativePlayback(true);
      } else if (event.data === YT.PlayerState.PAUSED) {
        isPlaying = false;
        updatePlayIcons();
        stopProgressTracking();
        notifyNativePlayback(false);
      } else if (event.data === YT.PlayerState.ENDED) {
        notifyNativePlayback(false);
        handleTrackFinished();
      }
    }

    function onPlayerError(e) {
      console.warn("Playback error:", e.data);
      setTimeout(() => playNext(), 800);
    }

    function checkAndBypassAds() {
      if (!player) return;
      try {
        const adEl = document.querySelector('.ad-showing, .video-ads, .ytp-ad-module');
        if (adEl) {
          player.mute();
          player.setPlaybackRate(16);
          const skipBtn = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern');
          if (skipBtn) skipBtn.click();
        } else {
          player.unMute();
          player.setPlaybackRate(1);
        }
      } catch (e) {}
    }

    // --- REPLAY & CONTINUOUS QUEUE ADVANCEMENT ---
    function handleTrackFinished() {
      if (repeatMode === 'one') {
        if (player && player.seekTo) {
          player.seekTo(0, true);
          player.playVideo();
          isPlaying = true;
          updatePlayIcons();
          startProgressTracking();
          notifyNativePlayback(true);
        } else if (currentSong) {
          playSong(currentSong, false, activePlaybackContext);
        }
      } else if (repeatMode === 'all') {
        playNext();
      } else if (queueIndex < queue.length - 1) {
        // ALWAYS play the next track directly below in the queue (even when replaying previous songs!)
        playNext();
      } else if (autoplayEnabled) {
        // Only fetch external YouTube recommendations when truly at the very end of the queue
        fetchNextSuggestedTrack();
      } else {
        isPlaying = false;
        updatePlayIcons();
      }
    }

    function fetchNextSuggestedTrack() {
      if (!currentSong) return;
      fetch(`/api/related?id=${currentSong.id}`)
        .then(res => res.json())
        .then(data => {
          const related = data.results || [];
          if (related.length > 0) {
            playSong(related[0], true, null);
          } else {
            playNext();
          }
        })
        .catch(() => playNext());
    }

