import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Globe, Library, Loader2, Music, Play, Plus, Search, Sparkles, X } from 'lucide-react';
import type { AlbumRecord, OnlineAlbumResult, OnlineSongResult, VinylFinish } from '../types/album';
import {
  buildAlbumFromOnlineSong,
  fetchOnlineAlbumDetails,
  searchOnlineAlbums,
  searchOnlineSongs,
} from '../services/albumSearchService';
import {
  buildAlbumFromNeteaseAlbum,
  buildAlbumFromNeteaseSong,
  checkNeteaseBridgeHealth,
  searchNeteaseCatalog,
  type NeteaseAlbumSummary,
  type NeteaseSongSummary,
} from '../services/neteaseService';
import {
  buildAlbumFromQqAlbum,
  buildAlbumFromQqSong,
  isQqBridgeAvailable,
  searchQqCatalog,
  type QQAlbumSummary,
  type QQSongSummary,
} from '../services/qqMusicService';
import {
  buildAlbumFromSpotifyAlbum,
  searchSpotifyCatalog,
  type SpotifyAlbumSummary,
  type SpotifyTrackSummary,
} from '../services/spotifyService';
import { useI18n, type TranslationKey } from '../i18n/I18nContext';

type SearchProvider = 'global' | 'netease' | 'qqmusic' | 'spotify';

interface SearchModalProps {
  isOpen: boolean;
  initialTab?: 'online' | 'shelf';
  initialQuery?: string;
  shelfAlbums: AlbumRecord[];
  spotifySignedIn: boolean;
  onClose: () => void;
  onSelectShelfAlbum: (album: AlbumRecord) => void;
  onPlayShelfAlbum?: (album: AlbumRecord) => void;
  onShelfHighlightChange: (matchedIds: string[] | null) => void;
  onAddAlbumAndPlay: (album: AlbumRecord, playNow: boolean, focusTrackTitle?: string, focusNeteaseId?: number, focusQqMid?: string) => void;
}

const HOT_QUERIES = ['Daft Punk', '周杰伦', 'The Weeknd', 'Miles Davis', 'Radiohead', 'Taylor Swift', 'Billie Eilish', 'Eason Chan'];

