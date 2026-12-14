import type {
  AlbumRecord,
  MusicPlatformId,
  NeteaseUserProfile,
  QQUserProfile,
  SpotifyUserProfile,
  VinylFinish,
} from '../types/album';
import {
  buildAlbumFromNeteaseAlbum,
  buildAlbumFromNeteasePlaylist,
  fetchDiscoverPlaylists,
  fetchSubscribedAlbums,
  fetchUserPlaylists,
  type NeteaseAlbumSummary,
  type NeteasePlaylistSummary,
} from './neteaseService';
import { buildAlbumFromQqPlaylist, fetchQqPlaylists, type QQPlaylistSummary } from './qqMusicService';
import {
  buildAlbumFromSpotifyAlbum,
  buildAlbumFromSpotifyPlaylist,
  fetchSpotifyLikedTracksAlbum,
  fetchSpotifyPlaylists,
  fetchSpotifySavedAlbums,
  type SpotifyAlbumSummary,
  type SpotifyPlaylistSummary,
} from './spotifyService';

const HERO_FINISHES: VinylFinish[] = ['ruby-red', 'amber-gold', 'cobalt-blue'];
const SHELF_FINISHES: VinylFinish[] = [
  'black-180g',
  'mint-cream',
  'amber-gold',
  'cobalt-blue',
  'ruby-red',
  'frosted-clear',
];

async function runInBatches<T, R>(items: T[], batchSize: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const settled = await Promise.allSettled(slice.map((item, j) => worker(item, i + j)));
    for (const s of settled) {
      if (s.status === 'fulfilled' && s.value) {
        results.push(s.value);
      }
    }
  }
  return results;
}

/**
 * Syncs a signed-in NetEase account onto the 3D shelf:
 * - Hero #1 (Top-Left prominent ledge): "喜欢的音乐" (Liked Music, specialType === 5)
 * - Hero #2 & #3 (Top-Center & Top-Right ledge): Top subscribed album & favorite playlist
 * - Shelf Bays (12 front-facing slots): Interleaved saved albums & personal playlists (up to 15 total)
 */
export async function syncNeteaseAccountShelf(profile: NeteaseUserProfile, maxTotal = 15): Promise<AlbumRecord[]> {
  const [playlistsRes, albumsRes] = await Promise.allSettled([
    fetchUserPlaylists(profile.userId),
    fetchSubscribedAlbums(),
  ]);

  const rawPlaylists: NeteasePlaylistSummary[] = playlistsRes.status === 'fulfilled' ? playlistsRes.value : [];
  const rawAlbums: NeteaseAlbumSummary[] = albumsRes.status === 'fulfilled' ? albumsRes.value : [];

  // Identify "Liked Music" (specialType === 5 or name contains 喜欢/Liked, fallback to playlists[0])
  let likedIdx = rawPlaylists.findIndex((p) => p.specialType === 5);
  if (likedIdx < 0) {
    likedIdx = rawPlaylists.findIndex((p) => /喜欢的音乐|liked\s*songs?|my\s*favorites?/i.test(p.name));
  }
  if (likedIdx < 0 && rawPlaylists.length > 0) likedIdx = 0;

  const likedPlaylist = likedIdx >= 0 ? rawPlaylists[likedIdx] : null;
  const otherPlaylists = rawPlaylists.filter((_, idx) => idx !== likedIdx && _.trackCount > 0);

  type SyncTask =
    | { kind: 'playlist'; data: NeteasePlaylistSummary }
    | { kind: 'album'; data: NeteaseAlbumSummary };

  const orderedTasks: SyncTask[] = [];

  // Slot 0 (Top Wall Hero #1): Liked Music
  if (likedPlaylist) {
    orderedTasks.push({ kind: 'playlist', data: likedPlaylist });
  }

  // Slot 1 & 2 (Top Wall Hero #2 & #3): Top saved album + favorite playlist (or next playlists/albums)
  let pIdx = 0;
  let aIdx = 0;
  if (aIdx < rawAlbums.length) {
    orderedTasks.push({ kind: 'album', data: rawAlbums[aIdx++] });
  } else if (pIdx < otherPlaylists.length) {
    orderedTasks.push({ kind: 'playlist', data: otherPlaylists[pIdx++] });
  }
  if (pIdx < otherPlaylists.length) {
    orderedTasks.push({ kind: 'playlist', data: otherPlaylists[pIdx++] });
  } else if (aIdx < rawAlbums.length) {
    orderedTasks.push({ kind: 'album', data: rawAlbums[aIdx++] });
  }

  // Remaining slots: alternate subscribed albums & personal playlists so covers stay rich and varied
  while (orderedTasks.length < maxTotal && (aIdx < rawAlbums.length || pIdx < otherPlaylists.length)) {
    if (aIdx < rawAlbums.length && orderedTasks.length < maxTotal) {
      orderedTasks.push({ kind: 'album', data: rawAlbums[aIdx++] });
    }
    if (pIdx < otherPlaylists.length && orderedTasks.length < maxTotal) {
      orderedTasks.push({ kind: 'playlist', data: otherPlaylists[pIdx++] });
    }
  }

  // If the account has very few playlists/albums, top up with personalized recommendations
  if (orderedTasks.length < 9) {
    try {
      const discover = await fetchDiscoverPlaylists(true);
      const seen = new Set(
        orderedTasks.filter((t) => t.kind === 'playlist').map((t) => t.data.id)
      );
      for (const d of discover) {
        if (orderedTasks.length >= maxTotal) break;
        if (!seen.has(d.id)) {
          seen.add(d.id);
          orderedTasks.push({ kind: 'playlist', data: d });
        }
      }
    } catch {
      // ignore discover fallback error
    }
  }

  return runInBatches(orderedTasks.slice(0, maxTotal), 6, async (task, idx) => {
    const finish =
      idx < HERO_FINISHES.length
        ? HERO_FINISHES[idx]
        : SHELF_FINISHES[(idx - HERO_FINISHES.length) % SHELF_FINISHES.length];
    if (task.kind === 'album') {
      return buildAlbumFromNeteaseAlbum(task.data, finish);
    }
    return buildAlbumFromNeteasePlaylist(task.data, finish);
  });
}

