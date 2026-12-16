import type { AlbumRecord, TrackItem } from './album';

export type SpatialDisplayMode = 'single' | 'dual' | 'triple' | 'cinema' | 'custom' | 'off';
export type LyricTranslationMode = 'off' | 'current' | 'dual' | 'multi';
export type LyricMotionStyle = 'float' | 'shine' | 'glass' | 'smooth' | 'quick' | 'glitch';
export type LyricFontKey =
  | 'sans'
  | 'hei'
  | 'song'
  | 'bold-song'
  | 'kai'
  | 'editorial'
  | 'round'
  | 'mono'
  | 'custom';
export type DesktopLyricsAlign = 'center' | 'left' | 'right';
export type DesktopLyricsLines = 'single' | 'dual';

export interface LyricsStudioConfig {
  // Display & 3D Spatial Layout
  displayMode: SpatialDisplayMode;
  customLineCount: number; // 1..7
  translationMode: LyricTranslationMode;
  translationScale: number; // 0.50..1.0
  translationOpacity: number; // 0.25..1.0
  scale: number; // 0.65..1.50
  offsetY: number; // -1.4..1.4
  offsetZ: number; // -0.9..0.9
  contextSpread: number; // 0.65..1.60
  contextOpacity: number; // 0.15..0.85
  contextBlur: number; // 0..1.5
  curveAmount: number; // 0..1.5
  pauseHold: boolean;

  // Motion & Optical VFX
  motionStyle: LyricMotionStyle;
  motionSoftness: number; // 0.3..1.4
  glowEnabled: boolean;
  glowStrength: number; // 0..1.0
  glowBeatReactive: boolean;
  starRiverEnabled: boolean;
  bokehOrbsEnabled: boolean;
  kineticWaveEnabled: boolean;
  frontierFlareEnabled: boolean;
  glitchIntensity: number; // 0..1.5
  glitchSlice: number; // 0..1.4
  glitchChroma: number; // 0..1.6
  glitchRate: number; // 0.45..2.2

  // Color & Typography
  colorMode: 'auto' | 'custom';
  customColor: string;
  highlightMode: 'auto' | 'custom';
  customHighlightColor: string;
  glowLinked: boolean;
  customGlowColor: string;
  fontKey: LyricFontKey;
  customFontName: string;
  fontWeight: number; // 400..800
  letterSpacing: number; // 0..10

  // Electron Transparent Desktop Lyrics
  desktopSize: number; // 0.7..1.6
  desktopOpacity: number; // 0.3..1.0
  desktopLines: DesktopLyricsLines;
  desktopAlign: DesktopLyricsAlign;
  desktopHighlightFollow: boolean;
  desktopCinemaFx: boolean;
}

export const DEFAULT_LYRICS_STUDIO_CONFIG: LyricsStudioConfig = {
  displayMode: 'triple',
  customLineCount: 5,
  translationMode: 'current',
  translationScale: 0.7,
  translationOpacity: 0.82,
  scale: 1.0,
  offsetY: 0,
  offsetZ: 0,
  contextSpread: 1.0,
  contextOpacity: 0.46,
  contextBlur: 1.0,
  curveAmount: 1.0,
  pauseHold: false,

  motionStyle: 'float',
  motionSoftness: 0.85,
  glowEnabled: true,
  glowStrength: 0.62,
  glowBeatReactive: true,
  starRiverEnabled: true,
  bokehOrbsEnabled: true,
  kineticWaveEnabled: true,
  frontierFlareEnabled: true,
  glitchIntensity: 1.0,
  glitchSlice: 0.8,
  glitchChroma: 0.95,
  glitchRate: 1.0,

  colorMode: 'auto',
  customColor: '#e8f1fb',
  highlightMode: 'auto',
  customHighlightColor: '#fff1c2',
  glowLinked: true,
  customGlowColor: '#f4b95a',
  fontKey: 'sans',
  customFontName: '',
  fontWeight: 600,
  letterSpacing: 3.6,

  desktopSize: 1.0,
  desktopOpacity: 0.94,
  desktopLines: 'dual',
  desktopAlign: 'center',
  desktopHighlightFollow: true,
  desktopCinemaFx: true,
};

export interface LyricsStudioPreset {
  id: string;
  nameZh: string;
  nameEn: string;
  patch: Partial<LyricsStudioConfig>;
}

