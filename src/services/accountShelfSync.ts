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
  buildStubAlbumFromNeteaseAlbum,
  buildStubAlbumFromNeteasePlaylist,
  fetchDiscoverPlaylists,
  fetchNeteaseAlbumTracks,
  fetchPlaylistTracks,
  fetchSubscribedAlbums,
  fetchUserPlaylists,
  type NeteaseAlbumSummary,
  type NeteasePlaylistSummary,
} from './neteaseService';
import {
  buildAlbumFromQqPlaylist,
  buildStubAlbumFromQqPlaylist,
  fetchQqPlaylists,
  fetchQqPlaylistTracks,
  type QQPlaylistSummary,
} from './qqMusicService';
import {
  buildAlbumFromSpotifyAlbum,
  buildAlbumFromSpotifyPlaylist,
  buildStubAlbumFromSpotifyAlbum,
  buildStubAlbumFromSpotifyPlaylist,
  fetchSpotifyAlbumTracks,
  fetchSpotifyLikedTracksAlbum,
  fetchSpotifyPlaylists,
  fetchSpotifyPlaylistTracks,
  fetchSpotifySavedAlbums,
  type SpotifyAlbumSummary,
  type SpotifyPlaylistSummary,
} from './spotifyService';
import { isPlaylistRecord } from '../utils/albumHelpers';

const HERO_FINISHES: VinylFinish[] = ['ruby-red', 'amber-gold', 'cobalt-blue'];
const SHELF_FINISHES: VinylFinish[] = [
  'black-180g',
  'mint-cream',
  'amber-gold',
  'cobalt-blue',
  'ruby-red',
  'frosted-clear',
];

const FIRST_PAGE_HYDRATE_COUNT = 15;
const MAX_LIBRARY_SYNC = 150;

function pickFinish(idx: number): VinylFinish {
  return idx < HERO_FINISHES.length
    ? HERO_FINISHES[idx]
    : SHELF_FINISHES[(idx - HERO_FINISHES.length) % SHELF_FINISHES.length];
}

async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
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
 * Syncs a signed-in NetEase account onto the 3D shelf with UNLIMITED multi-page capacity (up to 150):
 * - Hero #1 (pinned): "喜欢的音乐" (Liked Music, specialType === 5)
 * - Page 1 (first 15): Full tracks + per-song album covers hydrated immediately
 * - Pages 2..N (16..150): Instant lightweight stubs with full artwork; tracks lazy-hydrate on click/play!
 */
