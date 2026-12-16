import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  Library,
  Play,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { AlbumRecord } from '../types/album';
import {
  getPageForAlbumIndex,
  isPlaylistRecord,
  MAX_PINNED_SLOTS,
  SHELF_PAGE_SIZE,
} from '../utils/albumHelpers';
import { useI18n } from '../i18n/I18nContext';

type LibraryFilter = 'all' | 'pinned' | 'playlists' | 'albums' | 'local';

interface LibraryDrawerProps {
  isOpen: boolean;
  albums: AlbumRecord[];
  playingAlbumId: string | null;
  selectedAlbumId: string | null;
  onClose: () => void;
  onLocateAlbum: (album: AlbumRecord) => void;
  onPlayAlbum: (album: AlbumRecord) => void;
  onTogglePin: (albumId: string) => void;
  onMoveAlbum: (albumId: string, dir: -1 | 1) => void;
  onDeleteAlbum: (albumId: string) => void;
}

export const LibraryDrawer: React.FC<LibraryDrawerProps> = ({
  isOpen,
  albums,
  playingAlbumId,
  selectedAlbumId,
  onClose,
  onLocateAlbum,
  onPlayAlbum,
  onTogglePin,
  onMoveAlbum,
  onDeleteAlbum,
}) => {
  const { lang } = useI18n();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [query, setQuery] = useState('');

  const pinnedCount = useMemo(() => albums.filter((a) => a.pinned).length, [albums]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return albums
      .map((album, index) => ({ album, index }))
      .filter(({ album }) => {
        if (filter === 'pinned' && !album.pinned) return false;
        if (filter === 'playlists' && !isPlaylistRecord(album)) return false;
        if (filter === 'albums' && (isPlaylistRecord(album) || album.source === 'uploaded')) return false;
        if (filter === 'local' && album.source !== 'uploaded') return false;
        if (!q) return true;
        return (
          album.title.toLowerCase().includes(q) ||
          album.artist.toLowerCase().includes(q) ||
          album.genre.toLowerCase().includes(q) ||
          album.label.toLowerCase().includes(q)
        );
      });
  }, [albums, filter, query]);

  if (!isOpen) return null;

  const totalPages = Math.max(1, Math.ceil(albums.length / SHELF_PAGE_SIZE));

  return (
    <aside className="library-drawer" aria-label={lang === 'zh' ? '全部曲库管理' : 'Full Vinyl Library'}>
      <div className="library-drawer-header">
        <div className="library-title-row">
          <Library size={16} className="accent-text" />
          <div>
            <h3>{lang === 'zh' ? '全部黑胶与歌单曲库' : 'Full Vinyl Library'}</h3>
            <p>
              {lang === 'zh'
                ? `共 ${albums.length} 张 · ${totalPages} 页 3D 架 · 已置顶 ${pinnedCount}/${MAX_PINNED_SLOTS}`
                : `${albums.length} records · ${totalPages} shelf pages · ${pinnedCount}/${MAX_PINNED_SLOTS} pinned`}
            </p>
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Library">
          <X size={16} />
        </button>
      </div>

      <div className="library-search-box">
        <Search size={14} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={lang === 'zh' ? '搜索全部歌单、专辑或歌手...' : 'Filter all playlists, albums, or artists...'}
        />
        {query && (
          <button type="button" className="clear-mini-btn" onClick={() => setQuery('')} aria-label="Clear">
            <X size={12} />
          </button>
        )}
      </div>

      <div className="library-filter-row">
        {(
          [
            ['all', lang === 'zh' ? '全部' : 'All'],
            ['pinned', lang === 'zh' ? '置顶展台' : 'Pinned'],
            ['playlists', lang === 'zh' ? '歌单' : 'Playlists'],
            ['albums', lang === 'zh' ? '专辑' : 'Albums'],
            ['local', lang === 'zh' ? '本地' : 'Local'],
          ] as Array<[LibraryFilter, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`lib-filter-chip ${filter === id ? 'active' : ''}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="library-pin-hint">
        <Star size={12} />
        <span>
          {lang === 'zh'
            ? '点亮星标可锁定在顶部 3 个英雄展台，新添歌单永不顶掉挚爱收藏'
            : 'Star up to 3 favorites to lock them on the Top Wall Hero Ledge'}
        </span>
      </div>

      <div className="library-scroll-list">
        {filtered.length === 0 ? (
          <div className="library-empty">
            <Disc3 size={24} />
            <span>{lang === 'zh' ? '没有匹配的唱片或歌单' : 'No matching records found'}</span>
          </div>
        ) : (
          filtered.map(({ album, index }) => {
            const pageNum = getPageForAlbumIndex(index) + 1;
            const isPlayingThis = playingAlbumId === album.id;
            const isSelectedThis = selectedAlbumId === album.id;
            const count = album.trackCount || album.tracks.length;
            const canMoveUp = index > 0 && Boolean(albums[index - 1]?.pinned) === Boolean(album.pinned);
            const canMoveDown =
              index + 1 < albums.length && Boolean(albums[index + 1]?.pinned) === Boolean(album.pinned);

            return (
              <div
                key={album.id}
                className={`library-row ${isPlayingThis ? 'playing' : ''} ${isSelectedThis ? 'selected' : ''}`}
              >
                <button
                  type="button"
                  className="library-row-main"
                  onClick={() => onLocateAlbum(album)}
                  title={lang === 'zh' ? `定位到第 ${pageNum} 页并检视` : `Locate on Page ${pageNum}`}
                >
                  <div className="library-thumb-wrap">
                    {album.coverUrl ? (
                      <img src={album.coverUrl} alt={album.title} loading="lazy" />
                    ) : (
                      <div className="library-thumb-fallback">
                        <Disc3 size={16} />
                      </div>
                    )}
                    <span className="library-page-tag">P{pageNum}</span>
                  </div>

                  <div className="library-row-info">
                    <div className="library-row-title">
                      {album.pinned && <Star size={11} className="pin-inline-star" fill="currentColor" />}
                      <span>{album.title}</span>
                    </div>
                    <div className="library-row-sub">
                      {album.artist} · {count} {lang === 'zh' ? '首' : 'tracks'}
                    </div>
                  </div>
                </button>

                <div className="library-row-actions">
                  <button
                    type="button"
                    className={`lib-act-btn ${album.pinned ? 'pinned' : ''}`}
                    onClick={() => onTogglePin(album.id)}
                    title={
                      album.pinned
                        ? lang === 'zh'
                          ? '取消置顶'
                          : 'Unpin from Top Ledge'
                        : lang === 'zh'
                          ? '置顶到顶部英雄展台'
                          : 'Pin to Top Hero Ledge'
                    }
                  >
                    <Star size={13} fill={album.pinned ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    className="lib-act-btn"
                    onClick={() => onPlayAlbum(album)}
                    title={lang === 'zh' ? '播放并放到唱机展示架' : 'Play on Turntable & Easel'}
                  >
                    <Play size={13} />
                  </button>

                  <button
                    type="button"
                    className="lib-act-btn"
                    disabled={!canMoveUp}
                    onClick={() => onMoveAlbum(album.id, -1)}
                    title={lang === 'zh' ? '前移一位' : 'Move Up'}
                  >
                    <ArrowUp size={12} />
                  </button>

                  <button
                    type="button"
                    className="lib-act-btn"
                    disabled={!canMoveDown}
                    onClick={() => onMoveAlbum(album.id, 1)}
                    title={lang === 'zh' ? '后移一位' : 'Move Down'}
                  >
                    <ArrowDown size={12} />
                  </button>

                  <button
                    type="button"
                    className="lib-act-btn danger"
                    onClick={() => onDeleteAlbum(album.id)}
                    title={lang === 'zh' ? '从架上移除' : 'Remove'}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