export const LYRICS_STUDIO_PRESETS: LyricsStudioPreset[] = [
  {
    id: 'star-float',
    nameZh: '星河悬浮',
    nameEn: 'Starlight Float',
    patch: {
      displayMode: 'triple',
      translationMode: 'current',
      motionStyle: 'float',
      motionSoftness: 0.88,
      glowEnabled: true,
      glowStrength: 0.62,
      glowBeatReactive: true,
      starRiverEnabled: true,
      bokehOrbsEnabled: true,
      kineticWaveEnabled: true,
      frontierFlareEnabled: true,
      colorMode: 'auto',
      highlightMode: 'auto',
      glowLinked: true,
      fontKey: 'sans',
      fontWeight: 600,
      letterSpacing: 3.6,
      contextBlur: 1.0,
      curveAmount: 1.0,
    },
  },
  {
    id: 'radiant-shine',
    nameZh: '璀璨流光',
    nameEn: 'Radiant Shine',
    patch: {
      displayMode: 'dual',
      translationMode: 'current',
      motionStyle: 'shine',
      motionSoftness: 0.76,
      glowEnabled: true,
      glowStrength: 0.88,
      glowBeatReactive: true,
      starRiverEnabled: true,
      bokehOrbsEnabled: true,
      kineticWaveEnabled: true,
      frontierFlareEnabled: true,
      colorMode: 'custom',
      customColor: '#f4f8ff',
      highlightMode: 'custom',
      customHighlightColor: '#ffe79e',
      glowLinked: false,
      customGlowColor: '#ffb74d',
      fontKey: 'sans',
      fontWeight: 600,
      letterSpacing: 4.2,
      contextBlur: 0.85,
      curveAmount: 1.15,
    },
  },
  {
    id: 'liquid-glass',
    nameZh: '液态玻璃',
    nameEn: 'Liquid Glass',
    patch: {
      displayMode: 'triple',
      translationMode: 'current',
      motionStyle: 'glass',
      motionSoftness: 0.96,
      glowEnabled: true,
      glowStrength: 0.52,
      glowBeatReactive: false,
      starRiverEnabled: true,
      bokehOrbsEnabled: true,
      kineticWaveEnabled: true,
      frontierFlareEnabled: false,
      colorMode: 'custom',
      customColor: '#dceeff',
      highlightMode: 'custom',
      customHighlightColor: '#ffffff',
      glowLinked: false,
      customGlowColor: '#7dd3fc',
      fontKey: 'round',
      fontWeight: 500,
      letterSpacing: 3.2,
      contextBlur: 1.25,
      curveAmount: 0.9,
    },
  },
  {
    id: 'cyber-glitch',
    nameZh: '赛博故障',
    nameEn: 'Cyber Glitch',
    patch: {
      displayMode: 'single',
      translationMode: 'current',
      motionStyle: 'glitch',
      motionSoftness: 0.6,
      glowEnabled: true,
      glowStrength: 0.78,
      glowBeatReactive: true,
      starRiverEnabled: true,
      bokehOrbsEnabled: false,
      kineticWaveEnabled: false,
      frontierFlareEnabled: true,
      glitchIntensity: 1.15,
      glitchSlice: 0.92,
      glitchChroma: 1.2,
      glitchRate: 1.25,
      colorMode: 'custom',
      customColor: '#c8f8ff',
      highlightMode: 'custom',
      customHighlightColor: '#ff70e0',
      glowLinked: false,
      customGlowColor: '#38bdf8',
      fontKey: 'mono',
      fontWeight: 700,
      letterSpacing: 3.0,
      curveAmount: 0.4,
    },
  },
  {
    id: 'cinema-poetry',
    nameZh: '影院诗意',
    nameEn: 'Cinema Poetry',
    patch: {
      displayMode: 'cinema',
      translationMode: 'multi',
      motionStyle: 'smooth',
      motionSoftness: 1.05,
      glowEnabled: true,
      glowStrength: 0.44,
      glowBeatReactive: false,
      starRiverEnabled: true,
      bokehOrbsEnabled: true,
      kineticWaveEnabled: false,
      frontierFlareEnabled: false,
      colorMode: 'custom',
      customColor: '#f3ede2',
      highlightMode: 'custom',
      customHighlightColor: '#fff6d8',
      glowLinked: true,
      fontKey: 'song',
      fontWeight: 600,
      letterSpacing: 5.0,
      contextSpread: 1.12,
      contextBlur: 1.15,
      curveAmount: 1.1,
    },
  },
];

