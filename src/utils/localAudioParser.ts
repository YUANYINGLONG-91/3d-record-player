import type { AlbumRecord, TrackItem } from '../types/album';
import { compressImageFileToDataUrl } from '../storage/albumStorage';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';

const AUDIO_EXT_RE = /\.(mp3|flac|wav|m4a|ogg|aac|opus|webm)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp)$/i;

type FileSystemEntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err?: () => void) => void;
  createReader?: () => { readEntries: (cb: (entries: FileSystemEntryLike[]) => void, err?: () => void) => void };
};

async function collectEntryFiles(entry: FileSystemEntryLike, out: File[], depth = 0): Promise<void> {
  if (depth > 3) return;
  if (entry.isFile && entry.file) {
    await new Promise<void>((resolve) => {
      entry.file!(
        (f) => {
          out.push(f);
          resolve();
        },
        () => resolve()
      );
    });
  } else if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const readAll = async (): Promise<FileSystemEntryLike[]> => {
      const batch: FileSystemEntryLike[] = [];
      for (let i = 0; i < 20; i++) {
        const chunk = await new Promise<FileSystemEntryLike[]>((resolve) => {
          reader.readEntries(
            (entries) => resolve(entries),
            () => resolve([])
          );
        });
        if (chunk.length === 0) break;
        batch.push(...chunk);
      }
      return batch;
    };
    const entries = await readAll();
    for (const child of entries) {
      await collectEntryFiles(child, out, depth + 1);
    }
  }
}

