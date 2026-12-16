import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Clock,
  FileText,
  Lock,
  MonitorUp,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  LYRICS_STUDIO_PRESETS,
  LYRIC_COLOR_SWATCHES,
  LYRIC_FONT_OPTIONS,
  type DesktopLyricsAlign,
  type LyricMotionStyle,
  type LyricsStudioConfig,
  type LyricTranslationMode,
  type SpatialDisplayMode,
} from '../types/lyricsStudio';
import { useI18n } from '../i18n/I18nContext';

type StudioTab = 'display' | 'motion' | 'style' | 'timing';

interface LyricsStudioPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  config: LyricsStudioConfig;
  onUpdateConfig: (patch: Partial<LyricsStudioConfig>) => void;
  onResetConfig: () => void;
  // Custom Font
  hasCustomFont: boolean;
  onUploadCustomFont: (file: File) => void;
  onClearCustomFont: () => void;
  // Timing & Custom LRC for current track
  currentTrackLabel: string;
  hasActiveTrack: boolean;
  timingOffset: number;
  onChangeTimingOffset: (nextOffset: number) => void;
  hasCustomLrc: boolean;
  customLrcText: string;
  onSaveCustomLrc: (rawLrc: string) => void;
  onClearCustomLrc: () => void;
  // Desktop Lyrics
  isDesktop: boolean;
  desktopLyricsOpen: boolean;
  desktopLyricsLocked: boolean;
  onToggleDesktopLyrics?: () => void;
  onToggleDesktopLock?: () => void;
  onResetDesktopPosition?: () => void;
}

const DISPLAY_MODES: Array<{ id: SpatialDisplayMode; zh: string; en: string }> = [
  { id: 'single', zh: '单行', en: '1-Line' },
  { id: 'dual', zh: '双行', en: '2-Line' },
  { id: 'triple', zh: '三行', en: '3-Line' },
  { id: 'cinema', zh: '五行', en: '5-Line' },
  { id: 'custom', zh: '自定义', en: 'Custom' },
  { id: 'off', zh: '关', en: 'Off' },
];

const TRANS_MODES: Array<{ id: LyricTranslationMode; zh: string; en: string }> = [
  { id: 'off', zh: '关闭', en: 'Off' },
  { id: 'current', zh: '仅当前', en: 'Active' },
  { id: 'dual', zh: '当前+下句', en: 'Dual' },
  { id: 'multi', zh: '全部行', en: 'All' },
];

const MOTION_STYLES: Array<{ id: LyricMotionStyle; zh: string; en: string; descZh: string; descEn: string }> = [
  { id: 'float', zh: '漂浮星河', en: 'Float', descZh: '轻柔失重微浮', descEn: 'Zero-G weightless drift' },
  { id: 'shine', zh: '流光溢彩', en: 'Shine', descZh: '强扫光与镜头光斑', descEn: 'Solar sweep & flare' },
  { id: 'glass', zh: '液态玻璃', en: 'Glass', descZh: '通透棱镜柔焦', descEn: 'Translucent prism sheen' },
  { id: 'smooth', zh: '丝滑极简', en: 'Smooth', descZh: '克制稳重低晃动', descEn: 'Calm editorial glide' },
  { id: 'quick', zh: '明快干脆', en: 'Quick', descZh: '快节奏瞬态响应', descEn: 'Snappy high-BPM pop' },
  { id: 'glitch', zh: '赛博故障', en: 'Glitch', descZh: '切片撕裂 RGB 色差', descEn: 'Slice tear & RGB split' },
];

