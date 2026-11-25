    // --- Android Back Navigation Handler ---
    window.handleAppBackPress = function() {
      // 1. Check if any modal or action sheet is open
      const actionSheet = document.getElementById('songActionMenuModal');
      if (actionSheet && actionSheet.classList.contains('active')) {
        closeSongActionMenu();
        return 'handled';
      }
      const quitModal = document.getElementById('quitConfirmModal');
      if (quitModal && quitModal.classList.contains('active')) {
        closeModal('quitConfirmModal');
        return 'handled';
      }
      const sleepModal = document.getElementById('sleepTimerModal');
      if (sleepModal && sleepModal.classList.contains('active')) {
        closeModal('sleepTimerModal');
        return 'handled';
      }
      const addToPlaylistModal = document.getElementById('addToPlaylistModal');
      if (addToPlaylistModal && addToPlaylistModal.classList.contains('active')) {
        closeModal('addToPlaylistModal');
        return 'handled';
      }
      const createPlaylistModal = document.getElementById('createPlaylistModal');
      if (createPlaylistModal && createPlaylistModal.classList.contains('active')) {
        closeModal('createPlaylistModal');
        return 'handled';
      }
      const detailsModal = document.getElementById('songDetailsModal');
      if (detailsModal && (detailsModal.classList.contains('open') || detailsModal.classList.contains('active'))) {
        closeModal('songDetailsModal');
        return 'handled';
      }

      // 2. Check if Fullscreen Player / Cover is open
      const fullPlayer = document.getElementById('fullPlayer');
      if (fullPlayer && fullPlayer.classList.contains('open')) {
        // If viewing Queue inside full player, smoothly return to Cover view first
        const tabQueueBtn = document.getElementById('tabQueueBtn');
        if (tabQueueBtn && tabQueueBtn.classList.contains('active')) {
          switchPlayerView('cover');
          return 'handled';
        }
        // From cover view, back action closes cover and returns to screen beneath
        closeFullscreenPlayer();
        return 'handled';
      }

      // 3. Check if viewing Playlist Detail page
      const playlistDetailPage = document.getElementById('playlistDetailPage');
      if (playlistDetailPage && playlistDetailPage.classList.contains('open')) {
        closePlaylistDetail();
        return 'handled';
      }

      // 4. Check if viewing a tab other than Home
      const homeNavBtn = document.querySelector('.nav-btn[data-view="viewHome"]');
      const homePanel = document.getElementById('viewHome');
      if (homePanel && !homePanel.classList.contains('active')) {
        if (homeNavBtn) {
          homeNavBtn.click();
          return 'handled';
        }
      }

      // 5. Already on Home view with no overlays -> minimize app
      return 'unhandled';
    };

    setupScrubberDrag();
    updateHDQualityUI();
    window.togglePlayPause = togglePlayPause;
    window.playNext = playNext;
    window.playPrev = playPrev;
    window.toggleHDAudio = toggleHDAudio;
    window.openSongActionMenu = openSongActionMenu;
    window.closeSongActionMenu = closeSongActionMenu;
    window.onSheetPlayNext = onSheetPlayNext;
    window.onSheetToggleFav = onSheetToggleFav;
    window.onSheetAddToPlaylist = onSheetAddToPlaylist;
    window.onSheetDownload = onSheetDownload;
    window.seekToMs = function(ms) {
      if (player && player.seekTo) {
        player.seekTo(ms / 1000, true);
      }
    };
    setupInfiniteScroll();
    setupPullToRefresh();
    setupPlayerGestures();
    renderContinueListening();
    renderRecentCarousel();
    renderMostListened();
    renderPopularHindi();
    renderPopularEnglish();
    renderTrendingPunjabi();
    renderPlaylists();
    renderFavorites();
    renderHistory();
    if (window.initOfflineDatabase) {
      window.initOfflineDatabase().then(() => {
        if (window.checkColdStartNetworkAndRoute) {
          window.checkColdStartNetworkAndRoute();
        }
      });
    }
    // Handle Zoom-through Splash Screen Dismissal & Home emergence
    const splashEl = document.getElementById('appSplashScreen');
    const appFrameEl = document.getElementById('appFrame');
    if (splashEl) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        splashEl.classList.add('done');
      } else {
        if (appFrameEl) appFrameEl.classList.add('app-zooming');
        setTimeout(() => {
          splashEl.classList.add('done');
          if (appFrameEl) appFrameEl.classList.remove('app-zooming');
        }, 3250);
      }
    }

    setTimeout(() => updateNavBubblePosition(false), 50);
    window.addEventListener('resize', () => updateNavBubblePosition(false));
