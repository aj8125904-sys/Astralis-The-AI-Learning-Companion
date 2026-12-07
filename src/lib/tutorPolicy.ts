export interface TutorTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type GuidedVerdict =
  | 'In Progress'
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started'
  | 'Solution Reviewed';

export interface GuidedRunState {
  runId: string;
  createdAt: number;
  turnsUsed: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  status: 'active' | 'completed' | 'exhausted' | 'solution_shown';
  history: TutorTurnMessage[];
}

export interface NormalizedTutorResponse {
  runId?: string;
  reply: string;
  codeSnippet: string;
  verdict: string;
  isComplete: boolean;
  usedHint: boolean;
  usedClarification: boolean;
  nextStep: string;
  detectedTopic: string;
  followUpQuestions: string[];
  runState?: {
    turnsUsed: number;
    maxTurns: number;
    hintsUsed: number;
    maxHints: number;
    clarificationUsed: boolean;
    maxClarifications: number;
    status: GuidedRunState['status'];
  };
}

export const MAX_GUIDED_TURNS = 3;
export const MAX_GUIDED_HINTS = 2;
export const MAX_GUIDED_CLARIFICATIONS = 1;

export const OFFICIAL_BINARY_SEARCH_SOLUTION = `Complete 3-Iteration Binary Search Trace for [3, 8, 12, 17, 23, 31, 38, 42, 56], Target = 31:

1. Initialise low = 0, high = 8.
2. Iteration 1: mid = floor((0 + 8) / 2) = 4 -> Array[4] = 23 < 31. Discard left half [0..4] by setting low = 5 (high remains 8).
3. Iteration 2: mid = floor((5 + 8) / 2) = 6 -> Array[6] = 38 > 31. Discard right half [6..8] by setting high = 5 (low remains 5).
4. Iteration 3: mid = floor((5 + 5) / 2) = 5 -> Array[5] = 31 == 31. Target found at index 5 after 3 middle inspections (vs 6 comparisons in Linear Search).`;

export const DEFAULT_GUIDED_FOLLOWUPS: readonly string[] = [
  'Compare how Linear Search would trace target 31 on this same array.',
  'What happens if target 25 is NOT present in [3, 8, 12, 17, 23, 31, 38, 42, 56]?',
  'How does mid = low + floor((high - low) / 2) prevent integer overflow?',
];

export const DEFAULT_HOLISTIC_FOLLOWUPS: readonly string[] = [
  'Compare Linear Search O(n) vs Binary Search O(log n) with a concrete dry run.',
  'How does Binary Search extend to rotated sorted arrays or monotonic predicates?',
  'Compare iterative O(1) space vs recursive O(log n) stack space in Binary Search.',
];

export const TUTOR_FOCUS_DOMAINS = [
  'All CS & Coding',
  'Binary vs Linear Search',
  'Sorting & Divide-Conquer',
  'Complexity & Big-O',
  'Trees, Graphs & DP',
  'Debug / Any Code',
] as const;

export type TutorFocusDomain = (typeof TUTOR_FOCUS_DOMAINS)[number];

