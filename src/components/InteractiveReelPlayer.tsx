import React, { memo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { ConceptVideoClip } from '../data/curriculum';
import {
  buildReelVisualSnapshot,
  computeClipPredictionStats,
  getReelBeatCaption,
  getReelBeatPrediction,
  type ReelBeatProgressItem,
} from '../lib/interactiveReel';
import { InteractiveReelDiagram } from './InteractiveReelDiagram';

export type ReelPlaybackSpeed = 1 | 1.5 | 2;
const REEL_SPEED_OPTIONS: readonly ReelPlaybackSpeed[] = [1, 1.5, 2];

interface InteractiveReelPlayerProps {
  /** Active curriculum lesson clip. */
  clip: ConceptVideoClip;
  /** Currently active beat index (0..4). */
  activeBeatIndex: number;
  /** Normalized progress metadata for all 5 beats. */
  beatProgress: readonly ReelBeatProgressItem[];
  /** Whether Auto-Play is currently active. */
  isAutoPlaying: boolean;
  /** Current Interactive Reel Auto-Play speed multiplier (`1x`, `1.5x`, or `2x`). */
  reelSpeed: ReelPlaybackSpeed;
  /** Whether the learner has already verified this lesson (+25 XP claimed). */
  isMastered: boolean;
  /** Map of learner responses to inline Predict-Before-Reveal micro-challenges. */
  predictions: Readonly<Record<string, number>>;
  /** Jump directly to a specific beat index (clicking a progress segment or Prev/Next). */
  onSelectBeat: (beatIndex: number, stopAutoPlay?: boolean) => void;
  /** Toggle Auto-Play / Pause / Replay. */
  onToggleAutoPlay: () => void;
  /** Change Interactive Reel Auto-Play pace (`1x`, `1.5x`, `2x`). */
  onChangeReelSpeed: (speed: ReelPlaybackSpeed) => void;
  /** Records an inline 1-tap active-recall prediction response on the current beat. */
  onAnswerPrediction: (challengeId: string, optionIndex: 0 | 1) => void;
  /** Bridges directly into the 3D Binary Search Lab to experiment with the concept live. */
  onOpenSimulation: () => void;
}

/**
 * InteractiveReelPlayer
 *
 * Active-Recall "Predict-Before-Reveal" 5-beat visual micro-drill stage.
 * Distinct from the 3D Lab (free-form spatial sandbox) and Full Video (passive YouTube lecture):
 * - Delivers rapid 20-second conceptual intuition with clip-specific diagrams (`InteractiveReelDiagram`)
 * - Embeds 1-tap **Predict-Before-Reveal micro-challenges** on key beats (Beats 2 & 4) with
 *   instant explanation feedback and a live `Active Recall: X/2` counter
 * - Bridges straight into the 3D Binary Search Lab so learners move from intuition -> live experimentation
 */
export const InteractiveReelPlayer = memo(function InteractiveReelPlayer({
  clip,
  activeBeatIndex,
  beatProgress,
  isAutoPlaying,
  reelSpeed,
  isMastered,
  predictions,
  onSelectBeat,
  onToggleAutoPlay,
  onChangeReelSpeed,
  onAnswerPrediction,
  onOpenSimulation,
}: InteractiveReelPlayerProps) {
  const totalBeats = clip.captions.length;
  const activeBeat = beatProgress[activeBeatIndex] || beatProgress[0];
  const visualSnapshot = buildReelVisualSnapshot(clip.id, activeBeatIndex);
  const beatCaption = getReelBeatCaption(clip, activeBeatIndex);
  const beatPrediction = getReelBeatPrediction(clip.id, activeBeatIndex);
  const predictionStats = computeClipPredictionStats(clip.id, predictions);
  const isAtFinalCompletedBeat = activeBeatIndex >= totalBeats - 1 && activeBeat?.verified;

  const chosenPrediction =
    beatPrediction && typeof predictions[beatPrediction.id] === 'number'
      ? predictions[beatPrediction.id]
      : null;

  return (
    <div
      data-testid="interactive-reel-stage"
      tabIndex={0}
      aria-label={`Interactive Reel for ${clip.title}`}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onSelectBeat(activeBeatIndex + 1, true);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onSelectBeat(activeBeatIndex - 1, true);
        } else if (e.key === ' ') {
          e.preventDefault();
          onToggleAutoPlay();
        }
      }}
      className="relative bg-gradient-to-br from-[#071535] via-[#0B1F4B] to-[#112A60] p-5 sm:p-6 flex flex-col justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A8E27C]"
    >
      {/* Top 5-Segment Clickable Progress Bar */}
      <div className="space-y-3">
        <div
          className="grid grid-cols-5 gap-1.5"
          role="group"
          aria-label="Interactive reel visual steps"
        >
          {beatProgress.map((item) => {
            const isCurrent = item.index === activeBeatIndex;
            const hasPrediction = Boolean(getReelBeatPrediction(clip.id, item.index));
            return (
              <button
                key={item.index}
                type="button"
                aria-label={`Step ${item.index + 1} of ${totalBeats}${hasPrediction ? ' (includes active-recall prediction)' : ''}`}
                onClick={() => onSelectBeat(item.index, true)}
                className="group py-1 cursor-pointer focus:outline-none"
              >
                <div
                  className={`h-2 rounded-full overflow-hidden border transition-colors ${
                    isCurrent
                      ? 'border-[#A8E27C] bg-[#071535]'
                      : 'border-[#2B4C8A] bg-[#071535] group-hover:border-[#5BA4F5]'
                  }`}
                >
                  <div
                    className={`h-full transition-all duration-300 ${
                      item.verified ? 'bg-[#A8E27C]' : 'bg-[#5BA4F5]'
                    }`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Beat Status Strip + Live Active-Recall Prediction Score */}
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-[#A8E27C] uppercase tracking-wider">
            <span>
              Active-Recall Reel · Step 0{activeBeatIndex + 1} / 0{totalBeats}
            </span>
            {predictionStats.total > 0 && (
              <span
                data-testid="reel-prediction-score"
                className="px-2 py-0.5 rounded-md bg-[#071535] border border-[#365CA3] text-[10px] text-[#5BA4F5] inline-flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3 text-[#A8E27C]" />
                <span>
                  Predictions: {predictionStats.correct}/{predictionStats.total}
                </span>
              </span>
            )}
          </div>

          <span
            data-testid="reel-beat-status"
            className={`px-2.5 py-0.5 rounded-lg border text-[10px] tabular-nums inline-flex items-center gap-1 ${
              activeBeat?.verified
                ? 'bg-[#143D28] border-[#A8E27C]/70 text-[#A8E27C]'
                : 'bg-[#071535] border-[#2B4C8A] text-[#5BA4F5]'
            }`}
          >
            {activeBeat?.verified ? (
              <>
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>{isMastered ? 'Mastered' : 'Step Verified'}</span>
              </>
            ) : (
              <span>Reading · {activeBeat?.remainingSeconds ?? 0}s left</span>
            )}
          </span>
        </div>
      </div>

      {/* Main Beat Narrative + Clip-Specific Visual Diagram */}
      <div className="space-y-4">
        <p
          data-testid="reel-beat-caption"
          className="text-lg sm:text-xl font-medium text-[#F3F1E2] leading-snug"
        >
          {beatCaption}
        </p>

        <InteractiveReelDiagram snapshot={visualSnapshot} />

        {/* Innovative Inline Predict-Before-Reveal Active-Recall Micro-Challenge (Beats 2 & 4) */}
        {beatPrediction && (
          <div
            data-testid="reel-prediction-card"
            className="rounded-xl bg-[#071535]/95 border border-[#5BA4F5]/70 p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#A8E27C] font-semibold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Predict Before Next Step (Active Recall)
              </span>
              {chosenPrediction !== null && (
                <span
                  className={`font-mono text-[10px] uppercase font-semibold inline-flex items-center gap-1 ${
                    chosenPrediction === beatPrediction.correctIndex
                      ? 'text-[#A8E27C]'
                      : 'text-[#FCA5A5]'
                  }`}
                >
                  {chosenPrediction === beatPrediction.correctIndex ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Spot On!</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Review Insight</span>
                    </>
                  )}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm font-medium text-[#F3F1E2]">
              {beatPrediction.prompt}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {beatPrediction.options.map((opt, idx) => {
                const optionIdx = idx as 0 | 1;
                const isSelected = chosenPrediction === optionIdx;
                const isRight = optionIdx === beatPrediction.correctIndex;
                let style =
                  'bg-[#0B1F4B] border-[#2B4C8A] text-[#D7E2FA] hover:border-[#A8E27C]';
                if (chosenPrediction !== null) {
                  if (isRight) {
                    style = 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C] font-semibold';
                  } else if (isSelected) {
                    style = 'bg-[#3B1221] border-[#F87171] text-[#FECACA]';
                  } else {
                    style = 'bg-[#071535] border-[#1F3A73] text-[#7D95C4] opacity-70';
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`reel-prediction-opt-${idx}`}
                    onClick={() => onAnswerPrediction(beatPrediction.id, optionIdx)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${style}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {chosenPrediction !== null && (
              <p className="text-[11px] text-[#D7E2FA] leading-relaxed border-t border-[#1F3A73] pt-2">
                <strong className="font-mono uppercase text-[#A8E27C] mr-1">Why:</strong>
                {beatPrediction.explanation}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer Playback Controls + Direct 3D Lab Bridge */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B4C8A]/70">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="reel-autoplay-btn"
            onClick={onToggleAutoPlay}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isAutoPlaying
                ? 'bg-[#143D28] border border-[#A8E27C] text-[#A8E27C] font-semibold'
                : 'bg-[#A8E27C] hover:bg-[#BCEB97] text-[#0B1F4B] font-semibold'
            }`}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 shrink-0" />
                <span>Pause</span>
              </>
            ) : isAtFinalCompletedBeat ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Replay Reel</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 shrink-0" />
                <span>Auto-Play</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Interactive reel playback speed"
            data-testid="reel-speed-controls"
            className="inline-flex items-center gap-0.5 rounded-xl bg-[#071535] border border-[#2B4C8A] p-0.5"
          >
            <span className="px-1.5 font-mono text-[10px] uppercase text-[#8DA2CB] inline-flex items-center gap-1">
              <Gauge className="w-3 h-3 text-[#5BA4F5]" />
              Pace
            </span>
            {REEL_SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                aria-pressed={reelSpeed === spd}
                data-testid={`reel-speed-${spd}`}
                onClick={() => onChangeReelSpeed(spd)}
                className={`px-2 py-1 rounded-lg font-mono text-[10px] tabular-nums cursor-pointer transition-colors ${
                  reelSpeed === spd
                    ? 'bg-[#A8E27C] text-[#0B1F4B] font-bold'
                    : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenSimulation}
            className="px-3 py-2 rounded-xl bg-[#071535] hover:bg-[#143370] border border-[#365CA3] hover:border-[#A8E27C] text-[#D7E2FA] hover:text-[#A8E27C] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>Test in 3D Lab</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activeBeatIndex <= 0}
            onClick={() => onSelectBeat(activeBeatIndex - 1, true)}
            className="px-3 py-2 rounded-xl bg-[#071535] hover:bg-[#112A60] border border-[#2B4C8A] text-[#F3F1E2] font-mono text-xs uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            data-testid="reel-next-btn"
            disabled={activeBeatIndex >= totalBeats - 1}
            onClick={() => onSelectBeat(activeBeatIndex + 1, true)}
            className="px-3.5 py-2 rounded-xl bg-[#112A60] hover:bg-[#1B3C82] border border-[#5BA4F5] text-[#F3F1E2] font-mono text-xs uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
          >
            <span>Next Step</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
});
