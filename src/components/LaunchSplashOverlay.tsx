import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Pause, Play } from 'lucide-react';
import { AI_COMPANIONS } from '../data/companions';
import { CitadelCore3DCanvas } from './CitadelCore3DCanvas';
import { LearnerAvatar } from './LearnerAvatar';
import type { WorkspaceTab } from './TopNav';

interface LaunchSplashOverlayProps {
  learnerName: string;
  learnerPhotoURL?: string;
  onComplete: (initialTab?: WorkspaceTab) => void;
}

interface StoryChapter {
  indexLabel: string;
  navLabel: string;
  kicker: string;
  headline: string;
  description: string;
  targetProgress: number;
}

const CHAPTERS: readonly StoryChapter[] = [
  {
    indexLabel: '01 / 04',
    navLabel: '01 Float',
    kicker: 'THE AI LEARNING COMPANION',
    headline: 'ENGINEERED TO THINK.',
    description:
      'Meet Aria, Kavi, and Mira — your 3D AI Learning Companions guiding you through a living Binary Search Sky-Citadel, in-app concept clips, Socratic coaching, and real mastery telemetry.',
    targetProgress: 0.02,
  },
  {
    indexLabel: '02 / 04',
    navLabel: '02 Detail',
    kicker: 'TEACH, DON’T TELL',
    headline: 'CLARITY BY DESIGN.',
    description:
      'Every comparison slices the search space in half. Instead of spoiling answers, Aria & Kavi guide your reasoning turn by turn in 3D until algorithmic intuition clicks.',
    targetProgress: 0.34,
  },
  {
    indexLabel: '03 / 04',
    navLabel: '03 Exploded',
    kicker: 'FOUR INTERLOCKED SYSTEMS',
    headline: 'BUILT FROM THE GROUND UP.',
    description:
      'Explore the four layers of Astralis separating live in 3D space — from the Socratic AI Crown down to your strictly isolated Private History Vault.',
    targetProgress: 0.68,
  },
  {
    indexLabel: '04 / 04',
    navLabel: '04 Launch',
    kicker: 'READY FOR TAKEOFF',
    headline: 'INSIGHT IN. MASTERY OUT.',
    description:
      'Your learner profile is active and syncing live. Enter your focused workspace tabs to pilot Binary Search in 3D, earn all 6 mastery badges, and train with your AI companions.',
    targetProgress: 1.0,
  },
] as const;

const EXPLODED_CALLOUTS = [
  {
    layer: '04 · SOCRATIC ENGINE',
    detail: '3-turn guided trace + holistic CS mentor',
    topClass: 'top-[22%]',
  },
  {
    layer: '03 · O(log n) CORE',
    detail: 'Midpoint halving invariants & Big-O intuition',
    topClass: 'top-[40%]',
  },
  {
    layer: '02 · 3D CITADEL LAB',
    detail: 'Interactive fluted obelisks + decision tree',
    topClass: 'top-[58%]',
  },
  {
    layer: '01 · PRIVATE VAULT',
    detail: 'Owner-locked Google Sync + 6 mastery badges',
    topClass: 'top-[75%]',
  },
];

