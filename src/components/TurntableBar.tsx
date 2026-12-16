import React from 'react';
import {
  Disc3,
  Loader2,
  MessageSquareQuote,
  MonitorUp,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { AlbumRecord, PlaybackMode } from '../types/album';
import type { StreamSourceKind } from '../audio/VinylAudioEngine';
import type { SpatialLyricDensity } from '../three/SpatialFloatingLyrics3D';
import { getActiveTrackAlbumLabel, getActiveTrackCoverUrl } from '../utils/albumHelpers';
import { useI18n, type TranslationKey } from '../i18n/I18nContext';

interface TurntableBarProps {
  album: AlbumRecord | null;
  trackIndex: number;
  isPlaying: boolean;
  loading: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  streamSource: StreamSourceKind;
  spatialLyricDensity: SpatialLyricDensity;
  lyricsStudioOpen: boolean;
  cinemaStageEnabled: boolean;
  isDesktop?: boolean;
  desktopLyricsOpen?: boolean;
  playbackMode: PlaybackMode;
  statusNotice?: string;
  volume: number;
  crackleEnabled: boolean;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onCyclePlaybackMode: () => void;
  onToggleLyricsStudio: () => void;
  onCycleSpatialLyricDensity: () => void;
  onToggleCinemaStage: () => void;
  onToggleDesktopLyrics?: () => void;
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

const SOURCE_KEYS: Record<StreamSourceKind, TranslationKey> = {
  netease: 'srcNetease',
  qqmusic: 'srcQqmusic',
  spotify: 'srcSpotify',
  local: 'srcLocal',
  preview: 'srcPreview',
  synth: 'srcSynth',
};

const MODE_KEYS: Record<PlaybackMode, TranslationKey> = {
  sequential: 'modeSequential',
  'repeat-all': 'modeRepeatAll',
  'repeat-one': 'modeRepeatOne',
  shuffle: 'modeShuffle',
};

export const TurntableBar: React.FC<TurntableBarProps> = ({
  album,
  trackIndex,
  isPlaying,
  loading,
  progress,
  currentTime,
  duration,
  streamSource,
  spatialLyricDensity,
  lyricsStudioOpen,
  cinemaStageEnabled,
  isDesktop = false,
  desktopLyricsOpen = false,
  playbackMode,
  statusNotice,
  volume,
  crackleEnabled,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onCyclePlaybackMode,
  onToggleLyricsStudio,
  onCycleSpatialLyricDensity,
  onToggleCinemaStage,
  onToggleDesktopLyrics,
  onSeek,
  onChangeVolume,
  onToggleCrackle,
  onFocusTurntable,
}) => {
  const { t, lang } = useI18n();

  if (!album) {
    return (
      <div className="turntable-bar idle">
        <Disc3 size={18} className="muted-icon" />
        <span>{t('turntableIdleHint')}</span>
        <button type="button" className="btn-ghost small" onClick={onFocusTurntable}>
          {t('focusTurntable')}
        </button>
      </div>
    );
  }

  const track = album.tracks[trackIndex] ?? album.tracks[0];
  const displayArtist = track?.artist || album.artist;
  const activeCover = getActiveTrackCoverUrl(album, track);
  const albumLabel = getActiveTrackAlbumLabel(album, track);

  const lyricBtnLabel =
    spatialLyricDensity === 'off'
      ? lang === 'zh'
        ? '词:关'
        : 'Lyrics Off'
      : lang === 'zh'
        ? '歌词工坊'
        : 'Lyrics FX';

  return (
    <div className="turntable-bar active">
      <button type="button" className="now-playing-cover" onClick={onFocusTurntable} title={t('focusTurntable')}>
        <img src={activeCover} alt={track?.title || album.title} />
        <span className={`mini-disc-spin ${isPlaying ? 'spinning' : ''}`} />
      </button>

      <div className="now-playing-text">
        <div className="np-title" title={track?.title || album.title}>
          <span className="np-title-label">{track?.title || album.title}</span>
          {isPlaying && (
            <span className="eq-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <div className="np-sub" title={statusNotice || `${displayArtist} · ${albumLabel}`}>
          {displayArtist} · {albumLabel}
          <em className={`synth-pill src-${streamSource}`}>{t(SOURCE_KEYS[streamSource])}</em>
        </div>
      </div>

      <div className="transport-controls">
        <button
          type="button"
          className={`icon-btn mode-btn ${playbackMode !== 'sequential' ? 'active-mode' : ''}`}
          onClick={onCyclePlaybackMode}
          title={t(MODE_KEYS[playbackMode])}
          aria-label={t(MODE_KEYS[playbackMode])}
        >
          {playbackMode === 'shuffle' ? (
            <Shuffle size={14} />
          ) : playbackMode === 'repeat-one' ? (
            <Repeat1 size={14} />
          ) : (
            <Repeat size={14} />
          )}
        </button>

        <button type="button" className="icon-btn" onClick={onPrevTrack} aria-label="Previous Track">
          <SkipBack size={15} />
        </button>

        <button
          type="button"
          className={`play-circle-btn ${isPlaying ? 'playing' : ''}`}
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          disabled={loading}
        >
          {loading ? <Loader2 size={16} className="spin" /> : isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>

        <button type="button" className="icon-btn" onClick={onNextTrack} aria-label="Next Track">
          <SkipForward size={15} />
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
          className={`crackle-toggle ${cinemaStageEnabled ? 'on' : ''}`}
          onClick={onToggleCinemaStage}
          title={
            lang === 'zh'
              ? '一键切换：播放态巨幅旋转黑胶舞台 ↔ 经典实拍窗景模式'
              : 'Toggle: Playing 3D Vinyl Stage <-> Window Room Mode'
          }
        >
          <Sparkles size={13} />
          <span>{cinemaStageEnabled ? (lang === 'zh' ? '黑胶舞台' : 'Stage') : lang === 'zh' ? '窗景室' : 'Window'}</span>
        </button>

        <button
          type="button"
          className={`crackle-toggle lyrics-studio-trigger ${spatialLyricDensity !== 'off' || lyricsStudioOpen ? 'on' : ''}`}
          onClick={onToggleLyricsStudio}
          onContextMenu={(e) => {
            e.preventDefault();
            onCycleSpatialLyricDensity();
          }}
          title={
            lang === 'zh'
              ? '左键打开「歌词工坊」（动效 / 字体 / 色彩 / 校准 / 桌面歌词）· 右键快捷切换行数'
              : 'Click to open Lyrics Studio (Motion / Fonts / Colors / Timing / Desktop) · Right-click to cycle lines'
          }
        >
          <MessageSquareQuote size={13} />
          <span>{lyricBtnLabel}</span>
        </button>

        {isDesktop && onToggleDesktopLyrics && (
          <button
            type="button"
            className={`crackle-toggle ${desktopLyricsOpen ? 'on' : ''}`}
            onClick={onToggleDesktopLyrics}
            title={lang === 'zh' ? '桌面透明置顶悬浮歌词' : 'Desktop Floating Lyrics'}
          >
            <MonitorUp size={13} />
          </button>
        )}

        <button
          type="button"
          className={`crackle-toggle ${crackleEnabled ? 'on' : ''}`}
          onClick={onToggleCrackle}
          title={t('crackle')}
        >
          <Radio size={13} />
          <span>{t('crackle')}</span>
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
