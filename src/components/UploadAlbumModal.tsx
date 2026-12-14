import React, { useRef, useState } from 'react';
import { Disc3, ImagePlus, Music, Upload, X } from 'lucide-react';
import type { AlbumPalette, AlbumRecord, JacketFinish, TrackItem, VinylFinish } from '../types/album';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';
import { compressImageFileToDataUrl } from '../storage/albumStorage';
import { useI18n, type TranslationKey } from '../i18n/I18nContext';

interface UploadAlbumModalProps {
  isOpen: boolean;
  editingAlbum?: AlbumRecord | null;
  onClose: () => void;
  onSaveAlbum: (album: AlbumRecord) => void;
}

const VINYL_FINISHES: Array<{ value: VinylFinish; key: TranslationKey; color: string }> = [
  { value: 'black-180g', key: 'finishBlack', color: '#141418' },
  { value: 'ruby-red', key: 'finishRuby', color: '#8f1323' },
  { value: 'cobalt-blue', key: 'finishCobalt', color: '#16499c' },
  { value: 'amber-gold', key: 'finishAmber', color: '#c47619' },
  { value: 'mint-cream', key: 'finishMint', color: '#9fc7b2' },
  { value: 'frosted-clear', key: 'finishClear', color: '#cad8de' },
];

const JACKET_FINISHES: Array<{ value: JacketFinish; key: TranslationKey }> = [
  { value: 'matte-linen', key: 'jacketMatte' },
  { value: 'semi-gloss', key: 'jacketGloss' },
  { value: 'kraft-board', key: 'jacketKraft' },
];

function parseTracks(raw: string, fallbackTitle: string): TrackItem[] {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      { number: 1, title: `${fallbackTitle} (Side A)`, duration: '4:15' },
      { number: 2, title: 'Midnight Analog Cut', duration: '5:08' },
    ];
  }
  return lines.map((line, i) => {
    const match = line.match(/^(.*?)\s*[-–|]\s*(\d+:\d{2})$/);
    if (match) {
      return { number: i + 1, title: match[1].trim(), duration: match[2].trim() };
    }
    return { number: i + 1, title: line, duration: '4:00' };
  });
}

