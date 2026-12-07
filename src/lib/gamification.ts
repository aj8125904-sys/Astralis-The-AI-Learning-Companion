import type { LearnerProgressData, TopicMasteryMap } from './identity';

export type BadgeTargetTab = 'simulation' | 'learn' | 'tutor' | 'quizzes';

export interface BadgeDefinition {
  id: string;
  name: string;
  criteriaText: string;
  target: number;
  unitLabel: string;
  xpBonus: number;
  actionTab: BadgeTargetTab;
  actionLabel: string;
}

export type BadgeStatusState = 'unlocked' | 'in_progress' | 'not_started';

export interface BadgeProgressSnapshot {
  current: number;
  target: number;
  remaining: number;
  pct: number;
  unlocked: boolean;
  status: BadgeStatusState;
  statusBadgeLabel: 'Unlocked' | 'In Progress' | 'Not Started';
  unitLabel: string;
  statusLine: string;
}

/**
 * 6 iconic, genuinely challenging badges — each with ONE simple, unmistakable goal
 * so learners always know exactly how much effort remains.
 */
export const BADGE_CATALOG: readonly BadgeDefinition[] = [
  {
    id: 'explorer-3d',
    name: '3D Citadel Explorer',
    criteriaText: 'Complete 10 unique 3D Binary Search scenarios (presets, obelisk clicks, or custom arrays)',
    target: 10,
    unitLabel: 'unique 3D runs',
    xpBonus: 200,
    actionTab: 'simulation',
    actionLabel: 'Open 3D Lab',
  },
  {
    id: 'concept-watcher',
    name: 'Interactive Lesson Scholar',
    criteriaText: 'Complete all 4 Interactive Reels or Full Videos and pass each 1-question concept check',
    target: 4,
    unitLabel: 'lessons',
    xpBonus: 180,
    actionTab: 'learn',
    actionLabel: 'Open Lessons',
  },
  {
    id: 'recall-master',
    name: '3D Recall Master',
    criteriaText: 'Flip and master all 8 unique 3D active-recall DSA flashcards',
    target: 8,
    unitLabel: 'unique cards',
    xpBonus: 200,
    actionTab: 'learn',
    actionLabel: 'Review Cards',
  },
  {
    id: 'socratic-thinker',
    name: 'Socratic Polymath',
    criteriaText: 'Ask 12 unique substantive questions to the AI Tutor (duplicates do not count)',
    target: 12,
    unitLabel: 'unique questions',
    xpBonus: 250,
    actionTab: 'tutor',
    actionLabel: 'Ask AI Tutor',
  },
  {
    id: 'quiz-champion',
    name: 'Quiz Champion',
    criteriaText: 'Pass 6 unique quizzes (4 core + 2 AI-generated) with ≥75% accuracy',
    target: 6,
    unitLabel: 'unique quizzes',
    xpBonus: 300,
    actionTab: 'quizzes',
    actionLabel: 'Take Quiz',
  },
  {
    id: 'streak-guardian',
    name: '10-Day Dedicated',
    criteriaText: 'Maintain a consistent 10-day daily study streak',
    target: 10,
    unitLabel: 'streak days',
    xpBonus: 400,
    actionTab: 'simulation',
    actionLabel: 'Study Today',
  },
] as const;

export interface RankTier {
  level: number;
  title: string;
  minXp: number;
  nextXp: number;
  nextTitle: string | null;
}

const RANK_TIERS: readonly RankTier[] = [
  { level: 1, title: 'Academy Initiate', minXp: 0, nextXp: 250, nextTitle: 'Search Voyager' },
  { level: 2, title: 'Search Voyager', minXp: 250, nextXp: 600, nextTitle: 'Logarithmic Tactician' },
  { level: 3, title: 'Logarithmic Tactician', minXp: 600, nextXp: 1100, nextTitle: 'Citadel Architect' },
  { level: 4, title: 'Citadel Architect', minXp: 1100, nextXp: 1800, nextTitle: 'Horizon Polymath' },
  { level: 5, title: 'Horizon Polymath', minXp: 1800, nextXp: 1800, nextTitle: null },
];

export function computeRankFromXp(xp: number): RankTier {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (safeXp >= tier.minXp) {
      current = tier;
    }
  }
  return current;
}

