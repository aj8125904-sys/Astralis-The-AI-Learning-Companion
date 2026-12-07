/**
 * @module apiClient
 * @description
 * Resilient JSON fetch helper for ASTRALIS API routes.
 * Safely reads response text before JSON parsing so HTML gateway/restart responses
 * (`<!doctype html>...`) never surface raw SyntaxErrors, and automatically retries
 * once on transient proxy/restart responses.
 */

export interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  isHtmlFallback: boolean;
  errorMessage: string | null;
}

export function parseJsonBodySafely<T = Record<string, unknown>>(
  rawText: string
): { parsed: T | null; isHtml: boolean } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { parsed: null, isHtml: false };
  }
  const lower = trimmed.slice(0, 40).toLowerCase();
  const looksLikeHtml = lower.startsWith('<!doctype') || lower.startsWith('<html') || lower.startsWith('<');
  if (looksLikeHtml) {
    return { parsed: null, isHtml: true };
  }
  try {
    return { parsed: JSON.parse(trimmed) as T, isHtml: false };
  } catch {
    return { parsed: null, isHtml: false };
  }
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function postJsonWithRetry<T extends Record<string, unknown>>(
  url: string,
  payload: unknown,
  options: {
    signal?: AbortSignal;
    maxRetries?: number;
    retryDelayMs?: number;
    maxGatewayWakeRetries?: number;
  } = {}
): Promise<SafeJsonResult<T>> {
  const maxRetries = options.maxRetries ?? 1;
  const retryDelayMs = options.retryDelayMs ?? 900;
  // Always permit 1 automatic retry when the hosting proxy returns an HTML cold-start/wake-up page
  // or drops a connection mid-restart, without double-retrying structured JSON 503/504 responses.
  const maxGatewayWakeRetries = options.maxGatewayWakeRetries ?? Math.max(1, maxRetries);
  let gatewayWakeAttempts = 0;

  for (let attempt = 0; attempt <= Math.max(maxRetries, maxGatewayWakeRetries); attempt += 1) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: options.signal,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (gatewayWakeAttempts < maxGatewayWakeRetries) {
        gatewayWakeAttempts += 1;
        await waitMs(Math.max(retryDelayMs, 1100), options.signal);
        continue;
      }
      return {
        ok: false,
        status: 0,
        data: null,
        isHtmlFallback: false,
        errorMessage: 'Network connection interrupted. Check your internet and tap Retry.',
      };
    }

    const rawText = await res.text();
    const { parsed, isHtml } = parseJsonBodySafely<T>(rawText);

    if (isHtml && gatewayWakeAttempts < maxGatewayWakeRetries) {
      gatewayWakeAttempts += 1;
      await waitMs(Math.max(retryDelayMs, 1200), options.signal);
      continue;
    }

    const serverMarkedNonRetryable =
      parsed !== null && (parsed as { retryable?: unknown }).retryable === false;
    const isTransientGateway =
      !serverMarkedNonRetryable &&
      (res.status === 502 || res.status === 503 || res.status === 504);
    if (isTransientGateway && attempt < maxRetries) {
      await waitMs(retryDelayMs, options.signal);
      continue;
    }

    if (parsed !== null) {
      const serverError =
        typeof (parsed as { error?: unknown }).error === 'string'
          ? String((parsed as { error?: unknown }).error)
          : null;
      return {
        ok: res.ok,
        status: res.status,
        data: parsed,
        isHtmlFallback: false,
        errorMessage: res.ok ? null : serverError || `Request failed (${res.status}).`,
      };
    }

    return {
      ok: false,
      status: res.status,
      data: null,
      isHtmlFallback: isHtml,
      errorMessage: isHtml
        ? 'The AI service is still waking up or temporarily unreachable. Please wait a moment and tap Retry.'
        : 'Received an unexpected server response. Please tap Retry.',
    };
  }

  return {
    ok: false,
    status: 503,
    data: null,
    isHtmlFallback: false,
    errorMessage: 'The AI service did not respond in time. Please tap Retry.',
  };
}
