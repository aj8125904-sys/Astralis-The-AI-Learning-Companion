import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LearnerProfileGate } from './components/LearnerProfileGate';
import { LaunchSplashOverlay } from './components/LaunchSplashOverlay';
import { TopNav, type WorkspaceTab } from './components/TopNav';
import { SimulationSection } from './components/SimulationSection';
import {
  ConceptAndFlashcardsSection,
  type LearnSubTab,
} from './components/ConceptAndFlashcardsSection';
import {
  AiTutorSection,
  INITIAL_GUIDED_SESSION,
  type GuidedTutorSessionState,
} from './components/AiTutorSection';
import { CheckCircle2, X } from 'lucide-react';
import { QuizSection } from './components/QuizSection';
import { DashboardSection, type DashboardSubTab } from './components/DashboardSection';
import { AnalyticsSection } from './components/AnalyticsSection';
import { CitadelCore3DCanvas } from './components/CitadelCore3DCanvas';
import { WorkspaceColumnNav } from './components/WorkspaceColumnNav';
import type { ConceptVideoClip } from './data/curriculum';
import {
  clearActiveSessionOnly,
  computeIdentityKey,
  createEmptyLearnerProgress,
  ensureFreshResetEpoch,
  loadActiveSessionLocal,
  resetLearnerProgressLocal,
  resolveLearnerSignIn,
  saveLearnerProgressLocal,
  updateLearnerPhotoLocal,
  type LearnerIdentity,
  type LearnerProgressData,
  type SavedTutorMessage,
  type TopicMasteryMap,
} from './lib/identity';
import { computeUpdatedStreak } from './lib/gamification';
import {
  applyFlashcardReview,
  applyQuizSubmission,
  applySimulationCompletion,
  applyTutorMessage,
  applyVideoCompletion,
  sanitizeLearnerProgress,
  type RewardOutcome,
} from './lib/rewards';
import {
  auth,
  formatFirebaseAuthError,
  onAuthStateChanged,
  refreshFirebaseAuthToken,
  signInWithGooglePopup,
  signOutGoogle,
  subscribeCloudLearnerProfile,
  syncAddCloudHistoryEvent,
  syncAddCloudTutorMessage,
  syncLoadCloudLearnerData,
  syncResetCloudLearnerData,
  syncSaveCloudProfile,
  testFirestoreConnection,
  verifyEmailOwnershipWithGooglePopup,
} from './lib/firebase';

