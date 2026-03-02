// ── lofi radio ───────────────────────────────────────────────────────────────
let lofiAudio   = null;
let lofiPlaying = false;

const lofiToggle = document.getElementById('lofi-toggle');

async function toggleLofi() {
  if (lofiPlaying) {
    lofiAudio.pause();
    lofiAudio = null;
    lofiPlaying = false;
    lofiToggle.classList.remove('playing');
    return;
  }

  // Curated western lofi streams — tries each in order until one works
  const STREAMS = [
    'https://streams.ilovemusic.de/iloveradio17.mp3',
    'https://stream.laut.fm/lofi',
    'https://streaming.radio.co/s3f784f085/listen',
  ];

  function tryStream(index) {
    if (index >= STREAMS.length) {

      lofiPlaying = false;
      lofiToggle.classList.remove('playing');
      return;
    }
    lofiAudio = new Audio(STREAMS[index]);
    lofiAudio.volume = 0.4;
    lofiAudio.play().then(() => {
      lofiPlaying = true;
      lofiToggle.classList.add('playing');

    }).catch(() => tryStream(index + 1));
    lofiAudio.onerror = () => tryStream(index + 1);
  }

  tryStream(0);
}


const API = '';

const searchInput    = document.getElementById('search-input');
const dropdown       = document.getElementById('dropdown');
const cd             = document.getElementById('cd');
const viewLanding    = document.getElementById('view-landing');
const viewResults    = document.getElementById('view-results');
const viewSonglist   = document.getElementById('view-songlist');
const trackList      = document.getElementById('track-list');
const albumCover     = document.getElementById('album-cover');
const albumTrackName = document.getElementById('album-track-name');
const albumArtist    = document.getElementById('album-artist');
const sourceBadge    = document.getElementById('source-badge');
const spinAgainBtn   = document.getElementById('spin-again');
const songlistItems  = document.getElementById('songlist-items');
const songlistCount  = document.getElementById('songlist-count');

let likedSongs   = [];
let currentAudio = null;
let searchTimer  = null;

const FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect width='100' height='100' fill='%23E9E7F8'/%3E%3Ctext x='50%25' y='55%25' dominant-baseline='middle' text-anchor='middle' fill='%236858F8' font-size='36'%3E♪%3C/text%3E%3C/svg%3E";

// ── autocomplete ──────────────────────────────────────────────────────────────

// extract just the song name part (before any " - ")
function songPart(raw) {
  const idx = raw.indexOf(' - ');
  return idx !== -1 ? raw.slice(0, idx).trim() : raw.trim();
}

// extract artist part (after " - "), empty string if none
function artistPart(raw) {
  const idx = raw.indexOf(' - ');
  return idx !== -1 ? raw.slice(idx + 3).trim() : '';
}

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const raw = searchInput.value.trim();
  const song   = songPart(raw);
  const artist = artistPart(raw);
  if (song.length < 2) { dropdown.classList.remove('open'); return; }
  searchTimer = setTimeout(() => fetchSearch(song, artist), 300);
});

searchInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    dropdown.classList.remove('open');
    const raw = searchInput.value.trim();
    if (!raw) return;
    const params = { track_name: songPart(raw) };
    const artist = artistPart(raw);
    if (artist) params.artists = artist;
    triggerRecommend(params);
  }
  if (e.key === 'Escape') dropdown.classList.remove('open');
});

document.addEventListener('click', e => {
  if (!e.target.closest('.search-wrap')) dropdown.classList.remove('open');
});

async function fetchSearch(song, artist = '') {
  try {
    const res  = await fetch(`${API}/api/search?q=${encodeURIComponent(song)}`);
    const data = await res.json();
    let results = data.results || [];
    // filter by artist client-side if provided
    if (artist.length >= 2) {
      const a = artist.toLowerCase();
      results = results.filter(s => s.artists.toLowerCase().includes(a));
    }
    renderDropdown(results);
  } catch {}
}

function renderDropdown(items) {
  if (!items.length) { dropdown.classList.remove('open'); return; }
  dropdown.innerHTML = items.map(s => `
    <div class="dropdown-item"
         data-track-id="${esc(s.track_id)}"
         data-track-name="${esc(s.track_name)}"
         data-artists="${esc(s.artists)}">
      <img src="${s.image || FALLBACK}" onerror="this.src='${FALLBACK}'" />
      <div>
        <div class="d-name">${esc(s.track_name)}</div>
        <div class="d-artist">${esc(s.artists)}</div>
      </div>
    </div>
  `).join('');
  dropdown.classList.add('open');
  dropdown.querySelectorAll('.dropdown-item').forEach(el => {
    el.addEventListener('click', () => {
      searchInput.value = `${el.dataset.trackName} — ${el.dataset.artists}`;
      dropdown.classList.remove('open');
      triggerRecommend({ track_id: el.dataset.trackId, track_name: el.dataset.trackName, artists: el.dataset.artists });
    });
  });
}

