import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, Heart, MoreHorizontal, Plus, DownloadCloud, ListPlus } from 'lucide-react';
import { Track } from '../types';
import { usePlayer } from '../context/PlayerContext';
import { saveOfflineTrack, getLastDownloadError } from '../services/offlineStorage';

interface TrackCardProps {
  track: Track;
  queueContext?: Track[];
}

const SOURCE_META: Record<Track['source'], { label: string; dot: string }> = {
  spotify: { label: 'Spotify', dot: 'bg-emerald-400' },
  apple: { label: 'Apple Music', dot: 'bg-pink-400' },
  youtube: { label: 'YouTube', dot: 'bg-red-400' },
};

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';

export const TrackCard: React.FC<TrackCardProps> = ({ track, queueContext }) => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    isLiked,
    toggleLike,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    showToast,
  } = usePlayer();

  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isCurrent = currentTrack?.id === track.id;
  const liked = isLiked(track.id);
  const source = SOURCE_META[track.source] || SOURCE_META.youtube;

  // Close the floating menu on outside click / scroll / resize
  useEffect(() => {
    if (!menuPos) return;
    const close = (e: Event) => {
      if (e.type === 'mousedown' && (menuRef.current?.contains(e.target as Node) || menuBtnRef.current?.contains(e.target as Node))) return;
      setMenuPos(null);
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', close, true);
    };
  }, [menuPos]);

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queueContext);
    }
  };

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (menuPos) {
      setMenuPos(null);
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 208;
    const x = Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width));
    const y = r.bottom + 6;
    setMenuPos({ x, y });
  };

  const menu = menuPos
    ? createPortal(
        <div
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          style={{ left: menuPos.x, top: Math.min(menuPos.y, window.innerHeight - 260) }}
          className="fixed z-[70] w-52 glass-dropdown rounded-xl p-1 text-[13px] nm-fade-up"
        >
          <button
            onClick={async () => {
              setMenuPos(null);
              showToast(`"${track.title}" indiriliyor...`);
              const ok = await saveOfflineTrack(track);
              showToast(ok ? `"${track.title}" çevrim dışı indirildi!` : `"${track.title}" indirilemedi${getLastDownloadError() ? `: ${getLastDownloadError()!.slice(0, 120)}` : "."}`);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-neutral-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
          >
            <DownloadCloud className="w-4 h-4 text-neutral-400" />
            <span>Çevrim dışı indir</span>
          </button>
          <button
            onClick={() => {
              addToQueue(track);
              setMenuPos(null);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-neutral-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
          >
            <ListPlus className="w-4 h-4 text-neutral-400" />
            <span>Sıraya ekle</span>
          </button>
          <button
            onClick={() => {
              toggleLike(track);
              setMenuPos(null);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-neutral-200 hover:text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${liked ? 'text-accent fill-current' : 'text-neutral-400'}`} />
            <span>{liked ? 'Beğenilenlerden kaldır' : 'Beğenilenlere ekle'}</span>
          </button>
          {playlists.length > 0 && (
            <>
              <div className="my-1 h-px bg-white/10" />
              <p className="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Listeye ekle</p>
              <div className="max-h-40 overflow-y-auto">
                {playlists.map(pl => (
                  <button
                    key={pl.id}
                    onClick={() => {
                      addTrackToPlaylist(pl.id, track);
                      setMenuPos(null);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-neutral-500" />
                    <span className="truncate">{pl.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>,
        document.body
      )
    : null;

  return (
    <div
      onClick={() => playTrack(track, queueContext)}
      className={`group relative p-3 rounded-xl transition-colors duration-200 cursor-pointer flex flex-col ${
        isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.06]'
      }`}
    >
      {/* Cover */}
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-neutral-900 mb-3 shadow-lg shadow-black/40">
        <img
          src={track.coverUrl}
          alt={track.title}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = FALLBACK_COVER;
          }}
          className="w-full h-full object-cover"
        />

        {/* Top-right actions */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleLike(track);
            }}
            title={liked ? 'Beğenilenlerden Kaldır' : 'Beğen'}
            className={`w-7 h-7 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center transition-all cursor-pointer ${
              liked ? 'opacity-100 text-accent' : 'opacity-0 group-hover:opacity-100 text-white hover:scale-110'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
          </button>
          <button
            ref={menuBtnRef}
            onClick={openMenu}
            title="Diğer seçenekler"
            className={`w-7 h-7 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center text-white transition-all cursor-pointer hover:scale-110 ${
              menuPos ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Floating play button */}
        <button
          onClick={handlePlayClick}
          title={isCurrent && isPlaying ? 'Durdur' : 'Oynat'}
          className={`absolute bottom-2 right-2 w-11 h-11 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-xl shadow-black/50 transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer ${
            isCurrent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>
      </div>

      {/* Track Info */}
      <div className="min-w-0">
        <h4 className={`text-sm font-semibold truncate ${isCurrent ? 'text-accent' : 'text-white'}`}>
          {isCurrent && isPlaying && (
            <span className="nm-eq mr-1.5 align-[-1px]">
              <span />
              <span />
              <span />
            </span>
          )}
          {track.title}
        </h4>
        <p className="text-xs text-neutral-400 truncate mt-1 flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${source.dot}`} title={source.label} />
          <span className="truncate">{track.artist}</span>
        </p>
      </div>

      {menu}
    </div>
  );
};
