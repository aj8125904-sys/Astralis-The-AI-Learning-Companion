import React, { memo } from 'react';
import type { ReelVisualSnapshot } from '../lib/interactiveReel';

interface InteractiveReelDiagramProps {
  /** Synchronized English visual snapshot produced by `buildReelVisualSnapshot`. */
  snapshot: ReelVisualSnapshot;
}

/**
 * InteractiveReelDiagram
 *
 * Pure, memoized visual renderer for the 4 distinct CS concept diagrams used
 * across Astralis's 5-beat Interactive Concept Reels:
 * - `halving-race`: Sorted array window + Linear vs Binary comparison race bars
 * - `pointer-trace`: Explicit `LOW`, `MID`, and `HIGH` pointer annotations + clean `low > high` exit
 * - `access-model`: Side-by-side Array `O(1)` direct jump vs Linked List `O(n)` sequential traversal
 * - `bigo-overflow`: Scaling table (`N = 100` to `1B`) + 32-bit overflow-safe midpoint guard
 */
export const InteractiveReelDiagram = memo(function InteractiveReelDiagram({
  snapshot,
}: InteractiveReelDiagramProps) {
  return (
    <div
      data-testid="reel-diagram"
      className="rounded-xl bg-[#071535]/95 border border-[#2B4C8A] p-4 sm:p-5 space-y-4"
    >
      {/* Diagram Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <span className="uppercase tracking-wider text-[#A7B6D6]">{snapshot.heading}</span>
        <span className="text-[#A8E27C]">{snapshot.badge}</span>
      </div>

      {/* 1. Halving Race & 2. Pointer Trace Diagrams */}
      {(snapshot.kind === 'halving-race' || snapshot.kind === 'pointer-trace') &&
        snapshot.arrayValues && (
          <div className="space-y-3">
            <div className="grid grid-cols-9 gap-1 sm:gap-1.5 font-mono">
              {snapshot.arrayValues.map((val, idx) => {
                const [lowRange, highRange] = snapshot.activeRange ?? [0, 8];
                const inRange = lowRange >= 0 && idx >= lowRange && idx <= highRange;
                const isMid = snapshot.midIndex === idx;
                const isFound = snapshot.foundIndex === idx;
                const isLow = snapshot.lowIndex === idx;
                const isHigh = snapshot.highIndex === idx;

                return (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    {snapshot.kind === 'pointer-trace' && (
                      <div className="h-3.5 flex items-center justify-center gap-0.5 text-[8px] font-bold uppercase tracking-tight">
                        {isLow && <span className="text-[#5BA4F5]">LOW</span>}
                        {isMid && <span className="text-[#A8E27C]">MID</span>}
                        {isHigh && <span className="text-[#FBBF24]">HIGH</span>}
                      </div>
                    )}
                    <div
                      className={`w-full py-2 text-center rounded-lg border transition-all duration-300 ${
                        isFound
                          ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-bold shadow-[0_0_16px_rgba(168,226,124,0.45)]'
                          : isMid
                            ? 'bg-[#1D4894] text-[#A8E27C] border-[#A8E27C] font-bold'
                            : inRange
                              ? 'bg-[#112A60] text-[#F3F1E2] border-[#3B64B3]'
                              : 'bg-[#040D22] text-[#4A5E8A] border-[#1A2F5C] opacity-45'
                      }`}
                    >
                      <div className="text-xs sm:text-sm tabular-nums">{val}</div>
                      <div className="text-[9px] opacity-75">[{idx}]</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {snapshot.kind === 'halving-race' &&
              typeof snapshot.linearChecks === 'number' &&
              typeof snapshot.binaryChecks === 'number' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-lg bg-[#0B1F4B] border border-[#2B4C8A] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[#A8E27C]">Binary Search · O(log n)</span>
                      <span className="text-[#F3F1E2] tabular-nums">
                        {snapshot.binaryChecks} checks
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#040D22] overflow-hidden">
                      <div
                        className="h-full bg-[#A8E27C] transition-all duration-300"
                        style={{
                          width: `${Math.max(8, Math.round((snapshot.binaryChecks / 9) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0B1F4B] border border-[#2B4C8A] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[#5BA4F5]">Linear Search · O(n)</span>
                      <span className="text-[#F3F1E2] tabular-nums">
                        {snapshot.linearChecks} checks
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#040D22] overflow-hidden">
                      <div
                        className="h-full bg-[#5BA4F5] transition-all duration-300"
                        style={{
                          width: `${Math.round((snapshot.linearChecks / 9) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

            {snapshot.kind === 'pointer-trace' &&
              snapshot.lowIndex !== null &&
              snapshot.highIndex !== null &&
              snapshot.lowIndex !== undefined &&
              snapshot.highIndex !== undefined &&
              snapshot.lowIndex > snapshot.highIndex && (
                <div className="rounded-lg bg-[#2D1824] border border-[#F87171]/60 px-3 py-2 font-mono text-[11px] text-[#FECACA] flex items-center justify-between gap-2">
                  <span>
                    Pointers crossed: low ({snapshot.lowIndex}) &gt; high ({snapshot.highIndex})
                  </span>
                  <span className="text-[#F87171] font-semibold">return -1</span>
                </div>
              )}
          </div>
        )}

      {/* 3. Memory Access Model: Array O(1) vs Linked List O(n) */}
      {snapshot.kind === 'access-model' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="rounded-lg bg-[#0B1F4B] border border-[#A8E27C]/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#A8E27C] font-semibold uppercase">
                Array · O(1) Direct Jump
              </span>
              <span className="text-[#D7E2FA]">Instant mid[{snapshot.arrayJumpIndex ?? 4}]</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[10, 20, 30, 40, 50, 60].map((v, i) => {
                const hit = i === (snapshot.arrayJumpIndex ?? 4);
                return (
                  <div
                    key={i}
                    className={`py-1.5 text-center rounded border text-[11px] transition-colors ${
                      hit
                        ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-bold'
                        : 'bg-[#071535] text-[#8DA2CB] border-[#2B4C8A]'
                    }`}
                  >
                    {v}
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-[#A7B6D6]">base_addr + mid × size → 1 CPU step</p>
          </div>

          <div className="rounded-lg bg-[#0B1F4B] border border-[#3B64B3] p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#5BA4F5] font-semibold uppercase">
                Linked List · O(n) Walk
              </span>
              <span className="text-[#D7E2FA]">{snapshot.linkedListHops ?? 4} pointer hops</span>
            </div>
            <div className="flex items-center justify-between gap-1 text-[11px]">
              {[10, 20, 30, 40, 50].map((v, i) => {
                const visited = i < (snapshot.linkedListHops ?? 4);
                return (
                  <React.Fragment key={i}>
                    <div
                      className={`px-2 py-1.5 rounded border transition-colors ${
                        visited
                          ? 'bg-[#1D4894] text-[#F3F1E2] border-[#5BA4F5]'
                          : 'bg-[#071535] text-[#5B72A3] border-[#1F3A70]'
                      }`}
                    >
                      {v}
                    </div>
                    {i < 4 && <span className="text-[#5BA4F5] text-[10px]">→</span>}
                  </React.Fragment>
                );
              })}
            </div>
            <p className="text-[10px] text-[#A7B6D6]">
              head → next → next … cannot jump straight to mid
            </p>
          </div>
        </div>
      )}

      {/* 4. Big-O Scaling & 32-bit Overflow Safety */}
      {snapshot.kind === 'bigo-overflow' && snapshot.scaleRows && (
        <div className="space-y-2.5 font-mono">
          <div className="space-y-1.5">
            {snapshot.scaleRows.map((row) => (
              <div
                key={row.nLabel}
                className={`rounded-lg px-3 py-2 border transition-colors ${
                  row.highlighted
                    ? 'bg-[#112A60] border-[#A8E27C]/80'
                    : 'bg-[#0B1F4B]/80 border-[#2B4C8A]/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#F3F1E2] font-semibold">{row.nLabel}</span>
                  <div className="flex items-center gap-3 text-[10px]">
                    <span className="text-[#5BA4F5]">Linear: {row.linearSteps}</span>
                    <span className="text-[#A8E27C] font-semibold">Binary: {row.binarySteps}</span>
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-[#040D22] overflow-hidden">
                  <div
                    className="h-full bg-[#A8E27C] transition-all duration-300"
                    style={{ width: `${row.binaryBarPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {snapshot.overflowSafeHighlighted && (
            <div className="rounded-lg bg-[#09213B] border border-[#A8E27C]/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#FCA5A5] line-through">(low + high) / 2</span>
              <span className="text-[#A8E27C] font-semibold">
                Safe: low + Math.floor((high - low) / 2)
              </span>
            </div>
          )}
        </div>
      )}

      {/* Synchronized Formula Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1D3972] pt-2.5 font-mono text-[11px]">
        <span className="text-[#8DA2CB] uppercase tracking-wider">Key Formula</span>
        <span className="text-[#A8E27C] font-semibold">{snapshot.formula}</span>
      </div>
    </div>
  );
});
