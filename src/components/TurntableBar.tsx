import React from 'react';
import { Disc3, Pause, Play, Radio, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import type { AlbumRecord } from '../types/album';

interface TurntableBarProps {
  album: AlbumRecord | null;
  trackIndex: number;
  isPlaying: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  isSynthesized: boolean;
  volume: number;
  crackleEnabled: boolean;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeek: (progress: number) => void;
  onChangeVolume: (v: number) => void;
  onToggleCrackle: () => void;
  onFocusTurntable: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export const TurntableBar: React.FC<TurntableBarProps> = ({
  album,
  trackIndex,
  isPlaying,
  progress,
  currentTime,
  duration,
  isSynthesized,
  volume,
  crackleEnabled,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeek,
  onChangeVolume,
  onToggleCrackle,
  onFocusTurntable,
}) => {
  if (!album) {
    return (
      <div className="turntable-bar idle">
        <Disc3 size={18} className="muted-icon" />
        <span>Double-click any record or click the 3D turntable to drop the needle</span>
        <button type="button" className="btn-ghost small" onClick={onFocusTurntable}>
          Focus Turntable
        </button>
      </div>
    );
  }

  const track = album.tracks[trackIndex] ?? album.tracks[0];

  return (
    <div className="turntable-bar active">
      <button type="button" className="now-playing-cover" onClick={onFocusTurntable} title="Focus Turntable Camera">
        <img src={album.coverUrl} alt={album.title} />
        <span className={`mini-disc-spin ${isPlaying ? 'spinning' : ''}`} />
      </button>

      <div className="now-playing-text">
        <div className="np-title">{track?.title || album.title}</div>
        <div className="np-sub">
          {album.artist} · {album.title}
          {isSynthesized && <em className="synth-pill">Analog Synth Preview</em>}
        </div>
      </div>

      <div className="transport-controls">
        <button type="button" className="icon-btn" onClick={onPrevTrack} aria-label="Previous Track">
          <SkipBack size={16} />
        </button>
        <button type="button" className="play-circle-btn" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button type="button" className="icon-btn" onClick={onNextTrack} aria-label="Next Track">
          <SkipForward size={16} />
        </button>
      </div>

      <div className="progress-wrap">
        <span className="time-code">{fmtTime(currentTime)}</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.002}
          value={progress}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Playback Progress"
        />
        <span className="time-code">{fmtTime(duration)}</span>
      </div>

      <div className="bar-extras">
        <button
          type="button"
          className={`crackle-toggle ${crackleEnabled ? 'on' : ''}`}
          onClick={onToggleCrackle}
          title="Toggle authentic vinyl surface crackle"
        >
          <Radio size={13} />
          <span>Crackle</span>
        </button>

        <div className="volume-box">
          <Volume2 size={14} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  );
};
