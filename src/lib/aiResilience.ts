/**
 * @module aiResilience
 * @description
 * Production resilience layer for server-side Gemini API calls:
 * - Classifies upstream errors (429 daily quota vs 429 burst vs 503 high demand vs 401/403 auth vs timeout)
 * - Per-model cooldown circuit breaker so exhausted models do not add latency to every request
 * - Exponential backoff retry for transient 503/rate spikes
 * - Bounded in-memory LRU cache (TTL-backed) for genuine Gemini responses to conserve daily quota
 */

export type ClassifiedAiErrorKind =
  | 'quota_daily'
  | 'rate_limit'
  | 'overloaded'
  | 'auth_invalid'
  | 'timeout'
  | 'unknown';

export interface ClassifiedAiError {
  kind: ClassifiedAiErrorKind;
  httpStatus: number;
  retryable: boolean;
  cooldownMs: number;
  userMessage: string;
}

export function extractErrorStatus(err: unknown): number {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const s = Number((err as { status?: unknown }).status);
    if (Number.isFinite(s) && s > 0) return s;
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  const codeMatch = msg.match(/"code"\s*:\s*(\d{3})/);
  if (codeMatch) return Number(codeMatch[1]);
  return 0;
}

export function classifyGeminiError(err: unknown): ClassifiedAiError {
  const status = extractErrorStatus(err);
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    return {
      kind: 'auth_invalid',
      httpStatus: 503,
      retryable: false,
      cooldownMs: 0,
      userMessage:
        'The Gemini API key configured on the server is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  const isDailyQuota =
    lower.includes('perday') ||
    lower.includes('per day') ||
    lower.includes('free_tier_requests') ||
    lower.includes('daily');

  const retryDelayMatch = raw.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  const parsedRetryDelayMs = retryDelayMatch ? Number(retryDelayMatch[1]) * 1000 : 0;

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    if (isDailyQuota) {
      return {
        kind: 'quota_daily',
        httpStatus: 429,
        retryable: false,
        // Cool down the exhausted model up to 60 minutes before re-probing (auto-recovers after reset or key upgrade)
        cooldownMs: Math.min(60 * 60 * 1000, Math.max(30 * 60 * 1000, parsedRetryDelayMs)),
        userMessage:
          'Daily free-tier Gemini API quota has been reached. Attach a billing-enabled Gemini API key in Settings > Secrets for uninterrupted lifetime AI Tutor and Quiz generation, or try again after quota resets.',
      };
    }
    return {
      kind: 'rate_limit',
      httpStatus: 429,
      retryable: true,
      cooldownMs: Math.min(60 * 1000, Math.max(20 * 1000, parsedRetryDelayMs || 25 * 1000)),
      userMessage:
        'Too many AI requests in a short window. Please wait a few seconds and click Retry.',
    };
  }

  if (
    status === 503 ||
    status === 500 ||
    status === 504 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      kind: 'overloaded',
      httpStatus: 503,
      retryable: true,
      cooldownMs: 12 * 1000,
      userMessage:
        'Gemini AI servers are experiencing a brief high-demand spike. Please click Retry in a few seconds.',
    };
  }

  if (lower.includes('timed out') || lower.includes('timeout') || lower.includes('abort')) {
    return {
      kind: 'timeout',
      httpStatus: 504,
      retryable: true,
      cooldownMs: 0,
      userMessage:
        'The AI model took too long to reply. Please click Retry to try again.',
    };
  }

  return {
    kind: 'unknown',
    httpStatus: 502,
    retryable: true,
    cooldownMs: 0,
    userMessage:
      'Could not reach the AI service right now. Please wait a moment and click Retry.',
  };
}

/**
 * Tracks per-model cooldown windows so exhausted models are skipped automatically
 * while still self-healing once the cooldown window elapses.
 */
export class ModelCircuitBreaker {
  private cooldownUntil = new Map<string, number>();

  isCoolingDown(model: string, nowMs: number = Date.now()): boolean {
    const until = this.cooldownUntil.get(model);
    if (!until) return false;
    if (nowMs >= until) {
      this.cooldownUntil.delete(model);
      return false;
    }
    return true;
  }

  markCooldown(model: string, durationMs: number, nowMs: number = Date.now()): void {
    if (durationMs <= 0) return;
    this.cooldownUntil.set(model, nowMs + durationMs);
  }

  markHealthy(model: string): void {
    this.cooldownUntil.delete(model);
  }

  getOrderedCandidates(models: readonly string[], nowMs: number = Date.now()): string[] {
    const healthy = models.filter((m) => !this.isCoolingDown(m, nowMs));
    if (healthy.length > 0) return healthy;
    // If every model is cooling down, probe the one whose cooldown expires soonest (e.g., 12s transient spike before 60m daily quota)
    const sortedByRecovery = [...models].sort(
      (a, b) => (this.cooldownUntil.get(a) ?? 0) - (this.cooldownUntil.get(b) ?? 0)
    );
    return [sortedByRecovery[0]];
  }
}

interface CacheEntry<V> {
  value: V;
  expiresAtMs: number;
}

/**
 * Bounded TTL LRU cache for genuine Gemini responses (conserves daily API quota
 * for repeated Quick Launch questions and identical topic+difficulty quiz generations).
 */
export class TtlLruCache<V> {
  private map = new Map<string, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries: number = 120, ttlMs: number = 6 * 60 * 60 * 1000) {
    this.maxEntries = Math.max(10, maxEntries);
    this.ttlMs = Math.max(1000, ttlMs);
  }

  get(key: string, nowMs: number = Date.now()): V | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (nowMs >= entry.expiresAtMs) {
      this.map.delete(key);
      return null;
    }
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, nowMs: number = Date.now()): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, { value, expiresAtMs: nowMs + this.ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      this.map.delete(oldestKey);
    }
  }

  get size(): number {
    return this.map.size;
  }

  exportEntries(nowMs: number = Date.now()): Array<{ key: string; value: V; expiresAtMs: number }> {
    const out: Array<{ key: string; value: V; expiresAtMs: number }> = [];
    for (const [key, entry] of this.map.entries()) {
      if (nowMs < entry.expiresAtMs) {
        out.push({ key, value: entry.value, expiresAtMs: entry.expiresAtMs });
      }
    }
    return out;
  }

  importEntries(
    entries: Array<{ key: string; value: V; expiresAtMs: number }>,
    nowMs: number = Date.now()
  ): void {
    for (const item of entries) {
      if (
        item &&
        typeof item.key === 'string' &&
        typeof item.expiresAtMs === 'number' &&
        nowMs < item.expiresAtMs
      ) {
        this.map.set(item.key, { value: item.value, expiresAtMs: item.expiresAtMs });
      }
    }
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      this.map.delete(oldestKey);
    }
  }
}

export function normalizeCacheKeyPart(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 240);
}
