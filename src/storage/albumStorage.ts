import type { AlbumRecord, ShelfLayoutMode, ShelfMaterialTheme } from '../types/album';
import { CURATED_ALBUMS } from '../data/curatedAlbums';

const DB_NAME = 'auralis_vinyl_shelf_db';
const DB_VERSION = 1;
const STORE_ALBUMS = 'albums';
const STORE_PREFS = 'prefs';

export interface ShelfPreferences {
  theme: ShelfMaterialTheme;
  layoutMode: ShelfLayoutMode;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ALBUMS)) {
        db.createObjectStore(STORE_ALBUMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PREFS)) {
        db.createObjectStore(STORE_PREFS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadStoredAlbums(): Promise<AlbumRecord[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ALBUMS, 'readonly');
      const store = tx.objectStore(STORE_ALBUMS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as AlbumRecord[]) ?? [];
        if (rows.length === 0) {
          resolve(CURATED_ALBUMS);
        } else {
          // Auto-migrate legacy synthetic demo records ('curated-*') to real verified albums while preserving user albums
          const userAdded = rows.filter((r) => !r.id.startsWith('curated-'));
          const hasLegacyOnly = rows.some((r) => r.id.startsWith('curated-'));
          const sortByOrder = (a: AlbumRecord, b: AlbumRecord) => {
            const aPin = a.pinned ? 0 : 1;
            const bPin = b.pinned ? 0 : 1;
            if (aPin !== bPin) return aPin - bPin;
            if (typeof a.sortOrder === 'number' && typeof b.sortOrder === 'number') {
              return a.sortOrder - b.sortOrder;
            }
            if (typeof a.sortOrder === 'number') return -1;
            if (typeof b.sortOrder === 'number') return 1;
            return b.createdAt - a.createdAt;
          };
          if (hasLegacyOnly) {
            const merged = [...userAdded, ...CURATED_ALBUMS];
            merged.sort(sortByOrder);
            resolve(merged);
            return;
          }
          rows.sort(sortByOrder);
          resolve(rows);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return CURATED_ALBUMS;
  }
}

export async function saveAllAlbums(albums: AlbumRecord[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ALBUMS, 'readwrite');
      const store = tx.objectStore(STORE_ALBUMS);
      store.clear();
      albums.forEach((album, idx) => {
        // Strip transient blob: audio URLs while preserving NetEase IDs & HTTPS preview URLs
        const sanitized: AlbumRecord = {
          ...album,
          sortOrder: idx,
          audioUrl: album.audioUrl?.startsWith('blob:') ? undefined : album.audioUrl,
          tracks: album.tracks.map((t) => ({
            ...t,
            audioUrl: t.audioUrl?.startsWith('blob:') ? undefined : t.audioUrl,
          })),
        };
        store.put(sanitized);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful fallback if IndexedDB disabled
  }
}

export async function loadPreferences(): Promise<ShelfPreferences> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_PREFS, 'readonly');
      const req = tx.objectStore(STORE_PREFS).get('shelf_prefs');
      req.onsuccess = () => {
        const res = req.result as { key: string; value: ShelfPreferences } | undefined;
        resolve(res?.value ?? { theme: 'walnut-brass', layoutMode: 'collector-rack' });
      };
      req.onerror = () => resolve({ theme: 'walnut-brass', layoutMode: 'collector-rack' });
    });
  } catch {
    return { theme: 'walnut-brass', layoutMode: 'collector-rack' };
  }
}

export async function savePreferences(prefs: ShelfPreferences): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PREFS, 'readwrite');
      tx.objectStore(STORE_PREFS).put({ key: 'shelf_prefs', value: prefs });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function compressImageFileToDataUrl(file: File, maxSize = 1024): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = objUrl;
    });

    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
