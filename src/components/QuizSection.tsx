import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Layers, Loader2, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { QUIZ_MODULES, type QuizModule } from '../data/curriculum';
import type { TopicMasteryMap } from '../lib/identity';
import { mapTopicTextToMasteryKey } from '../lib/topicMapping';
import {
  countCompletedByPrefix,
  hasPassedQuiz,
  QUIZ_PASS_PERCENT,
  REWARD_CAPS,
  REWARD_XP,
} from '../lib/rewards';
import { postJsonWithRetry } from '../lib/apiClient';

type QuizDifficulty = 'Foundation' | 'Intermediate' | 'Advanced';
type QuizLevelFilter = 'All' | QuizDifficulty;

const DIFFICULTY_LEVELS: readonly {
  level: QuizDifficulty;
  hint: string;
  badgeStyle: string;
}[] = [
  {
    level: 'Foundation',
    hint: 'Core concepts & 1-step traces',
    badgeStyle: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
  },
  {
    level: 'Intermediate',
    hint: 'Multi-step dry runs & Big-O',
    badgeStyle: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  {
    level: 'Advanced',
    hint: 'Edge cases, overflow & bounds',
    badgeStyle: 'bg-[#FCE7F3] text-[#9D174D] border-[#F9A8D4]',
  },
];

const LEVEL_QUICK_TOPICS: Record<QuizDifficulty, readonly string[]> = {
  Foundation: [
    'Binary Search Basics',
    'Linear vs Binary Search',
    'Big-O Notation Intuition',
    'Recursion Base Cases',
    'Arrays & Index Bounds',
  ],
  Intermediate: [
    'Binary Search Dry Run',
    'Merge Sort & Divide-and-Conquer',
    'Two Pointers & Sliding Window',
    'Binary Search Trees',
    'Sorting Stability & Complexity',
  ],
  Advanced: [
    'Binary Search Lower & Upper Bounds',
    'Integer Overflow & Loop Invariants',
    'Binary Search on Answer Space',
    'Master Theorem & Recurrences',
    'Rotated Sorted Array Search',
  ],
};

const ALL_PRESET_TOPICS_LOWER = new Set(
  Object.values(LEVEL_QUICK_TOPICS)
    .flat()
    .map((topic) => topic.toLowerCase())
);

interface QuizSectionProps {
  completedLessons: string[];
  onQuizCompleted: (result: {
    quizId: string;
    quizTitle: string;
    topicKey: keyof TopicMasteryMap;
    topicLabel: string;
    score: number;
    total: number;
  }) => void;
}

function getDifficultyBadgeClass(difficulty: QuizDifficulty, active: boolean): string {
  if (active) {
    if (difficulty === 'Foundation') return 'bg-[#1D4894] text-[#93C5FD] border-[#5BA4F5]';
    if (difficulty === 'Advanced') return 'bg-[#4C1D42] text-[#F9A8D4] border-[#F472B6]';
    return 'bg-[#3D3112] text-[#FDE68A] border-[#F59E0B]';
  }
  const found = DIFFICULTY_LEVELS.find((d) => d.level === difficulty);
  return found ? found.badgeStyle : 'bg-[#E5DEC9] text-[#0F2753] border-[#CFC7AD]';
}

export function QuizSection({ completedLessons, onQuizCompleted }: QuizSectionProps) {
  const [modules, setModules] = useState<QuizModule[]>([...QUIZ_MODULES]);
  const [levelFilter, setLevelFilter] = useState<QuizLevelFilter>('All');
  const [activeQuizId, setActiveQuizId] = useState<string>(QUIZ_MODULES[0].id);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submissionNote, setSubmissionNote] = useState<string | null>(null);

  // Dynamic Multi-Level AI Quiz generator state
  const [customDifficulty, setCustomDifficulty] = useState<QuizDifficulty>('Intermediate');
  const [customTopic, setCustomTopic] = useState<string>(LEVEL_QUICK_TOPICS.Intermediate[0]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genSuccessNote, setGenSuccessNote] = useState<string | null>(null);
  const activeQuizStageRef = useRef<HTMLDivElement | null>(null);

  const visibleModules = useMemo(
    () => (levelFilter === 'All' ? modules : modules.filter((m) => m.difficulty === levelFilter)),
    [modules, levelFilter]
  );

  const activeQuiz =
    visibleModules.find((m) => m.id === activeQuizId) || visibleModules[0] || modules[0];
  const activeAlreadyPassed = hasPassedQuiz(completedLessons, activeQuiz.id);
  const answeredCount = activeQuiz.questions.filter(
    (q) => typeof selectedAnswers[q.id] === 'number'
  ).length;
  const score = activeQuiz.questions.reduce(
    (acc, q) => (selectedAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const quickTopicsForLevel = LEVEL_QUICK_TOPICS[customDifficulty];

  const handleSelectQuiz = (id: string) => {
    setActiveQuizId(id);
    setSelectedAnswers({});
    setSubmitted(false);
    setSubmissionNote(null);
  };

  const handleSelectGeneratorDifficulty = (nextLevel: QuizDifficulty) => {
    setCustomDifficulty(nextLevel);
    setGenError(null);
    // Swap topic automatically if user is on a preset chip from another level; preserve custom typed topics
    if (!customTopic.trim() || ALL_PRESET_TOPICS_LOWER.has(customTopic.trim().toLowerCase())) {
      setCustomTopic(LEVEL_QUICK_TOPICS[nextLevel][0]);
    }
    if (levelFilter !== 'All') {
      setLevelFilter(nextLevel);
      const matching = modules.filter((m) => m.difficulty === nextLevel);
      if (matching.length > 0 && !matching.some((m) => m.id === activeQuizId)) {
        handleSelectQuiz(matching[0].id);
      }
    }
  };

  const handleSelectLevelFilter = (nextFilter: QuizLevelFilter) => {
    setLevelFilter(nextFilter);
    if (nextFilter !== 'All') {
      setCustomDifficulty(nextFilter);
      if (!customTopic.trim() || ALL_PRESET_TOPICS_LOWER.has(customTopic.trim().toLowerCase())) {
        setCustomTopic(LEVEL_QUICK_TOPICS[nextFilter][0]);
      }
      const matching = modules.filter((m) => m.difficulty === nextFilter);
      if (matching.length > 0 && !matching.some((m) => m.id === activeQuizId)) {
        handleSelectQuiz(matching[0].id);
      }
    }
  };

  const handleSubmitQuiz = () => {
    if (answeredCount < activeQuiz.questions.length) return;
    const total = activeQuiz.questions.length;
    const pct = Math.round((score / Math.max(1, total)) * 100);
    const alreadyPassedBefore = hasPassedQuiz(completedLessons, activeQuiz.id);
    const passedNow = pct >= QUIZ_PASS_PERCENT;
    const claimedQuizzes = countCompletedByPrefix(completedLessons, 'quiz:');

    if (alreadyPassedBefore) {
      setSubmissionNote(
        `Practice Retry (${pct}%) — You already passed this quiz earlier (+0 XP). Try another difficulty level or topic to earn XP.`
      );
    } else if (!passedNow) {
      setSubmissionNote(
        `Scored ${pct}% — Need ≥${QUIZ_PASS_PERCENT}% to pass and unlock XP (+0 XP). Review explanations below and retry!`
      );
    } else if (claimedQuizzes >= REWARD_CAPS.MAX_QUIZZES) {
      setSubmissionNote(
        `Passed (${pct}%) — Maximum ${REWARD_CAPS.MAX_QUIZZES} unique quiz XP milestones already earned (+0 XP).`
      );
    } else {
      const earned = REWARD_XP.QUIZ_PASS_BASE + score * REWARD_XP.QUIZ_PASS_PER_CORRECT;
      setSubmissionNote(
        `Passed (${pct}%)! +${earned} XP earned once and counted toward Quiz Champion.`
      );
    }

    setSubmitted(true);
    onQuizCompleted({
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      topicKey: activeQuiz.topicKey,
      topicLabel: activeQuiz.topicLabel,
      score,
      total,
    });
  };

  const generateQuizFor = async (topicText: string, difficulty: QuizDifficulty) => {
    const clean = topicText.trim();
    if (!clean || generating) return;
    setGenerating(true);
    setGenError(null);
    setGenSuccessNote(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 28_000);

    try {
      const response = await postJsonWithRetry<{
        title?: string;
        topic?: string;
        difficulty?: string;
        questions?: QuizModule['questions'];
        error?: string;
      }>(
        '/api/quiz/generate',
        { topic: clean, difficulty },
        // Server handles multi-model fallback + fast retry within its 20s budget
        { signal: controller.signal, maxRetries: 0 }
      );
      const data = response.data;
      if (!response.ok || !data || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(response.errorMessage || data?.error || 'Could not generate a custom quiz right now.');
      }
      const topicSlug = clean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const resolvedDifficulty: QuizDifficulty =
        data.difficulty === 'Foundation' ||
        data.difficulty === 'Intermediate' ||
        data.difficulty === 'Advanced'
          ? data.difficulty
          : difficulty;
      const deterministicId = `ai-quiz-${topicSlug || 'custom'}-${resolvedDifficulty.toLowerCase()}`;
      const resolvedTopicLabel = String(data.topic || clean).slice(0, 40);
      const rawTitle = String(data.title || `${clean} (${resolvedDifficulty})`).trim();
      const titleWithLevel = rawTitle.toLowerCase().includes(resolvedDifficulty.toLowerCase())
        ? rawTitle
        : `${rawTitle} · ${resolvedDifficulty}`;

      const newMod: QuizModule = {
        id: deterministicId,
        topicKey: mapTopicTextToMasteryKey(`${resolvedTopicLabel} ${clean}`),
        topicLabel: resolvedTopicLabel,
        title: titleWithLevel,
        difficulty: resolvedDifficulty,
        estimatedMinutes: resolvedDifficulty === 'Advanced' ? 6 : resolvedDifficulty === 'Intermediate' ? 4 : 3,
        questions: data.questions.slice(0, 4).map((q: QuizModule['questions'][number], idx: number) => ({
          id: `${deterministicId}-${idx}`,
          question: String(q.question),
          options: Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [],
          correctIndex: Number(q.correctIndex) || 0,
          explanation: String(q.explanation || ''),
        })),
      };
      setModules((prev) => [newMod, ...prev.filter((m) => m.id !== deterministicId)]);
      if (levelFilter !== 'All' && levelFilter !== resolvedDifficulty) {
        setLevelFilter(resolvedDifficulty);
      }
      setActiveQuizId(newMod.id);
      setSelectedAnswers({});
      setSubmitted(false);
      setSubmissionNote(null);
      setGenSuccessNote(
        `Generated a fresh ${resolvedDifficulty} quiz on "${resolvedTopicLabel}" — start answering below!`
      );
      window.requestAnimationFrame(() => {
        activeQuizStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Quiz generation timed out. Click Retry to generate again.'
          : err instanceof Error
            ? err.message
            : 'Quiz generation failed.';
      setGenError(msg);
    } finally {
      window.clearTimeout(timeoutId);
      setGenerating(false);
    }
  };

  const handleGenerateAiQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    await generateQuizFor(customTopic, customDifficulty);
  };

  const activeDiffInfo =
    DIFFICULTY_LEVELS.find((d) => d.level === customDifficulty) || DIFFICULTY_LEVELS[1];

  return (
    <section id="quizzes" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#F5F3E7]/96 text-[#0F2753] border border-[#CFC7AD] shadow-[0_26px_64px_rgba(3,9,26,0.62)] p-5 sm:p-8 space-y-8">
          {/* Header */}
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
              Interactive Lesson Quizzes · Multi-Level Mastery
            </p>
            <h2 className="text-4xl md:text-5xl text-[#0F2753] leading-none">
              Prove Mastery Across Every Difficulty Level
            </h2>
            <p className="text-sm text-[#394D73] max-w-3xl">
              Take our {QUIZ_MODULES.length} curated core quizzes or generate fresh AI challenges
              calibrated to <strong>Foundation</strong>, <strong>Intermediate</strong>, or{' '}
              <strong>Advanced</strong> depth on any CS topic. Each unique level counts independently
              toward <strong>Quiz Champion</strong>.
            </p>
          </div>

          {/* Dedicated Multi-Level AI Quiz Studio Bar */}
          <form
            onSubmit={handleGenerateAiQuiz}
            data-testid="ai-quiz-generator-form"
            className="rounded-2xl bg-[#0B1F4B] text-[#F3F1E2] border border-[#2B4C8A] p-4 sm:p-5 space-y-4 shadow-[0_14px_30px_rgba(11,31,75,0.22)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#A8E27C]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>AI Multi-Level Quiz Generator</span>
              </div>
              <span className="font-mono text-[11px] text-[#A7B6D6]">
                Selected Level: <strong className="text-[#A8E27C]">{customDifficulty}</strong> ·{' '}
                {activeDiffInfo.hint}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              {/* Topic Input */}
              <div className="lg:col-span-5">
                <label htmlFor="ai-quiz-topic" className="sr-only">
                  Custom AI Quiz Topic
                </label>
                <input
                  id="ai-quiz-topic"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Enter any CS topic (e.g., Binary Search, Merge Sort, Graphs)"
                  className="w-full h-full rounded-xl bg-[#071535] border border-[#365CA3] px-3.5 py-2.5 text-xs sm:text-sm font-mono text-[#F3F1E2] placeholder:text-[#7D95C4] focus:outline-none focus:border-[#A8E27C]"
                />
              </div>

              {/* Tactile 3-Level Difficulty Toggle Pills */}
              <div
                role="group"
                aria-label="Quiz Difficulty Level"
                data-testid="quiz-difficulty-selector"
                className="lg:col-span-4 grid grid-cols-3 rounded-xl bg-[#071535] border border-[#365CA3] p-1 gap-1"
              >
                {DIFFICULTY_LEVELS.map(({ level }) => {
                  const selected = customDifficulty === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`quiz-level-${level.toLowerCase()}`}
                      onClick={() => handleSelectGeneratorDifficulty(level)}
                      className={`py-2 px-1 sm:px-2 rounded-lg font-mono text-[10px] sm:text-[11px] uppercase tracking-normal sm:tracking-wider whitespace-nowrap cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#A8E27C] text-[#0B1F4B] font-bold shadow-sm'
                          : 'text-[#A7B6D6] hover:text-[#F3F1E2] hover:bg-[#112A60]'
                      }`}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>

              {/* Generate CTA */}
              <div className="lg:col-span-3">
                <button
                  type="submit"
                  data-testid="generate-ai-quiz-btn"
                  disabled={generating || !customTopic.trim()}
                  className="yuga-btn-lime w-full h-full px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{generating ? `Generating ${customDifficulty}...` : `Generate ${customDifficulty}`}</span>
                </button>
              </div>
            </div>

            {/* Level-Dynamic 1-Tap Topic Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5" data-testid="quiz-quick-topics">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8DA2CB] mr-1">
                {customDifficulty} Topics:
              </span>
              {quickTopicsForLevel.map((topicChip) => (
                <button
                  key={`${customDifficulty}-${topicChip}`}
                  type="button"
                  onClick={() => setCustomTopic(topicChip)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[10px] border transition-colors cursor-pointer ${
                    customTopic.toLowerCase() === topicChip.toLowerCase()
                      ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C] font-semibold'
                      : 'bg-[#071535] border-[#2B4C8A] text-[#D7E2FA] hover:border-[#5BA4F5]'
                  }`}
                >
                  {topicChip}
                </button>
              ))}
            </div>
          </form>

          {genError && (
            <div
              role="alert"
              data-testid="quiz-gen-error"
              className="rounded-xl text-xs font-mono text-[#991B1B] bg-[#FEE2E2] border border-[#F87171] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 flex-1 min-w-[200px]">
                <p className="leading-relaxed">{genError}</p>
                <p className="text-[11px] text-[#7F1D1D]">
                  All {QUIZ_MODULES.length} curated core quizzes below (2 per level) remain 100%
                  available anytime across Foundation, Intermediate, and Advanced levels.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void generateQuizFor(customTopic, customDifficulty)}
                  className="px-3 py-1 rounded-lg bg-[#991B1B] text-white font-mono text-[11px] font-semibold uppercase cursor-pointer hover:bg-[#7F1D1D]"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setGenError(null)}
                  className="px-2.5 py-1 rounded-lg border border-[#F87171] text-[#991B1B] font-mono text-[11px] uppercase cursor-pointer hover:bg-[#FECACA]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {genSuccessNote && (
            <p
              role="status"
              data-testid="quiz-gen-success"
              className="rounded-xl text-xs font-mono text-[#14532D] bg-[#DCFCE7] border border-[#4ADE80] px-4 py-2.5 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
              <span>{genSuccessNote}</span>
            </p>
          )}

          {/* Quiz Selector Grid + Level Section Filter */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xs uppercase tracking-wider text-[#246BCE] font-semibold inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                Available Quizzes ({visibleModules.length})
              </span>

              <div
                role="group"
                aria-label="Filter quizzes by difficulty level"
                data-testid="quiz-level-filter"
                className="inline-flex flex-wrap rounded-xl bg-[#E7E2CE] border border-[#CFC7AD] p-1 gap-1"
              >
                {(['All', 'Foundation', 'Intermediate', 'Advanced'] as QuizLevelFilter[]).map(
                  (lvl) => {
                    const count =
                      lvl === 'All'
                        ? modules.length
                        : modules.filter((m) => m.difficulty === lvl).length;
                    const active = levelFilter === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={active}
                        data-testid={`quiz-filter-${lvl.toLowerCase()}`}
                        onClick={() => handleSelectLevelFilter(lvl)}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0B1F4B] text-[#A8E27C] font-semibold'
                            : 'text-[#394D73] hover:text-[#0F2753]'
                        }`}
                      >
                        {lvl === 'All' ? `All (${count})` : `${lvl} (${count})`}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Lesson quizzes"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              {visibleModules.map((mod) => {
                const active = mod.id === activeQuiz.id;
                const passed = hasPassedQuiz(completedLessons, mod.id);
                const isAiGenerated = mod.id.startsWith('ai-quiz-');
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`quiz-tab-${mod.id}`}
                    onClick={() => handleSelectQuiz(mod.id)}
                    className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      active
                        ? 'bg-[#0B1F4B] text-[#F3F1E2] border-[#0B1F4B] shadow-[0_12px_24px_rgba(15,39,83,0.28)]'
                        : 'bg-[#EFECE0] text-[#0F2753] border-[#CFC7AD] hover:border-[#0F2753]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] uppercase font-semibold ${getDifficultyBadgeClass(
                            mod.difficulty,
                            active
                          )}`}
                        >
                          {mod.difficulty}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isAiGenerated && (
                            <span
                              className={`font-mono text-[10px] uppercase font-semibold ${
                                active ? 'text-[#A8E27C]' : 'text-[#246BCE]'
                              }`}
                            >
                              AI
                            </span>
                          )}
                          {passed && (
                            <span
                              className={`font-mono text-[10px] uppercase inline-flex items-center gap-1 shrink-0 ${
                                active ? 'text-[#A8E27C]' : 'text-[#15803D] font-semibold'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Passed
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="font-yuga-display text-2xl leading-tight">{mod.title}</p>
                    </div>

                    <p
                      className={`font-mono text-[11px] ${
                        active ? 'text-[#A7B6D6]' : 'text-[#52658B]'
                      }`}
                    >
                      {mod.questions.length} Qs ·{' '}
                      {passed ? 'XP Claimed (Practice)' : `Pass ≥${QUIZ_PASS_PERCENT}% for XP`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Quiz Stage */}
          <div ref={activeQuizStageRef} className="yuga-card-cream p-6 md:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CFC7AD] pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="active-quiz-difficulty"
                    className={`px-2.5 py-0.5 rounded border font-mono text-[11px] uppercase font-semibold ${getDifficultyBadgeClass(
                      activeQuiz.difficulty,
                      false
                    )}`}
                  >
                    {activeQuiz.difficulty} Level
                  </span>
                  <span className="font-mono text-xs uppercase tracking-wider text-[#246BCE]">
                    {activeQuiz.topicLabel}
                  </span>
                </div>
                <h3
                  data-testid="active-quiz-title"
                  className="text-3xl md:text-4xl text-[#0F2753] mt-0.5"
                >
                  {activeQuiz.title}
                </h3>
              </div>

              <div className="font-mono text-xs text-[#0F2753] tabular-nums flex flex-col items-end gap-1">
                {submitted ? (
                  <span className="rounded-lg bg-[#0B1F4B] text-[#A8E27C] px-4 py-2 font-semibold">
                    Final Score: {score} / {activeQuiz.questions.length} (
                    {Math.round((score / activeQuiz.questions.length) * 100)}%)
                  </span>
                ) : (
                  <>
                    <span>
                      Answered {answeredCount} of {activeQuiz.questions.length}
                    </span>
                    {activeAlreadyPassed && (
                      <span className="text-[11px] text-[#15803D] font-semibold">
                        Already Passed · Practice Mode (+0 XP)
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            {submitted && submissionNote && (
              <div
                data-testid="quiz-xp-outcome"
                role="status"
                className="rounded-xl bg-[#0B1F4B] text-[#F3F1E2] border border-[#2B4C8A] px-4 py-3 font-mono text-xs flex items-center justify-between gap-2"
              >
                <span>{submissionNote}</span>
              </div>
            )}

            <div className="space-y-6">
              {activeQuiz.questions.map((q, qIdx) => {
                const chosen = selectedAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="rounded-xl bg-[#F5F3E7] border border-[#CFC7AD] p-5 space-y-3.5"
                  >
                    <p className="font-semibold text-sm md:text-base text-[#0F2753]">
                      <span className="font-mono text-[#246BCE] mr-2">0{qIdx + 1}.</span>
                      {q.question}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isChosen = chosen === optIdx;
                        const isRight = optIdx === q.correctIndex;
                        let stateStyle =
                          'bg-[#FFFFFF] border-[#CFC7AD] text-[#0F2753] hover:border-[#0F2753]';
                        if (submitted) {
                          if (isRight) {
                            stateStyle = 'bg-[#DCFCE7] border-[#15803D] text-[#14532D] font-semibold';
                          } else if (isChosen && !isRight) {
                            stateStyle = 'bg-[#FEE2E2] border-[#B91C1C] text-[#7F1D1D]';
                          } else {
                            stateStyle = 'bg-[#F5F3E7] border-[#DFD9C4] text-[#64748B]';
                          }
                        } else if (isChosen) {
                          stateStyle = 'bg-[#0B1F4B] border-[#0B1F4B] text-[#F3F1E2] font-semibold';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`rounded-xl text-left px-4 py-3 border text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${stateStyle}`}
                          >
                            <span>
                              <span className="font-mono text-xs mr-2 opacity-75">
                                {String.fromCharCode(65 + optIdx)}.
                              </span>
                              {opt}
                            </span>
                            {submitted && isRight && (
                              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                            )}
                            {submitted && isChosen && !isRight && (
                              <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {submitted && (
                      <div className="pt-2 border-t border-[#CFC7AD] text-xs text-[#24385E] leading-relaxed">
                        <strong className="font-mono uppercase text-[#0F2753] mr-1.5">
                          {chosen === q.correctIndex ? 'Correct:' : 'Explanation:'}
                        </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              {submitted ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnswers({});
                    setSubmitted(false);
                    setSubmissionNote(null);
                  }}
                  className="yuga-btn-navy px-5 py-2.5 font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#A8E27C]" />
                  {activeAlreadyPassed ? 'Practice Retry (+0 XP)' : 'Retry Quiz'}
                </button>
              ) : (
                <p className="text-xs font-mono text-[#52658B]">
                  {activeAlreadyPassed
                    ? 'You already earned XP for this quiz — retake anytime for practice (+0 XP).'
                    : `Score ≥${QUIZ_PASS_PERCENT}% across all ${activeQuiz.questions.length} questions to pass and earn one-time XP.`}
                </p>
              )}

              {!submitted && (
                <button
                  type="button"
                  disabled={answeredCount < activeQuiz.questions.length}
                  onClick={handleSubmitQuiz}
                  className="yuga-btn-lime px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-45"
                >
                  Submit &amp; Grade Quiz
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
