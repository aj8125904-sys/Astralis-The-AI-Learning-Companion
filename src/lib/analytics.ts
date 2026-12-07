import type { LearnerProgressData, TopicMasteryMap } from './identity';
import {
  BADGE_CATALOG,
  computeOverallMastery,
  computeRankFromXp,
} from './gamification';
import { computeReconciledXpBreakdown } from './rewards';
import type { WorkspaceTab } from '../components/TopNav';
import type { LearnSubTab } from '../components/ConceptAndFlashcardsSection';

export interface ActivityPillarAnalytics {
  id: 'simulation' | 'videos' | 'flashcards' | 'quizzes' | 'tutor' | 'badges';
  label: string;
  rule: string;
  completed: number;
  target: number;
  pct: number;
  earnedXp: number;
  accentColor: string;
  actionTab: WorkspaceTab;
  actionLearnSubTab?: LearnSubTab;
  actionDashboardSubTab?: 'overview' | 'badges' | 'history';
  actionLabel: string;
}

export interface TopicAnalyticsRow {
  key: keyof TopicMasteryMap;
  label: string;
  mastery: number;
  status: 'Mastered' | 'In Progress' | 'Not Started';
  recommendedTab: WorkspaceTab;
  recommendedLearnSub?: LearnSubTab;
}

export interface StudentAnalyticsSummary {
  totalXp: number;
  rankLevel: number;
  rankTitle: string;
  nextRankTitle: string | null;
  xpToNextRank: number;
  overallMasteryPct: number;
  syllabusCompletionPct: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  quizPassedCount: number;
  quizAttemptCount: number;
  quizPassRatePct: number;
  avgXpPerMilestone: number;
  hasAnyTopicProgress: boolean;
  pillars: ActivityPillarAnalytics[];
  topics: TopicAnalyticsRow[];
  strongestTopic: TopicAnalyticsRow;
  focusTopic: TopicAnalyticsRow;
}

const TOPIC_META: {
  key: keyof TopicMasteryMap;
  label: string;
  recommendedTab: WorkspaceTab;
  recommendedLearnSub?: LearnSubTab;
}[] = [
  { key: 'binary-search', label: 'Binary Search', recommendedTab: 'simulation' },
  { key: 'linear-search', label: 'Linear Search', recommendedTab: 'quizzes' },
  { key: 'complexity', label: 'Complexity Analysis', recommendedTab: 'learn', recommendedLearnSub: 'videos' },
  { key: 'divide-conquer', label: 'Divide & Conquer', recommendedTab: 'learn', recommendedLearnSub: 'path' },
  { key: 'trees-graphs', label: 'Trees & Holistic DSA', recommendedTab: 'tutor' },
];