const FINISH_OPTIONS: Array<{ value: VinylFinish; key: TranslationKey }> = [
  { value: 'black-180g', key: 'finishBlack' },
  { value: 'ruby-red', key: 'finishRuby' },
  { value: 'cobalt-blue', key: 'finishCobalt' },
  { value: 'amber-gold', key: 'finishAmber' },
  { value: 'mint-cream', key: 'finishMint' },
  { value: 'frosted-clear', key: 'finishClear' },
];

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  initialTab = 'online',
  initialQuery = '',
  shelfAlbums,
  spotifySignedIn,
  onClose,
  onSelectShelfAlbum,
  onPlayShelfAlbum,
  onShelfHighlightChange,
  onAddAlbumAndPlay,
}) => {
  const { t } = useI18n();
  // Default to ONLINE SONG SEARCH!
  const [tab, setTab] = useState<'online' | 'shelf'>(initialTab);
  const [provider, setProvider] = useState<SearchProvider>('global');
  const [entityType, setEntityType] = useState<'song' | 'album'>('song');
  const [query, setQuery] = useState(initialQuery);
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [selectedFinish, setSelectedFinish] = useState<VinylFinish>('black-180g');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [ncmReady, setNcmReady] = useState(false);

  // Unified result states
  const [globalSongs, setGlobalSongs] = useState<OnlineSongResult[]>([]);
  const [globalAlbums, setGlobalAlbums] = useState<OnlineAlbumResult[]>([]);
  const [ncmSongs, setNcmSongs] = useState<NeteaseSongSummary[]>([]);
  const [ncmAlbums, setNcmAlbums] = useState<NeteaseAlbumSummary[]>([]);
  const [qqSongs, setQqSongs] = useState<QQSongSummary[]>([]);
  const [qqAlbums, setQqAlbums] = useState<QQAlbumSummary[]>([]);
  const [spSongs, setSpSongs] = useState<SpotifyTrackSummary[]>([]);
  const [spAlbums, setSpAlbums] = useState<SpotifyAlbumSummary[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const qqReady = isQqBridgeAvailable();

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      if (initialQuery) setQuery(initialQuery);
      void checkNeteaseBridgeHealth().then((h) => setNcmReady(h.ok));
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, initialTab, initialQuery]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const a of shelfAlbums) {
      if (a.genre) set.add(a.genre.split('/')[0].trim());
    }
    return ['ALL', ...Array.from(set).slice(0, 8)];
  }, [shelfAlbums]);

  const shelfMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shelfAlbums.filter((a) => {
      if (selectedGenre !== 'ALL' && !a.genre.toLowerCase().includes(selectedGenre.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      const hay = [a.title, a.artist, a.genre, a.year, a.label, a.catalogNo, ...a.tracks.map((tr) => tr.title)]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [shelfAlbums, query, selectedGenre]);

  useEffect(() => {
    if (!isOpen || tab !== 'shelf') {
      onShelfHighlightChange(null);
      return;
    }
    if (!query.trim() && selectedGenre === 'ALL') onShelfHighlightChange(null);
    else onShelfHighlightChange(shelfMatches.map((a) => a.id));
  }, [isOpen, tab, query, selectedGenre, shelfMatches, onShelfHighlightChange]);

  const executeOnlineSearch = async (term: string, prov = provider, mode = entityType) => {
    const clean = term.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    try {
      if (prov === 'global') {
        if (mode === 'song') {
          const songs = await searchOnlineSongs(clean);
          setGlobalSongs(songs);
          if (songs.length === 0) setErrorMsg('No matching songs found.');
        } else {
          const { results } = await searchOnlineAlbums(clean);
          setGlobalAlbums(results);
          if (results.length === 0) setErrorMsg('No matching albums found.');
        }
      } else if (prov === 'netease') {
        if (!ncmReady) {
          setErrorMsg('NetEase Search requires the VinylFM Desktop App or local dev server.');
        } else {
          const res = await searchNeteaseCatalog(clean, mode);
          setNcmSongs(res.songs);
          setNcmAlbums(res.albums);
          if ((mode === 'song' && res.songs.length === 0) || (mode === 'album' && res.albums.length === 0)) {
            setErrorMsg('No results found on NetEase Cloud Music.');
          }
        }
      } else if (prov === 'qqmusic') {
        if (!qqReady) {
          setErrorMsg('QQ Music Search requires the VinylFM Desktop App or local dev server.');
        } else {
          const res = await searchQqCatalog(clean, mode);
          setQqSongs(res.songs);
          setQqAlbums(res.albums);
          if ((mode === 'song' && res.songs.length === 0) || (mode === 'album' && res.albums.length === 0)) {
            setErrorMsg('No results found on QQ Music (sign in for full catalog).');
          }
        }
      } else if (prov === 'spotify') {
        if (!spotifySignedIn) {
          setErrorMsg('Sign in to Spotify in Music Accounts to search Spotify.');
        } else {
          const res = await searchSpotifyCatalog(clean, mode === 'song' ? 'track' : 'album');
          setSpSongs(res.tracks);
          setSpAlbums(res.albums);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed — please check connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'online') {
      void executeOnlineSearch(query, provider, entityType);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="tab-pills">
            <button
              type="button"
              className={`tab-pill ${tab === 'online' ? 'active' : ''}`}
              onClick={() => setTab('online')}
            >
              <Globe size={15} />
              {t('onlineSearchTab')}
            </button>
            <button
              type="button"
              className={`tab-pill ${tab === 'shelf' ? 'active' : ''}`}
              onClick={() => setTab('shelf')}
            >
              <Library size={15} />
              {t('myShelf')} ({shelfAlbums.length})
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search">
            <X size={18} />
          </button>
        </div>

        <form className="search-form" onSubmit={handleSubmit}>
          <Search size={19} className="search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'online' ? t('searchOnlineInput') : t('searchShelfInput')}
          />
          {query && (
            <button type="button" className="clear-input-btn" onClick={() => setQuery('')}>
              {t('clear')}
            </button>
          )}
          {tab === 'online' && (
            <button type="submit" className="btn-primary" disabled={loading || !query.trim()}>
              {loading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
              {t('search')}
            </button>
          )}
        </form>

        {tab === 'online' ? (
          <div className="search-results-body">
            {/* Multi-Source + Song/Album Selector Bar */}
            <div className="online-toolbar">
              <div className="tab-pills">
                <button
                  type="button"
                  className={`chip-btn ${provider === 'global' ? 'active-chip' : ''}`}
                  onClick={() => {
                    setProvider('global');
                    if (query.trim()) void executeOnlineSearch(query, 'global', entityType);
                  }}
                >
                  {t('sourceGlobal')}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${provider === 'netease' ? 'active-chip' : ''}`}
                  onClick={() => {
                    setProvider('netease');
                    if (query.trim()) void executeOnlineSearch(query, 'netease', entityType);
                  }}
                >
                  {t('sourceNetease')}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${provider === 'qqmusic' ? 'active-chip' : ''}`}
                  onClick={() => {
                    setProvider('qqmusic');
                    if (query.trim()) void executeOnlineSearch(query, 'qqmusic', entityType);
                  }}
                >
                  {t('sourceQq')}
                </button>
                <button
                  type="button"
                  className={`chip-btn ${provider === 'spotify' ? 'active-chip' : ''}`}
                  onClick={() => {
                    setProvider('spotify');
                    if (query.trim()) void executeOnlineSearch(query, 'spotify', entityType);
                  }}
                >
                  {t('sourceSpotify')}
                </button>
              </div>

              <div className="ncm-right-controls">
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`seg-btn ${entityType === 'song' ? 'active' : ''}`}
                    onClick={() => {
                      setEntityType('song');
                      if (query.trim()) void executeOnlineSearch(query, provider, 'song');
                    }}
                  >
                    <Music size={12} /> {t('songsTab')}
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${entityType === 'album' ? 'active' : ''}`}
                    onClick={() => {
                      setEntityType('album');
                      if (query.trim()) void executeOnlineSearch(query, provider, 'album');
                    }}
                  >
                    <Disc3 size={12} /> {t('albumsTab')}
                  </button>
                </div>

                <select
                  value={selectedFinish}
                  onChange={(e) => setSelectedFinish(e.target.value as VinylFinish)}
                  aria-label="Vinyl Pressing Finish"
                >
                  {FINISH_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {t(f.key)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hot-chips">
              <span className="muted-label">
                <Sparkles size={13} /> {t('popular')}
              </span>
              {HOT_QUERIES.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setQuery(tag);
                    void executeOnlineSearch(tag, provider, entityType);
                  }}
                >
                  {tag}
                </button>
              ))}
            </div>

            {errorMsg && <div className="search-error-banner">{errorMsg}</div>}

            {loading ? (
              <div className="loading-center">
                <Loader2 size={28} className="spin" />
                <span>{t('searchingCatalog')}</span>
              </div>
            ) : provider === 'global' && entityType === 'song' ? (
              <div className="ncm-songs-list">
                {globalSongs.map((song) => (
                  <div key={song.id} className="ncm-song-row static">
                    <img src={song.coverUrl} alt={song.albumName} />
                    <div className="ncm-song-info">
                      <div className="result-title">{song.title}</div>
                      <div className="result-artist">
                        {song.artist} · {song.albumName}
                      </div>
                    </div>
                    <span className="track-dur">{song.duration}</span>
                    <button
                      type="button"
                      className="btn-secondary small"
                      disabled={addingId === song.id}
                      onClick={async () => {
                        setAddingId(song.id);
                        try {
                          const alb = await buildAlbumFromOnlineSong(song, selectedFinish);
                          onAddAlbumAndPlay(alb, false);
                          onClose();
                        } finally {
                          setAddingId(null);
                        }
                      }}
                    >
                      <Plus size={13} /> {t('shelf')}
                    </button>
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={addingId === song.id}
                      onClick={async () => {
                        setAddingId(song.id);
                        try {
                          const alb = await buildAlbumFromOnlineSong(song, selectedFinish);
                          onAddAlbumAndPlay(alb, true, song.title);
                          onClose();
                        } finally {
                          setAddingId(null);
                        }
                      }}
                    >
                      {addingId === song.id ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                      {t('spinNow')}
                    </button>
                  </div>
                ))}
                {globalSongs.length === 0 && !errorMsg && (
                  <div className="empty-state">
                    <Music size={36} className="muted-icon" />
                    <p>{t('searchOnlineInput')}</p>
                  </div>
                )}
              </div>
            ) : provider === 'global' && entityType === 'album' ? (
              <div className="online-results-grid">
                {globalAlbums.map((item) => (
                  <div key={`${item.source}-${item.id}`} className="online-card">
                    <div className="online-cover-wrap">
                      <img src={item.coverUrl} alt={item.title} loading="lazy" />
                      <span className="year-badge">{item.year}</span>
                    </div>
                    <div className="online-card-body">
                      <div className="result-title">{item.title}</div>
                      <div className="result-artist">{item.artist}</div>
                    </div>
                    <div className="ncm-card-btns">
                      <button
                        type="button"
                        className="btn-add-shelf"
                        disabled={addingId === item.id}
                        onClick={async () => {
                          setAddingId(item.id);
                          try {
                            const { tracks, palette, cachedCoverDataUrl } = await fetchOnlineAlbumDetails(item);
                            onAddAlbumAndPlay(
                              {
                                id: `online-${item.source}-${item.id}`,
                                title: item.title,
                                artist: item.artist,
                                year: item.year,
                                genre: item.genre,
                                label: 'Apple Digital Master',
                                catalogNo: `LP-${item.id.slice(-4)}`,
                                coverUrl: cachedCoverDataUrl,
                                vinylFinish: selectedFinish,
                                jacketFinish: 'semi-gloss',
                                palette,
                                tracks,
                                audioUrl: tracks.find((tr) => tr.previewUrl)?.previewUrl,
                                source: 'online',
                                createdAt: Date.now(),
                              },
                              false
                            );
                            onClose();
                          } finally {
                            setAddingId(null);
                          }
                        }}
                      >
                        <Plus size={13} /> {t('shelf')}
                      </button>
                      <button
                        type="button"
                        className="btn-add-shelf play-now"
                        disabled={addingId === item.id}
                        onClick={async () => {
                          setAddingId(item.id);
                          try {
                            const { tracks, palette, cachedCoverDataUrl } = await fetchOnlineAlbumDetails(item);
                            onAddAlbumAndPlay(
                              {
                                id: `online-${item.source}-${item.id}`,
                                title: item.title,
                                artist: item.artist,
                                year: item.year,
                                genre: item.genre,
                                label: 'Apple Digital Master',
                                catalogNo: `LP-${item.id.slice(-4)}`,
                                coverUrl: cachedCoverDataUrl,
                                vinylFinish: selectedFinish,
                                jacketFinish: 'semi-gloss',
                                palette,
                                tracks,
                                audioUrl: tracks.find((tr) => tr.previewUrl)?.previewUrl,
                                source: 'online',
                                createdAt: Date.now(),
                              },
                              true
                            );
                            onClose();
                          } finally {
                            setAddingId(null);
                          }
                        }}
                      >
                        <Play size={13} /> {t('spinNow')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : provider === 'netease' && entityType === 'song' ? (
              <div className="ncm-songs-list">
                {ncmSongs.map((song) => (
                  <div key={song.id} className="ncm-song-row static">
                    <img src={song.picUrl} alt={song.albumName} />
                    <div className="ncm-song-info">
                      <div className="result-title">{song.name}</div>
                      <div className="result-artist">
                        {song.artist} · {song.albumName}
                      </div>
                    </div>
                    <span className="track-dur">{song.duration}</span>
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={addingId === `ncm-s-${song.id}`}
                      onClick={async () => {
                        setAddingId(`ncm-s-${song.id}`);
                        try {
                          const alb = await buildAlbumFromNeteaseSong(song, selectedFinish);
                          onAddAlbumAndPlay(alb, true, song.name, song.id);
                          onClose();
                        } finally {
                          setAddingId(null);
                        }
                      }}
                    >
                      {addingId === `ncm-s-${song.id}` ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                      {t('spinNow')}
                    </button>
                  </div>
                ))}
              </div>
            ) : provider === 'netease' && entityType === 'album' ? (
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
                        onClick={async () => {
                          setAddingId(`ncm-a-${alb.id}`);
                          try {
                            onAddAlbumAndPlay(await buildAlbumFromNeteaseAlbum(alb, selectedFinish), false);
                            onClose();
                          } finally {
                            setAddingId(null);
                          }
                        }}
                      >
                        <Plus size={13} /> {t('shelf')}
                      </button>
                      <button
                        type="button"
                        className="btn-add-shelf play-now"
                        onClick={async () => {
                          setAddingId(`ncm-a-${alb.id}`);
                          try {
                            onAddAlbumAndPlay(await buildAlbumFromNeteaseAlbum(alb, selectedFinish), true);
                            onClose();
                          } finally {
                            setAddingId(null);
                          }
                        }}
                      >
                        <Play size={13} /> {t('spinNow')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : provider === 'qqmusic' && entityType === 'song' ? (
              <div className="ncm-songs-list">
                {qqSongs.map((song) => (
                  <div key={song.mid} className="ncm-song-row static">
                    {song.coverUrl ? <img src={song.coverUrl} alt={song.albumName} /> : <Disc3 size={34} className="muted-icon" />}
                    <div className="ncm-song-info">
                      <div className="result-title">{song.name}</div>
                      <div className="result-artist">
                        {song.artist} · {song.albumName}
                      </div>
                    </div>
                    <span className="track-dur">{song.duration}</span>
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={addingId === `qq-s-${song.mid}`}
                      onClick={async () => {
                        setAddingId(`qq-s-${song.mid}`);
                        try {
                          const alb = await buildAlbumFromQqSong(song, selectedFinish);
                          onAddAlbumAndPlay(alb, true, song.name, undefined, song.mid);
                          onClose();
                        } finally {
                          setAddingId(null);
                        }
                      }}
                    >
                      <Play size={13} /> {t('spinNow')}
                    </button>
                  </div>
                ))}
              </div>
            ) : provider === 'qqmusic' && entityType === 'album' ? (
              <div className="online-results-grid">
                {qqAlbums.map((alb) => (
                  <div key={alb.mid} className="online-card">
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
                        onClick={async () => {
                          onAddAlbumAndPlay(await buildAlbumFromQqAlbum(alb, selectedFinish), false);
                          onClose();
                        }}
                      >
                        <Plus size={13} /> {t('shelf')}
                      </button>
                      <button
                        type="button"
                        className="btn-add-shelf play-now"
                        onClick={async () => {
                          onAddAlbumAndPlay(await buildAlbumFromQqAlbum(alb, selectedFinish), true);
                          onClose();
                        }}
                      >
                        <Play size={13} /> {t('spinNow')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : provider === 'spotify' && entityType === 'song' ? (
              <div className="ncm-songs-list">
                {spSongs.map((song) => (
                  <div key={song.id} className="ncm-song-row static">
                    <img src={song.coverUrl} alt={song.albumName} />
                    <div className="ncm-song-info">
                      <div className="result-title">{song.name}</div>
                      <div className="result-artist">
                        {song.artist} · {song.albumName}
                      </div>
                    </div>
                    <span className="track-dur">{song.duration}</span>
                    <button
                      type="button"
                      className="btn-primary small"
                      onClick={async () => {
                        const alb = await buildAlbumFromSpotifyAlbum(
                          {
                            id: song.albumId,
                            name: song.albumName,
                            artist: song.artist,
                            year: 'LP',
                            coverUrl: song.coverUrl,
                            totalTracks: 1,
                          },
                          selectedFinish
                        );
                        onAddAlbumAndPlay(alb, true, song.name);
                        onClose();
                      }}
                    >
                      <Play size={13} /> {t('spinNow')}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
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
                        onClick={async () => {
                          onAddAlbumAndPlay(await buildAlbumFromSpotifyAlbum(alb, selectedFinish), false);
                          onClose();
                        }}
                      >
                        <Plus size={13} /> {t('shelf')}
                      </button>
                      <button
                        type="button"
                        className="btn-add-shelf play-now"
                        onClick={async () => {
                          onAddAlbumAndPlay(await buildAlbumFromSpotifyAlbum(alb, selectedFinish), true);
                          onClose();
                        }}
                      >
                        <Play size={13} /> {t('spinNow')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="search-results-body">
            <div className="hot-chips">
              {availableGenres.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`chip-btn ${selectedGenre === g ? 'active-chip' : ''}`}
                  onClick={() => setSelectedGenre(g)}
                >
                  {g === 'ALL' ? t('allGenres') : g}
                </button>
              ))}
            </div>
            <div className="search-meta-bar">
              <span>
                {query.trim() || selectedGenre !== 'ALL'
                  ? `${shelfMatches.length} / ${shelfAlbums.length}`
                  : t('allRecordsHint')}
              </span>
            </div>
            <div className="shelf-search-grid">
              {shelfMatches.map((album) => (
                <div key={album.id} className="shelf-result-card-wrap">
                  <button
                    type="button"
                    className="shelf-result-card"
                    onClick={() => {
                      onSelectShelfAlbum(album);
                      onClose();
                    }}
                  >
                    <img src={album.coverUrl} alt={album.title} />
                    <div className="shelf-result-info">
                      <div className="result-title">{album.title}</div>
                      <div className="result-artist">{album.artist}</div>
                      <div className="result-tags">
                        <span>{album.year}</span>
                        <span>{album.genre}</span>
                      </div>
                    </div>
                  </button>
                  {onPlayShelfAlbum && (
                    <button
                      type="button"
                      className="quick-play-card-btn"
                      title={t('spinNow')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayShelfAlbum(album);
                        onClose();
                      }}
                    >
                      <Play size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
