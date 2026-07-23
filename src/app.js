const scopes = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read'
];

const $ = (selector) => document.querySelector(selector);
const state = { token: null, deviceId: null, player: null, tracks: [] };
const els = {
  clientId: $('#clientId'), login: $('#loginButton'), logout: $('#logoutButton'), status: $('#authStatus'),
  searchInput: $('#searchInput'), search: $('#searchButton'), refresh: $('#refreshButton'), grid: $('#trackGrid'),
  count: $('#resultCount'), cover: $('#coverArt'), title: $('#trackTitle'), artist: $('#trackArtist'),
  play: $('#playButton'), previous: $('#previousButton'), next: $('#nextButton'), volume: $('#volumeControl')
};

const redirectUri = `${location.origin}${location.pathname}`;

function base64Url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function sha256(value) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
}

function randomString(length = 64) {
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (value) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[value % 62]).join('');
}

async function login() {
  const clientId = els.clientId.value.trim();
  if (!clientId) return setStatus('Client ID を入力してください。');
  localStorage.setItem('spotify_client_id', clientId);
  const verifier = randomString();
  sessionStorage.setItem('spotify_verifier', verifier);
  const challenge = base64Url(await sha256(verifier));
  const params = new URLSearchParams({ response_type: 'code', client_id: clientId, scope: scopes.join(' '), redirect_uri: redirectUri, code_challenge_method: 'S256', code_challenge: challenge });
  location.href = `https://accounts.spotify.com/authorize?${params}`;
}

async function exchangeCode() {
  const code = new URLSearchParams(location.search).get('code');
  if (!code) return;
  history.replaceState({}, document.title, redirectUri);
  const clientId = localStorage.getItem('spotify_client_id');
  const verifier = sessionStorage.getItem('spotify_verifier');
  const body = new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
  const response = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = await response.json();
  state.token = data.access_token;
  sessionStorage.setItem('spotify_token', state.token);
  await bootPlayer();
}

function setStatus(message) { els.status.textContent = message; }
async function api(path, options = {}) {
  const response = await fetch(`https://api.spotify.com/v1${path}`, { ...options, headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  if (!response.ok) throw new Error(`Spotify API error: ${response.status}`);
  return response.json();
}

async function bootPlayer() {
  if (!state.token || !window.Spotify) return;
  state.player = new Spotify.Player({ name: 'Music Shelf Web Player', getOAuthToken: (cb) => cb(state.token), volume: Number(els.volume.value) / 100 });
  state.player.addListener('ready', ({ device_id }) => { state.deviceId = device_id; setStatus('接続済み。曲を選ぶと再生できます。'); loadSavedTracks(); });
  state.player.addListener('player_state_changed', renderPlayback);
  state.player.connect();
}

async function loadSavedTracks() {
  const data = await api('/me/tracks?limit=20');
  renderTracks(data.items.map((item) => item.track));
}

async function searchTracks() {
  const query = els.searchInput.value.trim();
  if (!query) return loadSavedTracks();
  const data = await api(`/search?type=track&limit=24&q=${encodeURIComponent(query)}`);
  renderTracks(data.tracks.items);
}

function renderTracks(tracks) {
  state.tracks = tracks;
  els.count.textContent = `${tracks.length} 件`;
  els.grid.innerHTML = tracks.map((track, index) => `
    <button class="track-card" data-index="${index}">
      <img src="${track.album.images.at(-1)?.url || track.album.images[0]?.url || ''}" alt="">
      <strong>${track.name}</strong><span>${track.artists.map((artist) => artist.name).join(', ')}</span>
    </button>`).join('');
}

async function playTrack(track) {
  if (!state.deviceId) return setStatus('Spotify プレイヤーを準備中です。');
  await api(`/me/player/play?device_id=${state.deviceId}`, { method: 'PUT', body: JSON.stringify({ uris: [track.uri] }) });
  updateNowPlaying(track);
}

function updateNowPlaying(track) {
  els.cover.src = track.album.images[0]?.url || '';
  els.title.textContent = track.name;
  els.artist.textContent = track.artists.map((artist) => artist.name).join(', ');
}

function renderPlayback(playback) {
  if (playback?.track_window?.current_track) updateNowPlaying(playback.track_window.current_track);
  els.play.textContent = playback?.paused ? '▶' : '⏸';
}

window.onSpotifyWebPlaybackSDKReady = () => { state.token = sessionStorage.getItem('spotify_token'); if (state.token) bootPlayer(); };
els.clientId.value = localStorage.getItem('spotify_client_id') || '';
els.login.addEventListener('click', login);
els.logout.addEventListener('click', () => { sessionStorage.clear(); state.token = null; location.href = redirectUri; });
els.search.addEventListener('click', searchTracks);
els.refresh.addEventListener('click', loadSavedTracks);
els.grid.addEventListener('click', (event) => { const card = event.target.closest('.track-card'); if (card) playTrack(state.tracks[Number(card.dataset.index)]); });
els.play.addEventListener('click', () => state.player?.togglePlay());
els.previous.addEventListener('click', () => state.player?.previousTrack());
els.next.addEventListener('click', () => state.player?.nextTrack());
els.volume.addEventListener('input', () => state.player?.setVolume(Number(els.volume.value) / 100));
exchangeCode().catch((error) => setStatus(error.message));
