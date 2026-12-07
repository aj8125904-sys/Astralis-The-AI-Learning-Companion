/**
 * @module interactiveReel
 * @description
 * Pure, deterministic state machine, active-recall micro-challenge engine, and
 * visual snapshot builder for Astralis's Interactive Concept Reel and Full Video
 * (YouTube) lesson player.
 *
 * Design decisions:
 * 1. Reducer-driven state (`lessonPlayerReducer`) consolidates beat navigation, per-beat dwell
 *    verification, Auto-Play progression, Predict-Before-Reveal active-recall answers,
 *    YouTube video track selection, and Concept Check state into a single atomic state tree.
 * 2. Strict language separation:
 *    - All Interactive Reel UI, captions, micro-predictions, diagrams, and playlist metadata
 *      stay cleanly in English.
 *    - `youtubeTrack` (`'en' | 'hi'`) switches strictly the YouTube video embed AND loads
 *      accurate English-UI details (title, creator, duration, summary, key points) describing
 *      the exact active English or Hindi video playing.
 * 3. Active-Recall Innovation (`getReelBeatPrediction`):
 *    Unlike the 3D Lab (spatial simulation) or YouTube (passive lecture), the Interactive Reel
 *    embeds 1-tap "Predict-Before-Reveal" micro-challenges directly on key beats so learners
 *    actively test algorithmic intuition before seeing the next step.
 */

import type { ConceptVideoClip } from '../data/curriculum';
import { REEL_MIN_SECONDS_PER_BEAT } from './rewards';

/** Spoken video track language — strictly scoped to YouTube video embeds. */
export type YouTubeTrackLanguage = 'en' | 'hi';

/** Supported YouTube playback speeds. */
export const YOUTUBE_PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;
export type YouTubePlaybackRate = (typeof YOUTUBE_PLAYBACK_RATES)[number];

/** Primary playback format inside the Learn Hub video stage. */
export type LessonPlayerMode = 'reel' | 'youtube';

/** Specialized CS diagram archetype mapped to each curriculum clip. */
export type ReelDiagramKind = 'halving-race' | 'pointer-trace' | 'access-model' | 'bigo-overflow';

/** Inline active-recall micro-prediction embedded on key Interactive Reel beats. */
export interface ReelPredictionChallenge {
  id: string;
  beatIndex: number;
  prompt: string;
  options: readonly [string, string];
  correctIndex: 0 | 1;
  explanation: string;
}

/** Synchronized English-only visual model rendered for a single Interactive Reel beat. */
export interface ReelVisualSnapshot {
  kind: ReelDiagramKind;
  heading: string;
  badge: string;
  formula: string;
  /** Halving / pointer trace sorted array state */
  arrayValues?: readonly number[];
  activeRange?: [number, number];
  midIndex?: number | null;
  lowIndex?: number | null;
  highIndex?: number | null;
  foundIndex?: number | null;
  /** Linear vs Binary comparison counters */
  linearChecks?: number;
  binaryChecks?: number;
  datasetSizeLabel?: string;
  /** Memory access comparison (Array O(1) vs Linked List O(n)) */
  arrayJumpIndex?: number;
  linkedListHops?: number;
  /** Big-O scaling table & 32-bit overflow highlight */
  overflowSafeHighlighted?: boolean;
  scaleRows?: readonly {
    nLabel: string;
    linearSteps: string;
    binarySteps: string;
    binaryBarPct: number;
    highlighted: boolean;
  }[];
}

/** Per-beat study verification metrics for the 5-segment progress bar. */
export interface ReelBeatProgressItem {
  index: number;
  dwellSeconds: number;
  requiredSeconds: number;
  pct: number;
  verified: boolean;
  remainingSeconds: number;
}

/** Concept check question dynamically linked to one of a lesson's 3 Key Points. */
export interface KeyPointConceptCheck {
  keyPointIndex: 0 | 1 | 2;
  keyPointLabel: string;
  question: string;
  options: readonly [string, string, string];
  correctIndex: 0 | 1 | 2;
}

/** Atomic state tree for `VideoClipsPanel` managed via `useReducer`. */
export interface LessonPlayerState {
  selectedClipId: string;
  playerMode: LessonPlayerMode;
  /** Spoken YouTube video track only (`'en'` or `'hi'`) — never translates UI text. */
  youtubeTrack: YouTubeTrackLanguage;
  /** Active Interactive Reel beat index (0..4). */
  reelStep: number;
  /** Active Key Point index (0..2) synced with the Reel beat and Concept Check question. */
  activeKeyPointIndex: 0 | 1 | 2;
  /** Whether Interactive Reel Auto-Play is currently advancing beats automatically. */
  reelAutoPlay: boolean;
  /** Verified dwell seconds spent on each beat of the active clip. */
  stepDwellSeconds: number[];
  /** Selected option indices for inline Predict-Before-Reveal micro-challenges (`challengeId -> 0 | 1`). */
  predictions: Record<string, number>;
  /** Selected radio option index in the 1-question Step 2 Concept Check. */
  selectedCheckOption: number | null;
  /** Inline feedback message for the Concept Check card. */
  checkFeedback: string | null;
}

