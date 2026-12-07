import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  RotateCw,
  Video,
} from 'lucide-react';
import {
  CONCEPT_ALGORITHM_STEPS,
  CONCEPT_CARD_POINTS,
  FLASHCARDS,
  SPATIAL_PILLARS,
  STRUCTURED_LEARNING_PATH,
  type ConceptVideoClip,
} from '../data/curriculum';
import type { TopicMasteryMap } from '../lib/identity';
import { VideoClipsPanel } from './VideoClipsPanel';

export type LearnSubTab = 'videos' | 'concept' | 'path';

interface ConceptAndFlashcardsSectionProps {
  topicMastery: TopicMasteryMap;
  reviewedFlashcards: string[];
  completedLessons: string[];
  initialSubTab?: LearnSubTab;
  onFlashcardReviewed: (cardId: string) => void;
  onVideoWatched: (clip: ConceptVideoClip) => void;
  onJumpToTopicInTutor: (prompt: string) => void;
  onSwitchMainTab: (tab: 'simulation' | 'quizzes' | 'tutor') => void;
}

const CURRICULUM_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;

interface StepVisualState {
  low: number;
  high: number;
  mid: number | null;
  foundIndex: number | null;
  caption: string;
  formula: string;
}

const STEP_3D_STATES: readonly StepVisualState[] = [
  {
    low: 0,
    high: 8,
    mid: null,
    foundIndex: null,
    caption: 'Pointers placed at full sorted span [0..8] searching for target 31.',
    formula: 'low = 0, high = n - 1 = 8',
  },
  {
    low: 0,
    high: 8,
    mid: 4,
    foundIndex: null,
    caption: 'Jump directly to center pillar index 4 (value 23) in O(1) access.',
    formula: 'mid = floor((0 + 8) / 2) = 4 -> A[4] = 23',
  },
  {
    low: 5,
    high: 8,
    mid: 6,
    foundIndex: null,
    caption: 'Since 23 < 31, sink indices 0..4 completely and elevate right half [5..8].',
    formula: 'low = mid + 1 = 5 -> next mid = 6 (A[6] = 38)',
  },
  {
    low: 5,
    high: 5,
    mid: 5,
    foundIndex: null,
    caption: '38 > 31 drops indices 6..8. Loop continues because low <= high (5 <= 5).',
    formula: 'high = mid - 1 = 5 -> while (low <= high)',
  },
  {
    low: 5,
    high: 5,
    mid: 5,
    foundIndex: 5,
    caption: 'Array[5] == 31! Target locked in 3 inspections (or returns -1 if low > high).',
    formula: 'Found at index 5 in O(log n) · 3 checks',
  },
];

