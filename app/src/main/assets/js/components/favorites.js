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
      const icon = `<i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;

      const fullBtn = document.getElementById('fullFavBtn');
      fullBtn.classList.toggle('active', isFav);
      fullBtn.innerHTML = icon;

      const miniBtn = document.getElementById('miniHeartBtn');
      miniBtn.classList.toggle('active', isFav);
      miniBtn.innerHTML = icon;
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
                <button class="row-action-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')))" title="Play Next">
                  <i class="fa-solid fa-forward"></i>
                </button>
                <button class="row-action-btn" onclick="event.stopPropagation(); openAddToPlaylist(JSON.parse(decodeURIComponent('${safe}')))" title="Add to Playlist">
                  <i class="fa-solid fa-plus"></i>
                </button>
                <button class="row-action-btn active heart-btn" onclick="event.stopPropagation(); toggleHeartForSong(JSON.parse(decodeURIComponent('${safe}')))" title="Favorite">
                  <i class="fa-solid fa-heart"></i>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

