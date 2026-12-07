import React from 'react';
import { ArrowRight, BarChart3, Compass, Play, ShieldCheck, Video } from 'lucide-react';
import type { LearnerIdentity } from '../lib/identity';
import type { WorkspaceTab } from './TopNav';
import { LearnerAvatar } from './LearnerAvatar';
import { HERO_CITADEL_IMAGE } from '../data/companions';

interface HeroSectionProps {
  identity: LearnerIdentity;
  onSelectTab: (tab: WorkspaceTab) => void;
  onReplayIntro: () => void;
}

export function HeroSection({
  identity,
  onSelectTab,
  onReplayIntro,
}: HeroSectionProps) {
  return (
    <section
      id="hero"
      className="relative overflow-hidden rounded-2xl bg-[#071535]/90 border border-[#3B64B3]/80 shadow-[0_22px_50px_rgba(3,9,26,0.58),inset_0_1px_0_rgba(255,255,255,0.14)]"
    >
      {/* Full-bleed floating sky-citadel panorama */}
      <img
        src={HERO_CITADEL_IMAGE}
        alt="Astralis floating sky-island citadel above a calm starlit royal blue sea"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#050E26]/95 via-[#0B1F4B]/82 to-[#071535]/62"
        aria-hidden="true"
      />

      <div className="relative z-10 p-5 sm:p-8 flex flex-col gap-5">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <LearnerAvatar identity={identity} size="md" />
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.2em] uppercase text-[#A8E27C]">
                <span>THE AI LEARNING COMPANION</span>
                <span aria-hidden="true">·</span>
                <span>TEACH, DON’T TELL</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#D7E2FA]">
                <span className="truncate">
                  {identity.displayName} · {identity.email}
                </span>
                {identity.emailVerified && (
                  <span
                    data-testid="hero-google-verified-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0F2F24]/90 border border-[#A8E27C]/70 text-[10px] text-[#A8E27C] uppercase tracking-wider shrink-0"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>Google Verified</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl leading-[0.94] text-[#F3F1E2] [text-wrap:balance] drop-shadow-[0_6px_16px_rgba(3,9,26,0.85)]">
            Discover the algorithm, {identity.displayName}.
          </h1>

          <p className="text-sm sm:text-base text-[#D7E2FA] leading-relaxed max-w-xl">
            Switch cleanly across focused workspace tabs — jump straight to the 3D Binary Search
            Lab, Interactive Reels &amp; Videos, Socratic AI Companion, or Mastery Quizzes without
            endless scrolling.
          </p>
        </div>

        {/* Crisp Action Cluster */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('simulation')}
            className="yuga-btn-lime px-5 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>Open 3D Lab</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('analytics')}
            data-testid="hero-analytics-btn"
            className="yuga-btn-outline px-4 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#A8E27C]" />
            <span>Analytics</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('learn')}
            className="yuga-btn-outline px-4 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-[#A8E27C]" />
            <span>Interactive Reels</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('tutor')}
            className="yuga-btn-outline px-4 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#5BA4F5]" />
            <span>AI Tutor</span>
          </button>
          <button
            type="button"
            onClick={onReplayIntro}
            aria-label="Replay 3D cinematic showcase"
            className="px-3.5 py-2.5 rounded-xl bg-[#0B1F4B]/88 hover:bg-[#143370] border border-[#3B64B3] text-[#D7E2FA] hover:text-[#A8E27C] hover:border-[#A8E27C] font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Play className="w-3 h-3 text-[#A8E27C]" />
            <span>3D Tour</span>
          </button>
        </div>
      </div>
    </section>
  );
}
