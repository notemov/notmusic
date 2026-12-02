import React, { useState } from 'react';
import {
  Home,
  Search,
  Flame,
  Heart,
  Plus,
  Disc3,
  Sparkles,
  History,
  Settings,
  DownloadCloud,
  Library,
  Music2,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { AppLogo } from './AppLogo';
import { UserAvatar } from './UserAvatar';
import { ViewType } from '../types';

type NavItem = {
  id: ViewType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Ana Sayfa', icon: Home },
  { id: 'search', label: 'Ara & Keşfet', icon: Search },
  { id: 'recommendations', label: 'Sana Özel', icon: Sparkles },
  { id: 'charts', label: 'Top Listeler', icon: Flame },
];

export const Sidebar: React.FC = () => {
  const {
    activeView,
    setActiveView,
    setSearchQuery,
    likedTracks,
    playlists,
    openPlaylist,
    createPlaylist,
    appSettings,
    userProfile,
    currentTrack,
    isPlaying,
    setIsSettingsOpen,
    setIsProfileOpen,
  } = usePlayer();

  const [showNewModal, setShowNewModal] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  const handleGoHome = () => {
    setActiveView('home');
    setSearchQuery('');
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    createPlaylist(newPlName.trim());
    setNewPlName('');
    setShowNewModal(false);
  };

  const libraryRow = (
    id: ViewType,
    label: string,
    subtitle: string,
    art: React.ReactNode
  ) => {
    const active = activeView === id;
    return (
      <button
        onClick={() => setActiveView(id)}
        className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors cursor-pointer ${
          active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
        }`}
      >
        {art}
        <div className="min-w-0 flex-1">
          <p className={`text-[13px] font-semibold truncate ${active ? 'text-accent' : 'text-white'}`}>{label}</p>
          <p className="text-[11px] text-muted truncate">{subtitle}</p>
        </div>
      </button>
    );
  };

  return (
    <aside className="hidden md:flex w-[17rem] shrink-0 flex-col h-full select-none z-20 gap-2">
      {/* Brand + main navigation */}
      <div className="bg-sidebar rounded-2xl border border-white/[0.06] p-2">
        <div className="flex items-center justify-between px-2 pt-1.5 pb-3">
          <button
            onClick={handleGoHome}
            title="Ana Sayfaya Dön"
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          >
            <AppLogo size="sm" />
            <span className="font-extrabold text-[17px] tracking-tight text-white truncate group-hover:text-accent transition-colors">
              {appSettings.appName}
            </span>
          </button>
          <button
            onClick={() => setIsSettingsOpen(true)}
            title="Ayarlar & Görünüm"
            className="p-2 rounded-lg text-muted hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        <nav className="space-y-0.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                onClick={() => (id === 'home' ? handleGoHome() : setActiveView(id))}
                className={`relative w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-white/[0.08] text-white' : 'text-muted hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {active && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-accent" />}
                <Icon className={`w-[18px] h-[18px] ${active ? 'text-accent' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Library */}
      <div className="flex-1 min-h-0 bg-sidebar rounded-2xl border border-white/[0.06] flex flex-col">
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <button
            onClick={() => setActiveView('library')}
            className={`flex items-center gap-2.5 text-sm font-bold transition-colors cursor-pointer ${
              activeView === 'library' || activeView === 'playlists' ? 'text-white' : 'text-muted hover:text-white'
            }`}
          >
            <Library className="w-[18px] h-[18px]" />
            Kitaplığın
          </button>
          <button
            onClick={() => setShowNewModal(v => !v)}
            title="Yeni Çalma Listesi Oluştur"
            className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {showNewModal && (
          <form onSubmit={handleCreate} className="mx-3 mb-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] space-y-2 nm-fade-up">
            <input
              type="text"
              autoFocus
              value={newPlName}
              onChange={e => setNewPlName(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && setShowNewModal(false)}
              placeholder="Liste adı..."
              className="w-full text-xs bg-black/30 border border-white/10 rounded-lg px-2.5 py-2 text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 text-[11px] font-bold py-1.5 bg-accent hover:brightness-110 text-on-accent rounded-lg transition cursor-pointer"
              >
                Oluştur
              </button>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-muted hover:text-white transition-colors cursor-pointer"
              >
                İptal
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {libraryRow(
            'liked',
            'Beğenilen Şarkılar',
            `Çalma listesi • ${likedTracks.length} şarkı`,
            <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-400 flex items-center justify-center shrink-0 shadow-md">
              <Heart className="w-[18px] h-[18px] text-white fill-white" />
            </div>
          )}
          {libraryRow(
            'downloads',
            'İndirilenler',
            'Çevrim dışı dinle',
            <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shrink-0 shadow-md">
              <DownloadCloud className="w-[18px] h-[18px] text-white" />
            </div>
          )}
          {libraryRow(
            'history',
            'Dinleme Geçmişi',
            'Son çalınanlar',
            <div className="w-11 h-11 rounded-lg bg-white/[0.08] flex items-center justify-center shrink-0">
              <History className="w-[18px] h-[18px] text-neutral-300" />
            </div>
          )}

          {playlists.map(pl => {
            const cover = pl.coverUrl || pl.tracks[0]?.coverUrl;
            const containsCurrent = !!currentTrack && pl.tracks.some(t => t.id === currentTrack.id);
            return (
              <button
                key={pl.id}
                onClick={() => openPlaylist(pl)}
                className="w-full flex items-center gap-3 p-2 rounded-xl text-left hover:bg-white/[0.05] transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-white/[0.06] flex items-center justify-center shrink-0">
                  {cover ? (
                    <img src={cover} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <Music2 className="w-[18px] h-[18px] text-neutral-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] font-semibold truncate ${containsCurrent ? 'text-accent' : 'text-white'}`}>
                    {pl.name}
                  </p>
                  <p className="text-[11px] text-muted truncate">Çalma listesi • {pl.tracks.length} şarkı</p>
                </div>
                {containsCurrent && isPlaying && (
                  <span className="nm-eq shrink-0 mr-1">
                    <span />
                    <span />
                    <span />
                  </span>
                )}
              </button>
            );
          })}

          {playlists.length === 0 && (
            <div className="mx-1 mt-2 p-4 rounded-xl bg-white/[0.03] border border-white/[0.05]">
              <p className="text-[13px] font-bold text-white">İlk çalma listeni oluştur</p>
              <p className="text-[11px] text-muted mt-1">Sevdiğin şarkıları tek yerde topla.</p>
              <button
                onClick={() => setShowNewModal(true)}
                className="mt-3 px-3.5 py-1.5 rounded-full bg-white text-black text-[11px] font-bold hover:scale-105 transition-transform cursor-pointer"
              >
                Liste oluştur
              </button>
            </div>
          )}
        </div>

        {/* Profile */}
        <div className="p-2 border-t border-white/[0.06]">
          <button
            onClick={() => setIsProfileOpen(true)}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.05] cursor-pointer transition-colors text-left"
          >
            <UserAvatar size="sm" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-bold text-white truncate">{userProfile.name}</p>
              <p className="text-[11px] text-muted truncate">{userProfile.favoriteGenre}</p>
            </div>
            <Disc3 className={`w-4 h-4 text-muted ${isPlaying ? 'animate-spin [animation-duration:3s]' : ''}`} />
          </button>
        </div>
      </div>
    </aside>
  );
};

export const MobileBottomNav: React.FC = () => {
  const { activeView, setActiveView } = usePlayer();

  const items: { id: 'home' | 'search' | 'recommendations' | 'charts' | 'library'; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Ana Sayfa', icon: <Home className="w-5 h-5" /> },
    { id: 'search', label: 'Ara', icon: <Search className="w-5 h-5" /> },
    { id: 'recommendations', label: 'Sana Özel', icon: <Sparkles className="w-5 h-5" /> },
    { id: 'charts', label: 'Listeler', icon: <Flame className="w-5 h-5" /> },
    { id: 'library', label: 'Kitaplık', icon: <Library className="w-5 h-5" /> },
  ];

  return (
    <nav className="md:hidden shrink-0 bg-base/95 backdrop-blur-xl border-t border-white/10 px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around z-40 select-none">
      {items.map(item => {
        const isActive = activeView === item.id || (item.id === 'library' && (activeView === 'liked' || activeView === 'playlists' || activeView === 'playlist' || activeView === 'history' || activeView === 'downloads'));
        return (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl transition-colors cursor-pointer ${
              isActive ? 'text-accent' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {item.icon}
            <span className="text-[10px] font-semibold leading-tight">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