export const LYRIC_COLOR_SWATCHES: Array<{ color: string; nameZh: string; nameEn: string }> = [
  { color: '#ffffff', nameZh: '纯白星光', nameEn: 'Pure Starlight' },
  { color: '#fff1c2', nameZh: '暖香槟金', nameEn: 'Warm Champagne' },
  { color: '#f4b95a', nameZh: '黑胶琥珀', nameEn: 'Vinyl Amber' },
  { color: '#bae6fd', nameZh: '冰川晴蓝', nameEn: 'Glacier Cyan' },
  { color: '#7ee7d8', nameZh: '薄荷极光', nameEn: 'Mint Aurora' },
  { color: '#f9a8d4', nameZh: '樱花霓粉', nameEn: 'Sakura Rose' },
  { color: '#c4b5fd', nameZh: '暮光薰衣草', nameEn: 'Twilight Violet' },
  { color: '#fca5a5', nameZh: '日落珊瑚', nameEn: 'Sunset Coral' },
  { color: '#fde68a', nameZh: '蜂蜜柔光', nameEn: 'Honey Glow' },
  { color: '#d1fae5', nameZh: '竹林月白', nameEn: 'Bamboo Mist' },
];

export const LYRIC_FONT_OPTIONS: Array<{
  key: Exclude<LyricFontKey, 'custom'>;
  nameZh: string;
  nameEn: string;
  stack: string;
}> = [
  {
    key: 'sans',
    nameZh: '优雅无衬线',
    nameEn: 'Clean Sans',
    stack: '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Plus Jakarta Sans", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    key: 'hei',
    nameZh: '现代黑体',
    nameEn: 'Modern Hei',
    stack: '"Microsoft YaHei", "Noto Sans SC", "PingFang SC", SimHei, sans-serif',
  },
  {
    key: 'song',
    nameZh: '古典宋体',
    nameEn: 'Classic Song',
    stack: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, SimSun, Georgia, serif',
  },
  {
    key: 'bold-song',
    nameZh: '杂志粗宋',
    nameEn: 'Bold Serif',
    stack: '"STZhongsong", "Source Han Serif SC Heavy", "Noto Serif SC", Georgia, "Times New Roman", serif',
  },
  {
    key: 'kai',
    nameZh: '手写楷书',
    nameEn: 'Calligraphy Kai',
    stack: '"Kaiti SC", STKaiti, KaiTi, "Noto Serif SC", serif',
  },
  {
    key: 'editorial',
    nameZh: '电影衬线',
    nameEn: 'Editorial',
    stack: 'Georgia, "Playfair Display", "Times New Roman", "Songti SC", serif',
  },
  {
    key: 'round',
    nameZh: '圆润人文',
    nameEn: 'Soft Round',
    stack: '"YouYuan", "SF Pro Rounded", "Quicksand", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  {
    key: 'mono',
    nameZh: '复古等宽',
    nameEn: 'Retro Mono',
    stack: '"JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, "Microsoft YaHei", monospace',
  },
];

export const CUSTOM_LYRIC_FONT_FAMILY = 'VinylFMCustomLyricFont';

export function resolveLyricFontStack(fontKey: LyricFontKey, hasCustomFont = false): string {
  if (fontKey === 'custom' && hasCustomFont) {
    return `"${CUSTOM_LYRIC_FONT_FAMILY}", "PingFang SC", "Microsoft YaHei", sans-serif`;
  }
  const found = LYRIC_FONT_OPTIONS.find((f) => f.key === fontKey);
  return found ? found.stack : LYRIC_FONT_OPTIONS[0].stack;
}

const STUDIO_STORAGE_KEY = 'vinylfm-lyrics-studio-v1';
const TIMING_OFFSET_STORAGE_KEY = 'vinylfm-lyric-timing-offsets-v1';
const CUSTOM_LRC_STORAGE_KEY = 'vinylfm-custom-lrc-v1';
const MAX_TIMING_ENTRIES = 500;
const MAX_CUSTOM_LRC_ENTRIES = 80;

export function loadLyricsStudioConfig(): LyricsStudioConfig {
  try {
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LYRICS_STUDIO_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LyricsStudioConfig>;
    return { ...DEFAULT_LYRICS_STUDIO_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_LYRICS_STUDIO_CONFIG };
  }
}

