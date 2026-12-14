import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Library,
  Loader2,
  LogOut,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AlbumRecord,
  MusicPlatformId,
  NeteaseQualityLevel,
  NeteaseUserProfile,
  QQUserProfile,
  SpotifyUserProfile,
  VinylFinish,
} from '../types/album';
import {
  buildAlbumFromNeteaseAlbum,
  buildAlbumFromNeteasePlaylist,
  checkNeteaseBridgeHealth,
  checkNeteaseQrStatus,
  createNeteaseQrLogin,
  fetchDiscoverPlaylists,
  fetchNeteaseProfile,
  fetchSubscribedAlbums,
  fetchUserPlaylists,
  getNeteaseQuality,
  setNeteaseCookie,
  setNeteaseQuality,
  type NeteaseAlbumSummary,
  type NeteasePlaylistSummary,
} from '../services/neteaseService';
import {
  buildAlbumFromQqPlaylist,
  checkQqQrLogin,
  createQqQrLogin,
  fetchQqPlaylists,
  fetchQqProfile,
  isQqBridgeAvailable,
  setQqCookie,
  type QQPlaylistSummary,
} from '../services/qqMusicService';
import {
  beginSpotifyLogin,
  buildAlbumFromSpotifyAlbum,
  buildAlbumFromSpotifyPlaylist,
  clearSpotifyAuth,
  fetchSpotifyPlaylists,
  fetchSpotifySavedAlbums,
  getSpotifyClientId,
  getSpotifyRedirectUri,
  type SpotifyAlbumSummary,
  type SpotifyPlaylistSummary,
} from '../services/spotifyService';
import { useI18n } from '../i18n/I18nContext';

interface MusicAccountsModalProps {
  isOpen: boolean;
  initialPlatform?: MusicPlatformId;
  neteaseProfile: NeteaseUserProfile | null;
  qqProfile: QQUserProfile | null;
  spotifyProfile: SpotifyUserProfile | null;
  syncingShelf?: boolean;
  onNeteaseProfileChange: (p: NeteaseUserProfile | null) => void;
  onQqProfileChange: (p: QQUserProfile | null) => void;
  onSpotifyProfileChange: (p: SpotifyUserProfile | null) => void;
  onSyncPlatformShelf?: (platform: MusicPlatformId) => Promise<void>;
  onAddAlbums: (albums: AlbumRecord[], playFirst?: boolean) => void;
  onClose: () => void;
}

const RELEASE_DOWNLOAD_URL = 'https://github.com/YUANYINGLONG-91/3d-record-player/releases/latest';
const FINISH_CYCLE: VinylFinish[] = ['black-180g', 'ruby-red', 'cobalt-blue', 'amber-gold', 'mint-cream', 'frosted-clear'];

