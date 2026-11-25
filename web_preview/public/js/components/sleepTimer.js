    // --- SLEEP TIMER STATE & CONTROLS ---
    let sleepTimerId = null;
    let sleepTimerSecondsRemaining = 0;
    let sleepTimerTargetTime = 0;
    let sleepTimerInterval = null;
    let activeSleepTimerMinutes = 0;

    function openSleepTimerModal() {
      updateSleepTimerModalState();
      document.getElementById('sleepTimerModal').classList.add('active');
    }

    function updateSleepTimerModalState() {
      const cancelBtn = document.getElementById('cancelSleepTimerBtn');
      const banner = document.getElementById('sleepActiveBanner');
      const countdownText = document.getElementById('sleepActiveCountdownText');

      if (sleepTimerSecondsRemaining > 0) {
        if (cancelBtn) cancelBtn.style.display = 'flex';
        if (banner) banner.style.display = 'flex';
        const mins = Math.floor(sleepTimerSecondsRemaining / 60);
        const secs = sleepTimerSecondsRemaining % 60;
        const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        if (countdownText) countdownText.textContent = `Timer active: ${formatted} remaining`;
      } else {
        if (cancelBtn) cancelBtn.style.display = 'none';
        if (banner) banner.style.display = 'none';
      }

      document.querySelectorAll('.sleep-pill-btn').forEach(btn => {
        const m = parseInt(btn.dataset.mins, 10);
        if (sleepTimerSecondsRemaining > 0 && activeSleepTimerMinutes === m) {
          btn.classList.add('active-timer');
        } else {
          btn.classList.remove('active-timer');
        }
      });
    }

    function setSleepTimer(minutes) {
      cancelSleepTimer(false);

      activeSleepTimerMinutes = minutes;
      sleepTimerSecondsRemaining = minutes * 60;
      sleepTimerTargetTime = Date.now() + (sleepTimerSecondsRemaining * 1000);

      updateSleepTimerUI();

      sleepTimerInterval = setInterval(() => {
        const remaining = Math.max(0, Math.round((sleepTimerTargetTime - Date.now()) / 1000));
        sleepTimerSecondsRemaining = remaining;
        updateSleepTimerUI();
        if (document.getElementById('sleepTimerModal').classList.contains('active')) {
          updateSleepTimerModalState();
        }

        if (remaining <= 0) {
          clearInterval(sleepTimerInterval);
          sleepTimerInterval = null;
          sleepTimerId = null;
          activeSleepTimerMinutes = 0;
          autoTerminateApp();
        }
      }, 1000);

      sleepTimerId = sleepTimerInterval;
      closeModal('sleepTimerModal');
      showToast(`Sleep timer set: app turns off in ${minutes} minutes`);
    }

    function cancelSleepTimer(notify = true) {
      if (sleepTimerInterval) {
        clearInterval(sleepTimerInterval);
        sleepTimerInterval = null;
      }
      sleepTimerId = null;
      activeSleepTimerMinutes = 0;
      sleepTimerSecondsRemaining = 0;
      sleepTimerTargetTime = 0;

      updateSleepTimerUI();
      closeModal('sleepTimerModal');
      if (notify) {
        showToast('Sleep timer turned off');
      }
    }

    function updateSleepTimerUI() {
      const chipBtn = document.getElementById('sleepTimerChipBtn');
      const textEl = document.getElementById('sleepTimerStatusText');
      const headerBtn = document.getElementById('fullSleepTimerBtn');
      const topBadge = document.getElementById('headerSleepBadge');
      const topCountdown = document.getElementById('headerSleepCountdown');

      if (sleepTimerSecondsRemaining > 0) {
        const mins = Math.floor(sleepTimerSecondsRemaining / 60);
        const secs = sleepTimerSecondsRemaining % 60;
        const formatted = mins > 0 ? `${mins}m` : `${secs}s`;
        const digitalFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

        if (chipBtn) chipBtn.classList.add('active');
        if (headerBtn) headerBtn.classList.add('active');
        if (textEl) textEl.textContent = `Sleep: ${formatted}`;

        if (topBadge) topBadge.style.display = 'inline-flex';
        if (topCountdown) topCountdown.textContent = digitalFormatted;
      } else {
        if (chipBtn) chipBtn.classList.remove('active');
        if (headerBtn) headerBtn.classList.remove('active');
        if (textEl) textEl.textContent = 'Sleep Timer';

        if (topBadge) topBadge.style.display = 'none';
        if (topCountdown) topCountdown.textContent = '--:--';
      }
    }

    function autoTerminateApp() {
      showToast('Sleep timer expired. Closing app...');
      if (player && player.stopVideo) {
        try { player.stopVideo(); } catch (e) {}
      }
      isPlaying = false;
      stopProgressTracking();

      setTimeout(() => {
        if (window.AndroidBridge && window.AndroidBridge.quitApp) {
          window.AndroidBridge.quitApp();
          return;
        }
        quitApplication();
      }, 600);
    }

    function renderPlaylists() {
      const grid = document.getElementById('playlistGrid');
      if (!grid) return;
      if (playlists.length === 0) {
        grid.innerHTML = `
          <div class="playlist-empty-state">
            <i class="fa-solid fa-list-ul"></i>
            <p>No playlists created yet</p>
            <button class="playlist-create-btn-tab" onclick="openCreatePlaylistModal()">
              <i class="fa-solid fa-plus"></i> Create your first playlist
            </button>
          </div>
        `;
        return;
      }

      grid.innerHTML = playlists.map(pl => {
        const cover = pl.songs.length > 0 ? pl.songs[0].thumbnail : '';
        return `
          <div class="playlist-tab-row" onclick="openPlaylistDetail('${pl.id}')">
            <div class="playlist-tab-thumb">
              ${cover ? `<img src="${cover}" alt="${pl.name}" loading="lazy">` : `<i class="fa-solid fa-music"></i>`}
            </div>
            <div class="playlist-tab-info">
              <div class="playlist-tab-name">${pl.name}</div>
              <div class="playlist-tab-sub">
                <span class="playlist-tab-badge">${pl.songs.length} ${pl.songs.length === 1 ? 'track' : 'tracks'}</span>
                <span>• Playlist</span>
              </div>
            </div>
            <div class="playlist-tab-action">
              <i class="fa-solid fa-chevron-right"></i>
            </div>
          </div>
        `;
      }).join('');
    }

    const librarySubTabsOrder = ['subDownloaded', 'subPlaylists', 'subLiked', 'subRecent'];
    let currentLibrarySubTab = 'subDownloaded';

    function switchLibrarySubTab(subId) {
      if (subId === currentLibrarySubTab && document.getElementById(subId).classList.contains('active-sub')) {
        return;
      }
      const prevIndex = librarySubTabsOrder.indexOf(currentLibrarySubTab);
      const nextIndex = librarySubTabsOrder.indexOf(subId);
      const isForward = nextIndex >= prevIndex;
      currentLibrarySubTab = subId;

      document.querySelectorAll('.library-tab-pill').forEach(p => p.classList.remove('active'));
      const activePill = document.querySelector(`[data-sub="${subId}"]`);
      if (activePill) activePill.classList.add('active');

      document.querySelectorAll('.library-sub-panel').forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active-sub', 'slide-in-right', 'slide-in-left');
      });

      const targetSub = document.getElementById(subId);
      if (targetSub) {
        targetSub.style.display = 'block';
        void targetSub.offsetWidth; // Force reflow to replay clean animation
        targetSub.classList.add('active-sub', isForward ? 'slide-in-right' : 'slide-in-left');
      }

      if (subId === 'subDownloaded' && window.renderDownloadedSongs) renderDownloadedSongs();
      else if (subId === 'subPlaylists') renderPlaylists();
      else if (subId === 'subLiked') renderFavorites();
      else if (subId === 'subRecent') renderHistory();
    }

