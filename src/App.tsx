import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Disc3,
  Globe,
  Grid2x2,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AlbumRecord, ShelfLayoutMode, ShelfMaterialTheme } from './types/album';
import { CURATED_ALBUMS } from './data/curatedAlbums';
import { VinylShelfEngine, type RenderQualityMode } from './three/VinylShelfEngine';
import { VinylAudioEngine, type PlaybackSnapshot } from './audio/VinylAudioEngine';
import {
  compressImageFileToDataUrl,
  loadPreferences,
  loadStoredAlbums,
  saveAllAlbums,
  savePreferences,
} from './storage/albumStorage';
import { extractPaletteFromImage, loadSafeImage } from './three/ProceduralTextures';
import { SearchModal } from './components/SearchModal';
import { UploadAlbumModal } from './components/UploadAlbumModal';
import { AlbumInspectorDrawer } from './components/AlbumInspectorDrawer';
import { TurntableBar } from './components/TurntableBar';

const THEME_OPTIONS: Array<{ id: ShelfMaterialTheme; label: string; color: string }> = [
  { id: 'walnut-brass', label: 'American Walnut & Brass', color: '#6b4228' },
  { id: 'obsidian-steel', label: 'Obsidian Wood & Steel', color: '#22242a' },
  { id: 'birch-silver', label: 'Nordic Birch & Silver', color: '#d4be9d' },
];

