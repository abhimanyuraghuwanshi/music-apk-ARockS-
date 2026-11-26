    // --- Home Feeds: Recent, Most Listened, Featured, Hindi, English ---
    let playCounts = JSON.parse(localStorage.getItem('my_music_play_counts') || '{}');
    
    // Persistent Feed Cache with 6-hour TTL to save mobile data drastically
    const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
    function getCachedFeed(key) {
      try {
        const itemStr = localStorage.getItem('arocks_feed_' + key);
        if (!itemStr) return null;
        const item = JSON.parse(itemStr);
        if (Date.now() - item.time < CACHE_TTL_MS && item.data && item.data.length > 0) {
          return item.data;
        }
      } catch (e) {}
      return null;
    }

    function setCachedFeed(key, data) {
      try {
        if (data && data.length > 0) {
          localStorage.setItem('arocks_feed_' + key, JSON.stringify({
            time: Date.now(),
            data: data
          }));
        }
      } catch (e) {}
    }

    const apiCache = {};

    function recordPlayCount(song) {
      if (!song || !song.id) return;
      playCounts[song.id] = (playCounts[song.id] || 0) + 1;
      localStorage.setItem('my_music_play_counts', JSON.stringify(playCounts));
    }

    // 1. Your Recent Carousel (Compact handy square cards)
    function renderRecentCarousel(allowFetchFallback = true) {
      const el = document.getElementById('carouselRecent');
      if (!el) return;
      if (history && history.length > 0) {
        renderRecentCompactCards(el, history.slice(0, 20));
      } else if (allowFetchFallback) {
        const cached = getCachedFeed('recent_fallback') || apiCache['recent_fallback'];
        if (cached) {
          renderRecentCompactCards(el, cached);
          return;
        }
        el.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 13px;"><i class="fa-solid fa-spinner fa-spin" style="color:var(--spotify-green);"></i> Loading recent hits...</div>`;
        fetch('/api/search?q=' + encodeURIComponent('Top Music Hits 2026'))
          .then(res => res.json())
          .then(data => {
            const results = (data.results || []).slice(0, 20);
            apiCache['recent_fallback'] = results;
            setCachedFeed('recent_fallback', results);
            renderRecentCompactCards(el, results);
          })
          .catch(() => {
            el.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Start playing songs to see your recent plays here!</div>`;
          });
      }
    }

    function renderRecentCompactCards(carouselEl, songs) {
      if (!carouselEl) return;
      if (!songs || songs.length === 0) {
        carouselEl.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Start playing songs to see tracks here!</div>`;
        return;
      }
      carouselEl.innerHTML = songs.map((song) => {
        const safe = encodeURIComponent(JSON.stringify(song));
        return `
          <div class="recent-square-card" data-song-id="${song.id}" onclick="playPreviouslyPlayedSong(JSON.parse(decodeURIComponent('${safe}')))">
            <div class="recent-square-thumb-wrap">
              <img src="${song.thumbnail}" class="recent-square-thumb" alt="${song.title}" loading="lazy">
              <button class="recent-square-playnext-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')));" title="Add to Queue">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="3" y1="6" x2="17" y2="6"></line>
                  <line x1="3" y1="12" x2="13" y2="12"></line>
                  <line x1="3" y1="18" x2="10" y2="18"></line>
                  <line x1="17" y1="13" x2="17" y2="21"></line>
                  <line x1="13" y1="17" x2="21" y2="17"></line>
                </svg>
              </button>
            </div>
            <div class="recent-square-meta">
              <div class="recent-square-title" title="${song.title}">${song.title}</div>
              <div class="recent-square-artist" title="${song.artist}">${song.artist}</div>
            </div>
          </div>
        `;
      }).join('');
    }

    // 2. Most Listened Carousel
    function renderMostListened() {
      const carouselEl = document.getElementById('carouselMostListened');
      if (!carouselEl) return;

      const countMap = {};
      history.forEach(s => {
        const count = playCounts[s.id] || 1;
        countMap[s.id] = { song: s, count };
      });
      favorites.forEach(s => {
        if (!countMap[s.id]) {
          countMap[s.id] = { song: s, count: playCounts[s.id] || 2 };
        } else {
          countMap[s.id].count += 1;
        }
      });

      let sortedList = Object.values(countMap)
        .sort((a, b) => b.count - a.count)
        .map(item => item.song)
        .slice(0, 20);

      if (sortedList.length < 5) {
        const cachedMost = getCachedFeed('most_listened_fallback') || apiCache['most_listened_fallback'];
        if (cachedMost) {
          const extra = cachedMost.filter(s => !sortedList.some(x => x.id === s.id));
          renderCarouselItems(carouselEl, [...sortedList, ...extra].slice(0, 20));
          return;
        }
        carouselEl.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 13px;"><i class="fa-solid fa-spinner fa-spin" style="color:var(--spotify-green);"></i> Loading...</div>`;
        fetch('/api/search?q=' + encodeURIComponent('top trending song'))
          .then(res => res.json())
          .then(data => {
            const results = (data.results || []);
            apiCache['most_listened_fallback'] = results;
            setCachedFeed('most_listened_fallback', results);
            const extra = results.filter(s => !sortedList.some(x => x.id === s.id));
            const merged = [...sortedList, ...extra].slice(0, 20);
            renderCarouselItems(carouselEl, merged);
          })
          .catch(() => renderCarouselItems(carouselEl, sortedList));
      } else {
        renderCarouselItems(carouselEl, sortedList);
      }
    }

    // 3. Popular Hindi Carousel
    function renderPopularHindi(forceRefresh = false) {
      const el = document.getElementById('carouselHindi');
      if (!el) return;

      const cached = (!forceRefresh && (getCachedFeed('hindi') || apiCache['hindi']));
      if (cached) {
        renderCarouselItems(el, cached);
        return;
      }

      fetch('/api/search?q=' + encodeURIComponent('new released bollywood songs'))
        .then(res => res.json())
        .then(data => {
          const results = (data.results || []).slice(0, 20);
          apiCache['hindi'] = results;
          setCachedFeed('hindi', results);
          renderCarouselItems(el, results);
        })
        .catch(err => {
          console.warn("Hindi fetch failed:", err);
          el.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Unable to load Hindi songs right now.</div>`;
        });
    }

    // 4. Popular English Carousel
    function renderPopularEnglish(forceRefresh = false) {
      const el = document.getElementById('carouselEnglish');
      if (!el) return;

      const cached = (!forceRefresh && (getCachedFeed('english') || apiCache['english']));
      if (cached) {
        renderCarouselItems(el, cached);
        return;
      }

      fetch('/api/search?q=' + encodeURIComponent('new released english songs'))
        .then(res => res.json())
        .then(data => {
          const results = (data.results || []).slice(0, 20);
          apiCache['english'] = results;
          setCachedFeed('english', results);
          renderCarouselItems(el, results);
        })
        .catch(err => {
          console.warn("English fetch failed:", err);
          el.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Unable to load English songs right now.</div>`;
        });
    }

    // 5. Trending Punjabi Carousel (Placed at last)
    function renderTrendingPunjabi(forceRefresh = false) {
      const el = document.getElementById('carouselPunjabi');
      if (!el) return;

      const cached = (!forceRefresh && (getCachedFeed('punjabi') || apiCache['punjabi']));
      if (cached) {
        renderCarouselItems(el, cached);
        return;
      }

      fetch('/api/search?q=' + encodeURIComponent('trending punjabi songs'))
        .then(res => res.json())
        .then(data => {
          const results = (data.results || []).slice(0, 20);
          apiCache['punjabi'] = results;
          setCachedFeed('punjabi', results);
          renderCarouselItems(el, results);
        })
        .catch(err => {
          console.warn("Punjabi fetch failed:", err);
          el.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Unable to load Punjabi songs right now.</div>`;
        });
    }

    function renderCarouselItems(carouselEl, songs, isHistory = false) {
      if (!carouselEl) return;
      if (!songs || songs.length === 0) {
        carouselEl.innerHTML = `<div style="padding: 16px; color: var(--spotify-subtext); font-size: 12px;">Start playing songs to see tracks here!</div>`;
        return;
      }
      carouselEl.innerHTML = songs.map((song) => {
        const safe = encodeURIComponent(JSON.stringify(song));
        const clickHandler = isHistory ? `playPreviouslyPlayedSong(JSON.parse(decodeURIComponent('${safe}')))` : `handleSongSelect('${safe}')`;
        return `
          <div class="spotify-card" data-song-id="${song.id}" onclick="${clickHandler}">
            <div class="card-img-wrap">
              <img src="${song.thumbnail}" class="card-img" alt="${song.title}" loading="lazy">
              <button class="card-play-next-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')));" title="Add to Queue">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="3" y1="6" x2="17" y2="6"></line>
                  <line x1="3" y1="12" x2="13" y2="12"></line>
                  <line x1="3" y1="18" x2="10" y2="18"></line>
                  <line x1="17" y1="13" x2="17" y2="21"></line>
                  <line x1="13" y1="17" x2="21" y2="17"></line>
                </svg>
              </button>
            </div>
            <div class="card-title">${song.title}</div>
            <div class="card-artist">${song.artist}</div>
          </div>
        `;
      }).join('');
    }

    function renderTrackRow(song, rank = null, isHistory = false) {
      const isFav = favorites.some(f => f.id === song.id);
      const isCur = currentSong && currentSong.id === song.id;
      const safe = encodeURIComponent(JSON.stringify(song));
      const clickHandler = isHistory ? `playPreviouslyPlayedSong(JSON.parse(decodeURIComponent('${safe}')))` : `handleSongSelect('${safe}')`;
      return `
        <div class="track-row ${isCur ? 'playing' : ''}" data-song-id="${song.id}" onclick="${clickHandler}">
          ${rank ? `<span class="track-rank">${rank}</span>` : ''}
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
          </div>
        </div>
      `;
    }

    function handleSongSelect(encoded) {
      const song = JSON.parse(decodeURIComponent(encoded));
      playSong(song, true, { type: 'general', name: 'Music' });
    }

    function highlightActiveRows() {
      document.querySelectorAll('.track-row').forEach(row => {
        if (currentSong && row.dataset.songId === currentSong.id) {
          row.classList.add('playing');
        } else {
          row.classList.remove('playing');
        }
      });
    }

    // --- Continue Listening ---
    function renderContinueListening() {
      const container = document.getElementById('continueListeningContainer');
      if (!container) return;
      if (hasPlayedMusicThisSession) {
        container.style.display = 'none';
        return;
      }
      const targetSong = (lastPlayed && lastPlayed.id) ? lastPlayed : (history && history.length > 0 ? history[0] : null);
      if (!targetSong) {
        fetch('/api/search?q=' + encodeURIComponent('Latest Trending Music Hits 2026'))
          .then(res => res.json())
          .then(data => {
            const song = (data.results && data.results[0]);
            if (song) {
              displayContinueListening(song, false);
            } else {
              container.style.display = 'none';
            }
          })
          .catch(() => { container.style.display = 'none'; });
        return;
      }
      displayContinueListening(targetSong, targetSong === lastPlayed);
    }

    function displayContinueListening(song, isResume) {
      const container = document.getElementById('continueListeningContainer');
      if (!container || !song) return;
      const safe = encodeURIComponent(JSON.stringify(song));
      const thumb = song.thumbnail || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&q=80';
      container.innerHTML = `
        <div class="continue-listen-box" onclick="${isResume ? 'resumeCachedPlayback()' : `handleSongSelect('${safe}')`}">
          <div class="continue-hero-bg" style="background-image: url('${thumb}');"></div>
          <div class="continue-thumb-wrap">
            <img src="${thumb}" class="continue-thumb" alt="Continue Listening">
          </div>
          <div class="continue-meta">
            <div class="continue-tag"><i class="fa-solid fa-play" style="font-size: 8px;"></i> Continue Listening</div>
            <div class="continue-title">${song.title}</div>
            <div class="continue-artist">${song.artist}</div>
          </div>
          <button class="continue-play-circle" title="Play Now"><i class="fa-solid fa-play"></i></button>
        </div>
      `;
      container.style.display = 'flex';
    }

    function resumeCachedPlayback() {
      if (lastPlayed) {
        if (lastPlayed.cachedQueue && lastPlayed.cachedQueue.length > 0) {
          queue = [...lastPlayed.cachedQueue];
          queueIndex = lastPlayed.queueIndex || 0;
        }
        playSong(lastPlayed, false, lastPlayed.playbackContext);
        if (lastPlayed.position && player) {
          setTimeout(() => player.seekTo(lastPlayed.position, true), 1000);
        }
      }
    }

    function saveLastListened(song) {
      lastPlayed = {
        ...song,
        timestamp: Date.now(),
        playbackContext: activePlaybackContext,
        cachedQueue: queue,
        queueIndex: queueIndex
      };
      localStorage.setItem('my_music_last_played', JSON.stringify(lastPlayed));
    }

    function saveHistory(song) {
      history = [song, ...history.filter(s => s.id !== song.id)].slice(0, 100);
      localStorage.setItem('my_music_history', JSON.stringify(history));
      renderHistory();
    }

    function clearPlayHistory() {
      history = [];
      localStorage.removeItem('my_music_history');
      renderHistory();
    }

    function renderHistory() {
      const el = document.getElementById('historyList');
      if (history.length === 0) {
        el.innerHTML = `<p style="text-align:center; color:var(--spotify-subtext); padding:20px;">No listen history yet.</p>`;
      } else {
        el.innerHTML = history.slice(0, 30).map(s => renderTrackRow(s, null, true)).join('');
      }
    }

