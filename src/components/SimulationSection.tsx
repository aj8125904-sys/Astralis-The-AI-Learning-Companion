import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BINARY_SEARCH_PRESETS,
  computeStepSplitZones,
  DEFAULT_PRACTICE_ARRAY,
  DEFAULT_PRACTICE_TARGET,
  generateBinarySearchSteps,
  parseAndValidateSortedArray,
  runLinearSearchComparison,
  type BinarySearchPreset,
} from '../lib/binarySearch';
import { BinarySearch3DCanvas, type CameraPreset } from './BinarySearch3DCanvas';
import {
  countCompletedByPrefix,
  hasClaimedSimulation,
  REWARD_CAPS,
  REWARD_XP,
} from '../lib/rewards';

interface SimulationSectionProps {
  completedLessons: string[];
  onSimulationCompleted: (summary: { array: number[]; target: number; inspections: number }) => void;
}

function playStepChime(status: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = status === 'found' ? 'triangle' : 'sine';
    const freq =
      status === 'found' ? 660 : status === 'not_found' ? 220 : status === 'move_right' ? 440 : 392;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (status === 'found') {
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    }
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio context autoplay blocks
  }
}

export function SimulationSection({
  completedLessons,
  onSimulationCompleted,
}: SimulationSectionProps) {
  const [mode, setMode] = useState<'walkthrough' | 'scratchpad'>('walkthrough');
  const [arrayValues, setArrayValues] = useState<number[]>([...DEFAULT_PRACTICE_ARRAY]);
  const [target, setTarget] = useState<number>(DEFAULT_PRACTICE_TARGET);
  const [customArrayInput, setCustomArrayInput] = useState('3, 8, 12, 17, 23, 31, 38, 42, 56');
  const [customTargetInput, setCustomTargetInput] = useState('31');
  const [scratchpadError, setScratchpadError] = useState<string | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  // Explicit user-controlled playback: starts paused, plays on Play click, auto-stops cleanly when finished
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoLoop, setAutoLoop] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<0.75 | 1 | 1.5 | 2>(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('cinematic');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const runCounterRef = useRef<number>(0);
  const lastCompletedRunIdRef = useRef<number>(-1);
  const lastChimedStepKeyRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        setIsPlaying(false);
      }
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  const steps = useMemo(
    () => generateBinarySearchSteps(arrayValues, target),
    [arrayValues, target]
  );

  const comparison = useMemo(
    () => runLinearSearchComparison(arrayValues, target),
    [arrayValues, target]
  );

  const activeStep = steps[Math.min(stepIndex, Math.max(0, steps.length - 1))] || steps[0];
  const isFinished = stepIndex >= steps.length - 1 && steps.length > 1;
  const splitZones = useMemo(
    () => computeStepSplitZones(activeStep, arrayValues.length),
    [activeStep, arrayValues.length]
  );

  // Step-by-step playback: stops cleanly upon reaching FOUND / NOT FOUND unless Loop is explicitly enabled
  useEffect(() => {
    if (!isPlaying || steps.length <= 1) return;

    if (stepIndex >= steps.length - 1) {
      if (!autoLoop) {
        setIsPlaying(false);
        return;
      }
      const loopDelay = Math.round(2400 / speedMultiplier);
      const loopTimer = window.setTimeout(() => {
        runCounterRef.current += 1;
        setStepIndex(0);
      }, loopDelay);
      return () => window.clearTimeout(loopTimer);
    }

    const delayMs = Math.round((stepIndex === 0 ? 1100 : 1750) / speedMultiplier);
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => {
        const next = Math.min(steps.length - 1, prev + 1);
        return next;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, steps.length, autoLoop, speedMultiplier]);

  // Trigger sound chime on step transitions only & record completion XP/badge progress once per completed run
  useEffect(() => {
    if (!activeStep) return;
    const chimeKey = `${runCounterRef.current}:${activeStep.stepIndex}:${arrayValues.join(',')}:${target}`;
    if (activeStep.stepIndex > 0 && lastChimedStepKeyRef.current !== chimeKey) {
      lastChimedStepKeyRef.current = chimeKey;
      playStepChime(activeStep.status, soundEnabled);
    }
    if (
      (activeStep.status === 'found' || activeStep.status === 'not_found') &&
      steps.length > 1
    ) {
      if (lastCompletedRunIdRef.current !== runCounterRef.current) {
        lastCompletedRunIdRef.current = runCounterRef.current;
        onSimulationCompleted({
          array: arrayValues,
          target,
          inspections: activeStep.inspections,
        });
      }
    }
  }, [activeStep, arrayValues, target, steps.length, soundEnabled, onSimulationCompleted]);

  const handlePlayOrReplay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (isFinished) {
      runCounterRef.current += 1;
      setStepIndex(0);
    }
    setIsPlaying(true);
  };

  const handleReset = () => {
    setIsPlaying(false);
    runCounterRef.current += 1;
    setStepIndex(0);
  };

  const handleSwitchMode = (nextMode: 'walkthrough' | 'scratchpad') => {
    setMode(nextMode);
    setIsPlaying(false);
    setScratchpadError(null);
    if (nextMode === 'walkthrough') {
      runCounterRef.current += 1;
      setArrayValues([...DEFAULT_PRACTICE_ARRAY]);
      setTarget(DEFAULT_PRACTICE_TARGET);
      setStepIndex(0);
    }
  };

  const handleApplyScratchpad = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAndValidateSortedArray(customArrayInput);
    if (!parsed.valid) {
      setScratchpadError(parsed.error || 'Invalid sorted array.');
      return;
    }
    if (!/^-?\d+$/.test(customTargetInput.trim())) {
      setScratchpadError('Target must be a valid integer.');
      return;
    }
    const parsedTarget = Number(customTargetInput.trim());
    setScratchpadError(null);
    runCounterRef.current += 1;
    setArrayValues(parsed.values);
    setTarget(parsedTarget);
    setStepIndex(0);
    setIsPlaying(false);
  };

  const handleSelectMonolith = (idx: number) => {
    const val = arrayValues[idx];
    if (typeof val === 'number') {
      runCounterRef.current += 1;
      setTarget(val);
      setCustomTargetInput(String(val));
      setStepIndex(0);
      setIsPlaying(true);
    }
  };

  const handleLoadPreset = (preset: BinarySearchPreset) => {
    runCounterRef.current += 1;
    setScratchpadError(null);
    setArrayValues([...preset.array]);
    setTarget(preset.target);
    setCustomArrayInput(preset.array.join(', '));
    setCustomTargetInput(String(preset.target));
    setStepIndex(0);
    setIsPlaying(true);
  };

  const elimSet = new Set(activeStep?.eliminatedIndices || []);
  const scenarioAlreadyClaimed = hasClaimedSimulation(completedLessons, arrayValues, target);
  const claimedSimCount = countCompletedByPrefix(completedLessons, 'sim:');
  const simCapReached = claimedSimCount >= REWARD_CAPS.MAX_SIMULATIONS;

  const scenarioXpLabel = scenarioAlreadyClaimed
    ? 'Mastered · Practice Replay (+0 XP)'
    : simCapReached
      ? `Lab Cap (${REWARD_CAPS.MAX_SIMULATIONS}/${REWARD_CAPS.MAX_SIMULATIONS}) · Sandbox (+0 XP)`
      : `New Scenario · +${REWARD_XP.SIMULATION_COMPLETE} XP Once`;

  const playbackStatusText = isFinished
    ? activeStep.status === 'found'
      ? `TASK COMPLETE · FOUND IN ${activeStep.inspections} CHECKS`
      : 'TASK COMPLETE · NOT FOUND'
    : isPlaying
      ? `RUNNING · STEP ${activeStep.stepIndex} OF ${steps.length - 1}`
      : 'STANDBY · PRESS PLAY TO RUN';

  return (
    <section
      id="simulation-3d"
      className="py-4 md:py-6"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Compact Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="font-mono text-xs tracking-[0.2em] uppercase text-[#A8E27C]">
              3D Sky-Citadel Algorithm Lab · Play-to-Finish Execution
            </p>
            <h2 className="text-4xl md:text-5xl text-[#F3F1E2] leading-none">
              Binary Search in Three Dimensions
            </h2>
            <p className="text-sm text-[#A7B6D6] max-w-2xl">
              Press <strong className="text-[#A8E27C]">Play</strong> to watch the celestial
              astrolabe prism inspect each midpoint, cast parabolic halving arcs, and stop cleanly
              once target <strong className="text-[#F3F1E2]">{target}</strong> is resolved. Click
              any obelisk to test a new target.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Simulation mode"
            className="inline-flex flex-wrap max-w-full rounded-xl border border-[#365CA3]/80 bg-[#071535] p-1 gap-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'walkthrough'}
              onClick={() => handleSwitchMode('walkthrough')}
              className={`px-3 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors ${
                mode === 'walkthrough'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              3-Iteration Walkthrough
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'scratchpad'}
              onClick={() => handleSwitchMode('scratchpad')}
              className={`px-3 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors ${
                mode === 'scratchpad'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              Custom Scratchpad
            </button>
          </div>
        </div>

        {/* 1-Click Scenario Presets + Static 3D Color Key */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" aria-label="Binary Search scenario presets">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6] mr-1">
              Scenarios:
            </span>
            {BINARY_SEARCH_PRESETS.map((preset) => {
              const isCurrent =
                preset.target === target &&
                preset.array.length === arrayValues.length &&
                preset.array.every((v, i) => v === arrayValues[i]);
              const presetDone = hasClaimedSimulation(completedLessons, preset.array, preset.target);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase tracking-wider border transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C] font-semibold'
                      : 'bg-[#071535] border-[#2B4C8A] text-[#D7E2FA] hover:border-[#A8E27C]'
                  }`}
                >
                  {preset.label}
                  {presetDone ? ' ✓' : ''}
                </button>
              );
            })}
          </div>

          <div
            aria-label="3D simulation color legend"
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] text-[#D7E2FA]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#5BA4F5] inline-block shrink-0" aria-hidden="true" />
              Active Half
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#E9D89C] inline-block shrink-0" aria-hidden="true" />
              Midpoint
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#F43F5E] inline-block shrink-0" aria-hidden="true" />
              Discarded Half
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#A8E27C] inline-block shrink-0" aria-hidden="true" />
              Target Found
            </span>
          </div>
        </div>

        {/* Optional Scratchpad Input Bar */}
        {mode === 'scratchpad' && (
          <form
            onSubmit={handleApplyScratchpad}
            className="yuga-card-dark p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-7">
              <label
                htmlFor="scratchpad-array"
                className="block font-mono text-xs uppercase tracking-wider text-[#A7B6D6] mb-1.5"
              >
                Ascending Sorted Array (3–15 distinct integers)
              </label>
              <input
                id="scratchpad-array"
                type="text"
                value={customArrayInput}
                onChange={(e) => setCustomArrayInput(e.target.value)}
                className="w-full bg-[#071535] border border-[#2B4C8A] px-3.5 py-2 font-mono text-sm text-[#F3F1E2] focus:outline-none focus:border-[#A8E27C]"
              />
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor="scratchpad-target"
                className="block font-mono text-xs uppercase tracking-wider text-[#A7B6D6] mb-1.5"
              >
                Target Value
              </label>
              <input
                id="scratchpad-target"
                type="text"
                value={customTargetInput}
                onChange={(e) => setCustomTargetInput(e.target.value)}
                className="w-full bg-[#071535] border border-[#2B4C8A] px-3.5 py-2 font-mono text-sm text-[#F3F1E2] focus:outline-none focus:border-[#A8E27C]"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full yuga-btn-lime px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Load Sorted Obelisks
              </button>
            </div>
            {scratchpadError && (
              <p role="alert" className="md:col-span-12 text-xs text-[#FCA5A5] font-mono">
                {scratchpadError}
              </p>
            )}
          </form>
        )}

        {/* Sleek Unobstructed Status Strip + Full-Width 3D Viewport */}
        <div className="rounded-2xl overflow-hidden border border-[#3B64B3]/80 bg-[#071535] shadow-[0_22px_50px_rgba(3,9,26,0.58),inset_0_1px_0_rgba(255,255,255,0.12)]">
          {/* Flush Top Telemetry Bar (zero overlap over 3D Decision Tree) */}
          <div className="px-4 py-2.5 bg-[#071535] border-b border-[#2B4C8A] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-[11px] sm:text-xs text-[#A8E27C] uppercase tracking-wider font-semibold">
                {playbackStatusText} · {activeStep.label}
              </span>
              <span
                data-testid="simulation-xp-status"
                className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase tracking-wider border ${
                  scenarioAlreadyClaimed || simCapReached
                    ? 'bg-[#112A60] border-[#365CA3] text-[#A7B6D6]'
                    : 'bg-[#143D28] border-[#A8E27C]/70 text-[#A8E27C]'
                }`}
              >
                {scenarioXpLabel}
              </span>
            </div>
            <span className="font-mono text-[11px] sm:text-xs text-[#F3F1E2] tabular-nums">
              Target: {target} · low = {activeStep.low} · high = {activeStep.high}
              {activeStep.mid !== null
                ? ` · mid = ${activeStep.mid} (val ${activeStep.midValue})`
                : ''}
            </span>
          </div>

          <div
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setIsPlaying(false);
                setStepIndex((i) => Math.min(steps.length - 1, i + 1));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setIsPlaying(false);
                setStepIndex((i) => Math.max(0, i - 1));
              } else if (e.key === ' ') {
                e.preventDefault();
                handlePlayOrReplay();
              }
            }}
            aria-label="3D Binary Search Simulation viewport. Use left and right arrow keys to step iterations or space to play and pause."
            className="relative h-[460px] sm:h-[520px] w-full bg-[#071535] overflow-hidden"
          >
            <BinarySearch3DCanvas
              array={arrayValues}
              steps={steps}
              step={activeStep}
              cameraPreset={cameraPreset}
              isPlaying={isPlaying}
              reducedMotion={reducedMotion}
              onSelectMonolith={handleSelectMonolith}
            />

          {/* Collapsible Bottom Control Dock */}
          <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 w-[min(960px,95%)] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockExpanded((prev) => !prev)}
              aria-expanded={dockExpanded}
              className="px-3.5 py-1 rounded-t-xl bg-[#071535]/95 border border-b-0 border-[#365CA3] text-[11px] font-mono uppercase tracking-wider text-[#A7B6D6] hover:text-[#F3F1E2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {dockExpanded ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Hide Controls</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Show Controls</span>
                </>
              )}
            </button>

            {dockExpanded && (
              <div className="w-full rounded-xl bg-[#071535]/95 border border-[#365CA3] px-2.5 sm:px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handlePlayOrReplay}
                    className="yuga-btn-lime px-3.5 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : isFinished ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlaying ? 'Pause' : isFinished ? 'Replay' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Previous iteration"
                    disabled={stepIndex <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((i) => Math.max(0, i - 1));
                    }}
                    className="px-2 py-1.5 bg-[#112A60] border border-[#2B4C8A] text-[#F3F1E2] disabled:opacity-40 hover:border-[#A8E27C] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next iteration"
                    disabled={stepIndex >= steps.length - 1}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                    }}
                    className="px-2 py-1.5 bg-[#112A60] border border-[#2B4C8A] text-[#F3F1E2] disabled:opacity-40 hover:border-[#A8E27C] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reset simulation"
                    onClick={handleReset}
                    className="px-2 py-1.5 bg-[#112A60] border border-[#2B4C8A] text-[#A7B6D6] hover:text-[#F3F1E2] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-pressed={autoLoop}
                    aria-label={autoLoop ? 'Disable loop' : 'Enable loop'}
                    onClick={() => setAutoLoop((l) => !l)}
                    className={`px-2 py-1.5 border font-mono text-[11px] uppercase inline-flex items-center gap-1 cursor-pointer ${
                      autoLoop
                        ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C]'
                        : 'bg-[#0B1F4B] border-[#2B4C8A] text-[#A7B6D6]'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Loop</span>
                  </button>
                  <button
                    type="button"
                    data-testid="sim-speed-btn"
                    aria-label="Cycle playback speed"
                    onClick={() =>
                      setSpeedMultiplier((s) =>
                        s === 0.75 ? 1 : s === 1 ? 1.5 : s === 1.5 ? 2 : 0.75
                      )
                    }
                    className="px-2 py-1.5 bg-[#0B1F4B] border border-[#2B4C8A] text-[#F3F1E2] hover:border-[#A8E27C] font-mono text-[11px] tabular-nums cursor-pointer"
                  >
                    {speedMultiplier}x
                  </button>
                </div>

                {/* Iteration Jump Strip */}
                <div className="flex items-center gap-1 flex-wrap" aria-label="Jump to iteration">
                  {steps.map((s) => (
                    <button
                      key={s.stepIndex}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setStepIndex(s.stepIndex);
                      }}
                      className={`px-2.5 py-1 font-mono text-xs cursor-pointer border transition-colors whitespace-nowrap ${
                        stepIndex === s.stepIndex
                          ? 'bg-[#246BCE] border-[#A8E27C] text-[#F3F1E2] font-semibold'
                          : 'bg-[#0B1F4B] border-[#2B4C8A] text-[#A7B6D6] hover:text-[#F3F1E2]'
                      }`}
                    >
                      {s.stepIndex === 0 ? 'Init' : `Iter ${s.stepIndex}`}
                    </button>
                  ))}
                </div>

                {/* Camera Presets + Sound */}
                <div className="flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#A7B6D6] hidden sm:block" />
                  {(['cinematic', 'midpoint', 'topdown'] as CameraPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCameraPreset(preset)}
                      className={`px-2 py-1 font-mono text-[11px] uppercase cursor-pointer border whitespace-nowrap ${
                        cameraPreset === preset
                          ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                          : 'bg-[#0B1F4B] text-[#A7B6D6] border-[#2B4C8A] hover:text-[#F3F1E2]'
                      }`}
                    >
                      {preset === 'topdown' ? 'Top' : preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={soundEnabled ? 'Mute simulation sound' : 'Unmute simulation sound'}
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="p-1.5 bg-[#0B1F4B] border border-[#2B4C8A] text-[#A7B6D6] hover:text-[#A8E27C] cursor-pointer"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Compact Synchronized 2D Trace & Benchmark Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 yuga-card-dark p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-2xl text-[#F3F1E2] leading-none">
                  Synchronized 2D Array Trace
                </h3>
                <p className="text-xs font-mono text-[#A7B6D6] mt-1">
                  Click any cell to run a search for that value · {activeStep.inspections} midpoint{' '}
                  {activeStep.inspections === 1 ? 'check' : 'checks'}
                </p>
              </div>
              <code className="max-w-full break-words rounded-lg bg-[#071535] border border-[#2B4C8A] px-3 py-1.5 font-mono text-xs text-[#A8E27C]">
                {activeStep.formulaTrace}
              </code>
            </div>

            <div
              role="list"
              aria-label="Binary Search sorted array visualisation"
              className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2"
            >
              {arrayValues.map((val, idx) => {
                const isMid = activeStep.mid === idx;
                const isFound = isMid && activeStep.status === 'found';
                const isElim = elimSet.has(idx);
                const isLow = activeStep.low === idx && activeStep.status !== 'not_found';
                const isHigh = activeStep.high === idx && activeStep.status !== 'not_found';

                return (
                  <button
                    key={`${idx}-${val}`}
                    type="button"
                    role="listitem"
                    onClick={() => handleSelectMonolith(idx)}
                    aria-label={`Index ${idx}, value ${val}${isMid ? ', midpoint' : ''}${isLow ? ', low boundary' : ''}${isHigh ? ', high boundary' : ''}`}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between min-h-[82px] ${
                      isFound
                        ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C]'
                        : isMid
                          ? 'bg-[#1D4894] border-[#A8E27C] text-[#F3F1E2]'
                          : isElim
                            ? 'bg-[#071535] border-[#1A2E5A] text-[#4E618D] opacity-55'
                            : 'bg-[#0B1F4B] border-[#2B4C8A] text-[#F3F1E2] hover:border-[#A8E27C]'
                    }`}
                  >
                    <span className="font-mono text-[10px] uppercase tracking-wider h-3.5 text-[#A8E27C]">
                      {isFound ? 'FOUND' : isMid ? 'MID' : isElim ? 'OUT' : ''}
                    </span>
                    <span className="font-mono text-xl font-bold tabular-nums">{val}</span>
                    <span className="font-mono text-[11px] text-[#A7B6D6]">
                      [{idx}]
                      {isLow && isHigh ? ' L·H' : isLow ? ' LOW' : isHigh ? ' HIGH' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#2B4C8A] pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-sm text-[#D7E2FA] leading-relaxed">{activeStep.narration}</p>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] shrink-0">
                {splitZones.activeStart !== null && splitZones.activeEnd !== null && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#143D28] border border-[#A8E27C]/70 text-[#A8E27C]">
                    Active [{splitZones.activeStart}..{splitZones.activeEnd}]
                  </span>
                )}
                {splitZones.discardedStart !== null &&
                  splitZones.discardedEnd !== null &&
                  splitZones.discardedSide !== null && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#3B1221] border border-[#F43F5E]/70 text-[#FDA4AF]">
                      Discarded [{splitZones.discardedStart}..{splitZones.discardedEnd}]
                    </span>
                  )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 yuga-card-dark p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-1.5">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#5BA4F5]">
                Live Algorithm Race
              </p>
              <h3 className="text-2xl text-[#F3F1E2] leading-none">Binary vs Linear Search</h3>
              <p className="text-xs text-[#A7B6D6] leading-relaxed">
                Locating target <strong className="text-[#F3F1E2]">{target}</strong> across{' '}
                {arrayValues.length} sorted elements
                {comparison.foundIndex >= 0
                  ? ` (index ${comparison.foundIndex}).`
                  : ' (absent from array).'}
              </p>
            </div>

            {/* Live Synchronized Step-by-Step Comparison Bars */}
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-[#A8E27C]">Binary Search · O(log n)</span>
                  <span className="tabular-nums text-[#F3F1E2]">
                    {activeStep.inspections}/{comparison.binaryInspections} checks
                  </span>
                </div>
                <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                  <div
                    className="h-full bg-[#A8E27C] transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        10,
                        Math.round(
                          ((isFinished ? comparison.binaryInspections : Math.max(1, activeStep.inspections)) /
                            Math.max(1, arrayValues.length)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <p className="font-mono text-[10px] text-[#A7B6D6]">
                  Jumps straight to midpoints:{' '}
                  <span className="text-[#A8E27C]">
                    {steps
                      .slice(1, stepIndex + 1)
                      .filter((s) => s.mid !== null)
                      .map((s) => `[${s.mid}]`)
                      .join(' → ') || 'Press Play to race'}
                  </span>
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-[#5BA4F5]">Linear Search · O(n)</span>
                  <span className="tabular-nums text-[#F3F1E2]">
                    {comparison.linearInspections} total checks
                  </span>
                </div>
                <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                  <div
                    className="h-full bg-[#5BA4F5] transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        10,
                        Math.round((comparison.linearInspections / Math.max(1, arrayValues.length)) * 100)
                      )}%`,
                    }}
                  />
                </div>
                {/* Sequential Linear Scan Cells */}
                <div className="flex items-center gap-1 pt-0.5" aria-label="Linear search sequential scan cells">
                  {arrayValues.map((val, idx) => {
                    const checkedByLinear = idx < comparison.linearInspections;
                    const matchedByLinear = idx === comparison.foundIndex;
                    return (
                      <span
                        key={idx}
                        title={`Linear check #${idx + 1}: A[${idx}] = ${val}`}
                        className={`flex-1 h-2 border transition-colors ${
                          matchedByLinear
                            ? 'bg-[#A8E27C] border-[#F3F1E2]'
                            : checkedByLinear
                              ? 'bg-[#5BA4F5] border-[#5BA4F5]'
                              : 'bg-[#071535] border-[#223D77]'
                        }`}
                      />
                    );
                  })}
                </div>
                <p className="font-mono text-[10px] text-[#A7B6D6]">
                  Scans sequentially: [0] → [1] → … → [{Math.max(0, comparison.linearInspections - 1)}]
                </p>
              </div>
            </div>

            <div className="border-t border-[#2B4C8A] pt-3 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-[#A7B6D6]">Efficiency Gain</span>
                <span className="text-[#A8E27C]">{comparison.speedupLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A7B6D6]">Worst-Case (N = {arrayValues.length})</span>
                <span className="text-[#F3F1E2] tabular-nums">
                  {comparison.maxBinaryWorstCase} vs {arrayValues.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A7B6D6]">At N = 1,000,000</span>
                <span className="text-[#A8E27C] tabular-nums">20 vs 1,000,000</span>
              </div>
            </div>
          </div>
        </div>

        {/* Crisp Side-by-Side Binary Search vs Linear Search Decision Matrix */}
        <div className="yuga-card-dark p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-2xl text-[#F3F1E2] leading-none">
              Binary Search vs Linear Search · Quick Decision Matrix
            </h3>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
              50,000x faster at 1M sorted items
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                Time Complexity
              </p>
              <p className="text-[#A8E27C] font-mono">Binary: Best O(1) · Worst O(log n)</p>
              <p className="text-[#D7E2FA] font-mono">Linear: Best O(1) · Worst O(n)</p>
            </div>
            <div className="bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                Prerequisite
              </p>
              <p className="text-[#A8E27C]">Binary: Must be sorted ascending/monotonic</p>
              <p className="text-[#D7E2FA]">Linear: Works on unsorted or sorted data</p>
            </div>
            <div className="bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                Data Structure Fit
              </p>
              <p className="text-[#A8E27C]">Binary: Arrays / O(1) random-access</p>
              <p className="text-[#D7E2FA]">Linear: Arrays, Linked Lists, Streams</p>
            </div>
            <div className="bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                When to Choose
              </p>
              <p className="text-[#A8E27C]">Binary: Repeated queries on sorted datasets</p>
              <p className="text-[#D7E2FA]">Linear: Tiny arrays or single unsorted scan</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
