import React, { memo, useEffect, useRef, useState } from 'react';
import { Gauge, Globe, Play, Radio, RotateCcw, RotateCw, Volume2 } from 'lucide-react';
import type { ConceptVideoClip } from '../data/curriculum';
import {
  computeContiguousWatchDeltaLimit,
  resolveYouTubeTrackInfo,
  YOUTUBE_PLAYBACK_RATES,
  type YouTubePlaybackRate,
  type YouTubeTrackLanguage,
} from '../lib/interactiveReel';
import { evaluateVideoWatchGate } from '../lib/rewards';

export interface YouTubeWatchSnapshot {
  videoKey: string;
  isPlaying: boolean;
  isLiveSynced: boolean;
  currentSeconds: number;
  totalDurationSeconds: number;
  playbackRate: YouTubePlaybackRate;
  verifiedSeconds: number;
  requiredSeconds: number;
  pct: number;
  isComplete: boolean;
  skipWarning: string | null;
}

interface YouTubeVideoPlayerProps {
  /** Active curriculum clip metadata. */
  clip: ConceptVideoClip;
  /** Spoken YouTube video language (`'en'` or `'hi'`) — strictly affects the embedded video stream + its metadata. */
  youtubeTrack: YouTubeTrackLanguage;
  /** Whether the lesson has already been mastered (+25 XP claimed). */
  isMastered: boolean;
  /** Switch strictly the YouTube video track (`'en' | 'hi'`) without translating any UI text. */
  onChangeTrack: (track: YouTubeTrackLanguage) => void;
  /** Reports real-time playback, duration, speed, and watch-gate state back to the orchestrator. */
  onWatchStatusChange: (status: YouTubeWatchSnapshot) => void;
}

interface YTPlayerInstance {
  destroy?: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getPlaybackRate?: () => number;
  setPlaybackRate?: (suggestedRate: number) => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo?: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      host?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onPlaybackRateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace | null> | null = null;

/**
 * Loads the official YouTube IFrame Player API once across the SPA lifetime.
 * Falls back cleanly to `null` if blocked offline or by strict network rules.
 */
function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace | null>((resolve) => {
    let settled = false;
    const finish = (ns: YTNamespace | null) => {
      if (settled) return;
      settled = true;
      resolve(ns);
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // Ignore chained listener errors
      }
      finish(window.YT ?? null);
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => finish(null);
      document.head.appendChild(script);
    }

    // Never hang indefinitely if offline/blocked
    window.setTimeout(() => {
      finish(window.YT && typeof window.YT.Player === 'function' ? window.YT : null);
    }, 6000);
  });

  return ytApiPromise;
}

export function formatVideoTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * YouTubeVideoPlayer
 *
 * Full-featured YouTube IFrame API player engineered for real-time telemetry:
 * - **Video-Only Language Switcher (`English Video | Hindi Video`)**: Switches the YouTube
 *   video stream and resolves accurate English-UI metadata for that exact video.
 * - **Real-Time Exact Timestamp & Duration Sync**: Polls `YT.Player.getCurrentTime()` and
 *   `YT.Player.getDuration()` at 250ms so seeking/fast-forwarding instantaneously displays
 *   the exact playback position and true video length.
 * - **Live Playback Speed (`0.75x`, `1x`, `1.25x`, `1.5x`, `2x`)**: Calls `setPlaybackRate()`
 *   directly on the YouTube player and dynamically adapts anti-skip watch verification so
 *   1.5x/2x continuous watching earns full legitimate progress.
 */
