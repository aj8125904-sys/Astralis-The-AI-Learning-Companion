import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Clock,
  Download,
  Flame,
  History,
  Radio,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { LearnerIdentity, LearnerProgressData } from '../lib/identity';
import { computeStudentAnalytics } from '../lib/analytics';
import { formatStudyDuration } from '../lib/gamification';
import type { WorkspaceTab } from './TopNav';
import type { LearnSubTab } from './ConceptAndFlashcardsSection';
import type { DashboardSubTab } from './DashboardSection';
import { LiveStudyClock } from './LiveStudyClock';

interface AnalyticsSectionProps {
  identity: LearnerIdentity;
  progress: LearnerProgressData;
  cloudSynced?: boolean;
  onSelectTab: (
    tab: WorkspaceTab,
    learnSubTab?: LearnSubTab,
    dashboardSubTab?: DashboardSubTab
  ) => void;
}

export function AnalyticsSection({
  identity,
  progress,
  cloudSynced = false,
  onSelectTab,
}: AnalyticsSectionProps) {
  const [exportedNote, setExportedNote] = useState<string | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const analytics = useMemo(() => computeStudentAnalytics(progress), [progress]);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current) {
        window.clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  const totalPillarXp = analytics.pillars.reduce((sum, p) => sum + p.earnedXp, 0);
  const recentMilestones = useMemo(
    () => (progress.history || []).filter((e) => e.xpEarned > 0).slice(0, 5),
    [progress.history]
  );

  const handleDownloadReport = () => {
    const report = {
      platform: 'ASTRALIS — The AI Learning Companion',
      exportedAt: new Date().toISOString(),
      syncMode: cloudSynced ? 'Real-Time Google Cloud Sync' : 'Real-Time Private Local Vault',
      learner: {
        name: identity.displayName,
        email: identity.email,
        rank: `Level ${analytics.rankLevel} · ${analytics.rankTitle}`,
      },
      summary: {
        totalVerifiedXp: analytics.totalXp,
        overallMasteryPct: analytics.overallMasteryPct,
        syllabusCompletionPct: analytics.syllabusCompletionPct,
        streakDays: progress.streakDays,
        studyDuration: formatStudyDuration(progress.totalStudySeconds),
        badgesUnlocked: `${analytics.unlockedBadgesCount}/${analytics.totalBadgesCount}`,
        quizzesPassed: `${analytics.quizPassedCount}/6`,
      },
      activityBreakdown: analytics.pillars.map((p) => ({
        activity: p.label,
        completed: `${p.completed}/${p.target}`,
        xpEarned: p.earnedXp,
        rule: p.rule,
      })),
      topicMastery: analytics.topics.map((t) => ({
        topic: t.label,
        masteryPct: t.mastery,
        status: t.status,
      })),
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = identity.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'scholar';
    link.href = url;
    link.download = `astralis-progress-${safeSlug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedNote('Verified progress report downloaded.');
    if (exportTimerRef.current) {
      window.clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = window.setTimeout(() => {
      setExportedNote(null);
      exportTimerRef.current = null;
    }, 3500);
  };

  // SVG circular gauge geometry
  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (analytics.syllabusCompletionPct / 100) * ringCircumference;

  return (
    <section id="analytics" data-testid="analytics-section" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Clean Header Bar */}
        <div className="yuga-card-dark p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.16em]">
              <span className="text-[#A8E27C] inline-flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5" />
                Student Progress Analytics
              </span>
              <span className="text-[#5BA4F5] inline-flex items-center gap-1 text-[11px]">
                <Radio className="w-3 h-3 text-[#A8E27C]" />
                {cloudSynced ? 'Live Cloud Sync' : 'Live Sync'} · Unique Data Only
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl text-[#F3F1E2] leading-tight">
              {identity.displayName}&rsquo;s Learning Report
            </h1>
            <p className="text-xs sm:text-sm text-[#A7B6D6]">
              Every metric updates in real time strictly from unique verified completions — repeats
              never add duplicate XP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadReport}
              data-testid="export-analytics-btn"
              className="px-4 py-2.5 rounded-xl bg-[#071535] hover:bg-[#143370] border border-[#3B64B3] hover:border-[#A8E27C] text-[#F3F1E2] font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#A8E27C]" />
              <span>Export Report</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectTab(
                  analytics.focusTopic.recommendedTab,
                  analytics.focusTopic.recommendedLearnSub
                )
              }
              className="yuga-btn-lime px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Practice {analytics.focusTopic.label}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {exportedNote && (
          <p
            role="status"
            className="rounded-xl bg-[#0F2F5E] border border-[#A8E27C] px-4 py-2.5 font-mono text-xs text-[#A8E27C]"
          >
            {exportedNote}
          </p>
        )}

        {/* 4 Simple Top KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#A8E27C]" />
              Verified Total XP
            </p>
            <p
              data-testid="analytics-total-xp"
              className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#A8E27C]"
            >
              {analytics.totalXp} XP
            </p>
            <p className="text-xs text-[#A7B6D6]">
              Level {analytics.rankLevel} · {analytics.rankTitle}
            </p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#5BA4F5]" />
              Overall Progress
            </p>
            <p
              data-testid="analytics-syllabus-pct"
              className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]"
            >
              {analytics.syllabusCompletionPct}%
            </p>
            <p className="text-xs text-[#A7B6D6]">Across 5 core activities</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#A8E27C]" />
              Badges &amp; Quizzes
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#5BA4F5]">
              {analytics.unlockedBadgesCount} / {analytics.totalBadgesCount}
            </p>
            <p className="text-xs text-[#A7B6D6]">
              {analytics.quizPassedCount}/6 quizzes passed (≥75%)
            </p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#5BA4F5]" />
              Live Study Time
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]">
              <LiveStudyClock baseSeconds={progress.totalStudySeconds} />
            </p>
            <p className="text-xs text-[#A8E27C] inline-flex items-center gap-1">
              <Flame className="w-3 h-3" />
              Day {Math.min(10, progress.streakDays)} of 10 streak
            </p>
          </div>
        </div>

        {/* Main 2-Column Visual Summary: Left = Verified Activity Breakdown | Right = Topic Mastery */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Verified Activity Progress & XP */}
          <div className="lg:col-span-7 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2B4C8A] pb-4">
              <div>
                <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">
                  Activity Progress &amp; Verified XP
                </h2>
                <p className="text-xs text-[#A7B6D6] mt-0.5">
                  Each unique item counts once — click any activity to continue.
                </p>
              </div>

              {/* Clean SVG Progress Ring */}
              <div className="flex items-center gap-3 shrink-0 bg-[#071535] border border-[#2B4C8A] rounded-xl px-3.5 py-2">
                <svg width="52" height="52" viewBox="0 0 108 108" aria-label="Overall syllabus progress">
                  <circle
                    cx="54"
                    cy="54"
                    r={ringRadius}
                    fill="none"
                    stroke="#1B3468"
                    strokeWidth="11"
                  />
                  <circle
                    cx="54"
                    cy="54"
                    r={ringRadius}
                    fill="none"
                    stroke="#A8E27C"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 54 54)"
                  />
                  <text
                    x="54"
                    y="60"
                    textAnchor="middle"
                    fill="#F3F1E2"
                    fontSize="21"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {analytics.syllabusCompletionPct}%
                  </text>
                </svg>
                <div className="font-mono text-[10px] uppercase leading-snug">
                  <span className="text-[#A8E27C] block font-semibold">Syllabus</span>
                  <span className="text-[#A7B6D6] block">
                    {analytics.unlockedBadgesCount}/{analytics.totalBadgesCount} Badges
                  </span>
                </div>
              </div>
            </div>

            {/* Proportional XP Share Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[#A7B6D6]">
                <span>Verified XP Share</span>
                <span className="text-[#A8E27C] tabular-nums">{totalPillarXp} XP exact total</span>
              </div>
              <div className="h-3 rounded-md overflow-hidden bg-[#071535] border border-[#2B4C8A] flex">
                {totalPillarXp === 0 ? (
                  <div className="w-full h-full bg-[#132959]" />
                ) : (
                  analytics.pillars
                    .filter((p) => p.earnedXp > 0)
                    .map((p) => (
                      <div
                        key={p.id}
                        title={`${p.label}: +${p.earnedXp} XP`}
                        style={{
                          width: `${Math.max(4, Math.round((p.earnedXp / totalPillarXp) * 100))}%`,
                          backgroundColor: p.accentColor,
                        }}
                        className="h-full border-r border-[#071535]"
                      />
                    ))
                )}
              </div>
            </div>

            {/* Clean Structured Activity Rows (No Duplicate Table Needed) */}
            <div className="space-y-3">
              {analytics.pillars.map((pillar) => (
                <div key={pillar.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pillar.accentColor }}
                      />
                      <span className="font-semibold text-[#F3F1E2] truncate">{pillar.label}</span>
                      <span className="font-mono text-[10px] text-[#8DA2CB] hidden sm:inline truncate">
                        · {pillar.rule}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums shrink-0 flex items-center gap-2.5">
                      <span className="text-[#D7E2FA]">
                        {pillar.completed}/{pillar.target}
                      </span>
                      <span className="text-[#A8E27C] font-semibold w-14 text-right">
                        +{pillar.earnedXp} XP
                      </span>
                      <button
                        type="button"
                        data-testid={`analytics-pillar-action-${pillar.id}`}
                        onClick={() =>
                          onSelectTab(
                            pillar.actionTab,
                            pillar.actionLearnSubTab,
                            pillar.actionDashboardSubTab
                          )
                        }
                        className="px-2 py-0.5 rounded-md bg-[#071535] hover:bg-[#153575] border border-[#365CA3] hover:border-[#A8E27C] text-[10px] uppercase text-[#D7E2FA] hover:text-[#A8E27C] cursor-pointer transition-colors"
                      >
                        {pillar.actionLabel}
                      </button>
                    </div>
                  </div>
                  <div className="h-2 bg-[#071535] border border-[#233E76]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${pillar.pct}%`,
                        backgroundColor: pillar.accentColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#2B4C8A] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#A7B6D6]">
              <span className="inline-flex items-center gap-1.5 text-[#A8E27C]">
                <ShieldCheck className="w-3.5 h-3.5" />
                100% synced · Repeated activities add 0 XP
              </span>
              <span className="tabular-nums text-[#F3F1E2] font-semibold">
                Verified Total = {analytics.totalXp} XP
              </span>
            </div>
          </div>

          {/* Right: 5-Topic Mastery + Next Step */}
          <div className="lg:col-span-5 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="border-b border-[#2B4C8A] pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">Topic Mastery</h2>
                  <p className="text-xs text-[#A7B6D6]">
                    Overall average: {analytics.overallMasteryPct}%
                  </p>
                </div>
                <Award className="w-6 h-6 text-[#A8E27C]" />
              </div>

              <div className="space-y-3.5">
                {analytics.topics.map((topic) => (
                  <div key={topic.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F3F1E2]">{topic.label}</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span
                          className={`text-[10px] uppercase ${
                            topic.status === 'Mastered'
                              ? 'text-[#A8E27C]'
                              : topic.status === 'In Progress'
                                ? 'text-[#5BA4F5]'
                                : 'text-[#8DA2CB]'
                          }`}
                        >
                          {topic.status}
                        </span>
                        <span className="text-[#F3F1E2] font-semibold w-9 text-right">
                          {topic.mastery}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                      <div
                        className={`h-full transition-all duration-300 ${
                          topic.status === 'Mastered' ? 'bg-[#A8E27C]' : 'bg-[#5BA4F5]'
                        }`}
                        style={{ width: `${topic.mastery}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#2B4C8A]">
              <div
                data-testid="analytics-strongest-topic"
                className="rounded-xl bg-[#071535] border border-[#A8E27C]/60 p-3.5 space-y-1"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#A8E27C]">
                  Strongest Topic
                </p>
                {analytics.hasAnyTopicProgress ? (
                  <>
                    <p className="text-sm font-semibold text-[#F3F1E2]">
                      {analytics.strongestTopic.label}
                    </p>
                    <p className="font-mono text-xs text-[#A7B6D6]">
                      {analytics.strongestTopic.mastery}% mastery
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-[#F3F1E2]">No Topic Started Yet</p>
                    <p className="font-mono text-xs text-[#8DA2CB]">
                      Complete any lab, lesson, or quiz
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-xl bg-[#071535] border border-[#5BA4F5]/70 p-3.5 space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                  Recommended Next
                </p>
                <p className="text-sm font-semibold text-[#F3F1E2]">
                  {analytics.focusTopic.label}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onSelectTab(
                      analytics.focusTopic.recommendedTab,
                      analytics.focusTopic.recommendedLearnSub
                    )
                  }
                  className="font-mono text-[11px] text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Start now</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Verified Milestones Feed (Real-Time Sync Proof) */}
        <div
          data-testid="analytics-live-feed"
          className="yuga-card-dark p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B4C8A] pb-3">
            <div>
              <h2 className="text-2xl text-[#F3F1E2] flex items-center gap-2">
                <History className="w-5 h-5 text-[#A8E27C]" />
                Latest Verified Activity (Live Sync)
              </h2>
              <p className="text-xs text-[#A7B6D6]">
                Only unique XP-earning milestones appear here — repeated runs are never synced.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="font-mono text-xs uppercase text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open Full Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentMilestones.length === 0 ? (
            <p className="text-sm text-[#A7B6D6] py-4 text-center">
              Fresh account ready! Complete a 3D Lab run, finish an Interactive Reel or Full Video,
              flip a flashcard, or pass a quiz — your live verified XP will sync here immediately.
            </p>
          ) : (
            <ul className="divide-y divide-[#1E386E]">
              {recentMilestones.map((evt) => (
                <li
                  key={evt.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <p className="text-[#F3F1E2] font-medium truncate">{evt.title}</p>
                    <p className="text-[11px] text-[#8DA2CB] truncate">{evt.detail}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#A8E27C] tabular-nums shrink-0">
                    +{evt.xpEarned} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