export type LessonPlayerAction =
  | { type: 'SELECT_CLIP'; clip: ConceptVideoClip }
  | { type: 'SET_PLAYER_MODE'; mode: LessonPlayerMode }
  | { type: 'SET_YOUTUBE_TRACK'; track: YouTubeTrackLanguage }
  | { type: 'GO_TO_BEAT'; beatIndex: number; totalBeats: number; stopAutoPlay?: boolean }
  | { type: 'SELECT_KEY_POINT'; keyPointIndex: 0 | 1 | 2 }
  | { type: 'TICK_BEAT_DWELL'; beatIndex: number }
  | { type: 'TOGGLE_AUTOPLAY'; totalBeats: number; isMastered: boolean }
  | { type: 'ADVANCE_AUTOPLAY'; totalBeats: number }
  | { type: 'STOP_AUTOPLAY' }
  | { type: 'ANSWER_REEL_PREDICTION'; challengeId: string; optionIndex: 0 | 1 }
  | { type: 'SELECT_CHECK_OPTION'; optionIndex: number }
  | { type: 'SET_CHECK_FEEDBACK'; message: string | null };

/** Creates the clean initial reducer state for the first curriculum clip. */
export function createInitialLessonPlayerState(initialClip: ConceptVideoClip): LessonPlayerState {
  return {
    selectedClipId: initialClip.id,
    playerMode: 'reel',
    youtubeTrack: 'en',
    reelStep: 0,
    activeKeyPointIndex: 0,
    reelAutoPlay: false,
    stepDwellSeconds: initialClip.captions.map(() => 0),
    predictions: {},
    selectedCheckOption: null,
    checkFeedback: null,
  };
}

/**
 * Pure state reducer governing Interactive Reel navigation, dwell verification,
 * Auto-Play, inline active-recall predictions, YouTube video track switching,
 * and Key-Point-linked Concept Check selection.
 */
