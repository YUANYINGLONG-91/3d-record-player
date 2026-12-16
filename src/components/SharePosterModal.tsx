import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Share2, Sparkles, X } from 'lucide-react';
import type { AlbumRecord } from '../types/album';
import { generateShelfPoster, type PosterStyle } from '../utils/posterGenerator';
import { useI18n } from '../i18n/I18nContext';

interface SharePosterModalProps {
  isOpen: boolean;
  albums: AlbumRecord[];
  defaultCuratorName: string;
  capture3DSnapshot: () => string;
  onClose: () => void;
}

export const SharePosterModal: React.FC<SharePosterModalProps> = ({
  isOpen,
  albums,
  defaultCuratorName,
  capture3DSnapshot,
  onClose,
}) => {
  const { t, lang } = useI18n();
  const [style, setStyle] = useState<PosterStyle>('dark-espresso');
  const [curatorName, setCuratorName] = useState(defaultCuratorName);
  const [headline, setHeadline] = useState('');
  const [snapshotUrl, setSnapshotUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [rendering, setRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  const captureRef = React.useRef(capture3DSnapshot);
  captureRef.current = capture3DSnapshot;

  useEffect(() => {
    if (!isOpen) return;
    setCuratorName(defaultCuratorName);
    setHeadline(lang === 'zh' ? '我的 3D 黑胶听音室' : 'My 3D Vinyl Sanctuary');
    const snap = captureRef.current();
    setSnapshotUrl(snap);
  }, [isOpen, defaultCuratorName, lang]);

  useEffect(() => {
    if (!isOpen || !snapshotUrl) return;
    let active = true;
    setRendering(true);
    void generateShelfPoster({
      snapshotDataUrl: snapshotUrl,
      albums,
      curatorName,
      headline,
      style,
    })
      .then((url) => {
        if (active) setPosterUrl(url);
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, snapshotUrl, albums, curatorName, headline, style]);

  if (!isOpen) return null;

  const handleDownload = () => {
    if (!posterUrl) return;
    const link = document.createElement('a');
    link.href = posterUrl;
    link.download = `vinylfm-3d-vinyl-shelf-${Date.now()}.png`;
    link.click();
  };

  const handleCopy = async () => {
    if (!posterUrl) return;
    try {
      const res = await fetch(posterUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      handleDownload();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel poster-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Share2 size={19} className="accent-text" />
            <div>
              <h2>{t('posterTitle')}</h2>
              <p>{t('posterSubtitle')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="poster-modal-body">
          <div className="poster-preview-stage">
            {rendering || !posterUrl ? (
              <div className="loading-center">
                <Loader2 size={28} className="spin" />
                <span>{t('posterGenerating')}</span>
              </div>
            ) : (
              <img src={posterUrl} alt="VinylFM 3D Vinyl Shelf Poster" className="poster-preview-img" />
            )}
          </div>

          <div className="poster-controls-bar">
            <div className="poster-inputs">
              <label className="field">
                <span>{t('posterHeadlineLabel')}</span>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  maxLength={42}
                />
              </label>
              <label className="field">
                <span>{t('posterCuratorLabel')}</span>
                <input
                  type="text"
                  value={curatorName}
                  onChange={(e) => setCuratorName(e.target.value)}
                  placeholder="VinylFM Listener"
                  maxLength={28}
                />
              </label>
            </div>

            <div className="poster-style-and-actions">
              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${style === 'dark-espresso' ? 'active' : ''}`}
                  onClick={() => setStyle('dark-espresso')}
                >
                  <Sparkles size={12} /> {t('posterStyleDark')}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${style === 'gallery-cream' ? 'active' : ''}`}
                  onClick={() => setStyle('gallery-cream')}
                >
                  {t('posterStyleCream')}
                </button>
              </div>

              <div className="poster-action-btns">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!posterUrl || rendering}
                  onClick={() => void handleCopy()}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? t('copied') : t('posterCopyImage')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!posterUrl || rendering}
                  onClick={handleDownload}
                >
                  <Download size={15} />
                  {t('posterDownloadPng')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
