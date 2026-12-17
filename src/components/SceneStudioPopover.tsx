import React, { useRef } from 'react';
import {
  ChevronUp,
  CloudRain,
  Disc3,
  Film,
  Flame,
  Image as ImageIcon,
  ImagePlus,
  Moon,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Upload,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import type {
  AmbientMixerLevels,
  CustomWindowBackground,
  RoomAmbianceMode,
  StageEnvironmentMode,
} from '../types/album';
import { useI18n, type TranslationKey } from '../i18n/I18nContext';

interface SceneStudioPopoverProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  scene: RoomAmbianceMode;
  onSelectScene: (mode: RoomAmbianceMode) => void;
  customBg: CustomWindowBackground | null;
  onImportCustomBg: (file: File) => void;
  onClearCustomBg: () => void;
  onToggleCustomRain: () => void;
  mixer: AmbientMixerLevels;
  onChangeMixer: (patch: Partial<AmbientMixerLevels>) => void;
  bloomEnabled: boolean;
  onToggleBloom: () => void;
  dustCoverOpen: boolean;
  onToggleDustCover: () => void;
  stageEnvMode: StageEnvironmentMode;
  onChangeStageEnvMode: (mode: StageEnvironmentMode) => void;
}

const SCENE_CARDS: Array<{
  id: Exclude<RoomAmbianceMode, 'custom'>;
  titleKey: TranslationKey;
  subKey: TranslationKey;
  gradient: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'tokyo-rain',
    titleKey: 'sceneTokyoRain',
    subKey: 'sceneTokyoRainSub',
    gradient: 'linear-gradient(135deg, #0b1630 0%, #1d3560 55%, #8f3d58 100%)',
    icon: <CloudRain size={15} />,
  },
  {
    id: 'malibu-sunset',
    titleKey: 'sceneMalibuSunset',
    subKey: 'sceneMalibuSunsetSub',
    gradient: 'linear-gradient(135deg, #2d2048 0%, #c8523d 55%, #f5b352 100%)',
    icon: <Sunset size={15} />,
  },
  {
    id: 'nordic-cabin',
    titleKey: 'sceneNordicCabin',
    subKey: 'sceneNordicCabinSub',
    gradient: 'linear-gradient(135deg, #0b1a36 0%, #175c5e 55%, #b8511e 100%)',
    icon: <Snowflake size={15} />,
  },
  {
    id: 'kyoto-sunny',
    titleKey: 'sceneKyotoSunny',
    subKey: 'sceneKyotoSunnySub',
    gradient: 'linear-gradient(135deg, #4b87be 0%, #98c7a3 60%, #f0e2bd 100%)',
    icon: <Sun size={15} />,
  },
  {
    id: 'neon-bar',
    titleKey: 'sceneNeonBar',
    subKey: 'sceneNeonBarSub',
    gradient: 'linear-gradient(135deg, #1b0836 0%, #a21caf 55%, #06b6d4 100%)',
    icon: <Zap size={15} />,
  },
];

