import { isValidEmailAddress } from './authPolicy';

export interface LearnerIdentity {
  displayName: string;
  email: string;
  authMode: 'google' | 'profile';
  uid?: string;
  emailVerified?: boolean;
  photoURL?: string;
}

export interface TopicMasteryMap {
  'binary-search': number;
  'linear-search': number;
  complexity: number;
  'divide-conquer': number;
  'trees-graphs': number;
}

export interface LearningHistoryEvent {
  id: string;
  type: 'quiz' | 'tutor' | 'simulation' | 'flashcard' | 'badge';
  topic: string;
  title: string;
  detail: string;
  xpEarned: number;
  createdAt: string;
}

export interface SavedTutorMessage {
  id: string;
  mode: 'guided' | 'holistic';
  role: 'user' | 'assistant';
  topic: string;
  content: string;
  codeSnippet?: string;
  verdict?: string;
  nextStep?: string;
  followUps?: string[];
  xpAwarded?: boolean;
  createdAt: string;
}

export interface LearnerProgressData {
  identityKey: string;
  displayName: string;
  email: string;
  photoURL?: string;
  xp: number;
  streakDays: number;
  lastStudyDate: string;
  totalStudySeconds: number;
  completedLessons: string[];
  earnedBadges: string[];
  topicMastery: TopicMasteryMap;
  flashcardsReviewed: string[];
  simulationsRun: number;
  quizzesCompleted: number;
  history: LearningHistoryEvent[];
  tutorMessages: SavedTutorMessage[];
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function computeIdentityKey(displayName: string, email: string): string {
  return `${normalizeName(displayName)}::${normalizeEmail(email)}`;
}

/**
 * Strict privacy check requested by user:
 * History is preserved ONLY when BOTH normalized name AND normalized email match.
 * If name is same & email differs, or name differs & email is same, or both differ -> returns false.
 */
export function isSameLearnerIdentity(
  prev: { displayName: string; email: string } | null | undefined,
  next: { displayName: string; email: string } | null | undefined
): boolean {
  if (!prev || !next) return false;
  const prevName = normalizeName(prev.displayName);
  const nextName = normalizeName(next.displayName);
  const prevEmail = normalizeEmail(prev.email);
  const nextEmail = normalizeEmail(next.email);
  if (!prevName || !nextName || !prevEmail || !nextEmail) return false;
  return prevName === nextName && prevEmail === nextEmail;
}

export function validateLearnerProfileInput(
  displayName: string,
  email: string
): { valid: boolean; nameError?: string; emailError?: string } {
  const cleanName = displayName.trim();
  const cleanEmail = email.trim();
  let nameError: string | undefined;
  let emailError: string | undefined;

  if (cleanName.length < 2) {
    nameError = 'Enter your full learner name (at least 2 characters).';
  } else if (cleanName.length > 80) {
    nameError = 'Learner name must be 80 characters or fewer.';
  }

  if (!cleanEmail) {
    emailError = 'Enter a valid email address to isolate and save your learning history.';
  } else if (!isValidEmailAddress(cleanEmail)) {
    emailError = 'Please enter a valid email address (for example, scholar@domain.com).';
  }

  return {
    valid: !nameError && !emailError,
    nameError,
    emailError,
  };
}

export function createEmptyLearnerProgress(
  displayName: string,
  email: string,
  todayIso: string = new Date().toISOString().slice(0, 10)
): LearnerProgressData {
  const cleanName = displayName.trim().slice(0, 80);
  const cleanEmail = email.trim().slice(0, 160);
  return {
    identityKey: computeIdentityKey(cleanName, cleanEmail),
    displayName: cleanName,
    email: cleanEmail,
    xp: 0,
    streakDays: 1,
    lastStudyDate: todayIso,
    totalStudySeconds: 0,
    completedLessons: [],
    earnedBadges: [],
    topicMastery: {
      'binary-search': 0,
      'linear-search': 0,
      complexity: 0,
      'divide-conquer': 0,
      'trees-graphs': 0,
    },
    flashcardsReviewed: [],
    simulationsRun: 0,
    quizzesCompleted: 0,
    history: [],
    tutorMessages: [],
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const ACTIVE_SESSION_KEY = 'kshitij_teach_active_learner_v1';
const LAST_SIGNED_IN_KEY = 'kshitij_teach_last_identity_v1';
const VAULT_PREFIX = 'kshitij_teach_vault_v1::';

export interface ProfileTransitionResult {
  progress: LearnerProgressData;
  restoredPreviousHistory: boolean;
  clearedForPrivacy: boolean;
}

/**
 * Resolves sign-in transitions with strict privacy isolation:
 * - Same (name + email) signing back in -> restores saved progress & history from that exact identity vault.
 * - Any mismatch against the previous learner (different name, different email, or both) ->
 *   clears active session & starts fresh unless that exact new (name + email) has its own vault,
 *   ensuring zero history ever leaks across different learners.
 */
export function resolveLearnerSignIn(
  identity: LearnerIdentity,
  storage: StorageLike,
  todayIso: string = new Date().toISOString().slice(0, 10)
): ProfileTransitionResult {
  const key = computeIdentityKey(identity.displayName, identity.email);
  let lastIdentity: { displayName: string; email: string } | null = null;
  try {
    const rawLast = storage.getItem(LAST_SIGNED_IN_KEY);
    if (rawLast) lastIdentity = JSON.parse(rawLast);
  } catch {
    lastIdentity = null;
  }

  const sameAsLast = isSameLearnerIdentity(lastIdentity, identity);
  const clearedForPrivacy = Boolean(lastIdentity && !sameAsLast);

  // Always clear active session before loading the target identity
  storage.removeItem(ACTIVE_SESSION_KEY);

  let restoredPreviousHistory = false;
  let progress: LearnerProgressData | null = null;

  if (sameAsLast) {
    try {
      const rawVault = storage.getItem(VAULT_PREFIX + key);
      if (rawVault) {
        const parsed = JSON.parse(rawVault) as LearnerProgressData;
        if (parsed && parsed.identityKey === key) {
          progress = parsed;
          restoredPreviousHistory = true;
        }
      }
    } catch {
      progress = null;
    }
  } else {
    // Different learner (name differs, email differs, or both differ):
    // Privacy rule: purge previous active vault so a different user cannot see old data.
    if (lastIdentity) {
      const prevKey = computeIdentityKey(lastIdentity.displayName, lastIdentity.email);
      if (prevKey !== key) {
        storage.removeItem(VAULT_PREFIX + prevKey);
      }
    }
    // Load only if this exact new (name + email) has an existing vault of its own
    try {
      const rawOwnVault = storage.getItem(VAULT_PREFIX + key);
      if (rawOwnVault) {
        const parsed = JSON.parse(rawOwnVault) as LearnerProgressData;
        if (parsed && parsed.identityKey === key) {
          progress = parsed;
          restoredPreviousHistory = true;
        }
      }
    } catch {
      progress = null;
    }
  }

  if (!progress) {
    progress = createEmptyLearnerProgress(identity.displayName, identity.email, todayIso);
  }

  const effectivePhoto = identity.photoURL || progress.photoURL;
  const resolvedIdentity: LearnerIdentity = effectivePhoto
    ? { ...identity, photoURL: effectivePhoto }
    : { ...identity };
  progress = effectivePhoto ? { ...progress, photoURL: effectivePhoto } : progress;

  storage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(resolvedIdentity));
  storage.setItem(
    LAST_SIGNED_IN_KEY,
    JSON.stringify({ displayName: identity.displayName.trim(), email: identity.email.trim() })
  );
  storage.setItem(VAULT_PREFIX + key, JSON.stringify(progress));

  return {
    progress,
    restoredPreviousHistory,
    clearedForPrivacy,
  };
}

export function saveLearnerProgressLocal(
  identity: LearnerIdentity,
  progress: LearnerProgressData,
  storage: StorageLike
): void {
  const key = computeIdentityKey(identity.displayName, identity.email);
  const photoURL = identity.photoURL || progress.photoURL;
  storage.setItem(
    VAULT_PREFIX + key,
    JSON.stringify({ ...progress, identityKey: key, ...(photoURL ? { photoURL } : {}) })
  );
}

export function updateLearnerPhotoLocal(
  identity: LearnerIdentity,
  photoURL: string | undefined,
  progress: LearnerProgressData,
  storage: StorageLike
): { identity: LearnerIdentity; progress: LearnerProgressData } {
  const nextIdentity: LearnerIdentity = { ...identity, photoURL };
  const nextProgress: LearnerProgressData = { ...progress, photoURL };
  const key = computeIdentityKey(nextIdentity.displayName, nextIdentity.email);
  storage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(nextIdentity));
  storage.setItem(VAULT_PREFIX + key, JSON.stringify({ ...nextProgress, identityKey: key }));
  return { identity: nextIdentity, progress: nextProgress };
}

export function loadActiveSessionLocal(
  storage: StorageLike
): { identity: LearnerIdentity; progress: LearnerProgressData } | null {
  try {
    const rawIdentity = storage.getItem(ACTIVE_SESSION_KEY);
    if (!rawIdentity) return null;
    const identity = JSON.parse(rawIdentity) as LearnerIdentity;
    if (!identity?.displayName || !identity?.email) return null;
    const key = computeIdentityKey(identity.displayName, identity.email);
    const rawVault = storage.getItem(VAULT_PREFIX + key);
    const progress = rawVault
      ? (JSON.parse(rawVault) as LearnerProgressData)
      : createEmptyLearnerProgress(identity.displayName, identity.email);
    const mergedPhoto = identity.photoURL || progress.photoURL;
    return {
      identity: mergedPhoto ? { ...identity, photoURL: mergedPhoto } : identity,
      progress,
    };
  } catch {
    return null;
  }
}

export function clearActiveSessionOnly(storage: StorageLike): void {
  // Keeps the last identity's vault intact ONLY so signing back in with the EXACT same (name + email) restores it;
  // signing in with any different name or email will wipe it in resolveLearnerSignIn!
  storage.removeItem(ACTIVE_SESSION_KEY);
}

export const FRESH_RESET_EPOCH_KEY = 'astralis_fresh_reset_epoch_v2';

/**
 * Runs strictly ONCE per browser to purge all legacy pre-v2 learner vaults and history
 * so every learner starts from a 100% clean, non-duplicate verified state.
 */
export function ensureFreshResetEpoch(storage: StorageLike & { length?: number; key?: (i: number) => string | null }): boolean {
  try {
    if (storage.getItem(FRESH_RESET_EPOCH_KEY) === 'done') {
      return false;
    }
    const keysToRemove: string[] = [ACTIVE_SESSION_KEY, LAST_SIGNED_IN_KEY];
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && (k.startsWith(VAULT_PREFIX) || k.startsWith('kshitij_teach_'))) {
          keysToRemove.push(k);
        }
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k);
    }
    storage.setItem(FRESH_RESET_EPOCH_KEY, 'done');
    return true;
  } catch {
    return false;
  }
}

/**
 * Resets the currently signed-in learner's local vault to a fresh 0-XP state
 * while preserving their identity and profile photo.
 */
export function resetLearnerProgressLocal(
  identity: LearnerIdentity,
  storage: StorageLike,
  todayIso: string = new Date().toISOString().slice(0, 10)
): LearnerProgressData {
  const freshBase = createEmptyLearnerProgress(identity.displayName, identity.email, todayIso);
  const fresh: LearnerProgressData = identity.photoURL
    ? { ...freshBase, photoURL: identity.photoURL }
    : freshBase;
  saveLearnerProgressLocal(identity, fresh, storage);
  return fresh;
}
