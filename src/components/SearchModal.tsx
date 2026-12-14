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

const HOT_QUERIES = ['City Pop', 'Miles Davis', 'Daft Punk', '坂本龙一', '周杰伦', 'Pink Floyd', 'Radiohead', 'Bill Evans'];

const FINISH_OPTIONS: Array<{ value: VinylFinish; label: string; dot: string }> = [
  { value: 'black-180g', label: '180g 经典黑胶', dot: '#1c1c20' },
  { value: 'ruby-red', label: '宝石红彩胶', dot: '#9e1b2c' },
  { value: 'cobalt-blue', label: '深海钴蓝', dot: '#1e50a2' },
  { value: 'amber-gold', label: '琥珀金彩胶', dot: '#c97b1e' },
  { value: 'mint-cream', label: '薄荷奶白', dot: '#9fc5b2' },
  { value: 'frosted-clear', label: '磨砂透明', dot: '#cbd7dc' },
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
        setOnlineError('未搜索到匹配的专辑封面，可以换个歌手或英文名试试，也可以切换“上传专辑”自定义添加。');
      }
    } catch {
      setOnlineError('在线曲库搜索暂时不可达（可能处于离线状态），请检查网络或使用本地上传。');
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
        notes: '从网页在线搜索并自动压制上架至 3D 唱片架。',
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
              架上检索 ({shelfAlbums.length})
            </button>
            <button
              type="button"
              className={`tab-pill ${tab === 'online' ? 'active' : ''}`}
              onClick={() => setTab('online')}
            >
              <Globe size={15} />
              在线搜专辑封面上架
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭搜索">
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
                ? '搜索架上的专辑名、歌手、曲风、年份或曲目名称...'
                : '直接输入专辑名或歌手搜索（如：Abbey Road / 周杰伦 / City Pop）...'
            }
          />
          {query && (
            <button type="button" className="clear-input-btn" onClick={() => setQuery('')}>
              清空
            </button>
          )}
          {tab === 'online' && (
            <button type="submit" className="btn-primary" disabled={onlineLoading || !query.trim()}>
              {onlineLoading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
              搜索曲库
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
                  {g === 'ALL' ? '全部流派' : g}
                </button>
              ))}
            </div>
            <div className="search-meta-bar">
              <span>
                {query.trim() || selectedGenre !== 'ALL'
                  ? `架上匹配 ${shelfMatches.length} 张唱片（已在 3D 唱片架上高亮突出）`
                  : '展示全部架上藏品 — 点击直接滑出黑胶并拉近镜头'}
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
                      title="直接放到唱机播放"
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
                  <p>当前架上没有匹配“{query}”的专辑。</p>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setTab('online');
                      void runOnlineSearch(query);
                    }}
                  >
                    <Globe size={15} /> 去在线唱片库搜索“{query}”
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
                  <Sparkles size={13} /> 热门检索:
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
                <span className="muted-label">压制胶片材质:</span>
                <select
                  value={selectedFinish}
                  onChange={(e) => setSelectedFinish(e.target.value as VinylFinish)}
                  aria-label="压制胶片材质"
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
                <span>数据源：{providerLabel} · 点击“上架到 3D 架”将自动拉取曲目与封面色板</span>
              </div>
            )}

            {onlineError && <div className="search-error-banner">{onlineError}</div>}

            {onlineLoading ? (
              <div className="loading-center">
                <Loader2 size={28} className="spin" />
                <span>正在检索全球唱片封面与曲目档案...</span>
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
                          <Loader2 size={14} className="spin" /> 压制上架中...
                        </>
                      ) : (
                        <>
                          <Plus size={14} /> 上架到 3D 唱片架
                        </>
                      )}
                    </button>
                  </div>
                ))}
                {!onlineLoading && onlineResults.length === 0 && !onlineError && (
                  <div className="empty-state">
                    <Disc3 size={36} className="muted-icon" />
                    <p>输入任意专辑名称、艺术家或点击上方热门标签，即可直接搜索高分辨率封面并制作成 3D 黑胶唱片。</p>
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
