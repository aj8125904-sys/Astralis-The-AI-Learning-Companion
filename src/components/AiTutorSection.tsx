import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Eye,
  Languages,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_PRACTICE_ARRAY, DEFAULT_PRACTICE_TARGET } from '../lib/binarySearch';
import {
  getDomainQuickLaunchQuestions,
  TUTOR_FOCUS_DOMAINS,
  type TutorFocusDomain,
} from '../lib/tutorPolicy';
import type { SavedTutorMessage } from '../lib/identity';
import { postJsonWithRetry } from '../lib/apiClient';

export interface GuidedTutorSessionState {
  runId: string | null;
  turn: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  status: 'active' | 'completed' | 'exhausted' | 'solution_shown';
}

export const INITIAL_GUIDED_SESSION: GuidedTutorSessionState = {
  runId: null,
  turn: 0,
  hintsUsed: 0,
  clarificationUsed: false,
  status: 'active',
};

interface AiTutorSectionProps {
  learnerName: string;
  savedMessages: SavedTutorMessage[];
  injectedPrompt: string | null;
  activeMode?: 'holistic' | 'guided';
  onChangeMode?: (mode: 'holistic' | 'guided') => void;
  guidedSession?: GuidedTutorSessionState;
  onUpdateGuidedSession?: (
    updater:
      | GuidedTutorSessionState
      | ((prev: GuidedTutorSessionState) => GuidedTutorSessionState)
  ) => void;
  onClearInjectedPrompt: () => void;
  onAppendTutorMessage: (
    msg: SavedTutorMessage,
    topicBoost?: string,
    sourceUserPrompt?: string
  ) => void;
  onResetGuidedMessages: () => void;
  onResetHolisticMessages?: () => void;
}

/**
 * Safely renders **bold** headers and `inline code` tokens inside tutor replies
 * using pure React elements (zero HTML injection / dangerouslySetInnerHTML).
 */
