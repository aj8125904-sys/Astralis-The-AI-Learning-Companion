import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Camera,
  Check,
  Clock,
  Cloud,
  Flame,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import type { LearnerIdentity, LearnerProgressData, TopicMasteryMap } from '../lib/identity';
import {
  BADGE_CATALOG,
  computeOverallMastery,
  computeRankFromXp,
  countReviewedFlashcards,
  countWatchedVideos,
  getBadgeProgress,
  getNextBadgeGoal,
} from '../lib/gamification';
import { LiveStudyClock } from './LiveStudyClock';
import { computeReconciledXpBreakdown } from '../lib/rewards';
import { HeroSection } from './HeroSection';
import { compressImageFileToDataUrl, LearnerAvatar } from './LearnerAvatar';
import type { WorkspaceTab } from './TopNav';
import type { LearnSubTab } from './ConceptAndFlashcardsSection';

export type DashboardSubTab = 'overview' | 'badges' | 'history';

interface DashboardSectionProps {
  identity: LearnerIdentity;
  progress: LearnerProgressData;
  initialSubTab?: DashboardSubTab;
  cloudSynced: boolean;
  cloudSyncError?: string | null;
  googleLoading?: boolean;
  onConnectGoogleSync?: () => Promise<void>;
  onDismissCloudSyncError?: () => void;
  onUpdateProfilePhoto?: (photoURL: string) => void;
  onResetProgress?: () => Promise<void>;
  onSelectTab: (
    tab: WorkspaceTab,
    learnSubTab?: LearnSubTab,
    dashboardSubTab?: DashboardSubTab
  ) => void;
  onReplayIntro: () => void;
}

const TOPIC_ROWS: { key: keyof TopicMasteryMap; label: string }[] = [
  { key: 'binary-search', label: 'Binary Search' },
  { key: 'linear-search', label: 'Linear Search' },
  { key: 'complexity', label: 'Complexity Analysis' },
  { key: 'divide-conquer', label: 'Divide & Conquer' },
  { key: 'trees-graphs', label: 'Trees & Holistic DSA' },
];

