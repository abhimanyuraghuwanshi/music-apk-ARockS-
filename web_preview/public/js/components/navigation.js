    // --- Navigation with Gliding Bubble Indicator & Smooth Page Shifts ---
    const tabOrder = ['viewHome', 'viewSearch', 'viewLibrary'];

    function updateNavBubblePosition(animate = true) {
      const activeBtn = document.querySelector('.nav-btn.active');
      const bubble = document.getElementById('navSlidingBubble');
      const nav = document.getElementById('bottomNav');
      if (!activeBtn || !bubble || !nav) return;

      const activeIconWrap = activeBtn.querySelector('.nav-icon-wrap') || activeBtn;
      const navRect = nav.getBoundingClientRect();
      const iconRect = activeIconWrap.getBoundingClientRect();
      // Target exact center point of the active icon relative to bottomNav container
      const targetX = (iconRect.left - navRect.left) + (iconRect.width / 2);

      if (!animate) {
        bubble.style.transition = 'none';
      } else {
        bubble.style.transition = 'transform 0.38s cubic-bezier(0.34, 1.56, 0.64, 1)';
        bubble.classList.add('shifting');
        setTimeout(() => bubble.classList.remove('shifting'), 380);
      }
      bubble.style.transform = `translateX(${targetX}px)`;
    }

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('active')) return;

        const currentActiveBtn = document.querySelector('.nav-btn.active');
        const prevViewId = currentActiveBtn ? currentActiveBtn.dataset.view : 'viewHome';
        const targetViewId = btn.dataset.view;

        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        updateNavBubblePosition(true);

        const activePanel = document.querySelector('.view-panel.active');
        const targetView = document.getElementById(targetViewId);

        const prevIndex = tabOrder.indexOf(prevViewId);
        const targetIndex = tabOrder.indexOf(targetViewId);
        const isForward = targetIndex > prevIndex;

        if (activePanel && activePanel !== targetView) {
          activePanel.classList.remove('active', 'slide-in-right', 'slide-in-left');
        }

        targetView.classList.remove('slide-in-right', 'slide-in-left');
        void targetView.offsetWidth; // Trigger reflow to restart animation
        targetView.classList.add('active', isForward ? 'slide-in-right' : 'slide-in-left');
        closePlaylistDetail();

        if (targetViewId === 'viewLibrary') {
          switchLibrarySubTab(currentLibrarySubTab || 'subPlaylists');
          renderPlaylists();
          renderFavorites();
          renderHistory();
        } else if (targetViewId === 'viewSearch') {
          if (!searchInput.value.trim()) renderSearchHistory();
        }
      });
    });

    function openFullscreenPlayer() {
      const fullPlayer = document.getElementById('fullPlayer');
      fullPlayer.style.display = 'flex';
      fullPlayer.style.pointerEvents = '';
      fullPlayer.style.transition = 'transform 0.48s cubic-bezier(0.19, 1, 0.22, 1), opacity 0.38s cubic-bezier(0.19, 1, 0.22, 1), border-radius 0.48s ease';
      fullPlayer.style.transform = '';
      fullPlayer.style.borderRadius = '';
      fullPlayer.classList.add('open');
      const albumImg = document.getElementById('fullAlbumImg');
      if (albumImg) {
        albumImg.style.transform = 'scale(0.92)';
        albumImg.style.transition = 'transform 0.45s cubic-bezier(0.2, 0.9, 0.25, 1)';
        requestAnimationFrame(() => {
          albumImg.style.transform = isPlaying ? 'scale(1.02)' : 'scale(1)';
        });
      }
      if (currentSong && currentSong.thumbnail) {
        const bgArtwork = document.getElementById('fullPlayerBgArtwork');
        if (bgArtwork) {
          bgArtwork.style.backgroundImage = `url("${currentSong.thumbnail}")`;
          bgArtwork.classList.add('loaded');
        }
      }
      if (document.getElementById('tabQueueBtn').classList.contains('active')) {
        renderQueueList();
      }
    }

    function closeFullscreenPlayer() {
      const fullPlayer = document.getElementById('fullPlayer');
      const bottomNav = document.querySelector('.bottom-nav');
      const miniPlayer = document.getElementById('miniPlayer');
      const contentArea = document.querySelector('.content-area');
      const topBar = document.querySelector('.top-bar');
      if (!fullPlayer) return;
      fullPlayer.style.transition = 'transform 0.42s cubic-bezier(0.19, 1, 0.22, 1), opacity 0.35s ease, border-radius 0.42s ease';
      fullPlayer.classList.remove('open');
      fullPlayer.style.transform = '';
      fullPlayer.style.borderRadius = '';
      fullPlayer.style.display = '';
      if (bottomNav) {
        bottomNav.style.transition = 'transform 0.38s cubic-bezier(0.19, 1, 0.22, 1)';
        bottomNav.style.transform = 'translateY(0)';
      }
      if (miniPlayer) {
        miniPlayer.style.transition = 'transform 0.38s cubic-bezier(0.19, 1, 0.22, 1), opacity 0.3s ease';
        miniPlayer.style.transform = 'translateY(0)';
        miniPlayer.style.opacity = '1';
      }
      if (contentArea) {
        contentArea.style.transition = 'filter 0.38s ease, transform 0.38s ease, opacity 0.38s ease';
        contentArea.style.filter = '';
        contentArea.style.transform = '';
        contentArea.style.opacity = '';
      }
      if (topBar) {
        topBar.style.transition = 'filter 0.38s ease, opacity 0.38s ease';
        topBar.style.filter = '';
        topBar.style.opacity = '';
      }
    }

    // --- Bidirectional Gestures: Drag-Down to Minimize & Slide-Up on Mini-Player to Open ---
    function setupPlayerGestures() {
      const fullPlayer = document.getElementById('fullPlayer');
      const miniPlayer = document.getElementById('miniPlayer');
      if (!fullPlayer) return;

      // 1. DRAG DOWN ON FULL PLAYER TO MINIMIZE & HORIZONTAL SWIPE BETWEEN COVER AND QUEUE
      let downStartY = 0;
      let downStartX = 0;
      let downCurrentY = 0;
      let downCurrentX = 0;
      let isDraggingDown = false;
      let downStartTime = 0;

      function isInteractiveTarget(target) {
        if (!target) return false;
        return !!target.closest(
          'button, .icon-btn, .row-action-btn, .song-info-btn, .scrubber-track, .scrubber-container, .mode-tab-btn, input, .queue-action-link, .queue-remove-btn, .drag-handle'
        );
      }

      function onDownStart(e) {
        if (!fullPlayer.classList.contains('open')) return;
        if (isInteractiveTarget(e.target)) return;

        const point = e.touches ? e.touches[0] : e;
        downStartY = point.clientY;
        downStartX = point.clientX;
        downCurrentY = downStartY;
        downCurrentX = downStartX;
        isDraggingDown = false;
        downStartTime = Date.now();
      }

      function onDownMove(e) {
        if (downStartY === 0) return;
        const point = e.touches ? e.touches[0] : e;
        downCurrentY = point.clientY;
        downCurrentX = point.clientX;
        const deltaY = downCurrentY - downStartY;
        const deltaX = downCurrentX - downStartX;

        // If moving more horizontally than vertically, do not drag down full player
        if (!isDraggingDown && Math.abs(deltaX) > Math.abs(deltaY)) {
          return;
        }

        if (deltaY > 6) {
          const queueScroll = document.getElementById('queueListScroll');
          const queueTabActive = document.getElementById('tabQueueBtn')?.classList.contains('active');
          if (queueTabActive && queueScroll && queueScroll.scrollTop > 0) {
            return;
          }

          isDraggingDown = true;
          fullPlayer.style.transition = 'none';

          const translateY = Math.max(0, deltaY);
          const progress = Math.min(translateY / (window.innerHeight * 0.75), 1);
          const scale = 1 - (progress * 0.08);
          const borderRadius = progress * 44;

          fullPlayer.style.transform = `translateY(${translateY}px) scale(${scale})`;
          fullPlayer.style.borderRadius = `${borderRadius}px`;

          if (e.cancelable) e.preventDefault();
        }
      }

      function onDownEnd() {
        if (downStartY === 0) return;
        const deltaY = downCurrentY - downStartY;
        const deltaX = downCurrentX - downStartX;
        const duration = Math.max(Date.now() - downStartTime, 1);
        const velocityY = deltaY / duration;
        const velocityX = Math.abs(deltaX) / duration;

        const startX = downStartX;
        const startY = downStartY;

        downStartY = 0;
        downStartX = 0;

        if (isDraggingDown) {
          isDraggingDown = false;
          fullPlayer.style.transition = 'transform 0.38s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.3s ease, border-radius 0.38s ease';

          // Minimize if dragged down more than 90px or with flick velocity > 0.35
          if (deltaY > 90 || (deltaY > 35 && velocityY > 0.35)) {
            closeFullscreenPlayer();
          } else {
            // Snap back smoothly
            fullPlayer.style.transform = 'translateY(0) scale(1)';
            fullPlayer.style.borderRadius = '0px';
            setTimeout(() => {
              if (fullPlayer.classList.contains('open')) {
                fullPlayer.style.transform = '';
                fullPlayer.style.borderRadius = '';
              }
            }, 380);
          }
          return;
        }

        // Horizontal Swipe Transition between Cover and Queue views
        const isCoverActive = document.getElementById('tabCoverBtn')?.classList.contains('active');
        const isQueueActive = document.getElementById('tabQueueBtn')?.classList.contains('active');
        const isHorizontal = Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 40;

        if (isHorizontal) {
          // Swipe to switch views:
          // From Cover: swiping horizontally transitions to Queue
          // (deltaX < -40 drag left, or deltaX > 40 swipe right)
          if (isCoverActive && (deltaX < -40 || deltaX > 40)) {
            if (typeof switchPlayerView === 'function') {
              switchPlayerView('queue');
            }
          } else if (isQueueActive && (deltaX > 40 || deltaX < -40)) {
            // From Queue: swiping back transitions to Cover
            if (typeof switchPlayerView === 'function') {
              switchPlayerView('cover');
            }
          }
        }
      }

      fullPlayer.addEventListener('touchstart', onDownStart, { passive: true });
      fullPlayer.addEventListener('touchmove', onDownMove, { passive: false });
      fullPlayer.addEventListener('touchend', onDownEnd, { passive: true });
      fullPlayer.addEventListener('touchcancel', onDownEnd, { passive: true });

      let isMouseDown = false;
      fullPlayer.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        isMouseDown = true;
        onDownStart(e);
      });
      window.addEventListener('mousemove', (e) => {
        if (isMouseDown) onDownMove(e);
      });
      window.addEventListener('mouseup', () => {
        if (isMouseDown) {
          isMouseDown = false;
          onDownEnd();
        }
      });

      // 2. SLIDE UP ON MINI PLAYER TO OPEN COVER SCREEN
      if (!miniPlayer) return;
      let upStartY = 0;
      let upStartX = 0;
      let upCurrentY = 0;
      let isSlidingUp = false;
      let upStartTime = 0;

      function onMiniTouchStart(e) {
        if (fullPlayer.classList.contains('open')) return;
        if (!currentSong) return;
        if (e.target.closest('#miniPlayBtn, #miniHeartBtn')) return;

        const point = e.touches ? e.touches[0] : e;
        upStartY = point.clientY;
        upStartX = point.clientX;
        upCurrentY = upStartY;
        isSlidingUp = false;
        upStartTime = Date.now();
      }

      function onMiniTouchMove(e) {
        if (upStartY === 0) return;
        const point = e.touches ? e.touches[0] : e;
        const deltaY = upStartY - point.clientY; // positive when dragging up
        const deltaX = point.clientX - upStartX;

        if (!isSlidingUp && Math.abs(deltaX) > Math.abs(deltaY)) {
          return;
        }

        if (deltaY > 8) {
          const bottomNav = document.querySelector('.bottom-nav');
          const contentArea = document.querySelector('.content-area');
          const topBar = document.querySelector('.top-bar');

          if (!isSlidingUp) {
            isSlidingUp = true;
            // Prime full player for live dragging with 3D perspective
            fullPlayer.style.display = 'flex';
            fullPlayer.style.transition = 'none';
            fullPlayer.style.opacity = '1';
            fullPlayer.style.pointerEvents = 'none';
            if (bottomNav) bottomNav.style.transition = 'none';
            miniPlayer.style.transition = 'none';
            if (contentArea) contentArea.style.transition = 'none';
            if (topBar) topBar.style.transition = 'none';

            // Sync background and artwork
            if (currentSong && currentSong.thumbnail) {
              const bgArtwork = document.getElementById('fullPlayerBgArtwork');
              if (bgArtwork) {
                bgArtwork.style.backgroundImage = `url("${currentSong.thumbnail}")`;
                bgArtwork.classList.add('loaded');
              }
            }
          }
          upCurrentY = point.clientY;

          const windowHeight = window.innerHeight;
          const progress = Math.min(deltaY / (windowHeight * 0.75), 1);

          // Phase 1: In the first 65px of upward drag, glide bottom nav & mini-player down offscreen
          const navDropProgress = Math.min(deltaY / 65, 1);
          if (bottomNav) {
            bottomNav.style.transform = `translateY(${navDropProgress * 75}px)`;
          }
          miniPlayer.style.transform = `translateY(${navDropProgress * 85}px)`;
          miniPlayer.style.opacity = `${Math.max(0, 1 - (navDropProgress * 1.2))}`;

          // Live blur & 3D tilt of background content
          const blurPx = progress * 14;
          const bgScale = 1 - (progress * 0.05);
          if (contentArea) {
            contentArea.style.filter = `blur(${blurPx}px)`;
            contentArea.style.transform = `scale(${bgScale})`;
            contentArea.style.opacity = `${Math.max(0.35, 1 - (progress * 0.5))}`;
          }
          if (topBar) {
            topBar.style.filter = `blur(${blurPx}px)`;
            topBar.style.opacity = `${Math.max(0.4, 1 - (progress * 0.5))}`;
          }

          // Phase 2: Full player follows finger and blooms upward with 3D perspective
          const translateY = Math.max(0, windowHeight - deltaY);
          const scale = 0.90 + (progress * 0.10);
          const rotateX = Math.max(0, (1 - progress) * 8); // subtle 3D tilt
          const borderRadius = Math.max(0, (1 - progress) * 44);

          fullPlayer.style.transform = `perspective(1000px) translateY(${translateY}px) rotateX(${rotateX}deg) scale(${scale})`;
          fullPlayer.style.borderRadius = `${borderRadius}px`;

          if (e.cancelable) e.preventDefault();
        }
      }

      function onMiniTouchEnd() {
        if (upStartY === 0) return;
        const deltaY = upStartY - upCurrentY;
        const duration = Math.max(Date.now() - upStartTime, 1);
        const velocity = deltaY / duration;

        upStartY = 0;
        upStartX = 0;

        if (!isSlidingUp) return;
        isSlidingUp = false;
        fullPlayer.style.pointerEvents = '';

        const bottomNav = document.querySelector('.bottom-nav');
        const contentArea = document.querySelector('.content-area');
        const topBar = document.querySelector('.top-bar');

        fullPlayer.style.transition = 'transform 0.38s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.3s ease, border-radius 0.38s ease';
        if (bottomNav) bottomNav.style.transition = 'transform 0.35s cubic-bezier(0.2, 0.9, 0.25, 1)';
        miniPlayer.style.transition = 'transform 0.35s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.28s ease';
        if (contentArea) contentArea.style.transition = 'filter 0.35s ease, transform 0.35s ease, opacity 0.35s ease';
        if (topBar) topBar.style.transition = 'filter 0.35s ease, opacity 0.35s ease';

        // Snap open if dragged up > 80px or flick velocity > 0.3
        if (deltaY > 80 || (deltaY > 30 && velocity > 0.3)) {
          fullPlayer.style.transform = 'translateY(0) scale(1)';
          fullPlayer.style.borderRadius = '0px';
          fullPlayer.classList.add('open');
          if (bottomNav) bottomNav.style.transform = 'translateY(100%)';
          miniPlayer.style.transform = 'translateY(100px)';
          miniPlayer.style.opacity = '0';
          if (contentArea) {
            contentArea.style.filter = 'blur(14px)';
            contentArea.style.transform = 'scale(0.95)';
            contentArea.style.opacity = '0.35';
          }
          if (topBar) {
            topBar.style.filter = 'blur(14px)';
            topBar.style.opacity = '0.4';
          }
          openFullscreenPlayer();
          setTimeout(() => {
            fullPlayer.style.transform = '';
            fullPlayer.style.borderRadius = '';
            fullPlayer.style.display = '';
          }, 380);
        } else {
          // Snap back down to closed state
          fullPlayer.style.transform = 'translateY(100%) scale(0.95)';
          fullPlayer.style.borderRadius = '32px';
          if (bottomNav) bottomNav.style.transform = 'translateY(0)';
          miniPlayer.style.transform = 'translateY(0)';
          miniPlayer.style.opacity = '1';
          if (contentArea) {
            contentArea.style.filter = '';
            contentArea.style.transform = '';
            contentArea.style.opacity = '';
          }
          if (topBar) {
            topBar.style.filter = '';
            topBar.style.opacity = '';
          }
          setTimeout(() => {
            if (!fullPlayer.classList.contains('open')) {
              fullPlayer.style.display = '';
              fullPlayer.style.transform = '';
              fullPlayer.style.borderRadius = '';
            }
          }, 380);
        }
      }

      miniPlayer.addEventListener('touchstart', onMiniTouchStart, { passive: true });
      miniPlayer.addEventListener('touchmove', onMiniTouchMove, { passive: false });
      miniPlayer.addEventListener('touchend', onMiniTouchEnd, { passive: true });
      miniPlayer.addEventListener('touchcancel', onMiniTouchEnd, { passive: true });
    }

    function quitApplication() {
      openModal('quitConfirmModal');
    }

    function confirmQuitApp() {
      closeModal('quitConfirmModal');
      if (player && player.stopVideo) player.stopVideo();
      isPlaying = false;
      stopProgressTracking();
      showToast('Shutting down ARocks...');
      
      if (window.AndroidBridge && window.AndroidBridge.quitApp) {
        window.AndroidBridge.quitApp();
        return;
      }

      setTimeout(() => {
        document.body.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; background:#0a0a0a; color:#fff; font-family:Inter,sans-serif; text-align:center; padding:20px;">
            <div style="width:56px; height:56px; border-radius:50%; background:#242424; display:flex; align-items:center; justify-content:center; margin-bottom:16px;">
              <i class="fa-solid fa-power-off" style="font-size:24px; color:#ff5555;"></i>
            </div>
            <h2 style="font-size:22px; margin-bottom:8px; font-weight:800;">ARocks Terminated</h2>
            <p style="color:#b3b3b3; font-size:14px; margin-bottom:20px;">The player session has ended completely.</p>
            <button onclick="window.location.reload()" style="background:#1ED760; color:#000; border:none; padding:10px 22px; border-radius:500px; font-weight:700; font-size:13px; cursor:pointer;">Restart App</button>
          </div>
        `;
        try { window.close(); } catch (e) {}
      }, 600);
    }

    document.getElementById('miniPlayer').addEventListener('click', (e) => {
      if (e.target.closest('#miniPlayBtn, #miniHeartBtn')) return;
      openFullscreenPlayer();
    });
    document.getElementById('closeFullPlayerBtn').addEventListener('click', closeFullscreenPlayer);

    // Init
    