export const UploadAlbumModal: React.FC<UploadAlbumModalProps> = ({
  isOpen,
  editingAlbum,
  onClose,
  onSaveAlbum,
}) => {
  const { t } = useI18n();
  const [title, setTitle] = useState(editingAlbum?.title ?? '');
  const [artist, setArtist] = useState(editingAlbum?.artist ?? '');
  const [year, setYear] = useState(editingAlbum?.year ?? String(new Date().getFullYear()));
  const [genre, setGenre] = useState(editingAlbum?.genre ?? 'Independent / Vinyl');
  const [label, setLabel] = useState(editingAlbum?.label ?? 'Private Pressing');
  const [catalogNo, setCatalogNo] = useState(
    editingAlbum?.catalogNo ?? `PR-${Math.floor(100 + Math.random() * 899)}`
  );
  const [vinylFinish, setVinylFinish] = useState<VinylFinish>(editingAlbum?.vinylFinish ?? 'black-180g');
  const [jacketFinish, setJacketFinish] = useState<JacketFinish>(editingAlbum?.jacketFinish ?? 'matte-linen');
  const [notes, setNotes] = useState(editingAlbum?.notes ?? '');
  const [tracksText, setTracksText] = useState(
    editingAlbum
      ? editingAlbum.tracks.map((t) => `${t.title} - ${t.duration}`).join('\n')
      : 'Opening Overture - 4:12\nVelvet Afternoon - 5:04\nCity Lights Groove - 3:56\nClosing Echo - 6:18'
  );

  const [coverUrl, setCoverUrl] = useState(editingAlbum?.coverUrl ?? '');
  const [backCoverUrl, setBackCoverUrl] = useState(editingAlbum?.backCoverUrl ?? '');
  const [audioUrl, setAudioUrl] = useState(editingAlbum?.audioUrl ?? '');
  const [uploadedTracks, setUploadedTracks] = useState<TrackItem[]>([]);
  const [audioSummary, setAudioSummary] = useState('');
  const [palette, setPalette] = useState<AlbumPalette>(
    editingAlbum?.palette ?? {
      primary: '#241e1a',
      secondary: '#14110f',
      accent: '#d9a441',
      textOnPrimary: '#f4efe6',
    }
  );
  const [isDragging, setIsDragging] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const backCoverInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const processCoverFile = async (file: File, isBack = false) => {
    const dataUrl = await compressImageFileToDataUrl(file, 1024);
    if (isBack) {
      setBackCoverUrl(dataUrl);
      return;
    }
    setCoverUrl(dataUrl);
    if (!title) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(base);
    }
    const img = await loadSafeImage(dataUrl);
    if (img) {
      setPalette(extractPaletteFromImage(img));
    }
  };

  const readAudioDuration = (url: string): Promise<string> =>
    new Promise((resolve) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => {
        const sec = Number.isFinite(a.duration) ? Math.round(a.duration) : 240;
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        resolve(`${m}:${String(s).padStart(2, '0')}`);
      };
      a.onerror = () => resolve('4:00');
      a.src = url;
    });

  const handleAudioFiles = async (files: File[]) => {
    const audioFiles = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|ogg)$/i.test(f.name));
    if (audioFiles.length === 0) return;

    audioFiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const built: TrackItem[] = [];
    for (let i = 0; i < audioFiles.length; i++) {
      const f = audioFiles[i];
      const blobUrl = URL.createObjectURL(f);
      const dur = await readAudioDuration(blobUrl);
      const cleanTitle = f.name
        .replace(/\.[^.]+$/, '')
        .replace(/^\d+[\s._-]+/, '')
        .trim();
      built.push({
        number: i + 1,
        title: cleanTitle || `Track ${i + 1}`,
        duration: dur,
        audioUrl: blobUrl,
      });
    }
    setUploadedTracks(built);
    setAudioUrl(built[0].audioUrl || '');
    setAudioSummary(built.length === 1 ? audioFiles[0].name : `${built.length} audio tracks loaded`);
    setTracksText(built.map((t) => `${t.title} - ${t.duration}`).join('\n'));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    const audFiles = files.filter((f) => f.type.startsWith('audio/'));
    if (imgFile) void processCoverFile(imgFile, false);
    if (audFiles.length > 0) void handleAudioFiles(audFiles);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = title.trim() || 'Untitled Custom LP';
    const finalArtist = artist.trim() || 'Private Collector';

    let finalCover = coverUrl;
    if (!finalCover) {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 1024;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = palette.primary;
      ctx.fillRect(0, 0, 1024, 1024);
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(80, 80, 864, 864);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(512, 430, 190, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.primary;
      ctx.beginPath();
      ctx.arc(512, 430, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.textOnPrimary;
      ctx.font = 'bold 58px Georgia, serif';
      ctx.fillText(finalTitle, 96, 820, 832);
      ctx.fillStyle = palette.accent;
      ctx.font = '600 28px system-ui, sans-serif';
      ctx.fillText(finalArtist.toUpperCase(), 96, 878, 832);
      finalCover = c.toDataURL('image/jpeg', 0.92);
    }

    const parsedTracks = parseTracks(tracksText, finalTitle).map((t, idx) => ({
      ...t,
      audioUrl: uploadedTracks[idx]?.audioUrl ?? editingAlbum?.tracks[idx]?.audioUrl,
      previewUrl: editingAlbum?.tracks[idx]?.previewUrl,
      neteaseId: editingAlbum?.tracks[idx]?.neteaseId,
    }));

    const record: AlbumRecord = {
      id: editingAlbum?.id ?? `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: finalTitle,
      artist: finalArtist,
      year: year.trim() || '2026',
      genre: genre.trim() || 'Custom Vinyl',
      label: label.trim() || 'Private Pressing',
      catalogNo: catalogNo.trim() || 'LP-001',
      coverUrl: finalCover,
      backCoverUrl: backCoverUrl || undefined,
      vinylFinish,
      jacketFinish,
      palette,
      tracks: parsedTracks,
      audioUrl: audioUrl || undefined,
      source: editingAlbum?.source ?? 'uploaded',
      neteaseId: editingAlbum?.neteaseId,
      neteaseType: editingAlbum?.neteaseType,
      notes: notes.trim() || 'Custom user-uploaded cover artwork and vinyl pressing.',
      createdAt: editingAlbum?.createdAt ?? Date.now(),
    };

    onSaveAlbum(record);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel upload-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Disc3 size={20} className="accent-text" />
            <div>
              <h2>{editingAlbum ? t('editAlbumTitle') : t('uploadAlbumTitle')}</h2>
              <p>{t('uploadAlbumSub')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close upload modal">
            <X size={18} />
          </button>
        </div>

        <form className="upload-form" onSubmit={handleSubmit}>
          <div className="upload-columns">
            <div className="upload-left">
              <div
                className={`cover-dropzone ${isDragging ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => coverInputRef.current?.click()}
              >
                {coverUrl ? (
                  <img src={coverUrl} alt="Cover preview" className="cover-preview-img" />
                ) : (
                  <div className="dropzone-placeholder">
                    <ImagePlus size={34} />
                    <span>{t('dropCoverPrompt')}</span>
                    <small>{t('dropCoverSub')}</small>
                  </div>
                )}
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processCoverFile(file, false);
                  }}
                />
              </div>

              <div className="upload-sub-actions">
                <button
                  type="button"
                  className="btn-secondary small"
                  onClick={() => backCoverInputRef.current?.click()}
                >
                  <Upload size={13} />
                  {backCoverUrl ? t('backCoverReady') : t('uploadBackCover')}
                </button>
                <input
                  ref={backCoverInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processCoverFile(file, true);
                  }}
                />

                <button
                  type="button"
                  className="btn-secondary small"
                  onClick={() => audioInputRef.current?.click()}
                >
                  <Music size={13} />
                  {audioSummary
                    ? `Audio: ${audioSummary}`
                    : audioUrl
                      ? t('audioLinked')
                      : t('uploadAudioMulti')}
                </button>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    const list = Array.from(e.target.files ?? []);
                    if (list.length > 0) void handleAudioFiles(list);
                  }}
                />
              </div>

              <div className="palette-strip">
                <span>{t('extractedPalette')}</span>
                <div className="swatches">
                  <span style={{ background: palette.primary }} title="Primary" />
                  <span style={{ background: palette.secondary }} title="Secondary" />
                  <span style={{ background: palette.accent }} title="Accent" />
                </div>
              </div>
            </div>

            <div className="upload-right">
              <div className="form-grid-2">
                <label className="field">
                  <span>{t('albumTitle')}</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. After Hours / Discovery"
                  />
                </label>
                <label className="field">
                  <span>{t('artistBand')}</span>
                  <input
                    type="text"
                    required
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    placeholder="e.g. The Weeknd"
                  />
                </label>
                <label className="field">
                  <span>{t('releaseYear')}</span>
                  <input type="text" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2024" />
                </label>
                <label className="field">
                  <span>{t('genre')}</span>
                  <input type="text" value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="Jazz / Synthwave" />
                </label>
                <label className="field">
                  <span>{t('recordLabel')}</span>
                  <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label className="field">
                  <span>{t('catalogNo')}</span>
                  <input type="text" value={catalogNo} onChange={(e) => setCatalogNo(e.target.value)} />
                </label>
              </div>

              <div className="field">
                <span>{t('vinylPressingShader')}</span>
                <div className="vinyl-swatch-grid">
                  {VINYL_FINISHES.map((vf) => (
                    <button
                      type="button"
                      key={vf.value}
                      className={`swatch-option ${vinylFinish === vf.value ? 'active' : ''}`}
                      onClick={() => setVinylFinish(vf.value)}
                    >
                      <span className="swatch-dot" style={{ background: vf.color }} />
                      <span>{t(vf.key)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span>{t('jacketPaperStock')}</span>
                <select value={jacketFinish} onChange={(e) => setJacketFinish(e.target.value as JacketFinish)}>
                  {JACKET_FINISHES.map((jf) => (
                    <option key={jf.value} value={jf.value}>
                      {t(jf.key)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>{t('tracklistLabel')}</span>
                <textarea
                  rows={4}
                  value={tracksText}
                  onChange={(e) => setTracksText(e.target.value)}
                />
              </label>

              <label className="field">
                <span>{t('collectorNotes')}</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="First pressing details, mastering notes..."
                />
              </label>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t('cancel')}
            </button>
            <button type="submit" className="btn-primary">
              <Disc3 size={16} />
              {editingAlbum ? t('saveModel') : t('pressAndAdd')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