/**
 * Syncs a signed-in QQ Music account onto the 3D shelf:
 * - Hero #1: "我喜欢" / Liked playlist
 * - Hero #2 & #3 + Shelf Bays: User's created & collected playlists
 */
export async function syncQqAccountShelf(_profile: QQUserProfile, maxTotal = 15): Promise<AlbumRecord[]> {
  const playlists: QQPlaylistSummary[] = await fetchQqPlaylists();
  if (playlists.length === 0) return [];

  let likedIdx = playlists.findIndex((p) => /我喜欢|喜欢的|liked|favorite/i.test(p.name));
  if (likedIdx < 0) likedIdx = 0;

  const ordered: QQPlaylistSummary[] = [
    playlists[likedIdx],
    ...playlists.filter((_, idx) => idx !== likedIdx),
  ].slice(0, maxTotal);

  return runInBatches(ordered, 6, async (pl, idx) => {
    const finish =
      idx < HERO_FINISHES.length
        ? HERO_FINISHES[idx]
        : SHELF_FINISHES[(idx - HERO_FINISHES.length) % SHELF_FINISHES.length];
    return buildAlbumFromQqPlaylist(pl, finish);
  });
}

/**
 * Syncs a signed-in Spotify account onto the 3D shelf:
 * - Hero #1: Liked Songs (/me/tracks)
 * - Hero #2 & #3: Top Saved Album & Top Playlist
 * - Shelf Bays: Interleaved Saved Albums & Playlists
 */
export async function syncSpotifyAccountShelf(profile: SpotifyUserProfile, maxTotal = 15): Promise<AlbumRecord[]> {
  const [likedRes, albumsRes, playlistsRes] = await Promise.allSettled([
    fetchSpotifyLikedTracksAlbum(profile.displayName, 'ruby-red'),
    fetchSpotifySavedAlbums(),
    fetchSpotifyPlaylists(),
  ]);

  const records: AlbumRecord[] = [];
  if (likedRes.status === 'fulfilled' && likedRes.value) {
    records.push(likedRes.value);
  }

  const savedAlbums: SpotifyAlbumSummary[] = albumsRes.status === 'fulfilled' ? albumsRes.value : [];
  const playlists: SpotifyPlaylistSummary[] = playlistsRes.status === 'fulfilled' ? playlistsRes.value : [];

  type Task =
    | { kind: 'album'; data: SpotifyAlbumSummary }
    | { kind: 'playlist'; data: SpotifyPlaylistSummary };

  const tasks: Task[] = [];
  let aIdx = 0;
  let pIdx = 0;
  const remaining = Math.max(0, maxTotal - records.length);

  while (tasks.length < remaining && (aIdx < savedAlbums.length || pIdx < playlists.length)) {
    if (aIdx < savedAlbums.length && tasks.length < remaining) {
      tasks.push({ kind: 'album', data: savedAlbums[aIdx++] });
    }
    if (pIdx < playlists.length && tasks.length < remaining) {
      tasks.push({ kind: 'playlist', data: playlists[pIdx++] });
    }
  }

  const built = await runInBatches(tasks, 6, async (task, idx) => {
    const absIdx = records.length + idx;
    const finish =
      absIdx < HERO_FINISHES.length
        ? HERO_FINISHES[absIdx]
        : SHELF_FINISHES[(absIdx - HERO_FINISHES.length) % SHELF_FINISHES.length];
    if (task.kind === 'album') {
      return buildAlbumFromSpotifyAlbum(task.data, finish);
    }
    return buildAlbumFromSpotifyPlaylist(task.data, finish);
  });

  return [...records, ...built];
}

export function isPlatformAlbum(album: AlbumRecord, platform: MusicPlatformId): boolean {
  if (platform === 'netease') {
    return album.source === 'netease-album' || album.source === 'netease-playlist';
  }
  if (platform === 'qqmusic') {
    return album.source === 'qq-album' || album.source === 'qq-playlist';
  }
  return album.source === 'spotify-album' || album.source === 'spotify-playlist';
}
