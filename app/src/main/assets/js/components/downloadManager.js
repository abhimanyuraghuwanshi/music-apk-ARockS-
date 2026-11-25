// --- OFFLINE DOWNLOAD MANAGER & STORAGE ENGINE ---
// Uses IndexedDB for reliable, high-capacity offline audio blob storage
// Works seamlessly in Android WebView & standard browser environments.

const DB_NAME = 'arocks_offline_music_db';
const DB_VERSION = 1;
const STORE_NAME = 'offline_tracks';

let offlineDbInstance = null;
let downloadedTracksCache = [];
let activeDownloads = {}; // trackId -> { progress, song }

// 1. Initialize IndexedDB
function initOfflineDatabase() {
  return new Promise((resolve, reject) => {
    if (offlineDbInstance) {
      return resolve(offlineDbInstance);
    }
    if (!window.indexedDB) {
      console.warn("IndexedDB not supported on this device/webview.");
      return resolve(null);
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('downloadedAt', 'downloadedAt', { unique: false });
        store.createIndex('title', 'title', { unique: false });
      }
    };

    request.onsuccess = (e) => {
      offlineDbInstance = e.target.result;
      refreshDownloadedTracksList();
      resolve(offlineDbInstance);
    };

    request.onerror = (e) => {
      console.error("Failed to open offline music database:", e);
      resolve(null);
    };
  });
}

// 2. Fetch and Cache all downloaded tracks
function refreshDownloadedTracksList() {
  return new Promise((resolve) => {
    if (!offlineDbInstance) {
      downloadedTracksCache = [];
      renderDownloadedSongs();
      return resolve([]);
    }

    try {
      const transaction = offlineDbInstance.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = (e) => {
        const records = e.target.result || [];
        // Sort newest first
        records.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
        downloadedTracksCache = records;
        updateDownloadBadgeCount();
        renderDownloadedSongs();
        resolve(records);
      };

      request.onerror = () => {
        downloadedTracksCache = [];
        renderDownloadedSongs();
        resolve([]);
      };
    } catch (e) {
      console.warn("Error reading downloaded songs:", e);
      downloadedTracksCache = [];
      renderDownloadedSongs();
      resolve([]);
    }
  });
}

function updateDownloadBadgeCount() {
  const badge = document.getElementById('downloadedCountBadge');
  if (badge) {
    badge.textContent = `${downloadedTracksCache.length} song${downloadedTracksCache.length === 1 ? '' : 's'}`;
  }
}

function isSongDownloaded(songId) {
  if (!songId) return false;
  return downloadedTracksCache.some(s => s.id === songId);
}

// 3. Download Execution: Downloads audio stream and saves to IndexedDB
async function startDownloadSong(song) {
  if (!song || !song.id) return;
  if (isSongDownloaded(song.id)) {
    showToast(`"${song.title}" is already in Downloads`);
    return;
  }
  if (activeDownloads[song.id]) {
    showToast(`"${song.title}" download already in progress`);
    return;
  }

  showToast(`Downloading: ${song.title}`);
  activeDownloads[song.id] = { progress: 10, song };
  renderDownloadedSongs();

  try {
    // 1. Fetch real audio via server proxy /api/download-audio
    let audioBlob = null;
    let mimeType = 'audio/webm';

    try {
      const res = await fetch(`/api/download-audio?id=${encodeURIComponent(song.id)}`);
      if (res.ok) {
        audioBlob = await res.blob();
        mimeType = res.headers.get('Content-Type') || mimeType;
      }
    } catch (e) {
      console.warn("Direct /api/download-audio proxy fetch error:", e);
    }

    // Fallback: If proxy not reached, query /api/stream and fetch directly
    if (!audioBlob || audioBlob.size < 1000) {
      try {
        const streamRes = await fetch(`/api/stream?id=${encodeURIComponent(song.id)}`);
        if (streamRes.ok) {
          const streamData = await streamRes.json();
          if (streamData && streamData.url) {
            const rawAudioRes = await fetch(streamData.url);
            if (rawAudioRes.ok) {
              audioBlob = await rawAudioRes.blob();
              mimeType = streamData.mimeType || mimeType;
            }
          }
        }
      } catch (e) {
        console.warn("Stream fallback error:", e);
      }
    }

    if (!audioBlob || audioBlob.size < 1000) {
      throw new Error("Unable to obtain audio stream for download");
    }

    activeDownloads[song.id].progress = 85;
    renderDownloadedSongs();

    // Cache thumbnail as Base64/Blob
    let cachedThumb = song.thumbnail;
    try {
      const thumbRes = await fetch(song.thumbnail);
      if (thumbRes.ok) {
        const thumbBlob = await thumbRes.blob();
        cachedThumb = await blobToDataURL(thumbBlob);
      }
    } catch (e) {
      // keep original url
    }

    const offlineRecord = {
      id: song.id,
      title: song.title,
      artist: song.artist,
      duration: song.duration || '',
      thumbnail: cachedThumb || song.thumbnail,
      audioBlob: audioBlob,
      mimeType: mimeType,
      fileSize: audioBlob.size,
      downloadedAt: Date.now()
    };

    await saveOfflineRecord(offlineRecord);
    delete activeDownloads[song.id];
    await refreshDownloadedTracksList();

    showToast(`Downloaded: ${song.title}`);
  } catch (err) {
    console.error("Download failed:", err);
    delete activeDownloads[song.id];
    renderDownloadedSongs();
    showToast(`Failed to download: ${song.title}`);
  }
}