function renderFormattedInline(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((segment, i) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[#A8E27C]">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="px-1.5 py-0.5 rounded bg-[#040D22] border border-[#2B4C8A] font-mono text-[12px] text-[#E9D89C]"
        >
          {segment.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${i}`}>{segment}</React.Fragment>;
  });
}

function renderFormattedTutorText(content: string): React.ReactNode {
  const lines = content.split('\n');
  return lines.map((line, idx) => (
    <React.Fragment key={`ln-${idx}`}>
      {renderFormattedInline(line, `ln-${idx}`)}
      {idx < lines.length - 1 ? '\n' : null}
    </React.Fragment>
  ));
}

export function AiTutorSection({
  learnerName,
  savedMessages,
  injectedPrompt,
  activeMode: controlledMode,
  onChangeMode,
  guidedSession: controlledGuidedSession,
  onUpdateGuidedSession,
  onClearInjectedPrompt,
  onAppendTutorMessage,
  onResetGuidedMessages,
  onResetHolisticMessages,
}: AiTutorSectionProps) {
  const [localMode, setLocalMode] = useState<'holistic' | 'guided'>('holistic');
  const [localGuidedSession, setLocalGuidedSession] =
    useState<GuidedTutorSessionState>(INITIAL_GUIDED_SESSION);

  const mode = controlledMode ?? localMode;
  const setMode = useCallback(
    (nextMode: 'holistic' | 'guided') => {
      if (onChangeMode) {
        onChangeMode(nextMode);
      } else {
        setLocalMode(nextMode);
      }
    },
    [onChangeMode]
  );

  const guidedSession = controlledGuidedSession ?? localGuidedSession;
  const updateGuidedSession = useCallback(
    (
      updater:
        | GuidedTutorSessionState
        | ((prev: GuidedTutorSessionState) => GuidedTutorSessionState)
    ) => {
      if (onUpdateGuidedSession) {
        onUpdateGuidedSession(updater);
      } else {
        setLocalGuidedSession(updater);
      }
    },
    [onUpdateGuidedSession]
  );

  const guidedRunId = guidedSession.runId;
  const guidedTurn = guidedSession.turn;
  const hintsUsed = guidedSession.hintsUsed;
  const clarificationUsed = guidedSession.clarificationUsed;
  const guidedStatus = guidedSession.status;

  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hinglish'>('en');
  const [selectedTopic, setSelectedTopic] = useState<TutorFocusDomain>(TUTOR_FOCUS_DOMAINS[0]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [pendingExchange, setPendingExchange] = useState<{
    userMsg: SavedTutorMessage;
    failed: boolean;
  } | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const visibleMessages = savedMessages.filter((m) => m.mode === mode);
  const visiblePending =
    pendingExchange && pendingExchange.userMsg.mode === mode ? pendingExchange : null;
  const guidedDone = guidedStatus !== 'active' || guidedTurn >= 3;
  const quickLaunchQuestions = getDomainQuickLaunchQuestions(selectedTopic);

  const handleCopyCode = async (msgId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeId(msgId);
      window.setTimeout(() => {
        setCopiedCodeId((curr) => (curr === msgId ? null : curr));
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const ensureServerGuidedRun = useCallback(async (): Promise<string | null> => {
    try {
      const response = await postJsonWithRetry<{ runId?: string }>(
        '/api/tutor/run/start',
        {},
        { maxRetries: 1, retryDelayMs: 600 }
      );
      if (!response.ok || !response.data) return null;
      if (typeof response.data.runId === 'string') {
        updateGuidedSession((prev) => ({ ...prev, runId: response.data!.runId! }));
        return response.data.runId;
      }
      return null;
    } catch {
      return null;
    }
  }, [updateGuidedSession]);

  // Mint an initial guided run ID when entering guided mode
  useEffect(() => {
    if (mode === 'guided' && !guidedRunId) {
      void ensureServerGuidedRun();
    }
  }, [mode, guidedRunId, ensureServerGuidedRun]);

  useEffect(() => {
    if (injectedPrompt) {
      setMode('holistic');
      setInput(injectedPrompt);
      setValidationError(null);
      onClearInjectedPrompt();
    }
  }, [injectedPrompt, onClearInjectedPrompt, setMode]);

  useEffect(() => {
    const totalRendered = visibleMessages.length + (visiblePending ? 1 : 0);
    if (totalRendered > prevMsgCountRef.current && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
    prevMsgCountRef.current = totalRendered;
  }, [visibleMessages.length, visiblePending, sending]);

  const sendMessage = async (
    overrideText?: string,
    overrideMode?: 'holistic' | 'guided',
    isRetry = false
  ) => {
    const activeMode = overrideMode || mode;
    const rawText = overrideText ?? input;
    const text = rawText.trim();

    if (sending) return;
    if (!text) {
      setValidationError(
        activeMode === 'guided'
          ? 'Enter your Binary Search trace explanation before submitting.'
          : 'Enter a programming or algorithm question before asking the mentor.'
      );
      return;
    }
    if (activeMode === 'guided' && guidedDone) {
      setValidationError('This 3-turn run is complete. Click Start New Run to trace again.');
      return;
    }

    setValidationError(null);
    setApiError(null);
    if (!overrideText) setInput('');

    // Keep outgoing user prompt in pendingExchange until the AI responds so failed requests never leave orphan bubbles in saved history/Firestore
    const outgoingUserMsg: SavedTutorMessage =
      isRetry && pendingExchange && pendingExchange.userMsg.mode === activeMode
        ? pendingExchange.userMsg
        : {
            id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            mode: activeMode,
            role: 'user',
            topic: activeMode === 'guided' ? 'Binary Search' : selectedTopic,
            content: text,
            createdAt: new Date().toISOString(),
          };
    setPendingExchange({ userMsg: outgoingUserMsg, failed: false });

    setSending(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 28_000);

    try {
      const historyPayload = savedMessages
        .filter((m) => m.mode === activeMode)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await postJsonWithRetry<{
        runId?: string;
        reply?: string;
        codeSnippet?: string;
        verdict?: string;
        nextStep?: string;
        detectedTopic?: string;
        followUpQuestions?: unknown[];
        error?: string;
        errorKind?: string;
        retryable?: boolean;
        runState?: {
          turnsUsed?: number;
          hintsUsed?: number;
          clarificationUsed?: boolean;
          status?: 'active' | 'completed' | 'exhausted' | 'solution_shown';
        };
      }>(
        '/api/tutor/chat',
        {
          mode: activeMode,
          runId: activeMode === 'guided' ? guidedRunId || undefined : undefined,
          clientRunState:
            activeMode === 'guided'
              ? {
                  turnsUsed: guidedTurn,
                  hintsUsed,
                  clarificationUsed,
                  status: guidedStatus,
                }
              : undefined,
          message: text,
          history: historyPayload,
          topic: activeMode === 'guided' ? 'Binary Search' : selectedTopic,
          learnerName,
          preferredLanguage,
        },
        // Server handles model fallback + fast retries within its strict 20s budget; avoid client retry stacking
        { signal: controller.signal, maxRetries: 0 }
      );

      const data = response.data || {};
      if (!response.ok) {
        if (data?.runState && activeMode === 'guided') {
          updateGuidedSession((prev) => ({
            ...prev,
            turn: Number(data.runState?.turnsUsed ?? prev.turn),
            hintsUsed: Number(data.runState?.hintsUsed ?? prev.hintsUsed),
            clarificationUsed: Boolean(data.runState?.clarificationUsed),
            status: data.runState?.status || 'exhausted',
          }));
        }
        throw new Error(response.errorMessage || data?.error || 'AI Tutor request failed.');
      }

      if (activeMode === 'guided') {
        updateGuidedSession((prev) => ({
          runId: typeof data.runId === 'string' ? data.runId : prev.runId,
          turn: data.runState ? Number(data.runState.turnsUsed ?? 0) : prev.turn,
          hintsUsed: data.runState ? Number(data.runState.hintsUsed ?? 0) : prev.hintsUsed,
          clarificationUsed: data.runState
            ? Boolean(data.runState.clarificationUsed)
            : prev.clarificationUsed,
          status: data.runState?.status || prev.status,
        }));
      }

      const assistantMsg: SavedTutorMessage = {
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: activeMode,
        role: 'assistant',
        topic: String(data.detectedTopic || selectedTopic),
        content: String(data.reply || ''),
        codeSnippet:
          typeof data.codeSnippet === 'string' && data.codeSnippet.trim()
            ? data.codeSnippet
            : undefined,
        verdict: typeof data.verdict === 'string' ? data.verdict : undefined,
        nextStep:
          typeof data.nextStep === 'string' && data.nextStep.trim() ? data.nextStep : undefined,
        followUps: Array.isArray(data.followUpQuestions)
          ? data.followUpQuestions.filter((q: unknown) => typeof q === 'string').slice(0, 3)
          : [],
        createdAt: new Date().toISOString(),
      };
      // Commit user + assistant messages atomically only after a real reply arrives
      setPendingExchange(null);
      onAppendTutorMessage(outgoingUserMsg);
      onAppendTutorMessage(assistantMsg, assistantMsg.topic, text);
    } catch (err) {
      if (!overrideText) {
        setInput(text);
      }
      setPendingExchange({ userMsg: outgoingUserMsg, failed: true });
      const msg =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'The AI Tutor took too long to respond. Click Retry to try again.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI Tutor right now.';
      setApiError(msg);
    } finally {
      window.clearTimeout(timeoutId);
      setSending(false);
    }
  };

  const handleShowSolution = async () => {
    if (sending) return;
    setValidationError(null);
    setApiError(null);
    setSending(true);
    try {
      const response = await postJsonWithRetry<{
        runId?: string;
        reply?: string;
        codeSnippet?: string;
        verdict?: string;
        nextStep?: string;
        followUpQuestions?: unknown[];
        error?: string;
        runState?: {
          turnsUsed?: number;
          hintsUsed?: number;
          clarificationUsed?: boolean;
          status?: 'active' | 'completed' | 'exhausted' | 'solution_shown';
        };
      }>(
        '/api/tutor/run/solution',
        { runId: guidedRunId },
        { maxRetries: 1, retryDelayMs: 600 }
      );
      const data = response.data || {};
      if (!response.ok) {
        throw new Error(response.errorMessage || data?.error || 'Could not load official solution.');
      }
      updateGuidedSession((prev) => ({
        runId: typeof data.runId === 'string' ? data.runId : prev.runId,
        turn: data.runState ? Number(data.runState.turnsUsed ?? prev.turn) : prev.turn,
        hintsUsed: data.runState ? Number(data.runState.hintsUsed ?? prev.hintsUsed) : prev.hintsUsed,
        clarificationUsed: data.runState
          ? Boolean(data.runState.clarificationUsed)
          : prev.clarificationUsed,
        status: data.runState?.status || 'solution_shown',
      }));

      const solMsg: SavedTutorMessage = {
        id: `sol_${Date.now()}`,
        mode: 'guided',
        role: 'assistant',
        topic: 'Binary Search',
        content: String(data.reply || ''),
        codeSnippet:
          typeof data.codeSnippet === 'string' && data.codeSnippet.trim()
            ? data.codeSnippet
            : undefined,
        verdict: String(data.verdict || 'Solution Reviewed'),
        nextStep: typeof data.nextStep === 'string' ? data.nextStep : undefined,
        followUps: Array.isArray(data.followUpQuestions)
          ? data.followUpQuestions.filter((q: unknown): q is string => typeof q === 'string')
          : [],
        createdAt: new Date().toISOString(),
      };
      onAppendTutorMessage(solMsg, 'Binary Search');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load official solution.');
    } finally {
      setSending(false);
    }
  };

  const handleResetGuidedRun = async () => {
    updateGuidedSession(INITIAL_GUIDED_SESSION);
    setApiError(null);
    setPendingExchange(null);
    setValidationError(null);
    setInput('');
    onResetGuidedMessages();
    const freshId = await ensureServerGuidedRun();
    if (freshId) {
      updateGuidedSession((prev) => ({ ...prev, runId: freshId }));
    }
  };

  const handleFollowUpClick = (question: string) => {
    setMode('holistic');
    void sendMessage(question, 'holistic');
  };

  return (
    <section
      id="tutor-workspace"
      className="py-4 md:py-6"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header + Mode Switch */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#A8E27C]">
              Holistic AI CS Mentor &amp; Socratic Coach · Guided by Aria
            </p>
            <h2 className="text-4xl md:text-5xl text-[#F3F1E2] leading-none">
              Teach, Don’t Tell — Plus Deep Follow-Ups
            </h2>
            <p className="text-sm text-[#A7B6D6] max-w-2xl">
              Master Binary Search through guided 3-turn Socratic tracing, or switch to Holistic CS
              Mentor to connect Linear Search, Sorting, Recursion, Complexity, Trees, and any
              programming concept with dynamic follow-up questions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="AI Tutor mode"
            className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl border border-[#2B4C8A] bg-[#071535] p-1 gap-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'holistic'}
              onClick={() => {
                setMode('holistic');
                setValidationError(null);
                setApiError(null);
              }}
              className={`px-2.5 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2 ${
                mode === 'holistic'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Holistic CS Mentor</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'guided'}
              onClick={() => {
                setMode('guided');
                setValidationError(null);
                setApiError(null);
              }}
              className={`px-2.5 sm:px-4 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2 ${
                mode === 'guided'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Guided 3-Turn</span>
            </button>
          </div>
        </div>

        {/* Workspace 2-Column Split */}
        <div
          key={mode}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch kshitij-fade-slide"
        >
          {/* Left Context & Starter Prompts Column */}
          <aside className="lg:col-span-4 yuga-card-dark p-6 flex flex-col justify-between space-y-6">
            {mode === 'guided' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#2B4C8A] pb-3">
                  <h3 className="text-3xl text-[#F3F1E2]">Practice Problem</h3>
                  <span className="font-mono text-xs text-[#A8E27C]">
                    Target: {DEFAULT_PRACTICE_TARGET}
                  </span>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6] mb-2">
                    Sorted Array (Zero-Based Indices)
                  </p>
                  <div className="grid grid-cols-9 gap-1">
                    {DEFAULT_PRACTICE_ARRAY.map((val, i) => (
                      <div
                        key={i}
                        className={`py-2 text-center border font-mono ${
                          val === DEFAULT_PRACTICE_TARGET
                            ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C]'
                            : 'bg-[#071535] border-[#2B4C8A] text-[#F3F1E2]'
                        }`}
                      >
                        <div className="text-xs font-bold tabular-nums">{val}</div>
                        <div className="text-[10px] text-[#A7B6D6]">{i}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 text-xs text-[#D7E2FA]">
                  <p className="font-semibold text-[#F3F1E2]">
                    Include all five trace details in your explanation:
                  </p>
                  <ol className="space-y-1.5 text-[#A7B6D6]">
                    <li>1. Initial values of low and high.</li>
                    <li>2. Every mid index and Array[mid] value checked.</li>
                    <li>3. How low or high updates after each comparison.</li>
                    <li>4. Final index where target 31 is found.</li>
                    <li>5. Total number of middle elements inspected.</li>
                  </ol>
                </div>

                <div className="border-t border-[#2B4C8A] pt-4 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#A7B6D6] tabular-nums">
                    Turn {guidedTurn}/3 · Hints {hintsUsed}/2 · Clarif {clarificationUsed ? 1 : 0}/1
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleResetGuidedRun()}
                    className="font-mono text-xs uppercase text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Start New Run
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="border-b border-[#2B4C8A] pb-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                    Holistic Programming Scope
                  </p>
                  <h3 className="text-3xl text-[#F3F1E2] mt-1">Explore Any CS Concept</h3>
                  <p className="text-xs text-[#A7B6D6] mt-1 leading-relaxed">
                    Go far beyond Binary Search—compare Linear Search, master Big-O recurrences,
                    debug Recursion, or map DSA patterns with live follow-up prompts.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6]">
                    Focus Domain
                  </p>
                  <div className="flex flex-wrap gap-1.5" data-testid="tutor-domain-list">
                    {TUTOR_FOCUS_DOMAINS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        aria-pressed={selectedTopic === topic}
                        onClick={() => {
                          setSelectedTopic(topic);
                          setValidationError(null);
                        }}
                        className={`px-2.5 py-1.5 font-mono text-[11px] border cursor-pointer transition-colors ${
                          selectedTopic === topic
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                            : 'bg-[#071535] text-[#A7B6D6] border-[#2B4C8A] hover:text-[#F3F1E2]'
                        }`}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8DA2CB] leading-snug">
                    Switches suggested prompts below — you can still ask any CS or coding question freely.
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6]">
                    Quick Launch · <span className="text-[#A8E27C]">{selectedTopic}</span>
                  </p>
                  <div className="space-y-2" data-testid="tutor-quick-launch-list">
                    {quickLaunchQuestions.map((q) => (
                      <button
                        key={`${selectedTopic}-${q}`}
                        type="button"
                        disabled={sending}
                        onClick={() => void sendMessage(q, 'holistic')}
                        className="w-full text-left px-3 py-2.5 bg-[#071535] hover:bg-[#173678] border border-[#2B4C8A] text-xs text-[#D7E2FA] hover:text-[#F3F1E2] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </aside>

          {/* Right Live Conversation & Follow-Up Stage */}
          <div className="lg:col-span-8 yuga-card-dark flex flex-col min-h-[540px] max-h-[680px]">
            {/* Top Status Strip */}
            <div className="px-5 py-3 border-b border-[#2B4C8A] bg-[#071535] flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <span className="text-[#A8E27C] uppercase tracking-wider">
                {mode === 'guided'
                  ? `Guided Binary Search · Turn ${guidedTurn} of 3`
                  : `Holistic CS Mentor · ${selectedTopic}`}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Tutor reply language"
                  data-testid="tutor-language-toggle"
                  className="inline-flex rounded-xl border border-[#2B4C8A] bg-[#0B1F4B] p-0.5 gap-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={preferredLanguage === 'en'}
                    data-testid="tutor-lang-en"
                    onClick={() => setPreferredLanguage('en')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] uppercase cursor-pointer transition-colors ${
                      preferredLanguage === 'en'
                        ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                        : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    aria-pressed={preferredLanguage === 'hinglish'}
                    data-testid="tutor-lang-hinglish"
                    onClick={() => setPreferredLanguage('hinglish')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] uppercase inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      preferredLanguage === 'hinglish'
                        ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                        : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                    }`}
                  >
                    <Languages className="w-3 h-3" />
                    Hinglish
                  </button>
                </div>
                {mode === 'holistic' && (visibleMessages.length > 0 || visiblePending) && onResetHolisticMessages && (
                  <button
                    type="button"
                    onClick={() => {
                      setApiError(null);
                      setPendingExchange(null);
                      setValidationError(null);
                      onResetHolisticMessages();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#2B4C8A] text-[10px] uppercase text-[#A7B6D6] hover:text-[#FCA5A5] hover:border-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                )}
                <span className="text-[#A7B6D6]">
                  {mode === 'guided'
                    ? `Hints ${hintsUsed}/2 · Clarification ${clarificationUsed ? '1/1 used' : '0/1 available'}`
                    : `${visibleMessages.length} saved`}
                </span>
              </div>
            </div>

            {/* Message History Feed */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-5 space-y-5">
              {visibleMessages.length === 0 && !visiblePending ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-3">
                  <Sparkles className="w-8 h-8 text-[#A8E27C]" />
                  <h4 className="font-yuga-display text-3xl text-[#F3F1E2]">
                    {mode === 'guided'
                      ? 'Write your Binary Search trace below'
                      : 'Ask any algorithm or programming question'}
                  </h4>
                  <p className="text-sm text-[#A7B6D6] max-w-md leading-relaxed">
                    {mode === 'guided'
                      ? 'Explain how Binary Search locates 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. I will guide any missing steps without spoiling the answer.'
                      : 'Ask about Linear Search vs Binary Search, recursion call stacks, sorting trade-offs, two pointers, or click any Quick Launch Question on the left.'}
                  </p>
                </div>
              ) : (
                <>
                  {visibleMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[92%] p-4 border ${
                          msg.role === 'user'
                            ? 'bg-[#1D4894] border-[#5BA4F5] text-[#F3F1E2]'
                            : 'bg-[#071535] border-[#2B4C8A] text-[#F3F1E2]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] mb-2">
                          <span className={msg.role === 'user' ? 'text-[#A8E27C]' : 'text-[#5BA4F5]'}>
                            {msg.role === 'user' ? learnerName : `AI Tutor · ${msg.topic}`}
                          </span>
                          <div className="flex items-center gap-2">
                            {msg.role === 'assistant' && typeof msg.xpAwarded === 'boolean' && (
                              <span
                                className={
                                  msg.xpAwarded ? 'text-[#A8E27C]' : 'text-[#8DA2CB]'
                                }
                              >
                                {msg.xpAwarded ? '+25 XP' : 'Review (+0 XP)'}
                              </span>
                            )}
                            {msg.verdict && (
                              <span className="text-[#A8E27C] uppercase tracking-wider">
                                {msg.verdict}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.role === 'assistant'
                            ? renderFormattedTutorText(msg.content)
                            : msg.content}
                        </div>

                        {msg.codeSnippet && (
                          <div className="mt-3 bg-[#040D22] border border-[#2B4C8A]">
                            <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#1D3566] font-mono text-[10px] uppercase tracking-wider text-[#8DA2CB]">
                              <span>Code Reference</span>
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(msg.id, msg.codeSnippet!)}
                                className="inline-flex items-center gap-1 text-[#A8E27C] hover:text-[#D9F99D] cursor-pointer"
                              >
                                {copiedCodeId === msg.id ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="p-3.5 font-mono text-xs text-[#A8E27C] overflow-x-auto leading-relaxed">
                              <code>{msg.codeSnippet}</code>
                            </pre>
                          </div>
                        )}

                        {msg.nextStep && (
                          <p className="mt-3 pt-2.5 border-t border-[#2B4C8A] text-xs font-mono text-[#A7B6D6]">
                            Next step: <span className="text-[#F3F1E2]">{msg.nextStep}</span>
                          </p>
                        )}

                        {/* Powerful Clickable Follow-Up Questions */}
                        {msg.role === 'assistant' && msg.followUps && msg.followUps.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[#2B4C8A] space-y-2">
                            <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                              Suggested Follow-Up Questions
                            </p>
                            <div className="flex flex-col gap-1.5">
                              {msg.followUps.map((fq, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => handleFollowUpClick(fq)}
                                  className="text-left px-3 py-2 bg-[#0B1F4B] hover:bg-[#1A3B7C] border border-[#2B4C8A] text-xs text-[#D7E2FA] hover:text-[#A8E27C] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  &rarr; {fq}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Transient outgoing user message (never saved into history/Firestore until AI replies) */}
                  {visiblePending && (
                    <div
                      data-testid="tutor-pending-message"
                      className="flex flex-col items-end"
                    >
                      <div
                        className={`max-w-[92%] p-4 border ${
                          visiblePending.failed
                            ? 'bg-[#2C1838] border-[#F87171]/70 text-[#F3F1E2]'
                            : 'bg-[#1D4894]/85 border-[#5BA4F5]/75 text-[#F3F1E2]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] mb-2">
                          <span className="text-[#A8E27C]">{learnerName}</span>
                          <span
                            className={
                              visiblePending.failed ? 'text-[#FCA5A5] uppercase' : 'text-[#A7B6D6]'
                            }
                          >
                            {visiblePending.failed ? 'Not delivered' : 'Sending...'}
                          </span>
                        </div>
                        <div className="text-sm leading-relaxed whitespace-pre-wrap">
                          {visiblePending.userMsg.content}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {sending && (
                <div className="flex items-center gap-2.5 text-xs font-mono text-[#A8E27C] bg-[#071535] border border-[#2B4C8A] px-4 py-3 w-fit">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing concept &amp; crafting follow-up questions...</span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  data-testid="tutor-api-error"
                  className="bg-[#3B1221] border border-[#F87171] px-4 py-3 text-xs text-[#FECACA] flex flex-wrap items-center justify-between gap-3"
                >
                  <span className="leading-relaxed flex-1 min-w-[200px]">{apiError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {pendingExchange && (
                      <button
                        type="button"
                        disabled={sending}
                        data-testid="tutor-retry-btn"
                        onClick={() =>
                          void sendMessage(
                            pendingExchange.userMsg.content,
                            pendingExchange.userMsg.mode,
                            true
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-[#F87171] text-[#0B1F4B] font-mono text-[11px] font-semibold uppercase cursor-pointer hover:bg-[#FCA5A5]"
                      >
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Dismiss error and unsent message"
                      data-testid="tutor-dismiss-error-btn"
                      onClick={() => {
                        setApiError(null);
                        setPendingExchange(null);
                      }}
                      className="p-1 rounded-lg border border-[#F87171]/60 text-[#FECACA] hover:bg-[#5B1C32] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              noValidate
              className="p-4 border-t border-[#2B4C8A] bg-[#071535] space-y-3"
            >
              <label htmlFor="tutor-composer" className="sr-only">
                {mode === 'guided'
                  ? 'Write your Binary Search trace explanation'
                  : 'Ask the AI CS Mentor any programming question'}
              </label>
              <textarea
                id="tutor-composer"
                rows={3}
                value={input}
                disabled={sending || (mode === 'guided' && guidedDone)}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  mode === 'guided'
                    ? guidedDone
                      ? 'This 3-turn run has finished. Click Start New Run on the left to trace again.'
                      : 'Example: low = 0, high = 8. Iteration 1: mid = 4, Array[4] = 23 < 31 so low = 5...'
                    : `Ask anything in ${selectedTopic} — or ask any CS, DSA, or debugging question freely...`
                }
                className="w-full bg-[#0B1F4B] border border-[#2B4C8A] p-3 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C] resize-none disabled:opacity-50"
              />

              {validationError && (
                <p role="alert" className="text-xs font-mono text-[#FCA5A5]">
                  {validationError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {mode === 'guided' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleShowSolution()}
                        disabled={sending}
                        className="px-3.5 py-2 bg-[#112A60] hover:bg-[#1B3C82] border border-[#2B4C8A] text-xs font-mono uppercase tracking-wider text-[#F3F1E2] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#A8E27C]" />
                        Show Solution
                      </button>
                      {guidedDone && (
                        <button
                          type="button"
                          onClick={() => void handleResetGuidedRun()}
                          disabled={sending}
                          className="px-3.5 py-2 bg-[#143D28] hover:bg-[#1C5438] border border-[#A8E27C] text-xs font-mono uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Start New Run
                        </button>
                      )}
                    </>
                  )}
                  <span className="font-mono text-[11px] text-[#A7B6D6] hidden sm:inline">
                    Ctrl/Cmd + Enter to send
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={sending || (mode === 'guided' && guidedDone)}
                  className="yuga-btn-lime px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{mode === 'guided' ? 'Submit Attempt' : 'Ask Mentor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
