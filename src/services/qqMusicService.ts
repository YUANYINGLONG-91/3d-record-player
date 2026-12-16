import type { AlbumPalette, AlbumRecord, LyricLine, QQUserProfile, TrackItem, VinylFinish } from '../types/album';
import { parseSyncedLyrics } from '../audio/lyricsParser';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';

const KEY_QQ_COOKIE = 'auralis_qq_cookie';

export interface QQPlaylistSummary {
  id: string;
  name: string;
  coverUrl: string;
  creator: string;
  trackCount: number;
}

export interface QQAlbumSummary {
  mid: string;
  name: string;
  artist: string;
  year: string;
  coverUrl: string;
  songCount: number;
}

export interface QQSongSummary {
  mid: string;
  name: string;
  artist: string;
  albumName: string;
  albumMid: string;
  coverUrl: string;
  duration: string;
}

export function getQqApiBase(): string {
  if (typeof window !== 'undefined' && window.auralisDesktop?.apiBase) {
    return `${window.auralisDesktop.apiBase}/qq`;
  }
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return isLocal ? '/qq' : '';
}

export function isQqBridgeAvailable(): boolean {
  return Boolean(getQqApiBase());
}

export function getQqCookie(): string {
  return (typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_QQ_COOKIE) : '') ?? '';
}

export function setQqCookie(cookie: string): void {
  const clean = cookie.trim();
  if (!clean) localStorage.removeItem(KEY_QQ_COOKIE);
  else localStorage.setItem(KEY_QQ_COOKIE, clean);
}

