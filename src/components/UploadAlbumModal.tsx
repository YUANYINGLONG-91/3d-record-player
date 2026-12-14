import React, { useRef, useState } from 'react';
import { Disc3, ImagePlus, Music, Upload, X } from 'lucide-react';
import type { AlbumPalette, AlbumRecord, JacketFinish, TrackItem, VinylFinish } from '../types/album';
import { extractPaletteFromImage, loadSafeImage } from '../three/ProceduralTextures';
import { compressImageFileToDataUrl } from '../storage/albumStorage';

interface UploadAlbumModalProps {
  isOpen: boolean;
  editingAlbum?: AlbumRecord | null;
  onClose: () => void;
  onSaveAlbum: (album: AlbumRecord) => void;
}

const VINYL_FINISHES: Array<{ value: VinylFinish; label: string; color: string }> = [
  { value: 'black-180g', label: '180g Classic Black', color: '#141418' },
  { value: 'ruby-red', label: 'Translucent Ruby Red', color: '#8f1323' },
  { value: 'cobalt-blue', label: 'Deep Cobalt Blue', color: '#16499c' },
  { value: 'amber-gold', label: 'Amber Gold', color: '#c47619' },
  { value: 'mint-cream', label: 'Mint Cream', color: '#9fc7b2' },
  { value: 'frosted-clear', label: 'Frosted Clear', color: '#cad8de' },
];

const JACKET_FINISHES: Array<{ value: JacketFinish; label: string }> = [
  { value: 'matte-linen', label: 'Matte Linen Stock' },
  { value: 'semi-gloss', label: 'Semi-Gloss Laminated' },
  { value: 'kraft-board', label: 'Vintage Kraft Board' },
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
  const [audioName, setAudioName] = useState('');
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

  const handleAudioFile = (file: File) => {
    const blobUrl = URL.createObjectURL(file);
    setAudioUrl(blobUrl);
    setAudioName(file.name);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    const audFile = files.find((f) => f.type.startsWith('audio/'));
    if (imgFile) void processCoverFile(imgFile, false);
    if (audFile) handleAudioFile(audFile);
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
      tracks: parseTracks(tracksText, finalTitle),
      audioUrl: audioUrl || undefined,
      source: 'uploaded',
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
              <h2>{editingAlbum ? 'Edit Album & Pressing Finish' : 'Upload Custom Album & Cover Art'}</h2>
              <p>Drag & drop cover artwork (PNG/JPG/WebP) and optional audio (MP3/WAV/FLAC); spine and label palette auto-extract</p>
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
                    <span>Click or drop album cover art</span>
                    <small>Recommended: 1:1 high-res square image</small>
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
                  {backCoverUrl ? 'Back Cover Ready (Replace)' : 'Optional: Upload Back Cover'}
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
                  {audioName ? `Audio: ${audioName}` : audioUrl ? 'Audio Linked (Replace)' : 'Optional: Upload Audio Track'}
                </button>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAudioFile(file);
                  }}
                />
              </div>

              <div className="palette-strip">
                <span>Extracted Sleeve & Label Palette:</span>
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
                  <span>Album Title *</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. After Hours / Discovery"
                  />
                </label>
                <label className="field">
                  <span>Artist / Band *</span>
                  <input
                    type="text"
                    required
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    placeholder="e.g. The Weeknd"
                  />
                </label>
                <label className="field">
                  <span>Release Year</span>
                  <input type="text" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2024" />
                </label>
                <label className="field">
                  <span>Genre</span>
                  <input type="text" value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="Jazz / Synthwave" />
                </label>
                <label className="field">
                  <span>Record Label</span>
                  <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label className="field">
                  <span>Catalog No. (Spine Print)</span>
                  <input type="text" value={catalogNo} onChange={(e) => setCatalogNo(e.target.value)} />
                </label>
              </div>

              <div className="field">
                <span>Vinyl Pressing Finish (PBR Shader)</span>
                <div className="vinyl-swatch-grid">
                  {VINYL_FINISHES.map((vf) => (
                    <button
                      type="button"
                      key={vf.value}
                      className={`swatch-option ${vinylFinish === vf.value ? 'active' : ''}`}
                      onClick={() => setVinylFinish(vf.value)}
                    >
                      <span className="swatch-dot" style={{ background: vf.color }} />
                      <span>{vf.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span>Jacket Paper Stock</span>
                <select value={jacketFinish} onChange={(e) => setJacketFinish(e.target.value as JacketFinish)}>
                  {JACKET_FINISHES.map((jf) => (
                    <option key={jf.value} value={jf.value}>
                      {jf.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Tracklist (one per line, "Title - Duration")</span>
                <textarea
                  rows={4}
                  value={tracksText}
                  onChange={(e) => setTracksText(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Collector Notes</span>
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
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <Disc3 size={16} />
              {editingAlbum ? 'Save & Refresh 3D Model' : 'Press & Add to 3D Shelf'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
