import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Grid2x2,
  Languages,
  Layers,
  Library,
  Loader2,
  Minus,
  Radio,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type {
  AlbumRecord,
  AmbientMixerLevels,
  CustomWindowBackground,
  MusicPlatformId,
  NeteaseUserProfile,
  PlaybackMode,
  QQUserProfile,
  RoomAmbianceMode,
  ShelfLayoutMode,
  ShelfMaterialTheme,
  SpotifyUserProfile,
  StageEnvironmentMode,
} from './types/album';
import {
  clearSavedCustomBackground,
  createImmediateCustomBackground,
  loadSavedCustomBackground,
  persistCustomBackgroundFile,
  updateCustomBackgroundRainFlag,
} from './services/customBackgroundStore';
import { CURATED_ALBUMS } from './data/curatedAlbums';
import { VinylShelfEngine, type RenderQualityMode } from './three/VinylShelfEngine';
import { VinylAudioEngine, type PlaybackSnapshot } from './audio/VinylAudioEngine';
import { findActiveLyricIndex, parseSyncedLyrics } from './audio/lyricsParser';
import {
  clearCustomLyricFontFromDb,
  DEFAULT_LYRICS_STUDIO_CONFIG,
  getSongCustomLrc,
  getSongLyricKey,
  getSongTimingOffset,
  loadCustomLyricFontFromDb,
  loadLyricsStudioConfig,
  resolveLyricFontStack,
  saveCustomLyricFontToDb,
  saveLyricsStudioConfig,
  setSongCustomLrc,
  setSongTimingOffset,
  type LyricsStudioConfig,
  type SpatialDisplayMode,
} from './types/lyricsStudio';
import {
  compressImageFileToDataUrl,
  loadPreferences,
  loadStoredAlbums,
  saveAllAlbums,
  savePreferences,
} from './storage/albumStorage';
import { extractPaletteFromImage, loadSafeImage } from './three/ProceduralTextures';
import { fetchNeteaseProfile } from './services/neteaseService';
import { fetchQqProfile } from './services/qqMusicService';
import { fetchSpotifyProfile, handleSpotifyWebCallbackIfPresent } from './services/spotifyService';
import {
  hydrateAlbumTracksIfNeeded,
  isPlatformAlbum,
  syncNeteaseAccountShelf,
  syncQqAccountShelf,
  syncSpotifyAccountShelf,
} from './services/accountShelfSync';
import {
  getPageForAlbumIndex,
  insertAlbumsPreservingPins,
  MAX_PINNED_SLOTS,
  normalizeShelfOrder,
  SHELF_PAGE_SIZE,
} from './utils/albumHelpers';
import { useI18n } from './i18n/I18nContext';
import { SearchModal } from './components/SearchModal';
import { UploadAlbumModal } from './components/UploadAlbumModal';
import { AlbumInspectorDrawer } from './components/AlbumInspectorDrawer';
import { LibraryDrawer } from './components/LibraryDrawer';
import { TurntableBar } from './components/TurntableBar';
import { MusicAccountsModal } from './components/MusicAccountsModal';
import { SharePosterModal } from './components/SharePosterModal';
import { SceneStudioPopover } from './components/SceneStudioPopover';
import { LyricsStudioPopover } from './components/LyricsStudioPopover';
import { buildAlbumFromLocalAudioFiles, extractDroppedFilesAndFolder } from './utils/localAudioParser';

const PLAYBACK_MODES: PlaybackMode[] = ['sequential', 'repeat-all', 'repeat-one', 'shuffle'];
const SPATIAL_LYRIC_DENSITIES: SpatialDisplayMode[] = ['triple', 'single', 'dual', 'cinema', 'off'];

