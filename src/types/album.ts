export type VinylFinish =
  | 'black-180g'
  | 'ruby-red'
  | 'cobalt-blue'
  | 'amber-gold'
  | 'mint-cream'
  | 'frosted-clear';

export type JacketFinish = 'matte-linen' | 'semi-gloss' | 'kraft-board';

export type ShelfMaterialTheme = 'walnut-brass' | 'obsidian-steel' | 'birch-silver';

export type ShelfLayoutMode = 'collector-rack' | 'front-gallery' | 'turntable-stage';

export type RoomAmbianceMode =
  | 'tokyo-rain'
  | 'malibu-sunset'
  | 'nordic-cabin'
  | 'kyoto-sunny'
  | 'neon-bar'
  | 'custom';

export type StageEnvironmentMode = 'dreamworld' | 'obsidian';

export interface CustomWindowBackground {
  url: string;
  mediaType: 'image' | 'video';
  fileName: string;
  rainOverlay: boolean;
  tintHex?: string;
}

export interface AmbientMixerLevels {
  crackle: number; // 0..1
  rain: number; // 0..1
  fireplace: number; // 0..1
  ocean: number; // 0..1
}

export type PlaybackMode = 'sequential' | 'repeat-all' | 'repeat-one' | 'shuffle';

export type NeteaseQualityLevel = 'standard' | 'higher' | 'exhigh' | 'lossless' | 'hires';

export type MusicPlatformId = 'netease' | 'qqmusic' | 'spotify';

export type LyricDisplayMode = 'off' | 'subtitle' | 'stage';

export interface DesktopLyricPayload {
  trackTitle: string;
  artist: string;
  line: string;
  trans?: string;
  nextLine?: string;
  isPlaying: boolean;
  progressInLine: number; // 0..1
  energy?: number; // 0..1 audio beat energy
  // MineRadio-inspired Desktop Lyrics Live Styling & Controls
  fontFamily?: string;
  customFontDataUrl?: string | null;
  fontWeight?: number;
  letterSpacing?: number;
  primaryColor?: string;
  highlightColor?: string;
  glowColor?: string;
  sizeScale?: number; // 0.7..1.6
  opacity?: number; // 0.3..1.0
  linesMode?: 'single' | 'dual';
  align?: 'center' | 'left' | 'right';
  highlightFollow?: boolean;
  cinemaFx?: boolean;
}

export interface TrackItem {
  number: number;
  title: string;
  artist?: string;
  albumName?: string;
  coverUrl?: string;
  duration: string;
  durationMs?: number;
  previewUrl?: string;
  audioUrl?: string;
  lrcText?: string;
  neteaseId?: number;
  qqSongMid?: string;
  spotifyId?: string;
}

export interface AlbumPalette {
  primary: string;
  secondary: string;
  accent: string;
  textOnPrimary: string;
}

export interface AlbumRecord {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  label: string;
  catalogNo: string;
  coverUrl: string;
  backCoverUrl?: string;
  vinylFinish: VinylFinish;
  jacketFinish: JacketFinish;
  palette: AlbumPalette;
  tracks: TrackItem[];
  audioUrl?: string;
  source:
    | 'curated'
    | 'uploaded'
    | 'online'
    | 'netease-album'
    | 'netease-playlist'
    | 'qq-album'
    | 'qq-playlist'
    | 'spotify-album'
    | 'spotify-playlist';
  neteaseId?: number;
  neteaseType?: 'album' | 'playlist';
  qqId?: string;
  spotifyId?: string;
  notes?: string;
  pinned?: boolean;
  sortOrder?: number;
  trackCount?: number;
  tracksLoaded?: boolean;
  createdAt: number;
}

export interface OnlineAlbumResult {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  coverUrl: string;
  coverThumbUrl: string;
  trackCount?: number;
  source: 'itunes' | 'musicbrainz' | 'netease-album' | 'netease-playlist' | 'qq-album' | 'spotify-album';
  previewUrl?: string;
}

export interface OnlineSongResult {
  id: string;
  title: string;
  artist: string;
  albumName: string;
  albumId: string;
  year: string;
  genre: string;
  coverUrl: string;
  duration: string;
  durationMs?: number;
  previewUrl?: string;
  neteaseId?: number;
  qqSongMid?: string;
  spotifyId?: string;
  source: 'itunes' | 'netease' | 'qqmusic' | 'spotify';
}

export interface NeteaseUserProfile {
  userId: number;
  nickname: string;
  avatarUrl: string;
  vipType: number;
}

export interface QQUserProfile {
  uin: string;
  nickname: string;
  avatarUrl: string;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  avatarUrl: string;
  product: string; // 'premium' | 'free'
}

export interface LyricLine {
  time: number; // seconds
  text: string;
  trans?: string;
}

export interface AuralisDesktopBridge {
  isDesktop: boolean;
  apiBase: string;
  openQqLoginWindow: () => Promise<{ cookie: string; profile?: QQUserProfile } | null>;
  openSpotifyAuth: (authUrl: string) => Promise<{ code?: string; error?: string }>;
  onMediaAction?: (cb: (action: 'toggle-play' | 'next' | 'prev') => void) => () => void;
  toggleDesktopLyrics?: () => Promise<boolean>;
  updateDesktopLyrics?: (payload: DesktopLyricPayload) => void;
  resetDesktopLyricsPosition?: () => void;
  setDesktopLyricsLock?: (locked: boolean) => void;
  onDesktopLyricsState?: (cb: (open: boolean) => void) => () => void;
  onDesktopLyricsLockState?: (cb: (locked: boolean) => void) => () => void;
  windowMinimize: () => void;
  windowMaximize: () => void;
  windowClose: () => void;
}

declare global {
  interface Window {
    auralisDesktop?: AuralisDesktopBridge;
  }
}