export function lessonPlayerReducer(
  state: LessonPlayerState,
  action: LessonPlayerAction
): LessonPlayerState {
  switch (action.type) {
    case 'SELECT_CLIP':
      return {
        ...state,
        selectedClipId: action.clip.id,
        reelStep: 0,
        activeKeyPointIndex: 0,
        reelAutoPlay: false,
        stepDwellSeconds: action.clip.captions.map(() => 0),
        selectedCheckOption: null,
        checkFeedback: null,
      };

    case 'SET_PLAYER_MODE':
      if (state.playerMode === action.mode) return state;
      return {
        ...state,
        playerMode: action.mode,
        reelAutoPlay: action.mode === 'reel' ? state.reelAutoPlay : false,
      };

    case 'SET_YOUTUBE_TRACK':
      if (state.youtubeTrack === action.track) return state;
      return {
        ...state,
        youtubeTrack: action.track,
      };

    case 'GO_TO_BEAT': {
      const clamped = Math.max(0, Math.min(Math.max(0, action.totalBeats - 1), action.beatIndex));
      const nextKeyPoint = getKeyPointIndexForBeat(clamped);
      const keyPointChanged = nextKeyPoint !== state.activeKeyPointIndex;
      return {
        ...state,
        reelStep: clamped,
        activeKeyPointIndex: nextKeyPoint,
        reelAutoPlay: action.stopAutoPlay ? false : state.reelAutoPlay,
        selectedCheckOption: keyPointChanged ? null : state.selectedCheckOption,
        checkFeedback: keyPointChanged ? null : state.checkFeedback,
      };
    }

    case 'SELECT_KEY_POINT': {
      if (state.activeKeyPointIndex === action.keyPointIndex) return state;
      return {
        ...state,
        activeKeyPointIndex: action.keyPointIndex,
        selectedCheckOption: null,
        checkFeedback: null,
      };
    }

    case 'TICK_BEAT_DWELL': {
      const currentVal = state.stepDwellSeconds[action.beatIndex] ?? 0;
      if (currentVal >= REEL_MIN_SECONDS_PER_BEAT) {
        return state;
      }
      const nextDwell = [...state.stepDwellSeconds];
      nextDwell[action.beatIndex] = currentVal + 1;
      return {
        ...state,
        stepDwellSeconds: nextDwell,
      };
    }

    case 'TOGGLE_AUTOPLAY': {
      if (state.reelAutoPlay) {
        return { ...state, reelAutoPlay: false };
      }
      const lastIndex = Math.max(0, action.totalBeats - 1);
      const beatDone =
        action.isMastered || (state.stepDwellSeconds[state.reelStep] ?? 0) >= REEL_MIN_SECONDS_PER_BEAT;
      const restartFromZero = state.reelStep >= lastIndex && beatDone;
      const nextBeat = restartFromZero ? 0 : state.reelStep;
      const nextKeyPoint = getKeyPointIndexForBeat(nextBeat);
      const keyPointChanged = nextKeyPoint !== state.activeKeyPointIndex;
      return {
        ...state,
        reelStep: nextBeat,
        activeKeyPointIndex: nextKeyPoint,
        reelAutoPlay: true,
        selectedCheckOption: keyPointChanged ? null : state.selectedCheckOption,
        checkFeedback: keyPointChanged ? null : state.checkFeedback,
      };
    }

    case 'ADVANCE_AUTOPLAY': {
      const beatVerified = (state.stepDwellSeconds[state.reelStep] ?? 0) >= REEL_MIN_SECONDS_PER_BEAT;
      const decision = resolveNextReelStep(
        state.reelStep,
        action.totalBeats,
        state.reelAutoPlay,
        beatVerified || state.reelAutoPlay
      );
      const nextKeyPoint = getKeyPointIndexForBeat(decision.nextBeat);
      const keyPointChanged = nextKeyPoint !== state.activeKeyPointIndex;
      return {
        ...state,
        reelStep: decision.nextBeat,
        activeKeyPointIndex: nextKeyPoint,
        reelAutoPlay: decision.keepAutoPlaying,
        selectedCheckOption: keyPointChanged ? null : state.selectedCheckOption,
        checkFeedback: keyPointChanged ? null : state.checkFeedback,
      };
    }

    case 'STOP_AUTOPLAY':
      if (!state.reelAutoPlay) return state;
      return { ...state, reelAutoPlay: false };

    case 'ANSWER_REEL_PREDICTION':
      return {
        ...state,
        predictions: {
          ...state.predictions,
          [action.challengeId]: action.optionIndex,
        },
      };

    case 'SELECT_CHECK_OPTION':
      return {
        ...state,
        selectedCheckOption: action.optionIndex,
        checkFeedback: null,
      };

    case 'SET_CHECK_FEEDBACK':
      return {
        ...state,
        checkFeedback: action.message,
      };

    default:
      return state;
  }
}

/**
 * Resolves the active YouTube video stream AND its exact English-UI metadata
 * (channel, title, summary, duration, and takeaways) for either English or Hindi track.
 */
export function resolveYouTubeTrackInfo(clip: ConceptVideoClip, track: YouTubeTrackLanguage) {
  const isHindi = track === 'hi';
  return {
    youtubeId: isHindi ? clip.youtubeIdHi : clip.youtubeId,
    channelLabel: isHindi ? clip.creatorHi : clip.creator,
    trackLabel: isHindi ? 'Hindi Video Track' : 'English Video Track',
    title: isHindi ? clip.titleForHindiVideo : clip.title,
    summary: isHindi ? clip.summaryForHindiVideo : clip.summary,
    duration: isHindi ? clip.durationHi : clip.duration,
    durationSec: isHindi ? clip.durationSecHi : clip.durationSec,
    takeaways: isHindi ? clip.takeawaysForHindiVideo : clip.takeaways,
  };
}

/**
 * Computes the maximum allowed timestamp delta (in video seconds) between consecutive
 * telemetry ticks so fast playback speeds (`1.5x`, `2x`) count legitimately as continuous
 * watching while scrubbing forward still gets flagged.
 */
export function computeContiguousWatchDeltaLimit(playbackRate: number): number {
  const safeRate = Math.max(0.5, Math.min(2.5, Number.isFinite(playbackRate) ? playbackRate : 1));
  return Math.max(4, Math.ceil(safeRate * 2.5));
}

/**
 * Maps each of the 3 Key Point cards to its corresponding Interactive Reel beat
 * so clicking a Key Point jumps directly to that visual explanation.
 */
export function getKeyPointTargetBeat(keyPointIndex: number): number {
  if (keyPointIndex === 0) return 1;
  if (keyPointIndex === 1) return 2;
  return 4;
}

/** Checks whether a Key Point card corresponds to the currently active Reel beat. */
export function isKeyPointActiveForBeat(keyPointIndex: number, beatIndex: number): boolean {
  if (keyPointIndex === 0) return beatIndex === 0 || beatIndex === 1;
  if (keyPointIndex === 1) return beatIndex === 2 || beatIndex === 3;
  return beatIndex >= 4;
}

