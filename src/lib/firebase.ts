import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  computeIdentityKey,
  createEmptyLearnerProgress,
  normalizeEmail,
  type LearnerIdentity,
  type LearnerProgressData,
  type LearningHistoryEvent,
  type SavedTutorMessage,
} from './identity';
import { formatFirebaseAuthError } from './cloudSync';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export { formatFirebaseAuthError };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}


// Startup connectivity verification
export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export interface GoogleEmailOwnershipProof {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
  displayName?: string;
  photoURL?: string;
}

/**
 * Opens Google Sign-In pre-hinted with the learner's entered email to cryptographically prove
 * ownership of that exact email address via a fresh Firebase Auth Google ID Token.
 */
export async function verifyEmailOwnershipWithGooglePopup(
  expectedEmail?: string
): Promise<GoogleEmailOwnershipProof> {
  const provider = new GoogleAuthProvider();
  const customParams: Record<string, string> = { prompt: 'select_account' };
  const cleanHint = (expectedEmail || '').trim();
  if (cleanHint) {
    customParams.login_hint = cleanHint;
  }
  provider.setCustomParameters(customParams);
  const result = await signInWithPopup(auth, provider);
  const user = result.user;
  if (!user.email) {
    throw new Error('Google did not return an email address for this account.');
  }
  const idToken = await user.getIdToken(true);
  return {
    uid: user.uid,
    email: user.email.trim().toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    idToken,
    displayName: user.displayName || undefined,
    photoURL: user.photoURL || undefined,
  };
}

export async function signOutGoogle(): Promise<void> {
  if (auth.currentUser) {
    await firebaseSignOut(auth);
  }
}

/**
 * Silently refreshes the active Firebase Auth ID token so multi-hour/lifetime sessions
 * and delayed verified registrations stay seamlessly authorized after idle or sleep.
 */
export async function refreshFirebaseAuthToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export { onAuthStateChanged };

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function clampNonEmpty(value: string | undefined, fallback: string, minLen: number, maxLen: number): string {
  const cleaned = (value || '').trim().slice(0, maxLen);
  if (cleaned.length >= minLen) return cleaned;
  return fallback.slice(0, maxLen);
}

function buildSanitizedTopicMastery(raw: LearnerProgressData['topicMastery']) {
  const clampPct = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
  };
  return {
    'binary-search': clampPct(raw?.['binary-search']),
    'linear-search': clampPct(raw?.['linear-search']),
    complexity: clampPct(raw?.complexity),
    'divide-conquer': clampPct(raw?.['divide-conquer']),
    'trees-graphs': clampPct(raw?.['trees-graphs']),
  };
}