export async function syncNeteaseAccountShelf(
  profile: NeteaseUserProfile,
  maxTotal = MAX_LIBRARY_SYNC
): Promise<AlbumRecord[]> {
  const [playlistsRes, albumsRes] = await Promise.allSettled([
    fetchUserPlaylists(profile.userId),
    fetchSubscribedAlbums(),
  ]);

  const rawPlaylists: NeteasePlaylistSummary[] = playlistsRes.status === 'fulfilled' ? playlistsRes.value : [];
  const rawAlbums: NeteaseAlbumSummary[] = albumsRes.status === 'fulfilled' ? albumsRes.value : [];

  let likedIdx = rawPlaylists.findIndex((p) => p.specialType === 5);
  if (likedIdx < 0) {
    likedIdx = rawPlaylists.findIndex((p) => /喜欢的音乐|liked\s*songs?|my\s*favorites?/i.test(p.name));
  }
  if (likedIdx < 0 && rawPlaylists.length > 0) likedIdx = 0;

  const likedPlaylist = likedIdx >= 0 ? rawPlaylists[likedIdx] : null;
  const otherPlaylists = rawPlaylists.filter((p, idx) => idx !== likedIdx && p.trackCount > 0);

  type SyncTask =
    | { kind: 'playlist'; data: NeteasePlaylistSummary; isLiked?: boolean }
    | { kind: 'album'; data: NeteaseAlbumSummary; isLiked?: boolean };

  const orderedTasks: SyncTask[] = [];

  if (likedPlaylist) {
    orderedTasks.push({ kind: 'playlist', data: likedPlaylist, isLiked: true });
  }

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

  while (orderedTasks.length < maxTotal && (aIdx < rawAlbums.length || pIdx < otherPlaylists.length)) {
    if (aIdx < rawAlbums.length && orderedTasks.length < maxTotal) {
      orderedTasks.push({ kind: 'album', data: rawAlbums[aIdx++] });
    }
    if (pIdx < otherPlaylists.length && orderedTasks.length < maxTotal) {
      orderedTasks.push({ kind: 'playlist', data: otherPlaylists[pIdx++] });
    }
  }

  if (orderedTasks.length < 9) {
    try {
      const discover = await fetchDiscoverPlaylists(true);
      const seen = new Set(orderedTasks.filter((t) => t.kind === 'playlist').map((t) => t.data.id));
      for (const d of discover) {
        if (orderedTasks.length >= FIRST_PAGE_HYDRATE_COUNT) break;
        if (!seen.has(d.id)) {
          seen.add(d.id);
          orderedTasks.push({ kind: 'playlist', data: d });
        }
      }
    } catch {
      // ignore discover fallback error
    }
  }

  const capped = orderedTasks.slice(0, maxTotal);
  const firstPage = capped.slice(0, FIRST_PAGE_HYDRATE_COUNT);
  const overflow = capped.slice(FIRST_PAGE_HYDRATE_COUNT);

  const hydrated = await runInBatches(firstPage, 5, async (task, idx) => {
    const finish = pickFinish(idx);
    const rec =
      task.kind === 'album'
        ? await buildAlbumFromNeteaseAlbum(task.data, finish)
        : await buildAlbumFromNeteasePlaylist(task.data, finish);
    return {
      ...rec,
      pinned: Boolean(task.isLiked),
      sortOrder: idx,
    };
  });

  const stubs: AlbumRecord[] = overflow.map((task, offset) => {
    const idx = FIRST_PAGE_HYDRATE_COUNT + offset;
    const finish = pickFinish(idx);
    const rec =
      task.kind === 'album'
        ? buildStubAlbumFromNeteaseAlbum(task.data, finish)
        : buildStubAlbumFromNeteasePlaylist(task.data, finish);
    return {
      ...rec,
      sortOrder: idx,
    };
  });

  return [...hydrated, ...stubs];
}

/**
 * Syncs a signed-in QQ Music account onto the 3D shelf with full multi-page support.
 */
export async function syncQqAccountShelf(
  _profile: QQUserProfile,
  maxTotal = MAX_LIBRARY_SYNC
): Promise<AlbumRecord[]> {
  const playlists: QQPlaylistSummary[] = await fetchQqPlaylists();
  if (playlists.length === 0) return [];

  let likedIdx = playlists.findIndex((p) => /我喜欢|喜欢的|liked|favorite/i.test(p.name));
  if (likedIdx < 0) likedIdx = 0;

  const ordered: QQPlaylistSummary[] = [
    playlists[likedIdx],
    ...playlists.filter((_, idx) => idx !== likedIdx),
  ].slice(0, maxTotal);

  const firstPage = ordered.slice(0, FIRST_PAGE_HYDRATE_COUNT);
  const overflow = ordered.slice(FIRST_PAGE_HYDRATE_COUNT);

  const hydrated = await runInBatches(firstPage, 5, async (pl, idx) => {
    const rec = await buildAlbumFromQqPlaylist(pl, pickFinish(idx));
    return {
      ...rec,
      pinned: idx === 0,
      sortOrder: idx,
    };
  });

  const stubs: AlbumRecord[] = overflow.map((pl, offset) => {
    const idx = FIRST_PAGE_HYDRATE_COUNT + offset;
    return {
      ...buildStubAlbumFromQqPlaylist(pl, pickFinish(idx)),
      sortOrder: idx,
    };
  });

  return [...hydrated, ...stubs];
}

/**
 * Syncs a signed-in Spotify account onto the 3D shelf with full multi-page support.
 */
