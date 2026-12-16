import type { LyricLine } from '../types/album';
import { parseSyncedLyrics } from '../audio/lyricsParser';

const lrclibCache = new Map<string, LyricLine[]>();

function cleanQueryPart(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\((?:feat\.?|ft\.?|remaster(?:ed)?|deluxe|bonus|live|version|mix|edit)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+-\s+(?:remaster(?:ed)?|single|live|acoustic).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePlainLyricsAsLines(plain?: string, durationSec = 180): LyricLine[] {
  if (!plain) return [];
  const rawLines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return [];
  const step = Math.max(2.2, Math.min(5.5, (Math.max(durationSec, 30) - 4) / rawLines.length));
  return rawLines.map((text, idx) => ({
    time: Number((1.5 + idx * step).toFixed(2)),
    text,
  }));
}

interface LrclibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  trackName?: string;
  artistName?: string;
  duration?: number;
}

/**
 * Fetches synchronized LRC lyrics from the open, free, CORS-friendly LRCLIB database.
 * Gives instant synced lyrics to default curated albums, iTunes previews, Spotify & local tracks!
 */
export async function fetchLrclibLyrics(
  trackTitle: string,
  artistName?: string,
  albumName?: string,
  durationSec?: number
): Promise<LyricLine[]> {
  const title = cleanQueryPart(trackTitle);
  const artist = cleanQueryPart(artistName);
  const album = cleanQueryPart(albumName);
  if (!title) return [];

  const cacheKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
  const cached = lrclibCache.get(cacheKey);
  if (cached) return cached;

  const tryFetchJson = async (url: string): Promise<unknown | null> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  };

  // 1. Exact metadata match via /api/get
  if (artist) {
    const params = new URLSearchParams({ track_name: title, artist_name: artist });
    if (album) params.set('album_name', album);
    const exact = (await tryFetchJson(`https://lrclib.net/api/get?${params.toString()}`)) as LrclibRecord | null;
    if (exact?.syncedLyrics) {
      const parsed = parseSyncedLyrics(exact.syncedLyrics);
      if (parsed.length > 0) {
        lrclibCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  }

  // 2. Fuzzy search fallback via /api/search
  const searchParams = new URLSearchParams({ track_name: title });
  if (artist) searchParams.set('artist_name', artist);
  const list = (await tryFetchJson(`https://lrclib.net/api/search?${searchParams.toString()}`)) as LrclibRecord[] | null;

  if (Array.isArray(list) && list.length > 0) {
    const withSynced = list.find((item) => Boolean(item.syncedLyrics));
    if (withSynced?.syncedLyrics) {
      const parsed = parseSyncedLyrics(withSynced.syncedLyrics);
      if (parsed.length > 0) {
        lrclibCache.set(cacheKey, parsed);
        return parsed;
      }
    }
    const withPlain = list.find((item) => Boolean(item.plainLyrics));
    if (withPlain?.plainLyrics) {
      const parsed = parsePlainLyricsAsLines(withPlain.plainLyrics, durationSec || withPlain.duration || 180);
      if (parsed.length > 0) {
        lrclibCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  }

  lrclibCache.set(cacheKey, []);
  return [];
}