function buildProfilePayload(uid: string, progress: LearnerProgressData, includeCreatedAt: boolean) {
  const safeDisplayName = clampNonEmpty(progress.displayName, 'Scholar', 1, 80);
  const safeEmail = clampNonEmpty(progress.email, `${uid.slice(0, 12)}@astralis.app`, 3, 160);
  const safeIdentityKey = clampNonEmpty(
    progress.identityKey,
    computeIdentityKey(safeDisplayName, safeEmail),
    3,
    260
  );
  const base = {
    uid,
    displayName: safeDisplayName,
    email: safeEmail,
    identityKey: safeIdentityKey,
    xp: Math.max(0, Math.min(1000000, Math.round(Number(progress.xp) || 0))),
    streakDays: Math.max(0, Math.min(3650, Math.round(Number(progress.streakDays) || 0))),
    lastStudyDate: (progress.lastStudyDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    totalStudySeconds: Math.max(0, Math.min(100000000, Math.round(Number(progress.totalStudySeconds) || 0))),
    completedLessons: (progress.completedLessons || [])
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .slice(0, 40)
      .map((s) => s.slice(0, 120)),
    earnedBadges: (progress.earnedBadges || [])
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .slice(0, 20)
      .map((s) => s.slice(0, 120)),
    topicMastery: buildSanitizedTopicMastery(progress.topicMastery),
    flashcardsReviewed: (progress.flashcardsReviewed || [])
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .slice(0, 30)
      .map((s) => s.slice(0, 120)),
    simulationsRun: Math.max(0, Math.min(100000, Math.round(Number(progress.simulationsRun) || 0))),
    quizzesCompleted: Math.max(0, Math.min(100000, Math.round(Number(progress.quizzesCompleted) || 0))),
    updatedAt: serverTimestamp(),
  };
  return includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

const initializedCloudUids = new Set<string>();

export async function syncLoadCloudLearnerData(
  uid: string,
  identity: LearnerIdentity
): Promise<LearnerProgressData | null> {
  const userPath = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  const expectedKey = computeIdentityKey(identity.displayName, identity.email);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const fresh = createEmptyLearnerProgress(identity.displayName, identity.email);
    try {
      await setDoc(docRef, buildProfilePayload(uid, fresh, true));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    initializedCloudUids.add(uid);
    return fresh;
  }

  initializedCloudUids.add(uid);
  const data = snap.data();

  const sameGoogleEmail =
    typeof data.email === 'string' &&
    normalizeEmail(data.email) === normalizeEmail(identity.email);

  // Enforce privacy isolation if email differs; if only Google displayName changed for the same UID & email, keep progress.
  if (data.identityKey !== expectedKey && !sameGoogleEmail) {
    const fresh = createEmptyLearnerProgress(identity.displayName, identity.email);
    const { uid: _omitUid, ...resetFields } = buildProfilePayload(uid, fresh, false);
    try {
      await updateDoc(docRef, resetFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    return fresh;
  }

  if (data.identityKey !== expectedKey && sameGoogleEmail) {
    await updateDoc(docRef, {
      displayName: clampNonEmpty(identity.displayName, 'Scholar', 1, 80),
      email: clampNonEmpty(identity.email, `${uid.slice(0, 12)}@astralis.app`, 3, 160),
      identityKey: clampNonEmpty(expectedKey, computeIdentityKey('Scholar', identity.email), 3, 260),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

    // Query strictly with where('uid', '==', uid) + limit (zero composite index required; sorted in JS)
    const historyQuery = query(
      collection(db, `users/${uid}/history`),
      where('uid', '==', uid),
      limit(35)
    );
    const tutorQuery = query(
      collection(db, `users/${uid}/tutorMessages`),
      where('uid', '==', uid),
      limit(45)
    );

    let history: LearningHistoryEvent[] = [];
    let tutorMessages: SavedTutorMessage[] = [];

    try {
      const hSnap = await getDocs(historyQuery);
      history = hSnap.docs
        .map((d) => {
          const hd = d.data();
          const ts =
            hd.createdAt instanceof Timestamp
              ? hd.createdAt.toDate().toISOString()
              : new Date().toISOString();
          return {
            id: d.id,
            type: hd.type || 'simulation',
            topic: String(hd.topic || 'Binary Search'),
            title: String(hd.title || 'Learning Activity'),
            detail: String(hd.detail || ''),
            xpEarned: Number(hd.xpEarned || 0),
            createdAt: ts,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (e) {
      console.warn('History subcollection read skipped:', e);
    }

    try {
      const tSnap = await getDocs(tutorQuery);
      tutorMessages = tSnap.docs
        .map((d) => {
          const td = d.data();
          const ts =
            td.createdAt instanceof Timestamp
              ? td.createdAt.toDate().toISOString()
              : new Date().toISOString();
          return {
            id: d.id,
            mode: (td.mode === 'guided' ? 'guided' : 'holistic') as 'guided' | 'holistic',
            role: (td.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            topic: String(td.topic || 'Algorithms'),
            content: String(td.content || ''),
            followUps: Array.isArray(td.followUps) ? td.followUps.map(String) : undefined,
            createdAt: ts,
          };
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    } catch (e) {
      console.warn('Tutor subcollection read skipped:', e);
    }

  return {
    identityKey: expectedKey,
    displayName: String(data.displayName || identity.displayName),
    email: String(data.email || identity.email),
    xp: Number(data.xp || 0),
    streakDays: Number(data.streakDays || 1),
    lastStudyDate: String(data.lastStudyDate || new Date().toISOString().slice(0, 10)),
    totalStudySeconds: Number(data.totalStudySeconds || 0),
    completedLessons: Array.isArray(data.completedLessons) ? data.completedLessons.map(String) : [],
    earnedBadges: Array.isArray(data.earnedBadges) ? data.earnedBadges.map(String) : [],
    topicMastery: {
      'binary-search': Number(data.topicMastery?.['binary-search'] || 0),
      'linear-search': Number(data.topicMastery?.['linear-search'] || 0),
      complexity: Number(data.topicMastery?.complexity || 0),
      'divide-conquer': Number(data.topicMastery?.['divide-conquer'] || 0),
      'trees-graphs': Number(data.topicMastery?.['trees-graphs'] || 0),
    },
    flashcardsReviewed: Array.isArray(data.flashcardsReviewed)
      ? data.flashcardsReviewed.map(String)
      : [],
    simulationsRun: Number(data.simulationsRun || 0),
    quizzesCompleted: Number(data.quizzesCompleted || 0),
    history,
    tutorMessages,
  };
}

export async function syncSaveCloudProfile(
  uid: string,
  progress: LearnerProgressData
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const userPath = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  try {
    if (!initializedCloudUids.has(uid)) {
      const existing = await getDoc(docRef);
      if (!existing.exists()) {
        await setDoc(docRef, buildProfilePayload(uid, progress, true));
        initializedCloudUids.add(uid);
        return;
      }
      initializedCloudUids.add(uid);
    }

    const { uid: _omitUid, ...updateFields } = buildProfilePayload(uid, progress, false);
    try {
      await updateDoc(docRef, updateFields);
    } catch (updateErr) {
      const code =
        typeof updateErr === 'object' && updateErr !== null && 'code' in updateErr
          ? String((updateErr as { code?: unknown }).code).toLowerCase()
          : '';
      if (code === 'not-found' || code.includes('not-found')) {
        await setDoc(docRef, buildProfilePayload(uid, progress, true));
        initializedCloudUids.add(uid);
        return;
      }
      throw updateErr;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

const ALLOWED_EVENT_TYPES = new Set(['quiz', 'tutor', 'simulation', 'flashcard', 'badge']);

export async function syncAddCloudHistoryEvent(
  uid: string,
  event: LearningHistoryEvent
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!initializedCloudUids.has(uid)) return;
  const eventId = sanitizeId(event.id);
  const path = `users/${uid}/history/${eventId}`;
  const safeType = ALLOWED_EVENT_TYPES.has(event.type) ? event.type : 'simulation';
  try {
    await setDoc(doc(db, `users/${uid}/history`, eventId), {
      uid,
      type: safeType,
      topic: clampNonEmpty(event.topic, 'Binary Search', 1, 80),
      title: clampNonEmpty(event.title, 'Learning Activity', 1, 160),
      detail: (event.detail || '').slice(0, 400),
      xpEarned: Math.max(0, Math.min(10000, Math.round(Number(event.xpEarned) || 0))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncAddCloudTutorMessage(
  uid: string,
  msg: SavedTutorMessage
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  if (!initializedCloudUids.has(uid)) return;
  const content = (msg.content || '').trim().slice(0, 4000);
  if (!content) return;
  const msgId = sanitizeId(msg.id);
  const path = `users/${uid}/tutorMessages/${msgId}`;
  try {
    await setDoc(doc(db, `users/${uid}/tutorMessages`, msgId), {
      uid,
      mode: msg.mode === 'guided' ? 'guided' : 'holistic',
      role: msg.role === 'user' ? 'user' : 'assistant',
      topic: clampNonEmpty(msg.topic, 'Algorithms', 1, 80),
      content,
      followUps: (msg.followUps || [])
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 6)
        .map((q) => q.slice(0, 120)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Real-time Firestore profile subscription strictly locked to the signed-in owner's UID
 * and verified identity (matching identityKey or normalized Google email).
 * Ignores local pending writes to prevent echo loops and reports disconnects for auto-heal.
 */
export function subscribeCloudLearnerProfile(
  uid: string,
  identity: LearnerIdentity,
  onProfileUpdate: (remote: Partial<LearnerProgressData>) => void,
  onError?: (err: unknown) => void
): () => void {
  const expectedKey = computeIdentityKey(identity.displayName, identity.email);
  const expectedEmail = normalizeEmail(identity.email);
  const docRef = doc(db, 'users', uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const data = snap.data();
      const sameEmail =
        typeof data.email === 'string' && normalizeEmail(data.email) === expectedEmail;
      if (data.identityKey !== expectedKey && !sameEmail) return;

      onProfileUpdate({
        xp: Number(data.xp || 0),
        streakDays: Number(data.streakDays || 1),
        lastStudyDate: String(data.lastStudyDate || new Date().toISOString().slice(0, 10)),
        totalStudySeconds: Number(data.totalStudySeconds || 0),
        completedLessons: Array.isArray(data.completedLessons)
          ? data.completedLessons.map(String)
          : [],
        earnedBadges: Array.isArray(data.earnedBadges) ? data.earnedBadges.map(String) : [],
        topicMastery: {
          'binary-search': Number(data.topicMastery?.['binary-search'] || 0),
          'linear-search': Number(data.topicMastery?.['linear-search'] || 0),
          complexity: Number(data.topicMastery?.complexity || 0),
          'divide-conquer': Number(data.topicMastery?.['divide-conquer'] || 0),
          'trees-graphs': Number(data.topicMastery?.['trees-graphs'] || 0),
        },
        flashcardsReviewed: Array.isArray(data.flashcardsReviewed)
          ? data.flashcardsReviewed.map(String)
          : [],
        simulationsRun: Number(data.simulationsRun || 0),
        quizzesCompleted: Number(data.quizzesCompleted || 0),
      });
    },
    (err) => {
      const errInfo: FirestoreErrorInfo = {
        error: err instanceof Error ? err.message : String(err),
        authInfo: {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
          emailVerified: auth.currentUser?.emailVerified,
          isAnonymous: auth.currentUser?.isAnonymous,
          tenantId: auth.currentUser?.tenantId,
          providerInfo:
            auth.currentUser?.providerData?.map((provider) => ({
              providerId: provider.providerId,
              email: provider.email,
            })) || [],
        },
        operationType: OperationType.GET,
        path: `users/${uid}`,
      };
      console.error('Firestore Listener Error: ', JSON.stringify(errInfo));
      onError?.(err);
    }
  );
}

/**
 * Deletes the authenticated owner's Firestore history and tutor message docs
 * and resets their cloud profile counters back to a fresh 0-XP state.
 */
export async function syncResetCloudLearnerData(
  uid: string,
  identity: LearnerIdentity
): Promise<LearnerProgressData> {
  const freshBase = createEmptyLearnerProgress(identity.displayName, identity.email);
  const fresh: LearnerProgressData = identity.photoURL
    ? { ...freshBase, photoURL: identity.photoURL }
    : freshBase;

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return fresh;
  }

  try {
    const historySnap = await getDocs(
      query(collection(db, `users/${uid}/history`), where('uid', '==', uid), limit(100))
    );
    await Promise.all(historySnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // Ignore if history subcollection is empty or not initialized
  }

  try {
    const tutorSnap = await getDocs(
      query(collection(db, `users/${uid}/tutorMessages`), where('uid', '==', uid), limit(100))
    );
    await Promise.all(tutorSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // Ignore if tutorMessages subcollection is empty
  }

  try {
    await syncSaveCloudProfile(uid, fresh);
  } catch {
    // Fallback safely to fresh local state if offline
  }

  return fresh;
}
