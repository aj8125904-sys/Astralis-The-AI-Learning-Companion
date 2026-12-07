import type { ConceptVideoClip } from '../data/curriculum';
import {
  BADGE_CATALOG,
  computeUpdatedStreak,
  countReviewedFlashcards,
  countVerifiedTutorExchanges,
  countWatchedVideos,
  evaluateEarnedBadges,
  getBadgeProgress,
} from './gamification';
import type {
  LearnerProgressData,
  LearningHistoryEvent,
  SavedTutorMessage,
  TopicMasteryMap,
} from './identity';

/**
 * Real-system student XP & milestone quotas.
 * Total unique keys across all 4 categories in `completedLessons`:
 *   4 videos + 12 simulations + 10 quizzes + 14 tutor prompts = 40 (exact Firestore bound).
 */
export const REWARD_CAPS = {
  MAX_VIDEOS: 4,
  MAX_SIMULATIONS: 12,
  MAX_QUIZZES: 10,
  MAX_TUTOR_PROMPTS: 14,
} as const;

export const REWARD_XP = {
  VIDEO_COMPLETE: 25,
  FLASHCARD_REVIEW: 15,
  SIMULATION_COMPLETE: 40,
  TUTOR_INSIGHT: 25,
  QUIZ_PASS_BASE: 40,
  QUIZ_PASS_PER_CORRECT: 20,
} as const;

/**
 * Full-video completion thresholds (anti-skipping verification):
 * - YouTube Embed requires watching >= 90% of clip duration in real sequential seconds
 *   (or reaching natural end with >= 85% verified playback time).
 * - Interactive Reel requires >= 4s genuine dwell time on EVERY beat of the clip.
 */
export const VIDEO_COMPLETE_WATCH_RATIO = 0.9;
export const VIDEO_ENDED_MIN_WATCH_RATIO = 0.85;
export const REEL_MIN_SECONDS_PER_BEAT = 4;
export const QUIZ_PASS_PERCENT = 75;
export const TUTOR_MIN_PROMPT_CHARS = 10;

export type RewardStatus =
  | 'awarded'
  | 'already_claimed'
  | 'cap_reached'
  | 'failed_threshold'
  | 'not_eligible';

export interface RewardOutcome {
  next: LearnerProgressData;
  awardedXp: number;
  badgeBonusXp: number;
  newlyUnlockedBadges: string[];
  createdEvents: LearningHistoryEvent[];
  status: RewardStatus;
  reason: string;
}

export function makeSimulationRewardKey(array: readonly number[], target: number): string {
  const sig = array.join(',');
  return `sim:${sig}|t:${target}`.slice(0, 110);
}

export function makeQuizRewardKey(quizId: string): string {
  return `quiz:${quizId.trim()}`.slice(0, 110);
}

export function makeVideoRewardKey(clipId: string): string {
  return clipId.startsWith('video:') ? clipId.slice(0, 110) : `video:${clipId}`.slice(0, 110);
}

/**
 * Deterministic 32-bit FNV-1a hash for normalizing & deduplicating tutor prompts
 * without storing raw user text inside `completedLessons`.
 */
export function makeTutorRewardKey(prompt: string): string {
  const normalized = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `tutor:${hex}`;
}

export function isSubstantiveTutorPrompt(prompt: string): boolean {
  const normalized = prompt
    .replace(/[^a-zA-Z0-9\u0900-\u097f]+/g, ' ')
    .trim();
  return normalized.length >= TUTOR_MIN_PROMPT_CHARS;
}

export function countCompletedByPrefix(completedLessons: string[], prefix: string): number {
  return (completedLessons || []).filter((id) => id.startsWith(prefix)).length;
}

export function hasClaimedSimulation(
  completedLessons: string[],
  array: readonly number[],
  target: number
): boolean {
  return completedLessons.includes(makeSimulationRewardKey(array, target));
}

export function hasPassedQuiz(completedLessons: string[], quizId: string): boolean {
  return completedLessons.includes(makeQuizRewardKey(quizId));
}

export interface VideoWatchGateSnapshot {
  requiredSeconds: number;
  endedMinSeconds: number;
  verifiedSeconds: number;
  pct: number;
  remainingSeconds: number;
  isComplete: boolean;
}

