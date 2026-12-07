import React, { memo } from 'react';
import { ArrowRight, CheckCircle2, Film } from 'lucide-react';
import type { ConceptVideoClip } from '../data/curriculum';
import { resolveYouTubeTrackInfo, type YouTubeTrackLanguage } from '../lib/interactiveReel';

interface LessonPlaylistSidebarProps {
  /** All curriculum lessons in order. */
  clips: readonly ConceptVideoClip[];
  /** Currently selected lesson clip ID. */
  activeClipId: string;
  /** Completed lesson IDs from learner progress. */
  completedLessons: readonly string[];
  /** Active YouTube track (`'en' | 'hi'`) so playlist metadata stays aligned with the selected video track. */
  youtubeTrack: YouTubeTrackLanguage;
  /** Selects a lesson clip from the playlist. */
  onSelectClip: (clip: ConceptVideoClip) => void;
  /** Navigates directly to the 3D Binary Search Lab. */
  onOpenSimulation: () => void;
}

/**
 * LessonPlaylistSidebar
 *
 * Displays the 4-lesson Interactive Reel & Full Video playlist in clean English
 * along with completion indicators (+25 XP once vs Verified) and a high-contrast
 * CTA button to apply the concept inside the 3D Binary Search Lab.
 */
export const LessonPlaylistSidebar = memo(function LessonPlaylistSidebar({
  clips,
  activeClipId,
  completedLessons,
  youtubeTrack,
  onSelectClip,
  onOpenSimulation,
}: LessonPlaylistSidebarProps) {
  const watchedCount = clips.filter((c) => completedLessons.includes(c.id)).length;

  return (
    <div className="lg:col-span-4 flex flex-col justify-between space-y-4 min-w-0">
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#CFC7AD] pb-2 gap-2">
          <span className="font-mono text-xs uppercase tracking-wider text-[#246BCE] font-semibold inline-flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 shrink-0" />
            Lesson Playlist ({watchedCount}/{clips.length})
          </span>
          <span className="font-mono text-[11px] text-[#52658B]">
            {youtubeTrack === 'hi' ? 'Hindi Video Track' : '5 Visual Steps Each'}
          </span>
        </div>

        {clips.map((clip, idx) => {
          const selected = clip.id === activeClipId;
          const watched = completedLessons.includes(clip.id);
          const info = resolveYouTubeTrackInfo(clip, youtubeTrack);
          return (
            <button
              key={clip.id}
              type="button"
              data-testid={`clip-selector-${idx}`}
              onClick={() => onSelectClip(clip)}
              className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                selected
                  ? 'bg-[#0B1F4B] text-[#F3F1E2] border-[#0F2753] shadow-[0_12px_26px_rgba(15,39,83,0.28)]'
                  : 'bg-[#EFECE0] text-[#0F2753] border-[#CFC7AD] hover:border-[#246BCE]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider">
                <span className={selected ? 'text-[#A8E27C]' : 'text-[#246BCE]'}>
                  LESSON 0{idx + 1} · {info.duration}
                </span>
                {watched ? (
                  <span className="inline-flex items-center gap-1 text-[#A8E27C] text-[10px]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Verified
                  </span>
                ) : (
                  <span
                    className={`text-[10px] font-semibold ${
                      selected ? 'text-[#5BA4F5]' : 'text-[#246BCE]'
                    }`}
                  >
                    +25 XP Once
                  </span>
                )}
              </div>
              <p className="font-yuga-display text-2xl leading-tight">{info.title}</p>
              <p className={`text-xs ${selected ? 'text-[#A7B6D6]' : 'text-[#394D73]'}`}>
                {info.channelLabel} · {clip.level}
              </p>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl bg-gradient-to-br from-[#EFECE0] to-[#E5DEC9] border-2 border-[#0F2753]/20 p-5 space-y-3 shadow-[0_14px_28px_rgba(15,39,83,0.12)]">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#246BCE] font-semibold">
          Next Recommended Step
        </p>
        <p className="text-sm text-[#0F2753] leading-relaxed">
          Apply this lesson directly in the <strong>3D Binary Search Lab</strong> to test{' '}
          <code className="font-mono text-xs bg-[#0B1F4B] text-[#A8E27C] px-1.5 py-0.5 rounded font-semibold">
            low / mid / high
          </code>{' '}
          live.
        </p>
        <button
          type="button"
          data-testid="next-step-3d-lab-btn"
          onClick={onOpenSimulation}
          className="yuga-btn-navy w-full py-3 px-4 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Open 3D Binary Search Lab</span>
          <ArrowRight className="w-4 h-4 text-[#A8E27C]" />
        </button>
      </div>
    </div>
  );
});