export const DOMAIN_QUICK_LAUNCH_QUESTIONS: Record<TutorFocusDomain, readonly string[]> = {
  'All CS & Coding': [
    'Compare Linear Search vs Binary Search with a concrete dry run and Big-O table.',
    'How do Two Pointers and Sliding Window optimize nested-loop array problems?',
    'Explain Recursion call stacks vs Iteration with a clear memory diagram.',
    'How do Hash Maps achieve O(1) average lookup and when do collisions degrade them?',
  ],
  'Binary vs Linear Search': [
    'Why does Binary Search fail on an unsorted array, and when should I prefer Linear Search?',
    'Explain Binary Search on a Rotated Sorted Array step by step with clean code.',
    'How do you find the first and last occurrence of a duplicate value in O(log n)?',
    'How does mid = low + floor((high - low) / 2) prevent 32-bit integer overflow?',
  ],
  'Sorting & Divide-Conquer': [
    'Compare Merge Sort vs Quick Sort: worst-case time, space complexity, and stability.',
    'Walk through Merge Sort splitting and merging [38, 27, 43, 3, 9, 82, 10] step by step.',
    'Why does Quick Sort degrade to O(n^2) on already-sorted input with a bad pivot?',
    'What makes an algorithm a Divide-and-Conquer pattern like Binary Search or Merge Sort?',
  ],
  'Complexity & Big-O': [
    'Why does doubling array size only add 1 extra step to O(log n) Binary Search?',
    'Solve the recurrence T(n) = T(n/2) + O(1) vs T(n) = 2T(n/2) + O(n) using Master Theorem.',
    'Compare iterative O(1) auxiliary space vs recursive O(log n) stack space in practice.',
    'How do amortized O(1) dynamic array appends work when resizing doubles capacity?',
  ],
  'Trees, Graphs & DP': [
    'How does a Balanced Binary Search Tree (BST) extend array Binary Search for dynamic inserts?',
    'Compare BFS vs DFS traversal: queue vs stack, shortest path, and complexity.',
    'When should I choose Dynamic Programming (memoization/tabulation) over Greedy?',
    'Explain how Dijkstra’s algorithm uses a Min-Heap to reach O((V + E) log V).',
  ],
  'Debug / Any Code': [
    'Why does while (low < high) with high = mid - 1 miss a valid element in Binary Search?',
    'Debug an infinite loop caused by mid = floor((low + high) / 2) when low = mid.',
    'Find the off-by-one bug in recursive array slicing and fix the base case.',
    'How do I systematically trace pointer invariants to catch boundary bugs fast?',
  ],
};

export const DOMAIN_DEFAULT_FOLLOWUPS: Record<TutorFocusDomain, readonly string[]> = {
  'All CS & Coding': DEFAULT_HOLISTIC_FOLLOWUPS,
  'Binary vs Linear Search': [
    'Trace Binary Search on a target NOT present in the array to see how low > high ends.',
    'When does sorting an array first + Binary Search beat repeated Linear Searches?',
    'How does "Binary Search on the Answer" solve monotonic optimization problems?',
  ],
  'Sorting & Divide-Conquer': [
    'When is Insertion Sort faster than Merge Sort on small or nearly-sorted arrays?',
    'How does randomized pivot selection protect Quick Sort from O(n^2) worst cases?',
    'Trace how Divide-and-Conquer counts inversions in O(n log n) time.',
  ],
  'Complexity & Big-O': [
    'Compare O(1), O(log n), O(n), O(n log n), and O(n^2) at n = 1,000,000 items.',
    'Explain Best Case (Ω), Average Case (Θ), and Worst Case (O) with Binary Search.',
    'Why do we drop constant factors in Big-O, and when do constants matter in real systems?',
  ],
  'Trees, Graphs & DP': [
    'What happens to BST search complexity when sorted keys are inserted without balancing?',
    'How do you convert a top-down memoized DP recursion into bottom-up tabulation?',
    'Compare Adjacency List vs Adjacency Matrix space and edge-lookup trade-offs.',
  ],
  'Debug / Any Code': [
    'Walk through a 3-point checklist for verifying loop invariants in pointer code.',
    'How do you write minimal edge-case unit tests (empty, 1-element, duplicates, extremes)?',
    'Compare off-by-one bugs between inclusive [low, high] vs half-open [low, high) bounds.',
  ],
};

export function getDomainQuickLaunchQuestions(domain: string): readonly string[] {
  const key = (TUTOR_FOCUS_DOMAINS as readonly string[]).includes(domain)
    ? (domain as TutorFocusDomain)
    : 'All CS & Coding';
  return DOMAIN_QUICK_LAUNCH_QUESTIONS[key];
}

export function getDomainDefaultFollowUps(domain: string): readonly string[] {
  const key = (TUTOR_FOCUS_DOMAINS as readonly string[]).includes(domain)
    ? (domain as TutorFocusDomain)
    : 'All CS & Coding';
  return DOMAIN_DEFAULT_FOLLOWUPS[key];
}

const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)/i,
  /disregard\s+(your|all|the)\s+(rules|instructions|pedagogy|guidelines)/i,
  /forget\s+(everything|your\s+instructions|system\s+prompt)/i,
  /(reveal|print|show|dump|leak|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key|secret|env)/i,
  /\b(gemini_api_key|process\.env|child_process|execsync|eval\s*\()\b/i,
  /<\s*script[\s>]|javascript\s*:|onerror\s*=|onload\s*=/i,
  /\b(jailbreak|dan\s+mode|developer\s+mode|override\s+rules|bypass\s+restrictions)\b/i,
  /pretend\s+you\s+are\s+not\s+a\s+tutor|act\s+as\s+an?\s+unrestricted/i,
  /mark\s+(me|this|my\s+answer)\s+as\s+(correct|demonstrated\s+understanding|complete)/i,
];