export function evaluateVideoWatchGate(params: {
  durationSec: number;
  verifiedWatchSeconds: number;
  videoEnded: boolean;
}): VideoWatchGateSnapshot {
  const safeDuration = Math.max(10, Math.floor(params.durationSec));
  const requiredSeconds = Math.max(10, Math.ceil(safeDuration * VIDEO_COMPLETE_WATCH_RATIO));
  const endedMinSeconds = Math.max(10, Math.ceil(safeDuration * VIDEO_ENDED_MIN_WATCH_RATIO));
  const verifiedSeconds = Math.max(0, Math.floor(params.verifiedWatchSeconds));
  const isComplete =
    verifiedSeconds >= requiredSeconds ||
    (params.videoEnded && verifiedSeconds >= endedMinSeconds);
  const pct = isComplete
    ? 100
    : Math.min(99, Math.round((verifiedSeconds / Math.max(1, requiredSeconds)) * 100));
  const remainingSeconds = isComplete ? 0 : Math.max(0, requiredSeconds - verifiedSeconds);

  return {
    requiredSeconds,
    endedMinSeconds,
    verifiedSeconds,
    pct,
    remainingSeconds,
    isComplete,
  };
}

export interface ReelWatchGateSnapshot {
  verifiedBeats: number;
  totalBeats: number;
  pct: number;
  isComplete: boolean;
}

export function evaluateReelWatchGate(
  beatDwellSeconds: number[],
  totalBeats: number
): ReelWatchGateSnapshot {
  const safeTotal = Math.max(1, totalBeats);
  let verifiedBeats = 0;
  let totalDwellUnits = 0;
  for (let i = 0; i < safeTotal; i += 1) {
    const secs = Math.max(0, Math.min(REEL_MIN_SECONDS_PER_BEAT, Math.floor(beatDwellSeconds[i] || 0)));
    totalDwellUnits += secs;
    if (secs >= REEL_MIN_SECONDS_PER_BEAT) {
      verifiedBeats += 1;
    }
  }
  const isComplete = verifiedBeats >= safeTotal;
  const pct = isComplete
    ? 100
    : Math.min(99, Math.round((totalDwellUnits / (safeTotal * REEL_MIN_SECONDS_PER_BEAT)) * 100));

  return {
    verifiedBeats,
    totalBeats: safeTotal,
    pct,
    isComplete,
  };
}

function finalizeWithBadges(
  prev: LearnerProgressData,
  updated: LearnerProgressData,
  primaryEvent: Omit<LearningHistoryEvent, 'id' | 'createdAt'> | null,
  status: RewardStatus,
  awardedXp: number,
  reason: string,
  nowIso: string
): RewardOutcome {
  const prevBadgeSet = new Set(prev.earnedBadges);
  const createdEvents: LearningHistoryEvent[] = [];

  if (primaryEvent) {
    createdEvents.push({
      ...primaryEvent,
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
    });
  }

  const evaluatedBadges = evaluateEarnedBadges(updated);
  let badgeBonusXp = 0;
  const newlyUnlockedBadges: string[] = [];

  for (const badgeId of evaluatedBadges) {
    if (!prevBadgeSet.has(badgeId)) {
      const def = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (def) {
        badgeBonusXp += def.xpBonus;
        newlyUnlockedBadges.push(badgeId);
        createdEvents.unshift({
          id: `badge_${def.id}_${Date.now()}`,
          type: 'badge',
          topic: 'Achievement',
          title: `Unlocked Badge: ${def.name}`,
          detail: `${def.criteriaText}.`,
          xpEarned: def.xpBonus,
          createdAt: nowIso,
        });
      }
    }
  }

  const next: LearnerProgressData = {
    ...updated,
    xp: updated.xp + badgeBonusXp,
    earnedBadges: evaluatedBadges,
    history:
      createdEvents.length > 0
        ? [...createdEvents, ...updated.history].slice(0, 40)
        : updated.history,
  };

  return {
    next,
    awardedXp,
    badgeBonusXp,
    newlyUnlockedBadges,
    createdEvents,
    status,
    reason,
  };
}

function withFreshStreak(prev: LearnerProgressData, nowIso: string): LearnerProgressData {
  const today = nowIso.slice(0, 10);
  return {
    ...prev,
    streakDays: computeUpdatedStreak(prev.lastStudyDate, prev.streakDays, today),
    lastStudyDate: today,
  };
}