export function LaunchSplashOverlay({
  learnerName,
  learnerPhotoURL,
  onComplete,
}: LaunchSplashOverlayProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [autoEntering, setAutoEntering] = useState(false);
  const autoPlayRafRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const activeChapterIdx =
    scrollProgress < 0.24 ? 0 : scrollProgress < 0.5 ? 1 : scrollProgress < 0.83 ? 2 : 3;
  const activeChapter = CHAPTERS[activeChapterIdx];
  const isExplodedStage = scrollProgress >= 0.5 && scrollProgress <= 0.84;

  // Map chapter -> active AI Companion character (Aria on 01, Kavi on 02, Mira on 04)
  const activeCompanion =
    activeChapterIdx === 0
      ? AI_COMPANIONS[0]
      : activeChapterIdx === 1
        ? AI_COMPANIONS[1]
        : activeChapterIdx === 3
          ? AI_COMPANIONS[2]
          : null;

  const scrollToProgress = useCallback((targetP: number, smooth = true) => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    el.scrollTo({
      top: Math.round(targetP * maxScroll),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  // Sync scroll position -> continuous [0, 1] 3D choreography progress
  const handleScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const nextP = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
    setScrollProgress(nextP);
  }, []);

  // Cinematic auto-play scroll tour (glides through all 4 chapters in ~10s, pauses immediately on manual wheel/touch)
  useEffect(() => {
    if (!autoPlay) {
      if (autoPlayRafRef.current) cancelAnimationFrame(autoPlayRafRef.current);
      return;
    }

    let lastTs = performance.now();
    const startDelayMs = 1100;
    const mountedAt = performance.now();

    const step = (now: number) => {
      const el = scrollerRef.current;
      if (!el) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (now - mountedAt >= startDelayMs) {
        const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
        const currentP = el.scrollTop / maxScroll;
        const speedPerSec = currentP >= 0.52 && currentP <= 0.78 ? 0.068 : 0.11;
        const nextTop = el.scrollTop + maxScroll * speedPerSec * dt;
        if (nextTop >= maxScroll - 2) {
          el.scrollTop = maxScroll;
          setScrollProgress(1);
          setAutoPlay(false);
          setAutoEntering(true);
          return;
        }
        el.scrollTop = nextTop;
      }
      autoPlayRafRef.current = requestAnimationFrame(step);
    };

    autoPlayRafRef.current = requestAnimationFrame(step);
    return () => {
      if (autoPlayRafRef.current) cancelAnimationFrame(autoPlayRafRef.current);
    };
  }, [autoPlay]);

  // Silently fade out and enter the workspace right after the auto-play tour finishes Chapter 04
  useEffect(() => {
    if (!autoEntering) return;
    const timer = window.setTimeout(() => {
      onCompleteRef.current('dashboard');
    }, 450);
    return () => window.clearTimeout(timer);
  }, [autoEntering]);

  // Escape key exits cleanly into Dashboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCompleteRef.current('dashboard');
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        setAutoPlay(false);
        setAutoEntering(false);
        const nextIdx = Math.min(CHAPTERS.length - 1, activeChapterIdx + 1);
        scrollToProgress(CHAPTERS[nextIdx].targetProgress);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        setAutoPlay(false);
        setAutoEntering(false);
        const prevIdx = Math.max(0, activeChapterIdx - 1);
        scrollToProgress(CHAPTERS[prevIdx].targetProgress);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapterIdx, scrollToProgress]);

  const stopAutoPlayOnUserIntent = () => {
    if (autoPlay) setAutoPlay(false);
    if (autoEntering) setAutoEntering(false);
  };

  return (
    <div
      ref={scrollerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Astralis 3D Cinematic Showcase"
      data-testid="launch-splash-overlay"
      onScroll={handleScroll}
      onWheel={stopAutoPlayOnUserIntent}
      onTouchStart={stopAutoPlayOnUserIntent}
      className={`fixed inset-0 z-[60] overflow-y-auto overflow-x-clip bg-[#050E26] text-[#F3F1E2] transition-opacity duration-500 ${
        autoEntering ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* 400vh scroll track driving the pinned full-viewport 3D stage */}
      <div className="relative h-[400vh]">
        <div className="sticky top-0 h-screen w-full overflow-hidden flex flex-col justify-between">
          {/* Full-Bleed Continuous Organic 3D Citadel Core WebGL Stage */}
          <div className="absolute inset-0 z-0">
            <CitadelCore3DCanvas
              progress={scrollProgress}
              subjectOffsetX={0.2}
              interactiveParallax
            />
          </div>

          {/* Measured directional twilight readability gradient keeping the organic 3D sculpture radiant */}
          <div
            className="absolute inset-0 z-[1] pointer-events-none bg-gradient-to-b lg:bg-gradient-to-r from-[#050E26]/86 via-[#071535]/40 to-[#050E26]/58"
            aria-hidden="true"
          />

          {/* Top Minimalist ASCEND-style Navigation Bar */}
          <header className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 pt-4 sm:pt-7 space-y-2.5">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
                <span className="font-yuga-display text-2xl sm:text-3xl tracking-wider text-[#A8E27C]">
                  ASTRALIS
                </span>
                <span className="hidden sm:inline font-mono text-[11px] text-[#A7B6D6] uppercase tracking-[0.18em]">
                  · 3D AI Companion
                </span>
              </div>

              {/* 4-Chapter Direct Jump Strip (Desktop) */}
              <nav
                aria-label="3D Showcase chapters"
                className="hidden md:flex items-center gap-5 font-mono text-xs uppercase tracking-[0.14em]"
              >
                {CHAPTERS.map((chap, idx) => {
                  const isCurrent = idx === activeChapterIdx;
                  return (
                    <button
                      key={chap.indexLabel}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        setAutoEntering(false);
                        scrollToProgress(chap.targetProgress);
                      }}
                      className={`pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                        isCurrent
                          ? 'border-[#A8E27C] text-[#A8E27C] font-semibold'
                          : 'border-transparent text-[#A7B6D6] hover:text-[#F3F1E2]'
                      }`}
                    >
                      {chap.navLabel}
                    </button>
                  );
                })}
              </nav>

              {/* Auto-Play Toggle + Immediate Enter Dashboard CTA */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAutoEntering(false);
                    if (scrollProgress >= 0.96 && !autoPlay) {
                      scrollToProgress(0, false);
                      setScrollProgress(0);
                      setAutoPlay(true);
                    } else {
                      setAutoPlay((prev) => !prev);
                    }
                  }}
                  aria-label={autoPlay ? 'Pause 3D showcase tour' : 'Play 3D showcase tour'}
                  className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#0B1F4B]/90 hover:bg-[#143370] border border-[#365CA3] text-[#F3F1E2] font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                >
                  {autoPlay ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-[#A8E27C]" />
                      <span className="hidden sm:inline">Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-[#A8E27C]" />
                      <span className="hidden sm:inline">Auto-Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onComplete('dashboard')}
                  data-testid="showcase-enter-dashboard"
                  className="yuga-btn-lime px-3 sm:px-4 py-2 font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>Enter Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Compact Mobile Chapter Jump Strip */}
            <nav
              aria-label="Mobile 3D Showcase chapters"
              className="flex md:hidden items-center justify-between gap-1.5 bg-[#071535]/88 border border-[#2B4C8A] rounded-xl p-1 font-mono text-[10px] uppercase tracking-wider"
            >
              {CHAPTERS.map((chap, idx) => {
                const isCurrent = idx === activeChapterIdx;
                return (
                  <button
                    key={chap.indexLabel}
                    type="button"
                    onClick={() => {
                      stopAutoPlayOnUserIntent();
                      scrollToProgress(chap.targetProgress);
                    }}
                    className={`flex-1 py-1.5 px-1.5 rounded-lg text-center transition-colors cursor-pointer whitespace-nowrap ${
                      isCurrent
                        ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                        : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                    }`}
                  >
                    {chap.navLabel}
                  </button>
                );
              })}
            </nav>
          </header>

          {/* Main Editorial Left Stage + Realistic AI Companion Portrait / Exploded Callouts on Right */}
          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8 flex-1 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 pt-4 lg:pt-0">
            {/* Left Typography Story Card */}
            <div
              key={activeChapter.indexLabel}
              className="w-full max-w-lg space-y-3.5 sm:space-y-5 kshitij-fade-slide"
            >
              <p className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.22em] text-[#A8E27C]">
                {activeChapter.indexLabel} · {activeChapter.kicker}
              </p>

              <h1 className="text-4xl sm:text-7xl md:text-8xl leading-[0.88] text-[#F3F1E2] drop-shadow-[0_6px_18px_rgba(3,9,26,0.85)] [text-wrap:balance]">
                {activeChapter.headline}
              </h1>

              <p className="text-xs sm:text-base text-[#D7E2FA] leading-relaxed max-w-md">
                {activeChapter.description}
              </p>

              {/* Interactive Companion Roster Strip on Chapter 01 */}
              {activeChapterIdx === 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {AI_COMPANIONS.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => {
                        stopAutoPlayOnUserIntent();
                        scrollToProgress(CHAPTERS[comp.chapterIndex].targetProgress);
                      }}
                      className="flex items-center gap-2 rounded-xl bg-[#071535]/90 hover:bg-[#112A60] border border-[#365CA3] hover:border-[#A8E27C] pr-3 pl-1.5 py-1.5 cursor-pointer transition-colors"
                    >
                      <img
                        src={comp.image}
                        alt={comp.name}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-lg object-cover object-top border border-[#A8E27C]/70"
                      />
                      <span className="font-mono text-[11px] text-[#F3F1E2]">{comp.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Mobile Compact 4-Layer Legend during Exploded View */}
              {isExplodedStage && (
                <div
                  data-testid="mobile-exploded-legend"
                  className="grid grid-cols-2 gap-2 pt-1 lg:hidden"
                >
                  {EXPLODED_CALLOUTS.map((callout) => (
                    <div
                      key={callout.layer}
                      className="rounded-xl bg-[#071535]/90 border border-[#365CA3]/80 px-2.5 py-2 shadow-[0_8px_20px_rgba(3,9,26,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]"
                    >
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#A8E27C]">
                        {callout.layer}
                      </p>
                      <p className="text-[10px] text-[#D7E2FA] mt-0.5 leading-snug">
                        {callout.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Chapter-specific primary actions */}
              {activeChapterIdx === 0 && (
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      stopAutoPlayOnUserIntent();
                      scrollToProgress(CHAPTERS[2].targetProgress);
                    }}
                    className="yuga-btn-lime px-4 sm:px-5 py-2.5 sm:py-3 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Explore 3D Layers</span>
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onComplete('simulation')}
                    className="yuga-btn-outline px-4 sm:px-5 py-2.5 sm:py-3 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Launch 3D Lab</span>
                    <ArrowRight className="w-4 h-4 text-[#A8E27C]" />
                  </button>
                </div>
              )}

              {activeChapterIdx === 1 && (
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-1 font-mono text-xs">
                  <div className="rounded-xl bg-[#0B1F4B]/90 border border-[#365CA3]/80 p-2.5 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                    <p className="text-[#A8E27C] text-base sm:text-lg font-bold">O(log n)</p>
                    <p className="text-[10px] sm:text-[11px] text-[#A7B6D6] mt-0.5">Halving Speed</p>
                  </div>
                  <div className="rounded-xl bg-[#0B1F4B]/90 border border-[#365CA3]/80 p-2.5 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                    <p className="text-[#5BA4F5] text-base sm:text-lg font-bold">3 Turns</p>
                    <p className="text-[10px] sm:text-[11px] text-[#A7B6D6] mt-0.5">Socratic Trace</p>
                  </div>
                  <div className="rounded-xl bg-[#0B1F4B]/90 border border-[#365CA3]/80 p-2.5 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                    <p className="text-[#F3F1E2] text-base sm:text-lg font-bold">6 Badges</p>
                    <p className="text-[10px] sm:text-[11px] text-[#A7B6D6] mt-0.5">Real Mastery</p>
                  </div>
                </div>
              )}

              {activeChapterIdx === 2 && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      stopAutoPlayOnUserIntent();
                      scrollToProgress(CHAPTERS[3].targetProgress);
                    }}
                    className="yuga-btn-lime px-4 sm:px-5 py-2.5 sm:py-3 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Assemble &amp; Launch</span>
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              )}

              {activeChapterIdx === 3 && (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onComplete('dashboard')}
                      className="yuga-btn-lime px-5 sm:px-6 py-3 sm:py-3.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Open {learnerName}’s Workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onComplete('simulation')}
                      className="yuga-btn-outline px-4 sm:px-5 py-3 sm:py-3.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Jump to 3D Lab</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6]">
                    <button
                      type="button"
                      onClick={() => onComplete('learn')}
                      className="hover:text-[#A8E27C] cursor-pointer"
                    >
                      Videos &amp; Flashcards &rarr;
                    </button>
                    <button
                      type="button"
                      onClick={() => onComplete('tutor')}
                      className="hover:text-[#A8E27C] cursor-pointer"
                    >
                      AI Tutor &rarr;
                    </button>
                    <button
                      type="button"
                      onClick={() => onComplete('quizzes')}
                      className="hover:text-[#A8E27C] cursor-pointer"
                    >
                      Quizzes &rarr;
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right-Side Realistic 3D AI Learning Companion Character Card (Chapters 01, 02, 04) */}
            {activeCompanion && !isExplodedStage && (
              <div
                key={activeCompanion.id}
                data-testid="landing-companion-card"
                className="hidden lg:flex flex-col w-[290px] rounded-2xl overflow-hidden bg-[#071535]/92 border border-[#3B64B3]/85 shadow-[0_24px_54px_rgba(3,9,26,0.72),inset_0_1px_0_rgba(255,255,255,0.14)] shrink-0 kshitij-fade-slide"
              >
                <div className="relative h-[280px] overflow-hidden bg-[#0B1F4B]">
                  <img
                    src={activeCompanion.image}
                    alt={`${activeCompanion.name} — ${activeCompanion.role}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#071535] via-transparent to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute bottom-3 left-4 right-4">
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8E27C]">
                      {activeCompanion.role}
                    </p>
                    <p className="font-yuga-display text-3xl text-[#F3F1E2] leading-none mt-0.5">
                      {activeCompanion.name}
                    </p>
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-xs text-[#D7E2FA] leading-relaxed">
                    “{activeCompanion.quote}”
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5] pt-1 border-t border-[#1E3B75]">
                    {activeCompanion.specialty}
                  </p>
                </div>
              </div>
            )}

            {/* Stage 03 Floating Sculpted Architectural Callout Labels (Desktop) */}
            {isExplodedStage && (
              <div
                data-testid="exploded-callouts"
                className="hidden lg:block pointer-events-none absolute inset-0"
              >
                {EXPLODED_CALLOUTS.map((callout) => (
                  <div
                    key={callout.layer}
                    className={`absolute right-8 ${callout.topClass} flex items-center gap-3 kshitij-fade-slide`}
                  >
                    <span
                      className="w-16 h-px bg-gradient-to-r from-[#5BA4F5]/40 to-[#A8E27C]/90"
                      aria-hidden="true"
                    />
                    <div className="rounded-xl bg-[#071535]/92 border border-[#3B64B3]/80 px-4 py-2.5 text-left max-w-[240px] shadow-[0_14px_30px_rgba(3,9,26,0.58),inset_0_1px_0_rgba(255,255,255,0.12)]">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#A8E27C]">
                        {callout.layer}
                      </p>
                      <p className="text-[11px] text-[#D7E2FA] mt-0.5 leading-snug">
                        {callout.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Progress Rail (ASCEND-style 01 / 04 + Learner Avatar + Scroll Indicator) */}
          <footer className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 pb-5 sm:pb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 font-mono text-xs tabular-nums min-w-0">
              <span className="text-[#A8E27C] font-semibold shrink-0">
                {activeChapter.indexLabel}
              </span>
              <div className="w-24 sm:w-44 h-1.5 rounded-sm bg-[#112A60] overflow-hidden shrink-0">
                <div
                  className="h-full bg-[#A8E27C] transition-all duration-150"
                  style={{ width: `${Math.max(6, Math.round(scrollProgress * 100))}%` }}
                />
              </div>
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <LearnerAvatar
                  identity={{ displayName: learnerName, photoURL: learnerPhotoURL }}
                  size="xs"
                />
                <span className="text-[#A7B6D6] uppercase text-[11px] tracking-wider truncate">
                  Welcome, {learnerName}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#A7B6D6] shrink-0">
              <span className="hidden sm:inline">
                {activeChapterIdx < 3
                  ? 'Scroll or click companions to explore'
                  : 'Press Enter Workspace to begin'}
              </span>
              <span className="sm:hidden">
                {activeChapterIdx < 3 ? 'Scroll or tap chapters' : 'Ready'}
              </span>
              {activeChapterIdx < 3 && (
                <button
                  type="button"
                  onClick={() => {
                    stopAutoPlayOnUserIntent();
                    scrollToProgress(CHAPTERS[activeChapterIdx + 1].targetProgress);
                  }}
                  aria-label="Scroll to next 3D chapter"
                  className="p-1.5 rounded-lg border border-[#365CA3] hover:border-[#A8E27C] text-[#A8E27C] cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
