import type {
  AlbumPalette,
  AlbumRecord,
  LyricLine,
  NeteaseQualityLevel,
  NeteaseUserProfile,
  TrackItem,
  VinylFinish,
} from '../types/album';
import { parseSyncedLyrics } from '../audio/lyricsParser';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';

const KEY_API_BASE = 'auralis_ncm_api_base';
const KEY_COOKIE = 'auralis_ncm_cookie';
const KEY_QUALITY = 'auralis_ncm_quality';

export interface NeteasePlaylistSummary {
  id: number;
  name: string;
  coverImgUrl: string;
  creator: string;
  trackCount: number;
  specialType?: number;
  playCount?: number;
  description?: string;
}

export interface NeteaseAlbumSummary {
  id: number;
  name: string;
  picUrl: string;
  artist: string;
  year: string;
  size: number;
  company?: string;
}

export interface NeteaseSongSummary {
  id: number;
  name: string;
  artist: string;
  albumName: string;
  albumId: number;
  picUrl: string;
  duration: string;
  durationMs: number;
}

function isLocalhost(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
}

export function getNeteaseApiBase(): string {
  if (typeof window !== 'undefined' && window.auralisDesktop?.apiBase) {
    return `${window.auralisDesktop.apiBase}/ncm`;
  }
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_API_BASE) : null;
  if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  return isLocalhost() ? '/ncm' : '';
}

export function setNeteaseApiBase(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) localStorage.removeItem(KEY_API_BASE);
  else localStorage.setItem(KEY_API_BASE, clean);
}

export function getNeteaseCookie(): string {
  return (typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_COOKIE) : '') ?? '';
}

export function setNeteaseCookie(cookie: string): void {
  const clean = cookie.trim();
  if (!clean) localStorage.removeItem(KEY_COOKIE);
  else localStorage.setItem(KEY_COOKIE, clean);
}

export function getNeteaseQuality(): NeteaseQualityLevel {
  const q = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_QUALITY) : null;
  if (q === 'standard' || q === 'higher' || q === 'exhigh' || q === 'lossless' || q === 'hires') {
    return q;
  }
  return 'exhigh';
}

export function setNeteaseQuality(q: NeteaseQualityLevel): void {
  localStorage.setItem(KEY_QUALITY, q);
}