async function qqFetch<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const base = getQqApiBase();
  if (!base) throw new Error('QQ Music requires the VinylFM Desktop App');

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const cookie = getQqCookie();
  const res = await fetch(`${base}${path}${qs.toString() ? `?${qs.toString()}` : ''}`, {
    headers: cookie ? { 'X-QQ-Cookie': cookie } : {},
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`QQ Music API HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function createQqQrLogin(): Promise<{ sessionId: string; qrImg: string }> {
  return qqFetch('/qr/create');
}

export async function checkQqQrLogin(sessionId: string): Promise<{
  code: number;
  status: 'waiting' | 'confirming' | 'expired' | 'authorized' | 'error';
  message?: string;
  cookie?: string;
  profile?: QQUserProfile;
}> {
  return qqFetch('/qr/check', { sessionId });
}

export async function fetchQqProfile(): Promise<QQUserProfile | null> {
  if (!getQqCookie() || !isQqBridgeAvailable()) return null;
  try {
    const res = await qqFetch<{ profile: QQUserProfile | null }>('/profile');
    return res.profile;
  } catch {
    return null;
  }
}

export async function fetchQqPlaylists(): Promise<QQPlaylistSummary[]> {
  const res = await qqFetch<{ playlists: QQPlaylistSummary[] }>('/playlists');
  return res.playlists ?? [];
}

export async function searchQqCatalog(
  q: string,
  type: 'song' | 'album' | 'playlist'
): Promise<{ songs: QQSongSummary[]; albums: QQAlbumSummary[]; playlists: QQPlaylistSummary[] }> {
  return qqFetch('/search', { q, type });
}

export async function resolveQqSongUrl(songMid: string): Promise<string | null> {
  if (!isQqBridgeAvailable()) return null;
  try {
    const res = await qqFetch<{ url: string | null }>('/song/url', { mid: songMid });
    return res.url;
  } catch {
    return null;
  }
}

export async function fetchQqLyrics(songMid: string): Promise<LyricLine[]> {
  if (!isQqBridgeAvailable()) return [];
  try {
    const res = await qqFetch<{ lrc?: string; trans?: string }>('/lyric', { mid: songMid });
    return parseSyncedLyrics(res.lrc, res.trans);
  } catch {
    return [];
  }
}

async function cacheCover(rawUrl: string): Promise<{ coverUrl: string; palette: AlbumPalette }> {
  const fallbackPalette: AlbumPalette = {
    primary: '#162820',
    secondary: '#0c1813',
    accent: '#31c27c',
    textOnPrimary: '#f2faf5',
  };
  if (!rawUrl) return { coverUrl: '', palette: fallbackPalette };
  const img = await loadSafeImage(rawUrl);
  if (!img) return { coverUrl: rawUrl, palette: fallbackPalette };
  const palette = extractPaletteFromImage(img);
  return { coverUrl: rawUrl, palette };
}

export async function fetchQqPlaylistTracks(playlistId: string): Promise<TrackItem[]> {
  const trRes = await qqFetch<{ tracks: TrackItem[] }>('/playlist/tracks', { id: playlistId });
  return trRes.tracks ?? [];
}

export function buildStubAlbumFromQqPlaylist(
  pl: QQPlaylistSummary,
  vinylFinish: VinylFinish = 'mint-cream'
): AlbumRecord {
  return {
    id: `qq-pl-${pl.id}`,
    title: pl.name,
    artist: pl.creator || 'QQ Music Playlist',
    year: String(new Date().getFullYear()),
    genre: 'QQ Music Playlist',
    label: 'QQ Music',
    catalogNo: `QQ-${pl.id.slice(-4)}`,
    coverUrl: pl.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: { primary: '#162820', secondary: '#0c1813', accent: '#31c27c', textOnPrimary: '#f2faf5' },
    tracks: [{ number: 1, title: pl.name, duration: '—' }],
    source: 'qq-playlist',
    qqId: pl.id,
    trackCount: pl.trackCount,
    tracksLoaded: false,
    notes: `Synced from QQ Music (${pl.trackCount} tracks).`,
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromQqPlaylist(
  pl: QQPlaylistSummary,
  vinylFinish: VinylFinish = 'mint-cream'
): Promise<AlbumRecord> {
  const [trRes, media] = await Promise.all([
    qqFetch<{ tracks: TrackItem[]; logo?: string }>('/playlist/tracks', { id: pl.id }),
    cacheCover(pl.coverUrl),
  ]);
  const tracks = trRes.tracks ?? [];
  return {
    id: `qq-pl-${pl.id}`,
    title: pl.name,
    artist: pl.creator || 'QQ Music Playlist',
    year: String(new Date().getFullYear()),
    genre: 'QQ Music Playlist',
    label: 'QQ Music',
    catalogNo: `QQ-${pl.id.slice(-4)}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: tracks.length > 0 ? tracks : [{ number: 1, title: pl.name, duration: '4:00' }],
    source: 'qq-playlist',
    qqId: pl.id,
    trackCount: Math.max(pl.trackCount || 0, tracks.length),
    tracksLoaded: true,
    notes: `Synced from QQ Music (${tracks.length} tracks).`,
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromQqAlbum(
  alb: QQAlbumSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  const [info, media] = await Promise.all([
    qqFetch<{ name?: string; artist?: string; year?: string; company?: string; coverUrl?: string; tracks: TrackItem[] }>(
      '/album',
      { mid: alb.mid }
    ),
    cacheCover(alb.coverUrl),
  ]);
  const tracks = info.tracks ?? [];
  return {
    id: `qq-alb-${alb.mid}`,
    title: info.name || alb.name,
    artist: info.artist || alb.artist,
    year: info.year || alb.year || 'LP',
    genre: 'QQ Music Album',
    label: info.company || 'QQ Music',
    catalogNo: `QQ-${alb.mid.slice(-4).toUpperCase()}`,
    coverUrl: media.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette: media.palette,
    tracks: tracks.length > 0 ? tracks : [{ number: 1, title: alb.name, duration: '4:00' }],
    source: 'qq-album',
    qqId: alb.mid,
    notes: 'Pressed from QQ Music catalog.',
    createdAt: Date.now(),
  };
}

export async function buildAlbumFromQqSong(
  song: QQSongSummary,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  if (song.albumMid) {
    try {
      return await buildAlbumFromQqAlbum(
        {
          mid: song.albumMid,
          name: song.albumName,
          artist: song.artist,
          year: 'LP',
          coverUrl: song.coverUrl,
          songCount: 1,
        },
        vinylFinish
      );
    } catch {
      // fall through
    }
  }
  const media = await cacheCover(song.coverUrl);
  return {
    id: `qq-song-${song.mid}`,
    title: song.albumName || song.name,
    artist: song.artist,
    year: 'LP',
    genre: 'QQ Music Single',
    label: 'QQ Music',
    catalogNo: `QQ-${song.mid.slice(-4).toUpperCase()}`,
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
        qqSongMid: song.mid,
      },
    ],
    source: 'qq-album',
    createdAt: Date.now(),
  };
}
