    // --- FULL QUEUE VIEW: PREVIOUS + CURRENT (SHIFTS DOWN) + UP-NEXT ---
    function renderQueueList() {
      const listEl = document.getElementById('queueListScroll');
      // Filter out current track from previously played so it only shows songs that were truly played before
      const currentTrack = (queueIndex >= 0 && queueIndex < queue.length) ? queue[queueIndex] : currentSong;
      // Most recently played song is down at the bottom (slice -15, directly preceding Now Playing)
      const verifiedPastSongs = playedQueueHistory.filter(s => !currentTrack || s.id !== currentTrack.id).slice(-15);
      const upcomingSongs = queue.slice(queueIndex + 1);

      const badgeEl = document.getElementById('queueBadgeText');
      if (badgeEl) {
        badgeEl.textContent = 'Queue';
      }

      let html = '';

      // 1. Previously Played Section: ONLY displayed if user has actually played songs before!
      if (verifiedPastSongs.length > 0) {
        html += `
          <div class="queue-section-header">
            <span>Previously Played (${verifiedPastSongs.length})</span>
            <span class="queue-action-link" style="color:#ff5555; font-size:11px;" onclick="clearPlayedQueueHistory()">Clear All</span>
          </div>
        `;
        html += verifiedPastSongs.map((s) => {
          const safe = encodeURIComponent(JSON.stringify(s));
          return `
          <div class="queue-item played" onclick="playPreviouslyPlayedSong(JSON.parse(decodeURIComponent('${safe}')))">
            <span style="font-size:13px; color:var(--spotify-subtext); margin-right:12px; flex-shrink:0;"><i class="fa-solid fa-rotate-left"></i></span>
            <img src="${s.thumbnail}" class="queue-thumb" alt="${s.title}">
            <div class="queue-meta">
              <div class="queue-item-title">${s.title}</div>
              <div class="queue-item-artist">${s.artist}</div>
            </div>
            <button class="row-action-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')))" title="Add to Queue">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="17" y2="6"></line><line x1="3" y1="12" x2="13" y2="12"></line><line x1="3" y1="18" x2="10" y2="18"></line><line x1="17" y1="13" x2="17" y2="21"></line><line x1="13" y1="17" x2="21" y2="17"></line></svg>
            </button>
            <button class="queue-remove-btn" onclick="event.stopPropagation(); removePlayedQueueItem('${s.id}')">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        `;
        }).join('');
      }

      // 2. Currently Playing
      if (currentTrack) {
        html += `<div class="queue-section-header" style="color:var(--spotify-green);"><span>Now Playing</span></div>`;
        html += `
          <div class="queue-item current-now">
            <div class="equalizer-wave" style="margin-right:10px;">
              <div class="eq-bar"></div><div class="eq-bar"></div><div class="eq-bar"></div><div class="eq-bar"></div>
            </div>
            <img src="${currentTrack.thumbnail}" class="queue-thumb" alt="${currentTrack.title}">
            <div class="queue-meta">
              <div class="queue-item-title">${currentTrack.title}</div>
              <div class="queue-item-artist">${currentTrack.artist}</div>
            </div>
          </div>
        `;
      }

      // 3. Upcoming Tracks (Draggable and Reorderable)
      if (upcomingSongs.length > 0) {
        html += `
          <div class="queue-section-header">
            <span>Up Next (${upcomingSongs.length})</span>
            <span class="queue-action-link" style="color:#ff5555; font-size:11px;" onclick="clearUpcomingQueue()">Clear All</span>
          </div>
        `;
        html += upcomingSongs.map((song, relIdx) => {
          const absIdx = queueIndex + 1 + relIdx;
          return `
            <div class="queue-item" 
                 draggable="true" 
                 data-index="${absIdx}"
                 ondragstart="handleQueueDragStart(event, ${absIdx})"
                 ondragover="handleQueueDragOver(event)"
                 ondragenter="handleQueueDragEnter(event)"
                 ondragleave="handleQueueDragLeave(event)"
                 ondrop="handleQueueDrop(event, ${absIdx})"
                 ondragend="handleQueueDragEnd(event)"
                 onclick="jumpToQueueIndex(${absIdx})">
              <span class="drag-handle" 
                    ontouchstart="handleTouchDragStart(event, ${absIdx})"
                    onclick="event.stopPropagation()"><i class="fa-solid fa-grip-lines"></i></span>
              <img src="${song.thumbnail}" class="queue-thumb" alt="${song.title}">
              <div class="queue-meta">
                <div class="queue-item-title">${song.title}</div>
                <div class="queue-item-artist">${song.artist}</div>
              </div>
              <button class="queue-remove-btn" onclick="event.stopPropagation(); removeQueueItem(${absIdx})">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
          `;
        }).join('');
      } else if (typeof isGeneratingQueueSuggestions !== 'undefined' && isGeneratingQueueSuggestions) {
        html += `
          <div style="text-align:center; padding:24px 10px; color:var(--spotify-subtext); font-size:12px;">
            <i class="fa-solid fa-spinner fa-spin" style="color:var(--spotify-green); margin-right:6px;"></i> Finding related songs...
          </div>
        `;
      } else {
        html += `
          <div style="text-align:center; padding:24px 10px; color:var(--spotify-subtext); font-size:12px;">
            No upcoming songs. Search any song and tap <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--spotify-green)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle; margin:0 2px;"><line x1="3" y1="6" x2="17" y2="6"></line><line x1="3" y1="12" x2="13" y2="12"></line><line x1="3" y1="18" x2="10" y2="18"></line><line x1="17" y1="13" x2="17" y2="21"></line><line x1="13" y1="17" x2="21" y2="17"></line></svg> to add to Play Next!
          </div>
        `;
      }

      listEl.innerHTML = html;
    }

    // JUMP TO ANY SONG IN QUEUE (PREVIOUS OR UPCOMING)
    // When an already-played song is tapped, queueIndex is rewound to that exact position so the NEXT song is directly below it!
    function jumpToQueueIndex(index) {
      queueIndex = index;
      playSong(queue[queueIndex], false, activePlaybackContext);
      showToast(`Now playing track #${index + 1}. Up next: track #${index + 2}`);
    }

    // Play previously played song:
    // Selected song becomes Now Playing, and the currently playing song shifts into the Up Next list directly below
    function playPreviouslyPlayedSong(song) {
      if (!song || !song.id) return;
      if (currentSong && currentSong.id === song.id) {
        showToast('Already playing');
        return;
      }

      if (currentSong) {
        const existingIdx = queue.findIndex(s => s.id === song.id);
        if (existingIdx !== -1) {
          queue.splice(existingIdx, 1);
          if (existingIdx < queueIndex) queueIndex--;
        }
        if (queueIndex < 0) queueIndex = 0;
        queue.splice(queueIndex, 0, song);
      } else {
        queue = [song];
        queueIndex = 0;
      }

      playSong(song, false, activePlaybackContext);
      showToast('Playing now');
    }

    function handleQueueDragStart(e, index) {
      dragSourceIndex = index;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', index);
      const row = e.currentTarget;
      requestAnimationFrame(() => {
        row.classList.add('dragging');
      });
    }

    function handleQueueDragOver(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const target = e.currentTarget;
      const targetIndex = parseInt(target.dataset.index, 10);
      if (isNaN(targetIndex) || dragSourceIndex === null || dragSourceIndex === targetIndex) return;

      document.querySelectorAll('.queue-item').forEach(el => {
        const idx = parseInt(el.dataset.index, 10);
        if (isNaN(idx)) return;
        el.classList.remove('shift-down', 'shift-up', 'drag-over-indicator');

        if (dragSourceIndex < targetIndex) {
          // Dragging downwards: items between source and target shift up
          if (idx > dragSourceIndex && idx <= targetIndex) {
            el.classList.add('shift-up');
          }
        } else if (dragSourceIndex > targetIndex) {
          // Dragging upwards: items between target and source shift down
          if (idx >= targetIndex && idx < dragSourceIndex) {
            el.classList.add('shift-down');
          }
        }
      });
      target.classList.add('drag-over-indicator');
    }

    function handleQueueDragEnter(e) {
      e.preventDefault();
    }

    function handleQueueDragLeave(e) {
      // Do not clear classes here to avoid flicker during continuous dragging over sibling elements
    }

    function handleQueueDrop(e, targetIndex) {
      e.preventDefault();
      clearQueueDragVisuals();
      if (dragSourceIndex === null || dragSourceIndex === targetIndex) return;

      const movedItem = queue.splice(dragSourceIndex, 1)[0];
      queue.splice(targetIndex, 0, movedItem);

      renderQueueList();
      showToast('Queue reordered!');
    }

    function handleQueueDragEnd(e) {
      clearQueueDragVisuals();
      dragSourceIndex = null;
    }

    function clearQueueDragVisuals() {
      document.querySelectorAll('.queue-item').forEach(el => {
        el.classList.remove('dragging', 'drag-over-indicator', 'shift-down', 'shift-up');
      });
    }

    // Touch Drag & Drop Support for Mobile Screens with Floating Finger Ghost
    let touchDragSourceIndex = null;
    let touchDragCurrentTargetIndex = null;
    let touchDraggingRow = null;
    let floatingGhostEl = null;
    let touchOffsetY = 0;

    function handleTouchDragStart(e, index) {
      if (e.cancelable) e.preventDefault();
      touchDragSourceIndex = index;
      touchDragCurrentTargetIndex = index;
      const row = e.target.closest('.queue-item');
      if (!row) return;
      touchDraggingRow = row;

      const touch = e.touches[0];
      const rowRect = row.getBoundingClientRect();
      touchOffsetY = touch.clientY - rowRect.top;

      // Create floating ghost clone that sticks right beneath the user's finger
      if (floatingGhostEl) floatingGhostEl.remove();
      floatingGhostEl = row.cloneNode(true);
      floatingGhostEl.className = 'queue-floating-ghost';
      floatingGhostEl.style.width = `${rowRect.width}px`;
      floatingGhostEl.style.top = '0px';
      floatingGhostEl.style.left = `${rowRect.left}px`;
      floatingGhostEl.style.transform = `translate3d(0, ${touch.clientY - touchOffsetY}px, 0) scale(1.03)`;
      document.body.appendChild(floatingGhostEl);

      row.classList.add('dragging');

      const onTouchMove = (moveEvt) => {
        if (moveEvt.cancelable) moveEvt.preventDefault();
        const curTouch = moveEvt.touches[0];
        if (floatingGhostEl) {
          floatingGhostEl.style.transform = `translate3d(0, ${curTouch.clientY - touchOffsetY}px, 0) scale(1.03)`;
        }

        const elUnder = document.elementFromPoint(curTouch.clientX, curTouch.clientY);
        const targetRow = elUnder ? elUnder.closest('.queue-item') : null;
        if (!targetRow || targetRow === touchDraggingRow) return;

        const targetIdx = parseInt(targetRow.dataset.index, 10);
        if (isNaN(targetIdx)) return;
        touchDragCurrentTargetIndex = targetIdx;

        document.querySelectorAll('.queue-item').forEach(el => {
          const idx = parseInt(el.dataset.index, 10);
          if (isNaN(idx)) return;
          el.classList.remove('shift-down', 'shift-up', 'drag-over-indicator');

          if (touchDragSourceIndex < targetIdx) {
            if (idx > touchDragSourceIndex && idx <= targetIdx) {
              el.classList.add('shift-up');
            }
          } else if (touchDragSourceIndex > targetIdx) {
            if (idx >= targetIdx && idx < touchDragSourceIndex) {
              el.classList.add('shift-down');
            }
          }
        });
        targetRow.classList.add('drag-over-indicator');
      };

      const onTouchEnd = () => {
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        if (floatingGhostEl) {
          floatingGhostEl.remove();
          floatingGhostEl = null;
        }
        clearQueueDragVisuals();

        if (touchDragSourceIndex !== null && touchDragCurrentTargetIndex !== null && touchDragSourceIndex !== touchDragCurrentTargetIndex) {
          const moved = queue.splice(touchDragSourceIndex, 1)[0];
          queue.splice(touchDragCurrentTargetIndex, 0, moved);
          renderQueueList();
          showToast('Queue reordered!');
        }
        touchDragSourceIndex = null;
        touchDragCurrentTargetIndex = null;
        touchDraggingRow = null;
      };

      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
    }

    function removeQueueItem(index) {
      queue.splice(index, 1);
      renderQueueList();
    }

    function clearUpcomingQueue() {
      if (queue.length > queueIndex + 1) {
        queue = queue.slice(0, queueIndex + 1);
        renderQueueList();
        showToast('Upcoming queue cleared');
      }
    }

    function shuffleUpcomingQueue() {
      const currentPart = queue.slice(0, queueIndex + 1);
      const upcoming = queue.slice(queueIndex + 1);
      for (let i = upcoming.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
      }
      queue = [...currentPart, ...upcoming];
      renderQueueList();
      showToast('Upcoming queue shuffled!');
    }

