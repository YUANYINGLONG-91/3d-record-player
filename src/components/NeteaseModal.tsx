import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Compass,
  Disc3,
  KeyRound,
  Library,
  Loader2,
  LogOut,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import type { AlbumRecord, NeteaseQualityLevel, NeteaseUserProfile, VinylFinish } from '../types/album';
import {
  buildAlbumFromNeteaseAlbum,
  buildAlbumFromNeteasePlaylist,
  buildAlbumFromNeteaseSong,
  checkNeteaseBridgeHealth,
  checkNeteaseQrStatus,
  createNeteaseQrLogin,
  fetchDiscoverPlaylists,
  fetchNeteaseProfile,
  fetchSubscribedAlbums,
  fetchUserPlaylists,
  getNeteaseApiBase,
  getNeteaseQuality,
  searchNeteaseCatalog,
  setNeteaseApiBase,
  setNeteaseCookie,
  setNeteaseQuality,
  type NeteaseAlbumSummary,
  type NeteasePlaylistSummary,
  type NeteaseSongSummary,
} from '../services/neteaseService';
import { useI18n } from '../i18n/I18nContext';

interface NeteaseModalProps {
  isOpen: boolean;
  userProfile: NeteaseUserProfile | null;
  onProfileChange: (profile: NeteaseUserProfile | null) => void;
  onAddAlbums: (albums: AlbumRecord[], playFirst?: boolean, focusSongId?: number) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ value: NeteaseQualityLevel; label: string }> = [
  { value: 'standard', label: 'Standard (128k)' },
  { value: 'higher', label: 'Higher (192k)' },
  { value: 'exhigh', label: 'EXHigh (320k)' },
  { value: 'lossless', label: 'Lossless (FLAC)' },
  { value: 'hires', label: 'Hi-Res Studio' },
];

const FINISH_CYCLE: VinylFinish[] = [
  'black-180g',
  'ruby-red',
  'cobalt-blue',
  'amber-gold',
  'mint-cream',
  'frosted-clear',
];