/** Maps any Interactive Reel beat (0..4) back to its corresponding Key Point index (0..2). */
export function getKeyPointIndexForBeat(beatIndex: number): 0 | 1 | 2 {
  if (beatIndex <= 1) return 0;
  if (beatIndex <= 3) return 1;
  return 2;
}

const KEY_POINT_CONCEPT_CHECKS: Record<string, readonly [KeyPointConceptCheck, KeyPointConceptCheck, KeyPointConceptCheck]> = {
  'video:MFhxShGxHWc': [
    {
      keyPointIndex: 0,
      keyPointLabel: 'Key Point 01 · Sorted Precondition',
      question: 'What is the non-negotiable precondition for Binary Search to eliminate half the array each step?',
      options: [
        'The array must be sorted in ascending/monotonic order',
        'The array must contain only positive numbers',
        'The array length must be a power of 2',
      ],
      correctIndex: 0,
    },
    {
      keyPointIndex: 1,
      keyPointLabel: 'Key Point 02 · O(log n) Halving Speed',
      question: 'How does cutting the active array range in half every iteration yield O(log n) speed?',
      options: [
        'It scans two elements per step instead of one',
        'Repeated halving reduces 1,000,000 items to 1 candidate in at most 20 checks',
        'It sorts the array during every lookup',
      ],
      correctIndex: 1,
    },
    {
      keyPointIndex: 2,
      keyPointLabel: 'Key Point 03 · Iterative vs Recursive',
      question: 'What is the key space-complexity advantage of iterative Binary Search over recursive Binary Search?',
      options: [
        'Iterative uses O(1) auxiliary space vs O(log n) call-stack frames for recursive',
        'Iterative runs in O(1) worst-case time while recursive runs in O(n)',
        'Recursive Binary Search does not require a sorted array',
      ],
      correctIndex: 0,
    },
  ],
  'video:fDKIpRe8GW4': [
    {
      keyPointIndex: 0,
      keyPointLabel: 'Key Point 01 · Midpoint Formula',
      question: 'On a sorted array with low = 0 and high = 8, which index does mid = floor((low + high) / 2) inspect first?',
      options: ['Index 3', 'Index 4 (exact middle element)', 'Index 5'],
      correctIndex: 1,
    },
    {
      keyPointIndex: 1,
      keyPointLabel: 'Key Point 02 · Pointer Updates',
      question: 'After checking Array[mid] and finding Array[mid] < target, how should low update?',
      options: [
        'Set low = mid',
        'Set low = mid + 1 to strictly exclude mid and the left half',
        'Set high = mid - 1',
      ],
      correctIndex: 1,
    },
    {
      keyPointIndex: 2,
      keyPointLabel: 'Key Point 03 · Termination Condition',
      question: 'When low crosses above high (low > high), what does Binary Search guarantee?',
      options: [
        'The search window is empty, so the target is absent and we return -1',
        'The target must be located at index 0',
        'We must reset low = 0 and restart the loop',
      ],
      correctIndex: 0,
    },
  ],
  'video:T98PIp4omUA': [
    {
      keyPointIndex: 0,
      keyPointLabel: 'Key Point 01 · Halving Mental Model',
      question: 'In a 1,000-page sorted phonebook, approximately how many middle splits does Binary Search need in the worst case?',
      options: ['About 10 splits (since 2^10 = 1,024)', '500 splits (half the book)', '1,000 splits (one page at a time)'],
      correctIndex: 0,
    },
    {
      keyPointIndex: 1,
      keyPointLabel: 'Key Point 02 · Best vs Worst Case',
      question: 'What is the best-case time complexity of Binary Search when the first midpoint matches the target?',
      options: ['O(1) — found in a single comparison', 'O(log n) — must still split every half', 'O(n) — must verify neighbors'],
      correctIndex: 0,
    },
    {
      keyPointIndex: 2,
      keyPointLabel: 'Key Point 03 · O(1) Random Access',
      question: 'Why does Binary Search achieve O(log n) on arrays but NOT on standard singly linked lists?',
      options: [
        'Linked lists cannot store integers',
        'Binary Search needs O(1) random index access to jump directly to mid',
        'Arrays always have fewer elements',
      ],
      correctIndex: 1,
    },
  ],
  'video:KXJSjte_OAI': [
    {
      keyPointIndex: 0,
      keyPointLabel: 'Key Point 01 · Big-O Crossover',
      question: 'At 1,000,000,000 sorted elements, roughly how many checks does Binary Search need in the worst case?',
      options: ['30 comparisons (log2 10^9)', '500,000,000 comparisons', '1,000,000 comparisons'],
      correctIndex: 0,
    },
    {
      keyPointIndex: 1,
      keyPointLabel: 'Key Point 02 · Unsorted Trade-Off',
      question: 'When is Linear Search O(n) strictly faster than sorting + Binary Search?',
      options: [
        'When doing a single one-off search on an unsorted array',
        'When querying a static sorted database 100,000 times',
        'When the array has 1,000,000 already-sorted numbers',
      ],
      correctIndex: 0,
    },
    {
      keyPointIndex: 2,
      keyPointLabel: 'Key Point 03 · Overflow-Safe Midpoint',
      question: 'Why do production C++/Java codebases compute mid = low + floor((high - low) / 2)?',
      options: [
        'It prevents 32-bit signed integer overflow when low + high exceeds 2^31 - 1',
        'It avoids using subtraction inside loops',
        'It makes Binary Search work on unsorted arrays',
      ],
      correctIndex: 0,
    },
  ],
};