export async function extractDroppedFilesAndFolder(
  dt: DataTransfer
): Promise<{ files: File[]; folderName?: string }> {
  const items = Array.from(dt.items || []);
  const entries: FileSystemEntryLike[] = [];
  for (const it of items) {
    const raw = (it as DataTransferItem & { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.();
    if (raw && typeof raw === 'object') {
      entries.push(raw as FileSystemEntryLike);
    }
  }

  if (entries.length > 0) {
    const files: File[] = [];
    let folderName: string | undefined;
    for (const entry of entries) {
      if (entry.isDirectory && !folderName) {
        folderName = entry.name;
      }
      await collectEntryFiles(entry, files);
    }
    return { files, folderName };
  }

  return { files: Array.from(dt.files || []) };
}

function decodeId3Text(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const enc = bytes[0];
  const payload = bytes.subarray(1);
  try {
    if (enc === 1 || enc === 2) {
      return new TextDecoder(enc === 2 ? 'utf-16be' : 'utf-16').decode(payload).replace(/\0+$/g, '').trim();
    }
    if (enc === 3) {
      return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

/**
 * Zero-dependency ID3v2 (MP3) & FLAC embedded cover art + tag reader.
 */
async function parseEmbeddedAudioMeta(
  file: File
): Promise<{ title?: string; artist?: string; album?: string; coverDataUrl?: string }> {
  const res: { title?: string; artist?: string; album?: string; coverDataUrl?: string } = {};
  try {
    const slice = file.slice(0, Math.min(file.size, 768 * 1024));
    const buf = new Uint8Array(await slice.arrayBuffer());
    if (buf.length < 16) return res;

    // 1. ID3v2 (MP3)
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      const major = buf[3];
      const tagSize =
        ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
      let pos = 10;
      const end = Math.min(buf.length, 10 + tagSize);

      while (pos + 10 < end) {
        const frameId = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          major === 4
            ? ((buf[pos + 4] & 0x7f) << 21) |
              ((buf[pos + 5] & 0x7f) << 14) |
              ((buf[pos + 6] & 0x7f) << 7) |
              (buf[pos + 7] & 0x7f)
            : (buf[pos + 4] << 24) | (buf[pos + 5] << 16) | (buf[pos + 6] << 8) | buf[pos + 7];

        if (frameSize <= 0 || pos + 10 + frameSize > end) break;
        const data = buf.subarray(pos + 10, pos + 10 + frameSize);

        if (frameId === 'TIT2') res.title = decodeId3Text(data);
        else if (frameId === 'TPE1') res.artist = decodeId3Text(data);
        else if (frameId === 'TALB') res.album = decodeId3Text(data);
        else if (frameId === 'APIC' && !res.coverDataUrl && data.length > 16) {
          const enc = data[0];
          let i = 1;
          while (i < data.length && data[i] !== 0) i++;
          const mime = new TextDecoder('ascii').decode(data.subarray(1, i)) || 'image/jpeg';
          i += 2; // skip null + picture type byte
          if (enc === 1 || enc === 2) {
            while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2;
            i += 2;
          } else {
            while (i < data.length && data[i] !== 0) i++;
            i += 1;
          }
          if (i < data.length) {
            const imgBytes = data.subarray(i);
            if (imgBytes.length > 128) {
              res.coverDataUrl = `data:${mime.startsWith('image/') ? mime : 'image/jpeg'};base64,${bytesToBase64(imgBytes)}`;
            }
          }
        }
        pos += 10 + frameSize;
      }
    }

    // 2. FLAC PICTURE metadata block (type 6)
    if (buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43) {
      let pos = 4;
      while (pos + 4 < buf.length) {
        const header = buf[pos];
        const isLast = (header & 0x80) !== 0;
        const blockType = header & 0x7f;
        const blockLen = (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3];
        pos += 4;
        if (pos + blockLen > buf.length) break;

        if (blockType === 6 && !res.coverDataUrl && blockLen > 32) {
          const dv = new DataView(buf.buffer, buf.byteOffset + pos, blockLen);
          let o = 4;
          const mimeLen = dv.getUint32(o);
          o += 4;
          const mime = new TextDecoder('ascii').decode(buf.subarray(pos + o, pos + o + mimeLen));
          o += mimeLen;
          const descLen = dv.getUint32(o);
          o += 4 + descLen + 16; // skip width/height/depth/colors
          const picLen = dv.getUint32(o);
          o += 4;
          if (o + picLen <= blockLen && picLen > 128) {
            const picBytes = buf.subarray(pos + o, pos + o + picLen);
            res.coverDataUrl = `data:${mime || 'image/jpeg'};base64,${bytesToBase64(picBytes)}`;
          }
        }
        pos += blockLen;
        if (isLast) break;
      }
    }
  } catch {
    // Graceful fallback to filename metadata
  }
  return res;
}

function cleanTrackTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/^\s*\d{1,3}[\s._-]+/, '')
    .replace(/[_]+/g, ' ')
    .trim();
}

export async function buildAlbumFromLocalAudioFiles(
  files: File[],
  folderName?: string
): Promise<AlbumRecord | null> {
  const audioFiles = files
    .filter((f) => f.type.startsWith('audio/') || AUDIO_EXT_RE.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (audioFiles.length === 0) return null;

  const imageFiles = files.filter((f) => f.type.startsWith('image/') || IMAGE_EXT_RE.test(f.name));
  const preferredCoverFile =
    imageFiles.find((f) => /cover|front|folder|album/i.test(f.name)) ?? imageFiles[0];

  // Read embedded metadata from first few tracks for album name, artist & cover art
  const firstMeta = await parseEmbeddedAudioMeta(audioFiles[0]);

  let coverDataUrl = '';
  if (preferredCoverFile) {
    coverDataUrl = await compressImageFileToDataUrl(preferredCoverFile, 1024);
  } else if (firstMeta.coverDataUrl) {
    coverDataUrl = firstMeta.coverDataUrl;
  }

  let palette = { primary: '#221c18', secondary: '#14110f', accent: '#e09f3e', textOnPrimary: '#f5efe6' };
  if (coverDataUrl) {
    const img = await loadSafeImage(coverDataUrl);
    if (img) palette = extractPaletteFromImage(img);
  }

  // Parse folder naming like "Artist - Album"
  let albumTitle = firstMeta.album || folderName || cleanTrackTitle(audioFiles[0].name) || 'Local Vinyl Album';
  let artistName = firstMeta.artist || 'Local Library';
  if (!firstMeta.album && folderName && folderName.includes(' - ')) {
    const [art, alb] = folderName.split(' - ');
    if (art && alb) {
      artistName = art.trim();
      albumTitle = alb.trim();
    }
  }

  // Match sibling .lrc lyric files in the dropped folder by filename stem
  const lrcFiles = files.filter((f) => /\.lrc$/i.test(f.name));
  const lrcMap = new Map<string, string>();
  for (const lf of lrcFiles) {
    try {
      const stem = lf.name.replace(/\.lrc$/i, '').trim().toLowerCase();
      lrcMap.set(stem, await lf.text());
    } catch {
      // ignore unreadable .lrc
    }
  }

  const tracks: TrackItem[] = await Promise.all(
    audioFiles.map(async (file, idx) => {
      const stem = file.name.replace(/\.[^.]+$/, '').trim().toLowerCase();
      const cleaned = cleanTrackTitle(file.name);
      const matchedLrc = lrcMap.get(stem) ?? lrcMap.get(cleaned.toLowerCase());
      const meta = idx === 0 ? firstMeta : idx < 24 ? await parseEmbeddedAudioMeta(file) : {};
      return {
        number: idx + 1,
        title: meta.title || cleaned || `Track ${idx + 1}`,
        artist: meta.artist || artistName,
        albumName: meta.album || albumTitle,
        coverUrl: meta.coverDataUrl || undefined,
        duration: '—',
        audioUrl: URL.createObjectURL(file),
        lrcText: matchedLrc,
      };
    })
  );

  return {
    id: `local-folder-${Date.now().toString(36)}`,
    title: albumTitle,
    artist: artistName,
    year: String(new Date().getFullYear()),
    genre: 'Local Hi-Res',
    label: 'Personal Archive',
    catalogNo: `LOC-${String(tracks.length).padStart(2, '0')}`,
    coverUrl: coverDataUrl,
    vinylFinish: 'amber-gold',
    jacketFinish: 'matte-linen',
    palette,
    tracks,
    source: 'uploaded',
    notes: `Imported from local folder (${tracks.length} tracks).`,
    createdAt: Date.now(),
  };
}