export const SceneStudioPopover: React.FC<SceneStudioPopoverProps> = ({
  isOpen,
  onToggleOpen,
  scene,
  onSelectScene,
  customBg,
  onImportCustomBg,
  onClearCustomBg,
  onToggleCustomRain,
  mixer,
  onChangeMixer,
  bloomEnabled,
  onToggleBloom,
  dustCoverOpen,
  onToggleDustCover,
  stageEnvMode,
  onChangeStageEnvMode,
}) => {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeBuiltin = SCENE_CARDS.find((c) => c.id === scene);
  const triggerLabel = scene === 'custom' ? t('sceneCustom') : t(activeBuiltin?.titleKey ?? 'sceneMalibuSunset');
  const triggerGradient =
    scene === 'custom'
      ? `linear-gradient(135deg, ${customBg?.tintHex || '#e09f3e'} 0%, #2b211a 100%)`
      : activeBuiltin?.gradient || SCENE_CARDS[1].gradient;

  const activeSoundCount = [mixer.rain, mixer.fireplace, mixer.ocean].filter((v) => v > 0.02).length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCustomBg(file);
    }
    e.target.value = '';
  };

  return (
    <div className="scene-studio-wrap">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.jpg,.jpeg,.png,.webp,.gif"
        className="sr-only-input"
        data-custom-bg-input="true"
        onChange={handleFileChange}
      />

      {isOpen && (
        <div className="scene-studio-popover" role="dialog" aria-label={t('sceneStudioTitle')}>
          <div className="scene-studio-header">
            <div className="scene-studio-title">
              <Sliders size={14} className="accent-text" />
              <span>{t('sceneStudioTitle')}</span>
            </div>
            <button type="button" className="icon-btn tiny" onClick={onToggleOpen} aria-label="Close">
              <X size={14} />
            </button>
          </div>

          <div className="scene-cards-grid">
            {SCENE_CARDS.map((card) => {
              const active = card.id === scene;
              return (
                <button
                  key={card.id}
                  type="button"
                  className={`scene-card-btn ${active ? 'active' : ''}`}
                  data-scene-id={card.id}
                  onClick={() => onSelectScene(card.id)}
                >
                  <span className="scene-swatch" style={{ background: card.gradient }}>
                    {card.icon}
                  </span>
                  <span className="scene-card-text">
                    <strong>{t(card.titleKey)}</strong>
                    <small>{t(card.subKey)}</small>
                  </span>
                  {active && <span className="scene-active-dot" aria-hidden="true" />}
                </button>
              );
            })}

            {/* Custom User Background Card (Supports High-Res Photos & Live Looping MP4/WebM Videos!) */}
            {customBg ? (
              <div className={`custom-bg-row ${scene === 'custom' ? 'active' : ''}`}>
                <button
                  type="button"
                  className="custom-bg-select-btn"
                  data-scene-id="custom"
                  onClick={() => onSelectScene('custom')}
                >
                  <span
                    className="scene-swatch custom-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${customBg.tintHex || '#d4a373'} 0%, #1d1612 100%)`,
                    }}
                  >
                    {customBg.mediaType === 'video' ? <Film size={15} /> : <ImageIcon size={15} />}
                  </span>
                  <span className="scene-card-text">
                    <strong>
                      {t('sceneCustom')}
                      <em className="custom-media-tag">
                        {customBg.mediaType === 'video'
                          ? t('sceneCustomVideoBadge')
                          : t('sceneCustomPhotoBadge')}
                      </em>
                    </strong>
                    <small>{customBg.fileName}</small>
                  </span>
                </button>
                <div className="custom-bg-actions">
                  <button
                    type="button"
                    className="icon-btn tiny"
                    title={t('sceneCustomReplace')}
                    aria-label={t('sceneCustomReplace')}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn tiny danger-hover"
                    title={t('sceneCustomClear')}
                    aria-label={t('sceneCustomClear')}
                    onClick={onClearCustomBg}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="scene-card-btn custom-import-btn"
                data-custom-bg-trigger="true"
                onClick={() => fileInputRef.current?.click()}
              >
                <span className="scene-swatch custom-import-swatch">
                  <ImagePlus size={15} />
                </span>
                <span className="scene-card-text">
                  <strong>{t('sceneCustomImport')}</strong>
                  <small>{t('sceneCustomImportSub')}</small>
                </span>
              </button>
            )}
          </div>

          <div className="stage-env-section">
            <div className="mixer-label-row">
              <span>{t('stageEnvLabel')}</span>
            </div>
            <div className="stage-env-segment" role="radiogroup" aria-label={t('stageEnvLabel')}>
              <button
                type="button"
                role="radio"
                aria-checked={stageEnvMode === 'dreamworld'}
                data-stage-env="dreamworld"
                className={`stage-env-btn ${stageEnvMode === 'dreamworld' ? 'active' : ''}`}
                onClick={() => onChangeStageEnvMode('dreamworld')}
              >
                <Trees size={12} />
                <span>{t('stageEnvDreamworld')}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={stageEnvMode === 'obsidian'}
                data-stage-env="obsidian"
                className={`stage-env-btn ${stageEnvMode === 'obsidian' ? 'active' : ''}`}
                onClick={() => onChangeStageEnvMode('obsidian')}
              >
                <Moon size={12} />
                <span>{t('stageEnvObsidian')}</span>
              </button>
            </div>
          </div>

          <div className="mixer-section">
            <div className="mixer-label-row">
              <span>{t('ambientMixerTitle')}</span>
            </div>
            <div className="mixer-sliders">
              <label className="mixer-row">
                <span className="mixer-name">
                  <Disc3 size={12} /> {t('mixCrackle')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mixer.crackle}
                  onChange={(e) => onChangeMixer({ crackle: Number(e.target.value) })}
                />
                <em>{Math.round(mixer.crackle * 100)}%</em>
              </label>

              <label className="mixer-row">
                <span className="mixer-name">
                  <CloudRain size={12} /> {t('mixRain')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mixer.rain}
                  onChange={(e) => onChangeMixer({ rain: Number(e.target.value) })}
                />
                <em>{Math.round(mixer.rain * 100)}%</em>
              </label>

              <label className="mixer-row">
                <span className="mixer-name">
                  <Flame size={12} /> {t('mixFireplace')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mixer.fireplace}
                  onChange={(e) => onChangeMixer({ fireplace: Number(e.target.value) })}
                />
                <em>{Math.round(mixer.fireplace * 100)}%</em>
              </label>

              <label className="mixer-row">
                <span className="mixer-name">
                  <Waves size={12} /> {t('mixOcean')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mixer.ocean}
                  onChange={(e) => onChangeMixer({ ocean: Number(e.target.value) })}
                />
                <em>{Math.round(mixer.ocean * 100)}%</em>
              </label>
            </div>
          </div>

          <div className={`studio-toggles-row ${scene === 'custom' && customBg ? 'three-col' : ''}`}>
            <button
              type="button"
              className={`studio-toggle-pill ${bloomEnabled ? 'on' : ''}`}
              onClick={onToggleBloom}
            >
              <Sparkles size={12} />
              <span>{t('cinemaBloom')}</span>
            </button>
            <button
              type="button"
              className={`studio-toggle-pill ${dustCoverOpen ? 'on' : ''}`}
              onClick={onToggleDustCover}
            >
              <Disc3 size={12} />
              <span>{dustCoverOpen ? t('dustCoverOpen') : t('dustCoverClosed')}</span>
            </button>
            {scene === 'custom' && customBg && (
              <button
                type="button"
                className={`studio-toggle-pill ${customBg.rainOverlay ? 'on' : ''}`}
                data-custom-rain-toggle="true"
                onClick={onToggleCustomRain}
              >
                <CloudRain size={12} />
                <span>{t('customRainToggle')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        className={`scene-trigger-pill ${isOpen ? 'open' : ''}`}
        onClick={onToggleOpen}
      >
        <span className="scene-trigger-dot" style={{ background: triggerGradient }} />
        <span>{triggerLabel}</span>
        {activeSoundCount > 0 && <em className="mix-active-badge">+{activeSoundCount}</em>}
        <ChevronUp size={13} className={`scene-chevron ${isOpen ? 'flipped' : ''}`} />
      </button>
    </div>
  );
};