export const NeteaseModal: React.FC<NeteaseModalProps> = ({
  isOpen,
  userProfile,
  onProfileChange,
  onAddAlbums,
  onClose,
}) => {
  const { t } = useI18n();
  const [apiBaseInput, setApiBaseInput] = useState(getNeteaseApiBase());
  const [bridgeStatus, setBridgeStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [bridgeMode, setBridgeMode] = useState('');
  const [quality, setQuality] = useState<NeteaseQualityLevel>(getNeteaseQuality());
  const [selectedFinish, setSelectedFinish] = useState<VinylFinish>('black-180g');

  // Auth state
  const [authMode, setAuthMode] = useState<'qr' | 'cookie'>('qr');
  const [qrImg, setQrImg] = useState('');
  const [qrKey, setQrKey] = useState('');
  const [qrStatusText, setQrStatusText] = useState('Generating QR code...');
  const [qrExpired, setQrExpired] = useState(false);
  const [cookieInput, setCookieInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const pollRef = useRef<number>(0);

  // Library tabs
  const [activeTab, setActiveTab] = useState<'playlists' | 'albums' | 'discover' | 'search' | 'login'>(
    userProfile ? 'playlists' : 'login'
  );
  const [playlists, setPlaylists] = useState<NeteasePlaylistSummary[]>([]);
  const [subAlbums, setSubAlbums] = useState<NeteaseAlbumSummary[]>([]);
  const [discoverList, setDiscoverList] = useState<NeteasePlaylistSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [pressingId, setPressingId] = useState<string | null>(null);
  const [syncingBatch, setSyncingBatch] = useState(false);

  // Search tab
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'album' | 'playlist' | 'song'>('album');
  const [searchAlbums, setSearchAlbums] = useState<NeteaseAlbumSummary[]>([]);
  const [searchPlaylists, setSearchPlaylists] = useState<NeteasePlaylistSummary[]>([]);
  const [searchSongs, setSearchSongs] = useState<NeteaseSongSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const stopQrPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = 0;
    }
  };

  const verifyBridge = async () => {
    setBridgeStatus('checking');
    const health = await checkNeteaseBridgeHealth();
    setBridgeStatus(health.ok ? 'online' : 'offline');
    setBridgeMode(health.mode || '');
    return health.ok;
  };

  const startQrSession = async () => {
    stopQrPolling();
    setAuthError('');
    setQrExpired(false);
    setQrStatusText('Requesting QR code from NetEase...');
    try {
      const { key, qrImg: img } = await createNeteaseQrLogin();
      setQrKey(key);
      setQrImg(img);
      setQrStatusText('Scan with the NetEase Cloud Music mobile app');

      pollRef.current = window.setInterval(() => {
        void (async () => {
          try {
            const st = await checkNeteaseQrStatus(key);
            if (st.code === 800) {
              setQrExpired(true);
              setQrStatusText('QR code expired — click Refresh');
              stopQrPolling();
            } else if (st.code === 801) {
              setQrStatusText('Waiting for scan in NetEase Cloud Music app...');
            } else if (st.code === 802) {
              setQrStatusText('QR scanned — confirm login on your phone');
            } else if (st.code === 803 && st.cookie) {
              stopQrPolling();
              setNeteaseCookie(st.cookie);
              setQrStatusText('Authorized! Loading profile...');
              const prof = await fetchNeteaseProfile();
              onProfileChange(prof);
              setActiveTab('playlists');
            }
          } catch {
            // transient poll error
          }
        })();
      }, 2200);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach NetEase API bridge');
      setQrStatusText('');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopQrPolling();
      return;
    }
    void verifyBridge().then((ok) => {
      if (ok && !userProfile && activeTab === 'login' && authMode === 'qr') {
        void startQrSession();
      }
    });
    return () => stopQrPolling();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || bridgeStatus !== 'online') return;
    if (activeTab === 'login' && authMode === 'qr' && !userProfile && !qrKey) {
      void startQrSession();
    } else if (activeTab !== 'login') {
      stopQrPolling();
    }
  }, [activeTab, authMode, bridgeStatus, isOpen, userProfile]);

  useEffect(() => {
    if (!isOpen || bridgeStatus !== 'online') return;
    if (activeTab === 'playlists' && userProfile && playlists.length === 0) {
      setLoadingList(true);
      void fetchUserPlaylists(userProfile.userId)
        .then(setPlaylists)
        .finally(() => setLoadingList(false));
    } else if (activeTab === 'albums' && userProfile && subAlbums.length === 0) {
      setLoadingList(true);
      void fetchSubscribedAlbums()
        .then(setSubAlbums)
        .finally(() => setLoadingList(false));
    } else if (activeTab === 'discover' && discoverList.length === 0) {
      setLoadingList(true);
      void fetchDiscoverPlaylists(Boolean(userProfile))
        .then(setDiscoverList)
        .finally(() => setLoadingList(false));
    }
  }, [activeTab, bridgeStatus, isOpen, userProfile]);

  const handleCookieLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cookieInput.trim();
    if (!raw) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const formatted = raw.includes('MUSIC_U=') ? raw : `MUSIC_U=${raw};`;
      setNeteaseCookie(formatted);
      const prof = await fetchNeteaseProfile();
      if (!prof) {
        setNeteaseCookie('');
        setAuthError('Cookie rejected or expired. Paste your full MUSIC_U cookie string.');
      } else {
        onProfileChange(prof);
        setActiveTab('playlists');
      }
    } catch {
      setAuthError('Could not verify cookie against the NetEase API bridge.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveApiEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setNeteaseApiBase(apiBaseInput);
    const ok = await verifyBridge();
    if (ok) {
      const prof = await fetchNeteaseProfile();
      if (prof) {
        onProfileChange(prof);
        setActiveTab('playlists');
      } else if (activeTab === 'login' && authMode === 'qr') {
        void startQrSession();
      }
    }
  };

  const handleSignOut = () => {
    stopQrPolling();
    setNeteaseCookie('');
    setPlaylists([]);
    setSubAlbums([]);
    setQrKey('');
    setQrImg('');
    onProfileChange(null);
    setActiveTab('login');
  };

  const handlePressPlaylist = async (pl: NeteasePlaylistSummary, playImmediately = false) => {
    const key = `pl-${pl.id}`;
    setPressingId(key);
    try {
      const rec = await buildAlbumFromNeteasePlaylist(pl, selectedFinish);
      onAddAlbums([rec], playImmediately);
      onClose();
    } finally {
      setPressingId(null);
    }
  };

  const handlePressAlbum = async (alb: NeteaseAlbumSummary, playImmediately = false) => {
    const key = `alb-${alb.id}`;
    setPressingId(key);
    try {
      const rec = await buildAlbumFromNeteaseAlbum(alb, selectedFinish);
      onAddAlbums([rec], playImmediately);
      onClose();
    } finally {
      setPressingId(null);
    }
  };

  const handlePlaySearchSong = async (song: NeteaseSongSummary) => {
    const key = `song-${song.id}`;
    setPressingId(key);
    try {
      const rec = await buildAlbumFromNeteaseSong(song, selectedFinish);
      onAddAlbums([rec], true, song.id);
      onClose();
    } finally {
      setPressingId(null);
    }
  };

  const handleBatchSyncPlaylists = async (items: NeteasePlaylistSummary[]) => {
    const slice = items.slice(0, 8);
    if (slice.length === 0) return;
    setSyncingBatch(true);
    try {
      const built: AlbumRecord[] = [];
      for (let i = 0; i < slice.length; i++) {
        const rec = await buildAlbumFromNeteasePlaylist(slice[i], FINISH_CYCLE[i % FINISH_CYCLE.length]);
        built.push(rec);
      }
      onAddAlbums(built, false);
      onClose();
    } finally {
      setSyncingBatch(false);
    }
  };

  const handleBatchSyncAlbums = async (items: NeteaseAlbumSummary[]) => {
    const slice = items.slice(0, 8);
    if (slice.length === 0) return;
    setSyncingBatch(true);
    try {
      const built: AlbumRecord[] = [];
      for (let i = 0; i < slice.length; i++) {
        const rec = await buildAlbumFromNeteaseAlbum(slice[i], FINISH_CYCLE[i % FINISH_CYCLE.length]);
        built.push(rec);
      }
      onAddAlbums(built, false);
      onClose();
    } finally {
      setSyncingBatch(false);
    }
  };

  const runNeteaseSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await searchNeteaseCatalog(q, searchType);
      setSearchAlbums(res.albums);
      setSearchPlaylists(res.playlists);
      setSearchSongs(res.songs);
    } finally {
      setSearching(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel ncm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Cloud size={20} className="accent-text" />
            <div>
              <h2>{t('ncmTitle')}</h2>
              <p>{t('ncmSubtitle')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close NetEase Studio">
            <X size={18} />
          </button>
        </div>

        {/* Bridge Endpoint & Account Status Ribbon */}
        <div className="ncm-status-bar">
          <form className="ncm-endpoint-form" onSubmit={(e) => void handleSaveApiEndpoint(e)}>
            <Server size={14} className={bridgeStatus === 'online' ? 'status-ok' : 'status-off'} />
            <span className="muted-label">{t('apiBridge')}</span>
            <input
              type="text"
              value={apiBaseInput}
              onChange={(e) => setApiBaseInput(e.target.value)}
              placeholder="/ncm or http://127.0.0.1:3000 or https://your-api.vercel.app"
            />
            <button type="submit" className="btn-secondary small">
              {t('connect')}
            </button>
            <span className={`bridge-pill ${bridgeStatus}`}>
              {bridgeStatus === 'checking'
                ? t('checking')
                : bridgeStatus === 'online'
                  ? bridgeMode === 'embedded-local'
                    ? t('localBridgeActive')
                    : t('connected')
                  : t('bridgeOffline')}
            </span>
          </form>

          <div className="ncm-right-controls">
            <select
              value={quality}
              onChange={(e) => {
                const q = e.target.value as NeteaseQualityLevel;
                setQuality(q);
                setNeteaseQuality(q);
              }}
              aria-label="Stream Audio Quality"
            >
              {QUALITY_OPTIONS.map((q) => (
                <option key={q.value} value={q.value}>
                  {q.label}
                </option>
              ))}
            </select>

            {userProfile && (
              <div className="ncm-user-chip">
                {userProfile.avatarUrl && <img src={userProfile.avatarUrl} alt={userProfile.nickname} />}
                <span>{userProfile.nickname}</span>
                {userProfile.vipType > 0 && <em className="vip-tag">VIP</em>}
                <button type="button" className="icon-btn" onClick={handleSignOut} title={t('signOut')}>
                  <LogOut size={13} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="ncm-tabs-row">
          <div className="tab-pills">
            {!userProfile && (
              <button
                type="button"
                className={`tab-pill ${activeTab === 'login' ? 'active' : ''}`}
                onClick={() => setActiveTab('login')}
              >
                <QrCode size={14} /> {t('accountSignIn')}
              </button>
            )}
            {userProfile && (
              <>
                <button
                  type="button"
                  className={`tab-pill ${activeTab === 'playlists' ? 'active' : ''}`}
                  onClick={() => setActiveTab('playlists')}
                >
                  <Library size={14} /> {t('myPlaylists')}
                </button>
                <button
                  type="button"
                  className={`tab-pill ${activeTab === 'albums' ? 'active' : ''}`}
                  onClick={() => setActiveTab('albums')}
                >
                  <Disc3 size={14} /> {t('savedAlbums')}
                </button>
              </>
            )}
            <button
              type="button"
              className={`tab-pill ${activeTab === 'discover' ? 'active' : ''}`}
              onClick={() => setActiveTab('discover')}
            >
              <Compass size={14} /> {t('discover')}
            </button>
            <button
              type="button"
              className={`tab-pill ${activeTab === 'search' ? 'active' : ''}`}
              onClick={() => setActiveTab('search')}
            >
              <Search size={14} /> {t('neteaseSearch')}
            </button>
          </div>

          <div className="pressing-picker">
            <span className="muted-label">{t('wax')}</span>
            <select
              value={selectedFinish}
              onChange={(e) => setSelectedFinish(e.target.value as VinylFinish)}
              aria-label="Vinyl Finish"
            >
              <option value="black-180g">180g Classic Black</option>
              <option value="ruby-red">Ruby Red</option>
              <option value="cobalt-blue">Cobalt Blue</option>
              <option value="amber-gold">Amber Gold</option>
              <option value="mint-cream">Mint Cream</option>
              <option value="frosted-clear">Frosted Clear</option>
            </select>
          </div>
        </div>

        {/* Body */}
        <div className="ncm-body">
          {bridgeStatus === 'offline' ? (
            <div className="ncm-offline-guide">
              <Server size={36} className="accent-text" />
              <h3>{t('offlineGuideTitle')}</h3>
              <p>{t('offlineGuideBody')}</p>
              <div className="code-snippet-box">
                <code>npm run ncm-server</code>
                <span>{t('offlineGuideHint')}</span>
              </div>
              <p className="muted-small">{t('offlineGuideDev')}</p>
            </div>
          ) : activeTab === 'login' && !userProfile ? (
            <div className="ncm-auth-panel">
              <div className="auth-switcher">
                <button
                  type="button"
                  className={`chip-btn ${authMode === 'qr' ? 'active-chip' : ''}`}
                  onClick={() => setAuthMode('qr')}
                >
                  <QrCode size={13} /> {t('qrScanRec')}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${authMode === 'cookie' ? 'active-chip' : ''}`}
                  onClick={() => setAuthMode('cookie')}
                >
                  <KeyRound size={13} /> {t('pasteCookie')}
                </button>
              </div>

              {authMode === 'qr' ? (
                <div className="qr-stage">
                  <div className="qr-box">
                    {qrImg ? (
                      <img src={qrImg} alt="NetEase Cloud Music QR Login" className={qrExpired ? 'qr-expired' : ''} />
                    ) : (
                      <Loader2 size={32} className="spin" />
                    )}
                  </div>
                  <p className="qr-status">{qrStatusText}</p>
                  <div className="qr-actions">
                    <button type="button" className="btn-secondary small" onClick={() => void startQrSession()}>
                      <RefreshCw size={13} /> {t('refreshQr')}
                    </button>
                    <button type="button" className="btn-ghost small" onClick={() => setActiveTab('discover')}>
                      {t('browseWithoutLogin')}
                    </button>
                  </div>
                </div>
              ) : (
                <form className="cookie-form" onSubmit={(e) => void handleCookieLogin(e)}>
                  <label className="field">
                    <span>NetEase MUSIC_U Cookie</span>
                    <textarea
                      rows={4}
                      value={cookieInput}
                      onChange={(e) => setCookieInput(e.target.value)}
                      placeholder="Paste MUSIC_U=... cookie value from music.163.com"
                    />
                  </label>
                  <button type="submit" className="btn-primary" disabled={authBusy || !cookieInput.trim()}>
                    {authBusy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
                    Verify & Connect Account
                  </button>
                </form>
              )}
              {authError && <div className="search-error-banner">{authError}</div>}
            </div>
          ) : activeTab === 'playlists' ? (
            <div className="ncm-list-section">
              <div className="ncm-section-bar">
                <span>Your NetEase Playlists ({playlists.length}) — each playlist presses as a full playable 3D vinyl record</span>
                <button
                  type="button"
                  className="btn-primary small"
                  disabled={syncingBatch || playlists.length === 0}
                  onClick={() => void handleBatchSyncPlaylists(playlists)}
                >
                  {syncingBatch ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  Sync Top 8 to 3D Shelf
                </button>
              </div>
              {loadingList ? (
                <div className="loading-center">
                  <Loader2 size={26} className="spin" />
                  <span>Loading your NetEase playlists...</span>
                </div>
              ) : (
                <div className="online-results-grid">
                  {playlists.map((pl) => (
                    <div key={pl.id} className="online-card">
                      <div className="online-cover-wrap">
                        <img src={pl.coverImgUrl} alt={pl.name} loading="lazy" />
                        <span className="year-badge">{pl.trackCount} tracks</span>
                      </div>
                      <div className="online-card-body">
                        <div className="result-title" title={pl.name}>{pl.name}</div>
                        <div className="result-artist">{pl.creator}</div>
                      </div>
                      <div className="ncm-card-btns">
                        <button
                          type="button"
                          className="btn-add-shelf"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, false)}
                        >
                          {pressingId === `pl-${pl.id}` ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
                          Shelf
                        </button>
                        <button
                          type="button"
                          className="btn-add-shelf play-now"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, true)}
                        >
                          <Play size={13} /> Spin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'albums' ? (
            <div className="ncm-list-section">
              <div className="ncm-section-bar">
                <span>Your Saved NetEase Albums ({subAlbums.length})</span>
                <button
                  type="button"
                  className="btn-primary small"
                  disabled={syncingBatch || subAlbums.length === 0}
                  onClick={() => void handleBatchSyncAlbums(subAlbums)}
                >
                  {syncingBatch ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  Sync Top 8 to 3D Shelf
                </button>
              </div>
              {loadingList ? (
                <div className="loading-center">
                  <Loader2 size={26} className="spin" />
                  <span>Loading saved albums...</span>
                </div>
              ) : subAlbums.length === 0 ? (
                <div className="empty-state">
                  <p>No subscribed albums found in your NetEase account yet. Try My Playlists or NetEase Search!</p>
                </div>
              ) : (
                <div className="online-results-grid">
                  {subAlbums.map((alb) => (
                    <div key={alb.id} className="online-card">
                      <div className="online-cover-wrap">
                        <img src={alb.picUrl} alt={alb.name} loading="lazy" />
                        <span className="year-badge">{alb.year}</span>
                      </div>
                      <div className="online-card-body">
                        <div className="result-title" title={alb.name}>{alb.name}</div>
                        <div className="result-artist">{alb.artist}</div>
                      </div>
                      <div className="ncm-card-btns">
                        <button
                          type="button"
                          className="btn-add-shelf"
                          disabled={pressingId === `alb-${alb.id}`}
                          onClick={() => void handlePressAlbum(alb, false)}
                        >
                          <Plus size={13} /> Shelf
                        </button>
                        <button
                          type="button"
                          className="btn-add-shelf play-now"
                          disabled={pressingId === `alb-${alb.id}`}
                          onClick={() => void handlePressAlbum(alb, true)}
                        >
                          <Play size={13} /> Spin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'discover' ? (
            <div className="ncm-list-section">
              <div className="ncm-section-bar">
                <span>{userProfile ? 'Daily Personalized Playlists' : 'Featured NetEase Cloud Music Playlists'}</span>
                <button
                  type="button"
                  className="btn-primary small"
                  disabled={syncingBatch || discoverList.length === 0}
                  onClick={() => void handleBatchSyncPlaylists(discoverList)}
                >
                  {syncingBatch ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  Press Top 8 to Shelf
                </button>
              </div>
              {loadingList ? (
                <div className="loading-center">
                  <Loader2 size={26} className="spin" />
                  <span>Loading curated NetEase playlists...</span>
                </div>
              ) : (
                <div className="online-results-grid">
                  {discoverList.map((pl) => (
                    <div key={pl.id} className="online-card">
                      <div className="online-cover-wrap">
                        <img src={pl.coverImgUrl} alt={pl.name} loading="lazy" />
                        <span className="year-badge">{pl.trackCount} tracks</span>
                      </div>
                      <div className="online-card-body">
                        <div className="result-title" title={pl.name}>{pl.name}</div>
                        <div className="result-artist">{pl.creator}</div>
                      </div>
                      <div className="ncm-card-btns">
                        <button
                          type="button"
                          className="btn-add-shelf"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, false)}
                        >
                          {pressingId === `pl-${pl.id}` ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
                          Shelf
                        </button>
                        <button
                          type="button"
                          className="btn-add-shelf play-now"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, true)}
                        >
                          <Play size={13} /> Spin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="ncm-list-section">
              <form className="ncm-search-bar" onSubmit={(e) => void runNeteaseSearch(e)}>
                <div className="segmented-control">
                  {(['album', 'playlist', 'song'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      className={`seg-btn ${searchType === tp ? 'active' : ''}`}
                      onClick={() => setSearchType(tp)}
                    >
                      {tp === 'album' ? t('albumsTab') : tp === 'playlist' ? t('playlistsTab') : t('songsTab')}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('ncmSearchInput')}
                />
                <button type="submit" className="btn-primary small" disabled={searching || !searchQuery.trim()}>
                  {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                  {t('search')}
                </button>
              </form>

              {searching ? (
                <div className="loading-center">
                  <Loader2 size={26} className="spin" />
                  <span>Searching NetEase Cloud Music...</span>
                </div>
              ) : searchType === 'album' ? (
                <div className="online-results-grid">
                  {searchAlbums.map((alb) => (
                    <div key={alb.id} className="online-card">
                      <div className="online-cover-wrap">
                        <img src={alb.picUrl} alt={alb.name} loading="lazy" />
                        <span className="year-badge">{alb.year}</span>
                      </div>
                      <div className="online-card-body">
                        <div className="result-title" title={alb.name}>{alb.name}</div>
                        <div className="result-artist">{alb.artist}</div>
                        <div className="result-sub">{alb.size} tracks</div>
                      </div>
                      <div className="ncm-card-btns">
                        <button
                          type="button"
                          className="btn-add-shelf"
                          disabled={pressingId === `alb-${alb.id}`}
                          onClick={() => void handlePressAlbum(alb, false)}
                        >
                          {pressingId === `alb-${alb.id}` ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
                          Shelf
                        </button>
                        <button
                          type="button"
                          className="btn-add-shelf play-now"
                          disabled={pressingId === `alb-${alb.id}`}
                          onClick={() => void handlePressAlbum(alb, true)}
                        >
                          <Play size={13} /> Spin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : searchType === 'playlist' ? (
                <div className="online-results-grid">
                  {searchPlaylists.map((pl) => (
                    <div key={pl.id} className="online-card">
                      <div className="online-cover-wrap">
                        <img src={pl.coverImgUrl} alt={pl.name} loading="lazy" />
                        <span className="year-badge">{pl.trackCount} tracks</span>
                      </div>
                      <div className="online-card-body">
                        <div className="result-title" title={pl.name}>{pl.name}</div>
                        <div className="result-artist">{pl.creator}</div>
                      </div>
                      <div className="ncm-card-btns">
                        <button
                          type="button"
                          className="btn-add-shelf"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, false)}
                        >
                          <Plus size={13} /> Shelf
                        </button>
                        <button
                          type="button"
                          className="btn-add-shelf play-now"
                          disabled={pressingId === `pl-${pl.id}`}
                          onClick={() => void handlePressPlaylist(pl, true)}
                        >
                          <Play size={13} /> Spin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ncm-songs-list">
                  {searchSongs.map((song) => (
                    <button
                      type="button"
                      key={song.id}
                      className="ncm-song-row"
                      disabled={pressingId === `song-${song.id}`}
                      onClick={() => void handlePlaySearchSong(song)}
                    >
                      <img src={song.picUrl} alt={song.albumName} />
                      <div className="ncm-song-info">
                        <div className="result-title">{song.name}</div>
                        <div className="result-artist">{song.artist} · {song.albumName}</div>
                      </div>
                      <span className="track-dur">{song.duration}</span>
                      <span className="ncm-spin-badge">
                        {pressingId === `song-${song.id}` ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                        Spin
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