export function DashboardSection({
  identity,
  progress,
  initialSubTab = 'overview',
  cloudSynced,
  cloudSyncError,
  googleLoading = false,
  onConnectGoogleSync,
  onDismissCloudSyncError,
  onUpdateProfilePhoto,
  onResetProgress,
  onSelectTab,
  onReplayIntro,
}: DashboardSectionProps) {
  const [subTab, setSubTab] = useState<DashboardSubTab>(initialSubTab);
  const [photoUploadErr, setPhotoUploadErr] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const subTabAnchorRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleDashboardPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateProfilePhoto) return;
    setPhotoUploadErr(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      onUpdateProfilePhoto(dataUrl);
    } catch (err) {
      setPhotoUploadErr(err instanceof Error ? err.message : 'Could not update photo.');
    }
  };

  const handleConfirmReset = async () => {
    if (!onResetProgress || resetting) return;
    setResetting(true);
    try {
      await onResetProgress();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  const breakdown = computeReconciledXpBreakdown(progress);
  const verifiedXp = breakdown.totalVerifiedXp;
  const rank = computeRankFromXp(verifiedXp);
  const overallMastery = computeOverallMastery(progress.topicMastery);
  const isMaxRank = !rank.nextTitle;
  const xpRemainingToNextRank = Math.max(0, rank.nextXp - verifiedXp);
  const xpProgressPct = isMaxRank
    ? 100
    : Math.min(
        100,
        Math.round(((verifiedXp - rank.minXp) / Math.max(1, rank.nextXp - rank.minXp)) * 100)
      );

  const watchedVideos = countWatchedVideos(progress);
  const reviewedCards = countReviewedFlashcards(progress);
  const unlockedBadgesCount = breakdown.unlockedBadgeIds.length;
  const nextGoal = getNextBadgeGoal(progress);
  const streakTarget = BADGE_CATALOG.find((b) => b.id === 'streak-guardian')?.target ?? 10;

  const openBadgesView = () => {
    setSubTab('badges');
    window.requestAnimationFrame(() => {
      subTabAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const jumpToWorkspaceTab = (tab: WorkspaceTab, badgeId?: string) => {
    const learnSub: LearnSubTab | undefined =
      tab === 'learn'
        ? badgeId === 'recall-master'
          ? 'concept'
          : 'videos'
        : undefined;
    onSelectTab(tab, learnSub);
  };

  return (
    <section id="dashboard" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Compact Cinematic Command Banner */}
        <HeroSection
          identity={identity}
          onSelectTab={onSelectTab}
          onReplayIntro={onReplayIntro}
        />

        {/* 4-Column Live KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6]">
              Overall Mastery
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#A8E27C]">
              {overallMastery}%
            </p>
            <p className="text-xs text-[#A7B6D6]">Across 5 CS topics</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
              Study Time
            </p>
            <p
              data-testid="live-study-timer"
              className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]"
            >
              <LiveStudyClock baseSeconds={progress.totalStudySeconds} />
            </p>
            <p className="text-xs text-[#A7B6D6]">Live real-time sync</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              Daily Streak
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]">
              {progress.streakDays} {progress.streakDays === 1 ? 'Day' : 'Days'}
            </p>
            <p className="text-xs text-[#A7B6D6]">Goal: {streakTarget} consecutive days</p>
          </div>

          <button
            type="button"
            onClick={openBadgesView}
            data-testid="kpi-badges-button"
            className="yuga-card-dark p-4 sm:p-5 space-y-1 text-left cursor-pointer hover:border-[#A8E27C] transition-colors group min-w-0"
          >
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              Verified XP &amp; Badges
            </p>
            <p
              data-testid="dashboard-total-xp"
              className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#5BA4F5]"
            >
              {verifiedXp} XP
            </p>
            <p className="text-xs text-[#A8E27C] tabular-nums inline-flex items-center gap-1 group-hover:underline">
              <span>
                {unlockedBadgesCount} of {BADGE_CATALOG.length} badges
              </span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </p>
          </button>
        </div>

        {/* Clean 3-Tab Profile Switcher + Sync Strip */}
        <div
          ref={subTabAnchorRef}
          className="scroll-mt-20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-y border-[#2B4C8A] py-3.5"
        >
          <div
            role="tablist"
            aria-label="Learner profile views"
            className="inline-flex flex-wrap max-w-full rounded-xl border border-[#365CA3]/80 bg-[#071535] p-1 gap-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'overview'}
              onClick={() => setSubTab('overview')}
              className={`px-3 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'overview'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              Profile &amp; Mastery
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'badges'}
              onClick={openBadgesView}
              className={`px-3 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'badges'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>
                Badges ({unlockedBadgesCount}/{BADGE_CATALOG.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'history'}
              onClick={() => setSubTab('history')}
              className={`px-3 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Activity Log ({progress.history.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[11px] text-[#D7E2FA] inline-flex items-center gap-1.5">
              {cloudSynced ? (
                <Cloud className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
              )}
              {cloudSynced ? 'Live Cloud Sync' : 'Private Local Vault'}
            </span>
            {!cloudSynced && onConnectGoogleSync && (
              <button
                type="button"
                data-testid="dashboard-google-sync-btn"
                disabled={googleLoading}
                onClick={() => void onConnectGoogleSync()}
                className="px-3.5 py-1.5 rounded-xl bg-[#F5F3E7] hover:bg-[#FFFFFF] text-[#0B1F4B] border border-[#CFC7AD] font-mono text-[11px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {googleLoading ? 'Connecting...' : 'Sync with Google'}
              </button>
            )}
          </div>
        </div>

        {/* Visible Google Cloud Sync feedback alert (never fails silently) */}
        {cloudSyncError && !cloudSynced && (
          <div
            role="alert"
            data-testid="dashboard-cloud-sync-error"
            className="rounded-xl bg-[#3B1221] border border-[#F87171] px-4 py-3 text-xs text-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 kshitij-fade-slide"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{cloudSyncError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {onConnectGoogleSync && (
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void onConnectGoogleSync()}
                  className="px-3 py-1.5 rounded-lg bg-[#F87171] hover:bg-[#FCA5A5] text-[#0B1F4B] font-mono text-[11px] font-semibold uppercase cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? 'Retrying...' : 'Retry Sync'}
                </button>
              )}
              {onDismissCloudSyncError && (
                <button
                  type="button"
                  aria-label="Dismiss Google sync notice"
                  onClick={onDismissCloudSyncError}
                  className="p-1.5 rounded-lg border border-[#F87171]/60 text-[#FECACA] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 1: SIMPLE, STRUCTURED PROFILE & MASTERY */}
        {subTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch kshitij-fade-slide">
            {/* Left: Clean 5-Topic Mastery + Next Step */}
            <div className="lg:col-span-7 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B4C8A] pb-3">
                  <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">Topic Mastery</h2>
                  <button
                    type="button"
                    onClick={() => onSelectTab('analytics')}
                    className="font-mono text-xs text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Full Analytics</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-4">
                  {TOPIC_ROWS.map((row) => {
                    const val = progress.topicMastery[row.key] || 0;
                    return (
                      <div key={row.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#F3F1E2]">{row.label}</span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#A8E27C]">
                            {val}%
                          </span>
                        </div>
                        <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                          <div
                            className="h-full bg-[#A8E27C] transition-all duration-300"
                            style={{ width: `${Math.min(100, val)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Single Clear Next Goal Card */}
              <div className="rounded-xl bg-[#071535] border border-[#365CA3]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {nextGoal ? (
                  <>
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                        Next Badge · +{nextGoal.badge.xpBonus} XP
                      </p>
                      <p className="text-sm font-semibold text-[#F3F1E2]">
                        {nextGoal.badge.name}{' '}
                        <span className="font-mono text-xs font-normal text-[#5BA4F5] tabular-nums">
                          ({nextGoal.snap.current}/{nextGoal.snap.target})
                        </span>
                      </p>
                      <p className="text-xs text-[#A7B6D6]">{nextGoal.snap.statusLine}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToWorkspaceTab(nextGoal.badge.actionTab, nextGoal.badge.id)}
                      className="yuga-btn-lime px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <span>{nextGoal.badge.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full gap-3">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                        All Badges Unlocked
                      </p>
                      <p className="text-sm font-semibold text-[#F3F1E2]">
                        You unlocked all {BADGE_CATALOG.length} mastery badges!
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openBadgesView}
                      className="yuga-btn-lime px-3.5 py-2 font-mono text-xs font-semibold uppercase cursor-pointer"
                    >
                      View Badges
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Clean Student Profile + 4 Activity Counters + 10-Day Streak */}
            <div className="lg:col-span-5 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4 min-w-0">
                  <LearnerAvatar identity={identity} size="xl" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-mono text-xs uppercase tracking-wider text-[#A8E27C]">
                      Level {rank.level} of 5
                    </p>
                    <h3 className="text-3xl text-[#F3F1E2] leading-none truncate">{rank.title}</h3>
                    <p className="font-mono text-xs text-[#A7B6D6] tabular-nums">
                      {isMaxRank
                        ? 'Top Rank Reached'
                        : `${xpRemainingToNextRank} XP to ${rank.nextTitle}`}
                    </p>
                  </div>
                </div>
                {onUpdateProfilePhoto && (
                  <>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      aria-label="Update learner profile photo"
                      className="px-2.5 py-1.5 rounded-lg bg-[#071535] hover:bg-[#143370] border border-[#365CA3] hover:border-[#A8E27C] font-mono text-[10px] uppercase tracking-wider text-[#D7E2FA] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      <Camera className="w-3 h-3 text-[#A8E27C]" />
                      <span>Photo</span>
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleDashboardPhotoChange}
                      className="hidden"
                    />
                  </>
                )}
              </div>
              {photoUploadErr && (
                <p role="alert" className="text-xs text-[#FCA5A5]">
                  {photoUploadErr}
                </p>
              )}

              {/* 5 Crisp Unique Activity Counters (100% synced with Badges & Analytics) */}
              <div className="grid grid-cols-5 gap-1 border-y border-[#2B4C8A] py-3.5 text-center">
                <div className="min-w-0 px-0.5">
                  <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#F3F1E2]">
                    {Math.min(10, breakdown.uniqueSims)}/10
                  </p>
                  <p className="font-mono text-[9px] sm:text-[10px] uppercase text-[#A7B6D6] truncate">3D Runs</p>
                </div>
                <div className="border-l border-[#2B4C8A] min-w-0 px-0.5">
                  <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#A8E27C]">
                    {watchedVideos}/4
                  </p>
                  <p className="font-mono text-[9px] sm:text-[10px] uppercase text-[#A7B6D6] truncate">Lessons</p>
                </div>
                <div className="border-l border-[#2B4C8A] min-w-0 px-0.5">
                  <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#F3F1E2]">
                    {reviewedCards}/8
                  </p>
                  <p className="font-mono text-[9px] sm:text-[10px] uppercase text-[#A7B6D6] truncate">Cards</p>
                </div>
                <div className="border-l border-[#2B4C8A] min-w-0 px-0.5">
                  <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#5BA4F5]">
                    {Math.min(6, breakdown.uniqueQuizzes)}/6
                  </p>
                  <p className="font-mono text-[9px] sm:text-[10px] uppercase text-[#A7B6D6] truncate">Quizzes</p>
                </div>
                <div className="border-l border-[#2B4C8A] min-w-0 px-0.5">
                  <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#FDE68A]">
                    {Math.min(12, breakdown.uniqueTutor)}/12
                  </p>
                  <p className="font-mono text-[9px] sm:text-[10px] uppercase text-[#A7B6D6] truncate">Tutor</p>
                </div>
              </div>

              {/* Simplified 10-Day Study Streak */}
              <div
                data-testid="streak-roadmap"
                className="rounded-xl bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2] font-semibold inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#A8E27C]" />
                    10-Day Study Streak
                  </span>
                  <span className="font-mono text-[11px] text-[#A8E27C] font-semibold tabular-nums">
                    Day {Math.min(streakTarget, progress.streakDays)} / {streakTarget}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: streakTarget }, (_, idx) => {
                    const dayNum = idx + 1;
                    const clampedStreak = Math.min(streakTarget, progress.streakDays);
                    const isCompleted =
                      dayNum < clampedStreak ||
                      (dayNum === streakTarget && progress.streakDays >= streakTarget);
                    const isToday = dayNum === clampedStreak && !isCompleted;
                    const isFinalMilestone = dayNum === streakTarget;

                    return (
                      <div
                        key={`streak-day-${dayNum}`}
                        className={`px-1.5 py-1.5 rounded-lg border flex flex-col items-center justify-center text-center ${
                          isToday
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-bold'
                            : isCompleted
                              ? 'bg-[#123368] text-[#A8E27C] border-[#A8E27C]/70'
                              : isFinalMilestone
                                ? 'bg-[#0C214F] text-[#F3F1E2] border-[#5BA4F5]'
                                : 'bg-[#09183B] text-[#7D95C4] border-[#233E76]'
                        }`}
                      >
                        <span className="font-mono text-[11px] leading-tight">Day {dayNum}</span>
                        <span className="font-mono text-[9px] uppercase mt-0.5 inline-flex items-center gap-0.5">
                          {isCompleted ? (
                            <>
                              <Check className="w-2.5 h-2.5" />
                              <span>Done</span>
                            </>
                          ) : isToday ? (
                            <span>Today</span>
                          ) : isFinalMilestone ? (
                            <span>+400 XP</span>
                          ) : (
                            <span>Next</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Clean Rank Progress Bar */}
              <div className="space-y-1.5">
                <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                  <div
                    className="h-full bg-[#5BA4F5] transition-all duration-300"
                    style={{ width: `${xpProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A7B6D6] tabular-nums">{verifiedXp} Verified XP</span>
                  <button
                    type="button"
                    onClick={openBadgesView}
                    data-testid="overview-view-badges"
                    className="font-mono text-xs text-[#A8E27C] hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <span>All {BADGE_CATALOG.length} Badges</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 2: CLEAN, SIMPLE STUDENT BADGES (6 CLEAR MILESTONES) */}
        {subTab === 'badges' && (
          <div data-testid="badges-panel" className="space-y-4 kshitij-fade-slide">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">Student Badges</h2>
                <p className="text-xs text-[#A7B6D6]">
                  Complete unique activities to unlock each badge — repeats never add extra progress.
                </p>
              </div>
              <span className="font-mono text-xs text-[#A8E27C] tabular-nums font-semibold">
                {unlockedBadgesCount} / {BADGE_CATALOG.length} Unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BADGE_CATALOG.map((badge) => {
                const snap = getBadgeProgress(badge, progress);
                const isUnlocked = snap.status === 'unlocked';
                const isInProgress = snap.status === 'in_progress';
                return (
                  <div
                    key={badge.id}
                    data-testid={`badge-card-${badge.id}`}
                    className={`p-5 rounded-2xl border transition-colors flex flex-col justify-between gap-4 ${
                      isUnlocked
                        ? 'bg-gradient-to-b from-[#163A7D] to-[#112A60] border-[#A8E27C]'
                        : isInProgress
                          ? 'bg-[#0C214F] border-[#5BA4F5]/70'
                          : 'bg-[#09183B] border-[#2B4C8A]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                          isUnlocked
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#7FC94E]'
                            : isInProgress
                              ? 'bg-[#123368] text-[#5BA4F5] border-[#5BA4F5]/80'
                              : 'bg-[#071535] text-[#6B80AE] border-[#2B4C8A]'
                        }`}
                      >
                        {isUnlocked ? (
                          <Award className="w-5 h-5" />
                        ) : isInProgress ? (
                          <Flame className="w-4 h-4" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase">
                          <span
                            data-testid={`badge-status-${badge.id}`}
                            className={
                              isUnlocked
                                ? 'text-[#A8E27C] font-semibold'
                                : isInProgress
                                  ? 'text-[#5BA4F5] font-semibold'
                                  : 'text-[#8DA2CB]'
                            }
                          >
                            {snap.statusBadgeLabel}
                          </span>
                          <span className="text-[#A8E27C] tabular-nums font-semibold">
                            +{badge.xpBonus} XP
                          </span>
                        </div>
                        <h3 className="font-yuga-display text-2xl text-[#F3F1E2] leading-none">
                          {badge.name}
                        </h3>
                        <p className="text-xs text-[#A7B6D6] leading-snug">{badge.criteriaText}</p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#1F3A73]">
                      <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                        <span className="text-[#D7E2FA]">
                          {snap.current} / {snap.target} {snap.unitLabel}
                        </span>
                        <span
                          className={
                            isUnlocked
                              ? 'text-[#A8E27C] font-semibold'
                              : isInProgress
                                ? 'text-[#5BA4F5] font-semibold'
                                : 'text-[#8DA2CB]'
                          }
                        >
                          {snap.pct}%
                        </span>
                      </div>
                      <div className="h-2 bg-[#071535] border border-[#2B4C8A]">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isUnlocked ? 'bg-[#A8E27C]' : 'bg-[#5BA4F5]'
                          }`}
                          style={{ width: `${snap.pct}%` }}
                        />
                      </div>
                      {!isUnlocked && (
                        <div className="flex items-center justify-between pt-1 gap-2">
                          <span className="font-mono text-[11px] text-[#8DA2CB] tabular-nums">
                            {isInProgress
                              ? `${snap.remaining} remaining`
                              : `Not started yet · ${snap.target} ${snap.unitLabel}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToWorkspaceTab(badge.actionTab, badge.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#071535] hover:bg-[#13336D] border border-[#2B4C8A] hover:border-[#A8E27C] text-[#F3F1E2] font-mono text-[11px] uppercase inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>{badge.actionLabel}</span>
                            <ArrowRight className="w-3 h-3 text-[#A8E27C]" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SUB-TAB 3: SIMPLE, VERIFIED ACTIVITY LOG + FRESH RESET */}
        {subTab === 'history' && (
          <div
            data-testid="history-ledger"
            className="yuga-card-dark p-6 space-y-4 kshitij-fade-slide"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B4C8A] pb-3">
              <div>
                <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">Student Activity Log</h2>
                <p className="text-xs text-[#A7B6D6]">
                  Live record for {identity.displayName} — every unique completed item is recorded
                  once.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right font-mono text-xs tabular-nums">
                  <span className="text-[#A8E27C] block font-semibold">{verifiedXp} Total XP</span>
                  <span className="text-[#8DA2CB]">
                    {progress.history.length}{' '}
                    {progress.history.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                {onResetProgress && !confirmReset && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    data-testid="reset-progress-btn"
                    className="px-3 py-1.5 rounded-lg bg-[#071535] hover:bg-[#3B1221] border border-[#365CA3] hover:border-[#F87171] text-[#D7E2FA] hover:text-[#FECACA] font-mono text-[11px] uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Fresh</span>
                  </button>
                )}
              </div>
            </div>

            {confirmReset && onResetProgress && (
              <div
                role="alert"
                className="rounded-xl bg-[#2A1022] border border-[#F87171] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <span className="text-[#FECACA]">
                  Clear all XP, badges, and activity history for {identity.displayName} and start
                  fresh from 0?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => void handleConfirmReset()}
                    data-testid="confirm-reset-progress-btn"
                    className="px-3 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white font-mono text-[11px] font-semibold uppercase cursor-pointer disabled:opacity-50"
                  >
                    {resetting ? 'Resetting...' : 'Yes, Start Fresh'}
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#071535] border border-[#365CA3] text-[#D7E2FA] font-mono text-[11px] uppercase cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {progress.history.length === 0 ? (
              <p className="text-sm text-[#A7B6D6] py-8 text-center">
                Fresh profile ready! Complete a 3D Lab run, finish an Interactive Reel or Full Video,
                flip flashcards, pass a quiz, or ask the AI Tutor — every unique milestone syncs here
                automatically.
              </p>
            ) : (
              <ul className="divide-y divide-[#2B4C8A]">
                {progress.history.slice(0, 25).map((evt) => {
                  const lowerTitle = evt.title.toLowerCase();
                  const categoryLabel =
                    evt.type === 'badge'
                      ? 'BADGE'
                      : evt.type === 'simulation'
                        ? '3D LAB'
                        : evt.type === 'quiz'
                          ? 'QUIZ'
                          : evt.type === 'tutor'
                            ? 'TUTOR'
                            : lowerTitle.includes('video') || lowerTitle.includes('lesson')
                              ? 'LESSON'
                              : 'CARD';
                  const formattedTime = (() => {
                    const d = new Date(evt.createdAt);
                    if (Number.isNaN(d.getTime())) return '';
                    return d.toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                  })();

                  return (
                    <li
                      key={evt.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-[#071535] border border-[#365CA3] font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                            {categoryLabel}
                          </span>
                          <p className="text-[#F3F1E2] font-medium">{evt.title}</p>
                        </div>
                        <p className="text-xs text-[#A7B6D6]">{evt.detail}</p>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-0.5 shrink-0 font-mono text-xs tabular-nums">
                        <span
                          className={
                            evt.xpEarned > 0
                              ? 'text-[#A8E27C] font-semibold'
                              : 'text-[#8DA2CB]'
                          }
                        >
                          {evt.xpEarned > 0 ? `+${evt.xpEarned} XP` : '0 XP (Attempt)'}
                        </span>
                        {formattedTime && (
                          <span className="text-[10px] text-[#7D95C4]">{formattedTime}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Clean Cloud Sync Footer */}
            <div className="pt-4 border-t border-[#2B4C8A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-xs text-[#A7B6D6]">
                {cloudSynced ? (
                  <Cloud className="w-4 h-4 text-[#A8E27C] shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#5BA4F5] shrink-0 mt-0.5" />
                )}
                <span>
                  {cloudSynced
                    ? `Real-time Google Cloud Sync active for ${identity.email}.`
                    : 'Saved in your Private Local Vault. Connect Google to sync across devices.'}
                </span>
              </div>
              {!cloudSynced && onConnectGoogleSync && (
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void onConnectGoogleSync()}
                  data-testid="history-google-sync-btn"
                  className="px-4 py-2 rounded-xl bg-[#F5F3E7] hover:bg-[#FFFFFF] text-[#0B1F4B] border border-[#CFC7AD] font-mono text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? 'Connecting...' : 'Sync with Google'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
