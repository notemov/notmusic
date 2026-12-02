import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Sparkles,
  Loader2,
  ArrowRight,
  Heart,
  Mic2,
  Guitar,
  Globe2,
  Headphones,
  Zap,
  Radio,
} from 'lucide-react';
import { usePlayer } from '../../context/PlayerContext';
import { getCharts } from '../../services/api';
import { Track } from '../../types';
import { TrackCard } from '../TrackCard';
import { Shelf } from '../Shelf';

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';

const greetingFor = (h: number) => {
  if (h >= 5 && h < 12) return 'Günaydın';
  if (h >= 12 && h < 18) return 'İyi günler';
  if (h >= 18 && h < 23) return 'İyi akşamlar';
  return 'İyi geceler';
};

export const HomeView: React.FC = () => {
  const {
    playTrack,
    togglePlay,
    currentTrack,
    isPlaying,
    setSearchQuery,
    setActiveView,
    recommendations,
    userProfile,
    historyItems,
    likedTracks,
    activeSourceTab
  } = usePlayer();

  const [charts, setCharts] = useState<{
    spotifyTurkeyTop: Track[];
    globalAppleTop: Track[];
    youtubeTrends: Track[];
  }>({ spotifyTurkeyTop: [], globalAppleTop: [], youtubeTrends: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCharts().then((data) => {
      setCharts(data);
      setLoading(false);
    });
  }, []);

  const genres = [
    { name: 'Türkçe Pop', query: 'türkçe pop hits', color: 'from-pink-500 to-rose-700', icon: Mic2 },
    { name: 'Hip-Hop & Rap', query: 'türkçe rap 2026', color: 'from-amber-500 to-orange-700', icon: Radio },
    { name: 'Global Hitler', query: 'billboard hot 100', color: 'from-emerald-500 to-teal-700', icon: Globe2 },
    { name: 'Lo-Fi & Odak', query: 'lofi hip hop radio', color: 'from-violet-500 to-indigo-700', icon: Headphones },
    { name: 'Rock Klasikleri', query: 'classic rock hits', color: 'from-red-500 to-rose-800', icon: Guitar },
    { name: 'Elektronik', query: 'edm electronic hits', color: 'from-cyan-500 to-blue-700', icon: Zap },
  ];

  const defaultHero: Track = {
    id: 'yt_chart_1',
    title: 'Die With A Smile',
    artist: 'Lady Gaga & Bruno Mars',
    album: 'Die With A Smile',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/11/ae/f2/11aef294-f57c-bab9-c9fc-529162984e62/24UMGIM85348.rgb.jpg/600x600bb.jpg',
    duration: '4:11',
    durationSec: 251,
    source: 'youtube',
    youtubeId: 'kPa7bsKwL-8',
  };

  // Pick hero track and queue strictly matching the selected platform tab
  let heroTrack: Track = charts.youtubeTrends[0] || charts.globalAppleTop[0] || defaultHero;
  let heroQueue: Track[] = charts.youtubeTrends;
  let heroBadge = 'Günün Global Hiti';

  if (activeSourceTab === 'apple') {
    heroTrack = charts.globalAppleTop[0] || charts.spotifyTurkeyTop[0] || defaultHero;
    heroQueue = charts.globalAppleTop;
    heroBadge = 'Apple Music Zirvesi';
  } else if (activeSourceTab === 'spotify') {
    heroTrack = charts.spotifyTurkeyTop[0] || charts.globalAppleTop[0] || defaultHero;
    heroQueue = charts.spotifyTurkeyTop;
    heroBadge = 'Spotify Türkiye Zirvesi';
  } else if (activeSourceTab === 'youtube') {
    heroTrack = charts.youtubeTrends[0] || defaultHero;
    heroQueue = charts.youtubeTrends;
    heroBadge = 'YouTube Music Trendi';
  }

  const filteredRecommendations =
    activeSourceTab === 'all'
      ? recommendations
      : recommendations.filter((t) => t.source === activeSourceTab);

  // Quick picks: recently played (unique), topped up with liked songs and recommendations
  const quickPicks = useMemo(() => {
    const seen = new Set<string>();
    const out: Track[] = [];
    const push = (t?: Track) => {
      if (!t || seen.has(t.id)) return;
      if (activeSourceTab !== 'all' && t.source !== activeSourceTab) return;
      seen.add(t.id);
      out.push(t);
    };
    historyItems.forEach(h => push(h.track));
    likedTracks.forEach(push);
    filteredRecommendations.forEach(push);
    return out.slice(0, 8);
  }, [historyItems, likedTracks, filteredRecommendations, activeSourceTab]);

  const greeting = greetingFor(new Date().getHours());
  const heroIsCurrent = currentTrack?.id === heroTrack.id;

  const subtitle =
    activeSourceTab === 'apple'
      ? 'Apple Music dünya listeleri ve parçaları'
      : activeSourceTab === 'spotify'
      ? 'Spotify Türkiye listeleri ve parçaları'
      : activeSourceTab === 'youtube'
      ? 'YouTube Music viral klipleri (video destekli)'
      : 'Spotify, Apple Music ve YouTube bir arada';

  return (
    <div className="px-4 md:px-7 pt-2 md:pt-3 pb-32 md:pb-12 space-y-9 max-w-[1600px] mx-auto">
      {/* Greeting */}
      <div className="px-1">
        <h1 className="text-2xl md:text-[32px] font-extrabold text-white tracking-tight">
          {greeting}, {userProfile.name}
        </h1>
        <p className="text-[13px] text-neutral-400 mt-1">{subtitle}</p>
      </div>

      {/* Quick picks */}
      {quickPicks.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 md:gap-3 -mt-3">
          {quickPicks.map(t => {
            const isCur = currentTrack?.id === t.id;
            return (
              <div
                key={t.id}
                onClick={() => (isCur ? togglePlay() : playTrack(t, quickPicks))}
                className={`group relative flex items-center gap-3 rounded-lg overflow-hidden pr-3 cursor-pointer transition-colors ${
                  isCur ? 'bg-white/[0.14]' : 'bg-white/[0.07] hover:bg-white/[0.13]'
                }`}
              >
                <img
                  src={t.coverUrl}
                  alt=""
                  loading="lazy"
                  onError={(e) => { e.currentTarget.src = FALLBACK_COVER; }}
                  className="w-14 h-14 md:w-16 md:h-16 object-cover shrink-0 shadow-lg shadow-black/40"
                />
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] font-bold truncate ${isCur ? 'text-accent' : 'text-white'}`}>{t.title}</p>
                  <p className="text-[11px] text-neutral-400 truncate">{t.artist}</p>
                </div>
                {isCur && isPlaying ? (
                  <span className="nm-eq shrink-0 group-hover:hidden">
                    <span />
                    <span />
                    <span />
                  </span>
                ) : null}
                <span className="w-9 h-9 rounded-full bg-accent text-on-accent hidden group-hover:flex items-center justify-center shadow-lg shadow-black/50 shrink-0">
                  {isCur && isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Hero Banner */}
      {heroTrack && (
        <div className="relative rounded-2xl overflow-hidden border border-white/[0.07] group">
          <div
            className="absolute inset-0 bg-cover bg-center blur-3xl opacity-50 scale-125"
            style={{ backgroundImage: `url(${heroTrack.coverUrl})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/20" />

          <div className="relative z-10 p-6 md:p-10 flex flex-col-reverse md:flex-row items-start md:items-center gap-6 md:gap-10">
            <div className="flex-1 min-w-0 space-y-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-white/10 text-white/90 backdrop-blur border border-white/10">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                {heroBadge}
              </span>

              <h2 className="text-3xl md:text-6xl font-black text-white tracking-tight leading-[1.05] line-clamp-2">
                {heroTrack.title}
              </h2>
              <p className="text-base md:text-lg text-white/75 font-semibold truncate">
                {heroTrack.artist}
                <span className="text-white/40 font-medium">
                  {' • '}
                  {heroTrack.source === 'apple' ? 'Apple Music' : heroTrack.source === 'spotify' ? 'Spotify' : 'YouTube Music'}
                </span>
              </p>

              <div className="pt-3 flex items-center gap-3">
                <button
                  onClick={() => (heroIsCurrent ? togglePlay() : playTrack(heroTrack, heroQueue))}
                  className="px-7 py-3 rounded-full bg-accent text-on-accent font-extrabold text-sm flex items-center gap-2 shadow-xl shadow-black/40 hover:scale-105 active:scale-95 transition-transform duration-150 cursor-pointer"
                >
                  {heroIsCurrent && isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                  <span>{heroIsCurrent && isPlaying ? 'Duraklat' : 'Şimdi Dinle'}</span>
                </button>
                <button
                  onClick={() => setActiveView('charts')}
                  className="px-5 py-3 rounded-full border border-white/25 hover:border-white text-white font-bold text-sm hover:scale-105 transition-all cursor-pointer"
                >
                  Listeyi Gör
                </button>
              </div>
            </div>

            <div className="w-36 h-36 md:w-60 md:h-60 rounded-xl overflow-hidden shadow-2xl shadow-black/60 group-hover:scale-[1.03] transition-transform duration-500 flex-shrink-0 bg-neutral-900">
              <img
                src={heroTrack.coverUrl}
                alt={heroTrack.title}
                onError={(e) => {
                  e.currentTarget.src = defaultHero.coverUrl;
                }}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      )}

      {/* Personalized */}
      {filteredRecommendations.length > 0 && (
        <Shelf
          title={
            <span className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-accent" />
              Sana Özel Seçimler
            </span>
          }
          subtitle={
            historyItems.length > 0
              ? 'Dinlediğin sanatçılar ve beğendiğin şarkılardan ilham alındı'
              : `Favori türün (${userProfile.favoriteGenre}) için en iyileri`
          }
          action={
            <button
              onClick={() => setActiveView('recommendations')}
              className="text-xs font-bold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              Tümünü gör <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {filteredRecommendations.slice(0, 14).map((track) => (
            <TrackCard key={track.id} track={track} queueContext={filteredRecommendations} />
          ))}
        </Shelf>
      )}

      {/* Genres */}
      <section className="space-y-3">
        <h3 className="px-1 text-lg md:text-[22px] font-extrabold text-white tracking-tight">Türler ve Ruh Halleri</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {genres.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.name}
                onClick={() => {
                  setSearchQuery(g.query);
                  setActiveView('search');
                }}
                className={`relative overflow-hidden p-4 rounded-xl bg-gradient-to-br ${g.color} text-left h-24 md:h-28 cursor-pointer group hover:brightness-110 transition`}
              >
                <span className="relative z-10 font-extrabold text-[15px] text-white drop-shadow">{g.name}</span>
                <Icon className="absolute -right-2 -bottom-2 w-16 h-16 text-white/25 rotate-[20deg] group-hover:rotate-[10deg] group-hover:scale-110 transition-transform duration-300" />
              </button>
            );
          })}
        </div>
      </section>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
          <Loader2 className="w-8 h-8 animate-spin text-accent" />
          <p className="text-sm">Listeler yükleniyor...</p>
        </div>
      ) : (
        <>
          {(activeSourceTab === 'all' || activeSourceTab === 'youtube') && charts.youtubeTrends.length > 0 && (
            <Shelf
              title={
                <span className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  YouTube Music Viral Trendler
                </span>
              }
              subtitle="Tam video ve yüksek kaliteli ses akışı (klip izleme destekli)"
            >
              {charts.youtubeTrends.slice(0, 20).map((track) => (
                <TrackCard key={track.id} track={track} queueContext={charts.youtubeTrends} />
              ))}
            </Shelf>
          )}

          {(activeSourceTab === 'all' || activeSourceTab === 'spotify') && charts.spotifyTurkeyTop.length > 0 && (
            <Shelf
              title={
                <span className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Spotify Türkiye Zirvedekiler
                </span>
              }
              subtitle="Türkiye'de bugün en çok çalınan parçalar"
              action={
                <button
                  onClick={() => setActiveView('charts')}
                  className="text-xs font-bold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  Tümünü gör <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            >
              {charts.spotifyTurkeyTop.slice(0, 24).map((track) => (
                <TrackCard key={track.id} track={track} queueContext={charts.spotifyTurkeyTop} />
              ))}
            </Shelf>
          )}

          {(activeSourceTab === 'all' || activeSourceTab === 'apple') && charts.globalAppleTop.length > 0 && (
            <Shelf
              title={
                <span className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                  Apple Music Dünya Listeleri
                </span>
              }
              subtitle="Global listelerin en popüler parçaları"
              action={
                <button
                  onClick={() => setActiveView('charts')}
                  className="text-xs font-bold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  Tümünü gör <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            >
              {charts.globalAppleTop.slice(0, 24).map((track) => (
                <TrackCard key={track.id} track={track} queueContext={charts.globalAppleTop} />
              ))}
            </Shelf>
          )}
        </>
      )}

      {/* Liked songs teaser */}
      {likedTracks.length > 0 && activeSourceTab === 'all' && (
        <button
          onClick={() => setActiveView('liked')}
          className="w-full flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-indigo-600/40 via-violet-600/25 to-transparent border border-white/[0.07] hover:border-white/15 text-left transition-colors cursor-pointer"
        >
          <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-400 flex items-center justify-center shrink-0 shadow-lg">
            <Heart className="w-6 h-6 text-white fill-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold text-white">Beğenilen Şarkılar</p>
            <p className="text-xs text-white/60">{likedTracks.length} şarkı seni bekliyor</p>
          </div>
          <ArrowRight className="w-5 h-5 text-white/60" />
        </button>
      )}
    </div>
  );
};
