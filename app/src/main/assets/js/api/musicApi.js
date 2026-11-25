// --- Music API Client (Centralized) ---
const MusicAPI = {
  fetchRelated: function(songId) {
    return fetch('/api/related?id=' + encodeURIComponent(songId)).then(res => res.json());
  },
  fetchDetails: function(songId) {
    return fetch('/api/details?id=' + encodeURIComponent(songId)).then(res => res.json());
  },
  fetchSuggestions: function(query) {
    return fetch('/api/suggestions?q=' + encodeURIComponent(query)).then(res => res.json());
  },
  search: function(query) {
    return fetch('/api/search?q=' + encodeURIComponent(query)).then(res => res.json());
  },
  searchMore: function(continuation) {
    return fetch('/api/search?continuation=' + encodeURIComponent(continuation)).then(res => res.json());
  }
};