/**
 * Returns the Concept Check question dynamically matched to the currently active
 * Key Point (0, 1, or 2) for the given lesson clip.
 */
export function getConceptCheckForKeyPoint(
  clip: ConceptVideoClip,
  keyPointIndex: number
): KeyPointConceptCheck {
  const safeIdx = (keyPointIndex === 1 ? 1 : keyPointIndex === 2 ? 2 : 0) as 0 | 1 | 2;
  const clipChecks = KEY_POINT_CONCEPT_CHECKS[clip.id];
  if (clipChecks && clipChecks[safeIdx]) {
    return clipChecks[safeIdx];
  }
  const fallbackOptions: readonly [string, string, string] = [
    clip.checkOptions[0] || 'Option A',
    clip.checkOptions[1] || 'Option B',
    clip.checkOptions[2] || 'Option C',
  ];
  const fallbackCorrect = (clip.checkCorrectIndex >= 0 && clip.checkCorrectIndex <= 2
    ? clip.checkCorrectIndex
    : 0) as 0 | 1 | 2;
  return {
    keyPointIndex: safeIdx,
    keyPointLabel: `Key Point 0${safeIdx + 1}`,
    question: clip.checkQuestion,
    options: fallbackOptions,
    correctIndex: fallbackCorrect,
  };
}

/** Maps each curriculum clip ID to its dedicated CS visual diagram archetype. */
export function getClipDiagramKind(clipId: string): ReelDiagramKind {
  switch (clipId) {
    case 'video:MFhxShGxHWc':
      return 'halving-race';
    case 'video:fDKIpRe8GW4':
      return 'pointer-trace';
    case 'video:T98PIp4omUA':
      return 'access-model';
    case 'video:KXJSjte_OAI':
      return 'bigo-overflow';
    default:
      return 'pointer-trace';
  }
}

const REEL_PREDICTIONS_BY_CLIP: Record<string, readonly ReelPredictionChallenge[]> = {
  'video:MFhxShGxHWc': [
    {
      id: 'pred-halving-1',
      beatIndex: 1,
      prompt: 'Predict Next Step: A[4] = 23 and Target = 31. Which half gets eliminated right now?',
      options: ['Discard left half [0..4] (low = 5)', 'Discard right half [4..8] (high = 3)'],
      correctIndex: 0,
      explanation: 'Since 23 < 31 in a sorted array, every index <= 4 is too small, so set low = mid + 1 = 5.',
    },
    {
      id: 'pred-halving-2',
      beatIndex: 3,
      prompt: 'Predict Scaling: On 1,000,000 sorted items, at most how many midpoint checks does Binary Search need?',
      options: ['At most 20 checks (log2 1M)', 'At least 500,000 checks (n / 2)'],
      correctIndex: 0,
      explanation: 'Halving 1,000,000 twenty times reaches 1 (2^20 = 1,048,576), making worst-case just 20 checks!',
    },
  ],
  'video:fDKIpRe8GW4': [
    {
      id: 'pred-pointer-1',
      beatIndex: 1,
      prompt: 'Predict Update: Why do we write low = mid + 1 instead of low = mid when A[mid] < target?',
      options: ['To exclude already-checked mid & avoid infinite loops', 'To skip two elements at once'],
      correctIndex: 0,
      explanation: 'We already verified A[mid] != target. Keeping mid inside the window can cause low == high loops.',
    },
    {
      id: 'pred-pointer-2',
      beatIndex: 3,
      prompt: 'Predict Termination: What happens if you change while (low <= high) to while (low < high)?',
      options: ['You risk skipping the final candidate when low == high', 'The algorithm runs twice as fast'],
      correctIndex: 0,
      explanation: 'When low == high == 5, one valid candidate A[5] remains. <= ensures that final element is checked.',
    },
  ],
  'video:T98PIp4omUA': [
    {
      id: 'pred-access-1',
      beatIndex: 2,
      prompt: 'Predict Complexity: If Target happens to sit at the very first midpoint, what is Binary Search runtime?',
      options: ['O(1) — found in 1 comparison', 'O(log n) — still must split all halves'],
      correctIndex: 0,
      explanation: 'Best-case Binary Search terminates immediately on check #1 in O(1) constant time.',
    },
    {
      id: 'pred-access-2',
      beatIndex: 3,
      prompt: 'Predict Architecture: Why fails O(log n) on a standard Singly Linked List?',
      options: ['Reaching node mid costs O(n) pointer hops', 'Linked lists cannot be sorted'],
      correctIndex: 0,
      explanation: 'Without O(1) random array indexing, walking to the middle each iteration degrades search to O(n).',
    },
  ],
  'video:KXJSjte_OAI': [
    {
      id: 'pred-bigo-1',
      beatIndex: 1,
      prompt: 'Predict Trade-Off: You have an UNSORTED array and need only 1 lookup. Which algorithm wins?',
      options: ['Linear Search O(n) — avoids O(n log n) sort cost', 'Sort + Binary Search — always faster'],
      correctIndex: 0,
      explanation: 'Sorting first takes O(n log n), which is strictly slower than a single O(n) linear scan.',
    },
    {
      id: 'pred-bigo-2',
      beatIndex: 3,
      prompt: 'Predict Bug Fix: Which midpoint formula prevents 32-bit signed integer overflow in C++/Java?',
      options: ['low + floor((high - low) / 2)', 'floor((low + high) / 2)'],
      correctIndex: 0,
      explanation: 'When low and high exceed 1.1 billion, low + high overflows 2^31 - 1; subtracting first stays safely in bounds.',
    },
  ],
};

