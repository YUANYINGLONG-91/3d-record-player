import type { AlbumRecord, TrackItem } from '../types/album';

export const SHELF_PAGE_SIZE = 15; // 3 top hero ledge slots + 6 credenza bays * 2 front-facing covers
export const MAX_PINNED_SLOTS = 3;

export function isPlaylistRecord(album: AlbumRecord | null | undefined): boolean {
  if (!album) return false;
  return (
    album.source === 'netease-playlist' ||
    album.source === 'qq-playlist' ||
    album.source === 'spotify-playlist' ||
    album.neteaseType === 'playlist'
  );
}

/**
 * Resolves the real visual cover URL for the currently playing track.
 * Inside a playlist, prioritizes the playing song's own album artwork over the playlist cover.
 */
export function getActiveTrackCoverUrl(
  album: AlbumRecord | null | undefined,
  track: TrackItem | null | undefined
): string {
  if (!album) return '';
  const trackCover = track?.coverUrl?.trim();
  if (trackCover) return trackCover;
  return album.coverUrl;
}

/**
 * Resolves the subtitle showing artist + actual song album name (with playlist context when different).
 */
export function getActiveTrackAlbumLabel(
  album: AlbumRecord | null | undefined,
  track: TrackItem | null | undefined
): string {
  if (!album) return '';
  if (isPlaylistRecord(album) && track?.albumName && track.albumName !== album.title) {
    return `${track.albumName} · ${album.title}`;
  }
  return album.title;
}

/**
 * Keeps pinned albums cleanly at the front (up to MAX_PINNED_SLOTS = 3),
 * preserving deterministic order for all remaining records without shuffling.
 */
export function normalizeShelfOrder(albums: AlbumRecord[]): AlbumRecord[] {
  const seen = new Set<string>();
  const deduped: AlbumRecord[] = [];
  for (const a of albums) {
    if (!a?.id || seen.has(a.id)) continue;
    seen.add(a.id);
    deduped.push(a);
  }

  const pinned: AlbumRecord[] = [];
  const rest: AlbumRecord[] = [];

  for (const item of deduped) {
    if (item.pinned && pinned.length < MAX_PINNED_SLOTS) {
      pinned.push(item);
    } else if (item.pinned) {
      rest.push({ ...item, pinned: false });
    } else {
      rest.push(item);
    }
  }

  return [...pinned, ...rest].map((item, idx) => ({
    ...item,
    sortOrder: idx,
  }));
}

/**
 * Inserts newly added albums cleanly AFTER pinned Hero slots (never displacing "Liked Music"
 * or user-pinned top-ledge records!), deduplicating by ID.
 */
export function insertAlbumsPreservingPins(
  existing: AlbumRecord[],
  incoming: AlbumRecord[]
): AlbumRecord[] {
  if (incoming.length === 0) return normalizeShelfOrder(existing);
  const incomingIds = new Set(incoming.map((a) => a.id));
  const incomingById = new Map(incoming.map((a) => [a.id, a]));

  // Preserve pinned status if updating an already-pinned record in place
  const pinnedKept: AlbumRecord[] = [];
  const restKept: AlbumRecord[] = [];
  const placedIncoming = new Set<string>();

  for (const old of existing) {
    if (incomingIds.has(old.id)) {
      const fresh = incomingById.get(old.id)!;
      const merged: AlbumRecord = { ...fresh, pinned: old.pinned || fresh.pinned };
      placedIncoming.add(old.id);
      if (merged.pinned) pinnedKept.push(merged);
      else restKept.push(merged);
    } else if (old.pinned) {
      pinnedKept.push(old);
    } else {
      restKept.push(old);
    }
  }

  const brandNew = incoming.filter((a) => !placedIncoming.has(a.id));
  const brandNewPinned = brandNew.filter((a) => a.pinned);
  const brandNewRest = brandNew.filter((a) => !a.pinned);

  return normalizeShelfOrder([...pinnedKept, ...brandNewPinned, ...brandNewRest, ...restKept]);
}

export function getPageForAlbumIndex(index: number, pageSize = SHELF_PAGE_SIZE): number {
  if (index <= 0) return 0;
  return Math.floor(index / pageSize);
}