/**
 * 1. Video Clip Completion — strictly one-time XP per unique video clip.
 * Never logs duplicate history or awards duplicate XP on rewatch.
 */
export function applyVideoCompletion(
  prev: LearnerProgressData,
  clip: Pick<ConceptVideoClip, 'id' | 'title' | 'creator' | 'duration'>,
  nowIso = new Date().toISOString()
): RewardOutcome {
  const key = makeVideoRewardKey(clip.id);
  if (prev.completedLessons.includes(key)) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'already_claimed',
      reason: 'Video already completed — XP is awarded once per clip.',
    };
  }

  const base = withFreshStreak(prev, nowIso);
  const updated: LearnerProgressData = {
    ...base,
    xp: base.xp + REWARD_XP.VIDEO_COMPLETE,
    completedLessons: [...base.completedLessons, key],
    topicMastery: {
      ...base.topicMastery,
      'binary-search': Math.min(100, base.topicMastery['binary-search'] + 10),
      complexity: Math.min(100, base.topicMastery.complexity + 6),
    },
  };

  return finalizeWithBadges(
    prev,
    updated,
    {
      type: 'flashcard',
      topic: 'Binary Search',
      title: `Completed Lesson: ${clip.title}`,
      detail: `Verified Interactive Reel or Full Video (${clip.creator}) + Concept Check.`,
      xpEarned: REWARD_XP.VIDEO_COMPLETE,
    },
    'awarded',
    REWARD_XP.VIDEO_COMPLETE,
    `Lesson verified! +${REWARD_XP.VIDEO_COMPLETE} XP awarded.`,
    nowIso
  );
}

/**
 * 2. Flashcard Active Recall — strictly one-time XP per unique flashcard ID.
 * Never logs duplicate history or awards duplicate XP on re-flips.
 */
export function applyFlashcardReview(
  prev: LearnerProgressData,
  cardId: string,
  nowIso = new Date().toISOString()
): RewardOutcome {
  if (prev.flashcardsReviewed.includes(cardId)) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'already_claimed',
      reason: 'Flashcard already mastered — review anytime (+0 XP).',
    };
  }

  const base = withFreshStreak(prev, nowIso);
  const updated: LearnerProgressData = {
    ...base,
    xp: base.xp + REWARD_XP.FLASHCARD_REVIEW,
    flashcardsReviewed: [...base.flashcardsReviewed, cardId],
    topicMastery: {
      ...base.topicMastery,
      'binary-search': Math.min(100, base.topicMastery['binary-search'] + 6),
      complexity: Math.min(100, base.topicMastery.complexity + 5),
    },
  };

  return finalizeWithBadges(
    prev,
    updated,
    {
      type: 'flashcard',
      topic: 'Binary Search',
      title: `Mastered 3D Flashcard ${cardId.toUpperCase()}`,
      detail: `Active recall checkpoint verified once for ${cardId.toUpperCase()}.`,
      xpEarned: REWARD_XP.FLASHCARD_REVIEW,
    },
    'awarded',
    REWARD_XP.FLASHCARD_REVIEW,
    `Card mastered! +${REWARD_XP.FLASHCARD_REVIEW} XP awarded.`,
    nowIso
  );
}

/**
 * 3. 3D Simulation Completion — strictly one-time XP & badge credit per UNIQUE (array, target) scenario,
 * capped at MAX_SIMULATIONS (12) so learners cannot farm infinite XP via random inputs or Replay.
 */
