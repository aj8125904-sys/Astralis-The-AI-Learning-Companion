import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiError,
  extractErrorStatus,
  ModelCircuitBreaker,
  normalizeCacheKeyPart,
  TtlLruCache,
} from './aiResilience.ts';

test('extractErrorStatus parses numeric status property and JSON code fallback', () => {
  assert.equal(extractErrorStatus({ status: 429 }), 429);
  assert.equal(extractErrorStatus(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}')), 503);
  assert.equal(extractErrorStatus(new Error('network reset')), 0);
});

test('classifyGeminiError distinguishes free-tier daily quota from transient burst and 503 spikes', () => {
  const daily = classifyGeminiError(
    Object.assign(
      new Error(
        'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, GenerateRequestsPerDayPerProjectPerModel-FreeTier'
      ),
      { status: 429 }
    )
  );
  assert.equal(daily.kind, 'quota_daily');
  assert.equal(daily.httpStatus, 429);
  assert.equal(daily.retryable, false);
  assert.ok(daily.cooldownMs >= 60_000);
  assert.match(daily.userMessage, /Settings > Secrets/i);

  const burst = classifyGeminiError(
    Object.assign(new Error('RESOURCE_EXHAUSTED: per minute rate limit exceeded'), { status: 429 })
  );
  assert.equal(burst.kind, 'rate_limit');
  assert.equal(burst.httpStatus, 429);
  assert.equal(burst.retryable, true);

  const overloaded = classifyGeminiError(
    Object.assign(new Error('This model is currently experiencing high demand. UNAVAILABLE'), {
      status: 503,
    })
  );
  assert.equal(overloaded.kind, 'overloaded');
  assert.equal(overloaded.httpStatus, 503);
  assert.equal(overloaded.retryable, true);

  const auth = classifyGeminiError(Object.assign(new Error('API_KEY_INVALID'), { status: 401 }));
  assert.equal(auth.kind, 'auth_invalid');
  assert.equal(auth.httpStatus, 503);
  assert.equal(auth.retryable, false);

  const timeout = classifyGeminiError(new Error('Gemini (gemini-4-hydrogen) timed out after 22s'));
  assert.equal(timeout.kind, 'timeout');
  assert.equal(timeout.httpStatus, 504);
  assert.equal(timeout.retryable, true);
});

test('ModelCircuitBreaker skips cooling-down models, prefers soonest recovery, and self-heals after expiry', () => {
  const breaker = new ModelCircuitBreaker();
  const models = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;

  assert.deepEqual(breaker.getOrderedCandidates(models, 1000), [
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);

  // Daily quota model gets long cooldown (60m); transient 503 model gets short cooldown (12s)
  breaker.markCooldown('gemini-4-hydrogen', 60 * 60 * 1000, 1000);
  assert.equal(breaker.isCoolingDown('gemini-4-hydrogen', 2000), true);
  assert.deepEqual(breaker.getOrderedCandidates(models, 2000), ['gemini-3.1-flash-lite']);

  breaker.markCooldown('gemini-3.1-flash-lite', 12_000, 2000);
  // Both cooling down -> must probe the soonest-recovering model (flash-lite), NOT daily-exhausted hydrogen
  assert.deepEqual(breaker.getOrderedCandidates(models, 3000), ['gemini-3.1-flash-lite']);

  // Once flash-lite cooldown expires, it is healthy again automatically
  assert.equal(breaker.isCoolingDown('gemini-3.1-flash-lite', 15_000), false);
  assert.deepEqual(breaker.getOrderedCandidates(models, 15_000), ['gemini-3.1-flash-lite']);
});

test('TtlLruCache expires stale entries, evicts LRU keys, and round-trips snapshots', () => {
  const cache = new TtlLruCache<string>(10, 5000);
  for (let i = 0; i < 12; i++) {
    cache.set(`k${i}`, `v${i}`, 1000);
  }
  assert.equal(cache.size, 10);
  assert.equal(cache.get('k0', 1001), null);
  assert.equal(cache.get('k11', 1001), 'v11');

  const exported = cache.exportEntries(2000);
  assert.equal(exported.length, 10);

  const restored = new TtlLruCache<string>(10, 5000);
  restored.importEntries(exported, 2500);
  assert.equal(restored.get('k11', 2500), 'v11');

  // Expired after TTL
  assert.equal(cache.get('k11', 6001), null);
  assert.equal(restored.get('k11', 6001), null);
});

test('normalizeCacheKeyPart trims, lowercases, and collapses whitespace', () => {
  assert.equal(normalizeCacheKeyPart('  Binary   Search\n\tDry Run  '), 'binary search dry run');
});

test('postJsonWithRetry auto-retries once on HTML proxy wake-up even when maxRetries is 0, but does not stack retries on structured JSON 503', async () => {
  const { postJsonWithRetry } = await import('./apiClient.ts');
  const origFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('<!doctype html><html><body>Starting...</body></html>', {
          status: 503,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return new Response(JSON.stringify({ reply: 'Recovered cleanly' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const recovered = await postJsonWithRetry<{ reply?: string }>(
      '/api/tutor/chat',
      { message: 'test' },
      { maxRetries: 0, retryDelayMs: 10 }
    );
    assert.equal(recovered.ok, true);
    assert.equal(recovered.data?.reply, 'Recovered cleanly');
    assert.equal(calls, 2);

    // Structured JSON 503 from our own server must NOT double-retry when maxRetries is 0
    calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ error: 'High demand spike', retryable: true }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const jsonErr = await postJsonWithRetry<{ error?: string }>(
      '/api/tutor/chat',
      { message: 'test' },
      { maxRetries: 0, retryDelayMs: 10 }
    );
    assert.equal(jsonErr.ok, false);
    assert.equal(jsonErr.status, 503);
    assert.equal(jsonErr.errorMessage, 'High demand spike');
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});