function formatMs(ms?: number): string {
  if (!ms || ms <= 0) return '3:45';
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ensureHttps(url?: string): string {
  if (!url) return '';
  return url.replace(/^http:\/\//i, 'https://');
}

async function ncmFetch<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  options: { method?: 'GET' | 'POST'; withCookie?: boolean } = {}
): Promise<T> {
  const base = getNeteaseApiBase();
  const method = options.method ?? 'GET';
  const cookie = options.withCookie !== false ? getNeteaseCookie() : '';

  const qs = new URLSearchParams();
  qs.set('timestamp', String(Date.now()));
  if (method === 'GET') {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
  }

  const url = `${base}${path}?${qs.toString()}`;
  const headers: Record<string, string> = {};
  if (cookie) {
    headers['X-NCM-Cookie'] = cookie;
  }

  let body: string | undefined;
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ ...params, ...(cookie ? { cookie } : {}) });
  } else if (cookie && !base.startsWith('/ncm') && !base.includes('127.0.0.1') && !base.includes('localhost')) {
    // External NeteaseCloudMusicApi servers often read cookie from POST body or query
    qs.set('cookie', cookie);
  }

  const finalUrl = method === 'GET' ? `${base}${path}?${qs.toString()}` : url;
  const res = await fetch(finalUrl, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`NetEase API HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function checkNeteaseBridgeHealth(): Promise<{ ok: boolean; mode?: string }> {
  try {
    const base = getNeteaseApiBase();
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; mode?: string };
      return { ok: true, mode: json.mode || 'connected' };
    }
    // External NeteaseCloudMusicApi instances may not have /health; probe /login/qr/key
    const probe = await fetch(`${base}/login/qr/key?timestamp=${Date.now()}`, {
      signal: AbortSignal.timeout(4500),
    });
    return { ok: probe.ok, mode: 'remote-api' };
  } catch {
    return { ok: false };
  }
}

export async function createNeteaseQrLogin(): Promise<{ key: string; qrImg: string }> {
  const keyRes = await ncmFetch<{ data?: { unikey?: string } }>('/login/qr/key', {}, { withCookie: false });
  const key = keyRes.data?.unikey;
  if (!key) throw new Error('Failed to generate NetEase QR key');

  const qrRes = await ncmFetch<{ data?: { qrimg?: string } }>(
    '/login/qr/create',
    { key, qrimg: 'true' },
    { withCookie: false }
  );
  const qrImg = qrRes.data?.qrimg;
  if (!qrImg) throw new Error('Failed to render NetEase QR image');
  return { key, qrImg };
}

export interface QrCheckStatus {
  code: number; // 800 expired, 801 waiting, 802 confirming, 803 success
  message: string;
  cookie?: string;
}

export async function checkNeteaseQrStatus(key: string): Promise<QrCheckStatus> {
  const res = await ncmFetch<{ code?: number; message?: string; cookie?: string }>(
    '/login/qr/check',
    { key },
    { withCookie: false }
  );
  return {
    code: res.code ?? 800,
    message: res.message ?? '',
    cookie: res.cookie,
  };
}

export async function fetchNeteaseProfile(): Promise<NeteaseUserProfile | null> {
  if (!getNeteaseCookie()) return null;
  try {
    const res = await ncmFetch<{
      data?: {
        profile?: {
          userId?: number;
          nickname?: string;
          avatarUrl?: string;
          vipType?: number;
        } | null;
      };
    }>('/login/status', {}, { method: 'POST' });

    const p = res.data?.profile;
    if (!p?.userId) return null;
    return {
      userId: p.userId,
      nickname: p.nickname || 'NetEase Listener',
      avatarUrl: ensureHttps(p.avatarUrl),
      vipType: p.vipType ?? 0,
    };
  } catch {
    return null;
  }
}

export async function fetchUserPlaylists(uid: number): Promise<NeteasePlaylistSummary[]> {
  const res = await ncmFetch<{
    playlist?: Array<{
      id: number;
      name: string;
      coverImgUrl?: string;
      trackCount?: number;
      specialType?: number;
      playCount?: number;
      description?: string;
      creator?: { nickname?: string };
    }>;
  }>('/user/playlist', { uid, limit: 100 });

  return (res.playlist ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    coverImgUrl: ensureHttps(p.coverImgUrl),
    creator: p.creator?.nickname || 'NetEase User',
    trackCount: p.trackCount ?? 0,
    specialType: p.specialType,
    playCount: p.playCount,
    description: p.description,
  }));
}

export async function fetchSubscribedAlbums(): Promise<NeteaseAlbumSummary[]> {
  const res = await ncmFetch<{
    data?: Array<{
      id: number;
      name: string;
      picUrl?: string;
      size?: number;
      artists?: Array<{ name?: string }>;
      publishTime?: number;
      company?: string;
    }>;
  }>('/album/sublist', { limit: 100 });

  return (res.data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    picUrl: ensureHttps(a.picUrl),
    artist: (a.artists ?? []).map((x) => x.name).filter(Boolean).join(', ') || 'Various Artists',
    year: a.publishTime ? String(new Date(a.publishTime).getFullYear()) : 'LP',
    size: a.size ?? 0,
    company: a.company,
  }));
}

export async function fetchDiscoverPlaylists(loggedIn: boolean): Promise<NeteasePlaylistSummary[]> {
  if (loggedIn) {
    try {
      const rec = await ncmFetch<{
        recommend?: Array<{
          id: number;
          name: string;
          picUrl?: string;
          trackCount?: number;
          playcount?: number;
          creator?: { nickname?: string };
        }>;
      }>('/recommend/resource');
      if (rec.recommend && rec.recommend.length > 0) {
        return rec.recommend.map((p) => ({
          id: p.id,
          name: p.name,
          coverImgUrl: ensureHttps(p.picUrl),
          creator: p.creator?.nickname || 'Daily Mix',
          trackCount: p.trackCount ?? 20,
          playCount: p.playcount,
        }));
      }
    } catch {
      // fall through to public featured playlists
    }
  }

  const pub = await ncmFetch<{
    result?: Array<{
      id: number;
      name: string;
      picUrl?: string;
      trackCount?: number;
      playCount?: number;
      copywriter?: string;
    }>;
  }>('/personalized', { limit: 18 }, { withCookie: false });

  return (pub.result ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    coverImgUrl: ensureHttps(p.picUrl),
    creator: 'NetEase Curated',
    trackCount: p.trackCount ?? 25,
    playCount: p.playCount,
    description: p.copywriter,
  }));
}

interface RawNcmSong {
  id: number;
  name?: string;
  ar?: Array<{ name?: string }>;
  artists?: Array<{ name?: string }>;
  al?: { id?: number; name?: string; picUrl?: string };
  album?: { id?: number; name?: string; picUrl?: string };
  dt?: number;
  duration?: number;
}

function mapNcmSong(song: RawNcmSong, index: number): TrackItem {
  const artists = (song.ar ?? song.artists ?? []).map((a) => a.name).filter(Boolean).join(', ');
  const ms = song.dt ?? song.duration ?? 220000;
  const rawPic = ensureHttps(song.al?.picUrl ?? song.album?.picUrl);
  const coverUrl =
    rawPic && rawPic.includes('music.126.net') && !rawPic.includes('?param=')
      ? `${rawPic}?param=600y600`
      : rawPic || undefined;
  return {
    number: index + 1,
    title: song.name || `Track ${index + 1}`,
    artist: artists || undefined,
    albumName: song.al?.name ?? song.album?.name ?? undefined,
    coverUrl,
    duration: formatMs(ms),
    durationMs: ms,
    neteaseId: song.id,
  };
}

export async function fetchPlaylistTracks(playlistId: number, limit = 100): Promise<TrackItem[]> {
  try {
    const res = await ncmFetch<{ songs?: RawNcmSong[] }>('/playlist/track/all', { id: playlistId, limit, offset: 0 });
    if (res.songs && res.songs.length > 0) {
      return res.songs.map((s, i) => mapNcmSong(s, i));
    }
  } catch {
    // Fallback to /playlist/detail
  }

  const detail = await ncmFetch<{ playlist?: { tracks?: RawNcmSong[] } }>('/playlist/detail', { id: playlistId });
  return (detail.playlist?.tracks ?? []).slice(0, limit).map((s, i) => mapNcmSong(s, i));
}

export async function fetchNeteaseAlbumTracks(albumId: number): Promise<{
  tracks: TrackItem[];
  year?: string;
  company?: string;
  description?: string;
}> {
  const res = await ncmFetch<{
    album?: { publishTime?: number; company?: string; description?: string };
    songs?: RawNcmSong[];
  }>('/album', { id: albumId });

  return {
    tracks: (res.songs ?? []).map((s, i) => mapNcmSong(s, i)),
    year: res.album?.publishTime ? String(new Date(res.album.publishTime).getFullYear()) : undefined,
    company: res.album?.company,
    description: res.album?.description,
  };
}

export async function searchNeteaseCatalog(
  keywords: string,
  mode: 'album' | 'playlist' | 'song'
): Promise<{
  albums: NeteaseAlbumSummary[];
  playlists: NeteasePlaylistSummary[];
  songs: NeteaseSongSummary[];
}> {
  const type = mode === 'album' ? 10 : mode === 'playlist' ? 1000 : 1;
  const res = await ncmFetch<{
    result?: {
      albums?: Array<{
        id: number;
        name: string;
        picUrl?: string;
        size?: number;
        publishTime?: number;
        company?: string;
        artists?: Array<{ name?: string }>;
        artist?: { name?: string };
      }>;
      playlists?: Array<{
        id: number;
        name: string;
        coverImgUrl?: string;
        trackCount?: number;
        playCount?: number;
        creator?: { nickname?: string };
      }>;
      songs?: RawNcmSong[];
    };
  }>('/cloudsearch', { keywords, type, limit: 18 });

  const albums: NeteaseAlbumSummary[] = (res.result?.albums ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    picUrl: ensureHttps(a.picUrl),
    artist:
      (a.artists ?? []).map((x) => x.name).filter(Boolean).join(', ') ||
      a.artist?.name ||
      'Unknown Artist',
    year: a.publishTime ? String(new Date(a.publishTime).getFullYear()) : 'LP',
    size: a.size ?? 0,
    company: a.company,
  }));

  const playlists: NeteasePlaylistSummary[] = (res.result?.playlists ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    coverImgUrl: ensureHttps(p.coverImgUrl),
    creator: p.creator?.nickname || 'NetEase',
    trackCount: p.trackCount ?? 0,
    playCount: p.playCount,
  }));

  const songs: NeteaseSongSummary[] = (res.result?.songs ?? []).map((s) => {
    const ms = s.dt ?? s.duration ?? 210000;
    return {
      id: s.id,
      name: s.name || 'Untitled Track',
      artist: (s.ar ?? s.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
      albumName: s.al?.name ?? s.album?.name ?? 'Single',
      albumId: s.al?.id ?? s.album?.id ?? 0,
      picUrl: ensureHttps(s.al?.picUrl ?? s.album?.picUrl),
      duration: formatMs(ms),
      durationMs: ms,
    };
  });

  return { albums, playlists, songs };
}

export async function resolveNeteaseSongUrl(songId: number, level?: NeteaseQualityLevel): Promise<string | null> {
  const quality = level ?? getNeteaseQuality();
  try {
    const res = await ncmFetch<{
      data?: Array<{ url?: string | null; code?: number; freeTrialInfo?: unknown }>;
    }>('/song/url/v1', { id: songId, level: quality });
    const url = res.data?.[0]?.url;
    if (url) return ensureHttps(url);
  } catch {
    // Fallback to public outer URL
  }
  return `https://music.163.com/song/media/outer/url?id=${songId}.mp3`;
}

