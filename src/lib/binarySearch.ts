export const DEFAULT_PRACTICE_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;
export const DEFAULT_PRACTICE_TARGET = 31;

export type SearchStepStatus =
  | 'init'
  | 'move_right'
  | 'move_left'
  | 'found'
  | 'not_found';

export interface BinarySearchStep {
  stepIndex: number;
  label: string;
  low: number;
  high: number;
  mid: number | null;
  midValue: number | null;
  target: number;
  inspections: number;
  status: SearchStepStatus;
  eliminatedIndices: number[];
  activeIndices: number[];
  formulaTrace: string;
  narration: string;
}

export function generateBinarySearchSteps(
  array: readonly number[],
  target: number
): BinarySearchStep[] {
  const n = array.length;
  if (n === 0) return [];

  const steps: BinarySearchStep[] = [];
  let low = 0;
  let high = n - 1;
  let inspections = 0;

  const allIndices = Array.from({ length: n }, (_, i) => i);

  steps.push({
    stepIndex: 0,
    label: 'Initial Search Range',
    low,
    high,
    mid: null,
    midValue: null,
    target,
    inspections: 0,
    status: 'init',
    eliminatedIndices: [],
    activeIndices: allIndices,
    formulaTrace: `low = 0, high = ${high} | active range = [0..${high}]`,
    narration: `Initialise low = 0 and high = ${high}. All ${n} ascending sorted monoliths are active before the first midpoint scan.`,
  });

  let iteration = 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midVal = array[mid];
    inspections += 1;

    const eliminatedBefore = allIndices.filter((i) => i < low || i > high);
    const activeNow = allIndices.filter((i) => i >= low && i <= high);

    if (midVal === target) {
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration} — Target Located`,
        low,
        high,
        mid,
        midValue: midVal,
        target,
        inspections,
        status: 'found',
        eliminatedIndices: eliminatedBefore,
        activeIndices: activeNow,
        formulaTrace: `mid = floor((${low} + ${high}) / 2) = ${mid} | Array[${mid}] = ${midVal} == ${target} (FOUND)`,
        narration: `Middle index ${mid} holds ${midVal}, which equals target ${target}. Binary Search converges in ${inspections} ${inspections === 1 ? 'inspection' : 'inspections'}!`,
      });
      return steps;
    }

    if (midVal < target) {
      const nextLow = mid + 1;
      const eliminatedAfter = allIndices.filter((i) => i < nextLow || i > high);
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration} — Discard Left Half`,
        low,
        high,
        mid,
        midValue: midVal,
        target,
        inspections,
        status: 'move_right',
        eliminatedIndices: eliminatedAfter,
        activeIndices: allIndices.filter((i) => i >= nextLow && i <= high),
        formulaTrace: `mid = floor((${low} + ${high}) / 2) = ${mid} | Array[${mid}] = ${midVal} < ${target} -> low = ${nextLow}`,
        narration: `Array[${mid}] = ${midVal} is smaller than ${target}. Because the array is sorted, indices 0..${mid} cannot contain ${target} — shift low to ${nextLow}.`,
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      const eliminatedAfter = allIndices.filter((i) => i < low || i > nextHigh);
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration} — Discard Right Half`,
        low,
        high,
        mid,
        midValue: midVal,
        target,
        inspections,
        status: 'move_left',
        eliminatedIndices: eliminatedAfter,
        activeIndices: allIndices.filter((i) => i >= low && i <= nextHigh),
        formulaTrace: `mid = floor((${low} + ${high}) / 2) = ${mid} | Array[${mid}] = ${midVal} > ${target} -> high = ${nextHigh}`,
        narration: `Array[${mid}] = ${midVal} is greater than ${target}. Discard indices ${mid}..${n - 1} in one move and shift high to ${nextHigh}.`,
      });
      high = nextHigh;
    }
    iteration += 1;
  }

  steps.push({
    stepIndex: iteration,
    label: 'Search Exhausted — Not Found',
    low,
    high,
    mid: null,
    midValue: null,
    target,
    inspections,
    status: 'not_found',
    eliminatedIndices: allIndices,
    activeIndices: [],
    formulaTrace: `low (${low}) > high (${high}) -> target ${target} is not in array`,
    narration: `Now low (${low}) has crossed high (${high}). Target ${target} is absent after only ${inspections} comparisons.`,
  });

  return steps;
}

export interface SearchComparisonMetrics {
  binaryInspections: number;
  linearInspections: number;
  foundIndex: number;
  maxBinaryWorstCase: number;
  speedupLabel: string;
}

export function runLinearSearchComparison(
  array: readonly number[],
  target: number
): SearchComparisonMetrics {
  const steps = generateBinarySearchSteps(array, target);
  const lastStep = steps[steps.length - 1];
  const binaryInspections = lastStep ? lastStep.inspections : 0;

  let linearInspections = 0;
  let foundIndex = -1;
  for (let i = 0; i < array.length; i++) {
    linearInspections += 1;
    if (array[i] === target) {
      foundIndex = i;
      break;
    }
  }

  const maxBinaryWorstCase = array.length > 0 ? Math.floor(Math.log2(array.length)) + 1 : 0;
  const ratio = binaryInspections > 0 ? linearInspections / binaryInspections : 1;
  const speedupLabel =
    ratio > 1 ? `${ratio.toFixed(1)}x fewer checks` : 'Equal checks on this target';

  return {
    binaryInspections,
    linearInspections,
    foundIndex,
    maxBinaryWorstCase,
    speedupLabel,
  };
}

export function parseAndValidateSortedArray(raw: string): {
  valid: boolean;
  values: number[];
  error?: string;
} {
  const parts = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length < 3 || parts.length > 15) {
    return {
      valid: false,
      values: [],
      error: 'Enter between 3 and 15 distinct integers in ascending order.',
    };
  }

  const nums: number[] = [];
  for (const part of parts) {
    if (!/^-?\d+$/.test(part)) {
      return {
        valid: false,
        values: [],
        error: `"${part}" is not a valid integer.`,
      };
    }
    const parsed = Number(part);
    if (!Number.isSafeInteger(parsed) || parsed < -999 || parsed > 999) {
      return {
        valid: false,
        values: [],
        error: 'Use integers between -999 and 999 for crisp 3D monolith rendering.',
      };
    }
    nums.push(parsed);
  }

  for (let i = 1; i < nums.length; i++) {
    if (nums[i] <= nums[i - 1]) {
      return {
        valid: false,
        values: [],
        error: `Array must be strictly ascending (${nums[i]} must be greater than ${nums[i - 1]}).`,
      };
    }
  }

  return { valid: true, values: nums };
}

export interface BinarySearchPreset {
  id: string;
  label: string;
  array: readonly number[];
  target: number;
  description: string;
}

export const BINARY_SEARCH_PRESETS: readonly BinarySearchPreset[] = [
  {
    id: 'standard',
    label: 'Classic (31)',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    description: '3-iteration halving walkthrough across 9 monoliths.',
  },
  {
    id: 'edge-left',
    label: 'Left Edge (3)',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 3,
    description: 'Repeatedly discards right halves to reach index 0.',
  },
  {
    id: 'large-15',
    label: '15 Elements (77)',
    array: [4, 9, 15, 22, 28, 35, 41, 49, 54, 62, 68, 77, 83, 91, 98],
    target: 77,
    description: 'Showcases O(log n) speed — finds target in 3 checks across 15 elements.',
  },
  {
    id: 'not-found',
    label: 'Missing (27)',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 27,
    description: 'Demonstrates clean termination when low crosses high.',
  },
] as const;

export interface StepSplitZones {
  activeStart: number | null;
  activeEnd: number | null;
  discardedStart: number | null;
  discardedEnd: number | null;
  discardedSide: 'left' | 'right' | null;
  comparisonOperator: '<' | '>' | '==' | null;
  splitBoundaryIndex: number | null;
}

/**
 * Computes exact active-half, newly-discarded-half, cleave line, and comparison operator
 * for 3D visual splitting animations.
 */
export function computeStepSplitZones(
  step: BinarySearchStep,
  arrayLen: number
): StepSplitZones {
  if (arrayLen <= 0 || step.status === 'not_found') {
    return {
      activeStart: null,
      activeEnd: null,
      discardedStart: arrayLen > 0 ? 0 : null,
      discardedEnd: arrayLen > 0 ? arrayLen - 1 : null,
      discardedSide: null,
      comparisonOperator: null,
      splitBoundaryIndex: null,
    };
  }

  if (step.status === 'init' || step.mid === null) {
    return {
      activeStart: Math.max(0, step.low),
      activeEnd: Math.min(arrayLen - 1, step.high),
      discardedStart: null,
      discardedEnd: null,
      discardedSide: null,
      comparisonOperator: null,
      splitBoundaryIndex: null,
    };
  }

  if (step.status === 'found') {
    return {
      activeStart: step.mid,
      activeEnd: step.mid,
      discardedStart: null,
      discardedEnd: null,
      discardedSide: null,
      comparisonOperator: '==',
      splitBoundaryIndex: null,
    };
  }

  if (step.status === 'move_right') {
    const nextLow = step.mid + 1;
    const hasActive = nextLow <= step.high;
    return {
      activeStart: hasActive ? nextLow : null,
      activeEnd: hasActive ? step.high : null,
      discardedStart: step.low,
      discardedEnd: step.mid,
      discardedSide: 'left',
      comparisonOperator: '<',
      splitBoundaryIndex: step.mid + 0.5,
    };
  }

  // move_left
  const nextHigh = step.mid - 1;
  const hasActive = step.low <= nextHigh;
  return {
    activeStart: hasActive ? step.low : null,
    activeEnd: hasActive ? nextHigh : null,
    discardedStart: step.mid,
    discardedEnd: step.high,
    discardedSide: 'right',
    comparisonOperator: '>',
    splitBoundaryIndex: step.mid - 0.5,
  };
}

