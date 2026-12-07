import React from 'react';
import {
  BarChart3,
  BookOpen,
  Box,
  ClipboardCheck,
  LayoutDashboard,
  MessageSquareCode,
  Play,
} from 'lucide-react';
import { AI_COMPANIONS } from '../data/companions';
import type { LearnerProgressData } from '../lib/identity';
import { BADGE_CATALOG } from '../lib/gamification';
import { computeStudentAnalytics } from '../lib/analytics';
import { computeReconciledXpBreakdown } from '../lib/rewards';
import type { WorkspaceTab } from './TopNav';

interface WorkspaceColumnNavProps {
  activeTab: WorkspaceTab;
  progress: LearnerProgressData;
  onSelectTab: (tab: WorkspaceTab) => void;
  onReplayIntro: () => void;
}

interface ColumnTabDef {
  id: WorkspaceTab;
  index: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  companionIndex: number;
}

const COLUMN_TABS: readonly ColumnTabDef[] = [
  {
    id: 'dashboard',
    index: '01',
    label: 'Dashboard',
    subtitle: 'Profile, Badges & Activity',
    icon: LayoutDashboard,
    companionIndex: 0,
  },
  {
    id: 'analytics',
    index: '02',
    label: 'Analytics',
    subtitle: 'Live XP & Progress Report',
    icon: BarChart3,
    companionIndex: 2,
  },
  {
    id: 'simulation',
    index: '03',
    label: '3D Lab',
    subtitle: 'Binary Search Citadel',
    icon: Box,
    companionIndex: 1,
  },
  {
    id: 'learn',
    index: '04',
    label: 'Learn Hub',
    subtitle: 'Reels, Cards & CS Path',
    icon: BookOpen,
    companionIndex: 1,
  },
  {
    id: 'tutor',
    index: '05',
    label: 'AI Tutor',
    subtitle: 'Socratic & Holistic CS',
    icon: MessageSquareCode,
    companionIndex: 0,
  },
  {
    id: 'quizzes',
    index: '06',
    label: 'Quizzes',
    subtitle: 'Graded Mastery Trials',
    icon: ClipboardCheck,
    companionIndex: 2,
  },
] as const;

export function WorkspaceColumnNav({
  activeTab,
  progress,
  onSelectTab,
  onReplayIntro,
}: WorkspaceColumnNavProps) {
  const breakdown = computeReconciledXpBreakdown(progress);
  const analytics = computeStudentAnalytics(progress);
  const activeDef = COLUMN_TABS.find((t) => t.id === activeTab) || COLUMN_TABS[0];
  const activeCompanion = AI_COMPANIONS[activeDef.companionIndex];

  const getTabMeta = (id: WorkspaceTab): string => {
    switch (id) {
      case 'dashboard':
        return `${breakdown.unlockedBadgeIds.length}/${BADGE_CATALOG.length}`;
      case 'analytics':
        return `${analytics.syllabusCompletionPct}%`;
      case 'simulation':
        return `${Math.min(10, breakdown.uniqueSims)}/10`;
      case 'learn':
        return `${breakdown.uniqueVideos}/4`;
      case 'tutor':
        return `${Math.min(12, breakdown.uniqueTutor)}/12`;
      case 'quizzes':
        return `${Math.min(6, breakdown.uniqueQuizzes)}/6`;
    }
  };

  return (
    <aside
      aria-label="Workspace column navigation"
      data-testid="workspace-column-nav"
      className="hidden lg:flex w-60 xl:w-64 shrink-0 sticky top-16 h-[calc(100vh-4rem)] flex-col justify-between bg-[#071535]/94 border-r border-[#2B4C8A] px-3.5 py-5 z-20"
    >
      <div className="space-y-4">
        <div className="px-2 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#A7B6D6]">
            Workspace Tabs
          </span>
          <span className="font-mono text-[10px] text-[#A8E27C] tabular-nums">
            {activeDef.index} / 06
          </span>
        </div>

        <nav
          role="tablist"
          aria-label="Primary workspace tabs"
          aria-orientation="vertical"
          className="space-y-1.5"
        >
          {COLUMN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-3 ${
                  isActive
                    ? 'bg-[#112A60] border-[#A8E27C] text-[#F3F1E2] shadow-[0_8px_20px_rgba(3,9,26,0.45)]'
                    : 'bg-[#0B1F4B]/60 hover:bg-[#112A60]/75 border-[#24427D]/80 text-[#C8D7F4] hover:text-[#F3F1E2]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                    isActive
                      ? 'bg-[#143D28] border-[#A8E27C]/80 text-[#A8E27C]'
                      : 'bg-[#071535] border-[#2B4C8A] text-[#5BA4F5]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs uppercase tracking-[0.12em] truncate ${
                        isActive ? 'text-[#A8E27C] font-semibold' : 'text-[#F3F1E2]'
                      }`}
                    >
                      {tab.label}
                    </span>
                    <span className="font-mono text-[10px] text-[#A7B6D6] tabular-nums shrink-0">
                      {getTabMeta(tab.id)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A7B6D6] truncate mt-0.5">{tab.subtitle}</p>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Active AI Companion Card + Replay 3D Showcase */}
      <div className="space-y-3 pt-4 border-t border-[#24427D]">
        <div className="rounded-xl bg-[#0B1F4B]/88 border border-[#2B4C8A] p-3 flex items-center gap-2.5">
          <img
            src={activeCompanion.image}
            alt={`${activeCompanion.name} — ${activeCompanion.role}`}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-lg object-cover object-top border border-[#A8E27C]/80 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A8E27C] truncate">
              {activeCompanion.name}
            </p>
            <p className="text-[11px] text-[#D7E2FA] truncate">{activeCompanion.role}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReplayIntro}
          className="w-full px-3 py-2.5 rounded-xl bg-[#112A60] hover:bg-[#1B3C82] border border-[#365CA3] hover:border-[#A8E27C] text-[#F3F1E2] hover:text-[#A8E27C] font-mono text-[11px] uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Play className="w-3.5 h-3.5 text-[#A8E27C]" />
          <span>Replay 3D Tour</span>
        </button>
      </div>
    </aside>
  );
}