export function ConceptAndFlashcardsSection({
  topicMastery,
  reviewedFlashcards,
  completedLessons,
  initialSubTab = 'videos',
  onFlashcardReviewed,
  onVideoWatched,
  onJumpToTopicInTutor,
  onSwitchMainTab,
}: ConceptAndFlashcardsSectionProps) {
  const [subTab, setSubTab] = useState<LearnSubTab>(initialSubTab);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0 });
  const [activeStepIdx, setActiveStepIdx] = useState<number | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const currentCard = FLASHCARDS[cardIndex];
  const isReviewed = reviewedFlashcards.includes(currentCard.id);
  const validReviewedCount = FLASHCARDS.filter((c) => reviewedFlashcards.includes(c.id)).length;
  const isNeutral3DStage = activeStepIdx === null;
  const activeVisual =
    activeStepIdx !== null
      ? STEP_3D_STATES[activeStepIdx] || STEP_3D_STATES[0]
      : {
          low: -1,
          high: -1,
          mid: null as number | null,
          foundIndex: null as number | null,
          caption:
            'All 9 sorted pillars in neutral formation — click any step (01–05) below to project its 3D array state. Click the active step again to reset.',
          formula: 'Neutral · Click Step 01–05 (click again to reset)',
        };

  const handleFlip = () => {
    const nextFlipped = !flipped;
    setFlipped(nextFlipped);
    if (nextFlipped) {
      onFlashcardReviewed(currentCard.id);
    }
  };

  const handleCardPointerMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setCardTilt({
      rx: Number((-relY * 8).toFixed(2)),
      ry: Number((relX * 10).toFixed(2)),
    });
  };

  const resetCardTilt = () => setCardTilt({ rx: 0, ry: 0 });

  const goCard = (nextIndex: number) => {
    setCardIndex(Math.max(0, Math.min(FLASHCARDS.length - 1, nextIndex)));
    setFlipped(false);
    resetCardTilt();
  };

  return (
    <section id="concept-card" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#F5F3E7]/96 text-[#0F2753] border border-[#CFC7AD] shadow-[0_26px_64px_rgba(3,9,26,0.62)] p-5 sm:p-8 space-y-8">
          {/* Crisp Sub-Tab Switcher eliminating vertical page fatigue */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#CFC7AD] pb-5">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
                Structured Learn Hub
              </p>
              <p className="text-sm text-[#394D73] mt-0.5">
                Switch seamlessly between Interactive Concept Reels &amp; Videos, 3D Flashcards, and
                the 5-module CS path.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Learning hub sections"
              className="inline-flex flex-wrap lg:flex-nowrap shrink-0 rounded-xl border border-[#0F2753] bg-[#EFECE0] p-1 gap-1 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'videos'}
                onClick={() => setSubTab('videos')}
                className={`px-3.5 py-2 rounded-lg font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  subTab === 'videos'
                    ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                    : 'text-[#0F2753] hover:bg-[#DFD9C4]'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Reels &amp; Videos</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'concept'}
                onClick={() => setSubTab('concept')}
                className={`px-3.5 py-2 rounded-lg font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  subTab === 'concept'
                    ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                    : 'text-[#0F2753] hover:bg-[#DFD9C4]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>3D Concept &amp; Flashcards</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'path'}
                onClick={() => setSubTab('path')}
                className={`px-3.5 py-2 rounded-lg font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  subTab === 'path'
                    ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                    : 'text-[#0F2753] hover:bg-[#DFD9C4]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>CS Learning Path</span>
              </button>
            </div>
          </div>

          {/* SUB-TAB 1: IN-APP VIDEO PRIMERS */}
          {subTab === 'videos' && (
            <div className="kshitij-fade-slide">
              <VideoClipsPanel
                completedLessons={completedLessons}
                onVideoWatched={onVideoWatched}
                onOpenSimulation={() => onSwitchMainTab('simulation')}
              />
            </div>
          )}

          {/* SUB-TAB 2: 3D FLASHCARD DECK + 3D INTERACTIVE CONCEPT CARD */}
          {subTab === 'concept' && (
            <div className="space-y-10 kshitij-fade-slide">
              {/* 3D PERSPECTIVE FLASHCARD DECK */}
              <div id="flashcards" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-3.5">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    3D Active Recall Deck · {FLASHCARDS.length} Cards
                  </p>
                  <h2 className="text-4xl md:text-5xl text-[#0F2753] leading-none">
                    Flip the 3D core rules deck
                  </h2>
                  <p className="text-sm text-[#394D73] leading-relaxed">
                    Hover to tilt in 3D space and flip every card to master invariants, overflow
                    safety, and Binary vs Linear trade-offs. Reviewing all {FLASHCARDS.length} cards
                    unlocks the <strong>3D Recall Master</strong> badge.
                  </p>

                  {/* Deck Progress Matrix */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between font-mono text-xs text-[#0F2753] font-semibold tabular-nums">
                      <span>
                        {validReviewedCount} of {FLASHCARDS.length} checkpoints reviewed
                      </span>
                      <span className="text-[#246BCE]">
                        {Math.round((validReviewedCount / FLASHCARDS.length) * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {FLASHCARDS.map((card, idx) => {
                        const done = reviewedFlashcards.includes(card.id);
                        const isCurrent = idx === cardIndex;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => goCard(idx)}
                            aria-label={`Jump to flashcard ${idx + 1}: ${card.tag}`}
                            className={`h-7 font-mono text-[11px] font-semibold border transition-all cursor-pointer ${
                              isCurrent
                                ? 'bg-[#0F2753] text-[#A8E27C] border-[#0F2753] -translate-y-0.5'
                                : done
                                  ? 'bg-[#A8E27C] text-[#0F2753] border-[#6AB73D]'
                                  : 'bg-[#EFECE0] text-[#394D73] border-[#CFC7AD] hover:border-[#246BCE]'
                            }`}
                          >
                            0{idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right: True 3D Flipping Card with Stacked Deck Depth */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="relative astralis-perspective pt-2 pb-4 px-1">
                    {/* Stacked 3D background deck cards */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-6 top-6 bottom-0 rounded-2xl bg-[#163675] border border-[#2B4C8A] opacity-55 pointer-events-none"
                      style={{ transform: 'translateY(8px) scale(0.95)' }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-3 top-4 bottom-2 rounded-2xl bg-[#10295E] border border-[#3B64B3] opacity-80 pointer-events-none"
                      style={{ transform: 'translateY(4px) scale(0.975)' }}
                    />

                    {/* Interactive 3D Card Button */}
                    <button
                      type="button"
                      onClick={handleFlip}
                      onMouseMove={handleCardPointerMove}
                      onMouseLeave={resetCardTilt}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowRight' && cardIndex < FLASHCARDS.length - 1) {
                          e.preventDefault();
                          goCard(cardIndex + 1);
                        } else if (e.key === 'ArrowLeft' && cardIndex > 0) {
                          e.preventDefault();
                          goCard(cardIndex - 1);
                        }
                      }}
                      aria-pressed={flipped}
                      aria-label={`Flashcard ${cardIndex + 1} of ${FLASHCARDS.length}: ${currentCard.question}. Click or press Enter to flip. Use left and right arrow keys to navigate.`}
                      className="relative w-full min-h-[340px] sm:min-h-[290px] text-left cursor-pointer focus:outline-none group"
                    >
                      <div
                        className="astralis-card-flip-inner relative w-full min-h-[340px] sm:min-h-[290px]"
                        style={{
                          transform: `rotateX(${cardTilt.rx}deg) rotateY(${
                            (flipped ? 180 : 0) + cardTilt.ry
                          }deg)`,
                        }}
                      >
                        {/* FRONT FACE (Question) */}
                        <div className="astralis-backface-hidden absolute inset-0 rounded-2xl bg-gradient-to-br from-[#122D68] via-[#0B1F4B] to-[#071535] text-[#F3F1E2] border-2 border-[#3C68BA] p-6 sm:p-7 flex flex-col justify-between shadow-[0_22px_42px_rgba(6,16,42,0.52),inset_0_1px_0_rgba(255,255,255,0.2)]">
                          <div className="flex items-center justify-between font-mono text-xs gap-2">
                            <span className="text-[#A8E27C] uppercase tracking-wider font-semibold">
                              Card 0{cardIndex + 1} / 0{FLASHCARDS.length} · {currentCard.tag}
                            </span>
                            <span className="text-[#A7B6D6] uppercase inline-flex items-center gap-1.5">
                              {isReviewed ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#A8E27C]" />
                                  <span className="text-[#A8E27C]">XP Claimed (Once)</span>
                                </>
                              ) : (
                                <span>3D Front · +15 XP Once</span>
                              )}
                            </span>
                          </div>

                          <div className="my-4 space-y-3">
                            <h3 className="text-xl sm:text-3xl md:text-4xl text-[#F3F1E2] leading-tight">
                              {currentCard.question}
                            </h3>
                            <div className="inline-block bg-[#071535]/90 border border-[#2B4C8A] px-3 py-1 font-mono text-xs text-[#5BA4F5]">
                              Invariant cue: {currentCard.formula}
                            </div>
                          </div>

                          <div className="flex items-center justify-between font-mono text-xs text-[#A7B6D6] border-t border-[#244482] pt-3">
                            <span>Click card or press Enter to rotate 180°</span>
                            <span className="inline-flex items-center gap-1 text-[#A8E27C]">
                              <RotateCw className="w-3.5 h-3.5" />
                              Flip 3D
                            </span>
                          </div>
                        </div>

                        {/* BACK FACE (Answer) */}
                        <div
                          className="astralis-backface-hidden absolute inset-0 rounded-2xl bg-gradient-to-br from-[#0F2F5E] via-[#0A2348] to-[#071836] text-[#F3F1E2] border-2 border-[#A8E27C] p-6 sm:p-7 flex flex-col justify-between shadow-[0_22px_42px_rgba(6,16,42,0.58),inset_0_1px_0_rgba(168,226,124,0.3)]"
                          style={{ transform: 'rotateY(180deg)' }}
                        >
                          <div className="flex items-center justify-between font-mono text-xs gap-2">
                            <span className="text-[#A8E27C] uppercase tracking-wider font-semibold">
                              Concept Answer · {currentCard.tag}
                            </span>
                            <span className="text-[#A8E27C] uppercase inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mastered · +15 XP Claimed
                            </span>
                          </div>

                          <div className="my-4 space-y-3">
                            <p className="text-base sm:text-lg text-[#F3F1E2] leading-relaxed">
                              {currentCard.answer}
                            </p>
                            <code className="inline-block bg-[#061330] border border-[#A8E27C]/50 px-3 py-1.5 font-mono text-xs text-[#A8E27C]">
                              {currentCard.formula}
                            </code>
                          </div>

                          <div className="flex items-center justify-between font-mono text-xs text-[#A7B6D6] border-t border-[#244482] pt-3">
                            <span>Click to rotate back to question</span>
                            <RotateCw className="w-4 h-4 text-[#A8E27C]" />
                          </div>
                        </div>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={cardIndex === 0}
                        onClick={() => goCard(cardIndex - 1)}
                        className="px-4 py-2 bg-[#EFECE0] border border-[#0F2753] text-[#0F2753] font-mono text-xs uppercase tracking-wider disabled:opacity-40 hover:bg-[#DFD9C4] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={cardIndex === FLASHCARDS.length - 1}
                        onClick={() => goCard(cardIndex + 1)}
                        className="px-4 py-2 bg-[#EFECE0] border border-[#0F2753] text-[#0F2753] font-mono text-xs uppercase tracking-wider disabled:opacity-40 hover:bg-[#DFD9C4] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        Next
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleFlip}
                      className="yuga-btn-lime px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      {flipped ? 'Show Question' : 'Flip 3D Card'}
                    </button>
                  </div>
                </div>
              </div>

              {/* INTERACTIVE 3D SPATIAL CONCEPT CARD */}
              <div className="border-t border-[#CFC7AD] pt-8 space-y-6">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE] inline-flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5" />
                      Interactive 3D Binary Search Concept Stage
                    </p>
                    <h3 className="text-3xl md:text-4xl text-[#0F2753] mt-1">
                      See how each rule transforms the 3D array
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#246BCE] font-semibold">
                    Time: O(log n) · Space: O(1) Iterative
                  </span>
                </div>

                {/* Live Isometric 3D Halving Stage */}
                <div className="rounded-2xl bg-[#071535] yuga-starfield border-2 border-[#0F2753] p-5 sm:p-7 text-[#F3F1E2] shadow-[0_20px_48px_rgba(6,16,42,0.45)] space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p
                        data-testid="concept-3d-stage-status"
                        className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]"
                      >
                        {isNeutral3DStage
                          ? 'NEUTRAL 3D STAGE · CLICK ANY STEP (01–05) TO PROJECT'
                          : `STEP 0${activeStepIdx + 1} OF 05 · LIVE 3D ARRAY PROJECTION`}
                      </p>
                      <p className="text-sm sm:text-base text-[#E6EEFF]">{activeVisual.caption}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="bg-[#0B1F4B] border border-[#2B4C8A] px-3 py-1.5 font-mono text-xs text-[#A8E27C]">
                        {activeVisual.formula}
                      </code>
                      {!isNeutral3DStage && (
                        <button
                          type="button"
                          data-testid="concept-3d-reset-btn"
                          onClick={() => setActiveStepIdx(null)}
                          className="px-3 py-1.5 rounded-lg bg-[#14306B] border border-[#5BA4F5] text-[#F3F1E2] hover:border-[#A8E27C] hover:text-[#A8E27C] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3D Extruded Pillar Array */}
                  <div className="astralis-3d-cube-stage py-4">
                    <div className="astralis-3d-board grid grid-cols-9 gap-1 sm:gap-3 items-end">
                      {CURRICULUM_ARRAY.map((val, idx) => {
                        const inRange = isNeutral3DStage
                          ? true
                          : idx >= activeVisual.low && idx <= activeVisual.high;
                        const isMid = !isNeutral3DStage && activeVisual.mid === idx;
                        const isFound = !isNeutral3DStage && activeVisual.foundIndex === idx;
                        const isLow = !isNeutral3DStage && activeVisual.low === idx;
                        const isHigh = !isNeutral3DStage && activeVisual.high === idx;

                        const pillarHeight = isNeutral3DStage
                          ? 68
                          : isFound
                            ? 112
                            : isMid
                              ? 98
                              : inRange
                                ? 72 + (idx % 3) * 6
                                : 34;

                        return (
                          <div key={val} className="flex flex-col items-center gap-1.5 min-w-0">
                            {/* Pointer Badge */}
                            <div className="h-5 flex items-center justify-center font-mono text-[10px] font-bold uppercase tracking-wider">
                              {isFound ? (
                                <span className="text-[#A8E27C]">MATCH</span>
                              ) : isMid ? (
                                <span className="text-[#A8E27C]">MID</span>
                              ) : isLow && isHigh ? (
                                <span className="text-[#5BA4F5]">L=H</span>
                              ) : isLow ? (
                                <span className="text-[#5BA4F5]">LOW</span>
                              ) : isHigh ? (
                                <span className="text-[#5BA4F5]">HIGH</span>
                              ) : (
                                <span className="text-transparent">.</span>
                              )}
                            </div>

                            {/* 3D Extruded Block */}
                            <div
                              className="w-full relative transition-all duration-500 flex flex-col justify-between items-center rounded-t-md border"
                              style={{
                                height: `${pillarHeight}px`,
                                background: isFound
                                  ? 'linear-gradient(180deg, #C7F5A2 0%, #89D457 100%)'
                                  : isMid
                                    ? 'linear-gradient(180deg, #A8E27C 0%, #6EB842 100%)'
                                    : inRange
                                      ? 'linear-gradient(180deg, #2758B5 0%, #13316E 100%)'
                                      : 'linear-gradient(180deg, #102047 0%, #091430 100%)',
                                borderColor: isFound || isMid
                                  ? '#F3F1E2'
                                  : inRange
                                    ? '#5BA4F5'
                                    : '#1C3061',
                                boxShadow: isFound
                                  ? '0 14px 28px rgba(168,226,124,0.45), 6px 6px 0 rgba(5,14,38,0.85)'
                                  : isMid
                                    ? '0 10px 22px rgba(168,226,124,0.3), 5px 5px 0 rgba(5,14,38,0.8)'
                                    : inRange
                                      ? '5px 5px 0 rgba(5,14,38,0.75)'
                                      : '2px 2px 0 rgba(5,14,38,0.5)',
                                opacity: inRange ? 1 : 0.42,
                                transform: isFound
                                  ? 'translateY(-10px)'
                                  : isMid
                                    ? 'translateY(-6px)'
                                    : 'translateY(0)',
                              }}
                            >
                              {/* Top glossy prism face */}
                              <div
                                className="w-full h-2 rounded-t-sm"
                                style={{
                                  background:
                                    isFound || isMid
                                      ? 'rgba(255,255,255,0.42)'
                                      : 'rgba(255,255,255,0.16)',
                                }}
                              />
                              <span
                                className={`font-mono text-[10px] sm:text-sm font-bold my-auto tabular-nums ${
                                  isFound || isMid ? 'text-[#0B1F4B]' : 'text-[#F3F1E2]'
                                }`}
                              >
                                {val}
                              </span>
                              <span
                                className={`font-mono text-[8px] sm:text-[9px] pb-1 ${
                                  isFound || isMid ? 'text-[#0B1F4B]/80' : 'text-[#89A5D9]'
                                }`}
                              >
                                [{idx}]
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive Step Prism Selector (click once to project, click active step again to reset) */}
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    {CONCEPT_ALGORITHM_STEPS.map((st, idx) => {
                      const active = idx === activeStepIdx;
                      return (
                        <button
                          key={st.num}
                          type="button"
                          data-testid={`concept-3d-step-${idx}`}
                          onClick={() => setActiveStepIdx((prev) => (prev === idx ? null : idx))}
                          aria-pressed={active}
                          className={`text-left p-3 border transition-all cursor-pointer space-y-1 ${
                            active
                              ? 'bg-[#153678] border-[#A8E27C] text-[#F3F1E2] -translate-y-1 shadow-[0_10px_22px_rgba(4,12,32,0.65)]'
                              : 'bg-[#0B1F4B] border-[#264685] text-[#B7C7E6] hover:border-[#5BA4F5]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-mono text-xs font-bold ${
                                active ? 'text-[#A8E27C]' : 'text-[#5BA4F5]'
                              }`}
                            >
                              STEP {st.num}
                            </span>
                            {active && (
                              <span className="font-mono text-[9px] uppercase text-[#A8E27C]">
                                Click to reset
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-snug">{st.text}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Source-of-Truth Invariant Tiles + Formula Ribbon */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 yuga-card-cream p-6 space-y-4">
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
                      Concept Card · Six Core Invariants
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {CONCEPT_CARD_POINTS.map((point, idx) => (
                        <div
                          key={idx}
                          className="bg-[#F5F3E7] border border-[#CFC7AD] p-3.5 shadow-[3px_3px_0px_rgba(15,39,83,0.12)] flex items-start gap-2.5"
                        >
                          <span className="font-mono text-xs font-bold text-[#246BCE] tabular-nums shrink-0">
                            0{idx + 1}
                          </span>
                          <p className="text-xs sm:text-sm text-[#1E3359] leading-relaxed">{point}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-[#0B1F4B] text-[#F3F1E2] border-2 border-[#0F2753] p-6 flex flex-col justify-between space-y-4 shadow-[6px_6px_0px_rgba(15,39,83,0.2)]">
                    <div className="space-y-2">
                      <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#A8E27C]">
                        Key Pointer Equations
                      </p>
                      <h4 className="font-yuga-display text-3xl text-[#F3F1E2]">
                        Three Equations to Remember
                      </h4>
                    </div>

                    <div className="space-y-2.5">
                      <div className="bg-[#071535] border border-[#2B4C8A] p-3">
                        <p className="font-mono text-[10px] text-[#A7B6D6] uppercase">
                          Overflow-Safe Middle Index
                        </p>
                        <code className="font-mono text-xs text-[#A8E27C]">
                          mid = low + floor((high - low) / 2)
                        </code>
                      </div>
                      <div className="bg-[#071535] border border-[#2B4C8A] p-3">
                        <p className="font-mono text-[10px] text-[#A7B6D6] uppercase">
                          Array[mid] &lt; target → Discard Left Half
                        </p>
                        <code className="font-mono text-xs text-[#A8E27C]">low = mid + 1</code>
                      </div>
                      <div className="bg-[#071535] border border-[#2B4C8A] p-3">
                        <p className="font-mono text-[10px] text-[#A7B6D6] uppercase">
                          Array[mid] &gt; target → Discard Right Half
                        </p>
                        <code className="font-mono text-xs text-[#A8E27C]">high = mid - 1</code>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSwitchMainTab('simulation')}
                      className="yuga-btn-lime w-full py-2.5 px-4 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>Test in Interactive 3D Lab</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 3: STRUCTURED 5-MODULE CS LEARNING PATH + 4 PILLARS */}
          {subTab === 'path' && (
            <div className="space-y-10 kshitij-fade-slide">
              <div className="space-y-5">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
                      First-Principles CS Curriculum
                    </p>
                    <h2 className="text-4xl md:text-5xl text-[#0F2753] leading-[0.95]">
                      From Linear Scans to{' '}
                      <span className="text-[#246BCE]">Logarithmic Mastery.</span>
                    </h2>
                  </div>
                  <p className="text-sm text-[#394D73] max-w-md">
                    Five structured modules spanning Linear Search, Binary Search, Asymptotic
                    Complexity, Divide &amp; Conquer, and Balanced Trees.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  {STRUCTURED_LEARNING_PATH.map((node) => {
                    const mastery = topicMastery[node.topicKey] || 0;
                    return (
                      <div
                        key={node.id}
                        className="yuga-card-cream p-5 flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
                            <span className="text-[#246BCE] font-semibold">
                              {node.moduleNumber}
                            </span>
                            <span className="tabular-nums text-[#0F2753] font-semibold">
                              {mastery}%
                            </span>
                          </div>
                          <h3 className="text-2xl text-[#0F2753] leading-tight">{node.title}</h3>
                          <p className="text-xs text-[#394D73] leading-relaxed">{node.subtitle}</p>
                          <p className="font-mono text-[11px] text-[#52658B]">
                            {node.concepts.join(' · ')}
                          </p>
                        </div>

                        <div className="space-y-3 pt-2">
                          <div className="h-2 bg-[#DFD9C4] border border-[#CFC7AD]">
                            <div
                              className="h-full bg-[#246BCE] transition-all duration-300"
                              style={{ width: `${Math.min(100, mastery)}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (node.recommendedAction === 'simulation') {
                                onSwitchMainTab('simulation');
                              } else if (node.recommendedAction === 'quizzes') {
                                onSwitchMainTab('quizzes');
                              } else {
                                onJumpToTopicInTutor(
                                  `Teach me ${node.title}: ${node.concepts.join(', ')} with clear intuition and a concrete dry-run example.`
                                );
                              }
                            }}
                            className="w-full py-2 px-3 bg-[#0F2753] hover:bg-[#1A3B7C] text-[#F5F3E7] font-mono text-[11px] uppercase tracking-wider inline-flex items-center justify-between cursor-pointer transition-colors"
                          >
                            <span>
                              {node.recommendedAction === 'simulation'
                                ? 'Open 3D Lab'
                                : node.recommendedAction === 'quizzes'
                                  ? 'Take Quiz'
                                  : 'Ask AI Mentor'}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#A8E27C]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4 border-t border-[#CFC7AD] pt-8">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
                  Core Algorithm Architecture · Four Spatial Pillars
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {SPATIAL_PILLARS.map((pillar) => (
                    <div
                      key={pillar.index}
                      className="yuga-card-cream p-5 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-1.5">
                        <p className="font-mono text-xs uppercase tracking-wider text-[#246BCE]">
                          {pillar.index} · {pillar.kicker}
                        </p>
                        <h3 className="text-2xl text-[#0F2753] leading-tight">{pillar.title}</h3>
                        <p className="text-xs text-[#394D73] leading-relaxed">
                          {pillar.description}
                        </p>
                      </div>
                      <code className="block bg-[#0F2753] text-[#A8E27C] font-mono text-xs px-3 py-2">
                        {pillar.formula}
                      </code>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