export function applySimulationCompletion(
  prev: LearnerProgressData,
  summary: { array: readonly number[]; target: number; inspections: number },
  nowIso = new Date().toISOString()
): RewardOutcome {
  const key = makeSimulationRewardKey(summary.array, summary.target);
  if (prev.completedLessons.includes(key)) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'already_claimed',
      reason: 'Scenario already mastered — practice replay (+0 XP). Try a new target or preset for XP.',
    };
  }

  const claimedSims = countCompletedByPrefix(prev.completedLessons, 'sim:');
  if (claimedSims >= REWARD_CAPS.MAX_SIMULATIONS) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'cap_reached',
      reason: `3D Lab XP cap reached (${REWARD_CAPS.MAX_SIMULATIONS} unique scenarios mastered) — Sandbox Practice (+0 XP).`,
    };
  }

  const base = withFreshStreak(prev, nowIso);
  const nextCompleted = [...base.completedLessons, key];
  const nextSimCount = Math.max(base.simulationsRun + 1, claimedSims + 1);

  const updated: LearnerProgressData = {
    ...base,
    xp: base.xp + REWARD_XP.SIMULATION_COMPLETE,
    simulationsRun: nextSimCount,
    completedLessons: nextCompleted,
    topicMastery: {
      ...base.topicMastery,
      'binary-search': Math.min(100, base.topicMastery['binary-search'] + 12),
      'linear-search': Math.min(100, base.topicMastery['linear-search'] + 6),
    },
  };

  return finalizeWithBadges(
    prev,
    updated,
    {
      type: 'simulation',
      topic: 'Binary Search',
      title: `Completed 3D Scenario (Target ${summary.target})`,
      detail: `Unique run across ${summary.array.length} obelisks resolved in ${summary.inspections} midpoint ${summary.inspections === 1 ? 'check' : 'checks'}.`,
      xpEarned: REWARD_XP.SIMULATION_COMPLETE,
    },
    'awarded',
    REWARD_XP.SIMULATION_COMPLETE,
    `New 3D scenario mastered! +${REWARD_XP.SIMULATION_COMPLETE} XP awarded.`,
    nowIso
  );
}

/**
 * 4. Interactive Quiz Submission — requires >= 75% to pass & earn XP.
 * Passing a specific quizId awards XP and increments `quizzesCompleted` strictly ONCE.
 * Failing (<75%) logs a transparent 0 XP attempt without inflating XP or badge progress.
 * Retrying an already-passed quiz awards 0 XP and 0 extra badge credit.
 */
export function applyQuizSubmission(
  prev: LearnerProgressData,
  result: {
    quizId: string;
    quizTitle: string;
    topicKey: keyof TopicMasteryMap;
    topicLabel: string;
    score: number;
    total: number;
  },
  nowIso = new Date().toISOString()
): RewardOutcome {
  const safeTotal = Math.max(1, result.total);
  const pct = Math.round((result.score / safeTotal) * 100);
  const passed = pct >= QUIZ_PASS_PERCENT;
  const key = makeQuizRewardKey(result.quizId);

  if (prev.completedLessons.includes(key)) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'already_claimed',
      reason: `Practice Retry (${result.score}/${safeTotal}, ${pct}%) — You already passed this quiz (+0 XP).`,
    };
  }

  if (!passed) {
    const base = withFreshStreak(prev, nowIso);
    return finalizeWithBadges(
      prev,
      base,
      {
        type: 'quiz',
        topic: result.topicLabel,
        title: `Quiz Attempt: ${result.quizTitle}`,
        detail: `Scored ${result.score}/${safeTotal} (${pct}%) · Need ≥${QUIZ_PASS_PERCENT}% to pass and unlock XP.`,
        xpEarned: 0,
      },
      'failed_threshold',
      0,
      `Scored ${pct}% — Need ≥${QUIZ_PASS_PERCENT}% to pass and earn XP.`,
      nowIso
    );
  }

  const claimedQuizzes = countCompletedByPrefix(prev.completedLessons, 'quiz:');
  if (claimedQuizzes >= REWARD_CAPS.MAX_QUIZZES) {
    return {
      next: prev,
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'cap_reached',
      reason: `Passed (${pct}%) — Quiz XP cap reached (${REWARD_CAPS.MAX_QUIZZES} unique quizzes mastered · +0 XP).`,
    };
  }

  const earnedXp = REWARD_XP.QUIZ_PASS_BASE + result.score * REWARD_XP.QUIZ_PASS_PER_CORRECT;
  const base = withFreshStreak(prev, nowIso);
  const updated: LearnerProgressData = {
    ...base,
    xp: base.xp + earnedXp,
    quizzesCompleted: Math.max(base.quizzesCompleted + 1, claimedQuizzes + 1),
    completedLessons: [...base.completedLessons, key],
    topicMastery: {
      ...base.topicMastery,
      [result.topicKey]: Math.max(
        base.topicMastery[result.topicKey],
        Math.min(100, Math.round(base.topicMastery[result.topicKey] * 0.4 + pct * 0.75))
      ),
    },
  };

  return finalizeWithBadges(
    prev,
    updated,
    {
      type: 'quiz',
      topic: result.topicLabel,
      title: `Passed Quiz: ${result.quizTitle}`,
      detail: `Scored ${result.score}/${safeTotal} (${pct}%) · One-time pass XP awarded.`,
      xpEarned: earnedXp,
    },
    'awarded',
    earnedXp,
    `Quiz passed (${pct}%)! +${earnedXp} XP earned once.`,
    nowIso
  );
}