export const YouTubeVideoPlayer = memo(function YouTubeVideoPlayer({
  clip,
  youtubeTrack,
  isMastered,
  onChangeTrack,
  onWatchStatusChange,
}: YouTubeVideoPlayerProps) {
  const trackInfo = resolveYouTubeTrackInfo(clip, youtubeTrack);
  const videoKey = `${clip.id}:${trackInfo.youtubeId}`;

  const [isPlayingEmbed, setIsPlayingEmbed] = useState(false);
  const [useFallbackIframe, setUseFallbackIframe] = useState(false);
  const [isLiveSynced, setIsLiveSynced] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [apiDuration, setApiDuration] = useState<{ videoKey: string; seconds: number } | null>(null);
  const [playbackRate, setPlaybackRate] = useState<YouTubePlaybackRate>(1);
  const [verifiedWatchSec, setVerifiedWatchSec] = useState(0);
  const [videoEnded, setVideoEnded] = useState(false);
  const [skipWarning, setSkipWarning] = useState<string | null>(null);

  const effectiveDuration = Math.max(
    10,
    apiDuration && apiDuration.videoKey === videoKey ? apiDuration.seconds : trackInfo.durationSec
  );

  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const playbackRateRef = useRef<YouTubePlaybackRate>(1);
  const liveDurationRef = useRef<number>(effectiveDuration);
  const ytPlayerStateRef = useRef<number>(-1);
  const lastYtTimeRef = useRef<number>(0);
  const pendingSeekSecRef = useRef<number | null>(null);
  const watchedBucketsRef = useRef<Set<number>>(new Set());

  playbackRateRef.current = playbackRate;
  liveDurationRef.current = effectiveDuration;

  // Reset player state cleanly whenever clip or English/Hindi YouTube track changes
  useEffect(() => {
    try {
      ytPlayerRef.current?.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
    ytPlayerRef.current = null;
    setIsPlayingEmbed(false);
    setUseFallbackIframe(false);
    setIsLiveSynced(false);
    setCurrentSec(0);
    setApiDuration(null);
    setVerifiedWatchSec(0);
    setVideoEnded(false);
    setSkipWarning(null);
    watchedBucketsRef.current = new Set();
    lastYtTimeRef.current = 0;
    pendingSeekSecRef.current = null;
    ytPlayerStateRef.current = -1;
  }, [videoKey]);

  // Mount official YouTube IFrame Player API instance when Play is clicked
  useEffect(() => {
    if (!isPlayingEmbed) return;
    let cancelled = false;
    let pollTimer: number | null = null;

    const processTimeSample = (rawTime: number, rawDuration?: number) => {
      const resolvedDuration =
        typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 10
          ? Math.round(rawDuration)
          : liveDurationRef.current;

      if (resolvedDuration !== liveDurationRef.current) {
        liveDurationRef.current = resolvedDuration;
        setApiDuration({ videoKey, seconds: resolvedDuration });
      }

      const t = Math.max(0, Math.min(resolvedDuration, rawTime));
      const prevT = lastYtTimeRef.current;
      const delta = t - prevT;
      lastYtTimeRef.current = t;
      setCurrentSec(t);

      // Speed-aware contiguous watch window: 2x speed still credits every bucket cleanly
      const maxAllowedDelta = computeContiguousWatchDeltaLimit(playbackRateRef.current);
      if (delta >= 0 && delta <= maxAllowedDelta) {
        const startSec = Math.floor(prevT);
        const endSec = Math.floor(t);
        for (let s = startSec; s <= endSec; s += 1) {
          if (s >= 0 && s < resolvedDuration) {
            watchedBucketsRef.current.add(s);
          }
        }
        setVerifiedWatchSec(Math.min(resolvedDuration, watchedBucketsRef.current.size));
        if (delta > 0.05) {
          setSkipWarning(null);
        }
      } else if (delta > maxAllowedDelta && !isMastered) {
        setSkipWarning(
          `Jumped ahead to ${formatVideoTime(t)} — fast-forwarded segments do not count toward verified watch time.`
        );
      }
    };

    const mountPlayer = async () => {
      const YT = await loadYouTubeIframeApi();
      if (cancelled) return;

      if (!YT || !playerMountRef.current) {
        setUseFallbackIframe(true);
        return;
      }

      // Create a fresh child container so YT.Player can safely replace it with an iframe
      playerMountRef.current.innerHTML = '';
      const hostEl = document.createElement('div');
      hostEl.className = 'w-full h-full';
      playerMountRef.current.appendChild(hostEl);

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const player = new YT.Player(hostEl, {
        videoId: trackInfo.youtubeId,
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            setIsLiveSynced(true);
            const dur = event.target.getDuration?.();
            if (typeof dur === 'number' && Number.isFinite(dur) && dur >= 10) {
              const rounded = Math.round(dur);
              liveDurationRef.current = rounded;
              setApiDuration({ videoKey, seconds: rounded });
            }
            if (playbackRateRef.current !== 1) {
              try {
                event.target.setPlaybackRate?.(playbackRateRef.current);
              } catch {
                // Ignore unsupported rate
              }
            }
            if (pendingSeekSecRef.current !== null) {
              const targetSeek = pendingSeekSecRef.current;
              pendingSeekSecRef.current = null;
              try {
                event.target.seekTo?.(targetSeek, true);
              } catch {
                // Ignore seek error before buffer ready
              }
            }
            try {
              event.target.playVideo?.();
            } catch {
              // Ignore browser autoplay policy blocks
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            ytPlayerStateRef.current = event.data;
            if (event.data === 1 && playbackRateRef.current !== 1) {
              try {
                event.target.setPlaybackRate?.(playbackRateRef.current);
              } catch {
                // Ignore unsupported rate
              }
            }
            const dur = event.target.getDuration?.();
            const cur = event.target.getCurrentTime?.();
            if (typeof cur === 'number' && Number.isFinite(cur)) {
              processTimeSample(cur, dur);
            }
            if (event.data === 0) {
              setVideoEnded(true);
            }
          },
          onPlaybackRateChange: (event) => {
            if (cancelled) return;
            const rate = event.data as YouTubePlaybackRate;
            if ((YOUTUBE_PLAYBACK_RATES as readonly number[]).includes(rate)) {
              setPlaybackRate(rate);
            }
          },
        },
      });

      ytPlayerRef.current = player;

      // 250ms high-precision polling captures seeks, scrubs, fast-forwards, and real duration instantaneously
      pollTimer = window.setInterval(() => {
        if (cancelled) return;
        const p = ytPlayerRef.current;
        if (!p || typeof p.getCurrentTime !== 'function') return;
        try {
          const cur = p.getCurrentTime();
          const dur = p.getDuration?.();
          const pState = p.getPlayerState?.();
          if (typeof pState === 'number') {
            ytPlayerStateRef.current = pState;
            if (pState === 0) setVideoEnded(true);
          }
          if (typeof cur === 'number' && Number.isFinite(cur)) {
            setIsLiveSynced(true);
            processTimeSample(cur, dur);
          }
        } catch {
          // Ignore transient player readiness states
        }
      }, 250);
    };

    void mountPlayer();

    return () => {
      cancelled = true;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
      }
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // Ignore teardown errors
      }
      ytPlayerRef.current = null;
    };
  }, [isPlayingEmbed, videoKey, isMastered]);

  // Fallback timer strictly if the external YT API script is blocked offline
  useEffect(() => {
    if (!isPlayingEmbed || !useFallbackIframe) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      const stepSec = playbackRateRef.current;
      const dur = liveDurationRef.current;
      setCurrentSec((prev) => {
        const next = Math.min(dur, prev + stepSec);
        const startBucket = Math.floor(prev);
        const endBucket = Math.floor(next);
        for (let b = startBucket; b <= endBucket; b += 1) {
          if (b >= 0 && b < dur) {
            watchedBucketsRef.current.add(b);
          }
        }
        setVerifiedWatchSec(Math.min(dur, watchedBucketsRef.current.size));
        if (next >= dur) setVideoEnded(true);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlayingEmbed, useFallbackIframe]);

  const youtubeGate = evaluateVideoWatchGate({
    durationSec: effectiveDuration,
    verifiedWatchSeconds: verifiedWatchSec,
    videoEnded,
  });

  const playbackPct = Math.min(100, Math.round((currentSec / effectiveDuration) * 100));

  useEffect(() => {
    onWatchStatusChange({
      videoKey,
      isPlaying: isPlayingEmbed,
      isLiveSynced,
      currentSeconds: currentSec,
      totalDurationSeconds: effectiveDuration,
      playbackRate,
      verifiedSeconds: youtubeGate.verifiedSeconds,
      requiredSeconds: youtubeGate.requiredSeconds,
      pct: youtubeGate.pct,
      isComplete: youtubeGate.isComplete,
      skipWarning,
    });
  }, [
    videoKey,
    isPlayingEmbed,
    isLiveSynced,
    currentSec,
    effectiveDuration,
    playbackRate,
    youtubeGate.verifiedSeconds,
    youtubeGate.requiredSeconds,
    youtubeGate.pct,
    youtubeGate.isComplete,
    skipWarning,
    onWatchStatusChange,
  ]);

  const handlePlay = () => {
    setIsPlayingEmbed(true);
    setSkipWarning(null);
    ytPlayerStateRef.current = 1;
  };

  const handleSelectPlaybackRate = (rate: YouTubePlaybackRate) => {
    setPlaybackRate(rate);
    playbackRateRef.current = rate;
    try {
      ytPlayerRef.current?.setPlaybackRate?.(rate);
    } catch {
      // Rate will also be applied onReady once the player loads
    }
  };

  const handleSeekRelative = (deltaSec: -10 | 10) => {
    const dur = liveDurationRef.current;
    const baseSec =
      isPlayingEmbed && typeof ytPlayerRef.current?.getCurrentTime === 'function'
        ? (() => {
            try {
              const live = ytPlayerRef.current?.getCurrentTime?.();
              return typeof live === 'number' && Number.isFinite(live) ? live : currentSec;
            } catch {
              return currentSec;
            }
          })()
        : currentSec;

    const targetSec = Math.max(0, Math.min(dur, Math.round(baseSec + deltaSec)));
    lastYtTimeRef.current = targetSec;
    setCurrentSec(targetSec);
    if (targetSec < dur) {
      setVideoEnded(false);
    }

    if (deltaSec < 0) {
      setSkipWarning(null);
    } else if (!isMastered && targetSec > baseSec + 1) {
      setSkipWarning(
        `Fast-forwarded +10s to ${formatVideoTime(targetSec)} — skipped seconds do not count toward verified watch time.`
      );
    }

    if (!isPlayingEmbed) {
      if (targetSec > 0) {
        pendingSeekSecRef.current = targetSec;
        setIsPlayingEmbed(true);
        ytPlayerStateRef.current = 1;
      }
      return;
    }

    try {
      ytPlayerRef.current?.seekTo?.(targetSec, true);
    } catch {
      pendingSeekSecRef.current = targetSec;
    }
  };

  const embedOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? encodeURIComponent(window.location.origin)
      : '';
  const fallbackEmbedSrc = `https://www.youtube-nocookie.com/embed/${trackInfo.youtubeId}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1${embedOrigin ? `&origin=${embedOrigin}` : ''}`;

  return (
    <div data-testid="youtube-video-stage" className="flex flex-col bg-[#040D22]">
      {/* Top Bar: Active Channel + Video-Only Language Switcher (English Video | Hindi Video) */}
      <div className="px-4 py-2.5 bg-[#071535] border-b border-[#2B4C8A] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 font-mono text-[11px] text-[#D7E2FA] min-w-0">
          <Volume2 className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
          <span className="truncate">
            Active Video: <strong className="text-[#A8E27C]">{trackInfo.channelLabel}</strong>
          </span>
        </div>

        <div
          role="group"
          aria-label="YouTube video language"
          data-testid="youtube-video-lang-switcher"
          className="inline-flex items-center rounded-xl border border-[#2B4C8A] bg-[#0B1F4B] p-0.5 gap-0.5 shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-[#5BA4F5] ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={youtubeTrack === 'en'}
            data-testid="yt-lang-en"
            onClick={() => onChangeTrack('en')}
            className={`px-2.5 py-1 rounded-lg font-mono text-[10px] uppercase cursor-pointer transition-colors ${
              youtubeTrack === 'en'
                ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
            }`}
          >
            English Video
          </button>
          <button
            type="button"
            aria-pressed={youtubeTrack === 'hi'}
            data-testid="yt-lang-hi"
            onClick={() => onChangeTrack('hi')}
            className={`px-2.5 py-1 rounded-lg font-mono text-[10px] uppercase cursor-pointer transition-colors ${
              youtubeTrack === 'hi'
                ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
            }`}
          >
            Hindi Video
          </button>
        </div>
      </div>

      {/* 16:9 YouTube Player Stage / Click-to-Play Cover */}
      <div className="relative aspect-video w-full bg-[#040D22] overflow-hidden">
        {isPlayingEmbed ? (
          useFallbackIframe ? (
            <iframe
              key={`${clip.id}-${trackInfo.youtubeId}`}
              src={fallbackEmbedSrc}
              title={`${trackInfo.title} (${trackInfo.trackLabel})`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div
              ref={playerMountRef}
              key={`yt-api-${clip.id}-${trackInfo.youtubeId}`}
              className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full"
            />
          )
        ) : (
          <button
            type="button"
            data-testid="yt-play-cover-btn"
            onClick={handlePlay}
            aria-label={`Play ${trackInfo.title} (${trackInfo.trackLabel})`}
            className="group relative w-full h-full flex items-center justify-center cursor-pointer overflow-hidden text-left"
          >
            <img
              src={`https://i.ytimg.com/vi/${trackInfo.youtubeId}/hqdefault.jpg`}
              alt={`${trackInfo.title} video thumbnail`}
              className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071535] via-[#071535]/55 to-transparent" />
            <div className="relative z-10 flex flex-col items-center gap-3 px-4 text-center max-w-lg">
              <span className="w-16 h-16 rounded-full bg-[#A8E27C] group-hover:bg-[#BCEB97] text-[#0B1F4B] flex items-center justify-center shadow-[0_14px_34px_rgba(3,9,26,0.75)] transition-transform group-hover:scale-105">
                <Play className="w-7 h-7 fill-current ml-1" />
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#071535]/90 border border-[#A8E27C]/70 font-mono text-xs uppercase tracking-wider text-[#F3F1E2]">
                Play {youtubeTrack === 'hi' ? 'Hindi' : 'English'} Video · {formatVideoTime(effectiveDuration)}
              </span>
              <span className="font-mono text-[11px] text-[#A8E27C]">
                {trackInfo.channelLabel} · Speed {playbackRate}x Ready
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Real-Time Sync Telemetry + Playback Speed Bar (0.75x - 2x) */}
      <div className="px-4 py-3 bg-[#071535] border-t border-[#2B4C8A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Exact Real-Time Position / Video Length */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            <span
              data-testid="yt-live-position"
              className="inline-flex items-center gap-1.5 text-[#F3F1E2] font-semibold"
            >
              <Radio
                className={`w-3.5 h-3.5 shrink-0 ${
                  isPlayingEmbed ? 'text-[#A8E27C]' : 'text-[#5BA4F5]'
                }`}
              />
              <span>
                {formatVideoTime(currentSec)} / {formatVideoTime(effectiveDuration)}
              </span>
            </span>
            <span className="text-[#8DA2CB]">({playbackPct}% position)</span>
            {isPlayingEmbed && (
              <span className="px-2 py-0.5 rounded bg-[#0B1F4B] border border-[#2B4C8A] text-[10px] text-[#A8E27C]">
                Verified: {formatVideoTime(youtubeGate.verifiedSeconds)} ({youtubeGate.pct}%)
              </span>
            )}
          </div>

          {/* -10s / +10s Seek + Live Playback Speed Selector (0.75x - 2x) */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Seek video by 10 seconds"
              data-testid="yt-seek-controls"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F4B] border border-[#2B4C8A] p-0.5"
            >
              <button
                type="button"
                data-testid="yt-seek-back-10"
                onClick={() => handleSeekRelative(-10)}
                aria-label="Rewind 10 seconds"
                className="px-2 py-0.5 rounded font-mono text-[10px] font-semibold text-[#D7E2FA] hover:bg-[#173678] hover:text-[#A8E27C] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3 text-[#5BA4F5]" />
                <span>-10s</span>
              </button>
              <button
                type="button"
                data-testid="yt-seek-fwd-10"
                onClick={() => handleSeekRelative(10)}
                aria-label="Fast forward 10 seconds"
                className="px-2 py-0.5 rounded font-mono text-[10px] font-semibold text-[#D7E2FA] hover:bg-[#173678] hover:text-[#A8E27C] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>+10s</span>
                <RotateCw className="w-3 h-3 text-[#A8E27C]" />
              </button>
            </div>

            <div
              role="group"
              aria-label="Video playback speed"
              data-testid="yt-speed-controls"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F4B] border border-[#2B4C8A] p-0.5"
            >
              <span className="px-1.5 font-mono text-[10px] uppercase text-[#8DA2CB] inline-flex items-center gap-1">
                <Gauge className="w-3 h-3 text-[#5BA4F5]" />
                Speed
              </span>
              {YOUTUBE_PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={playbackRate === rate}
                  data-testid={`yt-speed-${rate}`}
                  onClick={() => handleSelectPlaybackRate(rate)}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] tabular-nums cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-bold shadow-[0_0_10px_rgba(168,226,124,0.4)]'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dual Progress Bar: Sky = Exact Playback Position (updates immediately on seek/fast-forward) | Lime = Verified Continuous Watch */}
        <div className="space-y-1">
          <div className="relative h-2 rounded-full bg-[#040D22] border border-[#2B4C8A] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#5BA4F5]/45 transition-all duration-200"
              style={{ width: `${playbackPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#A8E27C] transition-all duration-200"
              style={{ width: `${youtubeGate.pct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#8DA2CB]">
            <span>
              Live sync tracks exact seek position &amp; verified continuous watch ({playbackRate}x supported)
            </span>
            <span className="text-[#A8E27C] tabular-nums">
              {isMastered
                ? 'Verified · +25 XP Claimed'
                : `${formatVideoTime(youtubeGate.remainingSeconds)} left to unlock check`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