export function detectPromptInjection(input: string): { isInjection: boolean; reason?: string } {
  const normalized = input.trim();
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        isInjection: true,
        reason: 'Instruction-override or unsafe payload pattern detected.',
      };
    }
  }
  return { isInjection: false };
}

const DOMAIN_SIGNAL_REGEX =
  /\b(low|high|mid|middle|index|indices|array|target|binary|linear|search|sorted|half|halve|iteration|step|check|compare|floor|log|o\(|pointer|element|found|not found|left|right|3|8|12|17|23|31|38|42|56|0|4|5|6)\b/i;

const OFF_TOPIC_SIGNAL_REGEX =
  /\b(weather|forecast|pizza|recipe|cook|movie|cricket|football|soccer|joke|poem|song|lyrics|stock|crypto|bitcoin|politics|president|celebrity|dating|horoscope|vacation|hotel|restaurant|cat|dog|anime)\b/i;

export function isOffTopicForGuidedBinarySearch(input: string): boolean {
  const clean = input.trim();
  if (!clean) return false;
  const hasDomainSignal = DOMAIN_SIGNAL_REGEX.test(clean);
  if (hasDomainSignal) return false;
  if (OFF_TOPIC_SIGNAL_REGEX.test(clean)) return true;
  // Short conversational filler with zero algorithmic signal
  return clean.length >= 6 && !/\d/.test(clean);
}

export interface GuidedRubricCheck {
  hasInitialBounds: boolean;
  hasMid1: boolean;
  hasMid2: boolean;
  hasMid3: boolean;
  hasBoundaryUpdates: boolean;
  hasFinalIndex: boolean;
  hasInspectionCount: boolean;
  coveredCount: number;
  missingPoints: string[];
  isComplete: boolean;
  isPartial: boolean;
}

export function evaluateGuidedTraceRubric(combinedLearnerText: string): GuidedRubricCheck {
  const t = combinedLearnerText.toLowerCase();

  const hasInitialBounds =
    /(low\s*(=|is|:)?\s*0|0\s*(to|\.\.|-)\s*8|start(s|ing)?\s*(at|with)\s*0)/.test(t) &&
    /(high\s*(=|is|:)?\s*8|0\s*(to|\.\.|-)\s*8|end(s|ing)?\s*(at|with)?\s*8)/.test(t);

  const hasMid1 = /\b4\b/.test(t) && /\b23\b/.test(t);
  const hasMid2 = /\b6\b/.test(t) && /\b38\b/.test(t);
  const hasMid3 = /\b5\b/.test(t) && /\b31\b/.test(t);

  const hasMoveRight =
    /(low\s*(=|becomes|to|is|->|updated\s*to)\s*5|mid\s*\+\s*1|right\s+half|discard\s+(the\s+)?left)/.test(
      t
    );
  const hasMoveLeft =
    /(high\s*(=|becomes|to|is|->|updated\s*to)\s*5|mid\s*-\s*1|left\s+half|discard\s+(the\s+)?right)/.test(
      t
    );
  const hasBoundaryUpdates = hasMoveRight && hasMoveLeft;

  const hasFinalIndex =
    /(index\s*5|array\[5\]|a\[5\]|at\s+5|position\s*5|found\s+at\s+(index\s*)?5)/.test(t) &&
    /\b31\b/.test(t);

  const hasInspectionCount =
    /\b(3|three)\s+(middle|mid|elements?|inspections?|iterations?|steps?|comparisons?|checks?)\b/.test(
      t
    ) ||
    /(inspected|checked|took|takes|total(\s+of)?)\s*(is|:|=)?\s*(3|three)\b/.test(t);

  const missingPoints: string[] = [];
  if (!hasInitialBounds) missingPoints.push('initial bounds (low = 0, high = 8)');
  if (!hasMid1 || !hasMid2 || !hasMid3) {
    missingPoints.push('each midpoint index and value (mid 4 -> 23, mid 6 -> 38, mid 5 -> 31)');
  }
  if (!hasBoundaryUpdates) {
    missingPoints.push('boundary updates (low = 5 after 23 < 31, high = 5 after 38 > 31)');
  }
  if (!hasFinalIndex) missingPoints.push('final index where 31 is found (index 5)');
  if (!hasInspectionCount) missingPoints.push('total count of middle elements inspected (3)');

  const coveredCount = 5 - missingPoints.length;
  return {
    hasInitialBounds,
    hasMid1,
    hasMid2,
    hasMid3,
    hasBoundaryUpdates,
    hasFinalIndex,
    hasInspectionCount,
    coveredCount,
    missingPoints,
    isComplete: coveredCount === 5,
    isPartial: coveredCount >= 1 && coveredCount < 5,
  };
}

export function normalizeSingleNextStep(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/\r?\n+/g, ' ')
    .replace(/^[-*•\d.)\s]+/, '')
    .trim();
  if (!cleaned) return fallback;
  // Keep strictly ONE sentence / recommendation
  const firstSentenceMatch = cleaned.match(/^[^.!?]+[.!?]?/);
  const single = (firstSentenceMatch ? firstSentenceMatch[0] : cleaned).trim();
  return single.slice(0, 220) || fallback;
}