/** Returns the inline Predict-Before-Reveal challenge for a specific clip beat (if any). */
export function getReelBeatPrediction(
  clipId: string,
  beatIndex: number
): ReelPredictionChallenge | null {
  const list = REEL_PREDICTIONS_BY_CLIP[clipId] || [];
  return list.find((c) => c.beatIndex === beatIndex) || null;
}

/** Computes how many inline active-recall predictions a learner answered accurately on the active clip. */
export function computeClipPredictionStats(
  clipId: string,
  predictions: Readonly<Record<string, number>>
): { total: number; answered: number; correct: number } {
  const list = REEL_PREDICTIONS_BY_CLIP[clipId] || [];
  let answered = 0;
  let correct = 0;
  for (const item of list) {
    if (typeof predictions[item.id] === 'number') {
      answered += 1;
      if (predictions[item.id] === item.correctIndex) {
        correct += 1;
      }
    }
  }
  return { total: list.length, answered, correct };
}

/** Safely returns the English beat caption for any beat index (clamped to valid range). */
export function getReelBeatCaption(clip: ConceptVideoClip, beatIndex: number): string {
  const safeIdx = Math.max(0, Math.min(clip.captions.length - 1, beatIndex));
  const cue = clip.captions[safeIdx] || clip.captions[0];
  return cue.en;
}

/** Computes normalized per-beat progress items for the Interactive Reel progress bar. */
export function computeReelBeatProgress(
  stepDwellSeconds: readonly number[],
  totalBeats: number,
  alreadyMastered: boolean
): ReelBeatProgressItem[] {
  const safeTotal = Math.max(1, totalBeats);
  return Array.from({ length: safeTotal }, (_, idx) => {
    const dwell = alreadyMastered ? REEL_MIN_SECONDS_PER_BEAT : Math.max(0, stepDwellSeconds[idx] ?? 0);
    const verified = alreadyMastered || dwell >= REEL_MIN_SECONDS_PER_BEAT;
    const remainingSeconds = Math.max(0, REEL_MIN_SECONDS_PER_BEAT - dwell);
    const pct = verified
      ? 100
      : Math.min(100, Math.round((dwell / REEL_MIN_SECONDS_PER_BEAT) * 100));
    return {
      index: idx,
      dwellSeconds: dwell,
      requiredSeconds: REEL_MIN_SECONDS_PER_BEAT,
      pct,
      verified,
      remainingSeconds,
    };
  });
}

/**
 * Pure helper deciding whether Auto-Play should advance to the next beat
 * once the current beat's minimum study dwell is complete.
 */
export function resolveNextReelStep(
  currentBeat: number,
  totalBeats: number,
  isAutoPlaying: boolean,
  currentBeatVerified: boolean
): { nextBeat: number; keepAutoPlaying: boolean } {
  const lastIndex = Math.max(0, totalBeats - 1);
  if (!isAutoPlaying || !currentBeatVerified) {
    return { nextBeat: currentBeat, keepAutoPlaying: isAutoPlaying };
  }
  if (currentBeat >= lastIndex) {
    return { nextBeat: lastIndex, keepAutoPlaying: false };
  }
  return { nextBeat: currentBeat + 1, keepAutoPlaying: true };
}