export function App() {
  const { lang, toggleLang, t } = useI18n();
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VinylShelfEngine | null>(null);
  const audioRef = useRef<VinylAudioEngine | null>(null);

  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Multi-page 3D Shelf pagination (15 pristine records per page)
  const [currentPage, setCurrentPage] = useState(0);
  const pageDirectionRef = useRef<-1 | 0 | 1>(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [hydratingAlbumId, setHydratingAlbumId] = useState<string | null>(null);

  const [theme, setTheme] = useState<ShelfMaterialTheme>('walnut-brass');
  const [ambiance, setAmbiance] = useState<RoomAmbianceMode>('malibu-sunset');
  const [customBg, setCustomBg] = useState<CustomWindowBackground | null>(null);
  const [sceneStudioOpen, setSceneStudioOpen] = useState(false);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [dustCoverOpen, setDustCoverOpen] = useState(true);
  const [ambientMixer, setAmbientMixer] = useState<AmbientMixerLevels>({
    crackle: 0.55,
    rain: 0,
    fireplace: 0,
    ocean: 0,
  });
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

  // Modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTab, setSearchTab] = useState<'online' | 'shelf'>('online');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);

  // Connected music accounts
  const [neteaseProfile, setNeteaseProfile] = useState<NeteaseUserProfile | null>(null);
  const [qqProfile, setQqProfile] = useState<QQUserProfile | null>(null);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyUserProfile | null>(null);
  const [syncBanner, setSyncBanner] = useState<{ syncing: boolean; text: string } | null>(null);
  const syncTimerRef = useRef<number>(0);

  const [editingAlbum, setEditingAlbum] = useState<AlbumRecord | null>(null);
  const [droppedFileAlbum, setDroppedFileAlbum] = useState<AlbumRecord | null>(null);
  const [isViewportDragging, setIsViewportDragging] = useState(false);

  // Playback & v5.0 3D Vinyl Stage + MineRadio Spatial Floating Lyrics state
  const [playingAlbum, setPlayingAlbum] = useState<AlbumRecord | null>(null);
  const [playingTrackIdx, setPlayingTrackIdx] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('repeat-all');
  const [cinemaStageEnabled, setCinemaStageEnabled] = useState<boolean>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('vinylfm_cinema_stage_v5') : null;
    return saved !== '0';
  });
  const [stageEnvMode, setStageEnvMode] = useState<StageEnvironmentMode>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('vinylfm_stage_env_v6') : null;
    return saved === 'obsidian' ? 'obsidian' : 'dreamworld';
  });
  const [lyricsStudioConfig, setLyricsStudioConfig] = useState<LyricsStudioConfig>(() => loadLyricsStudioConfig());
  const [lyricsStudioOpen, setLyricsStudioOpen] = useState(false);
  const [customFontDataUrl, setCustomFontDataUrl] = useState<string | null>(null);
  const [lyricTimingOffset, setLyricTimingOffset] = useState(0);
  const [customLrcText, setCustomLrcText] = useState('');
  const [desktopLyricsOpen, setDesktopLyricsOpen] = useState(false);
  const [desktopLyricsLocked, setDesktopLyricsLocked] = useState(false);
  const [playback, setPlayback] = useState<PlaybackSnapshot>({
    isPlaying: false,
    loading: false,
    progress: 0,
    currentTime: 0,
    duration: 30,
    isSynthesized: false,
    streamSource: 'synth',
    lyrics: [],
  });
  const [volume, setVolume] = useState(0.75);
  const [crackleEnabled, setCrackleEnabled] = useState(true);

  const isDesktop = Boolean(typeof window !== 'undefined' && window.auralisDesktop?.isDesktop);
  const connectedCount = [neteaseProfile, qqProfile, spotifyProfile].filter(Boolean).length;

  const totalPages = Math.max(1, Math.ceil(albums.length / SHELF_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages - 1);
  const pageAlbums = useMemo(
    () => albums.slice(safePage * SHELF_PAGE_SIZE, (safePage + 1) * SHELF_PAGE_SIZE),
    [albums, safePage]
  );

  const albumsRef = useRef<AlbumRecord[]>(albums);
  albumsRef.current = albums;
  const playingAlbumRef = useRef<AlbumRecord | null>(playingAlbum);
  playingAlbumRef.current = playingAlbum;
  const safePageRef = useRef<number>(safePage);
  safePageRef.current = safePage;

  const activeTrack = playingAlbum
    ? playingAlbum.tracks[playingTrackIdx] ?? playingAlbum.tracks[0] ?? null
    : null;

  const activeSongKey = useMemo(
    () => getSongLyricKey(playingAlbum, activeTrack),
    [playingAlbum, activeTrack]
  );

  const effectiveLyrics = useMemo(() => {
    if (customLrcText.trim()) {
      const parsed = parseSyncedLyrics(customLrcText);
      if (parsed.length > 0) return parsed;
    }
    return playback.lyrics;
  }, [customLrcText, playback.lyrics]);

  // Restore saved per-song timing offset & custom LRC whenever active track changes
  useEffect(() => {
    const savedOffset = getSongTimingOffset(activeSongKey);
    const savedLrc = getSongCustomLrc(activeSongKey) || '';
    setLyricTimingOffset(savedOffset);
    setCustomLrcText(savedLrc);
    engineRef.current?.setLyricTimingOffset(savedOffset);
  }, [activeSongKey]);

  const updateLyricsStudioConfig = useCallback(
    (patch: Partial<LyricsStudioConfig>) => {
      setLyricsStudioConfig((prev) => {
        const next = { ...prev, ...patch };
        saveLyricsStudioConfig(next);
        engineRef.current?.setLyricsStudioConfig(next, Boolean(customFontDataUrl));
        return next;
      });
    },
    [customFontDataUrl]
  );

  const resetLyricsStudioConfig = useCallback(() => {
    const fresh = { ...DEFAULT_LYRICS_STUDIO_CONFIG };
    saveLyricsStudioConfig(fresh);
    setLyricsStudioConfig(fresh);
    engineRef.current?.setLyricsStudioConfig(fresh, Boolean(customFontDataUrl));
  }, [customFontDataUrl]);

  const handleUploadCustomLyricFont = useCallback(
    async (file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 26);
        const ok = await saveCustomLyricFontToDb(cleanName, dataUrl);
        if (ok) {
          setCustomFontDataUrl(dataUrl);
          setLyricsStudioConfig((prev) => {
            const next: LyricsStudioConfig = {
              ...prev,
              fontKey: 'custom',
              customFontName: cleanName,
            };
            saveLyricsStudioConfig(next);
            engineRef.current?.setLyricsStudioConfig(next, true);
            return next;
          });
        }
      };
      reader.readAsDataURL(file);
    },
    []
  );

  const handleClearCustomLyricFont = useCallback(async () => {
    await clearCustomLyricFontFromDb();
    setCustomFontDataUrl(null);
    setLyricsStudioConfig((prev) => {
      const next: LyricsStudioConfig = {
        ...prev,
        fontKey: prev.fontKey === 'custom' ? 'sans' : prev.fontKey,
        customFontName: '',
      };
      saveLyricsStudioConfig(next);
      engineRef.current?.setLyricsStudioConfig(next, false);
      return next;
    });
  }, []);

  const goToPage = useCallback((nextPage: number) => {
    const maxPage = Math.max(0, Math.ceil(albumsRef.current.length / SHELF_PAGE_SIZE) - 1);
    const clamped = Math.max(0, Math.min(maxPage, nextPage));
    const prev = safePageRef.current;
    if (clamped === prev) return;
    pageDirectionRef.current = clamped > prev ? 1 : -1;
    engineRef.current?.selectAlbum(null);
    setCurrentPage(clamped);
  }, []);

  const showSyncToast = useCallback((text: string, syncing: boolean) => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = 0;
    }
    setSyncBanner({ syncing, text });
    if (!syncing) {
      syncTimerRef.current = window.setTimeout(() => {
        setSyncBanner(null);
      }, 4800);
    }
  }, []);

  const hydrateAndUpdateAlbum = useCallback(async (album: AlbumRecord): Promise<AlbumRecord> => {
    const needsHydration =
      album.tracksLoaded === false ||
      ((album.source === 'netease-playlist' ||
        album.source === 'qq-playlist' ||
        album.source === 'spotify-playlist') &&
        album.tracks.length > 0 &&
        !album.tracks.some((tr) => Boolean(tr.coverUrl)));
    if (!needsHydration) return album;

    setHydratingAlbumId(album.id);
    try {
      const hydrated = await hydrateAlbumTracksIfNeeded(album);
      if (hydrated !== album) {
        setAlbums((prev) => prev.map((a) => (a.id === hydrated.id ? { ...hydrated, pinned: a.pinned, sortOrder: a.sortOrder } : a)));
      }
      return hydrated;
    } finally {
      setHydratingAlbumId((curr) => (curr === album.id ? null : curr));
    }
  }, []);

  const syncAccountToShelf = useCallback(
    async (
      platform: MusicPlatformId,
      profile: NeteaseUserProfile | QQUserProfile | SpotifyUserProfile
    ) => {
      showSyncToast(t('syncingAccount'), true);
      try {
        let synced: AlbumRecord[] = [];
        if (platform === 'netease') {
          synced = await syncNeteaseAccountShelf(profile as NeteaseUserProfile);
        } else if (platform === 'qqmusic') {
          synced = await syncQqAccountShelf(profile as QQUserProfile);
        } else {
          synced = await syncSpotifyAccountShelf(profile as SpotifyUserProfile);
        }

        if (synced.length > 0) {
          setAlbums((prev) => {
            const incomingIds = new Set(synced.map((a) => a.id));
            const kept = prev.filter(
              (a) =>
                a.source !== 'curated' &&
                !isPlatformAlbum(a, platform) &&
                !incomingIds.has(a.id)
            );
            return normalizeShelfOrder([...synced, ...kept]);
          });
          pageDirectionRef.current = 0;
          setCurrentPage(0);
          engineRef.current?.selectAlbum(null);
          engineRef.current?.flyToPreset('overview');
          const pages = Math.max(1, Math.ceil(synced.length / SHELF_PAGE_SIZE));
          showSyncToast(
            lang === 'zh'
              ? `已同步 ${synced.length} 张歌单与专辑（共 ${pages} 页 3D 架），喜欢的音乐已置顶`
              : `Synced ${synced.length} playlists & albums (${pages} shelf pages) — Liked Music pinned`,
            false
          );
        } else {
          setSyncBanner(null);
        }
      } catch {
        setSyncBanner(null);
      }
    },
    [showSyncToast, t, lang]
  );

  const handlePlatformSignOutCleanup = useCallback(
    (platform: MusicPlatformId, remainingConnected: boolean) => {
      setAlbums((prev) => {
        const next = prev.filter((a) => !isPlatformAlbum(a, platform));
        if (next.length === 0 && !remainingConnected) {
          return normalizeShelfOrder(CURATED_ALBUMS);
        }
        return normalizeShelfOrder(next);
      });
      setCurrentPage(0);
    },
    []
  );

  const handleNeteaseProfileChange = useCallback(
    (nextProf: NeteaseUserProfile | null) => {
      const wasSignedOut = !neteaseProfile;
      setNeteaseProfile(nextProf);
      if (nextProf && wasSignedOut) {
        setAccountsOpen(false);
        void syncAccountToShelf('netease', nextProf);
      } else if (!nextProf && neteaseProfile) {
        handlePlatformSignOutCleanup('netease', Boolean(qqProfile || spotifyProfile));
      }
    },
    [neteaseProfile, qqProfile, spotifyProfile, syncAccountToShelf, handlePlatformSignOutCleanup]
  );

  const handleQqProfileChange = useCallback(
    (nextProf: QQUserProfile | null) => {
      const wasSignedOut = !qqProfile;
      setQqProfile(nextProf);
      if (nextProf && wasSignedOut) {
        setAccountsOpen(false);
        void syncAccountToShelf('qqmusic', nextProf);
      } else if (!nextProf && qqProfile) {
        handlePlatformSignOutCleanup('qqmusic', Boolean(neteaseProfile || spotifyProfile));
      }
    },
    [qqProfile, neteaseProfile, spotifyProfile, syncAccountToShelf, handlePlatformSignOutCleanup]
  );

  const handleSpotifyProfileChange = useCallback(
    (nextProf: SpotifyUserProfile | null) => {
      const wasSignedOut = !spotifyProfile;
      setSpotifyProfile(nextProf);
      if (nextProf && wasSignedOut) {
        setAccountsOpen(false);
        void syncAccountToShelf('spotify', nextProf);
      } else if (!nextProf && spotifyProfile) {
        handlePlatformSignOutCleanup('spotify', Boolean(neteaseProfile || qqProfile));
      }
    },
    [spotifyProfile, neteaseProfile, qqProfile, syncAccountToShelf, handlePlatformSignOutCleanup]
  );

  const playAlbumRef = useRef<
    (album: AlbumRecord, trackIdx?: number, opts?: { dockToEasel?: boolean }) => void
  >(() => {});
  const toggleTurntableRef = useRef<() => void>(() => {});
  const handleTrackEndedRef = useRef<() => void>(() => {});
  const stepTrackRef = useRef<(dir: 1 | -1) => void>(() => {});
  const locateAndSelectRef = useRef<(album: AlbumRecord) => void>(() => {});
  const hydrateSelectRef = useRef<(album: AlbumRecord | null) => void>(() => {});

  const handlePlayAlbum = useCallback(
    (album: AlbumRecord, trackIdx = 0, opts: { dockToEasel?: boolean } = {}) => {
      const shouldDock = opts.dockToEasel !== false;
      const safeInitialIdx = Math.max(0, Math.min(Math.max(0, album.tracks.length - 1), trackIdx));

      // Immediately fly & dock the playing record straight onto the standalone Turntable Easel!
      if (shouldDock) {
        engineRef.current?.dockPlayingToEasel(album);
      }

      setPlayingAlbum(album);
      setPlayingTrackIdx(safeInitialIdx);

      void (async () => {
        const hydrated = await hydrateAndUpdateAlbum(album);
        const finalIdx = Math.max(0, Math.min(Math.max(0, hydrated.tracks.length - 1), trackIdx));
        setPlayingAlbum((curr) => (curr && curr.id === hydrated.id ? hydrated : curr));
        setPlayingTrackIdx(finalIdx);
        const track = hydrated.tracks[finalIdx];
        await audioRef.current?.playAlbumTrack(hydrated, track);
      })();
    },
    [hydrateAndUpdateAlbum]
  );

  playAlbumRef.current = handlePlayAlbum;

  const handleLocateAlbum = useCallback((album: AlbumRecord) => {
    const idx = albumsRef.current.findIndex((a) => a.id === album.id);
    if (idx < 0) return;
    const targetPage = getPageForAlbumIndex(idx);
    if (targetPage !== safePageRef.current) {
      pageDirectionRef.current = targetPage > safePageRef.current ? 1 : -1;
      setCurrentPage(targetPage);
    }
    engineRef.current?.selectAlbum(album.id);
  }, []);

  locateAndSelectRef.current = handleLocateAlbum;

  hydrateSelectRef.current = (album) => {
    setSelectedAlbum(album);
    setIsFlipped(false);
    setIsInspectSpinning(false);
    if (album) {
      void hydrateAndUpdateAlbum(album).then((hydrated) => {
        setSelectedAlbum((curr) => (curr && curr.id === hydrated.id ? hydrated : curr));
      });
    }
  };

  toggleTurntableRef.current = () => {
    if (playingAlbum) {
      audioRef.current?.togglePause();
    } else {
      const target = selectedAlbum ?? pageAlbums[0] ?? albums[0];
      if (target) handlePlayAlbum(target, 0, { dockToEasel: true });
    }
  };

  handleTrackEndedRef.current = () => {
    if (!playingAlbum || playingAlbum.tracks.length === 0) return;
    const len = playingAlbum.tracks.length;
    if (playbackMode === 'repeat-one') {
      handlePlayAlbum(playingAlbum, playingTrackIdx, { dockToEasel: false });
    } else if (playbackMode === 'shuffle') {
      const next = len > 1 ? Math.floor(Math.random() * len) : 0;
      handlePlayAlbum(playingAlbum, next, { dockToEasel: false });
    } else if (playingTrackIdx + 1 < len) {
      handlePlayAlbum(playingAlbum, playingTrackIdx + 1, { dockToEasel: false });
    } else if (playbackMode === 'repeat-all') {
      handlePlayAlbum(playingAlbum, 0, { dockToEasel: false });
    }
  };

  stepTrackRef.current = (dir) => {
    if (!playingAlbum || playingAlbum.tracks.length === 0) {
      const target = selectedAlbum ?? pageAlbums[0] ?? albums[0];
      if (target) handlePlayAlbum(target, 0, { dockToEasel: true });
      return;
    }
    const len = playingAlbum.tracks.length;
    const next = (playingTrackIdx + dir + len) % len;
    handlePlayAlbum(playingAlbum, next, { dockToEasel: false });
  };

  // Subscribe to Electron System Tray, Global Media Keys, & Desktop Floating Lyrics state
  useEffect(() => {
    const unsubMedia = window.auralisDesktop?.onMediaAction?.((action) => {
      if (action === 'toggle-play') toggleTurntableRef.current();
      else if (action === 'next') stepTrackRef.current(1);
      else if (action === 'prev') stepTrackRef.current(-1);
    });
    const unsubLyrics = window.auralisDesktop?.onDesktopLyricsState?.((open) => {
      setDesktopLyricsOpen(open);
    });
    const unsubLock = window.auralisDesktop?.onDesktopLyricsLockState?.((locked) => {
      setDesktopLyricsLocked(locked);
    });
    return () => {
      unsubMedia?.();
      unsubLyrics?.();
      unsubLock?.();
    };
  }, []);

  // Push live synced lyrics + full Lyrics Studio styling & FX to Electron Desktop Floating Lyrics window
  useEffect(() => {
    if (!isDesktop || !desktopLyricsOpen) return;
    const resolvedColors = engineRef.current?.getResolvedLyricColorsHex() ?? {
      primary: '#e8f1fb',
      highlight: '#fff1c2',
      glow: '#f4b95a',
    };
    const fontFamily = resolveLyricFontStack(lyricsStudioConfig.fontKey, Boolean(customFontDataUrl));
    const styleFields = {
      fontFamily,
      customFontDataUrl: lyricsStudioConfig.fontKey === 'custom' ? customFontDataUrl : null,
      fontWeight: lyricsStudioConfig.fontWeight,
      letterSpacing: lyricsStudioConfig.letterSpacing,
      primaryColor: resolvedColors.primary,
      highlightColor: resolvedColors.highlight,
      glowColor: resolvedColors.glow,
      sizeScale: lyricsStudioConfig.desktopSize,
      opacity: lyricsStudioConfig.desktopOpacity,
      linesMode: lyricsStudioConfig.desktopLines,
      align: lyricsStudioConfig.desktopAlign,
      highlightFollow: lyricsStudioConfig.desktopHighlightFollow,
      cinemaFx: lyricsStudioConfig.desktopCinemaFx,
      energy: playback.isPlaying ? audioRef.current?.getLiveEnergy() ?? 0 : 0,
    };

    if (!playingAlbum) {
      window.auralisDesktop?.updateDesktopLyrics?.({
        trackTitle: 'VinylFM',
        artist: '',
        line: lang === 'zh' ? 'VinylFM · 等待播放同步歌词' : 'VinylFM · Ready to spin',
        isPlaying: false,
        progressInLine: 1,
        ...styleFields,
      });
      return;
    }

    const tr = playingAlbum.tracks[playingTrackIdx] ?? playingAlbum.tracks[0];
    const lines = effectiveLyrics;
    const adjustedTime = Math.max(0, playback.currentTime + lyricTimingOffset);
    const idx = findActiveLyricIndex(lines, adjustedTime);
    const curr = idx >= 0 ? lines[idx] : lines[0];
    const next = idx >= 0 && idx + 1 < lines.length ? lines[idx + 1] : null;
    let progressInLine = 1;
    if (curr) {
      const start = curr.time;
      const end = next ? next.time : Math.max(playback.duration, start + 4.5);
      progressInLine = Math.max(0, Math.min(1, (adjustedTime - start) / Math.max(0.4, end - start)));
    }

    window.auralisDesktop?.updateDesktopLyrics?.({
      trackTitle: tr?.title || playingAlbum.title,
      artist: tr?.artist || playingAlbum.artist,
      line: curr?.text || `${tr?.title || playingAlbum.title} — ${tr?.artist || playingAlbum.artist}`,
      trans: lyricsStudioConfig.translationMode !== 'off' ? curr?.trans : undefined,
      nextLine: next?.text,
      isPlaying: playback.isPlaying,
      progressInLine,
      ...styleFields,
    });
  }, [
    isDesktop,
    desktopLyricsOpen,
    playingAlbum,
    playingTrackIdx,
    effectiveLyrics,
    lyricTimingOffset,
    playback.currentTime,
    playback.duration,
    playback.isPlaying,
    lyricsStudioConfig,
    customFontDataUrl,
    lang,
  ]);

  useEffect(() => {
    let active = true;

    const audio = new VinylAudioEngine(
      (snap) => {
        if (active) setPlayback(snap);
      },
      () => {
        if (active) handleTrackEndedRef.current();
      }
    );
    audioRef.current = audio;

    if (viewportRef.current) {
      const engine = new VinylShelfEngine(viewportRef.current, {
        onHoverAlbum: (album, pos) => {
          if (!active) return;
          if (album && pos) setHoveredAlbum({ album, x: pos.x, y: pos.y });
          else setHoveredAlbum(null);
        },
        onSelectAlbum: (album) => {
          if (!active) return;
          hydrateSelectRef.current(album);
        },
        onPlayAlbum: (album) => {
          if (!active) return;
          playAlbumRef.current(album, 0, { dockToEasel: true });
        },
        onInspectPlaying: () => {
          if (!active) return;
          if (playingAlbumRef.current) {
            locateAndSelectRef.current(playingAlbumRef.current);
          }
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
      engine.setEnergyProvider(() => audio.getLiveEnergy());
      engine.setCinemaStageEnabled(cinemaStageEnabled);
      engine.setStageEnvironmentMode(stageEnvMode);
      engine.setLyricsStudioConfig(lyricsStudioConfig, Boolean(customFontDataUrl));
      engineRef.current = engine;
    }

    void (async () => {
      await handleSpotifyWebCallbackIfPresent();
      const [storedAlbums, prefs, ncmProf, qqProf, spProf, savedCustomBg, savedFont] = await Promise.all([
        loadStoredAlbums(),
        loadPreferences(),
        fetchNeteaseProfile(),
        fetchQqProfile(),
        fetchSpotifyProfile(),
        loadSavedCustomBackground(),
        loadCustomLyricFontFromDb(),
      ]);
      if (!active) return;
      if (savedFont?.dataUrl) {
        setCustomFontDataUrl(savedFont.dataUrl);
        engineRef.current?.setLyricsStudioConfig(loadLyricsStudioConfig(), true);
      }
      if (savedCustomBg) {
        setCustomBg(savedCustomBg);
        engineRef.current?.setCustomBackground(savedCustomBg);
      }
      const savedMode = (localStorage.getItem('vinylfm_ambiance_v4') ??
        localStorage.getItem('auralis_ambiance_v3')) as RoomAmbianceMode | null;
      if (
        savedMode &&
        (['tokyo-rain', 'malibu-sunset', 'nordic-cabin', 'kyoto-sunny', 'neon-bar'].includes(savedMode) ||
          (savedMode === 'custom' && Boolean(savedCustomBg)))
      ) {
        setAmbiance(savedMode);
        engineRef.current?.setAmbiance(savedMode);
      }
      const normalized = normalizeShelfOrder(storedAlbums);
      setAlbums(normalized);
      setTheme(prefs.theme);
      setLayoutMode(prefs.layoutMode);
      setNeteaseProfile(ncmProf);
      setQqProfile(qqProf);
      setSpotifyProfile(spProf);
      engineRef.current?.setTheme(prefs.theme);
      engineRef.current?.setLayoutMode(prefs.layoutMode);
      engineRef.current?.setAlbums(normalized.slice(0, SHELF_PAGE_SIZE), 0);
      setLoaded(true);

      const onlyDefaultOrMissingPlatform = (plat: MusicPlatformId) =>
        !normalized.some((a) => isPlatformAlbum(a, plat));
      if (ncmProf && onlyDefaultOrMissingPlatform('netease')) {
        void syncAccountToShelf('netease', ncmProf);
      } else if (qqProf && onlyDefaultOrMissingPlatform('qqmusic')) {
        void syncAccountToShelf('qqmusic', qqProf);
      } else if (spProf && onlyDefaultOrMissingPlatform('spotify')) {
        void syncAccountToShelf('spotify', spProf);
      }
    })();

    return () => {
      active = false;
      engineRef.current?.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Clamp currentPage cleanly when albums shrink
  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(albums.length / SHELF_PAGE_SIZE) - 1);
    if (currentPage > maxPage) {
      pageDirectionRef.current = 0;
      setCurrentPage(maxPage);
    }
  }, [albums.length, currentPage]);

  // Persist full library to IndexedDB + push ONLY the active page's <= 15 albums to the 3D engine!
  useEffect(() => {
    if (!loaded) return;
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
      } else if (updatedPlay !== playingAlbum) {
        setPlayingAlbum(updatedPlay);
      }
    }
  }, [albums, loaded]);

  useEffect(() => {
    if (!loaded) return;
    const dir = pageDirectionRef.current;
    pageDirectionRef.current = 0;
    engineRef.current?.setAlbums(pageAlbums, dir);
  }, [pageAlbums, loaded]);

  // Push live playback state + timing + ACTUAL PLAYING TRACK to 3D Engine (Hero Vinyl Stage + Easel + Turntable + 3D Floating Lyrics!)
  useEffect(() => {
    engineRef.current?.setPlaybackState(
      playingAlbum,
      activeTrack,
      playback.isPlaying,
      playback.progress,
      playback.currentTime,
      playback.duration,
      playback.loading
    );
  }, [
    playingAlbum,
    activeTrack,
    playback.isPlaying,
    playback.loading,
    playback.progress,
    playback.currentTime,
    playback.duration,
  ]);

  useEffect(() => {
    engineRef.current?.setLyricsData(effectiveLyrics);
  }, [effectiveLyrics]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          setSearchOpen(false);
          setUploadOpen(false);
          setAccountsOpen(false);
          setLibraryOpen(false);
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setSearchTab('online');
        setSearchOpen(true);
      } else if (e.key === '[') {
        goToPage(safePage - 1);
      } else if (e.key === ']') {
        goToPage(safePage + 1);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (uploadOpen) setUploadOpen(false);
        else if (accountsOpen) setAccountsOpen(false);
        else if (posterOpen) setPosterOpen(false);
        else if (lyricsStudioOpen) setLyricsStudioOpen(false);
        else if (sceneStudioOpen) setSceneStudioOpen(false);
        else if (libraryOpen) setLibraryOpen(false);
        else if (selectedAlbum) engineRef.current?.selectAlbum(null);
      } else if (e.key === ' ' && playingAlbum) {
        e.preventDefault();
        audioRef.current?.togglePause();
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && selectedAlbum && albums.length > 1) {
        const idx = albums.findIndex((a) => a.id === selectedAlbum.id);
        if (idx >= 0) {
          const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + albums.length) % albums.length;
          handleLocateAlbum(albums[nextIdx]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    searchOpen,
    uploadOpen,
    accountsOpen,
    posterOpen,
    lyricsStudioOpen,
    sceneStudioOpen,
    libraryOpen,
    selectedAlbum,
    playingAlbum,
    albums,
    safePage,
    goToPage,
    handleLocateAlbum,
  ]);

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

  const handleChangeAmbiance = (nextMode: RoomAmbianceMode) => {
    setAmbiance(nextMode);
    localStorage.setItem('vinylfm_ambiance_v4', nextMode);
    localStorage.setItem('auralis_ambiance_v3', nextMode);
    engineRef.current?.setAmbiance(nextMode);
    const presetMixer: AmbientMixerLevels =
      nextMode === 'tokyo-rain'
        ? { crackle: ambientMixer.crackle, rain: 0.55, fireplace: 0, ocean: 0 }
        : nextMode === 'nordic-cabin'
          ? { crackle: ambientMixer.crackle, rain: 0, fireplace: 0.55, ocean: 0 }
          : nextMode === 'malibu-sunset'
            ? { crackle: ambientMixer.crackle, rain: 0, fireplace: 0, ocean: 0.35 }
            : nextMode === 'custom' && customBg?.rainOverlay
              ? { crackle: ambientMixer.crackle, rain: 0.45, fireplace: 0, ocean: 0 }
              : { crackle: ambientMixer.crackle, rain: 0, fireplace: 0, ocean: 0 };
    setAmbientMixer(presetMixer);
    audioRef.current?.setAmbientMixer(presetMixer);
  };

  const handleImportCustomBg = (file: File) => {
    const prevUrl = customBg?.url;
    const immediate = createImmediateCustomBackground(file, customBg?.rainOverlay ?? false);
    if (prevUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    setCustomBg(immediate);
    engineRef.current?.setCustomBackground(immediate);
    setAmbiance('custom');
    localStorage.setItem('vinylfm_ambiance_v4', 'custom');
    localStorage.setItem('auralis_ambiance_v3', 'custom');
    engineRef.current?.setAmbiance('custom');

    void persistCustomBackgroundFile(file, immediate).then((tintHex) => {
      setCustomBg((curr) => {
        if (!curr || curr.url !== immediate.url) return curr;
        engineRef.current?.setCustomTint(tintHex);
        return { ...curr, tintHex };
      });
    });
  };

  const handleClearCustomBg = async () => {
    const prevUrl = customBg?.url;
    await clearSavedCustomBackground();
    if (prevUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    setCustomBg(null);
    engineRef.current?.setCustomBackground(null);
    if (ambiance === 'custom') {
      handleChangeAmbiance('malibu-sunset');
    }
  };

  const handleToggleCustomRain = () => {
    if (!customBg) return;
    const nextRain = !customBg.rainOverlay;
    const updated = { ...customBg, rainOverlay: nextRain };
    setCustomBg(updated);
    engineRef.current?.setCustomRainOverlay(nextRain);
    void updateCustomBackgroundRainFlag(nextRain);
    handleChangeMixer({ rain: nextRain ? 0.5 : 0 });
  };

  const handleChangeMixer = (patch: Partial<AmbientMixerLevels>) => {
    setAmbientMixer((prev) => {
      const next = { ...prev, ...patch };
      audioRef.current?.setAmbientMixer(next);
      return next;
    });
  };

  const handleToggleBloom = () => {
    const next = !bloomEnabled;
    setBloomEnabled(next);
    engineRef.current?.setBloomEnabled(next);
  };

  const handleToggleDustCover = () => {
    const next = !dustCoverOpen;
    setDustCoverOpen(next);
    engineRef.current?.setDustCoverOpen(next);
  };

  const handleChangeStageEnvMode = (mode: StageEnvironmentMode) => {
    setStageEnvMode(mode);
    localStorage.setItem('vinylfm_stage_env_v6', mode);
    engineRef.current?.setStageEnvironmentMode(mode);
  };

  const handleTogglePin = useCallback(
    (albumId: string) => {
      setAlbums((prev) => {
        const target = prev.find((a) => a.id === albumId);
        if (!target) return prev;
        const willPin = !target.pinned;
        let next = prev.map((a) => ({ ...a }));

        if (willPin) {
          const currentPinned = next.filter((a) => a.pinned);
          if (currentPinned.length >= MAX_PINNED_SLOTS) {
            const toUnpinId = currentPinned[currentPinned.length - 1].id;
            next = next.map((a) => (a.id === toUnpinId ? { ...a, pinned: false } : a));
          }
          next = next.map((a) => (a.id === albumId ? { ...a, pinned: true } : a));
        } else {
          next = next.map((a) => (a.id === albumId ? { ...a, pinned: false } : a));
        }

        return normalizeShelfOrder(next);
      });
      showSyncToast(
        lang === 'zh' ? '已更新顶部英雄展台置顶' : 'Updated Top Hero Ledge pins',
        false
      );
    },
    [showSyncToast, lang]
  );

  const handleMoveAlbum = useCallback((albumId: string, dir: -1 | 1) => {
    setAlbums((prev) => {
      const idx = prev.findIndex((a) => a.id === albumId);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= prev.length) return prev;
      if (Boolean(prev[idx].pinned) !== Boolean(prev[swapIdx].pinned)) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[swapIdx];
      copy[swapIdx] = temp;
      return normalizeShelfOrder(copy);
    });
  }, []);

  const handleSaveAlbum = (record: AlbumRecord) => {
    const nextList = insertAlbumsPreservingPins(albumsRef.current, [record]);
    const targetIdx = nextList.findIndex((a) => a.id === record.id);
    const targetPage = getPageForAlbumIndex(targetIdx);
    pageDirectionRef.current = 0;
    setAlbums(nextList);
    setCurrentPage(targetPage);
    engineRef.current?.selectAlbum(record.id);
  };

  const handleAddAlbums = (
    incoming: AlbumRecord[],
    playFirst = false,
    focusTrackTitle?: string,
    focusNeteaseId?: number,
    focusQqMid?: string
  ) => {
    if (incoming.length === 0) return;
    const nextList = insertAlbumsPreservingPins(albumsRef.current, incoming);
    const first = incoming[0];
    const targetIdx = nextList.findIndex((a) => a.id === first.id);
    const targetPage = getPageForAlbumIndex(targetIdx);

    pageDirectionRef.current = 0;
    setAlbums(nextList);
    setCurrentPage(targetPage);

    if (playFirst) {
      let tIdx = 0;
      if (focusNeteaseId) {
        const found = first.tracks.findIndex((tr) => tr.neteaseId === focusNeteaseId);
        if (found >= 0) tIdx = found;
      } else if (focusQqMid) {
        const found = first.tracks.findIndex((tr) => tr.qqSongMid === focusQqMid);
        if (found >= 0) tIdx = found;
      } else if (focusTrackTitle) {
        const low = focusTrackTitle.toLowerCase();
        const found = first.tracks.findIndex((tr) => tr.title.toLowerCase().includes(low));
        if (found >= 0) tIdx = found;
      }
      handlePlayAlbum(first, tIdx, { dockToEasel: true });
    } else {
      engineRef.current?.selectAlbum(first.id);
    }
  };

  const handleDeleteAlbum = (albumId: string) => {
    setAlbums((prev) => normalizeShelfOrder(prev.filter((a) => a.id !== albumId)));
    if (selectedAlbum?.id === albumId) {
      engineRef.current?.selectAlbum(null);
    }
  };

  const handleResetDemoShelf = () => {
    pageDirectionRef.current = 0;
    setAlbums(normalizeShelfOrder(CURATED_ALBUMS));
    setCurrentPage(0);
    engineRef.current?.selectAlbum(null);
    engineRef.current?.flyToPreset('overview');
  };

  const handleViewportDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsViewportDragging(false);
    const { files, folderName } = await extractDroppedFilesAndFolder(e.dataTransfer);
    if (files.length === 0) return;

    const localAlbum = await buildAlbumFromLocalAudioFiles(files, folderName);
    if (localAlbum) {
      handleAddAlbums([localAlbum], true);
      showSyncToast(
        lang === 'zh'
          ? `已压制本地专辑《${localAlbum.title}》（${localAlbum.tracks.length} 首）并放到唱机展示架开播`
          : `Pressed local album "${localAlbum.title}" (${localAlbum.tracks.length} tracks) onto 3D vinyl`,
        false
      );
      return;
    }

    const file = files.find((f) => f.type.startsWith('image/'));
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

  const handleToggleDesktopLyrics = async () => {
    const next = await window.auralisDesktop?.toggleDesktopLyrics?.();
    if (typeof next === 'boolean') setDesktopLyricsOpen(next);
  };

  const themeOptions: Array<{ id: ShelfMaterialTheme; label: string; color: string }> = [
    { id: 'walnut-brass', label: t('themeWalnut'), color: '#6b4228' },
    { id: 'obsidian-steel', label: t('themeObsidian'), color: '#22242a' },
    { id: 'birch-silver', label: t('themeBirch'), color: '#d4be9d' },
  ];

  const tooltipX = hoveredAlbum ? Math.min(window.innerWidth - 295, hoveredAlbum.x + 16) : 0;
  const tooltipY = hoveredAlbum ? Math.min(window.innerHeight - 96, Math.max(76, hoveredAlbum.y - 24)) : 0;

  return (
    <div
      className={`studio-shell ${isDesktop ? 'desktop-app' : ''}`}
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
      {/* Desktop frameless drag strip */}
      {isDesktop && (
        <div className="desktop-titlebar">
          <div className="desktop-drag-zone">VINYLFM · 3D VINYL LISTENING ROOM</div>
          <div className="desktop-win-controls">
            <button type="button" onClick={() => window.auralisDesktop?.windowMinimize()} aria-label="Minimize">
              <Minus size={13} />
            </button>
            <button type="button" onClick={() => window.auralisDesktop?.windowMaximize()} aria-label="Maximize">
              <Square size={11} />
            </button>
            <button
              type="button"
              className="win-close"
              onClick={() => window.auralisDesktop?.windowClose()}
              aria-label="Close"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Smooth Boot Splash */}
      {!loaded && (
        <div className="boot-splash-overlay">
          <div className="boot-vinyl-spinner" />
          <span>VINYLFM</span>
        </div>
      )}

      {/* 3D WebGL Viewport */}
      <div ref={viewportRef} className="canvas-viewport" />

      {/* Top Floating HUD */}
      <header className={`top-hud ${isDesktop ? 'below-titlebar' : ''}`}>
        <div className="hud-group brand-pill">
          <div className="brand-title">
            <span className={`brand-vinyl-mark ${playback.isPlaying ? 'spinning' : ''}`} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <circle cx="12" cy="12" r="11" fill="#14110f" stroke="#e4a948" strokeWidth="1.4" />
                <circle cx="12" cy="12" r="8" fill="none" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="0.7" />
                <circle cx="12" cy="12" r="4.2" fill="#e4a948" />
                <circle cx="12" cy="12" r="1.4" fill="#14110f" />
              </svg>
            </span>
            <span>VinylFM</span>
          </div>
          <button
            type="button"
            className={`count-badge count-badge-btn ${libraryOpen ? 'active' : ''}`}
            onClick={() => setLibraryOpen((v) => !v)}
            title={lang === 'zh' ? '打开全部黑胶与歌单曲库管理' : 'Open Full Vinyl Library Manager'}
          >
            <Library size={11} />
            <span>{albums.length} LPs</span>
          </button>
        </div>

        {/* Prominent Center-Stage Online Search Pill */}
        <div className="hud-group search-centerpiece">
          <button
            type="button"
            className="hero-search-trigger"
            onClick={() => {
              setSearchTab('online');
              setSearchOpen(true);
            }}
          >
            <Search size={16} className="hero-search-icon" />
            <span>{t('searchPlaceholderShort')}</span>
            <kbd>/</kbd>
            <em className="hero-search-pill">{t('search')}</em>
          </button>

          <button
            type="button"
            className={`btn-netease small ${connectedCount > 0 ? 'connected' : ''}`}
            onClick={() => setAccountsOpen(true)}
          >
            <Radio size={14} />
            <span>
              {connectedCount > 0
                ? `${t('musicAccounts')} (${connectedCount})`
                : t('musicAccounts')}
            </span>
            {connectedCount > 0 && <span className="online-dot" />}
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
            {t('uploadAlbum')}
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
              {t('collectorRack')}
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'front-gallery' ? 'active' : ''}`}
              onClick={() => handleChangeLayout('front-gallery')}
            >
              <Grid2x2 size={13} />
              {t('galleryWall')}
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'turntable-stage' ? 'active' : ''}`}
              onClick={() => handleChangeLayout('turntable-stage')}
            >
              <Disc3 size={13} />
              {t('turntableStage')}
            </button>
          </div>

          <div className="theme-dots" aria-label="Shelf Material Theme">
            {themeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`theme-dot ${theme === opt.id ? 'active' : ''}`}
                style={{ background: opt.color }}
                title={opt.label}
                onClick={() => handleChangeTheme(opt.id)}
                aria-label={opt.label}
              />
            ))}
          </div>

          <button
            type="button"
            className="lang-toggle-btn"
            onClick={toggleLang}
            title="Switch Language (English / 中文)"
            aria-label="Switch Language"
          >
            <Languages size={13} />
            <span>{lang === 'en' ? '中文' : 'EN'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            title={t('resetCamera')}
            aria-label={t('resetCamera')}
            onClick={() => {
              engineRef.current?.selectAlbum(null);
              engineRef.current?.flyToPreset(layoutMode === 'front-gallery' ? 'gallery' : 'overview');
            }}
          >
            <Camera size={15} />
          </button>
        </div>
      </header>

      {/* Floating Account Auto-Sync Banner */}
      {syncBanner && (
        <div className={`sync-toast-banner ${isDesktop ? 'below-titlebar' : ''}`}>
          {syncBanner.syncing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
          <span>{syncBanner.text}</span>
        </div>
      )}

      {/* Left Full Library Drawer (Unlimited Collections, Pinning & Reordering) */}
      <LibraryDrawer
        isOpen={libraryOpen}
        albums={albums}
        playingAlbumId={playingAlbum?.id ?? null}
        selectedAlbumId={selectedAlbum?.id ?? null}
        onClose={() => setLibraryOpen(false)}
        onLocateAlbum={(alb) => {
          handleLocateAlbum(alb);
        }}
        onPlayAlbum={(alb) => {
          handlePlayAlbum(alb, 0, { dockToEasel: true });
        }}
        onTogglePin={handleTogglePin}
        onMoveAlbum={handleMoveAlbum}
        onDeleteAlbum={handleDeleteAlbum}
      />

      {/* Hover Peek Tooltip */}
      {hoveredAlbum && hoveredAlbum.album.id !== selectedAlbum?.id && (
        <div className="hover-tooltip" style={{ left: `${tooltipX}px`, top: `${tooltipY}px` }}>
          <img src={hoveredAlbum.album.coverUrl} alt={hoveredAlbum.album.title} />
          <div className="hover-tooltip-body">
            <div className="hover-tooltip-title">{hoveredAlbum.album.title}</div>
            <div className="hover-tooltip-sub">
              {hoveredAlbum.album.artist} · {hoveredAlbum.album.year}
            </div>
            <div className="hover-tooltip-meta">
              <span className="hover-genre-pill">{hoveredAlbum.album.genre}</span>
              <span>{hoveredAlbum.album.trackCount || hoveredAlbum.album.tracks.length} tracks</span>
            </div>
            <div className="hover-tooltip-hint">{t('hoverHint')}</div>
          </div>
        </div>
      )}

      {/* Right Album Inspector Drawer */}
      <AlbumInspectorDrawer
        album={selectedAlbum}
        vinylPull={vinylPull}
        isFlipped={isFlipped}
        isSpinning={isInspectSpinning}
        hydrating={Boolean(selectedAlbum && hydratingAlbumId === selectedAlbum.id)}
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
        onTogglePin={handleTogglePin}
        onPlayAlbum={(alb, tIdx) => handlePlayAlbum(alb, tIdx ?? 0, { dockToEasel: true })}
        onEditAlbum={(alb) => {
          setEditingAlbum(alb);
          setDroppedFileAlbum(null);
          setUploadOpen(true);
        }}
        onDeleteAlbum={handleDeleteAlbum}
        onReturnToShelf={() => engineRef.current?.selectAlbum(null)}
      />

      {/* 3D Shelf Paging Capsule (Shown when library exceeds 15 records) */}
      {totalPages > 1 && (
        <div
          className={`shelf-pager-pill ${selectedAlbum ? 'shifted-left' : ''}`}
          role="navigation"
          aria-label="3D Shelf Pages"
        >
          <button
            type="button"
            className="pager-arrow"
            disabled={safePage === 0}
            onClick={() => goToPage(safePage - 1)}
            title={`${t('prevPage')} ([)`}
            aria-label={t('prevPage')}
          >
            <ChevronLeft size={14} />
          </button>

          <div className="pager-dots">
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const pIdx =
                totalPages <= 7
                  ? i
                  : Math.min(totalPages - 7, Math.max(0, safePage - 3)) + i;
              return (
                <button
                  key={pIdx}
                  type="button"
                  className={`pager-dot ${pIdx === safePage ? 'active' : ''}`}
                  onClick={() => goToPage(pIdx)}
                  aria-label={`Page ${pIdx + 1}`}
                />
              );
            })}
          </div>

          <span className="pager-label">
            {lang === 'zh'
              ? `第 ${safePage + 1} / ${totalPages} 页`
              : `Page ${safePage + 1} / ${totalPages}`}
          </span>

          <button
            type="button"
            className="pager-arrow"
            disabled={safePage >= totalPages - 1}
            onClick={() => goToPage(safePage + 1)}
            title={`${t('nextPage')} (])`}
            aria-label={t('nextPage')}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}

      {/* Bottom Turntable Audio Bar */}
      <TurntableBar
        album={playingAlbum}
        trackIndex={playingTrackIdx}
        isPlaying={playback.isPlaying}
        loading={playback.loading}
        progress={playback.progress}
        currentTime={playback.currentTime}
        duration={playback.duration}
        streamSource={playback.streamSource}
        spatialLyricDensity={lyricsStudioConfig.displayMode}
        lyricsStudioOpen={lyricsStudioOpen}
        cinemaStageEnabled={cinemaStageEnabled}
        isDesktop={isDesktop}
        desktopLyricsOpen={desktopLyricsOpen}
        playbackMode={playbackMode}
        statusNotice={playback.statusNotice}
        volume={volume}
        crackleEnabled={crackleEnabled}
        onTogglePlay={() => audioRef.current?.togglePause()}
        onPrevTrack={() => {
          if (!playingAlbum) return;
          const next = (playingTrackIdx - 1 + playingAlbum.tracks.length) % playingAlbum.tracks.length;
          handlePlayAlbum(playingAlbum, next, { dockToEasel: false });
        }}
        onNextTrack={() => {
          if (!playingAlbum) return;
          const next =
            playbackMode === 'shuffle' && playingAlbum.tracks.length > 1
              ? Math.floor(Math.random() * playingAlbum.tracks.length)
              : (playingTrackIdx + 1) % playingAlbum.tracks.length;
          handlePlayAlbum(playingAlbum, next, { dockToEasel: false });
        }}
        onCyclePlaybackMode={() => {
          const idx = PLAYBACK_MODES.indexOf(playbackMode);
          setPlaybackMode(PLAYBACK_MODES[(idx + 1) % PLAYBACK_MODES.length]);
        }}
        onToggleLyricsStudio={() => {
          setSceneStudioOpen(false);
          setLyricsStudioOpen((v) => !v);
        }}
        onCycleSpatialLyricDensity={() => {
          const idx = SPATIAL_LYRIC_DENSITIES.indexOf(lyricsStudioConfig.displayMode);
          const next = SPATIAL_LYRIC_DENSITIES[(idx + 1) % SPATIAL_LYRIC_DENSITIES.length];
          updateLyricsStudioConfig({ displayMode: next });
        }}
        onToggleCinemaStage={() => {
          const next = !cinemaStageEnabled;
          setCinemaStageEnabled(next);
          localStorage.setItem('vinylfm_cinema_stage_v5', next ? '1' : '0');
          engineRef.current?.setCinemaStageEnabled(next);
        }}
        onToggleDesktopLyrics={isDesktop ? () => void handleToggleDesktopLyrics() : undefined}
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
          {t('lowerShelfView')}
        </button>
        <button
          type="button"
          className="hint-chip"
          onClick={() => {
            const next: RenderQualityMode = qualityMode === 'ultra' ? 'balanced' : 'ultra';
            setQualityMode(next);
            engineRef.current?.setQualityMode(next);
          }}
        >
          <Sparkles size={12} /> {qualityMode === 'ultra' ? t('ultraPbr') : t('balanced')}
        </button>
        <button type="button" className="hint-chip" onClick={handleResetDemoShelf}>
          <RotateCcw size={12} /> {t('resetCuratedSet')}
        </button>
      </div>

      {/* MineRadio-Inspired 4-Tab Lyrics Studio Popover */}
      <LyricsStudioPopover
        isOpen={lyricsStudioOpen}
        onClose={() => setLyricsStudioOpen(false)}
        config={lyricsStudioConfig}
        onUpdateConfig={updateLyricsStudioConfig}
        onResetConfig={resetLyricsStudioConfig}
        hasCustomFont={Boolean(customFontDataUrl)}
        onUploadCustomFont={(file) => void handleUploadCustomLyricFont(file)}
        onClearCustomFont={() => void handleClearCustomLyricFont()}
        currentTrackLabel={
          activeTrack
            ? `${activeTrack.title} — ${activeTrack.artist || playingAlbum?.artist || ''}`
            : playingAlbum?.title || ''
        }
        hasActiveTrack={Boolean(playingAlbum)}
        timingOffset={lyricTimingOffset}
        onChangeTimingOffset={(val) => {
          const saved = setSongTimingOffset(activeSongKey, val);
          setLyricTimingOffset(saved);
          engineRef.current?.setLyricTimingOffset(saved);
        }}
        hasCustomLrc={Boolean(customLrcText.trim())}
        customLrcText={customLrcText}
        onSaveCustomLrc={(raw) => {
          setSongCustomLrc(activeSongKey, raw);
          setCustomLrcText(raw);
        }}
        onClearCustomLrc={() => {
          setSongCustomLrc(activeSongKey, null);
          setCustomLrcText('');
        }}
        isDesktop={isDesktop}
        desktopLyricsOpen={desktopLyricsOpen}
        desktopLyricsLocked={desktopLyricsLocked}
        onToggleDesktopLyrics={isDesktop ? () => void handleToggleDesktopLyrics() : undefined}
        onToggleDesktopLock={
          isDesktop
            ? () => window.auralisDesktop?.setDesktopLyricsLock?.(!desktopLyricsLocked)
            : undefined
        }
        onResetDesktopPosition={
          isDesktop ? () => window.auralisDesktop?.resetDesktopLyricsPosition?.() : undefined
        }
      />

      {/* Bottom-Right Visual Scene Studio, 4-Track Mixer & Share Poster */}
      <div className="bottom-right-controls">
        <div className="bottom-right-action-row">
          <SceneStudioPopover
            isOpen={sceneStudioOpen}
            onToggleOpen={() => {
              setLyricsStudioOpen(false);
              setSceneStudioOpen((v) => !v);
            }}
            scene={ambiance}
            onSelectScene={handleChangeAmbiance}
            customBg={customBg}
            onImportCustomBg={(file) => void handleImportCustomBg(file)}
            onClearCustomBg={() => void handleClearCustomBg()}
            onToggleCustomRain={handleToggleCustomRain}
            mixer={ambientMixer}
            onChangeMixer={handleChangeMixer}
            bloomEnabled={bloomEnabled}
            onToggleBloom={handleToggleBloom}
            dustCoverOpen={dustCoverOpen}
            onToggleDustCover={handleToggleDustCover}
            stageEnvMode={stageEnvMode}
            onChangeStageEnvMode={handleChangeStageEnvMode}
          />
          <button
            type="button"
            className="hint-chip share-poster-chip"
            onClick={() => {
              setSceneStudioOpen(false);
              engineRef.current?.selectAlbum(null);
              setPosterOpen(true);
            }}
          >
            <Share2 size={12} />
            <span>{t('sharePoster')}</span>
          </button>
        </div>
      </div>

      {/* Shareable Editorial 3D Vinyl Shelf Poster Modal */}
      <SharePosterModal
        isOpen={posterOpen}
        albums={albums}
        defaultCuratorName={
          neteaseProfile?.nickname || qqProfile?.nickname || spotifyProfile?.displayName || ''
        }
        capture3DSnapshot={() => engineRef.current?.captureSnapshotDataUrl() || ''}
        onClose={() => setPosterOpen(false)}
      />

      {/* Multi-Platform Music Accounts Hub (NetEase + QQ Music + Spotify) */}
      <MusicAccountsModal
        isOpen={accountsOpen}
        neteaseProfile={neteaseProfile}
        qqProfile={qqProfile}
        spotifyProfile={spotifyProfile}
        syncingShelf={Boolean(syncBanner?.syncing)}
        onNeteaseProfileChange={handleNeteaseProfileChange}
        onQqProfileChange={handleQqProfileChange}
        onSpotifyProfileChange={handleSpotifyProfileChange}
        onSyncPlatformShelf={async (plat) => {
          const prof = plat === 'netease' ? neteaseProfile : plat === 'qqmusic' ? qqProfile : spotifyProfile;
          if (prof) {
            setAccountsOpen(false);
            await syncAccountToShelf(plat, prof);
          }
        }}
        onAddAlbums={(list, playFirst) => handleAddAlbums(list, playFirst)}
        onClose={() => setAccountsOpen(false)}
      />

      {/* Online-First Dual-Mode Search Modal */}
      <SearchModal
        isOpen={searchOpen}
        initialTab={searchTab}
        shelfAlbums={albums}
        spotifySignedIn={Boolean(spotifyProfile)}
        onClose={() => {
          setSearchOpen(false);
          engineRef.current?.setSearchMatches(null);
        }}
        onSelectShelfAlbum={(album) => {
          handleLocateAlbum(album);
        }}
        onPlayShelfAlbum={(album) => {
          handlePlayAlbum(album, 0, { dockToEasel: true });
        }}
        onShelfHighlightChange={(ids) => {
          engineRef.current?.setSearchMatches(ids);
        }}
        onAddAlbumAndPlay={(alb, playNow, title, ncmId, qqMid) =>
          handleAddAlbums([alb], playNow, title, ncmId, qqMid)
        }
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
          <h3>{t('dropCoverCue')}</h3>
        </div>
      )}
    </div>
  );
}

export default App;
