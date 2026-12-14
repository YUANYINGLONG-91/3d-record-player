import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Globe, Library, Loader2, Play, Plus, Search, Sparkles, X } from 'lucide-react';
import type { AlbumRecord, OnlineAlbumResult, VinylFinish } from '../types/album';
import { fetchOnlineAlbumDetails, searchOnlineAlbums } from '../services/albumSearchService';

interface SearchModalProps {
  isOpen: boolean;
  initialTab?: 'shelf' | 'online';
  initialQuery?: string;
  shelfAlbums: AlbumRecord[];
  onClose: () => void;
  onSelectShelfAlbum: (album: AlbumRecord) => void;
  onPlayShelfAlbum?: (album: AlbumRecord) => void;
  onShelfHighlightChange: (matchedIds: string[] | null) => void;
  onAddOnlineAlbum: (album: AlbumRecord) => void;
}

const HOT_QUERIES = ['City Pop', 'Miles Davis', 'Daft Punk', 'Ryuichi Sakamoto', 'Pink Floyd', 'Radiohead', 'Bill Evans', 'Nujabes'];

const FINISH_OPTIONS: Array<{ value: VinylFinish; label: string; dot: string }> = [
  { value: 'black-180g', label: '180g Classic Black', dot: '#1c1c20' },
  { value: 'ruby-red', label: 'Translucent Ruby Red', dot: '#9e1b2c' },
  { value: 'cobalt-blue', label: 'Deep Cobalt Blue', dot: '#1e50a2' },
  { value: 'amber-gold', label: 'Amber Gold', dot: '#c97b1e' },
  { value: 'mint-cream', label: 'Mint Cream', dot: '#9fc5b2' },
  { value: 'frosted-clear', label: 'Frosted Clear', dot: '#cbd7dc' },
];

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  initialTab = 'shelf',
  initialQuery = '',
  shelfAlbums,
  onClose,
  onSelectShelfAlbum,
  onPlayShelfAlbum,
  onShelfHighlightChange,
  onAddOnlineAlbum,
}) => {
  const [tab, setTab] = useState<'shelf' | 'online'>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [providerLabel, setProviderLabel] = useState('');
  const [onlineResults, setOnlineResults] = useState<OnlineAlbumResult[]>([]);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [selectedFinish, setSelectedFinish] = useState<VinylFinish>('black-180g');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      if (initialQuery) setQuery(initialQuery);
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
      const hay = [
        a.title,
        a.artist,
        a.genre,
        a.year,
        a.label,
        a.catalogNo,
        ...a.tracks.map((t) => t.title),
      ]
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
    if (!query.trim() && selectedGenre === 'ALL') {
      onShelfHighlightChange(null);
    } else {
      onShelfHighlightChange(shelfMatches.map((a) => a.id));
    }
  }, [isOpen, tab, query, selectedGenre, shelfMatches, onShelfHighlightChange]);

  const runOnlineSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setOnlineLoading(true);
    setOnlineError('');
    try {
      const { results, providerLabel: label } = await searchOnlineAlbums(clean);
      setOnlineResults(results);
      setProviderLabel(label);
      if (results.length === 0) {
        setOnlineError('No matching albums found. Try another artist or title, or use Upload Album to press a custom record.');
      }
    } catch {
      setOnlineError('Online catalog search is currently unreachable. Check your network or upload an album locally.');
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'online') {
      void runOnlineSearch(query);
    }
  };

  const handleAddResult = async (item: OnlineAlbumResult) => {
    setAddingId(item.id);
    try {
      const { tracks, palette, cachedCoverDataUrl } = await fetchOnlineAlbumDetails(item);
      const newAlbum: AlbumRecord = {
        id: `online-${item.source}-${item.id}-${Date.now().toString(36)}`,
        title: item.title,
        artist: item.artist,
        year: item.year,
        genre: item.genre,
        label: item.source === 'itunes' ? 'Apple Digital Master' : 'MusicBrainz Archive',
        catalogNo: `LP-${item.id.slice(-4).toUpperCase()}`,
        coverUrl: cachedCoverDataUrl,
        vinylFinish: selectedFinish,
        jacketFinish: 'semi-gloss',
        palette,
        tracks,
        audioUrl: item.previewUrl || tracks.find((t) => t.previewUrl)?.previewUrl,
        source: 'online',
        notes: 'Fetched from online catalog and pressed onto the 3D vinyl shelf.',
        createdAt: Date.now(),
      };
      onAddOnlineAlbum(newAlbum);
      onClose();
    } finally {
      setAddingId(null);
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
              className={`tab-pill ${tab === 'shelf' ? 'active' : ''}`}
              onClick={() => setTab('shelf')}
            >
              <Library size={15} />
              My Shelf ({shelfAlbums.length})
            </button>
            <button
              type="button"
              className={`tab-pill ${tab === 'online' ? 'active' : ''}`}
              onClick={() => setTab('online')}
            >
              <Globe size={15} />
              Online Catalog Search
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search">
            <X size={18} />
          </button>
        </div>

        <form className="search-form" onSubmit={handleSubmit}>
          <Search size={18} className="search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'shelf'
                ? 'Search shelf by album title, artist, genre, year, or track...'
                : 'Search global catalog (e.g. Abbey Road, Daft Punk, City Pop)...'
            }
          />
          {query && (
            <button type="button" className="clear-input-btn" onClick={() => setQuery('')}>
              Clear
            </button>
          )}
          {tab === 'online' && (
            <button type="submit" className="btn-primary" disabled={onlineLoading || !query.trim()}>
              {onlineLoading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
              Search
            </button>
          )}
        </form>

        {tab === 'shelf' ? (
          <div className="search-results-body">
            <div className="hot-chips">
              {availableGenres.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`chip-btn ${selectedGenre === g ? 'active-chip' : ''}`}
                  onClick={() => setSelectedGenre(g)}
                >
                  {g === 'ALL' ? 'All Genres' : g}
                </button>
              ))}
            </div>
            <div className="search-meta-bar">
              <span>
                {query.trim() || selectedGenre !== 'ALL'
                  ? `Showing ${shelfMatches.length} matching records (highlighted on the 3D shelf)`
                  : 'All records on your shelf — click any album to pull out and inspect in 3D'}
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
                      title="Play directly on turntable"
                      aria-label={`Play ${album.title}`}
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
              {shelfMatches.length === 0 && (
                <div className="empty-state">
                  <p>No records matching "{query}" on your shelf.</p>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setTab('online');
                      void runOnlineSearch(query);
                    }}
                  >
                    <Globe size={15} /> Search online catalog for "{query}"
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="search-results-body">
            <div className="online-toolbar">
              <div className="hot-chips">
                <span className="muted-label">
                  <Sparkles size={13} /> Popular:
                </span>
                {HOT_QUERIES.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="chip-btn"
                    onClick={() => {
                      setQuery(tag);
                      void runOnlineSearch(tag);
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div className="pressing-picker">
                <span className="muted-label">Vinyl Pressing:</span>
                <select
                  value={selectedFinish}
                  onChange={(e) => setSelectedFinish(e.target.value as VinylFinish)}
                  aria-label="Vinyl Pressing Finish"
                >
                  {FINISH_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {providerLabel && !onlineLoading && onlineResults.length > 0 && (
              <div className="search-meta-bar">
                <span>Source: {providerLabel} · Click "Add to 3D Shelf" to fetch tracks and auto-extract sleeve palette</span>
              </div>
            )}

            {onlineError && <div className="search-error-banner">{onlineError}</div>}

            {onlineLoading ? (
              <div className="loading-center">
                <Loader2 size={28} className="spin" />
                <span>Searching global album artwork & tracklists...</span>
              </div>
            ) : (
              <div className="online-results-grid">
                {onlineResults.map((item) => (
                  <div key={`${item.source}-${item.id}`} className="online-card">
                    <div className="online-cover-wrap">
                      <img src={item.coverUrl} alt={item.title} loading="lazy" />
                      <span className="year-badge">{item.year}</span>
                    </div>
                    <div className="online-card-body">
                      <div className="result-title" title={item.title}>
                        {item.title}
                      </div>
                      <div className="result-artist" title={item.artist}>
                        {item.artist}
                      </div>
                      <div className="result-sub">{item.genre}</div>
                    </div>
                    <button
                      type="button"
                      className="btn-add-shelf"
                      disabled={addingId === item.id}
                      onClick={() => void handleAddResult(item)}
                    >
                      {addingId === item.id ? (
                        <>
                          <Loader2 size={14} className="spin" /> Pressing...
                        </>
                      ) : (
                        <>
                          <Plus size={14} /> Add to 3D Shelf
                        </>
                      )}
                    </button>
                  </div>
                ))}
                {!onlineLoading && onlineResults.length === 0 && !onlineError && (
                  <div className="empty-state">
                    <Disc3 size={36} className="muted-icon" />
                    <p>Search any album or artist above, or click a curated tag to fetch high-resolution covers and press them onto your 3D vinyl shelf.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
