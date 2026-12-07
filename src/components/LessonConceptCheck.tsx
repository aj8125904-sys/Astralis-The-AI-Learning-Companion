import React, { memo } from 'react';
import { CheckCircle2, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import type { KeyPointConceptCheck } from '../lib/interactiveReel';

interface LessonConceptCheckProps {
  /** Dynamic Concept Check question synced to the active Key Point / Reel Beat. */
  activeCheck: KeyPointConceptCheck;
  /** Whether the learner has already verified this lesson (+25 XP claimed once). */
  isMastered: boolean;
  /** Whether Step 1 (5 Reel steps or >=90% Full Video watch) has been completed. */
  watchGatePassed: boolean;
  /** Overall Step 1 verification progress percentage (0..100). */
  watchProgressPct: number;
  /** Currently selected radio option index. */
  selectedOption: number | null;
  /** Inline feedback displayed if an option is incorrect or gate is locked. */
  feedback: string | null;
  /** Selects an answer option. */
  onSelectOption: (index: number) => void;
  /** Submits the answer to claim one-time +25 XP. */
  onVerify: () => void;
}

/**
 * LessonConceptCheck
 *
 * Key-Point-synchronized Step 2 mastery verification card.
 * As the learner switches between Key Points (01, 02, 03) or Interactive Reel steps,
 * the active question & options dynamically update to test that exact Key Point.
 * Submitting for +25 XP remains gated behind Step 1 completion (anti-farming).
 */
export const LessonConceptCheck = memo(function LessonConceptCheck({
  activeCheck,
  isMastered,
  watchGatePassed,
  watchProgressPct,
  selectedOption,
  feedback,
  onSelectOption,
  onVerify,
}: LessonConceptCheckProps) {
  const canSubmitForXp = !isMastered && watchGatePassed;

  return (
    <div
      data-testid="video-concept-check"
      className={`rounded-xl border p-4 space-y-3 ${
        isMastered
          ? 'bg-[#09213B] border-[#A8E27C]/70'
          : watchGatePassed
            ? 'bg-[#0B2352] border-[#A8E27C]'
            : 'bg-[#071535] border-[#2B4C8A]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5 font-semibold">
          {isMastered ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : watchGatePassed ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Lock className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
          )}
          <span>
            {isMastered
              ? 'Lesson Verified · One-Time +25 XP Claimed'
              : watchGatePassed
                ? 'Concept Check Unlocked · Answer 1 Question (+25 XP Once)'
                : 'Step 2: Concept Check · Synced Live to Active Key Point'}
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="concept-check-keypoint-badge"
            className="px-2 py-0.5 rounded bg-[#0B1F4B] border border-[#365CA3] font-mono text-[10px] uppercase text-[#5BA4F5] inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3 text-[#A8E27C]" />
            {activeCheck.keyPointLabel}
          </span>
          <span className="font-mono text-[10px] uppercase text-[#8DA2CB] tabular-nums">
            {isMastered ? 'Review anytime · +0 XP' : `Progress: ${watchProgressPct}%`}
          </span>
        </div>
      </div>

      {/* Live Key-Point-Linked Question (always updates immediately when Key Point / Beat changes) */}
      <div className="space-y-3">
        <p
          data-testid="concept-check-question"
          className="text-sm font-semibold text-[#F3F1E2] leading-snug"
        >
          {activeCheck.question}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {activeCheck.options.map((opt, idx) => {
            const selected = selectedOption === idx;
            const showMasteredPracticeResult =
              isMastered && selected && idx === activeCheck.correctIndex;
            return (
              <button
                key={`${activeCheck.keyPointIndex}-${idx}`}
                type="button"
                data-testid={`video-check-opt-${idx}`}
                onClick={() => onSelectOption(idx)}
                className={`text-left px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  showMasteredPracticeResult
                    ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C] font-semibold'
                    : selected
                      ? 'bg-[#1D4894] border-[#A8E27C] text-[#F3F1E2] font-semibold'
                      : 'bg-[#071535] border-[#2B4C8A] text-[#D7E2FA] hover:border-[#5BA4F5]'
                }`}
              >
                <span className="font-mono text-[#A8E27C] mr-1.5">
                  {String.fromCharCode(65 + idx)}.
                </span>
                {opt}
              </button>
            );
          })}
        </div>

        {feedback && (
          <p role="alert" className="text-xs font-mono text-[#FCA5A5]">
            {feedback}
          </p>
        )}

        {isMastered ? (
          <p className="text-xs text-[#A7B6D6] leading-relaxed">
            {selectedOption === activeCheck.correctIndex
              ? 'Spot on! You already claimed +25 XP for this lesson — click another Key Point above to practice its question.'
              : selectedOption !== null
                ? 'Not quite — try another option or review the highlighted Key Point above.'
                : 'Practice mode (+0 XP): switch between Key Points 01–03 above to test every takeaway.'}
          </p>
        ) : canSubmitForXp ? (
          <button
            type="button"
            data-testid="video-verify-claim-btn"
            onClick={onVerify}
            className="yuga-btn-lime px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Verify Understanding &amp; Claim +25 XP
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-[#A7B6D6] leading-relaxed">
              Study all 5 steps of the <strong className="text-[#F3F1E2]">Interactive Reel</strong>{' '}
              (or watch ≥90% of the <strong className="text-[#F3F1E2]">Full Video</strong>) to
              unlock XP submission. Switch Key Points 01–03 above to preview each related question.
            </p>
            <button
              type="button"
              data-testid="video-verify-claim-btn"
              onClick={onVerify}
              className="px-3.5 py-2 rounded-lg bg-[#0B1F4B] border border-[#2B4C8A] text-[#8DA2CB] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer hover:border-[#5BA4F5]"
            >
              <Lock className="w-3 h-3 text-[#5BA4F5]" />
              <span>Unlock Claim ({watchProgressPct}%)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
