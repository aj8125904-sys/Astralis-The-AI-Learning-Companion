import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPT_VIDEO_CLIPS } from '../data/curriculum';
import { REEL_MIN_SECONDS_PER_BEAT } from './rewards';
import {
  buildReelVisualSnapshot,
  computeClipPredictionStats,
  computeContiguousWatchDeltaLimit,
  computeReelBeatProgress,
  createInitialLessonPlayerState,
  getClipDiagramKind,
  getConceptCheckForKeyPoint,
  getKeyPointIndexForBeat,
  getKeyPointTargetBeat,
  getReelBeatCaption,
  getReelBeatPrediction,
  isKeyPointActiveForBeat,
  lessonPlayerReducer,
  resolveNextReelStep,
  resolveYouTubeTrackInfo,
} from './interactiveReel';
import { mapTopicTextToMasteryKey } from './topicMapping';
import { parseJsonBodySafely } from './apiClient';

describe('Interactive Reel reducer & engine (src/lib/interactiveReel.ts)', () => {
  it('maps each curriculum clip to its dedicated visual diagram kind', () => {
    assert.equal(getClipDiagramKind('video:MFhxShGxHWc'), 'halving-race');
    assert.equal(getClipDiagramKind('video:fDKIpRe8GW4'), 'pointer-trace');
    assert.equal(getClipDiagramKind('video:T98PIp4omUA'), 'access-model');
    assert.equal(getClipDiagramKind('video:KXJSjte_OAI'), 'bigo-overflow');
    assert.equal(getClipDiagramKind('video:unknown'), 'pointer-trace');
  });

  it('produces distinct English-only clip-specific visual snapshots across all 5 beats of all 4 clips', () => {
    const clipIds = [
      'video:MFhxShGxHWc',
      'video:fDKIpRe8GW4',
      'video:T98PIp4omUA',
      'video:KXJSjte_OAI',
    ];

    for (const clipId of clipIds) {
      const expectedKind = getClipDiagramKind(clipId);
      const headings = new Set<string>();
      for (let beat = 0; beat < 5; beat += 1) {
        const snap = buildReelVisualSnapshot(clipId, beat);
        assert.equal(snap.kind, expectedKind);
        assert.ok(snap.heading.length > 0);
        assert.ok(snap.formula.length > 0);
        assert.equal(/[\u0900-\u097F]/.test(snap.heading), false, 'UI heading must stay English');
        headings.add(snap.heading);
      }
      assert.equal(headings.size, 5, `${clipId} should have 5 unique beat headings`);
    }

    const raceBeat4 = buildReelVisualSnapshot('video:MFhxShGxHWc', 4);
    assert.equal(raceBeat4.foundIndex, 5);
    assert.equal(raceBeat4.binaryChecks, 3);

    const traceBeat4 = buildReelVisualSnapshot('video:fDKIpRe8GW4', 4);
    assert.ok((traceBeat4.lowIndex ?? 0) > (traceBeat4.highIndex ?? 0));
    assert.equal(traceBeat4.midIndex, null);

    const accessBeat3 = buildReelVisualSnapshot('video:T98PIp4omUA', 3);
    assert.equal(typeof accessBeat3.arrayJumpIndex, 'number');
    assert.equal(typeof accessBeat3.linkedListHops, 'number');

    const bigOBeat0 = buildReelVisualSnapshot('video:KXJSjte_OAI', 0);
    const bigOBeat3 = buildReelVisualSnapshot('video:KXJSjte_OAI', 3);
    assert.equal(bigOBeat0.scaleRows?.length, 4);
    assert.equal(bigOBeat0.overflowSafeHighlighted, false);
    assert.equal(bigOBeat3.overflowSafeHighlighted, true);
  });

  it('resolves exact English-UI metadata for active English vs Hindi YouTube video tracks', () => {
    const clip = CONCEPT_VIDEO_CLIPS[0];
    assert.equal(getReelBeatCaption(clip, 1), clip.captions[1].en);
    assert.equal(getReelBeatCaption(clip, 99), clip.captions[clip.captions.length - 1].en);
    assert.equal(getReelBeatCaption(clip, -5), clip.captions[0].en);

    const enTrack = resolveYouTubeTrackInfo(clip, 'en');
    const hiTrack = resolveYouTubeTrackInfo(clip, 'hi');
    assert.equal(enTrack.youtubeId, clip.youtubeId);
    assert.equal(hiTrack.youtubeId, clip.youtubeIdHi);
    assert.notEqual(enTrack.youtubeId, hiTrack.youtubeId);
    assert.equal(enTrack.channelLabel, 'Fireship');
    assert.equal(hiTrack.channelLabel, 'Apna College (Hindi)');
    assert.notEqual(enTrack.title, hiTrack.title);
    assert.notEqual(enTrack.duration, hiTrack.duration);
    assert.ok(hiTrack.durationSec > enTrack.durationSec);
    assert.equal(/[\u0900-\u097F]/.test(hiTrack.title), false, 'Active video title stays crisp English UI');
    assert.equal(/[\u0900-\u097F]/.test(hiTrack.summary), false, 'Active video summary stays crisp English UI');
  });

  it('adapts contiguous watch delta limit cleanly to playback speed (0.75x to 2x)', () => {
    assert.equal(computeContiguousWatchDeltaLimit(0.75), 4);
    assert.equal(computeContiguousWatchDeltaLimit(1), 4);
    assert.equal(computeContiguousWatchDeltaLimit(1.5), 4);
    assert.equal(computeContiguousWatchDeltaLimit(2), 5);
  });

  it('embeds 2 active-recall Predict-Before-Reveal challenges per clip and maps interactive Key Points to beats', () => {
    for (const clip of CONCEPT_VIDEO_CLIPS) {
      const statsEmpty = computeClipPredictionStats(clip.id, {});
      assert.equal(statsEmpty.total, 2, `${clip.id} should have 2 inline predictions`);
      assert.equal(statsEmpty.answered, 0);
      assert.equal(statsEmpty.correct, 0);
    }

    const firstClip = CONCEPT_VIDEO_CLIPS[0];
    const beat1Pred = getReelBeatPrediction(firstClip.id, 1);
    assert.ok(beat1Pred, 'Beat 2 (index 1) should expose an inline prediction');

    let state = createInitialLessonPlayerState(firstClip);
    state = lessonPlayerReducer(state, {
      type: 'ANSWER_REEL_PREDICTION',
      challengeId: beat1Pred!.id,
      optionIndex: beat1Pred!.correctIndex,
    });
    const statsAfter = computeClipPredictionStats(firstClip.id, state.predictions);
    assert.equal(statsAfter.answered, 1);
    assert.equal(statsAfter.correct, 1);

    assert.equal(getKeyPointTargetBeat(0), 1);
    assert.equal(getKeyPointTargetBeat(1), 2);
    assert.equal(getKeyPointTargetBeat(2), 4);
    assert.equal(isKeyPointActiveForBeat(0, 1), true);
    assert.equal(isKeyPointActiveForBeat(1, 2), true);
    assert.equal(isKeyPointActiveForBeat(2, 4), true);
    assert.equal(isKeyPointActiveForBeat(0, 4), false);
  });

  it('lessonPlayerReducer atomically manages clip selection, dwell ticks, Auto-Play, and YouTube track', () => {
    const clip0 = CONCEPT_VIDEO_CLIPS[0];
    const clip1 = CONCEPT_VIDEO_CLIPS[1];
    let state = createInitialLessonPlayerState(clip0);

    assert.equal(state.playerMode, 'reel');
    assert.equal(state.youtubeTrack, 'en');
    assert.equal(state.reelStep, 0);

    // Tick beat 0 dwell up to threshold and ensure clamping at REEL_MIN_SECONDS_PER_BEAT
    for (let i = 0; i < REEL_MIN_SECONDS_PER_BEAT + 2; i += 1) {
      state = lessonPlayerReducer(state, { type: 'TICK_BEAT_DWELL', beatIndex: 0 });
    }
    assert.equal(state.stepDwellSeconds[0], REEL_MIN_SECONDS_PER_BEAT);

    // Toggle Auto-Play on & advance beat
    state = lessonPlayerReducer(state, { type: 'TOGGLE_AUTOPLAY', totalBeats: 5, isMastered: false });
    assert.equal(state.reelAutoPlay, true);
    state = lessonPlayerReducer(state, { type: 'ADVANCE_AUTOPLAY', totalBeats: 5 });
    assert.equal(state.reelStep, 1);
    assert.equal(state.reelAutoPlay, true);

    // Switch to YouTube mode stops Auto-Play cleanly, switches YouTube track only
    state = lessonPlayerReducer(state, { type: 'SET_PLAYER_MODE', mode: 'youtube' });
    assert.equal(state.playerMode, 'youtube');
    assert.equal(state.reelAutoPlay, false);
    state = lessonPlayerReducer(state, { type: 'SET_YOUTUBE_TRACK', track: 'hi' });
    assert.equal(state.youtubeTrack, 'hi');

    // Selecting a new clip resets beat, dwell, and concept check atomically while preserving track preference
    state = lessonPlayerReducer(state, { type: 'SELECT_CHECK_OPTION', optionIndex: 2 });
    assert.equal(state.selectedCheckOption, 2);
    state = lessonPlayerReducer(state, { type: 'SELECT_CLIP', clip: clip1 });
    assert.equal(state.selectedClipId, clip1.id);
    assert.equal(state.reelStep, 0);
    assert.equal(state.selectedCheckOption, null);
    assert.equal(state.youtubeTrack, 'hi');
    assert.ok(state.stepDwellSeconds.every((s) => s === 0));
  });

  it('computes per-beat dwell progress and resolves Auto-Play termination cleanly', () => {
    const partial = computeReelBeatProgress([REEL_MIN_SECONDS_PER_BEAT, 2, 0, 0, 0], 5, false);
    assert.equal(partial[0].verified, true);
    assert.equal(partial[1].pct, 50);
    assert.equal(partial[1].remainingSeconds, REEL_MIN_SECONDS_PER_BEAT - 2);

    const mastered = computeReelBeatProgress([0, 0, 0, 0, 0], 5, true);
    assert.ok(mastered.every((b) => b.verified && b.pct === 100));

    assert.deepEqual(resolveNextReelStep(0, 5, true, false), { nextBeat: 0, keepAutoPlaying: true });
    assert.deepEqual(resolveNextReelStep(2, 5, true, true), { nextBeat: 3, keepAutoPlaying: true });
    assert.deepEqual(resolveNextReelStep(4, 5, true, true), { nextBeat: 4, keepAutoPlaying: false });
  });
});

