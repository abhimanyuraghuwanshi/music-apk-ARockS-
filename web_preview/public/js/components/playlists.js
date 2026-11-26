    // --- PLAYLIST DETAILS VIEW ---
    function openPlaylistDetail(playlistId) {
      viewingPlaylistId = playlistId;
      const pl = playlists.find(p => p.id === playlistId);
      if (!pl) return;

      const headerTitleEl = document.getElementById('detailHeaderTitle');
      if (headerTitleEl) headerTitleEl.textContent = pl.name;
      document.getElementById('detailPlaylistName').textContent = pl.name;
      document.getElementById('detailPlaylistCount').textContent = `${pl.songs.length} Tracks`;

      const coverBox = document.getElementById('detailCoverBox');
      if (pl.songs.length > 0) {
        coverBox.innerHTML = `<img src="${pl.songs[0].thumbnail}" alt="${pl.name}">`;
      } else {
        coverBox.innerHTML = `<i class="fa-solid fa-music" style="font-size: 48px; color: var(--spotify-green);"></i>`;
      }

      document.getElementById('detailPlayAllBtn').onclick = () => playPlaylistSongByIndex(playlistId, 0);
      document.getElementById('detailDeleteBtn').onclick = () => deletePlaylistFromDetail(playlistId);

      renderPlaylistTracks(pl);
      document.getElementById('playlistDetailPage').classList.add('active');
    }

    function closePlaylistDetail() {
      document.getElementById('playlistDetailPage').classList.remove('active');
      viewingPlaylistId = null;
    }

    function renderPlaylistTracks(pl) {
      const listEl = document.getElementById('playlistTracksList');
      if (pl.songs.length === 0) {
        listEl.innerHTML = `<p style="text-align:center; color:var(--spotify-subtext); padding:30px;">This playlist is empty. Add songs from search!</p>`;
        return;
      }
      listEl.innerHTML = pl.songs.map((song, idx) => {
        const isCur = currentSong && currentSong.id === song.id;
        const isFav = favorites.some(f => f.id === song.id);
        const safe = encodeURIComponent(JSON.stringify(song));
        return `
          <div class="track-row ${isCur ? 'playing' : ''}" data-song-id="${song.id}" onclick="playPlaylistSongByIndex('${pl.id}', ${idx})">
            <span class="track-rank">${idx + 1}</span>
            <img src="${song.thumbnail}" class="track-thumb" alt="${song.title}" loading="lazy">
            <div class="track-meta">
              <div class="track-title">${song.title}</div>
              <div class="track-sub-row">
                <span class="track-artist">${song.artist}</span>
                ${song.duration ? `<span class="track-duration-pill">${song.duration}</span>` : ''}
              </div>
            </div>
            <div class="row-actions">
              <button class="row-action-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')))" title="Add to Queue">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="17" y2="6"></line><line x1="3" y1="12" x2="13" y2="12"></line><line x1="3" y1="18" x2="10" y2="18"></line><line x1="17" y1="13" x2="17" y2="21"></line><line x1="13" y1="17" x2="21" y2="17"></line></svg>
              </button>
              <button class="row-action-btn" onclick="event.stopPropagation(); openSongActionMenu(JSON.parse(decodeURIComponent('${safe}')))" title="More Options">
                <i class="fa-solid fa-ellipsis-vertical"></i>
              </button>
              <button class="row-action-btn" onclick="event.stopPropagation(); removeSongFromPlaylist('${pl.id}', '${song.id}')" title="Remove from Playlist">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function playPlaylistSongByIndex(playlistId, index) {
      const pl = playlists.find(p => p.id === playlistId);
      if (!pl || pl.songs.length === 0) return;
      queue = [...pl.songs];
      queueIndex = index;
      activePlaybackContext = { type: 'playlist', id: pl.id, name: pl.name };
      localStorage.setItem('my_music_active_context', JSON.stringify(activePlaybackContext));
      playSong(queue[index], false, activePlaybackContext);
    }

    function removeSongFromPlaylist(playlistId, songId) {
      const pl = playlists.find(p => p.id === playlistId);
      if (!pl) return;
      pl.songs = pl.songs.filter(s => s.id !== songId);
      localStorage.setItem('my_music_playlists', JSON.stringify(playlists));
      renderPlaylistTracks(pl);
      renderPlaylists();
    }

    function deletePlaylistFromDetail(playlistId) {
      if (!confirm("Are you sure you want to delete this playlist?")) return;
      playlists = playlists.filter(p => p.id !== playlistId);
      localStorage.setItem('my_music_playlists', JSON.stringify(playlists));
      closePlaylistDetail();
      renderPlaylists();
    }

    // --- PLAYLIST CREATION & ADDING ---
    function openCreatePlaylistModal() {
      document.getElementById('newPlaylistInput').value = '';
      document.getElementById('createPlaylistModal').classList.add('active');
    }

    function openModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.add('active');
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.remove('active');
    }

    function confirmCreatePlaylist() {
      const name = document.getElementById('newPlaylistInput').value.trim();
      if (!name) return;
      const newPl = {
        id: 'pl_' + Date.now(),
        name: name,
        songs: []
      };
      playlists.push(newPl);
      localStorage.setItem('my_music_playlists', JSON.stringify(playlists));
      closeModal('createPlaylistModal');
      renderPlaylists();

      if (selectedSongForPlaylist) {
        addSongToPlaylist(newPl.id, selectedSongForPlaylist);
        selectedSongForPlaylist = null;
      }
    }

    function openAddToPlaylistForCurrent() {
      if (currentSong) {
        openAddToPlaylist(currentSong);
      } else {
        showToast('No song currently playing');
      }
    }

    function openAddToPlaylist(song) {
      if (!song) return;
      selectedSongForPlaylist = song;
      const listEl = document.getElementById('playlistSelectList');
      if (!playlists || playlists.length === 0) {
        listEl.innerHTML = `
          <div style="text-align:center; padding:16px 0; color:var(--spotify-subtext); font-size:13px;">
            No playlists yet. Create one now!
          </div>
          <button class="modal-btn modal-btn-confirm" style="width:100%; margin-top:8px;" onclick="closeModal('addToPlaylistModal'); openCreatePlaylistModal();">
            <i class="fa-solid fa-plus"></i> Create New Playlist
          </button>
        `;
      } else {
        listEl.innerHTML = playlists.map(pl => `
          <div class="playlist-select-item" onclick="addSongToPlaylist('${pl.id}', selectedSongForPlaylist)">
            <i class="fa-solid fa-list-music" style="color:var(--spotify-green);"></i>
            <span style="font-weight:700; flex:1;">${pl.name}</span>
            <span style="font-size:11px; color:var(--spotify-subtext);">${pl.songs.length} tracks</span>
          </div>
        `).join('') + `
          <div style="margin-top:12px; text-align:center;">
            <button class="sub-link" style="font-size:12px; color:var(--spotify-green); background:none; border:none; cursor:pointer;" onclick="closeModal('addToPlaylistModal'); openCreatePlaylistModal();">
              <i class="fa-solid fa-plus"></i> Create New Playlist
            </button>
          </div>
        `;
      }
      document.getElementById('addToPlaylistModal').classList.add('active');
    }

    function addSongToPlaylist(playlistId, song) {
      const pl = playlists.find(p => p.id === playlistId);
      if (!pl) return;
      if (!pl.songs.some(s => s.id === song.id)) {
        pl.songs.push(song);
        localStorage.setItem('my_music_playlists', JSON.stringify(playlists));
        showToast(`Added to "${pl.name}"`);
      }
      closeModal('addToPlaylistModal');
      renderPlaylists();
      if (viewingPlaylistId === playlistId) renderPlaylistTracks(pl);
    }