const TRACE_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;

/**
 * Builds the English-only, clip-specific synchronized visual diagram snapshot
 * for any of the 5 beats of any curriculum lesson.
 */
export function buildReelVisualSnapshot(clipId: string, beatIndex: number): ReelVisualSnapshot {
  const kind = getClipDiagramKind(clipId);
  const step = Math.max(0, Math.min(4, beatIndex));

  if (kind === 'halving-race') {
    if (step === 0) {
      return {
        kind,
        heading: 'Linear Scan vs Sorted Halving',
        badge: 'Linear: checks 0 → 1 → 2 → 3 → 4 → 5 (6 checks)',
        formula: 'Linear Search = O(n) worst-case',
        arrayValues: TRACE_ARRAY,
        activeRange: [0, 8],
        midIndex: null,
        linearChecks: 6,
        binaryChecks: 0,
        datasetSizeLabel: 'N = 9 items · Target = 31',
      };
    }
    if (step === 1) {
      return {
        kind,
        heading: 'Jump Straight to the Middle Index',
        badge: 'Sorted invariant lets us check mid = 4 first',
        formula: 'mid = floor((0 + 8) / 2) = 4 → A[4] = 23',
        arrayValues: TRACE_ARRAY,
        activeRange: [0, 8],
        lowIndex: 0,
        highIndex: 8,
        midIndex: 4,
        linearChecks: 6,
        binaryChecks: 1,
        datasetSizeLabel: 'Check #1 of 3',
      };
    }
    if (step === 2) {
      return {
        kind,
        heading: 'Discard Entire Left Half in One Step',
        badge: '23 < 31 → Drop [0..4], keep [5..8]',
        formula: 'low = mid + 1 = 5 · Active = [5..8]',
        arrayValues: TRACE_ARRAY,
        activeRange: [5, 8],
        lowIndex: 5,
        highIndex: 8,
        midIndex: 6,
        linearChecks: 6,
        binaryChecks: 2,
        datasetSizeLabel: 'Half eliminated instantly',
      };
    }
    if (step === 3) {
      return {
        kind,
        heading: 'Discard Right Half & Narrow Window',
        badge: '38 > 31 → Drop [6..8], high = 5',
        formula: 'high = mid - 1 = 5 · Active = [5..5]',
        arrayValues: TRACE_ARRAY,
        activeRange: [5, 5],
        lowIndex: 5,
        highIndex: 5,
        midIndex: 5,
        linearChecks: 6,
        binaryChecks: 3,
        datasetSizeLabel: 'Single candidate remains',
      };
    }
    return {
      kind,
      heading: 'Logarithmic Speed at 1,000,000 Scale',
      badge: 'Found 31 in 3 checks · 1M items = max 20 checks',
      formula: 'ceil(log2(1,000,000)) = 20 vs 1,000,000',
      arrayValues: TRACE_ARRAY,
      activeRange: [5, 5],
      lowIndex: 5,
      highIndex: 5,
      midIndex: 5,
      foundIndex: 5,
      linearChecks: 6,
      binaryChecks: 3,
      datasetSizeLabel: 'O(log n) Convergence',
    };
  }

  if (kind === 'pointer-trace') {
    const configs: Array<{
      heading: string;
      badge: string;
      formula: string;
      activeRange: [number, number];
      lowIndex: number;
      highIndex: number;
      midIndex: number | null;
      foundIndex: number | null;
    }> = [
      {
        heading: 'Step 1 · Initialize Boundary Pointers',
        badge: 'low = 0, high = 8 (Full sorted span)',
        formula: 'low = 0, high = n - 1 = 8',
        activeRange: [0, 8],
        lowIndex: 0,
        highIndex: 8,
        midIndex: null,
        foundIndex: null,
      },
      {
        heading: 'Step 2 · Compute Midpoint & Compare',
        badge: 'mid = 4 → Array[4] = 23 vs target 31',
        formula: 'mid = floor((0 + 8) / 2) = 4',
        activeRange: [0, 8],
        lowIndex: 0,
        highIndex: 8,
        midIndex: 4,
        foundIndex: null,
      },
      {
        heading: 'Step 3 · Exclude Mid to Shrink Window Strictly',
        badge: 'low = mid + 1 = 5 → Next mid = 6 (38)',
        formula: 'low = mid + 1 | high = mid - 1',
        activeRange: [5, 8],
        lowIndex: 5,
        highIndex: 8,
        midIndex: 6,
        foundIndex: null,
      },
      {
        heading: 'Step 4 · Why while (low <= high) Matters',
        badge: 'low == high == 5 → Final candidate A[5] = 31',
        formula: 'while (low <= high) → checks index 5',
        activeRange: [5, 5],
        lowIndex: 5,
        highIndex: 5,
        midIndex: 5,
        foundIndex: 5,
      },
      {
        heading: 'Step 5 · Clean Exit When low > high',
        badge: 'If pointers cross (low > high) → return -1',
        formula: 'low > high ⇒ Target Absent → return -1',
        activeRange: [-1, -1],
        lowIndex: 6,
        highIndex: 5,
        midIndex: null,
        foundIndex: null,
      },
    ];
    return {
      kind,
      arrayValues: TRACE_ARRAY,
      ...configs[step],
    };
  }

  if (kind === 'access-model') {
    const configs = [
      {
        heading: 'Phonebook Model · Split Pages in Half',
        badge: '1 open in middle eliminates 500 of 1,000 pages',
        formula: '1,000 → 500 → 250 → ... → 1 (10 splits)',
        arrayJumpIndex: 4,
        linkedListHops: 1,
      },
      {
        heading: 'Exponential Shrink vs Straight Linear Growth',
        badge: '1,000 pages: Binary = 10 splits · Linear = 1,000',
        formula: 'log2(1000) ≈ 10 << 1,000',
        arrayJumpIndex: 5,
        linkedListHops: 3,
      },
      {
        heading: 'Best-Case O(1) First-Midpoint Hit',
        badge: 'Target sits at initial mid → finishes in 1 check',
        formula: 'Best: O(1) · Average/Worst: O(log n)',
        arrayJumpIndex: 4,
        linkedListHops: 5,
      },
      {
        heading: 'Array O(1) Random Access vs Linked List O(n)',
        badge: 'Arrays jump straight to [mid]; Linked Lists walk node-by-node',
        formula: 'Array[mid] = O(1) | LinkedList.get(mid) = O(n)',
        arrayJumpIndex: 4,
        linkedListHops: 5,
      },
      {
        heading: 'Pre-Sorting Trade-Off on Unsorted Data',
        badge: '1 lookup on unsorted data: Linear O(n) beats Sort O(n log n)',
        formula: '1 query: O(n) < O(n log n) | Many queries: Sort + Binary',
        arrayJumpIndex: 2,
        linkedListHops: 4,
      },
    ];
    return {
      kind,
      arrayValues: TRACE_ARRAY,
      ...configs[step],
    };
  }

  // kind === 'bigo-overflow'
  const scaleRows = [
    { nLabel: 'N = 100', linearSteps: '100 checks', binarySteps: '7 checks', binaryBarPct: 14, highlighted: step === 0 || step === 1 },
    { nLabel: 'N = 10,000', linearSteps: '10,000 checks', binarySteps: '14 checks', binaryBarPct: 26, highlighted: step === 2 },
    { nLabel: 'N = 1,000,000', linearSteps: '1,000,000 checks', binarySteps: '20 checks', binaryBarPct: 38, highlighted: step === 2 || step === 4 },
    { nLabel: 'N = 1,000,000,000', linearSteps: '1,000,000,000 checks', binarySteps: '30 checks', binaryBarPct: 52, highlighted: step === 2 || step === 3 },
  ] as const;

  const meta = [
    {
      heading: 'Zero Setup Cost for Linear Search',
      badge: 'Works on unsorted data immediately in O(n)',
      formula: 'Unsorted Input → Linear Scan O(n)',
      overflowSafeHighlighted: false,
    },
    {
      heading: 'When Linear Beats Sorting + Binary',
      badge: 'Single query on unsorted data avoids O(n log n) sort cost',
      formula: 'O(n) < O(n log n) + O(log n)',
      overflowSafeHighlighted: false,
    },
    {
      heading: 'Billion-Scale Logarithmic Advantage',
      badge: '1,000,000,000 sorted items take just 30 checks!',
      formula: 'ceil(log2(10^9)) = 30 comparisons',
      overflowSafeHighlighted: false,
    },
    {
      heading: '32-Bit Integer Overflow Guard',
      badge: 'low + high can exceed 2,147,483,647 in C++/Java',
      formula: 'mid = low + floor((high - low) / 2)',
      overflowSafeHighlighted: true,
    },
    {
      heading: 'Generalizing to Monotonic Predicates',
      badge: '[F, F, F, T, T, T] → Find first True in O(log range)',
      formula: 'check(mid) == true → high = mid',
      overflowSafeHighlighted: true,
    },
  ][step];

  return {
    kind,
    ...meta,
    scaleRows,
  };
}