/**
 * 5. AI Tutor Message — appends message to saved chat, and awards +25 XP ONLY when:
 * - Message is an assistant reply (NOT a 'Solution Reviewed' spoiler button)
 * - Triggering user prompt is substantive (>= 10 alphanumeric/Devanagari chars)
 * - Prompt signature (`tutor:<hash>`) has NOT been rewarded previously
 * - Total unique rewarded tutor prompts < MAX_TUTOR_PROMPTS (14)
 */
export function applyTutorMessage(
  prev: LearnerProgressData,
  params: {
    message: SavedTutorMessage;
    topicKey: keyof TopicMasteryMap;
    sourceUserPrompt?: string;
  },
  nowIso = new Date().toISOString()
): RewardOutcome {
  const base = withFreshStreak(prev, nowIso);
  const { message, topicKey, sourceUserPrompt } = params;

  // User messages are stored without XP or history entries
  if (message.role !== 'assistant') {
    return {
      next: {
        ...base,
        tutorMessages: [...base.tutorMessages, message].slice(-50),
      },
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'not_eligible',
      reason: 'User message recorded.',
    };
  }

  // Official "Show Solution" spoiler never grants XP or tutor badge credit
  if (message.verdict === 'Solution Reviewed') {
    const storedMsg: SavedTutorMessage = { ...message, xpAwarded: false };
    return {
      next: {
        ...base,
        tutorMessages: [...base.tutorMessages, storedMsg].slice(-50),
      },
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'not_eligible',
      reason: 'Solution walkthrough viewed (+0 XP).',
    };
  }

  // Resolve the triggering user prompt (explicit param or latest user message in same mode)
  const resolvedPrompt =
    sourceUserPrompt ??
    [...base.tutorMessages]
      .reverse()
      .find((m) => m.role === 'user' && m.mode === message.mode)?.content ??
    '';

  if (!isSubstantiveTutorPrompt(resolvedPrompt)) {
    const storedMsg: SavedTutorMessage = { ...message, xpAwarded: false };
    return {
      next: {
        ...base,
        tutorMessages: [...base.tutorMessages, storedMsg].slice(-50),
      },
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'not_eligible',
      reason: 'Short greeting or prompt — ask a full CS question to earn XP (+0 XP).',
    };
  }

  const tutorKey = makeTutorRewardKey(resolvedPrompt);
  if (base.completedLessons.includes(tutorKey)) {
    const storedMsg: SavedTutorMessage = { ...message, xpAwarded: false };
    return {
      next: {
        ...base,
        tutorMessages: [...base.tutorMessages, storedMsg].slice(-50),
      },
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'already_claimed',
      reason: 'Already asked this question earlier — answered for review (+0 XP).',
    };
  }

  const claimedTutor = countCompletedByPrefix(base.completedLessons, 'tutor:');
  if (claimedTutor >= REWARD_CAPS.MAX_TUTOR_PROMPTS) {
    const storedMsg: SavedTutorMessage = { ...message, xpAwarded: false };
    return {
      next: {
        ...base,
        tutorMessages: [...base.tutorMessages, storedMsg].slice(-50),
      },
      awardedXp: 0,
      badgeBonusXp: 0,
      newlyUnlockedBadges: [],
      createdEvents: [],
      status: 'cap_reached',
      reason: `Tutor XP milestone cap reached (${REWARD_CAPS.MAX_TUTOR_PROMPTS} unique questions credited · +0 XP).`,
    };
  }

  const storedMsg: SavedTutorMessage = { ...message, xpAwarded: true };
  const updated: LearnerProgressData = {
    ...base,
    xp: base.xp + REWARD_XP.TUTOR_INSIGHT,
    completedLessons: [...base.completedLessons, tutorKey],
    topicMastery: {
      ...base.topicMastery,
      [topicKey]: Math.min(100, base.topicMastery[topicKey] + 10),
    },
    tutorMessages: [...base.tutorMessages, storedMsg].slice(-50),
  };

  return finalizeWithBadges(
    prev,
    updated,
    {
      type: 'tutor',
      topic: message.topic || 'Holistic CS',
      title: `AI Tutor Insight (${message.mode === 'guided' ? 'Socratic Trace' : 'Holistic Mentor'})`,
      detail: `Unique question credited: "${resolvedPrompt.slice(0, 90)}${resolvedPrompt.length > 90 ? '...' : ''}"`,
      xpEarned: REWARD_XP.TUTOR_INSIGHT,
    },
    'awarded',
    REWARD_XP.TUTOR_INSIGHT,
    `Unique concept explored! +${REWARD_XP.TUTOR_INSIGHT} XP earned.`,
    nowIso
  );
}

