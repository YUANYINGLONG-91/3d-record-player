import React from 'react';
import {
  Disc3,
  Edit3,
  FlipHorizontal2,
  Loader2,
  Play,
  RotateCw,
  SlidersHorizontal,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { AlbumRecord, TrackItem } from '../types/album';
import { useI18n, type TranslationKey } from '../i18n/I18nContext';

interface AlbumInspectorDrawerProps {
  album: AlbumRecord | null;
  vinylPull: number;
  isFlipped: boolean;
  isSpinning: boolean;
  hydrating?: boolean;
  playingAlbumId: string | null;
  playingTrackIndex: number;
  isPlaying: boolean;
  onChangeVinylPull: (value: number) => void;
  onToggleFlip: () => void;
  onToggleSpin: () => void;
  onTogglePin: (albumId: string) => void;
  onPlayAlbum: (album: AlbumRecord, trackIndex?: number) => void;
  onEditAlbum: (album: AlbumRecord) => void;
  onDeleteAlbum: (albumId: string) => void;
  onReturnToShelf: () => void;
}

const FINISH_KEYS: Record<AlbumRecord['vinylFinish'], TranslationKey> = {
  'black-180g': 'finishBlack',
  'ruby-red': 'finishRuby',
  'cobalt-blue': 'finishCobalt',
  'amber-gold': 'finishAmber',
  'mint-cream': 'finishMint',
  'frosted-clear': 'finishClear',
};

export const AlbumInspectorDrawer: React.FC<AlbumInspectorDrawerProps> = ({
  album,
  vinylPull,
  isFlipped,
  isSpinning,
  hydrating = false,
  playingAlbumId,
  playingTrackIndex,
  isPlaying,
  onChangeVinylPull,
  onToggleFlip,
  onToggleSpin,
  onTogglePin,
  onPlayAlbum,
  onEditAlbum,
  onDeleteAlbum,
  onReturnToShelf,
}) => {
  const { t, lang } = useI18n();
  if (!album) return null;

  const isThisPlaying = playingAlbumId === album.id && isPlaying;
  const totalCount = Math.max(album.trackCount || 0, album.tracks.length);

  return (
    <aside
      className="inspector-drawer"
      aria-label="Album 3D Inspector"
      onContextMenu={(e) => {
        e.preventDefault();
        onReturnToShelf();
      }}
    >
      <div className="inspector-header">
        <span className="eyebrow">
          {t('inspectorEyebrow')} · {album.catalogNo}
        </span>
        <button type="button" className="btn-ghost small" onClick={onReturnToShelf}>
          <Undo2 size={14} />
          {t('returnToShelf')}
        </button>
      </div>

      <div className="inspector-hero">
        <img src={album.coverUrl} alt={album.title} className="inspector-thumb" />
        <div className="inspector-meta">
          <h3>{album.title}</h3>
          <p className="artist-name">{album.artist}</p>
          <div className="meta-badges">
            <span>{album.year}</span>
            <span>{album.genre}</span>
            <span>{t(FINISH_KEYS[album.vinylFinish])}</span>
          </div>
        </div>
      </div>

      <div className="inspector-3d-controls">
        <div className="slider-row">
          <div className="slider-label">
            <SlidersHorizontal size={13} />
            <span>{t('slideVinylDisc')}</span>
            <strong>{Math.round(vinylPull * 100)}%</strong>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={vinylPull}
            onChange={(e) => onChangeVinylPull(Number(e.target.value))}
          />
        </div>

        <div className="control-btn-row">
          <button
            type="button"
            className={`btn-secondary small ${isFlipped ? 'active-chip' : ''}`}
            onClick={onToggleFlip}
          >
            <FlipHorizontal2 size={14} />
            {isFlipped ? t('showFront') : t('flipBack')}
          </button>

          <button
            type="button"
            className={`btn-secondary small ${isSpinning ? 'active-chip' : ''}`}
            onClick={onToggleSpin}
          >
            <RotateCw size={14} className={isSpinning ? 'spin-slow' : ''} />
            {isSpinning ? t('stopSpin') : t('spinDisc')}
          </button>

          <button
            type="button"
            className={`btn-secondary small ${album.pinned ? 'active-chip' : ''}`}
            onClick={() => onTogglePin(album.id)}
            title={lang === 'zh' ? '置顶到顶部 3 英雄展台' : 'Pin to Top 3 Hero Ledge'}
          >
            <Star size={14} fill={album.pinned ? 'currentColor' : 'none'} />
            {album.pinned ? (lang === 'zh' ? '已置顶' : 'Pinned') : lang === 'zh' ? '置顶' : 'Pin'}
          </button>
        </div>

        <button
          type="button"
          className="btn-primary full-width"
          onClick={() => onPlayAlbum(album, 0)}
        >
          <Play size={15} />
          {isThisPlaying ? t('playingOnTurntable') : t('playOnTurntable')}
        </button>
      </div>

      {album.notes && <div className="inspector-notes">{album.notes}</div>}

      <div className="tracklist-section">
        <div className="section-label">
          <Disc3 size={13} />
          <span>
            {t('tracklist')} ({totalCount})
          </span>
          {hydrating ? (
            <small className="hydrating-pill">
              <Loader2 size={11} className="spin" /> {lang === 'zh' ? '加载曲目与封面...' : 'Loading tracks...'}
            </small>
          ) : (
            <small>{t('clickToDropNeedle')}</small>
          )}
        </div>
        <div className="tracklist-scroll">
          {album.tracks.map((track: TrackItem, idx: number) => {
            const active = playingAlbumId === album.id && playingTrackIndex === idx;
            return (
              <button
                type="button"
                key={`${album.id}-t-${track.number}-${idx}`}
                className={`track-row ${active ? 'active' : ''}`}
                onClick={() => onPlayAlbum(album, idx)}
              >
                {track.coverUrl ? (
                  <img src={track.coverUrl} alt="" className="track-mini-cover" loading="lazy" />
                ) : (
                  <span className="track-num">{String(track.number).padStart(2, '0')}</span>
                )}
                <span className="track-title">
                  {track.title}
                  {track.artist ? ` — ${track.artist}` : ''}
                </span>
                <span className="track-dur">{track.duration}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="inspector-footer">
        <button type="button" className="btn-secondary small" onClick={() => onEditAlbum(album)}>
          <Edit3 size={13} /> {t('editCoverWax')}
        </button>
        <button
          type="button"
          className="btn-danger small"
          onClick={() => onDeleteAlbum(album.id)}
        >
          <Trash2 size={13} /> {t('remove')}
        </button>
      </div>
    </aside>
  );
};
