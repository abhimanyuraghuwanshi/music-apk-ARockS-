    // --- SONG FULL DETAILS MODAL ---
    let currentDetailsCache = {};

    function openSongDetailsModal() {
      if (!currentSong) return;
      const contentEl = document.getElementById('songDetailsContent');
      contentEl.innerHTML = `<div style="text-align:center; padding:20px; color:var(--spotify-subtext);"><i class="fa-solid fa-spinner fa-spin"></i> Loading details...</div>`;
      document.getElementById('songDetailsModal').classList.add('active');

      const cached = currentDetailsCache[currentSong.id];
      if (cached) {
        renderSongDetails(cached);
        return;
      }

      // Initial fast render using currentSong attributes
      renderSongDetails(currentSong);

      fetch(`/api/details?id=${currentSong.id}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.details) {
            const merged = { ...currentSong, ...data.details };
            currentDetailsCache[currentSong.id] = merged;
            renderSongDetails(merged);
          }
        })
        .catch(err => {
          console.warn("Failed to fetch extended track details:", err);
        });
    }

    function renderSongDetails(track) {
      const contentEl = document.getElementById('songDetailsContent');
      let html = '';
      if (track.title) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-solid fa-music"></i> Full Title</span><span class="detail-val">${track.title}</span></div>`;
      if (track.artist) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-solid fa-user"></i> Artist / Channel</span><span class="detail-val">${track.artist}</span></div>`;
      if (track.category) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-solid fa-compact-disc"></i> Category / Genre</span><span class="detail-val">${track.category}</span></div>`;
      if (track.viewCount) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-solid fa-chart-simple"></i> Views</span><span class="detail-val">${track.viewCount}</span></div>`;
      if (track.publishDate) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-regular fa-calendar"></i> Released</span><span class="detail-val">${track.publishDate}</span></div>`;
      if (track.duration) html += `<div class="detail-info-row"><span class="detail-label"><i class="fa-regular fa-clock"></i> Duration</span><span class="detail-val">${track.duration}</span></div>`;

      if (track.keywords && track.keywords.length > 0) {
        html += `
          <div class="detail-info-row" style="flex-direction:column; align-items:flex-start; gap:6px;">
            <span class="detail-label"><i class="fa-solid fa-tags"></i> Tags & Keywords</span>
            <div class="detail-tags-wrap">
              ${track.keywords.map(kw => `<span class="detail-tag-pill">${kw}</span>`).join('')}
            </div>
          </div>
        `;
      }

      contentEl.innerHTML = html || `<p style="text-align:center; color:var(--spotify-subtext);">No additional information available for this track.</p>`;
    }

    // --- Song 3-Dots Action Sheet Menu ---
    let actionSheetCurrentSong = null;

    function openSongActionMenu(song) {
      if (!song || !song.id) return;
      actionSheetCurrentSong = song;

      const thumb = document.getElementById('sheetSongThumb');
      const title = document.getElementById('sheetSongTitle');
      const artist = document.getElementById('sheetSongArtist');

      if (thumb) thumb.src = song.thumbnail || '';
      if (title) title.textContent = song.title || 'Unknown Song';
      if (artist) artist.textContent = song.artist || 'Unknown Artist';

      const isFav = favorites.some(f => f.id === song.id);
      const favLabel = document.getElementById('sheetFavLabel');
      const favIcon = document.getElementById('sheetFavIcon');
      if (favLabel && favIcon) {
        if (isFav) {
          favLabel.textContent = 'Liked (Tap to Unlike)';
          favIcon.innerHTML = '<i class="fa-solid fa-heart" style="color:var(--spotify-green);"></i>';
        } else {
          favLabel.textContent = 'Like Song';
          favIcon.innerHTML = '<i class="fa-regular fa-heart"></i>';
        }
      }

      const modal = document.getElementById('songActionMenuModal');
      if (modal) modal.classList.add('active');
    }

    function closeSongActionMenu() {
      const modal = document.getElementById('songActionMenuModal');
      if (modal) modal.classList.remove('active');
      actionSheetCurrentSong = null;
    }

    function onSheetPlayNext() {
      if (!actionSheetCurrentSong) return;
      const s = actionSheetCurrentSong;
      closeSongActionMenu();
      setAsPlayNext(s);
    }

    function onSheetToggleFav() {
      if (!actionSheetCurrentSong) return;
      const s = actionSheetCurrentSong;
      closeSongActionMenu();
      toggleHeartForSong(s);
    }

    function onSheetAddToPlaylist() {
      if (!actionSheetCurrentSong) return;
      const s = actionSheetCurrentSong;
      closeSongActionMenu();
      openAddToPlaylist(s);
    }

    function onSheetDownload() {
      if (!actionSheetCurrentSong) return;
      const s = actionSheetCurrentSong;
      closeSongActionMenu();
      if (window.startDownloadSong) {
        window.startDownloadSong(s);
      } else {
        showToast('Download started for: ' + (s.title.length > 20 ? s.title.slice(0, 20) + '...' : s.title));
      }
    }

