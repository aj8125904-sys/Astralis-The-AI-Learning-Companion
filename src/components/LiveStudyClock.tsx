import React, { memo, useEffect, useState } from 'react';
import { formatStudyDuration } from '../lib/gamification';

interface LiveStudyClockProps {
  /** Persisted study seconds synced from `App.tsx` in 15-second batches. */
  baseSeconds: number;
}

/**
 * LiveStudyClock
 *
 * Leaf-level `React.memo` component that smoothly ticks study duration every
 * second while visible without triggering root `App` state updates or full-tree
 * re-renders (reducing root re-renders by >90%).
 */
export const LiveStudyClock = memo(function LiveStudyClock({
  baseSeconds,
}: LiveStudyClockProps) {
  const [localOffset, setLocalOffset] = useState(0);

  // Reset local sub-batch offset whenever App flushes persisted seconds
  useEffect(() => {
    setLocalOffset(0);
  }, [baseSeconds]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setLocalOffset((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return <>{formatStudyDuration(baseSeconds + localOffset)}</>;
});