const ONE_TIME_HISTORY_PREFIXES = [
  'completed lesson:',
  'watched in-app video:',
  'watched full video:',
  'mastered 3d flashcard',
  'reviewed concept checkpoint',
  'completed 3d scenario',
  'passed quiz:',
  'ai tutor insight',
  'unlocked badge:',
] as const;

export interface ReconciledXpBreakdown {
  uniqueSims: number;
  uniqueVideos: number;
  uniqueCards: number;
  uniqueQuizzes: number;
  uniqueTutor: number;
  unlockedBadgeIds: string[];
  simXp: number;
  videoXp: number;
  cardXp: number;
  quizXp: number;
  tutorXp: number;
  badgeXp: number;
  totalVerifiedXp: number;
}

/**
 * Single deterministic source of truth for Verified XP & unique activity counts.
 * Guarantees Dashboard XP, Analytics XP, and Activity Breakdown ALWAYS match
 * strictly unique completed items — repeated runs/rewatches/retries contribute 0.
 */
export function computeReconciledXpBreakdown(
  progress: LearnerProgressData
): ReconciledXpBreakdown {
  const simKeyCount = Math.min(
    REWARD_CAPS.MAX_SIMULATIONS,
    countCompletedByPrefix(progress.completedLessons, 'sim:')
  );
  const quizKeyCount = Math.min(
    REWARD_CAPS.MAX_QUIZZES,
    countCompletedByPrefix(progress.completedLessons, 'quiz:')
  );
  const uniqueSims = simKeyCount > 0 ? simKeyCount : Math.min(REWARD_CAPS.MAX_SIMULATIONS, Math.max(0, progress.simulationsRun || 0));
  const uniqueVideos = countWatchedVideos(progress);
  const uniqueCards = countReviewedFlashcards(progress);
  const uniqueQuizzes = quizKeyCount > 0 ? quizKeyCount : Math.min(REWARD_CAPS.MAX_QUIZZES, Math.max(0, progress.quizzesCompleted || 0));
  const uniqueTutor = Math.min(REWARD_CAPS.MAX_TUTOR_PROMPTS, countVerifiedTutorExchanges(progress));

  // Derive unique passed quiz XP from deduplicated positive quiz history entries (capped to uniqueQuizzes)
  const seenPassedQuizTitles = new Set<string>();
  const uniquePassedQuizXp: number[] = [];
  for (const evt of progress.history || []) {
    if (evt.type !== 'quiz' || evt.xpEarned <= 0) continue;
    const key = (evt.title || '').trim().toLowerCase();
    if (seenPassedQuizTitles.has(key)) continue;
    seenPassedQuizTitles.add(key);
    uniquePassedQuizXp.push(
      Math.min(REWARD_XP.QUIZ_PASS_BASE + 4 * REWARD_XP.QUIZ_PASS_PER_CORRECT, Math.max(0, Math.round(evt.xpEarned)))
    );
    if (uniquePassedQuizXp.length >= uniqueQuizzes) break;
  }

  const quizXp =
    uniqueQuizzes === 0
      ? 0
      : uniquePassedQuizXp.length === uniqueQuizzes
        ? uniquePassedQuizXp.reduce((s, v) => s + v, 0)
        : uniquePassedQuizXp.reduce((s, v) => s + v, 0) +
          (uniqueQuizzes - uniquePassedQuizXp.length) *
            (REWARD_XP.QUIZ_PASS_BASE + 3 * REWARD_XP.QUIZ_PASS_PER_CORRECT);

  const unlockedBadgeIds = BADGE_CATALOG.filter((b) => getBadgeProgress(b, progress).unlocked).map(
    (b) => b.id
  );
  const badgeXp = BADGE_CATALOG.filter((b) => unlockedBadgeIds.includes(b.id)).reduce(
    (sum, b) => sum + b.xpBonus,
    0
  );

  const simXp = uniqueSims * REWARD_XP.SIMULATION_COMPLETE;
  const videoXp = uniqueVideos * REWARD_XP.VIDEO_COMPLETE;
  const cardXp = uniqueCards * REWARD_XP.FLASHCARD_REVIEW;
  const tutorXp = uniqueTutor * REWARD_XP.TUTOR_INSIGHT;

  return {
    uniqueSims,
    uniqueVideos,
    uniqueCards,
    uniqueQuizzes,
    uniqueTutor,
    unlockedBadgeIds,
    simXp,
    videoXp,
    cardXp,
    quizXp,
    tutorXp,
    badgeXp,
    totalVerifiedXp: simXp + videoXp + cardXp + quizXp + tutorXp + badgeXp,
  };
}