describe('Topic mastery bucket mapping (src/lib/topicMapping.ts)', () => {
  it('maps diverse CS topic labels to the proper mastery bucket', () => {
    assert.equal(mapTopicTextToMasteryKey('Binary Search'), 'binary-search');
    assert.equal(mapTopicTextToMasteryKey('Linear Search vs Sequential Scan'), 'linear-search');
    assert.equal(mapTopicTextToMasteryKey('Big-O Asymptotic Complexity & Overflow'), 'complexity');
    assert.equal(mapTopicTextToMasteryKey('Merge Sort & Divide and Conquer'), 'divide-conquer');
    assert.equal(mapTopicTextToMasteryKey('Dynamic Programming & Graphs'), 'trees-graphs');
    assert.equal(mapTopicTextToMasteryKey(''), 'binary-search');
  });
});

describe('Key-Point-linked Concept Check & resilient JSON API parsing', () => {
  it('returns 3 distinct, valid Concept Check questions per clip and syncs activeKeyPointIndex in reducer', () => {
    for (const clip of CONCEPT_VIDEO_CLIPS) {
      const questions = new Set<string>();
      for (const kp of [0, 1, 2] as const) {
        const check = getConceptCheckForKeyPoint(clip, kp);
        assert.equal(check.keyPointIndex, kp);
        assert.equal(check.options.length, 3);
        assert.ok(check.correctIndex >= 0 && check.correctIndex <= 2);
        questions.add(check.question);
      }
      assert.equal(questions.size, 3, `${clip.id} must have 3 distinct key-point concept check questions`);
    }

    assert.equal(getKeyPointIndexForBeat(0), 0);
    assert.equal(getKeyPointIndexForBeat(1), 0);
    assert.equal(getKeyPointIndexForBeat(2), 1);
    assert.equal(getKeyPointIndexForBeat(3), 1);
    assert.equal(getKeyPointIndexForBeat(4), 2);

    const clip = CONCEPT_VIDEO_CLIPS[0];
    let state = createInitialLessonPlayerState(clip);
    state = lessonPlayerReducer(state, { type: 'SELECT_CHECK_OPTION', optionIndex: 1 });
    assert.equal(state.selectedCheckOption, 1);

    // Jumping to beat 4 switches to Key Point 2 and resets stale selected option
    state = lessonPlayerReducer(state, { type: 'GO_TO_BEAT', beatIndex: 4, totalBeats: 5, stopAutoPlay: true });
    assert.equal(state.activeKeyPointIndex, 2);
    assert.equal(state.selectedCheckOption, null);

    // Explicit SELECT_KEY_POINT switches cleanly and clears stale option
    state = lessonPlayerReducer(state, { type: 'SELECT_CHECK_OPTION', optionIndex: 0 });
    state = lessonPlayerReducer(state, { type: 'SELECT_KEY_POINT', keyPointIndex: 1 });
    assert.equal(state.activeKeyPointIndex, 1);
    assert.equal(state.selectedCheckOption, null);
  });

  it('safely detects HTML gateway fallbacks without throwing SyntaxError', () => {
    const htmlRes = parseJsonBodySafely('<!doctype html><html><body>502</body></html>');
    assert.equal(htmlRes.parsed, null);
    assert.equal(htmlRes.isHtml, true);

    const jsonRes = parseJsonBodySafely('{"title":"Binary Search","questions":[]}');
    assert.equal(jsonRes.isHtml, false);
    assert.deepEqual(jsonRes.parsed, { title: 'Binary Search', questions: [] });

    const badRes = parseJsonBodySafely('not valid json');
    assert.equal(badRes.parsed, null);
    assert.equal(badRes.isHtml, false);
  });
});