export function computeStudentAnalytics(progress: LearnerProgressData): StudentAnalyticsSummary {
  const breakdown = computeReconciledXpBreakdown(progress);
  const totalXp = breakdown.totalVerifiedXp;
  const rank = computeRankFromXp(totalXp);
  const overallMasteryPct = computeOverallMastery(progress.topicMastery);

  const pillars: ActivityPillarAnalytics[] = [
    {
      id: 'simulation',
      label: '3D Binary Search Lab',
      rule: '+40 XP once per unique scenario',
      completed: Math.min(10, breakdown.uniqueSims),
      target: 10,
      pct: Math.min(100, Math.round((Math.min(10, breakdown.uniqueSims) / 10) * 100)),
      earnedXp: breakdown.simXp,
      accentColor: '#A8E27C',
      actionTab: 'simulation',
      actionLabel: 'Open Lab',
    },
    {
      id: 'videos',
      label: 'Interactive Reels & Videos',
      rule: '+25 XP once (Reel or Video + check)',
      completed: breakdown.uniqueVideos,
      target: 4,
      pct: Math.min(100, Math.round((breakdown.uniqueVideos / 4) * 100)),
      earnedXp: breakdown.videoXp,
      accentColor: '#5BA4F5',
      actionTab: 'learn',
      actionLearnSubTab: 'videos',
      actionLabel: 'Lessons',
    },
    {
      id: 'flashcards',
      label: '3D Flashcards',
      rule: '+15 XP once per unique card',
      completed: breakdown.uniqueCards,
      target: 8,
      pct: Math.min(100, Math.round((breakdown.uniqueCards / 8) * 100)),
      earnedXp: breakdown.cardXp,
      accentColor: '#67E8F9',
      actionTab: 'learn',
      actionLearnSubTab: 'concept',
      actionLabel: 'Cards',
    },
    {
      id: 'quizzes',
      label: 'Mastery Quizzes',
      rule: '+40–120 XP once per passed quiz',
      completed: Math.min(6, breakdown.uniqueQuizzes),
      target: 6,
      pct: Math.min(100, Math.round((Math.min(6, breakdown.uniqueQuizzes) / 6) * 100)),
      earnedXp: breakdown.quizXp,
      accentColor: '#C4B5FD',
      actionTab: 'quizzes',
      actionLabel: 'Quiz',
    },
    {
      id: 'tutor',
      label: 'AI Tutor Questions',
      rule: '+25 XP once per unique question',
      completed: Math.min(12, breakdown.uniqueTutor),
      target: 12,
      pct: Math.min(100, Math.round((Math.min(12, breakdown.uniqueTutor) / 12) * 100)),
      earnedXp: breakdown.tutorXp,
      accentColor: '#FDE68A',
      actionTab: 'tutor',
      actionLabel: 'Tutor',
    },
    {
      id: 'badges',
      label: 'Mastery Badges',
      rule: 'One-time bonus per unlocked badge',
      completed: breakdown.unlockedBadgeIds.length,
      target: BADGE_CATALOG.length,
      pct: Math.min(100, Math.round((breakdown.unlockedBadgeIds.length / BADGE_CATALOG.length) * 100)),
      earnedXp: breakdown.badgeXp,
      accentColor: '#34D399',
      actionTab: 'dashboard',
      actionDashboardSubTab: 'badges',
      actionLabel: 'Badges',
    },
  ];

  // Syllabus completion across the 5 core learning activities (excluding bonus badge row)
  const corePillars = pillars.slice(0, 5);
  const syllabusCompletionPct = Math.round(
    corePillars.reduce((sum, p) => sum + p.pct, 0) / corePillars.length
  );

  const topics: TopicAnalyticsRow[] = TOPIC_META.map((t) => {
    const mastery = Math.max(0, Math.min(100, Math.round(progress.topicMastery[t.key] || 0)));
    const status: TopicAnalyticsRow['status'] =
      mastery >= 75 ? 'Mastered' : mastery > 0 ? 'In Progress' : 'Not Started';
    return {
      key: t.key,
      label: t.label,
      mastery,
      status,
      recommendedTab: t.recommendedTab,
      recommendedLearnSub: t.recommendedLearnSub,
    };
  });

  const sortedByMastery = [...topics].sort((a, b) => b.mastery - a.mastery);
  const strongestTopic = sortedByMastery[0];
  const allZero = topics.every((t) => t.mastery === 0);
  const focusTopic = allZero ? topics[0] : sortedByMastery[sortedByMastery.length - 1];

  const quizHistoryEvents = (progress.history || []).filter((e) => e.type === 'quiz');
  const quizAttemptCount = Math.max(breakdown.uniqueQuizzes, quizHistoryEvents.length);
  const quizPassRatePct =
    quizAttemptCount > 0
      ? Math.min(100, Math.round((breakdown.uniqueQuizzes / quizAttemptCount) * 100))
      : 0;

  const positiveMilestones = (progress.history || []).filter((e) => e.xpEarned > 0);
  const avgXpPerMilestone =
    positiveMilestones.length > 0
      ? Math.round(
          positiveMilestones.reduce((s, e) => s + e.xpEarned, 0) / positiveMilestones.length
        )
      : 0;

  return {
    totalXp,
    rankLevel: rank.level,
    rankTitle: rank.title,
    nextRankTitle: rank.nextTitle,
    xpToNextRank: Math.max(0, rank.nextXp - totalXp),
    overallMasteryPct,
    syllabusCompletionPct,
    unlockedBadgesCount: breakdown.unlockedBadgeIds.length,
    totalBadgesCount: BADGE_CATALOG.length,
    quizPassedCount: breakdown.uniqueQuizzes,
    quizAttemptCount,
    quizPassRatePct,
    avgXpPerMilestone,
    hasAnyTopicProgress: !allZero,
    pillars,
    topics,
    strongestTopic,
    focusTopic,
  };
}