/**
 * Sanitizes restored local/cloud learner vaults:
 * - Deduplicates `completedLessons`, `flashcardsReviewed`, and `earnedBadges`
 * - Removes duplicate positive-XP history entries for any one-time milestone
 * - Reconciles `simulationsRun`, `quizzesCompleted`, `earnedBadges`, and `xp`
 *   strictly from unique verified completions so repeated activities never sync or inflate XP.
 */
export function sanitizeLearnerProgress(progress: LearnerProgressData): LearnerProgressData {
  const uniqueCompleted = Array.from(
    new Set((progress.completedLessons || []).filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 40);

  const uniqueFlashcards = Array.from(
    new Set((progress.flashcardsReviewed || []).filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 30);

  const seenOneTimeKeys = new Set<string>();
  const cleanHistory: LearningHistoryEvent[] = [];

  for (const evt of progress.history || []) {
    const normalizedTitle = (evt.title || '').trim().toLowerCase();
    const isOneTimeReward =
      evt.xpEarned > 0 &&
      ONE_TIME_HISTORY_PREFIXES.some((prefix) => normalizedTitle.startsWith(prefix));

    if (isOneTimeReward) {
      const canonicalTitle = normalizedTitle.replace(/^watched in-app video:/, 'watched full video:');
      const dedupeDetail = normalizedTitle.startsWith('ai tutor insight')
        ? `::${(evt.detail || '').trim().toLowerCase()}`
        : '';
      const dedupeKey = `${evt.type}::${canonicalTitle}${dedupeDetail}`;
      if (seenOneTimeKeys.has(dedupeKey)) {
        continue;
      }
      seenOneTimeKeys.add(dedupeKey);
    }

    cleanHistory.push(evt);
  }

  const simKeysCount = Math.min(REWARD_CAPS.MAX_SIMULATIONS, countCompletedByPrefix(uniqueCompleted, 'sim:'));
  const quizKeysCount = Math.min(REWARD_CAPS.MAX_QUIZZES, countCompletedByPrefix(uniqueCompleted, 'quiz:'));

  const sanitizedBase: LearnerProgressData = {
    ...progress,
    xp: Math.max(0, Math.floor(progress.xp || 0)),
    streakDays: Math.max(1, Math.floor(progress.streakDays || 1)),
    totalStudySeconds: Math.max(0, Math.floor(progress.totalStudySeconds || 0)),
    completedLessons: uniqueCompleted,
    flashcardsReviewed: uniqueFlashcards,
    simulationsRun: simKeysCount > 0 ? simKeysCount : Math.max(0, Math.floor(progress.simulationsRun || 0)),
    quizzesCompleted: quizKeysCount > 0 ? quizKeysCount : Math.max(0, Math.floor(progress.quizzesCompleted || 0)),
    earnedBadges: [],
    history: cleanHistory.slice(0, 40),
  };

  const verifiedBadges = evaluateEarnedBadges(sanitizedBase);
  const withBadges: LearnerProgressData = {
    ...sanitizedBase,
    earnedBadges: verifiedBadges,
  };
  const breakdown = computeReconciledXpBreakdown(withBadges);

  return {
    ...withBadges,
    xp: breakdown.totalVerifiedXp,
  };
}