export async function syncSpotifyAccountShelf(
  profile: SpotifyUserProfile,
  maxTotal = MAX_LIBRARY_SYNC
): Promise<AlbumRecord[]> {
  const [likedRes, albumsRes, playlistsRes] = await Promise.allSettled([
    fetchSpotifyLikedTracksAlbum(profile.displayName, 'ruby-red'),
    fetchSpotifySavedAlbums(),
    fetchSpotifyPlaylists(),
  ]);

  const records: AlbumRecord[] = [];
  if (likedRes.status === 'fulfilled' && likedRes.value) {
    records.push({
      ...likedRes.value,
      pinned: true,
      tracksLoaded: true,
      trackCount: likedRes.value.tracks.length,
      sortOrder: 0,
    });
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

  const firstCount = Math.max(0, FIRST_PAGE_HYDRATE_COUNT - records.length);
  const firstSlice = tasks.slice(0, firstCount);
  const overflowSlice = tasks.slice(firstCount);

  const built = await runInBatches(firstSlice, 5, async (task, idx) => {
    const absIdx = records.length + idx;
    const finish = pickFinish(absIdx);
    const rec =
      task.kind === 'album'
        ? await buildAlbumFromSpotifyAlbum(task.data, finish)
        : await buildAlbumFromSpotifyPlaylist(task.data, finish);
    return { ...rec, sortOrder: absIdx };
  });

  const stubs: AlbumRecord[] = overflowSlice.map((task, offset) => {
    const absIdx = records.length + firstSlice.length + offset;
    const finish = pickFinish(absIdx);
    const rec =
      task.kind === 'album'
        ? buildStubAlbumFromSpotifyAlbum(task.data, finish)
        : buildStubAlbumFromSpotifyPlaylist(task.data, finish);
    return { ...rec, sortOrder: absIdx };
  });

  return [...records, ...built, ...stubs];
}

const hydrationInFlight = new Map<string, Promise<AlbumRecord>>();

/**
 * Lazy-hydrates full tracks (with per-song album covers!) for:
 * 1) Page 2..N lightweight stubs (`tracksLoaded === false`), AND
 * 2) Legacy cached playlists from v3.x whose tracks don't yet have per-song `coverUrl`.
 */
export async function hydrateAlbumTracksIfNeeded(album: AlbumRecord): Promise<AlbumRecord> {
  const missingPlaylistCovers =
    isPlaylistRecord(album) &&
    album.tracks.length > 0 &&
    !album.tracks.some((t) => Boolean(t.coverUrl)) &&
    (Boolean(album.neteaseId) || Boolean(album.qqId) || Boolean(album.spotifyId));

  if (album.tracksLoaded !== false && !missingPlaylistCovers) {
    return album;
  }

  const existingPromise = hydrationInFlight.get(album.id);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<AlbumRecord> => {
    try {
      if (album.source === 'netease-playlist' && album.neteaseId) {
        const tracks = await fetchPlaylistTracks(album.neteaseId, 100);
        if (tracks.length > 0) {
          return { ...album, tracks, trackCount: Math.max(album.trackCount || 0, tracks.length), tracksLoaded: true };
        }
      } else if (album.source === 'netease-album' && album.neteaseId) {
        const details = await fetchNeteaseAlbumTracks(album.neteaseId);
        if (details.tracks.length > 0) {
          return {
            ...album,
            tracks: details.tracks,
            year: details.year || album.year,
            label: details.company || album.label,
            trackCount: Math.max(album.trackCount || 0, details.tracks.length),
            tracksLoaded: true,
          };
        }
      } else if (album.source === 'qq-playlist' && album.qqId) {
        const tracks = await fetchQqPlaylistTracks(album.qqId);
        if (tracks.length > 0) {
          return { ...album, tracks, trackCount: Math.max(album.trackCount || 0, tracks.length), tracksLoaded: true };
        }
      } else if (album.source === 'spotify-playlist' && album.spotifyId && album.spotifyId !== 'liked-songs') {
        const tracks = await fetchSpotifyPlaylistTracks(album.spotifyId);
        if (tracks.length > 0) {
          return {
            ...album,
            tracks,
            audioUrl: tracks.find((t) => t.previewUrl)?.previewUrl ?? album.audioUrl,
            trackCount: Math.max(album.trackCount || 0, tracks.length),
            tracksLoaded: true,
          };
        }
      } else if (album.source === 'spotify-album' && album.spotifyId) {
        const tracks = await fetchSpotifyAlbumTracks(album.spotifyId, album.coverUrl, album.title);
        if (tracks.length > 0) {
          return {
            ...album,
            tracks,
            audioUrl: tracks.find((t) => t.previewUrl)?.previewUrl ?? album.audioUrl,
            trackCount: Math.max(album.trackCount || 0, tracks.length),
            tracksLoaded: true,
          };
        }
      }
      return { ...album, tracksLoaded: true };
    } catch {
      return album;
    } finally {
      hydrationInFlight.delete(album.id);
    }
  })();

  hydrationInFlight.set(album.id, task);
  return task;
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
