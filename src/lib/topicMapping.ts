import type { TopicMasteryMap } from './identity';

/**
 * Maps any CS topic label or AI-detected topic name to the closest tracked
 * mastery bucket in TopicMasteryMap so Quizzes and AI Tutor always credit
 * the real subject area instead of hardcoding a single bucket.
 */
export function mapTopicTextToMasteryKey(topicText?: string): keyof TopicMasteryMap {
  const lower = (topicText || '').toLowerCase();
  if (lower.includes('linear') || lower.includes('sequential')) {
    return 'linear-search';
  }
  if (
    lower.includes('complex') ||
    lower.includes('big-o') ||
    lower.includes('big o') ||
    lower.includes('recurrence') ||
    lower.includes('overflow') ||
    lower.includes('time & space') ||
    lower.includes('asymptotic')
  ) {
    return 'complexity';
  }
  if (
    lower.includes('divide') ||
    lower.includes('conquer') ||
    lower.includes('merge sort') ||
    lower.includes('quick sort') ||
    lower.includes('sort') ||
    lower.includes('rotated') ||
    lower.includes('monotonic') ||
    lower.includes('answer')
  ) {
    return 'divide-conquer';
  }
  if (
    lower.includes('tree') ||
    lower.includes('bst') ||
    lower.includes('graph') ||
    lower.includes('dp') ||
    lower.includes('dynamic programming') ||
    lower.includes('two pointer') ||
    lower.includes('sliding window') ||
    lower.includes('linked list') ||
    lower.includes('heap') ||
    lower.includes('recursion') ||
    lower.includes('stack') ||
    lower.includes('queue')
  ) {
    return 'trees-graphs';
  }
  return 'binary-search';
}
