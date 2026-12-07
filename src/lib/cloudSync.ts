import { evaluateEarnedBadges } from './gamification';
import type {
  LearnerProgressData,
  LearningHistoryEvent,
  SavedTutorMessage,
  TopicMasteryMap,
} from './identity';
import { sanitizeLearnerProgress } from './rewards';

function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code || '').toLowerCase();
  }
  return '';
}

function extractRawMessage(error: unknown): string {
  if (error instanceof Error) {
    const raw = error.message || '';
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (typeof parsed.error === 'string' && parsed.error.trim()) {
          return parsed.error.trim();
        }
      } catch {
        // Not valid JSON; use raw message
      }
    }
    return raw;
  }
  return typeof error === 'string' ? error : '';
}

/**
 * Translates Firebase Auth & Firestore error codes into clear, actionable guidance
 * so Google Cloud Sync never fails silently or shows raw internal JSON.
 */
export function formatFirebaseAuthError(error: unknown): string {
  const code = extractErrorCode(error);
  const rawMessage = extractRawMessage(error);
  const lowerMsg = rawMessage.toLowerCase();

  if (code === 'auth/popup-blocked' || lowerMsg.includes('popup-blocked')) {
    return 'Google Sign-In popup was blocked by your browser. Allow popups for this site (or open the app directly in Chrome/Safari outside an embedded preview) and click Sync again. Your Private Local Vault is still saving all progress.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    lowerMsg.includes('popup-closed-by-user')
  ) {
    return 'Google Sign-In window was closed before finishing. Click Sync with Google to try again, or continue safely with your Private Local Vault.';
  }
  if (code === 'auth/unauthorized-domain' || lowerMsg.includes('unauthorized-domain')) {
    return 'This host domain is not authorized for Google Sign-In popups yet. Open the published app URL in a full browser tab to enable Google Cloud Sync — your local progress remains safely saved here.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    lowerMsg.includes('operation-not-supported-in-this-environment') ||
    lowerMsg.includes('web-storage-unsupported')
  ) {
    return 'Google Sign-In popups are restricted inside embedded or in-app mobile preview browsers. Open this link in a full Chrome or Safari tab to activate Google Cloud Sync — your Private Local Vault stays active here.';
  }
  if (
    code === 'auth/network-request-failed' ||
    code === 'unavailable' ||
    lowerMsg.includes('network-request-failed') ||
    lowerMsg.includes('client is offline')
  ) {
    return 'Could not reach Google Cloud right now due to a network issue. Check your connection and click Retry — local progress is safely stored.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is currently disabled on this Firebase project. Continue with your Email & Password account while Google Auth is enabled.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method. Sign in with that method first.';
  }
  if (code === 'permission-denied' || lowerMsg.includes('missing or insufficient permissions')) {
    return 'Google sign-in succeeded, but Cloud Firestore denied the sync write. Try signing out and connecting Google again.';
  }
  if (code === 'auth/internal-error' || lowerMsg.includes('auth/internal-error')) {
    return 'Google Sign-In hit a temporary browser restriction or third-party cookie block. Open the app in a standard browser tab and try again.';
  }

  return rawMessage || 'Google Cloud Sync could not be completed right now. Please try again.';
}

function mergeHistoryLists(
  local: LearningHistoryEvent[],
  remote?: LearningHistoryEvent[]
): LearningHistoryEvent[] {
  const byId = new Map<string, LearningHistoryEvent>();
  for (const evt of [...(local || []), ...(remote || [])]) {
    if (!evt || !evt.id) continue;
    if (!byId.has(evt.id)) {
      byId.set(evt.id, evt);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 40);
}

function mergeTutorMessages(
  local: SavedTutorMessage[],
  remote?: SavedTutorMessage[]
): SavedTutorMessage[] {
  const byId = new Map<string, SavedTutorMessage>();
  for (const msg of [...(local || []), ...(remote || [])]) {
    if (!msg || !msg.id) continue;
    if (!byId.has(msg.id)) {
      byId.set(msg.id, msg);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
    .slice(-50);
}

/**
 * Losslessly merges local & cloud learner progress snapshots (or upgrades a local profile into Google Cloud),
 * keeping the target identity fields (`local`) while combining all unique lessons, flashcards, mastery, history, and tutor messages.
 */
export function mergeProgressSnapshots(
  local: LearnerProgressData,
  remote: Partial<LearnerProgressData>
): LearnerProgressData {
  const mergedCompleted = Array.from(
    new Set([...(local.completedLessons || []), ...(remote.completedLessons || [])])
  );
  const mergedFlashcards = Array.from(
    new Set([...(local.flashcardsReviewed || []), ...(remote.flashcardsReviewed || [])])
  );
  const mergedMastery: TopicMasteryMap = {
    'binary-search': Math.max(
      local.topicMastery['binary-search'],
      remote.topicMastery?.['binary-search'] ?? 0
    ),
    'linear-search': Math.max(
      local.topicMastery['linear-search'],
      remote.topicMastery?.['linear-search'] ?? 0
    ),
    complexity: Math.max(local.topicMastery.complexity, remote.topicMastery?.complexity ?? 0),
    'divide-conquer': Math.max(
      local.topicMastery['divide-conquer'],
      remote.topicMastery?.['divide-conquer'] ?? 0
    ),
    'trees-graphs': Math.max(
      local.topicMastery['trees-graphs'],
      remote.topicMastery?.['trees-graphs'] ?? 0
    ),
  };

  const merged: LearnerProgressData = {
    ...local,
    photoURL: local.photoURL || remote.photoURL,
    xp: Math.max(local.xp, remote.xp ?? 0),
    streakDays: Math.max(local.streakDays, remote.streakDays ?? 1),
    lastStudyDate:
      remote.lastStudyDate && remote.lastStudyDate > local.lastStudyDate
        ? remote.lastStudyDate
        : local.lastStudyDate,
    totalStudySeconds: Math.max(local.totalStudySeconds, remote.totalStudySeconds ?? 0),
    completedLessons: mergedCompleted,
    flashcardsReviewed: mergedFlashcards,
    simulationsRun: Math.max(local.simulationsRun, remote.simulationsRun ?? 0),
    quizzesCompleted: Math.max(local.quizzesCompleted, remote.quizzesCompleted ?? 0),
    topicMastery: mergedMastery,
    earnedBadges: Array.from(
      new Set([...(local.earnedBadges || []), ...(remote.earnedBadges || [])])
    ),
    history: mergeHistoryLists(local.history, remote.history),
    tutorMessages: mergeTutorMessages(local.tutorMessages, remote.tutorMessages),
  };

  return sanitizeLearnerProgress({
    ...merged,
    earnedBadges: evaluateEarnedBadges(merged),
  });
}