export const LyricsStudioPopover: React.FC<LyricsStudioPopoverProps> = ({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
  onResetConfig,
  hasCustomFont,
  onUploadCustomFont,
  onClearCustomFont,
  currentTrackLabel,
  hasActiveTrack,
  timingOffset,
  onChangeTimingOffset,
  hasCustomLrc,
  customLrcText,
  onSaveCustomLrc,
  onClearCustomLrc,
  isDesktop,
  desktopLyricsOpen,
  desktopLyricsLocked,
  onToggleDesktopLyrics,
  onToggleDesktopLock,
  onResetDesktopPosition,
}) => {
  const { lang } = useI18n();
  const zh = lang === 'zh';
  const [tab, setTab] = useState<StudioTab>('display');
  const [lrcDraft, setLrcDraft] = useState(customLrcText);
  const [lrcEditorOpen, setLrcEditorOpen] = useState(false);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const lrcFileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const fmtOffset = (v: number) => (Math.abs(v) < 0.01 ? '0.0s' : `${v > 0 ? '+' : ''}${v.toFixed(1)}s`);

  const handleLrcFilePick = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const txt = typeof reader.result === 'string' ? reader.result : '';
      if (txt.trim()) {
        setLrcDraft(txt);
        onSaveCustomLrc(txt);
        setLrcEditorOpen(false);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div
      className="lyrics-studio-popover"
      role="dialog"
      aria-label={zh ? '歌词工坊' : 'Lyrics Studio'}
      onContextMenu={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="ls-header">
        <div className="ls-title">
          <Sparkles size={15} className="ls-title-icon" />
          <span>{zh ? '歌词工坊' : 'Lyrics Studio'}</span>
        </div>
        <div className="ls-header-actions">
          <button
            type="button"
            className="ls-mini-btn"
            onClick={onResetConfig}
            title={zh ? '恢复全部默认歌词设置' : 'Reset all lyrics settings'}
          >
            <RotateCcw size={12} />
            <span>{zh ? '重置' : 'Reset'}</span>
          </button>
          <button type="button" className="icon-btn ls-close-btn" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>
      </div>

      {/* 5 One-Click Master Presets */}
      <div className="ls-presets-strip">
        {LYRICS_STUDIO_PRESETS.map((preset) => {
          const isMatch =
            config.motionStyle === preset.patch.motionStyle &&
            config.displayMode === preset.patch.displayMode &&
            config.fontKey === preset.patch.fontKey;
          return (
            <button
              key={preset.id}
              type="button"
              className={`ls-preset-pill ${isMatch ? 'active' : ''}`}
              onClick={() => onUpdateConfig(preset.patch)}
            >
              {zh ? preset.nameZh : preset.nameEn}
            </button>
          );
        })}
      </div>

      {/* 4 Clean Section Tabs */}
      <div className="ls-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'display'}
          className={`ls-tab-btn ${tab === 'display' ? 'active' : ''}`}
          onClick={() => setTab('display')}
        >
          <SlidersHorizontal size={12} />
          <span>{zh ? '显示排版' : 'Display'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'motion'}
          className={`ls-tab-btn ${tab === 'motion' ? 'active' : ''}`}
          onClick={() => setTab('motion')}
        >
          <Wand2 size={12} />
          <span>{zh ? '动效特效' : 'Motion'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'style'}
          className={`ls-tab-btn ${tab === 'style' ? 'active' : ''}`}
          onClick={() => setTab('style')}
        >
          <Palette size={12} />
          <span>{zh ? '色彩字体' : 'Style'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'timing'}
          className={`ls-tab-btn ${tab === 'timing' ? 'active' : ''}`}
          onClick={() => setTab('timing')}
        >
          <Clock size={12} />
          <span>{zh ? '校准/桌面' : 'Sync'}</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="ls-body">
        {tab === 'display' && (
          <div className="ls-section-stack">
            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '显示行数模式' : 'Display Lines'}</span>
              </div>
              <div className="ls-chip-grid cols-6">
                {DISPLAY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`ls-chip ${config.displayMode === m.id ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ displayMode: m.id })}
                  >
                    {zh ? m.zh : m.en}
                  </button>
                ))}
              </div>
              {config.displayMode === 'custom' && (
                <label className="ls-slider-row">
                  <span>{zh ? '自定义同时显示行数' : 'Custom Line Count'}</span>
                  <input
                    type="range"
                    min={1}
                    max={7}
                    step={1}
                    value={config.customLineCount}
                    onChange={(e) => onUpdateConfig({ customLineCount: Number(e.target.value) })}
                  />
                  <em>{config.customLineCount}</em>
                </label>
              )}
            </div>

            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '双语译文策略' : 'Translation Mode'}</span>
              </div>
              <div className="ls-chip-grid cols-4">
                {TRANS_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`ls-chip ${config.translationMode === m.id ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ translationMode: m.id })}
                  >
                    {zh ? m.zh : m.en}
                  </button>
                ))}
              </div>
              {config.translationMode !== 'off' && (
                <>
                  <label className="ls-slider-row">
                    <span>{zh ? '译文字号比例' : 'Trans Size'}</span>
                    <input
                      type="range"
                      min={0.5}
                      max={1.0}
                      step={0.05}
                      value={config.translationScale}
                      onChange={(e) => onUpdateConfig({ translationScale: Number(e.target.value) })}
                    />
                    <em>{Math.round(config.translationScale * 100)}%</em>
                  </label>
                  <label className="ls-slider-row">
                    <span>{zh ? '译文透明度' : 'Trans Opacity'}</span>
                    <input
                      type="range"
                      min={0.25}
                      max={1.0}
                      step={0.05}
                      value={config.translationOpacity}
                      onChange={(e) => onUpdateConfig({ translationOpacity: Number(e.target.value) })}
                    />
                    <em>{Math.round(config.translationOpacity * 100)}%</em>
                  </label>
                </>
              )}
            </div>

            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '3D 空间位置与景深' : '3D Space & Depth'}</span>
              </div>
              <label className="ls-slider-row">
                <span>{zh ? '整体缩放' : 'Scale'}</span>
                <input
                  type="range"
                  min={0.65}
                  max={1.5}
                  step={0.02}
                  value={config.scale}
                  onChange={(e) => onUpdateConfig({ scale: Number(e.target.value) })}
                />
                <em>{config.scale.toFixed(2)}×</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '垂直高度 Y' : 'Vertical Y'}</span>
                <input
                  type="range"
                  min={-1.4}
                  max={1.4}
                  step={0.05}
                  value={config.offsetY}
                  onChange={(e) => onUpdateConfig({ offsetY: Number(e.target.value) })}
                />
                <em>{config.offsetY >= 0 ? `+${config.offsetY.toFixed(2)}` : config.offsetY.toFixed(2)}</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '前后景深 Z' : 'Depth Z'}</span>
                <input
                  type="range"
                  min={-0.9}
                  max={0.9}
                  step={0.05}
                  value={config.offsetZ}
                  onChange={(e) => onUpdateConfig({ offsetZ: Number(e.target.value) })}
                />
                <em>{config.offsetZ >= 0 ? `+${config.offsetZ.toFixed(2)}` : config.offsetZ.toFixed(2)}</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '上下行间距' : 'Line Spread'}</span>
                <input
                  type="range"
                  min={0.65}
                  max={1.6}
                  step={0.05}
                  value={config.contextSpread}
                  onChange={(e) => onUpdateConfig({ contextSpread: Number(e.target.value) })}
                />
                <em>{Math.round(config.contextSpread * 100)}%</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '上下行亮度' : 'Context Opacity'}</span>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.02}
                  value={config.contextOpacity}
                  onChange={(e) => onUpdateConfig({ contextOpacity: Number(e.target.value) })}
                />
                <em>{Math.round(config.contextOpacity * 100)}%</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '上下文景深虚化' : 'DOF Blur'}</span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={config.contextBlur}
                  onChange={(e) => onUpdateConfig({ contextBlur: Number(e.target.value) })}
                />
                <em>{Math.round(config.contextBlur * 100)}%</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '弧形银幕弯度' : 'Screen Curve'}</span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={config.curveAmount}
                  onChange={(e) => onUpdateConfig({ curveAmount: Number(e.target.value) })}
                />
                <em>{Math.round(config.curveAmount * 100)}%</em>
              </label>
            </div>

            <div className="ls-toggle-row">
              <button
                type="button"
                className={`ls-toggle-chip full ${config.pauseHold ? 'on' : ''}`}
                onClick={() => onUpdateConfig({ pauseHold: !config.pauseHold })}
              >
                <span>{zh ? '暂停时保持当前歌词定格显示' : 'Hold Lyrics Visible While Paused'}</span>
                <em>{config.pauseHold ? 'ON' : 'OFF'}</em>
              </button>
            </div>
          </div>
        )}

        {tab === 'motion' && (
          <div className="ls-section-stack">
            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '6 大动效风格（MineRadio 同源引擎）' : '6 Motion Styles'}</span>
              </div>
              <div className="ls-motion-grid">
                {MOTION_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`ls-motion-card ${config.motionStyle === st.id ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ motionStyle: st.id })}
                  >
                    <strong>{zh ? st.zh : st.en}</strong>
                    <small>{zh ? st.descZh : st.descEn}</small>
                  </button>
                ))}
              </div>
            </div>

            {config.motionStyle === 'glitch' && (
              <div className="ls-field ls-glitch-box">
                <div className="ls-label-row">
                  <span>{zh ? '赛博故障参数细调' : 'Cyber Glitch Fine-Tuning'}</span>
                </div>
                <label className="ls-slider-row">
                  <span>{zh ? '故障强度' : 'Intensity'}</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={config.glitchIntensity}
                    onChange={(e) => onUpdateConfig({ glitchIntensity: Number(e.target.value) })}
                  />
                  <em>{Math.round(config.glitchIntensity * 100)}%</em>
                </label>
                <label className="ls-slider-row">
                  <span>{zh ? '水平切片' : 'Slice Tear'}</span>
                  <input
                    type="range"
                    min={0}
                    max={1.4}
                    step={0.05}
                    value={config.glitchSlice}
                    onChange={(e) => onUpdateConfig({ glitchSlice: Number(e.target.value) })}
                  />
                  <em>{Math.round(config.glitchSlice * 100)}%</em>
                </label>
                <label className="ls-slider-row">
                  <span>{zh ? 'RGB 色差' : 'RGB Split'}</span>
                  <input
                    type="range"
                    min={0}
                    max={1.6}
                    step={0.05}
                    value={config.glitchChroma}
                    onChange={(e) => onUpdateConfig({ glitchChroma: Number(e.target.value) })}
                  />
                  <em>{Math.round(config.glitchChroma * 100)}%</em>
                </label>
                <label className="ls-slider-row">
                  <span>{zh ? '脉冲频率' : 'Rate'}</span>
                  <input
                    type="range"
                    min={0.45}
                    max={2.2}
                    step={0.05}
                    value={config.glitchRate}
                    onChange={(e) => onUpdateConfig({ glitchRate: Number(e.target.value) })}
                  />
                  <em>{config.glitchRate.toFixed(2)}×</em>
                </label>
              </div>
            )}

            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '光晕与动效柔和度' : 'Glow & Softness'}</span>
              </div>
              <label className="ls-slider-row">
                <span>{zh ? '动效柔和度' : 'Softness'}</span>
                <input
                  type="range"
                  min={0.3}
                  max={1.4}
                  step={0.05}
                  value={config.motionSoftness}
                  onChange={(e) => onUpdateConfig({ motionSoftness: Number(e.target.value) })}
                />
                <em>{Math.round(config.motionSoftness * 100)}%</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '后层光学溢光强度' : 'Glow Strength'}</span>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={config.glowStrength}
                  disabled={!config.glowEnabled}
                  onChange={(e) => onUpdateConfig({ glowStrength: Number(e.target.value) })}
                />
                <em>{Math.round(config.glowStrength * 100)}%</em>
              </label>
            </div>

            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '独立视觉特效开关' : 'Visual FX Layers'}</span>
              </div>
              <div className="ls-vfx-grid">
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.glowEnabled ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ glowEnabled: !config.glowEnabled })}
                >
                  <span>{zh ? '后层光学溢光' : 'Optical Glow'}</span>
                  <em>{config.glowEnabled ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.glowBeatReactive ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ glowBeatReactive: !config.glowBeatReactive })}
                >
                  <span>{zh ? '溢光跟随鼓点' : 'Beat Pulse'}</span>
                  <em>{config.glowBeatReactive ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.starRiverEnabled ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ starRiverEnabled: !config.starRiverEnabled })}
                >
                  <span>{zh ? '3D 流动星河' : '3D Star River'}</span>
                  <em>{config.starRiverEnabled ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.bokehOrbsEnabled ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ bokehOrbsEnabled: !config.bokehOrbsEnabled })}
                >
                  <span>{zh ? '柔焦大气光斑' : 'Bokeh Orbs'}</span>
                  <em>{config.bokehOrbsEnabled ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.kineticWaveEnabled ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ kineticWaveEnabled: !config.kineticWaveEnabled })}
                >
                  <span>{zh ? '逐字 3D 波浪' : '3D Word Wave'}</span>
                  <em>{config.kineticWaveEnabled ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.frontierFlareEnabled ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ frontierFlareEnabled: !config.frontierFlareEnabled })}
                >
                  <span>{zh ? '水平镜头光斑' : 'Frontier Flare'}</span>
                  <em>{config.frontierFlareEnabled ? 'ON' : 'OFF'}</em>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'style' && (
          <div className="ls-section-stack">
            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '歌词主色调' : 'Base Color'}</span>
                <em className="ls-badge-muted">
                  {config.colorMode === 'auto' ? (zh ? '封面自动取色' : 'Cover Auto') : config.customColor.toUpperCase()}
                </em>
              </div>
              <div className="ls-swatch-grid">
                <button
                  type="button"
                  className={`ls-swatch auto ${config.colorMode === 'auto' ? 'active' : ''}`}
                  onClick={() => onUpdateConfig({ colorMode: 'auto' })}
                  title={zh ? '自动提取当前歌曲专辑封面色调' : 'Auto color from album cover'}
                >
                  AUTO
                </button>
                {LYRIC_COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw.color}
                    type="button"
                    className={`ls-swatch ${config.colorMode === 'custom' && config.customColor.toLowerCase() === sw.color.toLowerCase() ? 'active' : ''}`}
                    style={{ background: sw.color }}
                    title={zh ? sw.nameZh : sw.nameEn}
                    onClick={() => onUpdateConfig({ colorMode: 'custom', customColor: sw.color })}
                  />
                ))}
                <label className="ls-color-picker-wrap" title={zh ? '自定义主色' : 'Custom color'}>
                  <input
                    type="color"
                    value={config.customColor}
                    onChange={(e) => onUpdateConfig({ colorMode: 'custom', customColor: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="ls-field ls-color-pair-row">
              <div className="ls-color-box">
                <span>{zh ? '高亮填充色' : 'Highlight Fill'}</span>
                <div className="ls-color-controls">
                  <button
                    type="button"
                    className={`ls-chip small ${config.highlightMode === 'auto' ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ highlightMode: 'auto' })}
                  >
                    {zh ? '自动' : 'Auto'}
                  </button>
                  <input
                    type="color"
                    value={config.customHighlightColor}
                    onChange={(e) =>
                      onUpdateConfig({ highlightMode: 'custom', customHighlightColor: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="ls-color-box">
                <span>{zh ? '光学溢光色' : 'Optical Glow'}</span>
                <div className="ls-color-controls">
                  <button
                    type="button"
                    className={`ls-chip small ${config.glowLinked ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ glowLinked: !config.glowLinked })}
                  >
                    {config.glowLinked ? (zh ? '链接高亮' : 'Linked') : zh ? '独立色' : 'Custom'}
                  </button>
                  <input
                    type="color"
                    value={config.customGlowColor}
                    onChange={(e) => onUpdateConfig({ glowLinked: false, customGlowColor: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="ls-field">
              <div className="ls-label-row">
                <span>
                  <Type size={12} /> {zh ? '字体风格与自定义导入' : 'Typography & Custom Font'}
                </span>
                <button
                  type="button"
                  className="ls-mini-btn"
                  onClick={() => fontInputRef.current?.click()}
                >
                  <Upload size={11} />
                  <span>{zh ? '导入字体' : 'Load Font'}</span>
                </button>
                <input
                  ref={fontInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadCustomFont(f);
                    e.target.value = '';
                  }}
                />
              </div>

              {hasCustomFont && (
                <div className={`ls-custom-font-banner ${config.fontKey === 'custom' ? 'active' : ''}`}>
                  <button
                    type="button"
                    className="ls-custom-font-select"
                    onClick={() => onUpdateConfig({ fontKey: 'custom' })}
                  >
                    <strong>{config.customFontName || (zh ? '自定义字体' : 'Custom Font')}</strong>
                    <small>{zh ? '已加载本地字体文件' : 'Local Font Loaded'}</small>
                  </button>
                  <button
                    type="button"
                    className="ls-mini-btn danger"
                    onClick={onClearCustomFont}
                    title={zh ? '移除自定义字体' : 'Remove custom font'}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}

              <div className="ls-font-grid">
                {LYRIC_FONT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`ls-font-card ${config.fontKey === opt.key ? 'active' : ''}`}
                    style={{ fontFamily: opt.stack }}
                    onClick={() => onUpdateConfig({ fontKey: opt.key })}
                  >
                    <span>{zh ? opt.nameZh : opt.nameEn}</span>
                    <small>{zh ? '听见黑胶' : 'VinylFM'}</small>
                  </button>
                ))}
              </div>

              <label className="ls-slider-row">
                <span>{zh ? '字重' : 'Weight'}</span>
                <input
                  type="range"
                  min={400}
                  max={800}
                  step={100}
                  value={config.fontWeight}
                  onChange={(e) => onUpdateConfig({ fontWeight: Number(e.target.value) })}
                />
                <em>{config.fontWeight}</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '字距' : 'Letter Spacing'}</span>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={config.letterSpacing}
                  onChange={(e) => onUpdateConfig({ letterSpacing: Number(e.target.value) })}
                />
                <em>{config.letterSpacing.toFixed(1)}px</em>
              </label>
            </div>
          </div>
        )}

        {tab === 'timing' && (
          <div className="ls-section-stack">
            {/* Per-Song Timing Offset Calibration */}
            <div className="ls-field">
              <div className="ls-label-row">
                <span>{zh ? '单曲时间轴校准（自动记忆）' : 'Per-Song Timing Offset'}</span>
                <em className={`ls-offset-pill ${Math.abs(timingOffset) > 0.01 ? 'active' : ''}`}>
                  {fmtOffset(timingOffset)}
                </em>
              </div>
              <div className="ls-track-sub" title={currentTrackLabel}>
                {hasActiveTrack
                  ? currentTrackLabel
                  : zh
                    ? '播放任意歌曲后即可逐曲微调时间轴'
                    : 'Play a song to calibrate timing'}
              </div>
              <div className="ls-timing-btns">
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => onChangeTimingOffset(timingOffset - 0.5)}
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => onChangeTimingOffset(timingOffset - 0.1)}
                >
                  -0.1s
                </button>
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack || Math.abs(timingOffset) < 0.01}
                  onClick={() => onChangeTimingOffset(0)}
                >
                  {zh ? '归零' : 'Reset'}
                </button>
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => onChangeTimingOffset(timingOffset + 0.1)}
                >
                  +0.1s
                </button>
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => onChangeTimingOffset(timingOffset + 0.5)}
                >
                  +0.5s
                </button>
              </div>
              <label className="ls-slider-row">
                <span>{zh ? '精细滑杆' : 'Fine Offset'}</span>
                <input
                  type="range"
                  min={-5}
                  max={5}
                  step={0.1}
                  disabled={!hasActiveTrack}
                  value={timingOffset}
                  onChange={(e) => onChangeTimingOffset(Number(e.target.value))}
                />
                <em>{fmtOffset(timingOffset)}</em>
              </label>
            </div>

            {/* Custom LRC Paste / File Import */}
            <div className="ls-field">
              <div className="ls-label-row">
                <span>
                  <FileText size={12} /> {zh ? '自定义 LRC 歌词' : 'Custom LRC Lyrics'}
                </span>
                {hasCustomLrc && (
                  <button type="button" className="ls-mini-btn danger" onClick={onClearCustomLrc}>
                    {zh ? '恢复官方词' : 'Restore'}
                  </button>
                )}
              </div>
              <div className="ls-lrc-actions">
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => {
                    setLrcDraft(customLrcText);
                    setLrcEditorOpen((v) => !v);
                  }}
                >
                  {lrcEditorOpen
                    ? zh
                      ? '收起粘贴框'
                      : 'Hide Editor'
                    : zh
                      ? '粘贴 LRC 文本'
                      : 'Paste LRC'}
                </button>
                <button
                  type="button"
                  className="ls-chip"
                  disabled={!hasActiveTrack}
                  onClick={() => lrcFileInputRef.current?.click()}
                >
                  <Upload size={11} /> {zh ? '导入 .lrc 文件' : 'Import .lrc'}
                </button>
                <input
                  ref={lrcFileInputRef}
                  type="file"
                  accept=".lrc,.txt"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLrcFilePick(f);
                    e.target.value = '';
                  }}
                />
              </div>
              {lrcEditorOpen && (
                <div className="ls-lrc-editor">
                  <textarea
                    rows={4}
                    placeholder="[00:12.34] Your custom lyric line..."
                    value={lrcDraft}
                    onChange={(e) => setLrcDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-primary small"
                    onClick={() => {
                      onSaveCustomLrc(lrcDraft);
                      setLrcEditorOpen(false);
                    }}
                  >
                    {zh ? '立即应用到当前歌曲' : 'Apply to Current Track'}
                  </button>
                </div>
              )}
            </div>

            {/* Electron Desktop Transparent Floating Lyrics Controls */}
            <div className="ls-field">
              <div className="ls-label-row">
                <span>
                  <MonitorUp size={12} /> {zh ? '桌面透明悬浮歌词' : 'Desktop Floating Lyrics'}
                </span>
                {!isDesktop && (
                  <em className="ls-badge-muted">{zh ? '桌面客户端专属' : 'Desktop App'}</em>
                )}
              </div>

              {isDesktop && (
                <div className="ls-desktop-actions">
                  <button
                    type="button"
                    className={`ls-toggle-chip ${desktopLyricsOpen ? 'on' : ''}`}
                    onClick={onToggleDesktopLyrics}
                  >
                    <span>{desktopLyricsOpen ? (zh ? '已开启桌面词' : 'Window On') : zh ? '开启桌面词' : 'Open Window'}</span>
                    <em>{desktopLyricsOpen ? 'ON' : 'OFF'}</em>
                  </button>
                  <button
                    type="button"
                    className={`ls-toggle-chip ${desktopLyricsLocked ? 'on' : ''}`}
                    disabled={!desktopLyricsOpen}
                    onClick={onToggleDesktopLock}
                    title={zh ? '全局快捷键 Ctrl+Alt+L 随时锁定/解锁鼠标穿透' : 'Global hotkey Ctrl+Alt+L'}
                  >
                    {desktopLyricsLocked ? <Lock size={11} /> : <Unlock size={11} />}
                    <span>{desktopLyricsLocked ? (zh ? '已穿透锁定' : 'Locked') : zh ? '锁定穿透' : 'Lock'}</span>
                  </button>
                  <button
                    type="button"
                    className="ls-chip"
                    disabled={!desktopLyricsOpen}
                    onClick={onResetDesktopPosition}
                  >
                    {zh ? '复位位置' : 'Reset Pos'}
                  </button>
                </div>
              )}

              <label className="ls-slider-row">
                <span>{zh ? '桌面字号' : 'Font Size'}</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.6}
                  step={0.05}
                  value={config.desktopSize}
                  onChange={(e) => onUpdateConfig({ desktopSize: Number(e.target.value) })}
                />
                <em>{Math.round(config.desktopSize * 100)}%</em>
              </label>
              <label className="ls-slider-row">
                <span>{zh ? '窗口透明度' : 'Opacity'}</span>
                <input
                  type="range"
                  min={0.3}
                  max={1.0}
                  step={0.02}
                  value={config.desktopOpacity}
                  onChange={(e) => onUpdateConfig({ desktopOpacity: Number(e.target.value) })}
                />
                <em>{Math.round(config.desktopOpacity * 100)}%</em>
              </label>

              <div className="ls-desktop-row-opts">
                <div className="ls-chip-grid cols-2">
                  <button
                    type="button"
                    className={`ls-chip ${config.desktopLines === 'single' ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ desktopLines: 'single' })}
                  >
                    {zh ? '单行聚焦' : 'Single'}
                  </button>
                  <button
                    type="button"
                    className={`ls-chip ${config.desktopLines === 'dual' ? 'active' : ''}`}
                    onClick={() => onUpdateConfig({ desktopLines: 'dual' })}
                  >
                    {zh ? '双行/译文' : 'Dual'}
                  </button>
                </div>
                <div className="ls-chip-grid cols-3">
                  {(['left', 'center', 'right'] as DesktopLyricsAlign[]).map((al) => (
                    <button
                      key={al}
                      type="button"
                      className={`ls-chip ${config.desktopAlign === al ? 'active' : ''}`}
                      onClick={() => onUpdateConfig({ desktopAlign: al })}
                      title={al}
                    >
                      {al === 'left' ? (
                        <AlignLeft size={12} />
                      ) : al === 'right' ? (
                        <AlignRight size={12} />
                      ) : (
                        <AlignCenter size={12} />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ls-vfx-grid">
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.desktopHighlightFollow ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ desktopHighlightFollow: !config.desktopHighlightFollow })}
                >
                  <span>{zh ? '逐字流光跟随' : 'Karaoke Fill'}</span>
                  <em>{config.desktopHighlightFollow ? 'ON' : 'OFF'}</em>
                </button>
                <button
                  type="button"
                  className={`ls-toggle-chip ${config.desktopCinemaFx ? 'on' : ''}`}
                  onClick={() => onUpdateConfig({ desktopCinemaFx: !config.desktopCinemaFx })}
                >
                  <span>{zh ? '桌面微粒电影动效' : 'Cinema FX'}</span>
                  <em>{config.desktopCinemaFx ? 'ON' : 'OFF'}</em>
                </button>
              </div>
              {isDesktop && (
                <div className="ls-hint-note">
                  {zh
                    ? '提示：按全局快捷键 Ctrl+Alt+L 或托盘菜单随时锁定/解锁鼠标穿透，位置自动记忆。'
                    : 'Tip: Press Ctrl+Alt+L globally or use System Tray to lock/unlock click-through.'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
