import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Tv,
  Settings,
  Clock
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { getSuggestions } from '../services/api';
import { UserAvatar } from './UserAvatar';

type SourceTab = 'all' | 'spotify' | 'apple' | 'youtube';

const SOURCE_TABS: { id: SourceTab; label: string; dot?: string; active: string }[] = [
  { id: 'all', label: 'Tümü', active: 'bg-white text-black' },
  { id: 'spotify', label: 'Spotify', dot: 'bg-emerald-400', active: 'bg-emerald-500 text-black' },
  { id: 'apple', label: 'Apple Music', dot: 'bg-pink-400', active: 'bg-pink-500 text-white' },
  { id: 'youtube', label: 'YouTube Music', dot: 'bg-red-400', active: 'bg-red-500 text-white' },
];

export const Navbar: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    activeView,
    setActiveView,
    activeSourceTab,
    setActiveSourceTab,
    currentTrack,
    isVideoOpen,
    setIsVideoOpen,
    setIsSettingsOpen,
    setIsProfileOpen,
    userProfile,
    sleepTimerRemaining
  } = usePlayer();

  const [inputVal, setInputVal] = useState(searchQuery);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInputVal(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (!inputVal.trim() || inputVal.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      const list = await getSuggestions(inputVal);
      setSuggestions(list);
    }, 120);

    return () => clearTimeout(timer);
  }, [inputVal]);

  // Fast live search when already on Search view
  useEffect(() => {
    if (activeView !== 'search') return;
    const trimmed = inputVal.trim();
    if (!trimmed || trimmed === searchQuery) return;
    const timer = setTimeout(() => {
      setSearchQuery(trimmed);
    }, 280);
    return () => clearTimeout(timer);
  }, [inputVal, activeView, searchQuery, setSearchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Ctrl+K / Ctrl+L: jump to search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'l')) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSearchSubmit = (val: string) => {
    const q = val.trim();
    if (!q) return;
    setSearchQuery(q);
    setActiveView('search');
    setShowDropdown(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearchSubmit(inputVal);
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
      inputRef.current?.blur();
    }
  };

  const handleSourceSwitch = (tab: SourceTab) => {
    setActiveSourceTab(tab);
    // Platform sekmeleri tıklandığında ilgili içeriği hemen görmek için Home/Search/Charts görünümüne geç
    if (activeView !== 'home' && activeView !== 'search' && activeView !== 'charts') {
      setActiveView(searchQuery.trim() ? 'search' : 'home');
    }
  };

  // Video modu YALNIZCA YouTube sekmesinde görünür olsun
  const canShowNavbarVideo = activeSourceTab === 'youtube';

  return (
    <div className="relative shrink-0 z-20 select-none pt-[env(safe-area-inset-top)] bg-panel/40 backdrop-blur-xl md:bg-transparent md:backdrop-blur-none">
    <header className="h-14 md:h-16 px-3 md:px-5 flex items-center justify-between gap-2 md:gap-4">
      {/* Search Input Bar */}
      <div className="flex items-center gap-2 md:gap-3 flex-1 max-w-lg min-w-0">
        <div className="relative flex-1" ref={dropdownRef}>
          <div className="relative flex items-center group">
            <Search className="w-[18px] h-[18px] text-neutral-400 group-focus-within:text-white absolute left-4 pointer-events-none transition-colors" />
            <input
              ref={inputRef}
              type="text"
              value={inputVal}
              onChange={e => {
                setInputVal(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              onKeyDown={handleKeyDown}
              placeholder="Ne dinlemek istersin?"
              className="w-full bg-white/[0.07] hover:bg-white/[0.1] focus:bg-white/[0.1] text-sm text-white placeholder-neutral-400 pl-11 pr-16 py-2.5 rounded-full border border-transparent hover:border-white/10 focus:border-white/25 focus:outline-none transition-all duration-200"
            />
            {inputVal ? (
              <button
                onClick={() => {
                  setInputVal('');
                  setSearchQuery('');
                  setSuggestions([]);
                  inputRef.current?.focus();
                }}
                className="absolute right-3.5 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <kbd className="hidden md:inline absolute right-3.5 text-[10px] font-semibold text-neutral-500 border border-white/10 rounded-md px-1.5 py-0.5 pointer-events-none">
                Ctrl K
              </kbd>
            )}
          </div>

          {/* Autocomplete Suggestions Dropdown */}
          {showDropdown && suggestions.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-2 py-2 glass-dropdown rounded-2xl z-50 overflow-hidden nm-fade-up">
              <div className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                Önerilen Aramalar
              </div>
              <div className="max-h-72 overflow-y-auto">
                {suggestions.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setInputVal(item);
                      handleSearchSubmit(item);
                    }}
                    className="mx-1.5 px-3 py-2.5 rounded-xl text-sm text-neutral-200 hover:text-white hover:bg-white/[0.08] cursor-pointer flex items-center gap-3 transition-colors"
                  >
                    <Search className="w-3.5 h-3.5 text-neutral-500" />
                    <span className="truncate">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Platform Tabs Filter */}
      <div className="hidden lg:flex items-center gap-1 bg-black/25 p-1 rounded-full border border-white/[0.06]">
        {SOURCE_TABS.map(tab => {
          const active = activeSourceTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleSourceSwitch(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all duration-200 cursor-pointer ${
                active ? `${tab.active} shadow-md` : 'text-neutral-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {tab.dot && !active && <span className={`w-1.5 h-1.5 rounded-full ${tab.dot}`} />}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feature Toggles, Sleep Timer, Profile */}
      <div className="flex items-center gap-1.5 md:gap-2">
        {/* Sleep Timer Indicator if active */}
        {sleepTimerRemaining !== null && (
          <button
            onClick={() => setIsSettingsOpen(true)}
            title="Uyku Zamanlayıcısı Aktif"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/25 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{Math.ceil(sleepTimerRemaining / 60)} dk</span>
          </button>
        )}

        {/* Video Mode Toggle - Strictly only shown on YouTube Music tab */}
        {canShowNavbarVideo && (
          <button
            onClick={() => setIsVideoOpen(!isVideoOpen)}
            title={
              currentTrack?.source === 'youtube'
                ? 'Klip / Video Modu'
                : 'Video izlemek için bir YouTube parçası başlatın'
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
              isVideoOpen
                ? 'bg-red-500/20 text-red-300 border-red-500/40'
                : 'bg-black/25 text-neutral-300 border-white/10 hover:text-white hover:bg-white/10'
            }`}
          >
            <Tv className="w-3.5 h-3.5 text-red-400" />
            <span>Video</span>
          </button>
        )}

        {/* Settings Button */}
        <button
          onClick={() => setIsSettingsOpen(true)}
          title="Ayarlar & Görünüm"
          className="w-9 h-9 rounded-full bg-black/25 hover:bg-white/10 border border-white/[0.06] text-neutral-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* User Profile */}
        <button
          onClick={() => setIsProfileOpen(true)}
          className="rounded-full p-0.5 bg-black/25 hover:bg-white/10 border border-white/[0.06] cursor-pointer transition-colors shrink-0"
          title={`Profil: ${userProfile.name}`}
        >
          <UserAvatar size="sm" />
        </button>
      </div>
    </header>

    {/* Mobile Platform Tabs Filter */}
    <div className="lg:hidden px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
      {SOURCE_TABS.map(tab => {
        const active = activeSourceTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => handleSourceSwitch(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              active ? `${tab.active} shadow-sm` : 'bg-white/[0.07] text-neutral-300 hover:text-white'
            }`}
          >
            {tab.dot && !active && <span className={`w-1.5 h-1.5 rounded-full ${tab.dot}`} />}
            {tab.label}
          </button>
        );
      })}
    </div>
    </div>
  );
};
