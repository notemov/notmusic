import React, { useEffect, useRef, useState } from 'react';
import { 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  Shuffle, 
  Repeat, 
  Repeat1, 
  Volume2, 
  VolumeX, 
  Volume1,
  Heart, 
  ListMusic, 
  Tv,
  Loader2,
  Sparkles,
  DownloadCloud,
  Mic2,
  Activity,
  X,
  ListPlus,
  Plus,
  Check
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { usePlayer } from '../context/PlayerContext';
import { saveOfflineTrack, getLastDownloadError } from '../services/offlineStorage';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export const Player: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    queue,
    currentYoutubeId,
    isLoadingTrack,
    isQueueOpen,
    isVideoOpen,
    isLyricsOpen,
    isVisualizerOpen,
    activeSourceTab,
    togglePlay,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleLike,
    isLiked,
    setIsQueueOpen,
    setIsVideoOpen,
    setIsLyricsOpen,
    setIsVisualizerOpen,
    setCurrentTime,
    setDuration,
    setIsPlaying,
    ytPlayerRef,
    audioPreviewRef,
    userPausedRef,
    showToast,
    playlists,
    addTrackToPlaylist,
    createPlaylist,
  } = usePlayer();

  const [isSeeking, setIsSeeking] = useState(false);
  const [seekVal, setSeekVal] = useState(0);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  const playNextRef = useRef(playNext);
  playNextRef.current = playNext;

  const playPreviousRef = useRef(playPrevious);
  playPreviousRef.current = playPrevious;

  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;

  const currentYoutubeIdRef = useRef(currentYoutubeId);
  currentYoutubeIdRef.current = currentYoutubeId;

  const hasTriggeredEndRef = useRef<string | null>(null);

  useEffect(() => {
    hasTriggeredEndRef.current = null;
  }, [currentTrack?.id]);

  // Video modu yalnızca YouTube kaynaklı parçalarda (ve Spotify/Apple sekmesi dışında) kullanılabilir
  const canWatchVideo =
    currentTrack?.source === 'youtube' &&
    activeSourceTab !== 'spotify' &&
    activeSourceTab !== 'apple';
  const showVideoWindow = isVideoOpen && canWatchVideo;

  // Arka planda kesintisiz çalma dinleyicisi & Güvenlik kalp atışı
  useEffect(() => {
    (window as any)._togglePlay = () => togglePlayRef.current();
    (window as any)._playNext = () => playNextRef.current();
    (window as any)._playPrevious = () => playPreviousRef.current();
    (window as any)._resumePlayback = () => {
      if (!userPausedRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
        ytPlayerRef.current.playVideo();
      }
    };

    const handleBackground = () => {
      if (!userPausedRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
        setTimeout(() => {
          if (!userPausedRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.getPlayerState === 'function') {
            if (ytPlayerRef.current.getPlayerState() === 2) {
              ytPlayerRef.current.playVideo();
            }
          }
        }, 100);
      }
    };

    const resumeHeartbeat = setInterval(() => {
      if (!userPausedRef.current && currentYoutubeIdRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.getPlayerState === 'function') {
        const state = ytPlayerRef.current.getPlayerState();
        const cur = typeof ytPlayerRef.current.getCurrentTime === 'function' ? ytPlayerRef.current.getCurrentTime() : 0;
        const dur = typeof ytPlayerRef.current.getDuration === 'function' ? ytPlayerRef.current.getDuration() : 0;

        if (dur > 0 && cur >= dur - 1.2 && hasTriggeredEndRef.current !== currentTrack?.id) {
          hasTriggeredEndRef.current = currentTrack?.id || null;
          playNextRef.current();
          return;
        }

        if (state === 2) {
          ytPlayerRef.current.playVideo();
        }
      }
    }, 600);

    window.addEventListener('blur', handleBackground);
    document.addEventListener('visibilitychange', handleBackground);
    return () => {
      clearInterval(resumeHeartbeat);
      window.removeEventListener('blur', handleBackground);
      document.removeEventListener('visibilitychange', handleBackground);
    };
  }, [currentYoutubeId, currentTrack?.id]);

  // Android Native Background Service + Web MediaSession API (Kilit ekranı & arka plan)
  useEffect(() => {
    const nativeBridge = (window as any).NotMusicNative;
    if (Capacitor.isNativePlatform() && nativeBridge) {
      try {
        if (currentTrack) {
          if (typeof nativeBridge.updatePlaybackState === 'function') {
            nativeBridge.updatePlaybackState(currentTrack.title, currentTrack.artist, isPlaying);
          } else if (isPlaying) {
            nativeBridge.startBackgroundPlayback(currentTrack.title, currentTrack.artist);
          } else {
            nativeBridge.stopBackgroundPlayback();
          }
        } else {
          nativeBridge.stopBackgroundPlayback();
        }
      } catch {}
    }

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && currentTrack) {
      try {
        const MediaMeta = (window as any).MediaMetadata;
        if (MediaMeta) {
          navigator.mediaSession.metadata = new MediaMeta({
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album || 'NotMusic',
            artwork: currentTrack.coverUrl
              ? [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
              : [],
          });
        }
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        navigator.mediaSession.setActionHandler('play', () => {
          userPausedRef.current = false;
          togglePlay();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          userPausedRef.current = true;
          togglePlay();
        });
        navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current());
        navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious());
      } catch {}
    }
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.coverUrl, isPlaying]);

  // Initialize YouTube Iframe API
  useEffect(() => {
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);

      window.onYouTubeIframeAPIReady = () => {
        initPlayer();
      };
    } else {
      initPlayer();
    }

    function initPlayer() {
      if (ytPlayerRef.current) return;
      try {
        ytPlayerRef.current = new window.YT.Player('youtube-player-element', {
          height: '100%',
          width: '100%',
          videoId: currentYoutubeIdRef.current || '',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            ...(Capacitor.isNativePlatform() ? {} : { origin: window.location.origin }),
          },
          events: {
            onReady: (e: any) => {
              e.target.setVolume(Math.round(volume * 100));
              if (isPlaying && currentYoutubeIdRef.current) {
                e.target.playVideo();
              }
            },
            onStateChange: (e: any) => {
              if (e.data === 1) {
                userPausedRef.current = false;
                setIsPlaying(true);
                const d = e.target.getDuration();
                if (d) setDuration(Math.round(d));
              } else if (e.data === 2) {
                const cur = typeof e.target.getCurrentTime === 'function' ? e.target.getCurrentTime() : 0;
                const dur = typeof e.target.getDuration === 'function' ? e.target.getDuration() : 0;
                if (dur > 0 && cur >= dur - 1.5 && hasTriggeredEndRef.current !== currentTrack?.id) {
                  hasTriggeredEndRef.current = currentTrack?.id || null;
                  userPausedRef.current = false;
                  playNextRef.current();
                  return;
                }

                if (!userPausedRef.current && currentYoutubeIdRef.current) {
                  setTimeout(() => {
                    if (!userPausedRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
                      ytPlayerRef.current.playVideo();
                    }
                  }, 80);
                } else {
                  setIsPlaying(false);
                }
              } else if (e.data === 0) {
                if (hasTriggeredEndRef.current !== currentTrack?.id) {
                  hasTriggeredEndRef.current = currentTrack?.id || null;
                }
                userPausedRef.current = false;
                playNextRef.current();
              }
            },
            onError: (err: any) => {
              console.warn('YouTube Player error, trying next:', err);
              setTimeout(() => playNextRef.current(), 1500);
            },
          },
        });
      } catch (err) {
        console.error('Failed to create YT Player instance:', err);
      }
    }
  }, []);

  // Sync current audio / video playback
  useEffect(() => {
    if (!currentYoutubeId) {
      if (currentTrack?.previewUrl && audioPreviewRef.current && !isLoadingTrack) {
        audioPreviewRef.current.src = currentTrack.previewUrl;
        audioPreviewRef.current.load();
        audioPreviewRef.current.volume = isMuted ? 0 : volume;
        audioPreviewRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.removeAttribute('src');
    }

    if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === 'function') {
      ytPlayerRef.current.loadVideoById(currentYoutubeId);
      if (isPlaying) {
        ytPlayerRef.current.playVideo();
      }
    }
  }, [currentYoutubeId, currentTrack?.id, currentTrack?.previewUrl, isLoadingTrack]);

  // Playback timer ticker (every 300ms) with End-of-Track auto-detector
  useEffect(() => {
    let interval: any = null;
    if (isPlaying && !isSeeking) {
      interval = setInterval(() => {
        if (currentYoutubeIdRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
          const t = ytPlayerRef.current.getCurrentTime();
          if (typeof t === 'number' && !isNaN(t)) {
            setCurrentTime(Math.round(t));
          }
          const d = ytPlayerRef.current.getDuration();
          if (typeof d === 'number' && d > 0) {
            setDuration(Math.round(d));
            if (t >= d - 0.8 && hasTriggeredEndRef.current !== currentTrack?.id && !userPausedRef.current) {
              hasTriggeredEndRef.current = currentTrack?.id || null;
              playNextRef.current();
            }
          }
        } else if (audioPreviewRef.current && !audioPreviewRef.current.paused) {
          const cur = audioPreviewRef.current.currentTime;
          const dur = audioPreviewRef.current.duration;
          setCurrentTime(Math.round(cur));
          if (dur && !isNaN(dur)) {
            setDuration(Math.round(dur));
            if (cur >= dur - 0.5 && hasTriggeredEndRef.current !== currentTrack?.id && !userPausedRef.current) {
              hasTriggeredEndRef.current = currentTrack?.id || null;
              playNextRef.current();
            }
          }
        }
      }, 300);
    }
    return () => clearInterval(interval);
  }, [isPlaying, isSeeking, currentTrack?.id]);

  // Format seconds to mm:ss
  const formatTime = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSeeking(true);
    setSeekVal(Number(e.target.value));
  };

  const handleSeekEnd = () => {
    setIsSeeking(false);
    seekTo(seekVal);
  };

  const sourceMeta = () => {
    if (!currentTrack) return null;
    if (currentTrack.source === 'spotify') return { label: 'Spotify', dot: 'bg-emerald-400' };
    if (currentTrack.source === 'apple') return { label: 'Apple Music', dot: 'bg-pink-400' };
    return { label: 'YouTube Music', dot: 'bg-red-400' };
  };

  const shownTime = isSeeking ? seekVal : currentTime;
  const progressPct = duration > 0 ? Math.min(100, (shownTime / duration) * 100) : 0;
  const volumePct = (isMuted ? 0 : volume) * 100;

  const toolBtn = (active: boolean) =>
    `relative p-2 rounded-full transition-colors cursor-pointer ${
      active ? 'text-accent' : 'text-neutral-400 hover:text-white'
    }`;

  const activeDot = <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-1 h-1 rounded-full bg-accent" />;

  return (
    <>
      {/* Hidden audio element for offline MP3s / previews */}
      <audio
        ref={audioPreviewRef}
        onEnded={() => {
          userPausedRef.current = false;
          playNextRef.current();
        }}
        onTimeUpdate={() => {
          if (audioPreviewRef.current && !isSeeking) {
            setCurrentTime(Math.round(audioPreviewRef.current.currentTime));
            if (audioPreviewRef.current.duration && !isNaN(audioPreviewRef.current.duration)) {
              setDuration(Math.round(audioPreviewRef.current.duration));
            }
          }
        }}
      />

      {/* YouTube Video Window - Visually shown ONLY when YouTube video mode is active; hidden 1px audio engine otherwise */}
      <div
        style={showVideoWindow ? {} : { opacity: 0, pointerEvents: 'none', width: 1, height: 1 }}
        className={`fixed z-30 transition-all duration-300 rounded-2xl overflow-hidden shadow-2xl shadow-black/70 border border-white/10 bg-black flex flex-col ${
          showVideoWindow
            ? 'bottom-36 left-3 right-3 sm:left-auto sm:bottom-28 sm:right-6 sm:w-[26rem] h-52 sm:h-64 opacity-100 scale-100 pointer-events-auto'
            : 'bottom-0 right-0'
        }`}
      >
        {showVideoWindow && (
          <div className="h-9 px-3 bg-elevated border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="text-[11px] font-bold text-red-400 flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5" />
              YouTube Video Modu
            </span>
            <button
              onClick={() => setIsVideoOpen(false)}
              title="Videoyu Kapat"
              className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="flex-1 w-full relative overflow-hidden">
          <div id="youtube-player-element" className="w-full h-full" />
        </div>
      </div>

      {/* Bottom Main Player Bar */}
      <footer className="h-auto py-2 px-3 md:py-0 md:h-24 md:px-4 bg-base flex flex-wrap md:flex-nowrap items-center justify-between gap-y-1.5 select-none z-40 relative border-t border-white/[0.06] md:border-t-0">
        {/* Left Track Info */}
        <div className="flex items-center gap-3 md:gap-3.5 w-[58%] md:w-[30%] md:min-w-[240px] min-w-0">
          {currentTrack ? (
            <>
              <button
                onClick={() => {
                  const next = !isLyricsOpen;
                  setIsLyricsOpen(next);
                  if (next) setIsVisualizerOpen(false);
                }}
                title="Şarkı sözlerini aç"
                className="relative group w-11 h-11 md:w-14 md:h-14 rounded-lg overflow-hidden flex-shrink-0 shadow-lg shadow-black/50 bg-neutral-900 cursor-pointer"
              >
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  onError={(e) => {
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80';
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                {isLoadingTrack && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-accent animate-spin" />
                  </div>
                )}
              </button>

              <div className="min-w-0 flex-1 md:flex-initial md:max-w-[60%]">
                <h4 className="text-sm font-semibold text-white truncate hover:underline cursor-default">
                  {currentTrack.title}
                </h4>
                <p className="text-xs text-neutral-400 truncate mt-0.5 flex items-center gap-1.5">
                  <span className={`hidden md:inline-block w-1.5 h-1.5 rounded-full shrink-0 ${sourceMeta()?.dot}`} title={sourceMeta()?.label} />
                  <span className="truncate">{currentTrack.artist}</span>
                </p>
              </div>

              <div className="flex items-center shrink-0">
                <button
                  onClick={() => toggleLike(currentTrack)}
                  className={`p-2 rounded-full transition-transform active:scale-125 cursor-pointer ${
                    isLiked(currentTrack.id)
                      ? 'text-accent'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                  title={isLiked(currentTrack.id) ? 'Beğenilenlerden Kaldır' : 'Beğen'}
                >
                  <Heart
                    className={`w-[18px] h-[18px] ${
                      isLiked(currentTrack.id) ? 'fill-current' : ''
                    }`}
                  />
                </button>

                <button
                  onClick={() => setShowPlaylistPicker(true)}
                  className="hidden md:inline-flex p-2 rounded-full text-neutral-400 hover:text-white transition-colors cursor-pointer"
                  title="Çalma Listesine Ekle"
                >
                  <ListPlus className="w-[18px] h-[18px]" />
                </button>

                <button
                  onClick={async () => {
                    showToast(`"${currentTrack.title}" indiriliyor...`);
                    const ok = await saveOfflineTrack(currentTrack);
                    if (ok) showToast(`"${currentTrack.title}" çevrim dışı indirildi!`);
                    else showToast(`"${currentTrack.title}" indirilemedi${getLastDownloadError() ? `: ${getLastDownloadError()!.slice(0, 120)}` : "."}`);
                  }}
                  className="p-2 rounded-full text-neutral-400 hover:text-white transition-colors cursor-pointer"
                  title="Şarkıyı Çevrim Dışı İndir"
                >
                  <DownloadCloud className="w-[18px] h-[18px]" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 text-neutral-500">
              <div className="w-11 h-11 md:w-14 md:h-14 rounded-lg bg-white/[0.05] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-neutral-600" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-neutral-300 truncate">Şarkı seçilmedi</p>
                <p className="hidden sm:block text-xs text-neutral-500">Dinlemeye başlamak için bir parçaya tıkla</p>
              </div>
            </div>
          )}
        </div>

        {/* Center Controls & Timeline */}
        <div className="flex flex-col items-center gap-1 md:gap-1.5 order-3 md:order-2 w-full md:w-[40%] md:max-w-[720px] px-0 md:px-4">
          {/* Action buttons */}
          <div className="flex items-center gap-4 md:gap-5">
            <button
              onClick={toggleShuffle}
              title={`Karışık Çalma: ${isShuffle ? 'Açık' : 'Kapalı'}`}
              className={`hidden sm:inline-flex relative p-1.5 rounded-full transition-colors cursor-pointer ${
                isShuffle ? 'text-accent' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Shuffle className="w-[18px] h-[18px]" />
              {isShuffle && <span className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-1 h-1 rounded-full bg-accent" />}
            </button>

            <button
              onClick={playPrevious}
              disabled={!currentTrack}
              title="Önceki Şarkı"
              className="p-1.5 rounded-full text-neutral-300 hover:text-white disabled:opacity-40 disabled:hover:text-neutral-300 transition-colors cursor-pointer"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              onClick={togglePlay}
              disabled={!currentTrack}
              title={isPlaying ? 'Durdur (Boşluk)' : 'Oynat (Boşluk)'}
              className="w-10 h-10 rounded-full bg-white hover:scale-105 active:scale-95 text-black flex items-center justify-center shadow-lg shadow-black/40 transition-transform duration-150 disabled:opacity-50 cursor-pointer"
            >
              {isLoadingTrack ? (
                <Loader2 className="w-5 h-5 text-black animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-black" />
              ) : (
                <Play className="w-5 h-5 fill-black ml-0.5" />
              )}
            </button>

            <button
              onClick={playNext}
              disabled={!currentTrack}
              title="Sonraki Şarkı"
              className="p-1.5 rounded-full text-neutral-300 hover:text-white disabled:opacity-40 disabled:hover:text-neutral-300 transition-colors cursor-pointer"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            <button
              onClick={cycleRepeatMode}
              title={`Tekrar: ${repeatMode}`}
              className={`hidden sm:inline-flex relative p-1.5 rounded-full transition-colors cursor-pointer ${
                repeatMode !== 'off'
                  ? 'text-accent'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-[18px] h-[18px]" />
              ) : (
                <Repeat className="w-[18px] h-[18px]" />
              )}
              {repeatMode !== 'off' && <span className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-1 h-1 rounded-full bg-accent" />}
            </button>
          </div>

          {/* Timeline Bar */}
          <div className="flex w-full items-center gap-2.5">
            <span className="text-[11px] tabular-nums text-neutral-400 w-10 text-right">
              {formatTime(shownTime)}
            </span>
            <div className="relative flex-1 flex items-center h-4">
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={shownTime}
                onChange={handleSeekChange}
                onMouseUp={handleSeekEnd}
                onTouchEnd={handleSeekEnd}
                style={{ ['--val' as any]: `${progressPct}%` }}
                className="nm-range"
              />
            </div>
            <span className="text-[11px] tabular-nums text-neutral-400 w-10">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right Volume & Functional Tools */}
        <div className="flex items-center justify-end gap-0.5 md:gap-1 order-2 md:order-3 w-[42%] md:w-[30%] md:min-w-[240px]">
          {/* Lyrics Toggle */}
          <button
            onClick={() => {
              const next = !isLyricsOpen;
              setIsLyricsOpen(next);
              if (next) setIsVisualizerOpen(false);
            }}
            title="Canlı Şarkı Sözleri"
            className={toolBtn(isLyricsOpen)}
          >
            <Mic2 className="w-[18px] h-[18px]" />
            {isLyricsOpen && activeDot}
          </button>

          {/* Visualizer Toggle */}
          <button
            onClick={() => {
              const next = !isVisualizerOpen;
              setIsVisualizerOpen(next);
              if (next) setIsLyricsOpen(false);
            }}
            title="Ses Spektrum Görselleştirici"
            className={toolBtn(isVisualizerOpen)}
          >
            <Activity className="w-[18px] h-[18px]" />
            {isVisualizerOpen && activeDot}
          </button>

          {/* Video Toggle - Strictly only available on YouTube tracks & non-Spotify/Apple tabs */}
          {canWatchVideo && (
            <button
              onClick={() => setIsVideoOpen(!isVideoOpen)}
              title="YouTube Video Modu"
              className={toolBtn(isVideoOpen)}
            >
              <Tv className="w-[18px] h-[18px]" />
              {isVideoOpen && activeDot}
            </button>
          )}

          {/* Queue toggle */}
          <button
            onClick={() => setIsQueueOpen(!isQueueOpen)}
            title="Çalma Sırası"
            className={toolBtn(isQueueOpen)}
          >
            <ListMusic className="w-[18px] h-[18px]" />
            {queue.length > 0 && (
              <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-accent text-on-accent text-[9px] font-bold flex items-center justify-center">
                {queue.length}
              </span>
            )}
            {isQueueOpen && activeDot}
          </button>

          {/* Volume Control */}
          <div className="hidden md:flex items-center gap-2 pl-1">
            <button
              onClick={toggleMute}
              className="p-2 rounded-full text-neutral-400 hover:text-white cursor-pointer"
              title={isMuted ? 'Sesi Aç' : 'Sesi Kapat (M)'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-[18px] h-[18px]" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-[18px] h-[18px]" />
              ) : (
                <Volume2 className="w-[18px] h-[18px]" />
              )}
            </button>
            <div className="w-24 flex items-center h-4">
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={e => setVolume(Number(e.target.value))}
                style={{ ['--val' as any]: `${volumePct}%` }}
                className="nm-range"
              />
            </div>
          </div>
        </div>
      </footer>

      {/* Playlist Picker Modal for Current Track */}
      {showPlaylistPicker && currentTrack && (
        <div
          onClick={() => setShowPlaylistPicker(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-elevated border border-white/10 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4 nm-fade-up"
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ListPlus className="w-4 h-4 text-accent" />
                  Çalma Listesine Ekle
                </h3>
                <p className="text-xs text-neutral-400 truncate mt-0.5">{currentTrack.title}</p>
              </div>
              <button
                onClick={() => setShowPlaylistPicker(false)}
                className="p-1 text-neutral-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {playlists.map(pl => {
                const alreadyIn = pl.tracks.some(t => t.id === currentTrack.id);
                return (
                  <button
                    key={pl.id}
                    onClick={() => {
                      addTrackToPlaylist(pl.id, currentTrack);
                      setShowPlaylistPicker(false);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-accent/15 border border-white/5 hover:border-accent/30 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{pl.name}</p>
                      <p className="text-[10px] text-neutral-400">{pl.tracks.length} parça</p>
                    </div>
                    {alreadyIn ? (
                      <Check className="w-4 h-4 text-accent shrink-0" />
                    ) : (
                      <Plus className="w-4 h-4 text-neutral-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPlName.trim()) return;
                createPlaylist(newPlName.trim());
                setNewPlName('');
              }}
              className="flex gap-2 pt-2 border-t border-white/5"
            >
              <input
                type="text"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="Yeni liste adı..."
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-accent hover:brightness-110 text-on-accent text-xs font-bold cursor-pointer"
              >
                Oluştur
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
