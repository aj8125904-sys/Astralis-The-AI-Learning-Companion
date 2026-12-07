import React, { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import type { LearnerIdentity } from '../lib/identity';
import { LearnerAvatar } from './LearnerAvatar';

export type WorkspaceTab = 'dashboard' | 'analytics' | 'simulation' | 'learn' | 'tutor' | 'quizzes';

interface TopNavProps {
  identity: LearnerIdentity;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onSignOut: () => void;
}

const WORKSPACE_TABS: readonly { id: WorkspaceTab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'simulation', label: '3D Lab' },
  { id: 'learn', label: 'Learn' },
  { id: 'tutor', label: 'AI Tutor' },
  { id: 'quizzes', label: 'Quizzes' },
] as const;

export function TopNav({ identity, activeTab, onSelectTab, onSignOut }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (tab: WorkspaceTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-[#071535] border-b border-[#2B4C8A] shadow-[0_6px_22px_rgba(3,9,26,0.65)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="font-yuga-display text-2xl sm:text-3xl tracking-wider text-[#A8E27C] hover:text-[#F3F1E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          ASTRALIS
        </button>

        {/* Zone 2: Horizontal tabs on tablet (md..lg); compact active-tab indicator on desktop (lg+) where left column nav lives */}
        <nav
          role="tablist"
          aria-label="Tablet workspace tabs"
          className="hidden md:flex lg:hidden items-center gap-6 h-full text-xs font-mono uppercase tracking-[0.14em]"
        >
          {WORKSPACE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelect(tab.id)}
                className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#A8E27C] text-[#A8E27C] font-semibold'
                    : 'border-transparent text-[#A7B6D6] hover:text-[#F3F1E2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.18em] text-[#D7E2FA]">
          <span className="text-[#A8E27C]">
            {WORKSPACE_TABS.find((t) => t.id === activeTab)?.label || 'Dashboard'}
          </span>
          <span className="text-[#4E74BA]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#A7B6D6]">The AI Learning Companion</span>
        </div>

        {/* Zone 3: Learner Profile (Dashboard) + Explicit Sign-Out Action + Mobile Menu Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            aria-label={`Open ${identity.displayName}'s dashboard`}
            className="pl-1.5 pr-2.5 sm:pr-3.5 py-1.5 rounded-xl bg-[#112A60] hover:bg-[#1B3C82] border border-[#365CA3] text-[#F3F1E2] font-mono text-[11px] sm:text-xs uppercase tracking-wider flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <LearnerAvatar identity={identity} size="xs" />
            <span className="max-w-[74px] sm:max-w-[132px] truncate">{identity.displayName}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            data-testid="topnav-signout-btn"
            aria-label={`Sign out ${identity.displayName}`}
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#0B1F4B] hover:bg-[#3B1221] border border-[#365CA3] hover:border-[#F87171]/70 text-[#A7B6D6] hover:text-[#FECACA] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-xl bg-[#112A60] hover:bg-[#1B3C82] border border-[#365CA3] text-[#F3F1E2] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5 text-[#A8E27C]" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Tab Drawer */}
      {mobileOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile workspace navigation"
          className="md:hidden bg-[#071535] border-t border-[#2B4C8A] px-4 py-3 space-y-1.5"
        >
          {WORKSPACE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelect(tab.id)}
                className={`w-full text-left block px-3.5 py-2.5 rounded-xl border font-mono text-xs uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C] font-semibold'
                    : 'bg-[#0B1F4B] hover:bg-[#112A60] border-[#2B4C8A] text-[#F3F1E2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
