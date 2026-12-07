import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CheckCircle2, Film, PlayCircle, Video } from 'lucide-react';
import { CONCEPT_VIDEO_CLIPS, type ConceptVideoClip } from '../data/curriculum';
import {
  computeReelBeatProgress,
  createInitialLessonPlayerState,
  getConceptCheckForKeyPoint,
  getKeyPointTargetBeat,
  lessonPlayerReducer,
  resolveYouTubeTrackInfo,
  type YouTubeTrackLanguage,
} from '../lib/interactiveReel';
import { evaluateReelWatchGate, REEL_MIN_SECONDS_PER_BEAT } from '../lib/rewards';
import { InteractiveReelPlayer, type ReelPlaybackSpeed } from './InteractiveReelPlayer';
import {
  formatVideoTime,
  YouTubeVideoPlayer,
  type YouTubeWatchSnapshot,
} from './YouTubeVideoPlayer';
import { LessonConceptCheck } from './LessonConceptCheck';
import { LessonPlaylistSidebar } from './LessonPlaylistSidebar';

interface VideoClipsPanelProps {
  /** List of already-verified lesson IDs for the current learner. */
  completedLessons: string[];
  /** Called once when a learner passes Step 1 + Step 2 for a lesson (+25 XP once). */
  onVideoWatched: (clip: ConceptVideoClip) => void;
  /** Jumps directly to the 3D Binary Search Lab tab. */
  onOpenSimulation: () => void;
}

const INITIAL_YT_STATUS: YouTubeWatchSnapshot = {
  videoKey: `${CONCEPT_VIDEO_CLIPS[0].id}:${CONCEPT_VIDEO_CLIPS[0].youtubeId}`,
  isPlaying: false,
  isLiveSynced: false,
  currentSeconds: 0,
  totalDurationSeconds: CONCEPT_VIDEO_CLIPS[0].durationSec,
  playbackRate: 1,
  verifiedSeconds: 0,
  requiredSeconds: 0,
  pct: 0,
  isComplete: false,
  skipWarning: null,
};

/**
 * VideoClipsPanel
 *
 * Reducer-driven orchestrator for the Learn Hub's **Reels & Videos** tab:
 * - `InteractiveReelPlayer`: Active-Recall "Predict-Before-Reveal" 5-beat warm-up drill
 * - `YouTubeVideoPlayer`: Real-time YouTube IFrame API player with exact seek/duration sync,
 *   `0.75x–2x` speed control, and video-only `English Video | Hindi Video` switcher
 * - Interactive Beat-Linked Key Points: Click any Key Point card in Reel mode to jump directly
 *   to its visual beat (and dynamically switches to active Hindi video takeaways when Hindi plays!)
 * - `LessonConceptCheck`: Anti-farming Step 2 mastery check (+25 XP once)
 */