export function computeUpdatedStreak(
  lastStudyDate: string | undefined,
  currentStreak: number,
  todayIso: string
): number {
  if (!lastStudyDate) return Math.max(1, currentStreak);
  if (lastStudyDate === todayIso) return Math.max(1, currentStreak);

  const prev = new Date(`${lastStudyDate}T00:00:00Z`);
  const today = new Date(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(prev.getTime()) || Number.isNaN(today.getTime())) {
    return Math.max(1, currentStreak);
  }
  const diffDays = Math.round((today.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) {
    return Math.max(1, currentStreak) + 1;
  }
  if (diffDays > 1) {
    return 1;
  }
  return Math.max(1, currentStreak);
}

export function computeOverallMastery(mastery: TopicMasteryMap): number {
  const values = Object.values(mastery);
  if (values.length === 0) return 0;
  const total = values.reduce((acc, v) => acc + Math.max(0, Math.min(100, v)), 0);
  return Math.round(total / values.length);
}

const VALID_VIDEO_IDS = new Set([
  'video:MFhxShGxHWc',
  'video:fDKIpRe8GW4',
  'video:T98PIp4omUA',
  'video:KXJSjte_OAI',
]);

const VALID_FLASHCARD_IDS = new Set([
  'fc-1',
  'fc-2',
  'fc-3',
  'fc-4',
  'fc-5',
  'fc-6',
  'fc-7',
  'fc-8',
]);

export function countWatchedVideos(progress: LearnerProgressData): number {
  const unique = new Set<string>();
  for (const id of progress.completedLessons || []) {
    if (VALID_VIDEO_IDS.has(id)) {
      unique.add(id);
    }
  }
  return unique.size;
}

export function countReviewedFlashcards(progress: LearnerProgressData): number {
  const unique = new Set<string>();
  for (const id of progress.flashcardsReviewed || []) {
    if (VALID_FLASHCARD_IDS.has(id)) {
      unique.add(id);
    }
  }
  return unique.size;
}

export function countVerifiedTutorExchanges(progress: LearnerProgressData): number {
  const uniqueKeys = new Set(
    (progress.completedLessons || []).filter((id) => id.startsWith('tutor:'))
  );
  if (uniqueKeys.size > 0) return uniqueKeys.size;
  return (progress.tutorMessages || []).filter(
    (m) => m.role === 'assistant' && m.xpAwarded !== false && m.verdict !== 'Solution Reviewed'
  ).length;
}

export function getBadgeProgress(
  badge: BadgeDefinition,
  progress: LearnerProgressData
): BadgeProgressSnapshot {
  const tutorReplies = countVerifiedTutorExchanges(progress);
  const watchedVideos = countWatchedVideos(progress);
  const reviewedCards = countReviewedFlashcards(progress);
  const uniqueSimKeys = new Set(
    (progress.completedLessons || []).filter((id) => id.startsWith('sim:'))
  ).size;
  const uniqueQuizKeys = new Set(
    (progress.completedLessons || []).filter((id) => id.startsWith('quiz:'))
  ).size;

  let rawCurrent = 0;
  switch (badge.id) {
    case 'explorer-3d':
      rawCurrent = uniqueSimKeys > 0 ? uniqueSimKeys : progress.simulationsRun;
      break;
    case 'concept-watcher':
      rawCurrent = watchedVideos;
      break;
    case 'recall-master':
      rawCurrent = reviewedCards;
      break;
    case 'socratic-thinker':
      rawCurrent = tutorReplies;
      break;
    case 'quiz-champion':
      rawCurrent = uniqueQuizKeys > 0 ? uniqueQuizKeys : progress.quizzesCompleted;
      break;
    case 'streak-guardian':
      rawCurrent = progress.streakDays;
      break;
    default:
      rawCurrent = 0;
  }

  const meetsCriteria = rawCurrent >= badge.target;
  const unlocked = meetsCriteria || progress.earnedBadges.includes(badge.id);
  const clampedCurrent = unlocked ? badge.target : Math.min(rawCurrent, badge.target);
  const remaining = Math.max(0, badge.target - clampedCurrent);
  const pct = unlocked
    ? 100
    : Math.max(0, Math.min(99, Math.round((clampedCurrent / Math.max(1, badge.target)) * 100)));

  const singularUnit = badge.unitLabel
    .replace(/quizzes$/i, 'quiz')
    .replace(/lessons$/i, 'lesson')
    .replace(/runs$/i, 'run')
    .replace(/cards$/i, 'card')
    .replace(/questions$/i, 'question')
    .replace(/days$/i, 'day');

  const status: BadgeStatusState = unlocked
    ? 'unlocked'
    : clampedCurrent > 0
      ? 'in_progress'
      : 'not_started';
  const statusBadgeLabel: BadgeProgressSnapshot['statusBadgeLabel'] =
    status === 'unlocked'
      ? 'Unlocked'
      : status === 'in_progress'
        ? 'In Progress'
        : 'Not Started';

  const statusLine = unlocked
    ? 'Unlocked!'
    : clampedCurrent === 0
      ? `Start to unlock (${badge.target} ${badge.unitLabel})`
      : `${remaining} more ${remaining === 1 ? singularUnit : badge.unitLabel} to unlock`;

  return {
    current: clampedCurrent,
    target: badge.target,
    remaining,
    pct,
    unlocked,
    status,
    statusBadgeLabel,
    unitLabel: badge.unitLabel,
    statusLine,
  };
}

/**
 * Picks the single closest locked badge so the Dashboard can show a crystal-clear "Next Goal".
 */
export function getNextBadgeGoal(
  progress: LearnerProgressData
): { badge: BadgeDefinition; snap: BadgeProgressSnapshot } | null {
  const locked = BADGE_CATALOG.map((badge) => ({
    badge,
    snap: getBadgeProgress(badge, progress),
  })).filter((entry) => !entry.snap.unlocked);

  if (locked.length === 0) return null;
  const actionable = locked.filter((entry) => entry.badge.id !== 'streak-guardian');
  const pool = actionable.length > 0 ? actionable : locked;
  pool.sort((a, b) => b.snap.pct - a.snap.pct);
  return pool[0];
}

export function evaluateEarnedBadges(progress: LearnerProgressData): string[] {
  const validIds = new Set(BADGE_CATALOG.map((b) => b.id));
  const set = new Set<string>(progress.earnedBadges.filter((id) => validIds.has(id)));

  for (const badge of BADGE_CATALOG) {
    const snap = getBadgeProgress(badge, progress);
    if (snap.unlocked) {
      set.add(badge.id);
    }
  }

  return Array.from(set);
}

export function formatStudyDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