function blobToDataURL(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function saveOfflineRecord(record) {
  return new Promise((resolve, reject) => {
    if (!offlineDbInstance) return resolve(false);
    try {
      const transaction = offlineDbInstance.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = (e) => reject(e);
    } catch (e) {
      reject(e);
    }
  });
}

function removeDownloadedSong(songId, event) {
  if (event) event.stopPropagation();
  if (!songId || !offlineDbInstance) return;

  try {
    const transaction = offlineDbInstance.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const req = store.delete(songId);
    req.onsuccess = async () => {
      await refreshDownloadedTracksList();
      showToast('Removed from Downloads');
    };
  } catch (e) {
    console.warn("Could not delete offline song:", e);
  }
}

// 4. Render Downloaded Screen in Library
function renderDownloadedSongs() {
  const container = document.getElementById('downloadedSongsList');
  if (!container) return;

  const downloadIds = Object.keys(activeDownloads);
  const totalItems = downloadedTracksCache.length + downloadIds.length;

  if (totalItems === 0) {
    container.innerHTML = `
      <div style="padding: 38px 16px; text-align: center; color: var(--spotify-subtext);">
        <i class="fa-solid fa-cloud-arrow-down" style="font-size: 42px; margin-bottom: 14px; color: rgba(255,255,255,0.2);"></i>
        <div style="font-size: 15px; font-weight: 700; color: #fff; margin-bottom: 6px;">No Downloaded Songs</div>
        <div style="font-size: 12.5px; line-height: 1.4; max-width: 260px; margin: 0 auto;">
          Tap the 3-dots menu on any song and select <b style="color:var(--spotify-green);">Download</b> to listen offline without internet.
        </div>
      </div>
    `;
    return;
  }

  let html = '';

  // Render active downloads in progress
  downloadIds.forEach(id => {
    const item = activeDownloads[id];
    const s = item.song;
    html += `
      <div class="track-row" style="opacity: 0.85; pointer-events: none;">
        <img src="${s.thumbnail}" class="track-thumb" alt="${s.title}">
        <div class="track-meta">
          <div class="track-title">${s.title}</div>
          <div class="track-sub-row">
            <span class="track-artist" style="color:var(--spotify-green);"><i class="fa-solid fa-spinner fa-spin"></i> Downloading...</span>
          </div>
        </div>
      </div>
    `;
  });

  // Render completed downloads
  downloadedTracksCache.forEach((song, idx) => {
    const safe = encodeURIComponent(JSON.stringify(song));
    const isPlayingThis = currentSong && currentSong.id === song.id;
    html += `
      <div class="track-row ${isPlayingThis ? 'playing' : ''}" data-song-id="${song.id}" onclick="playDownloadedSong(JSON.parse(decodeURIComponent('${safe}')))">
        <span class="track-rank">${idx + 1}</span>
        <img src="${song.thumbnail}" class="track-thumb" alt="${song.title}" loading="lazy">
        <div class="track-meta">
          <div class="track-title">${song.title}</div>
          <div class="track-sub-row">
            <span class="track-artist">${song.artist}</span>
            <span class="offline-tag-badge"><i class="fa-solid fa-circle-check"></i> Offline</span>
            ${song.duration ? `<span class="track-duration-pill">${song.duration}</span>` : ''}
          </div>
        </div>
        <div class="row-actions">
          <button class="row-action-btn" onclick="event.stopPropagation(); setAsPlayNext(JSON.parse(decodeURIComponent('${safe}')))" title="Play Next">
            <i class="fa-solid fa-forward"></i>
          </button>
          <button class="row-action-btn delete-download-btn" onclick="removeDownloadedSong('${song.id}', event)" title="Delete Download">
            <i class="fa-solid fa-trash-can" style="font-size:13.5px; color:#ff5555;"></i>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

// 5. Offline Audio Playback: Creates Blob ObjectURL or plays via Audio
let offlineAudioPlayer = null;

function playDownloadedSong(song) {
  if (!song) return;

  // If we have an offline Blob, create object URL for standard HTML5 Audio
  if (song.audioBlob && song.audioBlob.size > 200) {
    try {
      if (player && player.pauseVideo) {
        try { player.pauseVideo(); } catch (e) {}
      }
      if (!offlineAudioPlayer) {
        offlineAudioPlayer = new Audio();
        offlineAudioPlayer.addEventListener('ended', () => {
          playNext();
        });
        offlineAudioPlayer.addEventListener('timeupdate', () => {
          if (offlineAudioPlayer.duration) {
            updateProgressBar(offlineAudioPlayer.currentTime, offlineAudioPlayer.duration);
          }
        });
        offlineAudioPlayer.addEventListener('play', () => {
          isPlaying = true;
          updatePlayIcons();
          notifyNativePlayback(true);
        });
        offlineAudioPlayer.addEventListener('pause', () => {
          isPlaying = false;
          updatePlayIcons();
          notifyNativePlayback(false);
        });
      }

      const audioUrl = URL.createObjectURL(song.audioBlob);
      offlineAudioPlayer.src = audioUrl;

      // Update full player and mini player UI
      document.getElementById('miniThumb').src = song.thumbnail || '';
      document.getElementById('miniTitle').textContent = song.title || '';
      document.getElementById('miniArtist').textContent = song.artist || '';
      document.getElementById('miniPlayer').classList.add('active');

      document.getElementById('fullAlbumImg').src = song.thumbnail || '';
      document.getElementById('fullTitle').textContent = song.title || '';
      document.getElementById('fullArtist').textContent = song.artist || '';

      const bgArtwork = document.getElementById('fullPlayerBgArtwork');
      if (bgArtwork && song.thumbnail) {
        bgArtwork.style.backgroundImage = `url("${song.thumbnail}")`;
        bgArtwork.classList.add('loaded');
      }

      currentSong = song;
      isPlaying = true;
      updatePlayIcons();
      highlightActiveRows();
      notifyNativePlayback(true);

      const playPromise = offlineAudioPlayer.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            showToast(`Playing offline: ${song.title}`);
          })
          .catch(e => {
            console.warn("Audio play error, falling back to YouTube stream:", e);
            playSong(song, true, { type: 'downloaded', name: 'Downloads' });
          });
      }
      return;
    } catch (e) {
      console.warn("Could not start HTML5 Audio for blob, falling back:", e);
    }
  }

  // Fallback to standard playSong if connected or standard stream available
  playSong(song, true, { type: 'downloaded', name: 'Downloads' });
}

// 6. Cold-Start Network Verification Rule:
// Promotes to Downloaded screen ONLY IF internet is absent on cold app launch.
// Never forces screen switch during active mid-session brief dropouts.
function checkColdStartNetworkAndRoute() {
  const isOnline = navigator.onLine;

  if (!isOnline) {
    console.log("ARocks: Cold start detected with NO internet connection. Routing to Downloads library.");
    // Wait briefly for DOM readiness
    setTimeout(() => {
      // Navigate to Library -> Downloaded Tab
      const libNavBtn = document.querySelector('[data-view="viewLibrary"]');
      if (libNavBtn) libNavBtn.click();
      if (typeof switchLibrarySubTab === 'function') {
        switchLibrarySubTab('subDownloaded');
      }
      showToast('No internet connection. Opened Downloaded songs.');
    }, 300);
  } else {
    console.log("ARocks: Cold start online. Starting normal home view.");
  }

  // Graceful mid-session network monitoring:
  // Buffers and waits for reconnection; NEVER forces screen switch while playing.
  window.addEventListener('offline', () => {
    console.log("ARocks: Internet connection lost temporarily. Waiting for network without switching screen.");
    showToast('Network disconnected. Waiting for connection...');
  });

  window.addEventListener('online', () => {
    console.log("ARocks: Internet connection restored.");
    showToast('Back online');
  });
}

// Export initialization
window.initOfflineDatabase = initOfflineDatabase;
window.startDownloadSong = startDownloadSong;
window.isSongDownloaded = isSongDownloaded;
window.removeDownloadedSong = removeDownloadedSong;
window.playDownloadedSong = playDownloadedSong;
window.renderDownloadedSongs = renderDownloadedSongs;
window.checkColdStartNetworkAndRoute = checkColdStartNetworkAndRoute;