export function saveLyricsStudioConfig(cfg: LyricsStudioConfig): void {
  try {
    localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

export function getSongLyricKey(album: AlbumRecord | null, track: TrackItem | null): string {
  if (!album && !track) return '';
  if (track?.neteaseId) return `ncm:${track.neteaseId}`;
  if (track?.qqSongMid) return `qq:${track.qqSongMid}`;
  if (track?.spotifyId) return `sp:${track.spotifyId}`;
  const title = (track?.title || album?.title || '').trim().toLowerCase();
  const artist = (track?.artist || album?.artist || '').trim().toLowerCase();
  return `${album?.id || 'song'}:${title}|${artist}`;
}

interface TimingEntry {
  offset: number;
  updatedAt: number;
}

export function getSongTimingOffset(songKey: string): number {
  if (!songKey) return 0;
  try {
    const raw = JSON.parse(localStorage.getItem(TIMING_OFFSET_STORAGE_KEY) || '{}') as Record<string, TimingEntry>;
    const v = Number(raw[songKey]?.offset ?? 0);
    return Number.isFinite(v) ? Math.max(-5, Math.min(5, Math.round(v * 10) / 10)) : 0;
  } catch {
    return 0;
  }
}

export function setSongTimingOffset(songKey: string, offsetSec: number): number {
  const clamped = Math.max(-5, Math.min(5, Math.round(offsetSec * 10) / 10));
  if (!songKey) return clamped;
  try {
    const raw = JSON.parse(localStorage.getItem(TIMING_OFFSET_STORAGE_KEY) || '{}') as Record<string, TimingEntry>;
    if (Math.abs(clamped) < 0.01) {
      delete raw[songKey];
    } else {
      raw[songKey] = { offset: clamped, updatedAt: Date.now() };
    }
    const entries = Object.entries(raw)
      .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      .slice(0, MAX_TIMING_ENTRIES);
    localStorage.setItem(TIMING_OFFSET_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore
  }
  return clamped;
}

interface CustomLrcEntry {
  rawLrc: string;
  updatedAt: number;
}

export function getSongCustomLrc(songKey: string): string | null {
  if (!songKey) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_LRC_STORAGE_KEY) || '{}') as Record<string, CustomLrcEntry>;
    return raw[songKey]?.rawLrc ?? null;
  } catch {
    return null;
  }
}

export function setSongCustomLrc(songKey: string, rawLrc: string | null): void {
  if (!songKey) return;
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_LRC_STORAGE_KEY) || '{}') as Record<string, CustomLrcEntry>;
    const cleaned = (rawLrc ?? '').trim();
    if (!cleaned) {
      delete raw[songKey];
    } else {
      raw[songKey] = { rawLrc: cleaned, updatedAt: Date.now() };
    }
    const entries = Object.entries(raw)
      .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      .slice(0, MAX_CUSTOM_LRC_ENTRIES);
    localStorage.setItem(CUSTOM_LRC_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore
  }
}

// IndexedDB persistence for user-uploaded custom .ttf/.otf/.woff2 lyric font
const FONT_DB_NAME = 'vinylfm-custom-fonts-db';
const FONT_STORE = 'fonts';
const FONT_KEY = 'primary-lyric-font';

export interface StoredCustomFont {
  name: string;
  dataUrl: string;
}

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FONT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(FONT_STORE)) {
        req.result.createObjectStore(FONT_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function registerCustomLyricFontFace(dataUrl: string): Promise<boolean> {
  if (!dataUrl || typeof FontFace !== 'function' || !document.fonts) return false;
  try {
    const face = new FontFace(CUSTOM_LYRIC_FONT_FAMILY, `url("${dataUrl}")`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return true;
  } catch {
    return false;
  }
}

export async function loadCustomLyricFontFromDb(): Promise<StoredCustomFont | null> {
  try {
    const db = await openFontDb();
    const record = await new Promise<StoredCustomFont | null>((resolve) => {
      const tx = db.transaction(FONT_STORE, 'readonly');
      const req = tx.objectStore(FONT_STORE).get(FONT_KEY);
      req.onsuccess = () => resolve((req.result as StoredCustomFont | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (record?.dataUrl) {
      await registerCustomLyricFontFace(record.dataUrl);
    }
    return record;
  } catch {
    return null;
  }
}

export async function saveCustomLyricFontToDb(name: string, dataUrl: string): Promise<boolean> {
  const ok = await registerCustomLyricFontFace(dataUrl);
  if (!ok) return false;
  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, 'readwrite');
      tx.objectStore(FONT_STORE).put({ name, dataUrl } satisfies StoredCustomFont, FONT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore IDB write error while still keeping session FontFace active
  }
  return true;
}

export async function clearCustomLyricFontFromDb(): Promise<void> {
  try {
    const db = await openFontDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(FONT_STORE, 'readwrite');
      tx.objectStore(FONT_STORE).delete(FONT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}
