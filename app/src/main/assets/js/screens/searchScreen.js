    // --- Search & Autocomplete ---
    const searchInput = document.getElementById('searchInput');
    const searchClearBtn = document.getElementById('searchClearBtn');
    const suggestionsBox = document.getElementById('suggestionsBox');
    const recentBox = document.getElementById('recentSearchesBox');
    const recentChipsWrap = document.getElementById('recentChipsWrap');

    searchInput.addEventListener('focus', () => {
      if (!searchInput.value.trim()) renderSearchHistory();
    });

    searchInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        searchClearBtn.style.display = 'block';
        requestAnimationFrame(() => searchClearBtn.classList.add('visible'));
      } else {
        searchClearBtn.classList.remove('visible');
        setTimeout(() => {
          if (!searchClearBtn.classList.contains('visible')) searchClearBtn.style.display = 'none';
        }, 350);
      }

      clearTimeout(searchDebounce);
      if (!val) {
        suggestionsBox.style.display = 'none';
        renderSearchHistory();
        return;
      }
      recentBox.style.display = 'none';

      searchDebounce = setTimeout(() => {
        fetch(`/api/suggestions?q=${encodeURIComponent(val)}`)
          .then(res => res.json())
          .then(data => {
            const list = data.suggestions || [];
            if (list.length > 0) {
              suggestionsBox.innerHTML = list.map(item => `
                <div class="suggestion-item" onclick="triggerSearch('${item.replace(/'/g, "\\'")}')">
                  <i class="fa-solid fa-magnifying-glass" style="color: var(--spotify-subtext);"></i>
                  <span>${item}</span>
                </div>
              `).join('');
              suggestionsBox.style.display = 'block';
            } else {
              suggestionsBox.style.display = 'none';
            }
          });
      }, 250);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') triggerSearch(searchInput.value.trim());
    });

    searchClearBtn.addEventListener('click', () => {
      searchInput.value = '';
      searchClearBtn.classList.remove('visible');
      setTimeout(() => { searchClearBtn.style.display = 'none'; }, 350);
      suggestionsBox.style.display = 'none';
      renderSearchHistory();
    });

    function saveSearchQuery(q) {
      if (!q) return;
      searchHistory = [q, ...searchHistory.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 15);
      localStorage.setItem('my_music_search_history', JSON.stringify(searchHistory));
    }

    function renderSearchHistory() {
      if (searchHistory.length === 0) {
        recentBox.style.display = 'none';
        return;
      }
      recentChipsWrap.innerHTML = searchHistory.map(q => `
        <div class="recent-chip" onclick="triggerSearch('${q.replace(/'/g, "\\'")}')">
          <i class="fa-regular fa-clock" style="color:var(--spotify-subtext); font-size:11px;"></i>
          <span>${q}</span>
          <i class="fa-solid fa-xmark chip-del" onclick="event.stopPropagation(); removeSearchItem('${q.replace(/'/g, "\\'")}')"></i>
        </div>
      `).join('');
      recentBox.style.display = 'block';
    }

    function removeSearchItem(q) {
      searchHistory = searchHistory.filter(x => x !== q);
      localStorage.setItem('my_music_search_history', JSON.stringify(searchHistory));
      renderSearchHistory();
    }

    function clearSearchHistory() {
      searchHistory = [];
      localStorage.removeItem('my_music_search_history');
      renderSearchHistory();
    }

    // Infinite Scroll & Pagination for Search
    let currentSearchQuery = '';
    let currentSearchContinuation = null;
    let isFetchingNextSearchPage = false;

    function triggerSearch(query) {
      if (!query) return;
      saveSearchQuery(query);
      searchInput.value = query;
      suggestionsBox.style.display = 'none';
      recentBox.style.display = 'none';
      searchClearBtn.style.display = 'block';

      currentSearchQuery = query;
      currentSearchContinuation = null;
      isFetchingNextSearchPage = false;

      const resultsList = document.getElementById('searchResultsList');
      const resultsHeader = document.getElementById('searchResultsHeader');
      resultsHeader.style.display = 'block';
      resultsList.innerHTML = `<div style="text-align:center; padding:30px; color:var(--spotify-subtext);"><i class="fa-solid fa-spinner fa-spin"></i> Searching songs...</div>`;

      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then(res => res.json())
        .then(data => {
          const songs = data.results || [];
          currentSearchContinuation = data.continuation || null;
          if (songs.length === 0) {
            resultsList.innerHTML = `<p style="text-align:center; color:var(--spotify-subtext); padding:30px;">No results found.</p>`;
            return;
          }
          resultsList.innerHTML = songs.map(s => renderTrackRow(s)).join('');
          
          if (currentSearchContinuation) {
            resultsList.innerHTML += `<div id="searchLoadingMore" style="text-align:center; padding:16px; color:var(--spotify-subtext); font-size:12px; display:none;"><i class="fa-solid fa-spinner fa-spin" style="color:var(--spotify-green);"></i> Loading more tracks...</div>`;
          }
        });
    }

    function fetchNextSearchPage() {
      if (!currentSearchContinuation || isFetchingNextSearchPage) return;
      isFetchingNextSearchPage = true;

      const loadingEl = document.getElementById('searchLoadingMore');
      if (loadingEl) loadingEl.style.display = 'block';

      fetch(`/api/search?continuation=${encodeURIComponent(currentSearchContinuation)}`)
        .then(res => res.json())
        .then(data => {
          const newSongs = data.results || [];
          currentSearchContinuation = data.continuation || null;

          if (loadingEl) loadingEl.remove();

          if (newSongs.length > 0) {
            const resultsList = document.getElementById('searchResultsList');
            const newHtml = newSongs.map(s => renderTrackRow(s)).join('');
            resultsList.insertAdjacentHTML('beforeend', newHtml);

            if (currentSearchContinuation) {
              resultsList.insertAdjacentHTML('beforeend', `<div id="searchLoadingMore" style="text-align:center; padding:16px; color:var(--spotify-subtext); font-size:12px; display:none;"><i class="fa-solid fa-spinner fa-spin" style="color:var(--spotify-green);"></i> Loading more tracks...</div>`);
            }
          }
        })
        .catch(err => {
          console.warn("Failed to load next page:", err);
          if (loadingEl) loadingEl.style.display = 'none';
        })
        .finally(() => {
          isFetchingNextSearchPage = false;
        });
    }

    // Scroll listener on main content area for infinite scroll
    function setupInfiniteScroll() {
      const contentArea = document.querySelector('.content-area');
      contentArea.addEventListener('scroll', () => {
        const searchView = document.getElementById('viewSearch');
        if (!searchView || !searchView.classList.contains('active')) return;
        if (!currentSearchContinuation || isFetchingNextSearchPage) return;

        // Check if scrolled near the bottom (within 250px)
        const scrollBottom = contentArea.scrollHeight - contentArea.scrollTop - contentArea.clientHeight;
        if (scrollBottom < 250) {
          fetchNextSearchPage();
        }
      });
    }

    // Pull-to-refresh on Home Screen
    function setupPullToRefresh() {
      const contentArea = document.querySelector('.content-area');
      const homePanel = document.getElementById('viewHome');
      const indicator = document.getElementById('pullRefreshIndicator');
      const icon = document.getElementById('pullRefreshIcon');
      const text = document.getElementById('pullRefreshText');
      if (!contentArea || !homePanel || !indicator) return;

      let startY = 0;
      let isPulling = false;
      let isRefreshing = false;

      function onTouchStart(e) {
        if (isRefreshing) return;
        if (!homePanel.classList.contains('active')) return;
        if (contentArea.scrollTop > 5) return;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        startY = clientY;
        isPulling = true;
      }

      function onTouchMove(e) {
        if (!isPulling || isRefreshing) return;
        if (!homePanel.classList.contains('active')) return;
        if (contentArea.scrollTop > 0) {
          isPulling = false;
          resetIndicator();
          return;
        }

        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const diffY = clientY - startY;
        const threshold = window.innerHeight / 3; // Must drag down at least 1/3rd of screen height

        if (diffY > 30) {
          const progress = Math.min((diffY - 30) / (threshold - 30), 1.25);
          const pullDist = Math.min(30 + (progress * 55), 85);
          indicator.style.height = `${pullDist}px`;
          indicator.style.opacity = `${Math.min(progress * 1.2, 1)}`;

          if (diffY >= threshold) {
            indicator.classList.add('can-refresh');
            if (text) text.innerText = 'Release to refresh';
          } else {
            indicator.classList.remove('can-refresh');
            if (text) text.innerText = 'Pull down to refresh';
          }
        } else {
          indicator.style.height = '0px';
          indicator.style.opacity = '0';
        }
      }

      function onTouchEnd() {
        if (!isPulling || isRefreshing) return;
        isPulling = false;

        if (indicator.classList.contains('can-refresh')) {
          triggerRefresh();
        } else {
          resetIndicator();
        }
      }

      function resetIndicator() {
        indicator.classList.remove('can-refresh');
        indicator.classList.remove('refreshing');
        indicator.style.height = '0px';
        indicator.style.opacity = '0';
        if (icon) icon.className = 'fa-solid fa-arrow-down pull-refresh-icon';
        if (text) text.innerText = 'Pull to refresh';
      }

      function triggerRefresh() {
        isRefreshing = true;
        indicator.className = 'pull-refresh-indicator refreshing';
        indicator.style.height = '46px';
        indicator.style.opacity = '1';
        if (icon) icon.className = 'fa-solid fa-arrows-rotate pull-refresh-icon';
        if (text) text.innerText = 'Refreshing...';

        try {
          renderContinueListening();
          renderRecentCarousel(true);
          renderMostListened();
          renderPopularHindi(true);
          renderPopularEnglish(true);
          renderTrendingPunjabi(true);
        } catch (err) {
          console.error("Refresh error:", err);
        }

        setTimeout(() => {
          if (text) text.innerText = 'Updated!';
          if (icon) icon.className = 'fa-solid fa-check pull-refresh-icon';
          setTimeout(() => {
            indicator.style.height = '0px';
            indicator.style.opacity = '0';
            setTimeout(() => {
              resetIndicator();
              isRefreshing = false;
            }, 300);
          }, 450);
        }, 750);
      }

      contentArea.addEventListener('touchstart', onTouchStart, { passive: true });
      contentArea.addEventListener('touchmove', onTouchMove, { passive: true });
      contentArea.addEventListener('touchend', onTouchEnd, { passive: true });
      contentArea.addEventListener('touchcancel', onTouchEnd, { passive: true });

      let mouseDown = false;
      contentArea.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        mouseDown = true;
        onTouchStart(e);
      });
      window.addEventListener('mousemove', (e) => {
        if (mouseDown) onTouchMove(e);
      });
      window.addEventListener('mouseup', () => {
        if (mouseDown) {
          mouseDown = false;
          onTouchEnd();
        }
      });
    }