// ── trigger recommend ─────────────────────────────────────────────────────────
function triggerRecommend(params) {
  cd.classList.add('spinning');
  const qs = new URLSearchParams(params).toString();
  fetch(`${API}/api/recommend?${qs}`)
    .then(r => r.json())
    .then(data => {
      if (data.detail || data.error) throw new Error(data.detail || data.error);
      cd.classList.add('fade-out');
      setTimeout(() => showResults(data), 400);
    })
    .catch(err => {
      cd.classList.remove('spinning');
      cd.classList.remove('fade-out');
      alert('Something went wrong: ' + err.message);
    });
}

// ── show results ──────────────────────────────────────────────────────────────
function showResults(data) {
  sourceBadge.textContent = data.source === 'chatgpt' ? 'via chatgpt' : 'via knn';

  trackList.innerHTML = data.recommendations.map(s => `
    <div class="track-card"
         data-image="${esc(s.image || FALLBACK)}"
         data-name="${esc(s.track_name)}"
         data-artist="${esc(s.artists)}"
         data-track-id="${esc(s.track_id || '')}"
         data-preview="${esc(s.preview_url || '')}">
      <span class="track-waveform">
        <span class="bar"></span>
        <span class="bar"></span>
        <span class="bar"></span>
      </span>
      <span class="track-heart" onclick="toggleHeart(this)">♡</span>
      <div class="track-info">
        <div class="track-name">${esc(s.track_name)}</div>
        <div class="track-artist">${esc(s.artists)}</div>
      </div>
      ${s.similarity ? `<span class="track-sim">${Math.round(s.similarity * 100)}%</span>` : ''}
      <span class="track-spotify" title="Open in Spotify">↗</span>
    </div>
  `).join('');

  const first = data.recommendations[0];
  if (first) setAlbumCover(first.image || FALLBACK, first.track_name, first.artists);

  trackList.querySelectorAll('.track-card').forEach(card => {
    card.addEventListener('mouseenter', () => {
      setAlbumCover(card.dataset.image, card.dataset.name, card.dataset.artist);
    });
    card.addEventListener('click', () => {
      const trackId = card.dataset.trackId;
      if (!trackId) return;
      openSpotifyPlayer(trackId);
    });
  });

  viewLanding.classList.remove('active');
  viewResults.classList.add('active');
  window.scrollTo(0, 0);
  requestAnimationFrame(() => viewResults.classList.add('visible'));
}

// ── go home ───────────────────────────────────────────────────────────────────
function goHome() {
  stopPreview();
  viewSonglist.classList.remove('active');
  viewSonglist.classList.remove('visible');
  viewResults.classList.remove('visible');
  setTimeout(() => {
    viewResults.classList.remove('active');
    viewLanding.classList.add('active');
    cd.classList.remove('spinning');
    cd.classList.remove('fade-out');
    searchInput.value = '';
    trackList.innerHTML = '';
  }, 300);
}

spinAgainBtn.addEventListener('click', goHome);

// ── album cover ───────────────────────────────────────────────────────────────
function setAlbumCover(src, name, artist) {
  albumCover.classList.remove('loaded');
  albumCover.src = src || FALLBACK;
  albumCover.onload  = () => albumCover.classList.add('loaded');
  albumCover.onerror = () => { albumCover.src = FALLBACK; albumCover.classList.add('loaded'); };
  albumTrackName.textContent = name   || '';
  albumArtist.textContent    = artist || '';
}

// ── heart ─────────────────────────────────────────────────────────────────────
function toggleHeart(el) {
  el.classList.toggle('liked');
  const isLiked = el.classList.contains('liked');
  el.textContent = isLiked ? '♥' : '♡';
  const card = el.closest('.track-card');
  const song = {
    track_name:  card.dataset.name,
    artists:     card.dataset.artist,
    image:       card.dataset.image,
    preview_url: card.dataset.preview || '',
  };
  if (isLiked) {
    if (!likedSongs.find(s => s.track_name === song.track_name && s.artists === song.artists)) {
      likedSongs.push(song);
    }
  } else {
    likedSongs = likedSongs.filter(s => !(s.track_name === song.track_name && s.artists === song.artists));
  }
}

// ── song list ─────────────────────────────────────────────────────────────────
function showSongList() {
  stopPreview();
  viewLanding.classList.remove('active');
  viewResults.classList.remove('active');
  viewResults.classList.remove('visible');
  viewSonglist.classList.add('active');

  songlistCount.textContent = `${likedSongs.length} song${likedSongs.length !== 1 ? 's' : ''}`;

  if (!likedSongs.length) {
    songlistItems.innerHTML = '<div class="songlist-empty">no hearted songs yet — go find some ♡</div>';
  } else {
    songlistItems.innerHTML = likedSongs.map((s, i) => `
      <div class="songlist-item" id="sli-${i}">
        <span class="songlist-num">${i + 1}</span>
        <div class="songlist-info">
          <div class="songlist-name">${esc(s.track_name)}</div>
          <div class="songlist-artist">${esc(s.artists)}</div>
        </div>
        <div class="songlist-preview">
          ${s.preview_url
            ? `<button class="preview-btn" onclick="togglePreview(this, '${s.preview_url}')">▶</button>`
            : `<button class="preview-btn" disabled style="opacity:.3;border-color:#ccc;color:#ccc" title="no preview available">▶</button>`
          }
        </div>
        <button class="songlist-unheart" onclick="removeFromList(${i})">♥</button>
      </div>
    `).join('');
  }

  requestAnimationFrame(() => viewSonglist.classList.add('visible'));
}