export async function fetchNeteaseLyrics(songId: number): Promise<LyricLine[]> {
  try {
    const res = await ncmFetch<{
      lrc?: { lyric?: string };
      tlyric?: { lyric?: string };
    }>('/lyric', { id: songId }, { withCookie: false });
    return parseSyncedLyrics(res.lrc?.lyric, res.tlyric?.lyric);
  } catch {
    return [];
  }
}

async function cacheCoverAndPalette(rawUrl: string): Promise<{ coverUrl: string; palette: AlbumPalette }> {
  const fallbackPalette: AlbumPalette = {
    primary: '#231f1d',
    secondary: '#141210',
    accent: '#e09f3e',
    textOnPrimary: '#f4efe6',
  };

  if (!rawUrl) return { coverUrl: '', palette: fallbackPalette };
  const sizedUrl =
    rawUrl.includes('music.126.net') && !rawUrl.includes('?param=')
      ? `${rawUrl}?param=800y800`
      : rawUrl;

  const img = await loadSafeImage(sizedUrl);
  if (!img) return { coverUrl: sizedUrl, palette: fallbackPalette };

  // Store clean HTTPS cover URL instead of 300KB+ Base64 DataURL so large libraries stay feather-light in IndexedDB!
  const palette = extractPaletteFromImage(img);
  return { coverUrl: sizedUrl, palette };
}

