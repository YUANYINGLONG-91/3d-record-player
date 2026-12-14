import React from 'react';
import {
  Disc3,
  Edit3,
  FlipHorizontal2,
  Play,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { AlbumRecord, TrackItem } from '../types/album';

interface AlbumInspectorDrawerProps {
  album: AlbumRecord | null;
  vinylPull: number;
  isFlipped: boolean;
  isSpinning: boolean;
  playingAlbumId: string | null;
  playingTrackIndex: number;
  isPlaying: boolean;
  onChangeVinylPull: (value: number) => void;
  onToggleFlip: () => void;
  onToggleSpin: () => void;
  onPlayAlbum: (album: AlbumRecord, trackIndex?: number) => void;
  onEditAlbum: (album: AlbumRecord) => void;
  onDeleteAlbum: (albumId: string) => void;
  onReturnToShelf: () => void;
}

const FINISH_NAMES: Record<AlbumRecord['vinylFinish'], string> = {
  'black-180g': '180g Classic Black',
  'ruby-red': 'Translucent Ruby Red',
  'cobalt-blue': 'Deep Cobalt Blue',
  'amber-gold': 'Amber Gold',
  'mint-cream': 'Mint Cream',
  'frosted-clear': 'Frosted Clear',
};

export const AlbumInspectorDrawer: React.FC<AlbumInspectorDrawerProps> = ({
  album,
  vinylPull,
  isFlipped,
  isSpinning,
  playingAlbumId,
  playingTrackIndex,
  isPlaying,
  onChangeVinylPull,
  onToggleFlip,
  onToggleSpin,
  onPlayAlbum,
  onEditAlbum,
  onDeleteAlbum,
  onReturnToShelf,
}) => {
  if (!album) return null;

  const isThisPlaying = playingAlbumId === album.id && isPlaying;

  return (
    <aside className="inspector-drawer" aria-label="Album 3D Inspector">
      <div className="inspector-header">
        <span className="eyebrow">3D INSPECTOR · {album.catalogNo}</span>
        <button type="button" className="btn-ghost small" onClick={onReturnToShelf}>
          <Undo2 size={14} />
          Return (Esc)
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
            <span>{FINISH_NAMES[album.vinylFinish]}</span>
          </div>
        </div>
      </div>

      <div className="inspector-3d-controls">
        <div className="slider-row">
          <div className="slider-label">
            <SlidersHorizontal size={13} />
            <span>Slide Vinyl Disc</span>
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
            {isFlipped ? 'Show Front' : 'Flip Back'}
          </button>

          <button
            type="button"
            className={`btn-secondary small ${isSpinning ? 'active-chip' : ''}`}
            onClick={onToggleSpin}
          >
            <RotateCw size={14} className={isSpinning ? 'spin-slow' : ''} />
            {isSpinning ? 'Stop Spin' : 'Spin Disc'}
          </button>
        </div>

        <button
          type="button"
          className="btn-primary full-width"
          onClick={() => onPlayAlbum(album, 0)}
        >
          <Play size={15} />
          {isThisPlaying ? 'Playing on Turntable — Restart' : 'Play on Direct-Drive Turntable'}
        </button>
      </div>

      {album.notes && <div className="inspector-notes">{album.notes}</div>}

      <div className="tracklist-section">
        <div className="section-label">
          <Disc3 size={13} />
          <span>Tracklist ({album.tracks.length})</span>
          <small>Click any track to drop needle</small>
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
                <span className="track-num">{String(track.number).padStart(2, '0')}</span>
                <span className="track-title">{track.title}</span>
                <span className="track-dur">{track.duration}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="inspector-footer">
        <button type="button" className="btn-secondary small" onClick={() => onEditAlbum(album)}>
          <Edit3 size={13} /> Edit Cover / Wax
        </button>
        <button
          type="button"
          className="btn-danger small"
          onClick={() => onDeleteAlbum(album.id)}
        >
          <Trash2 size={13} /> Remove
        </button>
      </div>
    </aside>
  );
};