export function VideoClipsPanel({
  completedLessons,
  onVideoWatched,
  onOpenSimulation,
}: VideoClipsPanelProps) {
  const [state, dispatch] = useReducer(
    lessonPlayerReducer,
    CONCEPT_VIDEO_CLIPS[0],
    createInitialLessonPlayerState
  );
  const [ytStatus, setYtStatus] = useState<YouTubeWatchSnapshot>(INITIAL_YT_STATUS);
  const [reelSpeed, setReelSpeed] = useState<ReelPlaybackSpeed>(1);
  const reelStageRef = useRef<HTMLDivElement | null>(null);

  const activeClip = useMemo(
    () => CONCEPT_VIDEO_CLIPS.find((c) => c.id === state.selectedClipId) || CONCEPT_VIDEO_CLIPS[0],
    [state.selectedClipId]
  );

  // Resolve exact metadata for whichever video is active (English Reel/Video vs Hindi YouTube Video)
  const activeTrackInfo = useMemo(
    () =>
      resolveYouTubeTrackInfo(
        activeClip,
        state.playerMode === 'youtube' ? state.youtubeTrack : 'en'
      ),
    [activeClip, state.playerMode, state.youtubeTrack]
  );

  const activeVideoKey = `${activeClip.id}:${activeTrackInfo.youtubeId}`;
  const ytStatusMatchesActive = ytStatus.videoKey === activeVideoKey;

  const isWatched = completedLessons.includes(activeClip.id);
  const totalBeats = activeClip.captions.length;
  const activeStepIndex = Math.min(state.reelStep, totalBeats - 1);
  const activeConceptCheck = useMemo(
    () => getConceptCheckForKeyPoint(activeClip, state.activeKeyPointIndex),
    [activeClip, state.activeKeyPointIndex]
  );

  const reelGate = useMemo(
    () => evaluateReelWatchGate(state.stepDwellSeconds, totalBeats),
    [state.stepDwellSeconds, totalBeats]
  );

  const beatProgress = useMemo(
    () => computeReelBeatProgress(state.stepDwellSeconds, totalBeats, isWatched),
    [state.stepDwellSeconds, totalBeats, isWatched]
  );

  // Per-beat study dwell timer (scales with 1x / 1.5x / 2x reel speed) — active while viewing an unverified Interactive Reel
  useEffect(() => {
    if (state.playerMode !== 'reel' || isWatched) return;
    if ((state.stepDwellSeconds[activeStepIndex] ?? 0) >= REEL_MIN_SECONDS_PER_BEAT) return;

    const tickMs = Math.round(1000 / reelSpeed);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      dispatch({ type: 'TICK_BEAT_DWELL', beatIndex: activeStepIndex });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [state.playerMode, isWatched, activeStepIndex, state.stepDwellSeconds, reelSpeed]);

  // Smooth Auto-Play progression once the current beat finishes its study dwell
  useEffect(() => {
    if (state.playerMode !== 'reel' || !state.reelAutoPlay) return;
    const beatVerified =
      isWatched || (state.stepDwellSeconds[activeStepIndex] ?? 0) >= REEL_MIN_SECONDS_PER_BEAT;
    if (!beatVerified) return;

    const advanceDelayMs = Math.round((isWatched ? 3200 : 650) / reelSpeed);
    const timer = window.setTimeout(
      () => dispatch({ type: 'ADVANCE_AUTOPLAY', totalBeats }),
      advanceDelayMs
    );
    return () => window.clearTimeout(timer);
  }, [
    state.playerMode,
    state.reelAutoPlay,
    state.stepDwellSeconds,
    activeStepIndex,
    isWatched,
    totalBeats,
    reelSpeed,
  ]);

  const watchGatePassed =
    isWatched ||
    (state.playerMode === 'youtube' && ytStatusMatchesActive && ytStatus.isComplete) ||
    (state.playerMode === 'reel' && reelGate.isComplete);

  const watchProgressPct = isWatched
    ? 100
    : state.playerMode === 'youtube'
      ? ytStatusMatchesActive
        ? ytStatus.pct
        : 0
      : reelGate.pct;

  const displayedDuration =
    state.playerMode === 'youtube' && ytStatusMatchesActive && ytStatus.totalDurationSeconds >= 10
      ? formatVideoTime(ytStatus.totalDurationSeconds)
      : activeTrackInfo.duration;

  const handleSelectClip = useCallback((clip: ConceptVideoClip) => {
    dispatch({ type: 'SELECT_CLIP', clip });
    setYtStatus({
      ...INITIAL_YT_STATUS,
      videoKey: `${clip.id}:${clip.youtubeId}`,
      totalDurationSeconds: clip.durationSec,
    });
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && reelStageRef.current) {
      reelStageRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectBeat = useCallback(
    (beatIndex: number, stopAutoPlay = true) => {
      dispatch({ type: 'GO_TO_BEAT', beatIndex, totalBeats, stopAutoPlay });
    },
    [totalBeats]
  );

  const handleToggleAutoPlay = useCallback(() => {
    dispatch({ type: 'TOGGLE_AUTOPLAY', totalBeats, isMastered: isWatched });
  }, [totalBeats, isWatched]);

  const handleAnswerPrediction = useCallback((challengeId: string, optionIndex: 0 | 1) => {
    dispatch({ type: 'ANSWER_REEL_PREDICTION', challengeId, optionIndex });
  }, []);

  const handleChangeYouTubeTrack = useCallback((track: YouTubeTrackLanguage) => {
    dispatch({ type: 'SET_YOUTUBE_TRACK', track });
  }, []);

  const handleSelectCheckOption = useCallback((optionIndex: number) => {
    dispatch({ type: 'SELECT_CHECK_OPTION', optionIndex });
  }, []);

  const handleVerifyConceptCheck = useCallback(() => {
    if (isWatched) return;
    if (!watchGatePassed) {
      dispatch({
        type: 'SET_CHECK_FEEDBACK',
        message:
          'Finish all 5 Interactive Reel steps or watch ≥90% of the Full Video first to unlock XP.',
      });
      return;
    }
    if (state.selectedCheckOption === null) {
      dispatch({ type: 'SET_CHECK_FEEDBACK', message: 'Select an option to verify understanding.' });
      return;
    }
    if (state.selectedCheckOption !== activeConceptCheck.correctIndex) {
      dispatch({
        type: 'SET_CHECK_FEEDBACK',
        message: 'Not quite — review the active Key Point above and try again.',
      });
      return;
    }
    dispatch({ type: 'SET_CHECK_FEEDBACK', message: null });
    onVideoWatched(activeClip);
  }, [
    isWatched,
    watchGatePassed,
    state.selectedCheckOption,
    activeConceptCheck.correctIndex,
    activeClip,
    onVideoWatched,
  ]);

  return (
    <div id="video-lessons" className="space-y-6">
      {/* Header + Clean Format Switcher (Interactive Reel vs Full Video) */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
            Active-Recall Micro-Reels &amp; Synced Video Walkthroughs
          </p>
          <h3 className="text-3xl md:text-4xl text-[#0F2753] leading-none">
            Predict in 5 steps — or watch in English / Hindi.
          </h3>
          <p className="text-sm text-[#394D73] max-w-2xl">
            Unlike the 3D Lab sandbox, the <strong>Interactive Reel</strong> is a 20-second
            predict-before-reveal warm-up drill. Switch to <strong>Full Video</strong> for real-time
            synced English or Hindi YouTube lectures with{' '}
            <strong className="text-[#0F2753]">0.75x–2x</strong> playback speed.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Lesson format"
          className="inline-flex rounded-xl border border-[#0F2753] bg-[#EFECE0] p-1 gap-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={state.playerMode === 'reel'}
            data-testid="interactive-reel-mode-btn"
            onClick={() => dispatch({ type: 'SET_PLAYER_MODE', mode: 'reel' })}
            className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              state.playerMode === 'reel'
                ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                : 'text-[#0F2753] hover:bg-[#DFD9C4]'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span>Interactive Reel</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={state.playerMode === 'youtube'}
            data-testid="full-video-mode-btn"
            onClick={() => dispatch({ type: 'SET_PLAYER_MODE', mode: 'youtube' })}
            className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              state.playerMode === 'youtube'
                ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                : 'text-[#0F2753] hover:bg-[#DFD9C4]'
            }`}
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span>Full Video</span>
          </button>
        </div>
      </div>

      {/* Main Split Stage: Player + Lesson Playlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          ref={reelStageRef}
          className="lg:col-span-8 scroll-mt-20 rounded-2xl bg-[#0B1F4B] border border-[#2B4C8A] shadow-[0_18px_42px_rgba(3,9,26,0.45)] flex flex-col min-w-0 overflow-hidden"
        >
          {state.playerMode === 'reel' ? (
            <InteractiveReelPlayer
              clip={activeClip}
              activeBeatIndex={activeStepIndex}
              beatProgress={beatProgress}
              isAutoPlaying={state.reelAutoPlay}
              reelSpeed={reelSpeed}
              isMastered={isWatched}
              predictions={state.predictions}
              onSelectBeat={handleSelectBeat}
              onToggleAutoPlay={handleToggleAutoPlay}
              onChangeReelSpeed={setReelSpeed}
              onAnswerPrediction={handleAnswerPrediction}
              onOpenSimulation={onOpenSimulation}
            />
          ) : (
            <YouTubeVideoPlayer
              clip={activeClip}
              youtubeTrack={state.youtubeTrack}
              isMastered={isWatched}
              onChangeTrack={handleChangeYouTubeTrack}
              onWatchStatusChange={setYtStatus}
            />
          )}

          {/* Active Video / Reel Details, Interactive Key Points & Step 2 Concept Check */}
          <div className="p-5 sm:p-6 space-y-4 text-[#F3F1E2] border-t border-[#2B4C8A]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div
                  data-testid="active-video-meta"
                  className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]"
                >
                  <span>{activeClip.level}</span>
                  <span>·</span>
                  <span>{activeTrackInfo.channelLabel}</span>
                  <span>·</span>
                  <span className="tabular-nums">{displayedDuration}</span>
                  {state.playerMode === 'youtube' && (
                    <>
                      <span>·</span>
                      <span className="text-[#5BA4F5]">{ytStatus.playbackRate}x</span>
                    </>
                  )}
                </div>
                <h4
                  data-testid="active-video-title"
                  className="text-2xl sm:text-3xl leading-tight"
                >
                  {activeTrackInfo.title}
                </h4>
              </div>

              <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                {isWatched ? (
                  <span className="px-3 py-1 rounded-lg bg-[#143D28] border border-[#A8E27C] font-mono text-[11px] uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Lesson Mastered (+25 XP)
                  </span>
                ) : (
                  <span
                    data-testid="video-watch-progress"
                    className="font-mono text-[11px] text-[#5BA4F5] tabular-nums leading-relaxed sm:text-right"
                  >
                    {watchGatePassed
                      ? 'Ready (100%) — answer the 1-question check below for +25 XP'
                      : state.playerMode === 'reel'
                        ? `Reel progress: ${reelGate.verifiedBeats}/${reelGate.totalBeats} steps (${reelGate.pct}%)`
                        : ytStatusMatchesActive && ytStatus.isPlaying
                          ? `Verified: ${formatVideoTime(ytStatus.verifiedSeconds)} / ${formatVideoTime(ytStatus.requiredSeconds)} (${ytStatus.pct}%)`
                          : 'Watch ≥90% of Full Video or complete 5 Reel steps → +25 XP once'}
                  </span>
                )}

                {!isWatched && ((ytStatusMatchesActive && ytStatus.isPlaying) || state.playerMode === 'reel') && (
                  <div className="w-full sm:w-44 h-1.5 rounded-full bg-[#071535] border border-[#2B4C8A] overflow-hidden">
                    <div
                      className="h-full bg-[#A8E27C] transition-all duration-300"
                      style={{ width: `${watchProgressPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            {state.playerMode === 'youtube' && ytStatusMatchesActive && ytStatus.skipWarning && !isWatched && (
              <p
                role="status"
                className="rounded-xl text-xs font-mono text-[#FDE68A] bg-[#2D2310] border border-[#F59E0B]/60 px-3.5 py-2.5"
              >
                {ytStatus.skipWarning}
              </p>
            )}

            <p data-testid="active-video-summary" className="text-sm text-[#D7E2FA] leading-relaxed">
              {activeTrackInfo.summary}
            </p>

            {/* Interactive Key Points (clicking any card updates the Concept Check question below + jumps beat in Reel mode) */}
            <div className="border-t border-[#2B4C8A] pt-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#8DA2CB]">
                <span>
                  {state.playerMode === 'reel'
                    ? 'Interactive Key Points · Click Any Card to Jump Step & Switch Concept Check'
                    : `Key Takeaways from ${activeTrackInfo.channelLabel} · Click Any Card to Switch Concept Check`}
                </span>
                <span className="text-[#A8E27C]">
                  {state.playerMode === 'reel'
                    ? `Active: Key Point 0${state.activeKeyPointIndex + 1} · Step 0${activeStepIndex + 1}`
                    : `Active: Takeaway 0${state.activeKeyPointIndex + 1}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activeTrackInfo.takeaways.map((point, idx) => {
                  const keyPointIdx = (idx === 1 ? 1 : idx === 2 ? 2 : 0) as 0 | 1 | 2;
                  const targetBeat = getKeyPointTargetBeat(keyPointIdx);
                  const isActiveCard = state.activeKeyPointIndex === keyPointIdx;

                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={isActiveCard}
                      data-testid={`keypoint-jump-${idx}`}
                      onClick={() => {
                        if (state.playerMode === 'reel') {
                          handleSelectBeat(targetBeat, true);
                        }
                        dispatch({ type: 'SELECT_KEY_POINT', keyPointIndex: keyPointIdx });
                      }}
                      className={`text-left rounded-xl p-3 text-xs space-y-1.5 border transition-all cursor-pointer ${
                        isActiveCard
                          ? 'bg-[#122D66] border-[#A8E27C] shadow-[0_6px_18px_rgba(168,226,124,0.16)]'
                          : 'bg-[#071535] border-[#2B4C8A] hover:border-[#5BA4F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px] uppercase">
                        <span className={isActiveCard ? 'text-[#A8E27C] font-semibold' : 'text-[#5BA4F5]'}>
                          {state.playerMode === 'reel' ? `KEY POINT 0${idx + 1}` : `TAKEAWAY 0${idx + 1}`}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#8DA2CB]">
                          <PlayCircle className="w-3 h-3 text-[#A8E27C]" />
                          {state.playerMode === 'reel' ? `Step 0${targetBeat + 1}` : 'Check Q'}
                        </span>
                      </div>
                      <p className="text-[#D7E2FA] leading-relaxed">{point}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <LessonConceptCheck
              activeCheck={activeConceptCheck}
              isMastered={isWatched}
              watchGatePassed={watchGatePassed}
              watchProgressPct={watchProgressPct}
              selectedOption={state.selectedCheckOption}
              feedback={state.checkFeedback}
              onSelectOption={handleSelectCheckOption}
              onVerify={handleVerifyConceptCheck}
            />
          </div>
        </div>

        <LessonPlaylistSidebar
          clips={CONCEPT_VIDEO_CLIPS}
          activeClipId={activeClip.id}
          completedLessons={completedLessons}
          youtubeTrack={state.playerMode === 'youtube' ? state.youtubeTrack : 'en'}
          onSelectClip={handleSelectClip}
          onOpenSimulation={onOpenSimulation}
        />
      </div>
    </div>
  );
}
