import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Languages,
  Maximize2,
  Minimize2,
  MonitorUp,
  Music2,
  Type,
  X,
} from 'lucide-react';
import type { AlbumRecord, LyricDisplayMode, LyricLine, TrackItem } from '../types/album';
import { findActiveLyricIndex } from '../audio/lyricsParser';
import { getActiveTrackAlbumLabel, getActiveTrackCoverUrl } from '../utils/albumHelpers';
import { useI18n } from '../i18n/I18nContext';

interface LyricsOverlayProps {
  mode: LyricDisplayMode;
  album: AlbumRecord | null;
  track: TrackItem | null;
  lyrics: LyricLine[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  inspectorOpen?: boolean;
  isDesktop?: boolean;
  desktopLyricsOpen?: boolean;
  onChangeMode: (next: LyricDisplayMode) => void;
  onSeekTime: (seconds: number) => void;
  onToggleDesktopLyrics?: () => void;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  mode,
  album,
  track,
  lyrics,
  currentTime,
  duration,
  isPlaying,
  inspectorOpen = false,
  isDesktop = false,
  desktopLyricsOpen = false,
  onChangeMode,
  onSeekTime,
  onToggleDesktopLyrics,
}) => {
  const { lang } = useI18n();
  const [showTrans, setShowTrans] = useState(true);
  const [fontSizeLevel, setFontSizeLevel] = useState<0 | 1 | 2>(1);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const userScrollUntilRef = useRef<number>(0);

  const activeIdx = useMemo(() => findActiveLyricIndex(lyrics, currentTime), [lyrics, currentTime]);

  const progressInLine = useMemo(() => {
    if (lyrics.length === 0 || activeIdx < 0) return 1;
    const curr = lyrics[activeIdx];
    const next = lyrics[activeIdx + 1];
    const lineStart = curr.time;
    const lineEnd = next ? next.time : Math.max(duration, lineStart + 4.5);
    const span = Math.max(0.4, lineEnd - lineStart);
    return Math.max(0, Math.min(1, (currentTime - lineStart) / span));
  }, [lyrics, activeIdx, currentTime, duration]);

  // Smooth auto-scroll active line to vertical center in Mode 2 Stage
  useEffect(() => {
    if (mode !== 'stage' || activeIdx < 0) return;
    if (Date.now() < userScrollUntilRef.current) return;
    const el = lineRefs.current[activeIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [mode, activeIdx]);

  if (mode === 'off' || !album) return null;

  const activeCover = getActiveTrackCoverUrl(album, track);
  const trackTitle = track?.title || album.title;
  const trackArtist = track?.artist || album.artist;
  const albumLabel = getActiveTrackAlbumLabel(album, track);
  const hasTranslation = lyrics.some((l) => Boolean(l.trans));

  // ---------- Mode 1: Cinema Subtitle Ribbon (Anchored cleanly above TurntableBar) ----------
  if (mode === 'subtitle') {
    if (lyrics.length === 0) return null;
    const curr = activeIdx >= 0 ? lyrics[activeIdx] : lyrics[0];
    const next = activeIdx >= 0 && activeIdx + 1 < lyrics.length ? lyrics[activeIdx + 1] : null;
    const fillPct = Math.max(8, Math.min(100, Math.round(progressInLine * 100)));

    return (
      <div
        className={`lyrics-ribbon-overlay ${inspectorOpen ? 'shifted-left' : ''}`}
        aria-live="polite"
        aria-label={`Synced lyrics for ${trackTitle}`}
      >
        <div className="lyrics-ribbon-card">
          <div className="lyrics-ribbon-lines">
            <div
              className="lyrics-ribbon-main"
              style={{ ['--line-fill' as string]: `${fillPct}%` }}
            >
              {curr.text}
            </div>
            {showTrans && curr.trans ? (
              <div className="lyrics-ribbon-sub">{curr.trans}</div>
            ) : next ? (
              <div className="lyrics-ribbon-sub muted">{next.text}</div>
            ) : null}
          </div>

          <div className="lyrics-ribbon-actions">
            <button
              type="button"
              className="ribbon-icon-btn"
              onClick={() => onChangeMode('stage')}
              title={lang === 'zh' ? '展开沉浸歌词舞台' : 'Open Lyric Stage'}
              aria-label="Open Lyric Stage"
            >
              <Maximize2 size={13} />
            </button>
            <button
              type="button"
              className="ribbon-icon-btn"
              onClick={() => onChangeMode('off')}
              title={lang === 'zh' ? '隐藏歌词' : 'Hide Lyrics'}
              aria-label="Hide Lyrics"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Mode 2: MineRadio / Apple Music Liquid-Glass Vinyl Lyric Stage ----------
  const accentColor = album.palette?.accent || '#e09f3e';
  const primaryColor = album.palette?.primary || '#1e1916';

  return (
    <div
      className="lyric-stage-backdrop"
      style={{
        ['--stage-accent' as string]: accentColor,
        ['--stage-primary' as string]: primaryColor,
      }}
      role="dialog"
      aria-label={lang === 'zh' ? '沉浸黑胶歌词舞台' : 'Vinyl Lyric Stage'}
    >
      {/* Subtle cover-tinted ambient aura */}
      <div
        className="lyric-stage-aura"
        style={{
          backgroundImage: activeCover ? `url(${activeCover})` : undefined,
        }}
      />

      {/* Top Stage Controls */}
      <div className="lyric-stage-topbar">
        <div className="stage-pill-info">
          <Music2 size={14} />
          <span>{lang === 'zh' ? '黑胶沉浸歌词舞台' : 'VINYL LYRIC STAGE'}</span>
        </div>

        <div className="stage-controls">
          {hasTranslation && (
            <button
              type="button"
              className={`stage-ctrl-btn ${showTrans ? 'active' : ''}`}
              onClick={() => setShowTrans((v) => !v)}
              title={lang === 'zh' ? '切换双语译文' : 'Toggle Translation'}
            >
              <Languages size={14} />
              <span>{lang === 'zh' ? '译文' : 'Trans'}</span>
            </button>
          )}

          <button
            type="button"
            className="stage-ctrl-btn"
            onClick={() => setFontSizeLevel((lv) => ((lv + 1) % 3) as 0 | 1 | 2)}
            title={lang === 'zh' ? '切换歌词字号' : 'Cycle Lyric Size'}
          >
            <Type size={14} />
            <span>{fontSizeLevel === 0 ? 'S' : fontSizeLevel === 1 ? 'M' : 'L'}</span>
          </button>

          {isDesktop && onToggleDesktopLyrics && (
            <button
              type="button"
              className={`stage-ctrl-btn ${desktopLyricsOpen ? 'active' : ''}`}
              onClick={onToggleDesktopLyrics}
              title={lang === 'zh' ? '桌面透明悬浮歌词' : 'Floating Desktop Lyrics'}
            >
              <MonitorUp size={14} />
              <span>{lang === 'zh' ? '桌面歌词' : 'Desktop'}</span>
            </button>
          )}

          <button
            type="button"
            className="stage-ctrl-btn"
            onClick={() => onChangeMode('subtitle')}
            title={lang === 'zh' ? '切换为底部字幕条' : 'Switch to Subtitle Ribbon'}
          >
            <Minimize2 size={14} />
            <span>{lang === 'zh' ? '返回 3D 空间' : '3D Room'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Stage: Left Spinning Vinyl + Real Track Cover | Right Depth-of-Field Synced Lyrics */}
      <div className="lyric-stage-body">
        <div className="lyric-stage-left">
          <div className="stage-vinyl-showcase">
            <div className={`stage-vinyl-disc ${isPlaying ? 'spinning' : ''}`}>
              <div className="stage-vinyl-grooves" />
              <div
                className="stage-vinyl-label"
                style={{
                  backgroundImage: activeCover ? `url(${activeCover})` : undefined,
                }}
              >
                <span className="stage-vinyl-spindle" />
              </div>
            </div>

            <div className="stage-cover-sleeve">
              {activeCover ? (
                <img src={activeCover} alt={trackTitle} />
              ) : (
                <div className="stage-cover-fallback">
                  <Music2 size={46} />
                </div>
              )}
            </div>
          </div>

          <div className="stage-track-meta">
            <h2 title={trackTitle}>{trackTitle}</h2>
            <p className="stage-track-artist">{trackArtist}</p>
            <span className="stage-track-album">{albumLabel}</span>
            {isPlaying && (
              <div className="stage-wave-bars" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            )}
          </div>
        </div>

        <div
          ref={listRef}
          className={`lyric-stage-right font-lv-${fontSizeLevel}`}
          onWheel={() => {
            userScrollUntilRef.current = Date.now() + 4000;
          }}
          onTouchStart={() => {
            userScrollUntilRef.current = Date.now() + 4000;
          }}
        >
          {lyrics.length === 0 ? (
            <div className="stage-no-lyrics">
              <Music2 size={32} />
              <h3>{lang === 'zh' ? '纯音乐 / 暂无同步歌词' : 'Instrumental / No Synced Lyrics'}</h3>
              <p>
                {lang === 'zh'
                  ? '尽情享受黑胶唱盘与窗外实景氛围，或拖入含同名 .lrc 文件的本地专辑文件夹。'
                  : 'Enjoy the vinyl groove and window view, or drop a local album folder with matching .lrc files.'}
              </p>
            </div>
          ) : (
            <div className="stage-lyric-scroll-inner">
              {lyrics.map((line, i) => {
                const dist = activeIdx >= 0 ? Math.abs(i - activeIdx) : i;
                const isActive = i === activeIdx;
                const isPast = activeIdx >= 0 && i < activeIdx;
                const blurPx = isActive ? 0 : Math.min(2.6, Math.max(0, (dist - 1) * 0.65));
                const opacity = isActive ? 1 : Math.max(0.2, 0.64 - dist * 0.085);
                const fillPct = isActive ? Math.max(8, Math.min(100, Math.round(progressInLine * 100))) : 100;

                return (
                  <button
                    key={`${i}-${line.time}`}
                    ref={(el) => {
                      lineRefs.current[i] = el;
                    }}
                    type="button"
                    className={`stage-lyric-row ${isActive ? 'active' : ''} ${isPast ? 'past' : ''}`}
                    style={{
                      opacity,
                      filter: blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : 'none',
                      ['--line-fill' as string]: `${fillPct}%`,
                    }}
                    onClick={() => {
                      userScrollUntilRef.current = 0;
                      onSeekTime(line.time);
                    }}
                  >
                    <span className="stage-lyric-text">{line.text}</span>
                    {showTrans && line.trans && (
                      <span className="stage-lyric-trans">{line.trans}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