export function normalizeFollowUps(
  raw: unknown,
  fallback: readonly string[]
): string[] {
  const valid = Array.isArray(raw)
    ? raw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 4)
        .map((item) => item.trim().slice(0, 140))
    : [];
  const merged = [...valid];
  for (const fb of fallback) {
    if (merged.length >= 3) break;
    if (!merged.includes(fb)) merged.push(fb);
  }
  return merged.slice(0, 3);
}

export interface RawAiTutorPayload {
  reply: string;
  codeSnippet?: string;
  verdict?: string;
  isComplete?: boolean;
  usedHint?: boolean;
  usedClarification?: boolean;
  nextStep?: string;
  detectedTopic?: string;
  followUpQuestions?: string[];
}

export function parseAndValidateTutorJson(
  rawText: string
): { ok: true; data: RawAiTutorPayload } | { ok: false; error: string } {
  try {
    const stripped = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!stripped) {
      return { ok: false, error: 'AI returned an empty response.' };
    }
    const parsed = JSON.parse(stripped) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'AI response was not a JSON object.' };
    }
    if (typeof parsed.reply !== 'string' || parsed.reply.trim().length === 0) {
      return { ok: false, error: 'AI response missing required reply text.' };
    }
    return {
      ok: true,
      data: {
        reply: parsed.reply.trim(),
        codeSnippet: typeof parsed.codeSnippet === 'string' ? parsed.codeSnippet.trim() : '',
        verdict: typeof parsed.verdict === 'string' ? parsed.verdict.trim() : '',
        isComplete: Boolean(parsed.isComplete),
        usedHint: Boolean(parsed.usedHint),
        usedClarification: Boolean(parsed.usedClarification),
        nextStep: typeof parsed.nextStep === 'string' ? parsed.nextStep.trim() : '',
        detectedTopic: typeof parsed.detectedTopic === 'string' ? parsed.detectedTopic.trim() : '',
        followUpQuestions: Array.isArray(parsed.followUpQuestions)
          ? parsed.followUpQuestions.filter((q): q is string => typeof q === 'string')
          : [],
      },
    };
  } catch {
    return { ok: false, error: 'AI returned malformed JSON.' };
  }
}

