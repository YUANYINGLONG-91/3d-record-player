import type { AlbumPalette, AlbumRecord, SpotifyUserProfile, TrackItem, VinylFinish } from '../types/album';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';

const KEY_SP_CLIENT_ID = 'auralis_spotify_client_id';
const KEY_SP_TOKEN = 'auralis_spotify_access_token';
const KEY_SP_REFRESH = 'auralis_spotify_refresh_token';
const KEY_SP_EXPIRES = 'auralis_spotify_expires_at';
const KEY_SP_VERIFIER = 'auralis_spotify_pkce_verifier';

const SCOPES = [
  'user-read-private',
  'user-library-read',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

export interface SpotifyAlbumSummary {
  id: string;
  name: string;
  artist: string;
  year: string;
  coverUrl: string;
  totalTracks: number;
}

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  owner: string;
  coverUrl: string;
  totalTracks: number;
}

export interface SpotifyTrackSummary {
  id: string;
  name: string;
  artist: string;
  albumId: string;
  albumName: string;
  coverUrl: string;
  duration: string;
  durationMs: number;
  previewUrl?: string;
}

export function getSpotifyClientId(): string {
  return (typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_SP_CLIENT_ID) : '') ?? '';
}

export function setSpotifyClientId(id: string): void {
  const clean = id.trim();
  if (!clean) localStorage.removeItem(KEY_SP_CLIENT_ID);
  else localStorage.setItem(KEY_SP_CLIENT_ID, clean);
}

export function getSpotifyRedirectUri(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:43821/spotify-callback';
  if (window.auralisDesktop?.isDesktop) {
    return `${window.auralisDesktop.apiBase}/spotify-callback`;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

export function clearSpotifyAuth(): void {
  localStorage.removeItem(KEY_SP_TOKEN);
  localStorage.removeItem(KEY_SP_REFRESH);
  localStorage.removeItem(KEY_SP_EXPIRES);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generatePkcePair(): Promise<{ verifier: string; challenge: string }> {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  const verifier = base64UrlEncode(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  return { verifier, challenge };
}

export async function beginSpotifyLogin(clientId: string): Promise<SpotifyUserProfile | null> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Enter your Spotify Client ID first');
  setSpotifyClientId(cleanId);

  const { verifier, challenge } = await generatePkcePair();
  localStorage.setItem(KEY_SP_VERIFIER, verifier);
  const redirectUri = getSpotifyRedirectUri();

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('client_id', cleanId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('scope', SCOPES);

  if (window.auralisDesktop?.openSpotifyAuth) {
    const res = await window.auralisDesktop.openSpotifyAuth(authUrl.toString());
    if (res.error) throw new Error(res.error);
    if (res.code) {
      await exchangeSpotifyCode(res.code);
      return fetchSpotifyProfile();
    }
    return null;
  }

  // Web redirect flow
  window.location.href = authUrl.toString();
  return null;
}

export async function handleSpotifyWebCallbackIfPresent(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  if (!code || !localStorage.getItem(KEY_SP_VERIFIER)) return false;

  try {
    await exchangeSpotifyCode(code);
    // Strip ?code=... from URL bar cleanly
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, document.title, cleanUrl);
    return true;
  } catch {
    return false;
  }
}

async function exchangeSpotifyCode(code: string): Promise<void> {
  const clientId = getSpotifyClientId();
  const verifier = localStorage.getItem(KEY_SP_VERIFIER) || '';
  const redirectUri = getSpotifyRedirectUri();

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || 'Spotify token exchange failed');
  }
  localStorage.setItem(KEY_SP_TOKEN, data.access_token);
  if (data.refresh_token) localStorage.setItem(KEY_SP_REFRESH, data.refresh_token);
  localStorage.setItem(KEY_SP_EXPIRES, String(Date.now() + (data.expires_in ?? 3600) * 1000 - 60000));
  localStorage.removeItem(KEY_SP_VERIFIER);
}

async function getValidAccessToken(): Promise<string | null> {
  const token = localStorage.getItem(KEY_SP_TOKEN);
  const expiresAt = Number(localStorage.getItem(KEY_SP_EXPIRES) || '0');
  if (token && Date.now() < expiresAt) return token;

  const refreshToken = localStorage.getItem(KEY_SP_REFRESH);
  const clientId = getSpotifyClientId();
  if (!refreshToken || !clientId) return null;

  try {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
    });
    const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!res.ok || !data.access_token) return null;
    localStorage.setItem(KEY_SP_TOKEN, data.access_token);
    if (data.refresh_token) localStorage.setItem(KEY_SP_REFRESH, data.refresh_token);
    localStorage.setItem(KEY_SP_EXPIRES, String(Date.now() + (data.expires_in ?? 3600) * 1000 - 60000));
    return data.access_token;
  } catch {
    return null;
  }
}

