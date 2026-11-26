    // --- FAVORITES ENGINE ---
    function toggleHeartForSong(song) {
      const idx = favorites.findIndex(f => f.id === song.id);
      let isNowFav = false;
      if (idx !== -1) {
        favorites.splice(idx, 1);
        isNowFav = false;
      } else {
        favorites.push(song);
        isNowFav = true;
      }
      localStorage.setItem('my_music_favs', JSON.stringify(favorites));

      document.querySelectorAll(`[data-song-id="${song.id}"] .heart-btn`).forEach(btn => {
        btn.classList.toggle('active', isNowFav);
        btn.innerHTML = `<i class="${isNowFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;
      });

      if (currentSong && currentSong.id === song.id) updateHeartUI();
      renderFavorites();
    }

    function toggleHeartForCurrent() {
      if (currentSong) toggleHeartForSong(currentSong);
    }

    function updateHeartUI() {
      if (!currentSong) return;
      const isFav = favorites.some(f => f.id === currentSong.id);

      const fullBtn = document.getElementById('fullFavBtn');
      if (fullBtn) {
        fullBtn.classList.toggle('active', isFav);
        fullBtn.innerHTML = `
          <svg class="ui-svg-icon fav-heart-svg" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
          </svg>
        `;
      }

      const miniBtn = document.getElementById('miniHeartBtn');
      if (miniBtn) {
        miniBtn.classList.toggle('active', isFav);
        miniBtn.innerHTML = `<i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;
      }
    }

    document.getElementById('fullFavBtn').addEventListener('click', toggleHeartForCurrent);

    function playLikedSongByIndex(index) {
      if (favorites.length === 0) return;
      queue = [...favorites];
      queueIndex = index;
      activePlaybackContext = { type: 'liked', name: 'Liked Songs' };
      localStorage.setItem('my_music_active_context', JSON.stringify(activePlaybackContext));
      playSong(queue[index], false, activePlaybackContext);
    }

    function renderFavorites() {
      const el = document.getElementById('favoritesList');
      document.getElementById('favCountBadge').textContent = `${favorites.length} songs`;
      if (favorites.length === 0) {
        el.innerHTML = `<p style="text-align:center; color:var(--spotify-subtext); padding:30px;">Songs you like will appear here.</p>`;
      } else {
        el.innerHTML = favorites.map((s, idx) => {
          const isCur = currentSong && currentSong.id === s.id;
          const safe = encodeURIComponent(JSON.stringify(s));
          return `
            <div class="track-row ${isCur ? 'playing' : ''}" data-song-id="${s.id}" onclick="playLikedSongByIndex(${idx})">
              <span class="track-rank">${idx + 1}</span>
              <img src="${s.thumbnail}" class="track-thumb" alt="${s.title}" loading="lazy">
              <div class="track-meta">
                <div class="track-title">${s.title}</div>
                <div class="track-sub-row">
                  <span class="track-artist">${s.artist}</span>
                  ${s.duration ? `<span class="track-duration-pill">${s.duration}</span>` : ''}
                </div>
              </div>
              <div class="row-actions">
                <button class="row-action-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')))" title="Add to Queue">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="17" y2="6"></line><line x1="3" y1="12" x2="13" y2="12"></line><line x1="3" y1="18" x2="10" y2="18"></line><line x1="17" y1="13" x2="17" y2="21"></line><line x1="13" y1="17" x2="21" y2="17"></line></svg>
                </button>
                <button class="row-action-btn" onclick="event.stopPropagation(); openSongActionMenu(JSON.parse(decodeURIComponent('${safe}')))" title="More Options">
                  <i class="fa-solid fa-ellipsis-vertical"></i>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

