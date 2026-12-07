import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFirebaseAuthError, mergeProgressSnapshots } from './cloudSync';
import { createEmptyLearnerProgress } from './identity';
import { applyFlashcardReview, applySimulationCompletion } from './rewards';

test('formatFirebaseAuthError maps every common auth, WebView, popup, and Firestore code cleanly', () => {
  assert.match(
    formatFirebaseAuthError({ code: 'auth/popup-blocked' }),
    /popup was blocked/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }),
    /closed before finishing/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/unauthorized-domain' }),
    /not authorized/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/operation-not-supported-in-this-environment' }),
    /embedded or in-app mobile/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/network-request-failed' }),
    /network issue/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'permission-denied' }),
    /Firestore denied/i
  );

  // Extracts human-readable message from JSON-wrapped FirestoreErrorInfo
  const wrapped = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'get',
      path: 'users/abc',
    })
  );
  assert.match(formatFirebaseAuthError(wrapped), /Firestore denied/i);
});

test('mergeProgressSnapshots losslessly combines local progress, remote progress, history, and tutor messages', () => {
  const base = createEmptyLearnerProgress('Aarav Sharma', 'aarav@gmail.com', '2026-12-06');

  // Local earned a simulation & flashcard before connecting Google Cloud Sync
  const localAfterSim = applySimulationCompletion(
    base,
    { array: [3, 8, 12, 17, 23, 31, 38, 42, 56], target: 31, inspections: 3 },
    '2026-12-06T10:00:00.000Z'
  ).next;

  const local = {
    ...localAfterSim,
    totalStudySeconds: 95,
    tutorMessages: [
      {
        id: 'usr_local_1',
        mode: 'holistic' as const,
        role: 'user' as const,
        topic: 'Binary Search',
        content: 'Why is binary search O(log n)?',
        createdAt: '2026-12-06T10:01:00.000Z',
      },
    ],
  };

  // Remote cloud had a flashcard review & another tutor message from another device
  const remoteAfterCard = applyFlashcardReview(base, 'fc-1', '2026-12-06T09:30:00.000Z').next;
  const remote = {
    ...remoteAfterCard,
    totalStudySeconds: 140,
    tutorMessages: [
      {
        id: 'usr_remote_1',
        mode: 'holistic' as const,
        role: 'user' as const,
        topic: 'Sorting',
        content: 'Compare Merge Sort and Quick Sort',
        createdAt: '2026-12-06T09:35:00.000Z',
      },
    ],
  };

  const merged = mergeProgressSnapshots(local, remote);

  // Both unique completions preserved and XP reconciled accurately (40 + 15 = 55)
  assert.equal(merged.xp, 55);
  assert.equal(merged.totalStudySeconds, 140);
  assert.equal(merged.simulationsRun, 1);
  assert.deepEqual(merged.flashcardsReviewed, ['fc-1']);

  // History contains events from BOTH local and remote sorted newest-first without dropping either
  assert.equal(merged.history.length, 2);
  assert.ok(merged.history[0].createdAt >= merged.history[1].createdAt);

  // Tutor messages contain BOTH local and remote sorted chronologically
  assert.equal(merged.tutorMessages.length, 2);
  assert.equal(merged.tutorMessages[0].id, 'usr_remote_1');
  assert.equal(merged.tutorMessages[1].id, 'usr_local_1');
});
