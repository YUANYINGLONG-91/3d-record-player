import type { AlbumPalette, AlbumRecord, OnlineAlbumResult, OnlineSongResult, TrackItem, VinylFinish } from '../types/album';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';

interface ItunesAlbumRaw {
  collectionId: number | string;
  collectionName?: string;
  artistName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  trackCount?: number;
  previewUrl?: string;
  source?: 'itunes' | 'musicbrainz';
}

interface ItunesSongRaw {
  trackId?: number;
  collectionId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  wrapperType?: string;
  trackNumber?: number;
}

function getApiPrefix(): string {
  if (typeof window !== 'undefined' && window.auralisDesktop?.apiBase) {
    return window.auralisDesktop.apiBase;
  }
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return isLocal ? '' : '';
}

function isLocalBridge(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.auralisDesktop?.apiBase) return true;
  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

function upscaleArtwork(url: string): string {
  if (!url) return '';
  if (url.includes('mzstatic.com')) {
    return url.replace(/\/\d+x\d+bb\./i, '/1000x1000bb.');
  }
  return url;
}

function formatMillis(ms?: number): string {
  if (!ms || ms <= 0) return '3:45';
  const totalSec = Math.round(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export async function searchOnlineSongs(query: string): Promise<OnlineSongResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  let raw: ItunesSongRaw[] = [];
  if (isLocalBridge()) {
    try {
      const res = await fetch(`${getApiPrefix()}/api/search-songs?q=${encodeURIComponent(trimmed)}&limit=24`, {
        signal: AbortSignal.timeout(8500),
      });
      if (res.ok) {
        const data = (await res.json()) as { results?: ItunesSongRaw[] };
        raw = data.results ?? [];
      }
    } catch {
      // fall through
    }
  }

  if (raw.length === 0) {
    const directRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&entity=song&limit=24`,
      { signal: AbortSignal.timeout(8500) }
    );
    if (directRes.ok) {
      const data = (await directRes.json()) as { results?: ItunesSongRaw[] };
      raw = data.results ?? [];
    }
  }

  return raw
    .filter((item) => item.trackName && item.artworkUrl100)
    .map((item) => ({
      id: String(item.trackId ?? Math.random()),
      title: item.trackName ?? 'Untitled',
      artist: item.artistName ?? 'Unknown Artist',
      albumName: item.collectionName ?? item.trackName ?? 'Single',
      albumId: String(item.collectionId ?? ''),
      year: (item.releaseDate ?? '').slice(0, 4) || 'LP',
      genre: item.primaryGenreName ?? 'Music',
      coverUrl: upscaleArtwork(item.artworkUrl100 ?? ''),
      duration: formatMillis(item.trackTimeMillis),
      durationMs: item.trackTimeMillis,
      previewUrl: item.previewUrl,
      source: 'itunes',
    }));
}

export async function searchOnlineAlbums(query: string): Promise<{
  results: OnlineAlbumResult[];
  providerLabel: string;
}> {
  const trimmed = query.trim();
  if (!trimmed) return { results: [], providerLabel: '' };

  let rawResults: ItunesAlbumRaw[] = [];
  let providerLabel = 'Apple Music / iTunes Catalog';

  if (isLocalBridge()) {
    try {
      const res = await fetch(`${getApiPrefix()}/api/search-albums?q=${encodeURIComponent(trimmed)}&limit=18`, {
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const data = (await res.json()) as { results?: ItunesAlbumRaw[] };
        rawResults = data.results ?? [];
        if (rawResults.some((r) => r.source === 'musicbrainz')) {
          providerLabel = 'MusicBrainz + Cover Art Archive';
        }
      }
    } catch {
      // fall through
    }
  }

  if (rawResults.length === 0) {
    try {
      const directUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&entity=album&limit=18`;
      const res = await fetch(directUrl, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data = (await res.json()) as { results?: ItunesAlbumRaw[] };
        rawResults = data.results ?? [];
      }
    } catch {
      const mbUrl = `https://musicbrainz.org/ws/2/release-group?query=${encodeURIComponent(trimmed)}&limit=15&fmt=json`;
      const mbRes = await fetch(mbUrl, { signal: AbortSignal.timeout(8000) });
      if (mbRes.ok) {
        const mbData = (await mbRes.json()) as {
          'release-groups'?: Array<{
            id: string;
            title?: string;
            'first-release-date'?: string;
            'primary-type'?: string;
            'artist-credit'?: Array<{ name?: string }>;
          }>;
        };
        providerLabel = 'MusicBrainz + Cover Art Archive';
        rawResults = (mbData['release-groups'] ?? []).map((rg) => ({
          collectionId: rg.id,
          collectionName: rg.title ?? 'Untitled',
          artistName: (rg['artist-credit'] ?? []).map((c) => c.name).filter(Boolean).join(', ') || 'Unknown Artist',
          releaseDate: rg['first-release-date'] ?? '',
          primaryGenreName: rg['primary-type'] ?? 'Album',
          artworkUrl100: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
          source: 'musicbrainz',
        }));
      }
    }
  }

  const mapped: OnlineAlbumResult[] = rawResults
    .filter((item) => item.collectionName && item.artworkUrl100)
    .map((item) => ({
      id: String(item.collectionId),
      title: item.collectionName ?? 'Untitled Album',
      artist: item.artistName ?? 'Unknown Artist',
      year: (item.releaseDate ?? '').slice(0, 4) || '2024',
      genre: item.primaryGenreName ?? 'LP Record',
      coverUrl: upscaleArtwork(item.artworkUrl100 ?? ''),
      coverThumbUrl: item.artworkUrl100 ?? '',
      trackCount: item.trackCount,
      source: item.source === 'musicbrainz' ? 'musicbrainz' : 'itunes',
      previewUrl: item.previewUrl,
    }));

  return { results: mapped, providerLabel };
}