export function buildStubAlbumFromNeteasePlaylist(
  playlist: NeteasePlaylistSummary,
  vinylFinish: VinylFinish = 'black-180g'
): AlbumRecord {
  const raw = ensureHttps(playlist.coverImgUrl);
  const coverUrl = raw && raw.includes('music.126.net') && !raw.includes('?param=') ? `${raw}?param=800y800` : raw;
  return {
    id: `ncm-pl-${playlist.id}`,
    title: playlist.name,
    artist: playlist.creator || 'NetEase Playlist',
    year: String(new Date().getFullYear()),
    genre: 'NetEase Playlist',
    label: 'NetEase Cloud Music',
    catalogNo: `NCM-${String(playlist.id).slice(-4)}`,
    coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: { primary: '#231f1d', secondary: '#141210', accent: '#e09f3e', textOnPrimary: '#f4efe6' },
    tracks: [{ number: 1, title: playlist.name, duration: '—' }],
    source: 'netease-playlist',
    neteaseId: playlist.id,
    neteaseType: 'playlist',
    trackCount: playlist.trackCount,
    tracksLoaded: false,
    notes: playlist.description?.slice(0, 120) || `Synced from NetEase Cloud Music (${playlist.trackCount} tracks).`,
    createdAt: Date.now(),
  };
}

