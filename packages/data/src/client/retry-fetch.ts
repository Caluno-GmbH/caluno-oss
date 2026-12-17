const RETRYABLE_CODES = new Set(['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET']);

const MAX_RETRIES = 1;
const BASE_DELAY_MS = 100;

/**
 * "Backend is not reachable": no connection could be opened, so the request
 * never reached the server and retrying a query is safe. Production retries
 * once (transient network blips); development waits out a backend restart.
 */
const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
]);
/** A proxy answering for a missing backend; only waited out in development. */
const UNREACHABLE_STATUSES = new Set([502, 503, 504]);
const UNREACHABLE_MAX_DELAY_MS = 2000;
/** Per attempt. Well below the 300 s container limit, above slow reports. */
const DEFAULT_TIMEOUT_MS = 30_000;

/** Development waits out a backend restart; production retries once. */
const UNREACHABLE_MAX_RETRIES =
  process.env?.NODE_ENV === 'development' ? 12 : 1;

type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

/** Minimal logger contract; satisfied by pino, `console` and similar. */
export interface RetryLogger {
  warn: (context: Record<string, unknown>, message: string) => void;
}

export interface RetryFetchOptions {
  /** Defaults to `console`; server callers should pass their own logger. */
  logger?: RetryLogger;
  fetch?: FetchLike;
  maxRetries?: number;
  baseDelayMs?: number;
  /**
   * How often to retry while the backend is unreachable (connection refused,
   * browser "Failed to fetch", connect timeout, network unreachable). Delays
   * back off to 2 s, so the development default of 12 waits out roughly 20 s
   * of startup. Defaults to 12 in development and 1 elsewhere.
   */
  unreachableRetries?: number;
  /**
   * Also retry 502/503/504 responses (a proxy answering for a missing
   * backend). Defaults to development only; in production the backend did
   * answer, so these fail fast.
   */
  retryUnreachableStatuses?: boolean;
  /**
   * Abort each attempt after this many ms so a hung request cannot block
   * rendering until the platform limit. 0 disables. Default 30 s.
   */
  timeoutMs?: number;
}

/**
 * Error codes on the error itself, on its `cause` and on the members of an
 * `AggregateError` (Node reports a failed dual-stack connect that way), in
 * that order.
 */
function getErrorCodes(error: unknown): string[] {
  const codeOf = (e: unknown) => (e as { code?: unknown } | undefined)?.code;
  const cause = (error as Error | undefined)?.cause;
  const members = [error, cause].flatMap((e) => {
    const errors = (e as { errors?: unknown } | undefined)?.errors;
    return Array.isArray(errors) ? errors : [];
  });
  return [codeOf(error), codeOf(cause), ...members.map(codeOf)].filter(
    (c): c is string => typeof c === 'string',
  );
}

function isRetryableNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (getErrorCodes(error).some((code) => RETRYABLE_CODES.has(code))) {
    return true;
  }
  // Bun's fetch reports resets as "ECONNRESET: The socket connection was closed..."
  return /\b(ECONNRESET|EPIPE)\b/.test(error.message);
}

function isUnreachableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (getErrorCodes(error).some((code) => UNREACHABLE_CODES.has(code))) {
    return true;
  }
  // Browsers hide the cause: Chrome "Failed to fetch", Firefox "NetworkError…",
  // Safari "Load failed".
  return (
    error instanceof TypeError &&
    /failed to fetch|networkerror|load failed|fetch failed/i.test(error.message)
  );
}

/**
 * Conservative: anything that mentions `mutation` or `subscription` is treated
 * as non-idempotent and never retried. Unknown body shapes are not retried.
 */
export function isSafeToRetry(init?: RequestInit): boolean {
  if (typeof init?.body !== 'string') return false;
  try {
    const { query } = JSON.parse(init.body) as { query?: unknown };
    return (
      typeof query === 'string' && !/\b(mutation|subscription)\b/.test(query)
    );
  } catch {
    return false;
  }
}

/** Adds a per-attempt timeout to the caller's own signal, if any. */
function withTimeout(init: RequestInit | undefined, timeoutMs: number) {
  if (timeoutMs <= 0) return init;
  const timeout = AbortSignal.timeout(timeoutMs);
  return {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  };
}

/**
 * fetch wrapper that retries GraphQL *queries* on connection-level failures
 * (e.g. a stale pooled keep-alive socket reset by an intermediate proxy).
 * Mutations are never retried.
 */
export function createRetryFetch({
  fetch: baseFetch = (input, init) => fetch(input, init),
  maxRetries = MAX_RETRIES,
  baseDelayMs = BASE_DELAY_MS,
  unreachableRetries = UNREACHABLE_MAX_RETRIES,
  retryUnreachableStatuses = process.env?.NODE_ENV === 'development',
  timeoutMs = DEFAULT_TIMEOUT_MS,
  logger = console,
}: RetryFetchOptions = {}): FetchLike {
  return async (input, init) => {
    const retryable = isSafeToRetry(init);
    let resetAttempts = 0;
    let unreachableAttempts = 0;
    for (;;) {
      let failure: unknown;
      let kind: 'reset' | 'unreachable';
      try {
        const response = await baseFetch(input, withTimeout(init, timeoutMs));
        if (
          !retryable ||
          !retryUnreachableStatuses ||
          unreachableAttempts >= unreachableRetries ||
          init?.signal?.aborted ||
          !UNREACHABLE_STATUSES.has(response.status)
        ) {
          return response;
        }
        failure = new Error(`status ${response.status}`);
        kind = 'unreachable';
      } catch (error) {
        if (!retryable || init?.signal?.aborted) throw error;
        if (isRetryableNetworkError(error) && resetAttempts < maxRetries) {
          kind = 'reset';
        } else if (
          isUnreachableError(error) &&
          unreachableAttempts < unreachableRetries
        ) {
          kind = 'unreachable';
        } else {
          throw error;
        }
        failure = error;
      }

      const attempt =
        kind === 'reset' ? resetAttempts++ : unreachableAttempts++;
      const base = baseDelayMs * 2 ** attempt;
      const delay = Math.round(
        Math.min(base, kind === 'reset' ? base : UNREACHABLE_MAX_DELAY_MS) *
          (0.5 + Math.random() * 0.5),
      );
      logger.warn(
        {
          attempt: attempt + 1,
          maxRetries: kind === 'reset' ? maxRetries : unreachableRetries,
          delayMs: delay,
          errorCode: getErrorCodes(failure)[0],
          errorMessage: failure instanceof Error ? failure.message : undefined,
        },
        kind === 'reset'
          ? `fetch failed, retrying in ${delay} ms`
          : `backend unreachable, retrying in ${delay} ms`,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  };
}
