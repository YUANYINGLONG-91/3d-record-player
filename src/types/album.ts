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

export interface TrackItem {
  number: number;
  title: string;
  duration: string;
  previewUrl?: string;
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
  source: 'curated' | 'uploaded' | 'online';
  notes?: string;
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
  source: 'itunes' | 'musicbrainz';
  previewUrl?: string;
}