export function App() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VinylShelfEngine | null>(null);
  const audioRef = useRef<VinylAudioEngine | null>(null);

  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [theme, setTheme] = useState<ShelfMaterialTheme>('walnut-brass');
  const [layoutMode, setLayoutMode] = useState<ShelfLayoutMode>('collector-rack');
  const [qualityMode, setQualityMode] = useState<RenderQualityMode>('ultra');

  const [selectedAlbum, setSelectedAlbum] = useState<AlbumRecord | null>(null);
  const [hoveredAlbum, setHoveredAlbum] = useState<{
    album: AlbumRecord;
    x: number;
    y: number;
  } | null>(null);

  const [vinylPull, setVinylPull] = useState(0.62);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isInspectSpinning, setIsInspectSpinning] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTab, setSearchTab] = useState<'shelf' | 'online'>('shelf');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<AlbumRecord | null>(null);
  const [droppedFileAlbum, setDroppedFileAlbum] = useState<AlbumRecord | null>(null);
  const [isViewportDragging, setIsViewportDragging] = useState(false);

  const [playingAlbum, setPlayingAlbum] = useState<AlbumRecord | null>(null);
  const [playingTrackIdx, setPlayingTrackIdx] = useState(0);
  const [playback, setPlayback] = useState<PlaybackSnapshot>({
    isPlaying: false,
    progress: 0,
    currentTime: 0,
    duration: 30,
    isSynthesized: false,
  });
  const [volume, setVolume] = useState(0.75);
  const [crackleEnabled, setCrackleEnabled] = useState(true);

  const playAlbumRef = useRef<(album: AlbumRecord, trackIdx?: number) => void>(() => {});
  const toggleTurntableRef = useRef<() => void>(() => {});

  const handlePlayAlbum = useCallback((album: AlbumRecord, trackIdx = 0) => {
    setPlayingAlbum(album);
    setPlayingTrackIdx(trackIdx);
    const track = album.tracks[trackIdx];
    void audioRef.current?.playAlbumTrack(album, track);
  }, []);

  playAlbumRef.current = handlePlayAlbum;
  toggleTurntableRef.current = () => {
    if (playingAlbum) {
      audioRef.current?.togglePause();
    } else {
      const target = selectedAlbum ?? albums[0];
      if (target) handlePlayAlbum(target, 0);
    }
  };

  useEffect(() => {
    let active = true;

    const audio = new VinylAudioEngine(
      (snap) => {
        if (active) setPlayback(snap);
      },
      () => {
        if (!active) return;
        setPlayback((prev) => ({ ...prev, isPlaying: false, progress: 0, currentTime: 0 }));
      }
    );
    audioRef.current = audio;

    if (viewportRef.current) {
      const engine = new VinylShelfEngine(viewportRef.current, {
        onHoverAlbum: (album, pos) => {
          if (!active) return;
          if (album && pos) {
            setHoveredAlbum({ album, x: pos.x, y: pos.y });
          } else {
            setHoveredAlbum(null);
          }
        },
        onSelectAlbum: (album) => {
          if (!active) return;
          setSelectedAlbum(album);
          setIsFlipped(false);
          setIsInspectSpinning(false);
        },
        onPlayAlbum: (album) => {
          if (!active) return;
          playAlbumRef.current(album, 0);
        },
        onToggleTurntable: () => {
          if (!active) return;
          toggleTurntableRef.current();
        },
        onInspectPullChange: (amount) => {
          if (!active) return;
          setVinylPull(amount);
        },
      });
      engineRef.current = engine;
    }

    void Promise.all([loadStoredAlbums(), loadPreferences()]).then(([storedAlbums, prefs]) => {
      if (!active) return;
      setAlbums(storedAlbums);
      setTheme(prefs.theme);
      setLayoutMode(prefs.layoutMode);
      engineRef.current?.setTheme(prefs.theme);
      engineRef.current?.setLayoutMode(prefs.layoutMode);
      engineRef.current?.setAlbums(storedAlbums);
      setLoaded(true);
    });

    return () => {
      active = false;
      engineRef.current?.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    engineRef.current?.setAlbums(albums);
    void saveAllAlbums(albums);
    if (selectedAlbum) {
      const updated = albums.find((a) => a.id === selectedAlbum.id) ?? null;
      setSelectedAlbum(updated);
    }
    if (playingAlbum) {
      const updatedPlay = albums.find((a) => a.id === playingAlbum.id) ?? null;
      if (!updatedPlay) {
        audioRef.current?.stop();
        setPlayingAlbum(null);
      }
    }
  }, [albums, loaded]);

  useEffect(() => {
    engineRef.current?.setPlaybackState(playingAlbum, playback.isPlaying, playback.progress);
  }, [playingAlbum, playback.isPlaying, playback.progress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          setSearchOpen(false);
          setUploadOpen(false);
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setSearchTab('shelf');
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (uploadOpen) setUploadOpen(false);
        else if (selectedAlbum) engineRef.current?.selectAlbum(null);
      } else if (e.key === ' ' && playingAlbum) {
        e.preventDefault();
        audioRef.current?.togglePause();
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && selectedAlbum && albums.length > 1) {
        const idx = albums.findIndex((a) => a.id === selectedAlbum.id);
        if (idx >= 0) {
          const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + albums.length) % albums.length;
          engineRef.current?.selectAlbum(albums[nextIdx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, uploadOpen, selectedAlbum, playingAlbum, albums]);

  const handleChangeTheme = (nextTheme: ShelfMaterialTheme) => {
    setTheme(nextTheme);
    engineRef.current?.setTheme(nextTheme);
    void savePreferences({ theme: nextTheme, layoutMode });
  };

  const handleChangeLayout = (nextMode: ShelfLayoutMode) => {
    setLayoutMode(nextMode);
    engineRef.current?.setLayoutMode(nextMode);
    void savePreferences({ theme, layoutMode: nextMode });
  };

  const handleSaveAlbum = (record: AlbumRecord) => {
    setAlbums((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      if (exists) {
        return prev.map((a) => (a.id === record.id ? record : a));
      }
      return [record, ...prev];
    });
    setTimeout(() => {
      engineRef.current?.selectAlbum(record.id);
    }, 80);
  };

  const handleDeleteAlbum = (albumId: string) => {
    setAlbums((prev) => prev.filter((a) => a.id !== albumId));
    if (selectedAlbum?.id === albumId) {
      engineRef.current?.selectAlbum(null);
    }
  };

  const handleResetDemoShelf = () => {
    setAlbums(CURATED_ALBUMS);
    engineRef.current?.selectAlbum(null);
    engineRef.current?.flyToPreset('overview');
  };

  const handleViewportDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsViewportDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    const coverData = await compressImageFileToDataUrl(file, 1024);
    const img = await loadSafeImage(coverData);
    const palette = img
      ? extractPaletteFromImage(img)
      : { primary: '#241e1a', secondary: '#14110f', accent: '#d9a441', textOnPrimary: '#f4efe6' };

    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    setDroppedFileAlbum({
      id: `custom-${Date.now().toString(36)}`,
      title: cleanName || 'Custom Vinyl LP',
      artist: 'My Collection',
      year: String(new Date().getFullYear()),
      genre: 'Custom LP',
      label: 'Private Pressing',
      catalogNo: `PR-${Math.floor(100 + Math.random() * 899)}`,
      coverUrl: coverData,
      vinylFinish: 'black-180g',
      jacketFinish: 'matte-linen',
      palette,
      tracks: [
        { number: 1, title: `${cleanName} (Side A)`, duration: '4:15' },
        { number: 2, title: 'Warm Analog Groove', duration: '5:02' },
      ],
      source: 'uploaded',
      createdAt: Date.now(),
    });
    setEditingAlbum(null);
    setUploadOpen(true);
  };

  const tooltipX = hoveredAlbum ? Math.min(window.innerWidth - 295, hoveredAlbum.x + 16) : 0;
  const tooltipY = hoveredAlbum ? Math.min(window.innerHeight - 96, Math.max(76, hoveredAlbum.y - 24)) : 0;

  return (
    <div
      className="studio-shell"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsViewportDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsViewportDragging(false);
      }}
      onDrop={(e) => void handleViewportDrop(e)}
    >
      {/* 3D WebGL Viewport */}
      <div ref={viewportRef} className="canvas-viewport" />

      {/* Top Floating HUD */}
      <header className="top-hud">
        <div className="hud-group brand-pill">
          <div className="brand-title">
            <span className="brand-dot" />
            <span>AURALIS 3D</span>
          </div>
          <span className="count-badge">{albums.length} LPs</span>
        </div>

        <div className="hud-group">
          <button
            type="button"
            className="quick-search-trigger"
            onClick={() => {
              setSearchTab('shelf');
              setSearchOpen(true);
            }}
          >
            <Search size={14} />
            <span>Search shelf or online catalog...</span>
            <kbd>/</kbd>
          </button>

          <button
            type="button"
            className="btn-secondary small"
            onClick={() => {
              setSearchTab('online');
              setSearchOpen(true);
            }}
          >
            <Globe size={14} />
            Online Catalog
          </button>

          <button
            type="button"
            className="btn-primary small"
            onClick={() => {
              setEditingAlbum(null);
              setDroppedFileAlbum(null);
              setUploadOpen(true);
            }}
          >
            <Upload size={14} />
            Upload Album
          </button>
        </div>

        <div className="hud-group">
          <div className="segmented-control" role="group" aria-label="Shelf Layout Mode">
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'collector-rack' ? 'active' : ''}`}
              onClick={() => handleChangeLayout('collector-rack')}
            >
              <Layers size={13} />
              Collector Rack
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'front-gallery' ? 'active' : ''}`}
              onClick={() => handleChangeLayout('front-gallery')}
            >
              <Grid2x2 size={13} />
              Gallery Wall
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'turntable-stage' ? 'active' : ''}`}
              onClick={() => handleChangeLayout('turntable-stage')}
            >
              <Disc3 size={13} />
              Turntable Stage
            </button>
          </div>

          <div className="theme-dots" aria-label="Shelf Material Theme">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`theme-dot ${theme === t.id ? 'active' : ''}`}
                style={{ background: t.color }}
                title={t.label}
                onClick={() => handleChangeTheme(t.id)}
                aria-label={t.label}
              />
            ))}
          </div>

          <button
            type="button"
            className="icon-btn"
            title="Reset 3D Camera View"
            aria-label="Reset 3D Camera View"
            onClick={() => {
              engineRef.current?.selectAlbum(null);
              engineRef.current?.flyToPreset(layoutMode === 'front-gallery' ? 'gallery' : 'overview');
            }}
          >
            <Camera size={15} />
          </button>
        </div>
      </header>

      {/* Hover Peek Tooltip */}
      {hoveredAlbum && hoveredAlbum.album.id !== selectedAlbum?.id && (
        <div
          className="hover-tooltip"
          style={{ left: `${tooltipX}px`, top: `${tooltipY}px` }}
        >
          <img src={hoveredAlbum.album.coverUrl} alt={hoveredAlbum.album.title} />
          <div>
            <div className="hover-tooltip-title">{hoveredAlbum.album.title}</div>
            <div className="hover-tooltip-sub">
              {hoveredAlbum.album.artist} · {hoveredAlbum.album.year}
            </div>
            <div className="hover-tooltip-hint">Click to inspect · Double-click to spin</div>
          </div>
        </div>
      )}

      {/* Right Album Inspector Drawer */}
      <AlbumInspectorDrawer
        album={selectedAlbum}
        vinylPull={vinylPull}
        isFlipped={isFlipped}
        isSpinning={isInspectSpinning}
        playingAlbumId={playingAlbum?.id ?? null}
        playingTrackIndex={playingTrackIdx}
        isPlaying={playback.isPlaying}
        onChangeVinylPull={(val) => {
          setVinylPull(val);
          engineRef.current?.setInspectVinylPull(val);
        }}
        onToggleFlip={() => {
          const next = !isFlipped;
          setIsFlipped(next);
          engineRef.current?.setInspectFlipped(next);
        }}
        onToggleSpin={() => {
          const next = !isInspectSpinning;
          setIsInspectSpinning(next);
          engineRef.current?.setInspectSpinning(next);
        }}
        onPlayAlbum={handlePlayAlbum}
        onEditAlbum={(alb) => {
          setEditingAlbum(alb);
          setDroppedFileAlbum(null);
          setUploadOpen(true);
        }}
        onDeleteAlbum={handleDeleteAlbum}
        onReturnToShelf={() => engineRef.current?.selectAlbum(null)}
      />

      {/* Bottom Turntable Audio Bar */}
      <TurntableBar
        album={playingAlbum}
        trackIndex={playingTrackIdx}
        isPlaying={playback.isPlaying}
        progress={playback.progress}
        currentTime={playback.currentTime}
        duration={playback.duration}
        isSynthesized={playback.isSynthesized}
        volume={volume}
        crackleEnabled={crackleEnabled}
        onTogglePlay={() => audioRef.current?.togglePause()}
        onPrevTrack={() => {
          if (!playingAlbum) return;
          const next = (playingTrackIdx - 1 + playingAlbum.tracks.length) % playingAlbum.tracks.length;
          handlePlayAlbum(playingAlbum, next);
        }}
        onNextTrack={() => {
          if (!playingAlbum) return;
          const next = (playingTrackIdx + 1) % playingAlbum.tracks.length;
          handlePlayAlbum(playingAlbum, next);
        }}
        onSeek={(p) => audioRef.current?.seek(p)}
        onChangeVolume={(v) => {
          setVolume(v);
          audioRef.current?.setVolume(v);
        }}
        onToggleCrackle={() => {
          const next = !crackleEnabled;
          setCrackleEnabled(next);
          audioRef.current?.setCrackleEnabled(next);
        }}
        onFocusTurntable={() => {
          engineRef.current?.flyToPreset('turntable');
        }}
      />

      {/* Quick corner helpers */}
      <div className="bottom-left-hints">
        <button
          type="button"
          className="hint-chip"
          onClick={() => engineRef.current?.flyToPreset('lower-shelf')}
        >
          Lower Shelf View
        </button>
        <button
          type="button"
          className="hint-chip"
          onClick={() => {
            const next: RenderQualityMode = qualityMode === 'ultra' ? 'balanced' : 'ultra';
            setQualityMode(next);
            engineRef.current?.setQualityMode(next);
          }}
          title="Toggle 3D Render Resolution"
        >
          <Sparkles size={12} /> {qualityMode === 'ultra' ? 'Ultra PBR' : 'Balanced'}
        </button>
        <button
          type="button"
          className="hint-chip"
          onClick={handleResetDemoShelf}
          title="Restore Default Curated Collection"
        >
          <RotateCcw size={12} /> Reset Curated Set
        </button>
      </div>

      {/* Dual-mode Search Modal */}
      <SearchModal
        isOpen={searchOpen}
        initialTab={searchTab}
        shelfAlbums={albums}
        onClose={() => {
          setSearchOpen(false);
          engineRef.current?.setSearchMatches(null);
        }}
        onSelectShelfAlbum={(album) => {
          engineRef.current?.selectAlbum(album.id);
        }}
        onPlayShelfAlbum={(album) => {
          engineRef.current?.selectAlbum(album.id);
          handlePlayAlbum(album, 0);
        }}
        onShelfHighlightChange={(ids) => {
          engineRef.current?.setSearchMatches(ids);
        }}
        onAddOnlineAlbum={handleSaveAlbum}
      />

      {/* Upload / Edit Album Modal */}
      <UploadAlbumModal
        key={editingAlbum?.id ?? droppedFileAlbum?.id ?? (uploadOpen ? 'new' : 'closed')}
        isOpen={uploadOpen}
        editingAlbum={editingAlbum ?? droppedFileAlbum}
        onClose={() => {
          setUploadOpen(false);
          setEditingAlbum(null);
          setDroppedFileAlbum(null);
        }}
        onSaveAlbum={handleSaveAlbum}
      />

      {/* Viewport File Drop Cue */}
      {isViewportDragging && (
        <div className="viewport-drop-overlay">
          <Upload size={44} />
          <h3>Drop album cover art to press onto a 3D vinyl record</h3>
        </div>
      )}
    </div>
  );
}

export default App;