export function buildStubAlbumFromNeteaseAlbum(
  album: NeteaseAlbumSummary,
  vinylFinish: VinylFinish = 'black-180g'
): AlbumRecord {
  const raw = ensureHttps(album.picUrl);
  const coverUrl = raw && raw.includes('music.126.net') && !raw.includes('?param=') ? `${raw}?param=800y800` : raw;
  return {
    id: `ncm-alb-${album.id}`,
    title: album.name,
    artist: album.artist,
    year: album.year || 'LP',
    genre: 'NetEase Album',
    label: album.company || 'NetEase Cloud Music',
    catalogNo: `NCM-${String(album.id).slice(-4)}`,
    coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: { primary: '#231f1d', secondary: '#141210', accent: '#e09f3e', textOnPrimary: '#f4efe6' },
    tracks: [{ number: 1, title: album.name, duration: '—' }],
    source: 'netease-album',
    neteaseId: album.id,
    neteaseType: 'album',
    trackCount: album.size,
    tracksLoaded: false,
    notes: 'Synced from NetEase Cloud Music album catalog.',
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromNeteasePlaylist(
  playlist: NeteasePlaylistSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  const [tracks, media] = await Promise.all([
    fetchPlaylistTracks(playlist.id, 100),
    cacheCoverAndPalette(playlist.coverImgUrl),
  ]);

  return {
    id: `ncm-pl-${playlist.id}`,
    title: playlist.name,
    artist: playlist.creator || 'NetEase Playlist',
    year: String(new Date().getFullYear()),
    genre: 'NetEase Playlist',
    label: 'NetEase Cloud Music',
    catalogNo: `NCM-${String(playlist.id).slice(-4)}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: tracks.length > 0 ? tracks : [{ number: 1, title: playlist.name, duration: '4:00' }],
    source: 'netease-playlist',
    neteaseId: playlist.id,
    neteaseType: 'playlist',
    trackCount: Math.max(playlist.trackCount || 0, tracks.length),
    tracksLoaded: true,
    notes: playlist.description?.slice(0, 120) || `Synced from NetEase Cloud Music (${tracks.length} tracks).`,
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromNeteaseAlbum(
  album: NeteaseAlbumSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  const [details, media] = await Promise.all([
    fetchNeteaseAlbumTracks(album.id),
    cacheCoverAndPalette(album.picUrl),
  ]);

  return {
    id: `ncm-alb-${album.id}`,
    title: album.name,
    artist: album.artist,
    year: details.year || album.year || 'LP',
    genre: 'NetEase Album',
    label: details.company || album.company || 'NetEase Cloud Music',
    catalogNo: `NCM-${String(album.id).slice(-4)}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: details.tracks.length > 0 ? details.tracks : [{ number: 1, title: album.name, duration: '4:00' }],
    source: 'netease-album',
    neteaseId: album.id,
    neteaseType: 'album',
    trackCount: Math.max(album.size || 0, details.tracks.length),
    tracksLoaded: true,
    notes: details.description?.slice(0, 120) || 'Pressed from NetEase Cloud Music album catalog.',
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromNeteaseSong(
  song: NeteaseSongSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  if (song.albumId) {
    try {
      return await buildAlbumFromNeteaseAlbum(
        {
          id: song.albumId,
          name: song.albumName,
          picUrl: song.picUrl,
          artist: song.artist,
          year: 'LP',
          size: 1,
        },
        vinylFinish
      );
    } catch {
      // fall back to single-track record
    }
  }
  const media = await cacheCoverAndPalette(song.picUrl);
  return {
    id: `ncm-song-${song.id}`,
    title: song.albumName || song.name,
    artist: song.artist,
    year: 'LP',
    genre: 'NetEase Single',
    label: 'NetEase Cloud Music',
    catalogNo: `NCM-${String(song.id).slice(-4)}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: [
      {
        number: 1,
        title: song.name,
        artist: song.artist,
        duration: song.duration,
        durationMs: song.durationMs,
        neteaseId: song.id,
      },
    ],
    source: 'netease-album',
    createdAt: Date.now(),
  };
}
