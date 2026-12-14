import React from 'react';
import type { LyricLine } from '../types/album';
import { findActiveLyricIndex } from '../audio/lyricsParser';

interface LyricsOverlayProps {
  visible: boolean;
  lyrics: LyricLine[];
  currentTime: number;
  trackTitle?: string;
  inspectorOpen?: boolean;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  visible,
  lyrics,
  currentTime,
  trackTitle,
  inspectorOpen = false,
}) => {
  if (!visible || lyrics.length === 0) return null;

  const idx = findActiveLyricIndex(lyrics, currentTime);
  const prev = idx > 0 ? lyrics[idx - 1] : null;
  const curr = idx >= 0 ? lyrics[idx] : lyrics[0];
  const next = idx >= 0 && idx + 1 < lyrics.length ? lyrics[idx + 1] : null;

  return (
    <div
      className={`lyrics-stage-overlay ${inspectorOpen ? 'shifted-left' : ''}`}
      aria-live="polite"
      aria-label={`Synced lyrics for ${trackTitle || 'current track'}`}
    >
      {prev && <div className="lyric-line muted">{prev.text}</div>}
      <div className="lyric-line active">
        <span>{curr.text}</span>
        {curr.trans && <small className="lyric-trans">{curr.trans}</small>}
      </div>
      {next && <div className="lyric-line muted">{next.text}</div>}
    </div>
  );
};