function removeFromList(i) {
  likedSongs.splice(i, 1);
  showSongList();
}

function togglePreview(btn, url) {
  if (currentAudio && !currentAudio.paused) {
    stopPreview();
    if (btn.classList.contains('playing')) return;
  }
  document.querySelectorAll('.preview-btn').forEach(b => { b.classList.remove('playing'); b.textContent = '▶'; });
  currentAudio = new Audio(url);
  currentAudio.play();
  btn.classList.add('playing');
  btn.textContent = '■';
  currentAudio.onended = () => { btn.classList.remove('playing'); btn.textContent = '▶'; };
}

function stopPreview() {
  document.querySelectorAll('.track-card.playing-preview').forEach(c => c.classList.remove('playing-preview'));
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  document.querySelectorAll('.preview-btn').forEach(b => { b.classList.remove('playing'); b.textContent = '▶'; });
}

// ── helpers ───────────────────────────────────────────────────────────────────
function esc(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
// ── draggable CD spin ─────────────────────────────────────────────────────────
(function() {
  const cdEl = document.getElementById('cd');
  let isDragging = false;
  let lastAngle  = 0;
  let rotation   = 0;
  let velocity   = 0;
  let lastTime   = 0;
  let rafId      = null;

  function getAngle(e, el) {
    const r   = el.getBoundingClientRect();
    const cx  = r.left + r.width  / 2;
    const cy  = r.top  + r.height / 2;
    const dx  = (e.clientX || e.touches[0].clientX) - cx;
    const dy  = (e.clientY || e.touches[0].clientY) - cy;
    return Math.atan2(dy, dx) * (180 / Math.PI);
  }

  function applyRotation() {
    cdEl.style.transform = `rotate(${rotation}deg)`;
  }

  function coast() {
    if (Math.abs(velocity) < 0.05) { velocity = 0; return; }
    velocity *= 0.95;
    rotation += velocity;
    applyRotation();
    rafId = requestAnimationFrame(coast);
  }

  cdEl.addEventListener('mousedown', e => {
    if (cdEl.classList.contains('spinning')) return; // don't interfere with API spin
    e.preventDefault();
    isDragging = true;
    lastAngle  = getAngle(e, cdEl);
    lastTime   = performance.now();
    cancelAnimationFrame(rafId);
    cdEl.style.transition = 'none';
    cdEl.style.cursor = 'grabbing';
  });

  document.addEventListener('mousemove', e => {
    if (!isDragging) return;
    const now      = performance.now();
    const angle    = getAngle(e, cdEl);
    const delta    = angle - lastAngle;
    // Handle wrap-around at ±180
    const wrapped  = delta > 180 ? delta - 360 : delta < -180 ? delta + 360 : delta;
    velocity       = wrapped / Math.max(1, now - lastTime) * 16;
    rotation      += wrapped;
    lastAngle      = angle;
    lastTime       = now;
    applyRotation();
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    cdEl.style.cursor = 'grab';
    rafId = requestAnimationFrame(coast);
  });

  // Touch support
  cdEl.addEventListener('touchstart', e => {
    if (cdEl.classList.contains('spinning')) return;
    isDragging = true;
    lastAngle  = getAngle(e, cdEl);
    lastTime   = performance.now();
    cancelAnimationFrame(rafId);
  }, { passive: true });

  cdEl.addEventListener('touchmove', e => {
    if (!isDragging) return;
    const now     = performance.now();
    const angle   = getAngle(e, cdEl);
    const delta   = angle - lastAngle;
    const wrapped = delta > 180 ? delta - 360 : delta < -180 ? delta + 360 : delta;
    velocity      = wrapped / Math.max(1, now - lastTime) * 16;
    rotation     += wrapped;
    lastAngle     = angle;
    lastTime      = now;
    applyRotation();
  }, { passive: true });

  cdEl.addEventListener('touchend', () => {
    isDragging = false;
    rafId = requestAnimationFrame(coast);
  });

  // Show grab cursor on hover
  cdEl.style.cursor = 'grab';
})();


// ── spotify inline player ─────────────────────────────────────────────────────
const spotifyPlayer = document.getElementById('spotify-player');
const spotifyIframe = document.getElementById('spotify-iframe');
const spotifyClose  = document.getElementById('spotify-close');

function openSpotifyPlayer(trackId) {
  spotifyIframe.src = `https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`;
  spotifyPlayer.classList.add('open');
}

spotifyClose.addEventListener('click', () => {
  spotifyPlayer.classList.remove('open');
  setTimeout(() => { spotifyIframe.src = ''; }, 350);
});