import type { CustomWindowBackground } from '../types/album';

const DB_NAME = 'auralis_custom_bg_v1';
const STORE_NAME = 'backgrounds';
const RECORD_KEY = 'active-window-bg';

interface StoredBgRecord {
  blob: Blob;
  mediaType: 'image' | 'video';
  fileName: string;
  rainOverlay: boolean;
  tintHex?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Samples the average dominant RGB tint of an imported image or first video frame
 * so the 3D listening room curtains & window spill light harmonize automatically!
 */
export async function extractMediaTint(url: string, mediaType: 'image' | 'video'): Promise<string> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 9;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#d4a373';

    if (mediaType === 'image') {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          ctx.drawImage(img, 0, 0, 16, 9);
          resolve();
        };
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });
    } else {
      await new Promise<void>((resolve) => {
        const vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        const done = () => {
          try {
            ctx.drawImage(vid, 0, 0, 16, 9);
          } catch {
            // fallback
          }
          vid.src = '';
          resolve();
        };
        vid.onloadeddata = done;
        vid.onerror = () => resolve();
        setTimeout(done, 1500);
        vid.src = url;
      });
    }

    const data = ctx.getImageData(0, 0, 16, 9).data;
    let r = 0;
    let g = 0;
    let b = 0;
    const count = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    // Slightly lift luminance so dark night scenes still tint room light softly
    const lift = (v: number) => Math.min(255, Math.max(68, Math.round(v / count * 1.18 + 24)));
    const hex = [lift(r), lift(g), lift(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
    return `#${hex}`;
  } catch {
    return '#d4a373';
  }
}

export function createImmediateCustomBackground(
  file: File,
  rainOverlay: boolean
): CustomWindowBackground {
  const isVideo =
    file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
  const mediaType: 'image' | 'video' = isVideo ? 'video' : 'image';
  const url = URL.createObjectURL(file);
  return {
    url,
    mediaType,
    fileName: file.name,
    rainOverlay,
    tintHex: '#d4a373',
  };
}

export async function persistCustomBackgroundFile(
  file: File,
  bg: CustomWindowBackground
): Promise<string> {
  const tintHex = await extractMediaTint(bg.url, bg.mediaType);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const rec: StoredBgRecord = {
        blob: file,
        mediaType: bg.mediaType,
        fileName: bg.fileName,
        rainOverlay: bg.rainOverlay,
        tintHex,
      };
      tx.objectStore(STORE_NAME).put(rec, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Live ObjectURL works even when IndexedDB is restricted
  }
  return tintHex;
}

export async function updateCustomBackgroundRainFlag(rainOverlay: boolean): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(RECORD_KEY);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredBgRecord | undefined;
        if (rec) {
          store.put({ ...rec, rainOverlay }, RECORD_KEY);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function loadSavedCustomBackground(): Promise<CustomWindowBackground | null> {
  try {
    const db = await openDb();
    const rec = await new Promise<StoredBgRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as StoredBgRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec?.blob) return null;
    return {
      url: URL.createObjectURL(rec.blob),
      mediaType: rec.mediaType,
      fileName: rec.fileName,
      rainOverlay: Boolean(rec.rainOverlay),
      tintHex: rec.tintHex,
    };
  } catch {
    return null;
  }
}

export async function clearSavedCustomBackground(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