export async function fetchOnlineAlbumDetails(result: OnlineAlbumResult): Promise<{
  tracks: TrackItem[];
  palette: AlbumPalette;
  cachedCoverDataUrl: string;
}> {
  let tracks: TrackItem[] = [];

  if (result.source === 'itunes') {
    try {
      let json: { results?: ItunesSongRaw[] } | null = null;
      if (isLocalBridge()) {
        const res = await fetch(`${getApiPrefix()}/api/album-tracks?id=${encodeURIComponent(result.id)}`, {
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) json = (await res.json()) as { results?: ItunesSongRaw[] };
      }
      if (!json) {
        const directRes = await fetch(
          `https://itunes.apple.com/lookup?id=${encodeURIComponent(result.id)}&entity=song`,
          { signal: AbortSignal.timeout(7000) }
        );
        if (directRes.ok) json = (await directRes.json()) as { results?: ItunesSongRaw[] };
      }

      tracks = (json?.results ?? [])
        .filter((item) => item.wrapperType === 'track' && item.trackName)
        .map((item, idx) => ({
          number: item.trackNumber ?? idx + 1,
          title: item.trackName ?? `Track ${idx + 1}`,
          duration: formatMillis(item.trackTimeMillis),
          durationMs: item.trackTimeMillis,
          previewUrl: item.previewUrl,
        }));
    } catch {
      // Fallback placeholder
    }
  }

  if (tracks.length === 0) {
    tracks = [
      { number: 1, title: `${result.title} (Side A Intro)`, duration: '4:18' },
      { number: 2, title: 'Analog Session I', duration: '5:04' },
    ];
  }

  let palette: AlbumPalette = {
    primary: '#231f1d',
    secondary: '#141210',
    accent: '#d9a441',
    textOnPrimary: '#f4efe6',
  };
  let cachedCoverDataUrl = result.coverUrl;

  const img = await loadSafeImage(result.coverUrl);
  if (img) {
    palette = extractPaletteFromImage(img);
    try {
      const c = document.createElement('canvas');
      c.width = 900;
      c.height = 900;
      c.getContext('2d')!.drawImage(img, 0, 0, 900, 900);
      cachedCoverDataUrl = c.toDataURL('image/jpeg', 0.9);
    } catch {
      cachedCoverDataUrl = result.coverUrl;
    }
  }

  return { tracks, palette, cachedCoverDataUrl };
}

export async function buildAlbumFromOnlineSong(
  song: OnlineSongResult,
  vinylFinish: VinylFinish = 'black-180g'
): Promise<AlbumRecord> {
  if (song.albumId) {
    const details = await fetchOnlineAlbumDetails({
      id: song.albumId,
      title: song.albumName,
      artist: song.artist,
      year: song.year,
      genre: song.genre,
      coverUrl: song.coverUrl,
      coverThumbUrl: song.coverUrl,
      source: 'itunes',
      previewUrl: song.previewUrl,
    });
    return {
      id: `online-itunes-${song.albumId}`,
      title: song.albumName,
      artist: song.artist,
      year: song.year,
      genre: song.genre,
      label: 'Apple Digital Master',
      catalogNo: `LP-${song.albumId.slice(-4)}`,
      coverUrl: details.cachedCoverDataUrl,
      vinylFinish,
      jacketFinish: 'semi-gloss',
      palette: details.palette,
      tracks: details.tracks,
      audioUrl: song.previewUrl || details.tracks.find((t) => t.previewUrl)?.previewUrl,
      source: 'online',
      notes: 'Added from online song search.',
      createdAt: Date.now(),
    };
  }

  const img = await loadSafeImage(song.coverUrl);
  const palette = img
    ? extractPaletteFromImage(img)
    : { primary: '#231f1d', secondary: '#141210', accent: '#d9a441', textOnPrimary: '#f4efe6' };

  return {
    id: `online-song-${song.id}`,
    title: song.albumName || song.title,
    artist: song.artist,
    year: song.year,
    genre: song.genre,
    label: 'Apple Digital Master',
    catalogNo: `SG-${song.id.slice(-4)}`,
    coverUrl: song.coverUrl,
    vinylFinish,
    jacketFinish: 'semi-gloss',
    palette,
    tracks: [
      {
        number: 1,
        title: song.title,
        artist: song.artist,
        duration: song.duration,
        durationMs: song.durationMs,
        previewUrl: song.previewUrl,
      },
    ],
    audioUrl: song.previewUrl,
    source: 'online',
    createdAt: Date.now(),
  };
}
