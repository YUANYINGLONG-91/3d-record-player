import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Disc3,
  Grid2x2,
  Languages,
  Layers,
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
  isPlatformAlbum,
  syncNeteaseAccountShelf,
  syncQqAccountShelf,
  syncSpotifyAccountShelf,
} from './services/accountShelfSync';
import { useI18n } from './i18n/I18nContext';
import { SearchModal } from './components/SearchModal';
import { UploadAlbumModal } from './components/UploadAlbumModal';
import { AlbumInspectorDrawer } from './components/AlbumInspectorDrawer';
import { TurntableBar } from './components/TurntableBar';
import { MusicAccountsModal } from './components/MusicAccountsModal';
import { LyricsOverlay } from './components/LyricsOverlay';
import { SharePosterModal } from './components/SharePosterModal';
import { SceneStudioPopover } from './components/SceneStudioPopover';
import { buildAlbumFromLocalAudioFiles, extractDroppedFilesAndFolder } from './utils/localAudioParser';

const PLAYBACK_MODES: PlaybackMode[] = ['sequential', 'repeat-all', 'repeat-one', 'shuffle'];

export function App() {
  const { lang, toggleLang, t } = useI18n();
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VinylShelfEngine | null>(null);
  const audioRef = useRef<VinylAudioEngine | null>(null);

  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [theme, setTheme] = useState<ShelfMaterialTheme>('walnut-brass');
  const [ambiance, setAmbiance] = useState<RoomAmbianceMode>('malibu-sunset');
  const [customBg, setCustomBg] = useState<CustomWindowBackground | null>(null);
  const [sceneStudioOpen, setSceneStudioOpen] = useState(false);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [dustCoverOpen, setDustCoverOpen] = useState(true);
  const [videoSpeed, setVideoSpeed] = useState<number>(0.5);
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

  // Playback state
  const [playingAlbum, setPlayingAlbum] = useState<AlbumRecord | null>(null);
  const [playingTrackIdx, setPlayingTrackIdx] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('repeat-all');
  const [showLyrics, setShowLyrics] = useState(true);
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

  const syncAccountToShelf = useCallback(
    async (
      platform: MusicPlatformId,
      profile: NeteaseUserProfile | QQUserProfile | SpotifyUserProfile
    ) => {
      showSyncToast(t('syncingAccount'), true);
      try {
        let synced: AlbumRecord[] = [];
        if (platform === 'netease') {
          synced = await syncNeteaseAccountShelf(profile as NeteaseUserProfile, 15);
        } else if (platform === 'qqmusic') {
          synced = await syncQqAccountShelf(profile as QQUserProfile, 15);
        } else {
          synced = await syncSpotifyAccountShelf(profile as SpotifyUserProfile, 15);
        }

        if (synced.length > 0) {
          setAlbums((prev) => {
            const incomingIds = new Set(synced.map((a) => a.id));
            // Replace default curated albums & old copies from this platform; preserve user-uploaded custom vinyls & other connected platforms
            const kept = prev.filter(
              (a) =>
                a.source !== 'curated' &&
                !isPlatformAlbum(a, platform) &&
                !incomingIds.has(a.id)
            );
            return [...synced, ...kept];
          });
          engineRef.current?.selectAlbum(null);
          engineRef.current?.flyToPreset('overview');
          showSyncToast(t('syncedAccountToast'), false);
        } else {
          setSyncBanner(null);
        }
      } catch {
        setSyncBanner(null);
      }
    },
    [showSyncToast, t]
  );

  const handlePlatformSignOutCleanup = useCallback(
    (
      platform: MusicPlatformId,
      remainingConnected: boolean
    ) => {
      setAlbums((prev) => {
        const next = prev.filter((a) => !isPlatformAlbum(a, platform));
        if (next.length === 0 && !remainingConnected) {
          return CURATED_ALBUMS;
        }
        return next;
      });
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

  const playAlbumRef = useRef<(album: AlbumRecord, trackIdx?: number) => void>(() => {});
  const toggleTurntableRef = useRef<() => void>(() => {});
  const handleTrackEndedRef = useRef<() => void>(() => {});
  const stepTrackRef = useRef<(dir: 1 | -1) => void>(() => {});

  const handlePlayAlbum = useCallback((album: AlbumRecord, trackIdx = 0) => {
    const safeIdx = Math.max(0, Math.min(album.tracks.length - 1, trackIdx));
    setPlayingAlbum(album);
    setPlayingTrackIdx(safeIdx);
    const track = album.tracks[safeIdx];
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

  handleTrackEndedRef.current = () => {
    if (!playingAlbum || playingAlbum.tracks.length === 0) return;
    const len = playingAlbum.tracks.length;
    if (playbackMode === 'repeat-one') {
      handlePlayAlbum(playingAlbum, playingTrackIdx);
    } else if (playbackMode === 'shuffle') {
      const next = len > 1 ? Math.floor(Math.random() * len) : 0;
      handlePlayAlbum(playingAlbum, next);
    } else if (playingTrackIdx + 1 < len) {
      handlePlayAlbum(playingAlbum, playingTrackIdx + 1);
    } else if (playbackMode === 'repeat-all') {
      handlePlayAlbum(playingAlbum, 0);
    }
  };

  stepTrackRef.current = (dir) => {
    if (!playingAlbum || playingAlbum.tracks.length === 0) {
      const target = selectedAlbum ?? albums[0];
      if (target) handlePlayAlbum(target, 0);
      return;
    }
    const len = playingAlbum.tracks.length;
    const next = (playingTrackIdx + dir + len) % len;
    handlePlayAlbum(playingAlbum, next);
  };

  // Subscribe to Electron System Tray & Hardware Global Media Keys
  useEffect(() => {
    const unsub = window.auralisDesktop?.onMediaAction?.((action) => {
      if (action === 'toggle-play') toggleTurntableRef.current();
      else if (action === 'next') stepTrackRef.current(1);
      else if (action === 'prev') stepTrackRef.current(-1);
    });
    return () => unsub?.();
  }, []);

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
      engine.setEnergyProvider(() => audio.getLiveEnergy());
      engineRef.current = engine;
    }

    void (async () => {
      await handleSpotifyWebCallbackIfPresent();
      const [storedAlbums, prefs, ncmProf, qqProf, spProf, savedCustomBg] = await Promise.all([
        loadStoredAlbums(),
        loadPreferences(),
        fetchNeteaseProfile(),
        fetchQqProfile(),
        fetchSpotifyProfile(),
        loadSavedCustomBackground(),
      ]);
      if (!active) return;
      if (savedCustomBg) {
        setCustomBg(savedCustomBg);
        engineRef.current?.setCustomBackground(savedCustomBg);
      }
      const savedMode = localStorage.getItem('auralis_ambiance_v3') as RoomAmbianceMode | null;
      if (
        savedMode &&
        (['tokyo-rain', 'malibu-sunset', 'nordic-cabin', 'kyoto-sunny', 'neon-bar'].includes(savedMode) ||
          (savedMode === 'custom' && Boolean(savedCustomBg)))
      ) {
        setAmbiance(savedMode);
        engineRef.current?.setAmbiance(savedMode);
      }
      setAlbums(storedAlbums);
      setTheme(prefs.theme);
      setLayoutMode(prefs.layoutMode);
      setNeteaseProfile(ncmProf);
      setQqProfile(qqProf);
      setSpotifyProfile(spProf);
      engineRef.current?.setTheme(prefs.theme);
      engineRef.current?.setLayoutMode(prefs.layoutMode);
      engineRef.current?.setAlbums(storedAlbums);
      setLoaded(true);

      // Auto-replace default curated records on startup if user is already signed in (e.g. returning from Spotify OAuth or reopening app)
      const onlyDefaultOrMissingPlatform = (plat: MusicPlatformId) =>
        !storedAlbums.some((a) => isPlatformAlbum(a, plat));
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
          setAccountsOpen(false);
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setSearchTab('online');
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (uploadOpen) setUploadOpen(false);
        else if (accountsOpen) setAccountsOpen(false);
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
  }, [searchOpen, uploadOpen, accountsOpen, selectedAlbum, playingAlbum, albums]);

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
    localStorage.setItem('auralis_ambiance_v3', 'custom');
    engineRef.current?.setAmbiance('custom');

    // Background tint adaptation + IndexedDB persistence without blocking instant playback!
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

  const handleToggleVideoSpeed = () => {
    const next = videoSpeed < 0.9 ? 1.0 : 0.5;
    setVideoSpeed(next);
    engineRef.current?.setVideoPlaybackRate(next);
  };

  const handleSaveAlbum = (record: AlbumRecord) => {
    setAlbums((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      if (exists) return prev.map((a) => (a.id === record.id ? record : a));
      return [record, ...prev];
    });
    setTimeout(() => {
      engineRef.current?.selectAlbum(record.id);
    }, 80);
  };

  const handleAddAlbums = (
    incoming: AlbumRecord[],
    playFirst = false,
    focusTrackTitle?: string,
    focusNeteaseId?: number,
    focusQqMid?: string
  ) => {
    if (incoming.length === 0) return;
    setAlbums((prev) => {
      const incomingIds = new Set(incoming.map((a) => a.id));
      const kept = prev.filter((a) => !incomingIds.has(a.id));
      return [...incoming, ...kept];
    });
    const first = incoming[0];
    setTimeout(() => {
      engineRef.current?.selectAlbum(first.id);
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
        handlePlayAlbum(first, tIdx);
      }
    }, 90);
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
    const { files, folderName } = await extractDroppedFilesAndFolder(e.dataTransfer);
    if (files.length === 0) return;

    // 1. If dropped a local audio folder or MP3/FLAC/WAV tracks -> press entire local album and spin!
    const localAlbum = await buildAlbumFromLocalAudioFiles(files, folderName);
    if (localAlbum) {
      handleAddAlbums([localAlbum], true);
      showSyncToast(
        lang === 'zh'
          ? `已压制本地专辑《${localAlbum.title}》（${localAlbum.tracks.length} 首）并上盘播放`
          : `Pressed local album "${localAlbum.title}" (${localAlbum.tracks.length} tracks) onto 3D vinyl`,
        false
      );
      return;
    }

    // 2. Otherwise fall back to single cover art drop -> open Upload Studio pre-filled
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
          <div className="desktop-drag-zone">AURALIS · 3D RECORD PLAYER</div>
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
          <span>AURALIS 3D</span>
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
            <span>AURALIS 3D</span>
          </div>
          <span className="count-badge">{albums.length} LPs</span>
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
              <span>{hoveredAlbum.album.tracks.length} tracks</span>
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

      {/* MineRadio-style Synced Floating Lyrics Overlay */}
      <LyricsOverlay
        visible={showLyrics && Boolean(playingAlbum)}
        lyrics={playback.lyrics}
        currentTime={playback.currentTime}
        trackTitle={playingAlbum?.tracks[playingTrackIdx]?.title}
        inspectorOpen={Boolean(selectedAlbum)}
      />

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
        hasLyrics={playback.lyrics.length > 0}
        showLyrics={showLyrics}
        playbackMode={playbackMode}
        statusNotice={playback.statusNotice}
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
          const next =
            playbackMode === 'shuffle' && playingAlbum.tracks.length > 1
              ? Math.floor(Math.random() * playingAlbum.tracks.length)
              : (playingTrackIdx + 1) % playingAlbum.tracks.length;
          handlePlayAlbum(playingAlbum, next);
        }}
        onCyclePlaybackMode={() => {
          const idx = PLAYBACK_MODES.indexOf(playbackMode);
          setPlaybackMode(PLAYBACK_MODES[(idx + 1) % PLAYBACK_MODES.length]);
        }}
        onToggleLyrics={() => setShowLyrics((v) => !v)}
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

      {/* Bottom-Right Visual Scene Studio, 4-Track Mixer & Share Poster */}
      <div className="bottom-right-controls">
        <div className="bottom-right-action-row">
          <SceneStudioPopover
            isOpen={sceneStudioOpen}
            onToggleOpen={() => setSceneStudioOpen((v) => !v)}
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
            videoSpeed={videoSpeed}
            onToggleVideoSpeed={handleToggleVideoSpeed}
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
          engineRef.current?.selectAlbum(album.id);
        }}
        onPlayShelfAlbum={(album) => {
          engineRef.current?.selectAlbum(album.id);
          handlePlayAlbum(album, 0);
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