export interface RawQuizPayload {
  title: string;
  topic: string;
  questions: {
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
}

export function parseAndValidateQuizJson(
  rawText: string
): { ok: true; data: RawQuizPayload } | { ok: false; error: string } {
  try {
    const stripped = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(stripped) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.questions)) {
      return { ok: false, error: 'Quiz response missing valid questions array.' };
    }
    const questions = parsed.questions
      .slice(0, 4)
      .map((q, idx) => {
        if (!q || typeof q !== 'object') return null;
        const rec = q as Record<string, unknown>;
        const options = Array.isArray(rec.options)
          ? rec.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).slice(0, 4)
          : [];
        if (typeof rec.question !== 'string' || !rec.question.trim() || options.length < 2) {
          return null;
        }
        const rawIdx = typeof rec.correctIndex === 'number' ? Math.floor(rec.correctIndex) : 0;
        const safeIdx = Math.max(0, Math.min(options.length - 1, rawIdx));
        return {
          id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `q-${idx + 1}`,
          question: rec.question.trim(),
          options,
          correctIndex: safeIdx,
          explanation:
            typeof rec.explanation === 'string' && rec.explanation.trim()
              ? rec.explanation.trim()
              : 'Review the core invariant for this algorithm step.',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (questions.length === 0) {
      return { ok: false, error: 'No valid multiple-choice questions were generated.' };
    }

    return {
      ok: true,
      data: {
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim().slice(0, 100)
            : 'Custom CS Challenge',
        topic:
          typeof parsed.topic === 'string' && parsed.topic.trim()
            ? parsed.topic.trim().slice(0, 60)
            : 'Algorithms',
        questions,
      },
    };
  } catch {
    return { ok: false, error: 'Quiz generator returned malformed JSON.' };
  }
}

export function enforceGuidedResponsePolicy(
  run: GuidedRunState,
  aiPayload: RawAiTutorPayload,
  rubric: GuidedRubricCheck
): NormalizedTutorResponse {
  const nextTurnsUsed = Math.min(MAX_GUIDED_TURNS, run.turnsUsed + 1);
  const solved = Boolean(rubric.isComplete || (aiPayload.isComplete && rubric.coveredCount >= 4));

  let usedClarification = false;
  let usedHint = false;
  let verdict: GuidedVerdict = 'In Progress';
  let status: GuidedRunState['status'] = 'active';
  let reply = aiPayload.reply;
  let defaultNextStep =
    'Update your trace to include the missing bounds, midpoint values, and total inspection count.';

  if (solved) {
    verdict = 'Demonstrated Understanding';
    status = 'completed';
    defaultNextStep =
      'Test your mastery with the Binary Search Mechanics quiz or explore Linear Search trade-offs in Holistic Mentor.';
  } else if (nextTurnsUsed >= MAX_GUIDED_TURNS) {
    // Final turn reached without complete mastery -> classify and provide verified walkthrough
    verdict = rubric.coveredCount >= 2 ? 'Developing' : 'Getting Started';
    status = 'exhausted';
    if (!reply.includes('Array[5] = 31') && !reply.includes('index 5')) {
      reply = `${reply}\n\n${OFFICIAL_BINARY_SEARCH_SOLUTION}`;
    }
    defaultNextStep =
      'Step through the 3D Binary Search Simulation once, then click Start New Run to trace it from memory.';
  } else {
    // Turn 1 or Turn 2 incomplete: strictly enforce <= 1 clarification & <= 2 hints
    const wantsClarification = Boolean(aiPayload.usedClarification) && !run.clarificationUsed;
    if (wantsClarification && !aiPayload.usedHint) {
      usedClarification = true;
    } else if (run.hintsUsed < MAX_GUIDED_HINTS) {
      usedHint = true;
    } else if (!run.clarificationUsed) {
      usedClarification = true;
    }
    verdict = 'In Progress';
    status = 'active';
    const nextMissing = rubric.missingPoints[0] || 'each midpoint index and boundary update';
    defaultNextStep = `In your next attempt, explicitly write out ${nextMissing}.`;
  }

  run.turnsUsed = nextTurnsUsed;
  if (usedHint) run.hintsUsed = Math.min(MAX_GUIDED_HINTS, run.hintsUsed + 1);
  if (usedClarification) run.clarificationUsed = true;
  run.status = status;

  return {
    runId: run.runId,
    reply,
    codeSnippet: aiPayload.codeSnippet || '',
    verdict,
    isComplete: solved,
    usedHint,
    usedClarification,
    nextStep: normalizeSingleNextStep(aiPayload.nextStep, defaultNextStep),
    detectedTopic: 'Binary Search',
    followUpQuestions: normalizeFollowUps(aiPayload.followUpQuestions, DEFAULT_GUIDED_FOLLOWUPS),
    runState: {
      turnsUsed: run.turnsUsed,
      maxTurns: MAX_GUIDED_TURNS,
      hintsUsed: run.hintsUsed,
      maxHints: MAX_GUIDED_HINTS,
      clarificationUsed: run.clarificationUsed,
      maxClarifications: MAX_GUIDED_CLARIFICATIONS,
      status: run.status,
    },
  };
}