async function spotifyApi<T>(path: string): Promise<T> {
  const token = await getValidAccessToken();
  if (!token) throw new Error('Spotify account not signed in');
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401) {
    clearSpotifyAuth();
    throw new Error('Spotify session expired — please sign in again');
  }
  if (!res.ok) throw new Error(`Spotify API HTTP ${res.status}`);
  return (await res.json()) as T;
}

function fmtMs(ms?: number): string {
  const s = Math.round((ms || 210000) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export async function fetchSpotifyProfile(): Promise<SpotifyUserProfile | null> {
  const token = await getValidAccessToken();
  if (!token) return null;
  try {
    const me = await spotifyApi<{
      id: string;
      display_name?: string;
      images?: Array<{ url: string }>;
      product?: string;
    }>('/me');
    return {
      id: me.id,
      displayName: me.display_name || me.id,
      avatarUrl: me.images?.[0]?.url || '',
      product: me.product || 'free',
    };
  } catch {
    return null;
  }
}

export async function fetchSpotifySavedAlbums(): Promise<SpotifyAlbumSummary[]> {
  const res = await spotifyApi<{
    items?: Array<{
      album: {
        id: string;
        name: string;
        release_date?: string;
        total_tracks?: number;
        images?: Array<{ url: string }>;
        artists?: Array<{ name: string }>;
      };
    }>;
  }>('/me/albums?limit=50');
  return (res.items ?? []).map(({ album }) => ({
    id: album.id,
    name: album.name,
    artist: (album.artists ?? []).map((a) => a.name).join(', ') || 'Unknown Artist',
    year: (album.release_date || '').slice(0, 4) || 'LP',
    coverUrl: album.images?.[0]?.url || '',
    totalTracks: album.total_tracks ?? 0,
  }));
}

export async function fetchSpotifyLikedTracksAlbum(
  displayName: string,
  vinylFinish: VinylFinish = 'ruby-red'
): Promise<AlbumRecord | null> {
  try {
    const res = await spotifyApi<{
      items?: Array<{
        track?: {
          id: string;
          name: string;
          duration_ms?: number;
          preview_url?: string | null;
          artists?: Array<{ name: string }>;
          album?: { name?: string; images?: Array<{ url: string }> };
        };
      }>;
    }>('/me/tracks?limit=50');

    const tracks: TrackItem[] = (res.items ?? [])
      .map((item) => item.track)
      .filter((t): t is NonNullable<typeof t> => Boolean(t?.name))
      .map((t, idx) => ({
        number: idx + 1,
        title: t.name,
        artist: (t.artists ?? []).map((a) => a.name).join(', '),
        albumName: t.album?.name || undefined,
        coverUrl: t.album?.images?.[0]?.url || undefined,
        duration: fmtMs(t.duration_ms),
        durationMs: t.duration_ms,
        previewUrl: t.preview_url || undefined,
        spotifyId: t.id,
      }));

    if (tracks.length === 0) return null;
    const firstCover = res.items?.find((i) => i.track?.album?.images?.[0]?.url)?.track?.album?.images?.[0]?.url || '';
    const media = await cacheSpotifyCover(firstCover);
    return {
      id: 'sp-liked-songs',
      title: 'Liked Songs',
      artist: displayName || 'Spotify Favorites',
      year: String(new Date().getFullYear()),
      genre: 'Spotify Liked Songs',
      label: 'Spotify Favorites',
      catalogNo: 'SP-LIKE',
      coverUrl: media.coverUrl,
      vinylFinish,
      jacketFinish: 'semi-gloss',
      palette: media.palette,
      tracks,
      source: 'spotify-playlist',
      spotifyId: 'liked-songs',
      notes: `Your Spotify Liked Songs (${tracks.length} tracks).`,
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function fetchSpotifyPlaylists(): Promise<SpotifyPlaylistSummary[]> {
  const res = await spotifyApi<{
    items?: Array<{
      id: string;
      name: string;
      owner?: { display_name?: string };
      images?: Array<{ url: string }>;
      tracks?: { total?: number };
    }>;
  }>('/me/playlists?limit=50');
  return (res.items ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    owner: p.owner?.display_name || 'Spotify',
    coverUrl: p.images?.[0]?.url || '',
    totalTracks: p.tracks?.total ?? 0,
  }));
}

export async function searchSpotifyCatalog(
  q: string,
  type: 'track' | 'album' | 'playlist'
): Promise<{ tracks: SpotifyTrackSummary[]; albums: SpotifyAlbumSummary[]; playlists: SpotifyPlaylistSummary[] }> {
  const res = await spotifyApi<{
    tracks?: {
      items?: Array<{
        id: string;
        name: string;
        duration_ms?: number;
        preview_url?: string | null;
        artists?: Array<{ name: string }>;
        album?: { id: string; name: string; images?: Array<{ url: string }> };
      }>;
    };
    albums?: {
      items?: Array<{
        id: string;
        name: string;
        release_date?: string;
        total_tracks?: number;
        images?: Array<{ url: string }>;
        artists?: Array<{ name: string }>;
      }>;
    };
    playlists?: {
      items?: Array<{
        id: string;
        name: string;
        owner?: { display_name?: string };
        images?: Array<{ url: string }>;
        tracks?: { total?: number };
      } | null>;
    };
  }>(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=18`);

  const tracks: SpotifyTrackSummary[] = (res.tracks?.items ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    artist: (t.artists ?? []).map((a) => a.name).join(', ') || 'Unknown Artist',
    albumId: t.album?.id || '',
    albumName: t.album?.name || 'Single',
    coverUrl: t.album?.images?.[0]?.url || '',
    duration: fmtMs(t.duration_ms),
    durationMs: t.duration_ms ?? 210000,
    previewUrl: t.preview_url || undefined,
  }));

  const albums: SpotifyAlbumSummary[] = (res.albums?.items ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    artist: (a.artists ?? []).map((x) => x.name).join(', ') || 'Unknown Artist',
    year: (a.release_date || '').slice(0, 4) || 'LP',
    coverUrl: a.images?.[0]?.url || '',
    totalTracks: a.total_tracks ?? 0,
  }));

  const playlists: SpotifyPlaylistSummary[] = (res.playlists?.items ?? [])
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => ({
      id: p.id,
      name: p.name,
      owner: p.owner?.display_name || 'Spotify',
      coverUrl: p.images?.[0]?.url || '',
      totalTracks: p.tracks?.total ?? 0,
    }));

  return { tracks, albums, playlists };
}

async function cacheSpotifyCover(url: string): Promise<{ coverUrl: string; palette: AlbumPalette }> {
  const fallback: AlbumPalette = {
    primary: '#142419',
    secondary: '#0a140d',
    accent: '#1db954',
    textOnPrimary: '#f2faf4',
  };
  if (!url) return { coverUrl: '', palette: fallback };
  const img = await loadSafeImage(url);
  if (!img) return { coverUrl: url, palette: fallback };
  const palette = extractPaletteFromImage(img);
  return { coverUrl: url, palette };
}

export async function fetchSpotifyAlbumTracks(
  albumId: string,
  coverUrl?: string,
  albumName?: string
): Promise<TrackItem[]> {
  const trRes = await spotifyApi<{
    items?: Array<{
      id: string;
      track_number?: number;
      name: string;
      duration_ms?: number;
      preview_url?: string | null;
      artists?: Array<{ name: string }>;
    }>;
  }>(`/albums/${albumId}/tracks?limit=50`);
  return (trRes.items ?? []).map((t, i) => ({
    number: t.track_number ?? i + 1,
    title: t.name,
    artist: (t.artists ?? []).map((a) => a.name).join(', '),
    albumName,
    coverUrl: coverUrl || undefined,
    duration: fmtMs(t.duration_ms),
    durationMs: t.duration_ms,
    previewUrl: t.preview_url || undefined,
    spotifyId: t.id,
  }));
}

export async function fetchSpotifyPlaylistTracks(playlistId: string): Promise<TrackItem[]> {
  const trRes = await spotifyApi<{
    items?: Array<{
      track?: {
        id: string;
        name: string;
        duration_ms?: number;
        preview_url?: string | null;
        artists?: Array<{ name: string }>;
        album?: { name?: string; images?: Array<{ url: string }> };
      } | null;
    }>;
  }>(`/playlists/${playlistId}/tracks?limit=100`);

  return (trRes.items ?? [])
    .map((x) => x.track)
    .filter((t): t is NonNullable<typeof t> => Boolean(t?.name))
    .map((t, i) => ({
      number: i + 1,
      title: t.name,
      artist: (t.artists ?? []).map((a) => a.name).join(', '),
      albumName: t.album?.name || undefined,
      coverUrl: t.album?.images?.[0]?.url || undefined,
      duration: fmtMs(t.duration_ms),
      durationMs: t.duration_ms,
      previewUrl: t.preview_url || undefined,
      spotifyId: t.id,
    }));
}

export function buildStubAlbumFromSpotifyAlbum(
  alb: SpotifyAlbumSummary,
  vinylFinish: VinylFinish = 'black-180g'
): AlbumRecord {
  return {
    id: `sp-alb-${alb.id}`,
    title: alb.name,
    artist: alb.artist,
    year: alb.year,
    genre: 'Spotify Album',
    label: 'Spotify Library',
    catalogNo: `SP-${alb.id.slice(-4).toUpperCase()}`,
    coverUrl: alb.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: { primary: '#142419', secondary: '#0a140d', accent: '#1db954', textOnPrimary: '#f2faf4' },
    tracks: [{ number: 1, title: alb.name, duration: '—' }],
    source: 'spotify-album',
    spotifyId: alb.id,
    trackCount: alb.totalTracks,
    tracksLoaded: false,
    notes: `Synced from Spotify (${alb.totalTracks} tracks).`,
    createdAt: Date.now(),
  };
}

export function buildStubAlbumFromSpotifyPlaylist(
  pl: SpotifyPlaylistSummary,
  vinylFinish: VinylFinish = 'mint-cream'
): AlbumRecord {
  return {
    id: `sp-pl-${pl.id}`,
    title: pl.name,
    artist: pl.owner || 'Spotify Playlist',
    year: String(new Date().getFullYear()),
    genre: 'Spotify Playlist',
    label: 'Spotify Library',
    catalogNo: `SP-${pl.id.slice(-4).toUpperCase()}`,
    coverUrl: pl.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: { primary: '#142419', secondary: '#0a140d', accent: '#1db954', textOnPrimary: '#f2faf4' },
    tracks: [{ number: 1, title: pl.name, duration: '—' }],
    source: 'spotify-playlist',
    spotifyId: pl.id,
    trackCount: pl.totalTracks,
    tracksLoaded: false,
    notes: `Synced from Spotify (${pl.totalTracks} tracks).`,
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromSpotifyAlbum(
  alb: SpotifyAlbumSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  const [tracks, media] = await Promise.all([
    fetchSpotifyAlbumTracks(alb.id, alb.coverUrl, alb.name),
    cacheSpotifyCover(alb.coverUrl),
  ]);

  return {
    id: `sp-alb-${alb.id}`,
    title: alb.name,
    artist: alb.artist,
    year: alb.year,
    genre: 'Spotify Album',
    label: 'Spotify Library',
    catalogNo: `SP-${alb.id.slice(-4).toUpperCase()}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: tracks.length > 0 ? tracks : [{ number: 1, title: alb.name, duration: '3:45' }],
    audioUrl: tracks.find((t) => t.previewUrl)?.previewUrl,
    source: 'spotify-album',
    spotifyId: alb.id,
    trackCount: Math.max(alb.totalTracks || 0, tracks.length),
    tracksLoaded: true,
    notes: `Synced from Spotify (${tracks.length} tracks).`,
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromSpotifyPlaylist(
  pl: SpotifyPlaylistSummary,
  vinylFinish: VinylFinish = 'mint-cream'
): Promise<AlbumRecord> {
  const [tracks, media] = await Promise.all([
    fetchSpotifyPlaylistTracks(pl.id),
    cacheSpotifyCover(pl.coverUrl),
  ]);

  return {
    id: `sp-pl-${pl.id}`,
    title: pl.name,
    artist: pl.owner || 'Spotify Playlist',
    year: String(new Date().getFullYear()),
    genre: 'Spotify Playlist',
    label: 'Spotify Library',
    catalogNo: `SP-${pl.id.slice(-4).toUpperCase()}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: tracks.length > 0 ? tracks : [{ number: 1, title: pl.name, duration: '3:45' }],
    audioUrl: tracks.find((t) => t.previewUrl)?.previewUrl,
    source: 'spotify-playlist',
    spotifyId: pl.id,
    trackCount: Math.max(pl.totalTracks || 0, tracks.length),
    tracksLoaded: true,
    notes: `Synced from Spotify (${tracks.length} tracks).`,
    createdAt: Date.now(),
  };
}