import { mapTopicTextToMasteryKey } from './lib/topicMapping';
import { mergeProgressSnapshots } from './lib/cloudSync';

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function AppShell() {
  const [identity, setIdentity] = useState<LearnerIdentity | null>(null);
  const [progress, setProgress] = useState<LearnerProgressData | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [learnSubTab, setLearnSubTab] = useState<LearnSubTab>('videos');
  const [dashboardSubTab, setDashboardSubTab] = useState<DashboardSubTab>('overview');
  const [showLaunchSplash, setShowLaunchSplash] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [freshResetToast, setFreshResetToast] = useState<string | null>(null);
  const [signedOutNotice, setSignedOutNotice] = useState<string | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudReconnectNonce, setCloudReconnectNonce] = useState(0);
  const [injectedTutorPrompt, setInjectedTutorPrompt] = useState<string | null>(null);
  // Lifted Guided AI Tutor session state so switching to 3D Lab or Learn mid-trace preserves turn/hint state
  const [tutorMode, setTutorMode] = useState<'holistic' | 'guided'>('holistic');
  const [guidedTutorSession, setGuidedTutorSession] =
    useState<GuidedTutorSessionState>(INITIAL_GUIDED_SESSION);
  // Server-issued signed session token held strictly in memory (never written to localStorage)
  const [, setAuthSessionToken] = useState<string | null>(null);

  const cloudSaveTimerRef = useRef<number | null>(null);
  const resetToastTimerRef = useRef<number | null>(null);
  const lastHandledGoogleUidRef = useRef<string | null>(null);
  const inFlightGoogleSyncRef = useRef<{ uid: string; promise: Promise<boolean> } | null>(null);
  const cloudListenerPausedRef = useRef(false);
  const cloudSyncedRef = useRef(false);
  cloudSyncedRef.current = cloudSynced;
  // Guarantees Google Sign-In from Auth Gate opens the 3D landing showcase even when onAuthStateChanged fires first
  const pendingGoogleSplashRef = useRef(false);
  // Prevents onAuthStateChanged from hijacking the Create Account screen or racing interactive Google Sign-In popups
  const suppressAutoGoogleSessionRef = useRef(false);

  const showTransientResetToast = useCallback((message: string) => {
    if (resetToastTimerRef.current) {
      window.clearTimeout(resetToastTimerRef.current);
      resetToastTimerRef.current = null;
    }
    setFreshResetToast(message);
    resetToastTimerRef.current = window.setTimeout(() => {
      setFreshResetToast(null);
      resetToastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (resetToastTimerRef.current) {
        window.clearTimeout(resetToastTimerRef.current);
      }
    };
  }, []);

  const selectWorkspaceTab = useCallback(
    (tab: WorkspaceTab, nextLearnSub?: LearnSubTab, nextDashSub?: DashboardSubTab) => {
      // Flush any accumulated study seconds on tab switch so Dashboard & Analytics always display exact synced time
      const delta = pendingStudySecondsRef.current;
      if (delta > 0 && identity && progressLatestRef.current) {
        pendingStudySecondsRef.current = 0;
        const synced = {
          ...progressLatestRef.current,
          totalStudySeconds: progressLatestRef.current.totalStudySeconds + delta,
        };
        progressLatestRef.current = synced;
        saveLearnerProgressLocal(identity, synced, window.localStorage);
        setProgress((prev) =>
          prev
            ? {
                ...prev,
                totalStudySeconds: Math.max(prev.totalStudySeconds + delta, synced.totalStudySeconds),
              }
            : prev
        );
      }
      if (nextLearnSub) {
        setLearnSubTab(nextLearnSub);
      } else if (tab === 'learn') {
        setLearnSubTab((prev) => prev || 'videos');
      }
      if (nextDashSub) {
        setDashboardSubTab(nextDashSub);
      } else if (tab === 'dashboard') {
        setDashboardSubTab('overview');
      }
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [identity]
  );

  // Startup Firestore connectivity test + one-time fresh reset epoch + restore verified active session
  useEffect(() => {
    void testFirestoreConnection();
    ensureFreshResetEpoch(window.localStorage);

    const activeLocal = loadActiveSessionLocal(window.localStorage);
    if (activeLocal) {
      const today = new Date().toISOString().slice(0, 10);
      const updatedStreak = computeUpdatedStreak(
        activeLocal.progress.lastStudyDate,
        activeLocal.progress.streakDays,
        today
      );
      const refreshed = sanitizeLearnerProgress({
        ...activeLocal.progress,
        streakDays: updatedStreak,
        lastStudyDate: today,
      });
      setIdentity({
        ...activeLocal.identity,
        photoURL: activeLocal.identity.photoURL || activeLocal.progress.photoURL,
      });
      setProgress(refreshed);
      saveLearnerProgressLocal(activeLocal.identity, refreshed, window.localStorage);
      if (activeLocal.identity.authMode === 'google' && auth.currentUser?.uid) {
        setCloudSynced(true);
      }
    }
  }, []);

  // Unified Google Auth session synchronization (supports initial Gate login, Dashboard local->cloud upgrade, and error recovery retries)
  const applyGoogleUserSession = useCallback(
    async (
      user: { uid: string; displayName: string | null; email: string | null; photoURL: string | null },
      options: {
        triggerSplash?: boolean;
        forceResync?: boolean;
        carryLocalProgress?: LearnerProgressData | null;
        showSuccessToast?: boolean;
      } = {}
    ): Promise<boolean> => {
      if (!user.email) {
        setCloudSyncError('Google account did not return an email address.');
        return false;
      }

      const shouldShowSplash = Boolean(options.triggerSplash || pendingGoogleSplashRef.current);

      // Skip redundant background auth observer calls ONLY when this UID is already synced
      if (
        lastHandledGoogleUidRef.current === user.uid &&
        !options.forceResync &&
        cloudSyncedRef.current
      ) {
        if (shouldShowSplash) {
          pendingGoogleSplashRef.current = false;
          if (!prefersReducedMotionNow()) {
            setShowLaunchSplash(true);
          }
        }
        return true;
      }

      // Deduplicate concurrent syncs for the exact same Google UID so onAuthStateChanged never races a parallel setDoc
      if (
        inFlightGoogleSyncRef.current &&
        inFlightGoogleSyncRef.current.uid === user.uid &&
        !options.carryLocalProgress
      ) {
        if (shouldShowSplash) {
          pendingGoogleSplashRef.current = false;
          if (!prefersReducedMotionNow()) {
            setShowLaunchSplash(true);
          }
        }
        return inFlightGoogleSyncRef.current.promise;
      }

      lastHandledGoogleUidRef.current = user.uid;
      pendingGoogleSplashRef.current = false;

      const googleIdentity: LearnerIdentity = {
        displayName: user.displayName || user.email.split('@')[0] || 'Google Scholar',
        email: user.email,
        authMode: 'google',
        uid: user.uid,
        emailVerified: true,
        photoURL: user.photoURL || undefined,
      };

      const localTransition = resolveLearnerSignIn(googleIdentity, window.localStorage);
      const hydratedIdentity: LearnerIdentity = {
        ...googleIdentity,
        photoURL: googleIdentity.photoURL || localTransition.progress.photoURL,
      };

      let cleanLocal = sanitizeLearnerProgress(localTransition.progress);
      // When connecting Google from an active local Dashboard session, preserve and merge current local XP/badges/history
      if (options.carryLocalProgress) {
        const carried = options.carryLocalProgress;
        cleanLocal = mergeProgressSnapshots(cleanLocal, {
          xp: carried.xp,
          streakDays: carried.streakDays,
          lastStudyDate: carried.lastStudyDate,
          totalStudySeconds: carried.totalStudySeconds,
          completedLessons: carried.completedLessons,
          earnedBadges: carried.earnedBadges,
          topicMastery: carried.topicMastery,
          flashcardsReviewed: carried.flashcardsReviewed,
          simulationsRun: carried.simulationsRun,
          quizzesCompleted: carried.quizzesCompleted,
          history: carried.history,
          tutorMessages: carried.tutorMessages,
        });
      }

      setIdentity(hydratedIdentity);
      setProgress(cleanLocal);
      saveLearnerProgressLocal(hydratedIdentity, cleanLocal, window.localStorage);
      if (options.triggerSplash) {
        setActiveTab('dashboard');
      }
      if (shouldShowSplash && !prefersReducedMotionNow()) {
        setShowLaunchSplash(true);
      }

      const syncPromise = (async () => {
        try {
          const cloudData = await syncLoadCloudLearnerData(user.uid, hydratedIdentity);
          const merged = cloudData
            ? mergeProgressSnapshots(cleanLocal, {
                ...cloudData,
                photoURL: hydratedIdentity.photoURL || cloudData.photoURL,
              })
            : cleanLocal;

          setProgress(merged);
          saveLearnerProgressLocal(hydratedIdentity, merged, window.localStorage);

          // Immediately push merged local progress & any unsynced history events up to Firestore
          const needsCloudPush =
            !cloudData ||
            Boolean(options.carryLocalProgress) ||
            merged.xp > cloudData.xp ||
            merged.completedLessons.length > cloudData.completedLessons.length ||
            merged.flashcardsReviewed.length > cloudData.flashcardsReviewed.length ||
            merged.totalStudySeconds > cloudData.totalStudySeconds;

          if (needsCloudPush) {
            await syncSaveCloudProfile(user.uid, merged);
            const cloudHistoryIds = new Set((cloudData?.history || []).map((h) => h.id));
            const unsyncedEvents = merged.history
              .filter((ev) => !cloudHistoryIds.has(ev.id))
              .slice(0, 15);
            await Promise.all(
              unsyncedEvents.map((ev) => syncAddCloudHistoryEvent(user.uid, ev).catch(() => {}))
            );
          }

          setCloudSynced(true);
          setCloudSyncError(null);
          if (options.showSuccessToast) {
            showTransientResetToast(
              `Google Cloud Sync active for ${hydratedIdentity.email} — progress is backed up live.`
            );
          }
          return true;
        } catch (err) {
          const friendly = formatFirebaseAuthError(err);
          console.warn('Cloud profile sync fell back to isolated local vault:', err);
          setCloudSynced(false);
          setCloudSyncError(friendly);
          return false;
        } finally {
          if (inFlightGoogleSyncRef.current?.uid === user.uid) {
            inFlightGoogleSyncRef.current = null;
          }
        }
      })();

      inFlightGoogleSyncRef.current = { uid: user.uid, promise: syncPromise };
      return syncPromise;
    },
    [showTransientResetToast]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        lastHandledGoogleUidRef.current = null;
        setCloudSynced(false);
        return;
      }
      if (suppressAutoGoogleSessionRef.current) {
        return;
      }
      void applyGoogleUserSession(user, { triggerSplash: pendingGoogleSplashRef.current });
    });
    return unsub;
  }, [applyGoogleUserSession]);

  const persistProgress = useCallback(
    (nextIdentity: LearnerIdentity, nextProgress: LearnerProgressData, immediate = false) => {
      saveLearnerProgressLocal(nextIdentity, nextProgress, window.localStorage);
      if (
        nextIdentity.authMode === 'google' &&
        nextIdentity.uid &&
        auth.currentUser?.uid === nextIdentity.uid
      ) {
        if (cloudSaveTimerRef.current) {
          window.clearTimeout(cloudSaveTimerRef.current);
          cloudSaveTimerRef.current = null;
        }
        if (immediate) {
          void syncSaveCloudProfile(nextIdentity.uid, nextProgress).catch(() => {});
        } else {
          cloudSaveTimerRef.current = window.setTimeout(() => {
            void syncSaveCloudProfile(nextIdentity.uid!, nextProgress).catch(() => {});
          }, 1800);
        }
      }
    },
    []
  );

  // Real-time Firestore listener when signed in with Google (with automatic self-healing reconnect)
  useEffect(() => {
    if (!identity || identity.authMode !== 'google' || !identity.uid || !cloudSynced) return;
    cloudListenerPausedRef.current = false;
    let reconnectTimer: number | null = null;

    const unsubscribe = subscribeCloudLearnerProfile(
      identity.uid,
      identity,
      (remotePatch) => {
        cloudListenerPausedRef.current = false;
        setProgress((prev) => {
          if (!prev) return prev;
          const merged = mergeProgressSnapshots(prev, remotePatch);
          saveLearnerProgressLocal(identity, merged, window.localStorage);
          return merged;
        });
      },
      () => {
        cloudListenerPausedRef.current = true;
        if (navigator.onLine && !reconnectTimer) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            void refreshFirebaseAuthToken(true).finally(() => {
              setCloudReconnectNonce((n) => n + 1);
            });
          }, 6000);
        }
      }
    );

    return () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      unsubscribe();
    };
  }, [identity, cloudSynced, cloudReconnectNonce]);

  // Lifetime Auth Keep-Alive: silently refreshes Firebase Auth token & heals Firestore sync
  // after multi-hour idle, device sleep, or offline->online transitions.
  useEffect(() => {
    if (!identity || identity.authMode !== 'google' || !identity.uid) return;

    const healConnection = (forceTokenRefresh: boolean) => {
      if (auth.currentUser?.uid !== identity.uid) return;
      void refreshFirebaseAuthToken(forceTokenRefresh).then((token) => {
        if (token && cloudListenerPausedRef.current) {
          setCloudReconnectNonce((n) => n + 1);
        }
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        healConnection(false);
      }
    };
    const onOnline = () => {
      healConnection(true);
    };

    // Proactively refresh before Firebase's 60-minute ID token boundary during continuous study
    const keepAliveInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        healConnection(true);
      }
    }, 45 * 60 * 1000);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(keepAliveInterval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [identity]);

  // Real-time cross-tab sync when the same learner profile is open in multiple browser tabs
  useEffect(() => {
    if (!identity) return;
    const expectedVaultKey = `kshitij_teach_vault_v1::${computeIdentityKey(
      identity.displayName,
      identity.email
    )}`;
    const onStorageChange = (event: StorageEvent) => {
      if (event.key !== expectedVaultKey || !event.newValue) return;
      try {
        const incoming = JSON.parse(event.newValue) as LearnerProgressData;
        if (!incoming || incoming.identityKey !== computeIdentityKey(identity.displayName, identity.email)) {
          return;
        }
        setProgress((prev) => (prev ? mergeProgressSnapshots(prev, incoming) : incoming));
      } catch {
        // Ignore malformed storage writes
      }
    };
    window.addEventListener('storage', onStorageChange);
    return () => window.removeEventListener('storage', onStorageChange);
  }, [identity]);

  // Ref-based Study Time Accumulator: ticks every 1s in memory (ZERO React re-renders)
  // and flushes batched seconds every 15s + on visibility hidden / unload / reward / sign-out.
  const progressLatestRef = useRef<LearnerProgressData | null>(null);
  progressLatestRef.current = progress;
  const pendingStudySecondsRef = useRef<number>(0);

  useEffect(() => {
    if (!identity || !progress) return;
    pendingStudySecondsRef.current = 0;

    const flushStudySeconds = (alsoSyncCloud: boolean, updateState: boolean) => {
      const delta = pendingStudySecondsRef.current;
      const latest = progressLatestRef.current;
      if (!latest || delta <= 0) return;

      pendingStudySecondsRef.current = 0;
      const next: LearnerProgressData = {
        ...latest,
        totalStudySeconds: latest.totalStudySeconds + delta,
      };
      progressLatestRef.current = next;
      saveLearnerProgressLocal(identity, next, window.localStorage);

      if (updateState) {
        setProgress((prev) =>
          prev
            ? {
                ...prev,
                totalStudySeconds: Math.max(prev.totalStudySeconds + delta, next.totalStudySeconds),
              }
            : prev
        );
      }

      if (
        alsoSyncCloud &&
        identity.authMode === 'google' &&
        identity.uid &&
        auth.currentUser?.uid === identity.uid
      ) {
        void syncSaveCloudProfile(identity.uid, next).catch(() => {});
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      pendingStudySecondsRef.current += 1;
      if (pendingStudySecondsRef.current >= 15) {
        flushStudySeconds(true, true);
      }
    }, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushStudySeconds(true, true);
      }
    };
    const handleBeforeUnload = () => {
      flushStudySeconds(false, false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushStudySeconds(false, false);
    };
  }, [identity, Boolean(progress)]);

  const commitRewardOutcome = useCallback(
    (
      compute: (base: LearnerProgressData) => RewardOutcome,
      newTutorMessage?: SavedTutorMessage
    ) => {
      if (!identity) return;
      setProgress((prev) => {
        const base = prev || {
          ...createEmptyLearnerProgress(identity.displayName, identity.email),
          ...(identity.photoURL ? { photoURL: identity.photoURL } : {}),
        };
        const outcome = compute(base);
        if (outcome.next === base) {
          return prev;
        }

        const pendingSecs = pendingStudySecondsRef.current;
        pendingStudySecondsRef.current = 0;
        const reconciledNext = sanitizeLearnerProgress({
          ...outcome.next,
          totalStudySeconds: outcome.next.totalStudySeconds + pendingSecs,
        });
        persistProgress(identity, reconciledNext, true);

        if (
          identity.authMode === 'google' &&
          identity.uid &&
          auth.currentUser?.uid === identity.uid
        ) {
          for (const ev of outcome.createdEvents) {
            void syncAddCloudHistoryEvent(identity.uid, ev).catch(() => {});
          }
          if (newTutorMessage) {
            void syncAddCloudTutorMessage(identity.uid, newTutorMessage).catch(() => {});
          }
        }
        return reconciledNext;
      });
    },
    [identity, persistProgress]
  );

  const handleResetProgress = useCallback(async () => {
    if (!identity) return;
    pendingStudySecondsRef.current = 0;
    const freshLocal = resetLearnerProgressLocal(identity, window.localStorage);
    setProgress(freshLocal);
    if (
      identity.authMode === 'google' &&
      identity.uid &&
      auth.currentUser?.uid === identity.uid
    ) {
      await syncResetCloudLearnerData(identity.uid, identity);
    }
    setGuidedTutorSession(INITIAL_GUIDED_SESSION);
    showTransientResetToast(
      `Fresh start complete for ${identity.displayName} — all XP, badges, and activity history cleared.`
    );
  }, [identity, showTransientResetToast]);

  // Google-verified Email + Password Submit Handler -> Syncs Cloud if Google UID active -> Opens Workspace
  const handleProfileSubmit = (
    displayName: string,
    email: string,
    photoURL?: string,
    sessionToken?: string,
    _isNewAccount?: boolean,
    verifiedMeta?: { emailVerified?: boolean; googleUid?: string }
  ) => {
    suppressAutoGoogleSessionRef.current = false;
    setAuthError(null);
    setSignedOutNotice(null);
    setAuthSessionToken(sessionToken || null);
    const matchedFirebaseUid =
      verifiedMeta?.googleUid && auth.currentUser?.uid === verifiedMeta.googleUid
        ? verifiedMeta.googleUid
        : undefined;
    const nextIdentity: LearnerIdentity = {
      displayName,
      email,
      authMode: matchedFirebaseUid ? 'google' : 'profile',
      uid: matchedFirebaseUid,
      emailVerified: Boolean(verifiedMeta?.emailVerified || matchedFirebaseUid),
      photoURL: photoURL || undefined,
    };
    const transition = resolveLearnerSignIn(nextIdentity, window.localStorage);
    const resolvedPhoto = photoURL || transition.progress.photoURL;
    const finalIdentity: LearnerIdentity = { ...nextIdentity, photoURL: resolvedPhoto };
    const cleanProgress = sanitizeLearnerProgress({
      ...transition.progress,
      photoURL: resolvedPhoto,
    });
    setIdentity(finalIdentity);
    setProgress(cleanProgress);
    saveLearnerProgressLocal(finalIdentity, cleanProgress, window.localStorage);
    setActiveTab('dashboard');
    setDashboardSubTab('overview');
    if (!prefersReducedMotionNow()) {
      setShowLaunchSplash(true);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (matchedFirebaseUid) {
      lastHandledGoogleUidRef.current = matchedFirebaseUid;
      void syncLoadCloudLearnerData(matchedFirebaseUid, finalIdentity)
        .then(async (cloudData) => {
          const merged = cloudData
            ? mergeProgressSnapshots(cleanProgress, {
                ...cloudData,
                photoURL: finalIdentity.photoURL || cloudData.photoURL,
              })
            : cleanProgress;
          setProgress(merged);
          saveLearnerProgressLocal(finalIdentity, merged, window.localStorage);
          await syncSaveCloudProfile(matchedFirebaseUid, merged);
          setCloudSynced(true);
          setCloudSyncError(null);
        })
        .catch((err) => {
          setCloudSynced(false);
          setCloudSyncError(formatFirebaseAuthError(err));
        });
    } else {
      setCloudSynced(false);
    }
  };

  const handleVerifyEmailWithGoogle = async (expectedEmail: string) => {
    suppressAutoGoogleSessionRef.current = true;
    try {
      return await verifyEmailOwnershipWithGooglePopup(expectedEmail);
    } catch (err) {
      suppressAutoGoogleSessionRef.current = false;
      throw err;
    }
  };

  const handleCancelEmailVerification = () => {
    suppressAutoGoogleSessionRef.current = false;
    void signOutGoogle().catch(() => {});
  };

  const handleUpdateProfilePhoto = useCallback(
    (newPhotoURL: string) => {
      if (!identity) return;
      const baseProgress =
        progressLatestRef.current || createEmptyLearnerProgress(identity.displayName, identity.email);
      const updated = updateLearnerPhotoLocal(identity, newPhotoURL, baseProgress, window.localStorage);
      setIdentity(updated.identity);
      setProgress(updated.progress);
      persistProgress(updated.identity, updated.progress);
    },
    [identity, persistProgress]
  );

  // Google Sign-In from Auth Gate (plays 3D launch showcase and enters Dashboard)
  const handleGoogleSignInFromGate = async () => {
    suppressAutoGoogleSessionRef.current = true;
    setAuthError(null);
    setCloudSyncError(null);
    setSignedOutNotice(null);
    setGoogleLoading(true);
    pendingGoogleSplashRef.current = true;
    try {
      const user = await signInWithGooglePopup();
      await applyGoogleUserSession(user, { triggerSplash: true, forceResync: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      pendingGoogleSplashRef.current = false;
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      suppressAutoGoogleSessionRef.current = false;
      setGoogleLoading(false);
    }
  };

  // Connect or retry Google Cloud Sync from inside Dashboard (preserves current session progress, zero splash replay, always surfaces errors visibly)
  const handleConnectGoogleSyncFromDashboard = async () => {
    suppressAutoGoogleSessionRef.current = true;
    setCloudSyncError(null);
    setGoogleLoading(true);
    pendingGoogleSplashRef.current = false;
    const currentLocalSnapshot = progressLatestRef.current;
    try {
      const activeGoogleUser =
        auth.currentUser && identity?.authMode === 'google'
          ? auth.currentUser
          : await signInWithGooglePopup();
      await applyGoogleUserSession(activeGoogleUser, {
        triggerSplash: false,
        forceResync: true,
        carryLocalProgress: currentLocalSnapshot,
        showSuccessToast: true,
      });
    } catch (err) {
      const friendly = formatFirebaseAuthError(err);
      setCloudSyncError(friendly);
    } finally {
      suppressAutoGoogleSessionRef.current = false;
      setGoogleLoading(false);
    }
  };

  const handleSignOut = async () => {
    const prevName = identity?.displayName;
    if (cloudSaveTimerRef.current) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    lastHandledGoogleUidRef.current = null;
    pendingGoogleSplashRef.current = false;
    clearActiveSessionOnly(window.localStorage);
    try {
      await signOutGoogle();
    } catch {
      // Ignore if not signed into Firebase Auth
    }
    setIdentity(null);
    setProgress(null);
    setAuthSessionToken(null);
    setCloudSynced(false);
    setCloudSyncError(null);
    setShowLaunchSplash(false);
    setActiveTab('dashboard');
    setDashboardSubTab('overview');
    setLearnSubTab('videos');
    setInjectedTutorPrompt(null);
    setTutorMode('holistic');
    setGuidedTutorSession(INITIAL_GUIDED_SESSION);
    setFreshResetToast(null);
    setSignedOutNotice(
      `Signed out${prevName ? ` (${prevName})` : ''}. Sign back in with your registered Email and Password to restore your history, or register a new learner account.`
    );
  };

  const handleSimulationCompleted = useCallback(
    (summary: { array: number[]; target: number; inspections: number }) => {
      commitRewardOutcome((prev) => applySimulationCompletion(prev, summary));
    },
    [commitRewardOutcome]
  );

  const handleVideoWatched = useCallback(
    (clip: ConceptVideoClip) => {
      commitRewardOutcome((prev) => applyVideoCompletion(prev, clip));
    },
    [commitRewardOutcome]
  );

  const handleFlashcardReviewed = useCallback(
    (cardId: string) => {
      commitRewardOutcome((prev) => applyFlashcardReview(prev, cardId));
    },
    [commitRewardOutcome]
  );

  const handleAppendTutorMessage = useCallback(
    (msg: SavedTutorMessage, topicBoost?: string, sourceUserPrompt?: string) => {
      const topicKey = mapTopicTextToMasteryKey(topicBoost || msg.topic);
      commitRewardOutcome(
        (prev) =>
          applyTutorMessage(prev, {
            message: msg,
            topicKey,
            sourceUserPrompt,
          }),
        msg
      );
    },
    [commitRewardOutcome]
  );

  const handleResetGuidedMessages = useCallback(() => {
    if (!identity) return;
    setProgress((prev) => {
      if (!prev) return prev;
      const next: LearnerProgressData = {
        ...prev,
        tutorMessages: prev.tutorMessages.filter((m) => m.mode !== 'guided'),
      };
      persistProgress(identity, next);
      return next;
    });
  }, [identity, persistProgress]);

  const handleResetHolisticMessages = useCallback(() => {
    if (!identity) return;
    setProgress((prev) => {
      if (!prev) return prev;
      const next: LearnerProgressData = {
        ...prev,
        tutorMessages: prev.tutorMessages.filter((m) => m.mode !== 'holistic'),
      };
      persistProgress(identity, next);
      return next;
    });
  }, [identity, persistProgress]);

  const handleQuizCompleted = useCallback(
    (result: {
      quizId: string;
      quizTitle: string;
      topicKey: keyof TopicMasteryMap;
      topicLabel: string;
      score: number;
      total: number;
    }) => {
      commitRewardOutcome((prev) => applyQuizSubmission(prev, result));
    },
    [commitRewardOutcome]
  );

  const handleJumpToTopicInTutor = useCallback(
    (prompt: string) => {
      setInjectedTutorPrompt(prompt);
      selectWorkspaceTab('tutor');
    },
    [selectWorkspaceTab]
  );

  const handleLaunchComplete = useCallback(
    (targetTab?: WorkspaceTab) => {
      setShowLaunchSplash(false);
      if (targetTab) {
        selectWorkspaceTab(targetTab);
      }
    },
    [selectWorkspaceTab]
  );

  if (!identity || !progress) {
    return (
      <LearnerProfileGate
        onSubmitProfile={handleProfileSubmit}
        onGoogleSignIn={handleGoogleSignInFromGate}
        onVerifyEmailWithGoogle={handleVerifyEmailWithGoogle}
        onCancelEmailVerification={handleCancelEmailVerification}
        googleLoading={googleLoading}
        authError={authError}
        lastSignedOutNotice={signedOutNotice}
      />
    );
  }

  return (
    <div className="relative min-h-screen bg-[#071535] text-[#F3F1E2] flex flex-col overflow-x-clip">
      {/* Subtle live 3D Citadel twilight backdrop synced to the active workspace tab */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      >
        <CitadelCore3DCanvas
          progress={0}
          paused={showLaunchSplash || activeTab === 'simulation'}
          subtleAtmosphere
          workspaceCinematics
          activeStage={activeTab === 'analytics' ? 'dashboard' : activeTab}
          interactiveParallax
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 24%, rgba(7, 21, 53, 0.68) 0%, rgba(5, 14, 38, 0.86) 66%, rgba(4, 10, 28, 0.94) 100%)',
          }}
        />
      </div>

      {showLaunchSplash && (
        <LaunchSplashOverlay
          learnerName={identity.displayName}
          learnerPhotoURL={identity.photoURL}
          onComplete={handleLaunchComplete}
        />
      )}

      {freshResetToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fresh-reset-toast"
          className="fixed bottom-5 right-5 z-[70] max-w-md rounded-2xl bg-[#071535]/96 border border-[#A8E27C] px-4 py-3 shadow-[0_18px_40px_rgba(3,9,26,0.75)] flex items-center gap-3 text-xs font-mono text-[#F3F1E2] kshitij-fade-slide"
        >
          <CheckCircle2 className="w-4 h-4 text-[#A8E27C] shrink-0" />
          <span className="leading-snug">{freshResetToast}</span>
          <button
            type="button"
            aria-label="Dismiss reset notification"
            onClick={() => setFreshResetToast(null)}
            className="text-[#A7B6D6] hover:text-[#F3F1E2] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <TopNav
        identity={identity}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          selectWorkspaceTab(tab, tab === 'learn' ? 'videos' : undefined);
        }}
        onSignOut={handleSignOut}
      />

      {/* Column-wise Workspace Layout: Persistent Left Column Tab Rail + Dedicated Active Tab Panel */}
      <div className="relative z-10 flex-1 flex">
        <WorkspaceColumnNav
          activeTab={activeTab}
          progress={progress}
          onSelectTab={(tab) => {
            selectWorkspaceTab(tab, tab === 'learn' ? 'videos' : undefined);
          }}
          onReplayIntro={() => setShowLaunchSplash(true)}
        />

        <main className="flex-1 min-w-0 py-2 md:py-4">
          {activeTab === 'dashboard' && (
            <div key="tab-dashboard" className="kshitij-fade-slide">
              <DashboardSection
                identity={identity}
                progress={progress}
                initialSubTab={dashboardSubTab}
                cloudSynced={cloudSynced}
                cloudSyncError={cloudSyncError}
                googleLoading={googleLoading}
                onConnectGoogleSync={handleConnectGoogleSyncFromDashboard}
                onDismissCloudSyncError={() => setCloudSyncError(null)}
                onUpdateProfilePhoto={handleUpdateProfilePhoto}
                onResetProgress={handleResetProgress}
                onSelectTab={(tab, nextLearnSub, nextDashSub) =>
                  selectWorkspaceTab(tab, nextLearnSub, nextDashSub)
                }
                onReplayIntro={() => setShowLaunchSplash(true)}
              />
            </div>
          )}

          {activeTab === 'analytics' && (
            <div key="tab-analytics" className="kshitij-fade-slide">
              <AnalyticsSection
                identity={identity}
                progress={progress}
                cloudSynced={cloudSynced}
                onSelectTab={(tab, nextLearnSub, nextDashSub) =>
                  selectWorkspaceTab(tab, nextLearnSub, nextDashSub)
                }
              />
            </div>
          )}

          {activeTab === 'simulation' && (
            <div key="tab-simulation" className="kshitij-fade-slide">
              <SimulationSection
                completedLessons={progress.completedLessons}
                onSimulationCompleted={handleSimulationCompleted}
              />
            </div>
          )}

          {activeTab === 'learn' && (
            <div key="tab-learn" className="kshitij-fade-slide">
              <ConceptAndFlashcardsSection
                topicMastery={progress.topicMastery}
                reviewedFlashcards={progress.flashcardsReviewed}
                completedLessons={progress.completedLessons}
                initialSubTab={learnSubTab}
                onFlashcardReviewed={handleFlashcardReviewed}
                onVideoWatched={handleVideoWatched}
                onJumpToTopicInTutor={handleJumpToTopicInTutor}
                onSwitchMainTab={(tab) => selectWorkspaceTab(tab)}
              />
            </div>
          )}

          {activeTab === 'tutor' && (
            <div key="tab-tutor" className="kshitij-fade-slide">
              <AiTutorSection
                learnerName={identity.displayName}
                savedMessages={progress.tutorMessages}
                injectedPrompt={injectedTutorPrompt}
                activeMode={tutorMode}
                onChangeMode={setTutorMode}
                guidedSession={guidedTutorSession}
                onUpdateGuidedSession={setGuidedTutorSession}
                onClearInjectedPrompt={() => setInjectedTutorPrompt(null)}
                onAppendTutorMessage={handleAppendTutorMessage}
                onResetGuidedMessages={handleResetGuidedMessages}
                onResetHolisticMessages={handleResetHolisticMessages}
              />
            </div>
          )}

          {activeTab === 'quizzes' && (
            <div key="tab-quizzes" className="kshitij-fade-slide">
              <QuizSection
                completedLessons={progress.completedLessons}
                onQuizCompleted={handleQuizCompleted}
              />
            </div>
          )}
        </main>
      </div>

      <footer className="relative z-10 bg-[#071535]/95 border-t border-[#2B4C8A] py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-[#A7B6D6] text-center sm:text-left">
          <p className="text-[#F3F1E2]">
            ASTRALIS — The AI Learning Companion · Teach, Don’t Tell
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2 sm:gap-5">
            {(
              [
                ['dashboard', 'Dashboard'],
                ['analytics', 'Analytics'],
                ['simulation', '3D Lab'],
                ['learn', 'Learn'],
                ['tutor', 'AI Tutor'],
                ['quizzes', 'Quizzes'],
              ] as [WorkspaceTab, string][]
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => selectWorkspaceTab(tabId, tabId === 'learn' ? 'videos' : undefined)}
                className={`cursor-pointer transition-colors ${
                  activeTab === tabId ? 'text-[#A8E27C]' : 'hover:text-[#F3F1E2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