export const MusicAccountsModal: React.FC<MusicAccountsModalProps> = ({
  isOpen,
  initialPlatform = 'netease',
  neteaseProfile,
  qqProfile,
  spotifyProfile,
  syncingShelf = false,
  onNeteaseProfileChange,
  onQqProfileChange,
  onSpotifyProfileChange,
  onSyncPlatformShelf,
  onAddAlbums,
  onClose,
}) => {
  const { t } = useI18n();
  const [platform, setPlatform] = useState<MusicPlatformId>(initialPlatform);
  const [selectedFinish, setSelectedFinish] = useState<VinylFinish>('black-180g');
  const [pressingId, setPressingId] = useState<string | null>(null);
  const [syncingBatch, setSyncingBatch] = useState(false);

  // NetEase state
  const [ncmOnline, setNcmOnline] = useState<boolean | null>(null);
  const [ncmQuality, setNcmQuality] = useState<NeteaseQualityLevel>(getNeteaseQuality());
  const [ncmQrImg, setNcmQrImg] = useState('');
  const [ncmQrStatus, setNcmQrStatus] = useState('');
  const [ncmQrExpired, setNcmQrExpired] = useState(false);
  const [ncmTab, setNcmTab] = useState<'playlists' | 'albums' | 'discover'>('playlists');
  const [ncmPlaylists, setNcmPlaylists] = useState<NeteasePlaylistSummary[]>([]);
  const [ncmAlbums, setNcmAlbums] = useState<NeteaseAlbumSummary[]>([]);
  const [ncmDiscover, setNcmDiscover] = useState<NeteasePlaylistSummary[]>([]);
  const [ncmLoading, setNcmLoading] = useState(false);

  // QQ Music state
  const [qqQrImg, setQqQrImg] = useState('');
  const [qqQrStatus, setQqQrStatus] = useState('');
  const [qqQrExpired, setQqQrExpired] = useState(false);
  const [qqPlaylists, setQqPlaylists] = useState<QQPlaylistSummary[]>([]);
  const [qqLoading, setQqLoading] = useState(false);

  // Spotify state
  const [spClientId, setSpClientId] = useState(getSpotifyClientId());
  const [spTab, setSpTab] = useState<'playlists' | 'albums'>('playlists');
  const [spPlaylists, setSpPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
  const [spAlbums, setSpAlbums] = useState<SpotifyAlbumSummary[]>([]);
  const [spLoading, setSpLoading] = useState(false);
  const [spError, setSpError] = useState('');
  const [copiedUri, setCopiedUri] = useState(false);

  const pollRef = useRef<number>(0);
  const qqAvailable = isQqBridgeAvailable();
  const isDesktop = Boolean(typeof window !== 'undefined' && window.auralisDesktop?.isDesktop);

  const stopPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = 0;
    }
  };

  useEffect(() => {
    if (isOpen) setPlatform(initialPlatform);
    else stopPolling();
    return () => stopPolling();
  }, [isOpen, initialPlatform]);

  // NetEase bridge & QR lifecycle
  const startNeteaseQr = async () => {
    stopPolling();
    setNcmQrExpired(false);
    setNcmQrImg('');
    setNcmQrStatus('Generating QR code...');
    try {
      const { key, qrImg } = await createNeteaseQrLogin();
      setNcmQrImg(qrImg);
      setNcmQrStatus('Scan directly with the NetEase Cloud Music app');
      pollRef.current = window.setInterval(() => {
        void (async () => {
          try {
            const st = await checkNeteaseQrStatus(key);
            if (st.code === 800) {
              setNcmQrExpired(true);
              setNcmQrStatus('QR code expired — click Refresh');
              stopPolling();
            } else if (st.code === 802) {
              setNcmQrStatus('QR scanned — confirm login on your phone');
            } else if (st.code === 803 && st.cookie) {
              stopPolling();
              setNeteaseCookie(st.cookie);
              const prof = await fetchNeteaseProfile();
              onNeteaseProfileChange(prof);
            }
          } catch {
            // ignore transient poll glitch
          }
        })();
      }, 2200);
    } catch {
      setNcmQrStatus('Unable to reach NetEase service.');
    }
  };

  // QQ Music QR lifecycle
  const startQqQr = async () => {
    stopPolling();
    setQqQrExpired(false);
    setQqQrImg('');
    setQqQrStatus('Generating QQ Music QR code...');
    try {
      const { sessionId, qrImg } = await createQqQrLogin();
      setQqQrImg(qrImg);
      setQqQrStatus('Scan directly with the QQ mobile app');
      pollRef.current = window.setInterval(() => {
        void (async () => {
          try {
            const st = await checkQqQrLogin(sessionId);
            if (st.status === 'expired') {
              setQqQrExpired(true);
              setQqQrStatus('QR code expired — click Refresh');
              stopPolling();
            } else if (st.status === 'confirming') {
              setQqQrStatus('QR scanned — confirm login on your phone');
            } else if (st.status === 'authorized' && st.cookie) {
              stopPolling();
              setQqCookie(st.cookie);
              const prof = st.profile || (await fetchQqProfile());
              onQqProfileChange(prof);
            }
          } catch {
            // ignore
          }
        })();
      }, 2200);
    } catch {
      setQqQrStatus('Unable to generate QQ QR code.');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    stopPolling();

    if (platform === 'netease') {
      void checkNeteaseBridgeHealth().then((h) => {
        setNcmOnline(h.ok);
        if (h.ok && !neteaseProfile) {
          void startNeteaseQr();
        }
      });
    } else if (platform === 'qqmusic') {
      if (qqAvailable && !qqProfile) {
        void startQqQr();
      }
    }
  }, [isOpen, platform, neteaseProfile, qqProfile]);

  // Load library lists when signed in
  useEffect(() => {
    if (!isOpen) return;
    if (platform === 'netease' && ncmOnline) {
      if (ncmTab === 'playlists' && neteaseProfile && ncmPlaylists.length === 0) {
        setNcmLoading(true);
        void fetchUserPlaylists(neteaseProfile.userId)
          .then(setNcmPlaylists)
          .finally(() => setNcmLoading(false));
      } else if (ncmTab === 'albums' && neteaseProfile && ncmAlbums.length === 0) {
        setNcmLoading(true);
        void fetchSubscribedAlbums()
          .then(setNcmAlbums)
          .finally(() => setNcmLoading(false));
      } else if (ncmTab === 'discover' && ncmDiscover.length === 0) {
        setNcmLoading(true);
        void fetchDiscoverPlaylists(Boolean(neteaseProfile))
          .then(setNcmDiscover)
          .finally(() => setNcmLoading(false));
      }
    } else if (platform === 'qqmusic' && qqProfile && qqPlaylists.length === 0) {
      setQqLoading(true);
      void fetchQqPlaylists()
        .then(setQqPlaylists)
        .finally(() => setQqLoading(false));
    } else if (platform === 'spotify' && spotifyProfile) {
      if (spTab === 'playlists' && spPlaylists.length === 0) {
        setSpLoading(true);
        void fetchSpotifyPlaylists()
          .then(setSpPlaylists)
          .finally(() => setSpLoading(false));
      } else if (spTab === 'albums' && spAlbums.length === 0) {
        setSpLoading(true);
        void fetchSpotifySavedAlbums()
          .then(setSpAlbums)
          .finally(() => setSpLoading(false));
      }
    }
  }, [isOpen, platform, ncmOnline, ncmTab, neteaseProfile, qqProfile, spotifyProfile, spTab]);

  if (!isOpen) return null;

  const handleNativeQqWindow = async () => {
    if (!window.auralisDesktop?.openQqLoginWindow) return;
    stopPolling();
    const res = await window.auralisDesktop.openQqLoginWindow();
    if (res?.cookie) {
      setQqCookie(res.cookie);
      const prof = res.profile || (await fetchQqProfile());
      onQqProfileChange(prof);
    }
  };

  const handleSpotifySignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpError('');
    setSpLoading(true);
    try {
      const prof = await beginSpotifyLogin(spClientId);
      if (prof) onSpotifyProfileChange(prof);
    } catch (err) {
      setSpError(err instanceof Error ? err.message : 'Spotify login failed');
    } finally {
      setSpLoading(false);
    }
  };

  const renderDesktopDownloadCard = () => (
    <div className="desktop-upsell-card">
      <QrCode size={42} className="accent-text" />
      <h3>{t('desktopRequiredTitle')}</h3>
      <p>{t('desktopRequiredDesc')}</p>
      <a
        href={RELEASE_DOWNLOAD_URL}
        target="_blank"
        rel="noreferrer"
        className="btn-primary"
      >
        <Download size={16} />
        {t('downloadDesktopBtn')}
      </a>
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel ncm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Disc3 size={20} className="accent-text" />
            <div>
              <h2>{t('accountsHubTitle')}</h2>
              <p>{t('accountsHubSub')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* 3 Platform Switcher Tabs */}
        <div className="ncm-tabs-row">
          <div className="tab-pills">
            <button
              type="button"
              className={`tab-pill platform-pill ncm ${platform === 'netease' ? 'active' : ''}`}
              onClick={() => setPlatform('netease')}
            >
              <span className={`platform-dot ${neteaseProfile ? 'on' : 'ncm'}`} />
              {t('neteaseTab')}
              {neteaseProfile && <small>· {neteaseProfile.nickname}</small>}
            </button>

            <button
              type="button"
              className={`tab-pill platform-pill qq ${platform === 'qqmusic' ? 'active' : ''}`}
              onClick={() => setPlatform('qqmusic')}
            >
              <span className={`platform-dot ${qqProfile ? 'on' : 'qq'}`} />
              {t('qqTab')}
              {qqProfile && <small>· {qqProfile.nickname}</small>}
            </button>

            <button
              type="button"
              className={`tab-pill platform-pill sp ${platform === 'spotify' ? 'active' : ''}`}
              onClick={() => setPlatform('spotify')}
            >
              <span className={`platform-dot ${spotifyProfile ? 'on' : 'sp'}`} />
              {t('spotifyTab')}
              {spotifyProfile && <small>· {spotifyProfile.displayName}</small>}
            </button>
          </div>

          <div className="pressing-picker">
            <span className="muted-label">{t('vinylPressing')}</span>
            <select
              value={selectedFinish}
              onChange={(e) => setSelectedFinish(e.target.value as VinylFinish)}
              aria-label="Vinyl Finish"
            >
              <option value="black-180g">{t('finishBlack')}</option>
              <option value="ruby-red">{t('finishRuby')}</option>
              <option value="cobalt-blue">{t('finishCobalt')}</option>
              <option value="amber-gold">{t('finishAmber')}</option>
              <option value="mint-cream">{t('finishMint')}</option>
              <option value="frosted-clear">{t('finishClear')}</option>
            </select>
          </div>
        </div>

        <div className="ncm-body">
          {/* ---------- NETEASE CLOUD MUSIC ---------- */}
          {platform === 'netease' && (
            ncmOnline === false ? (
              renderDesktopDownloadCard()
            ) : !neteaseProfile ? (
              <div className="ncm-auth-panel">
                <div className="qr-stage">
                  <div className="qr-box">
                    {ncmQrImg ? (
                      <img src={ncmQrImg} alt="NetEase QR Login" className={ncmQrExpired ? 'qr-expired' : ''} />
                    ) : (
                      <Loader2 size={32} className="spin" />
                    )}
                  </div>
                  <p className="qr-status">{ncmQrStatus}</p>
                  <button type="button" className="btn-secondary small" onClick={() => void startNeteaseQr()}>
                    <RefreshCw size={13} /> {t('refreshQr')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="ncm-list-section">
                <div className="ncm-section-bar">
                  <div className="tab-pills">
                    <button
                      type="button"
                      className={`chip-btn ${ncmTab === 'playlists' ? 'active-chip' : ''}`}
                      onClick={() => setNcmTab('playlists')}
                    >
                      <Library size={12} /> {t('myPlaylists')}
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${ncmTab === 'albums' ? 'active-chip' : ''}`}
                      onClick={() => setNcmTab('albums')}
                    >
                      <Disc3 size={12} /> {t('savedAlbums')}
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${ncmTab === 'discover' ? 'active-chip' : ''}`}
                      onClick={() => setNcmTab('discover')}
                    >
                      <Sparkles size={12} /> {t('discover')}
                    </button>
                  </div>

                  <div className="ncm-right-controls">
                    <select
                      value={ncmQuality}
                      onChange={(e) => {
                        const q = e.target.value as NeteaseQualityLevel;
                        setNcmQuality(q);
                        setNeteaseQuality(q);
                      }}
                    >
                      <option value="standard">Standard 128k</option>
                      <option value="exhigh">EXHigh 320k</option>
                      <option value="lossless">Lossless FLAC</option>
                      <option value="hires">Hi-Res</option>
                    </select>
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={syncingBatch || syncingShelf}
                      onClick={async () => {
                        if (onSyncPlatformShelf) {
                          await onSyncPlatformShelf('netease');
                          return;
                        }
                        setSyncingBatch(true);
                        try {
                          const list = ncmTab === 'discover' ? ncmDiscover : ncmPlaylists;
                          const built: AlbumRecord[] = [];
                          for (let i = 0; i < Math.min(8, list.length); i++) {
                            built.push(await buildAlbumFromNeteasePlaylist(list[i], FINISH_CYCLE[i % FINISH_CYCLE.length]));
                          }
                          onAddAlbums(built, false);
                          onClose();
                        } finally {
                          setSyncingBatch(false);
                        }
                      }}
                    >
                      {syncingBatch || syncingShelf ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                      {t('syncTop8')}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost small"
                      onClick={() => {
                        setNeteaseCookie('');
                        setNcmPlaylists([]);
                        setNcmAlbums([]);
                        onNeteaseProfileChange(null);
                      }}
                    >
                      <LogOut size={13} /> {t('signOut')}
                    </button>
                  </div>
                </div>

                {ncmLoading ? (
                  <div className="loading-center">
                    <Loader2 size={26} className="spin" />
                  </div>
                ) : ncmTab === 'albums' ? (
                  <div className="online-results-grid">
                    {ncmAlbums.map((alb) => (
                      <div key={alb.id} className="online-card">
                        <div className="online-cover-wrap">
                          <img src={alb.picUrl} alt={alb.name} loading="lazy" />
                          <span className="year-badge">{alb.year}</span>
                        </div>
                        <div className="online-card-body">
                          <div className="result-title">{alb.name}</div>
                          <div className="result-artist">{alb.artist}</div>
                        </div>
                        <div className="ncm-card-btns">
                          <button
                            type="button"
                            className="btn-add-shelf"
                            disabled={pressingId === `ncm-a-${alb.id}`}
                            onClick={async () => {
                              setPressingId(`ncm-a-${alb.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromNeteaseAlbum(alb, selectedFinish)], false);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Plus size={13} /> {t('shelf')}
                          </button>
                          <button
                            type="button"
                            className="btn-add-shelf play-now"
                            disabled={pressingId === `ncm-a-${alb.id}`}
                            onClick={async () => {
                              setPressingId(`ncm-a-${alb.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromNeteaseAlbum(alb, selectedFinish)], true);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Play size={13} /> {t('spin')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="online-results-grid">
                    {(ncmTab === 'discover' ? ncmDiscover : ncmPlaylists).map((pl) => (
                      <div key={pl.id} className="online-card">
                        <div className="online-cover-wrap">
                          <img src={pl.coverImgUrl} alt={pl.name} loading="lazy" />
                          <span className="year-badge">{pl.trackCount}</span>
                        </div>
                        <div className="online-card-body">
                          <div className="result-title">{pl.name}</div>
                          <div className="result-artist">{pl.creator}</div>
                        </div>
                        <div className="ncm-card-btns">
                          <button
                            type="button"
                            className="btn-add-shelf"
                            disabled={pressingId === `ncm-p-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`ncm-p-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromNeteasePlaylist(pl, selectedFinish)], false);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Plus size={13} /> {t('shelf')}
                          </button>
                          <button
                            type="button"
                            className="btn-add-shelf play-now"
                            disabled={pressingId === `ncm-p-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`ncm-p-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromNeteasePlaylist(pl, selectedFinish)], true);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Play size={13} /> {t('spin')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {/* ---------- QQ MUSIC ---------- */}
          {platform === 'qqmusic' && (
            !qqAvailable ? (
              renderDesktopDownloadCard()
            ) : !qqProfile ? (
              <div className="ncm-auth-panel">
                <div className="qr-stage">
                  <div className="qr-box">
                    {qqQrImg ? (
                      <img src={qqQrImg} alt="QQ Music QR Login" className={qqQrExpired ? 'qr-expired' : ''} />
                    ) : (
                      <Loader2 size={32} className="spin" />
                    )}
                  </div>
                  <p className="qr-status">{qqQrStatus}</p>
                  <div className="qr-actions">
                    <button type="button" className="btn-secondary small" onClick={() => void startQqQr()}>
                      <RefreshCw size={13} /> {t('refreshQr')}
                    </button>
                    {isDesktop && (
                      <button type="button" className="btn-primary small" onClick={() => void handleNativeQqWindow()}>
                        <QrCode size={13} /> {t('openQqNativeWindow')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="ncm-list-section">
                <div className="ncm-section-bar">
                  <span>QQ Music · {qqProfile.nickname} ({qqPlaylists.length})</span>
                  <div className="ncm-right-controls">
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={syncingBatch || syncingShelf || qqPlaylists.length === 0}
                      onClick={async () => {
                        if (onSyncPlatformShelf) {
                          await onSyncPlatformShelf('qqmusic');
                          return;
                        }
                        setSyncingBatch(true);
                        try {
                          const built: AlbumRecord[] = [];
                          for (let i = 0; i < Math.min(8, qqPlaylists.length); i++) {
                            built.push(await buildAlbumFromQqPlaylist(qqPlaylists[i], FINISH_CYCLE[i % FINISH_CYCLE.length]));
                          }
                          onAddAlbums(built, false);
                          onClose();
                        } finally {
                          setSyncingBatch(false);
                        }
                      }}
                    >
                      {syncingBatch || syncingShelf ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                      {t('syncTop8')}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost small"
                      onClick={() => {
                        setQqCookie('');
                        setQqPlaylists([]);
                        onQqProfileChange(null);
                      }}
                    >
                      <LogOut size={13} /> {t('signOut')}
                    </button>
                  </div>
                </div>

                {qqLoading ? (
                  <div className="loading-center">
                    <Loader2 size={26} className="spin" />
                  </div>
                ) : (
                  <div className="online-results-grid">
                    {qqPlaylists.map((pl) => (
                      <div key={pl.id} className="online-card">
                        <div className="online-cover-wrap">
                          <img src={pl.coverUrl} alt={pl.name} loading="lazy" />
                          <span className="year-badge">{pl.trackCount}</span>
                        </div>
                        <div className="online-card-body">
                          <div className="result-title">{pl.name}</div>
                          <div className="result-artist">{pl.creator}</div>
                        </div>
                        <div className="ncm-card-btns">
                          <button
                            type="button"
                            className="btn-add-shelf"
                            disabled={pressingId === `qq-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`qq-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromQqPlaylist(pl, selectedFinish)], false);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Plus size={13} /> {t('shelf')}
                          </button>
                          <button
                            type="button"
                            className="btn-add-shelf play-now"
                            disabled={pressingId === `qq-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`qq-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromQqPlaylist(pl, selectedFinish)], true);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Play size={13} /> {t('spin')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {/* ---------- SPOTIFY ---------- */}
          {platform === 'spotify' && (
            !spotifyProfile ? (
              <form className="spotify-auth-card" onSubmit={(e) => void handleSpotifySignIn(e)}>
                <h3>{t('spotifyConnectTitle')}</h3>
                <p className="muted-small">
                  Create a free Spotify App at{' '}
                  <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer" className="accent-link">
                    developer.spotify.com/dashboard <ExternalLink size={11} />
                  </a>
                  , add the Redirect URI below, and paste your Client ID:
                </p>

                <div className="redirect-uri-row">
                  <code>{getSpotifyRedirectUri()}</code>
                  <button
                    type="button"
                    className="btn-secondary small"
                    onClick={() => {
                      void navigator.clipboard.writeText(getSpotifyRedirectUri());
                      setCopiedUri(true);
                      setTimeout(() => setCopiedUri(false), 1800);
                    }}
                  >
                    {copiedUri ? <Check size={13} /> : <Copy size={13} />}
                    {copiedUri ? t('copied') : t('copyRedirectUri')}
                  </button>
                </div>

                <label className="field full-width">
                  <span>Spotify Client ID</span>
                  <input
                    type="text"
                    value={spClientId}
                    onChange={(e) => setSpClientId(e.target.value)}
                    placeholder="e.g. 4a9c2b8f..."
                    required
                  />
                </label>

                {spError && <div className="search-error-banner">{spError}</div>}

                <button type="submit" className="btn-spotify" disabled={spLoading || !spClientId.trim()}>
                  {spLoading ? <Loader2 size={15} className="spin" /> : <Disc3 size={15} />}
                  {t('spotifyConnectBtn')}
                </button>
              </form>
            ) : (
              <div className="ncm-list-section">
                <div className="ncm-section-bar">
                  <div className="tab-pills">
                    <button
                      type="button"
                      className={`chip-btn ${spTab === 'playlists' ? 'active-chip' : ''}`}
                      onClick={() => setSpTab('playlists')}
                    >
                      <Library size={12} /> {t('myPlaylists')}
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${spTab === 'albums' ? 'active-chip' : ''}`}
                      onClick={() => setSpTab('albums')}
                    >
                      <Disc3 size={12} /> {t('savedAlbums')}
                    </button>
                  </div>
                  <div className="ncm-right-controls">
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={syncingShelf}
                      onClick={() => void onSyncPlatformShelf?.('spotify')}
                    >
                      {syncingShelf ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                      {t('syncTop8')}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost small"
                      onClick={() => {
                        clearSpotifyAuth();
                        setSpPlaylists([]);
                        setSpAlbums([]);
                        onSpotifyProfileChange(null);
                      }}
                    >
                      <LogOut size={13} /> {t('signOut')}
                    </button>
                  </div>
                </div>

                {spLoading ? (
                  <div className="loading-center">
                    <Loader2 size={26} className="spin" />
                  </div>
                ) : spTab === 'albums' ? (
                  <div className="online-results-grid">
                    {spAlbums.map((alb) => (
                      <div key={alb.id} className="online-card">
                        <div className="online-cover-wrap">
                          <img src={alb.coverUrl} alt={alb.name} loading="lazy" />
                          <span className="year-badge">{alb.year}</span>
                        </div>
                        <div className="online-card-body">
                          <div className="result-title">{alb.name}</div>
                          <div className="result-artist">{alb.artist}</div>
                        </div>
                        <div className="ncm-card-btns">
                          <button
                            type="button"
                            className="btn-add-shelf"
                            disabled={pressingId === `sp-a-${alb.id}`}
                            onClick={async () => {
                              setPressingId(`sp-a-${alb.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromSpotifyAlbum(alb, selectedFinish)], false);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Plus size={13} /> {t('shelf')}
                          </button>
                          <button
                            type="button"
                            className="btn-add-shelf play-now"
                            disabled={pressingId === `sp-a-${alb.id}`}
                            onClick={async () => {
                              setPressingId(`sp-a-${alb.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromSpotifyAlbum(alb, selectedFinish)], true);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Play size={13} /> {t('spin')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="online-results-grid">
                    {spPlaylists.map((pl) => (
                      <div key={pl.id} className="online-card">
                        <div className="online-cover-wrap">
                          <img src={pl.coverUrl} alt={pl.name} loading="lazy" />
                          <span className="year-badge">{pl.totalTracks}</span>
                        </div>
                        <div className="online-card-body">
                          <div className="result-title">{pl.name}</div>
                          <div className="result-artist">{pl.owner}</div>
                        </div>
                        <div className="ncm-card-btns">
                          <button
                            type="button"
                            className="btn-add-shelf"
                            disabled={pressingId === `sp-p-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`sp-p-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromSpotifyPlaylist(pl, selectedFinish)], false);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Plus size={13} /> {t('shelf')}
                          </button>
                          <button
                            type="button"
                            className="btn-add-shelf play-now"
                            disabled={pressingId === `sp-p-${pl.id}`}
                            onClick={async () => {
                              setPressingId(`sp-p-${pl.id}`);
                              try {
                                onAddAlbums([await buildAlbumFromSpotifyPlaylist(pl, selectedFinish)], true);
                                onClose();
                              } finally {
                                setPressingId(null);
                              }
                            }}
                          >
                            <Play size={13} /> {t('spin')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
