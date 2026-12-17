/**
 * Pure helpers for logging Next.js request errors to the frontend pino
 * logger (stdout → Loki). Kept free of Sentry/Next imports so unit tests
 * can exercise the payload shape without pulling the instrumentation
 * runtime.
 *
 * Query strings are stripped — same PII policy as the backend's
 * `sanitizeUrl` in pino-http options.
 */

/** React's generic message when an RSC/HTML stream destination closes mid-pipe. */
const DESTINATION_STREAM_CLOSED_EARLY = 'The destination stream closed early.';

const NEXT_CONTROL_FLOW_DIGEST_PREFIXES = [
  'NEXT_REDIRECT',
  'NEXT_NOT_FOUND',
  'NEXT_HTTP_ERROR_FALLBACK',
] as const;

/**
 * Client disconnect / cancelled RSC flight — expected lifecycle, not a
 * server failure. Next's own `isAbortError` only matches `AbortError` and
 * `ResponseAborted` by name; React still synthesises a plain `Error` with
 * this message on some abort paths (vercel/next.js#96704).
 */
export function isBenignClientAbortError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const name = 'name' in error ? String(error.name) : '';
  if (name === 'AbortError' || name === 'ResponseAborted') {
    return true;
  }

  const message = 'message' in error ? String(error.message) : '';
  return message === DESTINATION_STREAM_CLOSED_EARLY;
}

/**
 * The *incoming* request socket closed before the body was fully read
 * (`ECONNRESET` / "aborted", raised by Node's `abortIncoming`). That is the
 * client (browser, mobile network, proxy) hanging up, e.g. a Sentry beacon
 * cancelled on page unload. Deliberately strict: an ECONNRESET from an
 * outgoing call (backend fetch) has a different message/stack and must keep
 * reporting as an error.
 */
export function isClientDisconnectError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const e = error as { code?: unknown; message?: unknown; stack?: unknown };
  return (
    e.code === 'ECONNRESET' &&
    e.message === 'aborted' &&
    typeof e.stack === 'string' &&
    e.stack.includes('abortIncoming')
  );
}

/** Next.js navigation / HTTP-fallback control-flow signals (by digest). */
export function isNextControlFlowError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('digest' in error)) {
    return false;
  }
  const digest = (error as { digest?: unknown }).digest;
  if (typeof digest !== 'string') return false;
  return NEXT_CONTROL_FLOW_DIGEST_PREFIXES.some((prefix) =>
    digest.startsWith(prefix),
  );
}

/**
 * Errors that must not create Loki / Sentry request-failure noise:
 * client aborts and Next redirect/notFound signals.
 *
 * GraphQL UNAUTHENTICATED is intentionally *not* skipped: a successful
 * login redirect surfaces as `NEXT_REDIRECT` (filtered above). A bare
 * UNAUTHENTICATED DataError means redirect failed and should alert.
 */
export function isBenignRequestError(error: unknown): boolean {
  return isBenignClientAbortError(error) || isNextControlFlowError(error);
}

export function sanitizeRequestPath(path: string): string {
  const queryIndex = path.indexOf('?');
  return queryIndex === -1 ? path : path.slice(0, queryIndex);
}

export type RequestErrorLogRequest = {
  path: string;
  method: string;
};

export type RequestErrorLogContext = {
  routerKind: string;
  routePath: string;
  routeType: string;
};

export type ErrorChainEntry = {
  name: string;
  message: string;
  code?: string;
  statusCode?: number;
};

const MAX_CHAIN_DEPTH = 8;

function describeError(error: unknown): ErrorChainEntry {
  if (typeof error !== 'object' || error === null) {
    return { name: typeof error, message: String(error) };
  }
  const e = error as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    options?: { code?: unknown; statusCode?: unknown };
  };
  const code = e.code ?? e.options?.code;
  const statusCode = e.options?.statusCode;
  return {
    name: typeof e.name === 'string' ? e.name : 'Error',
    message: typeof e.message === 'string' ? e.message : '',
    ...(typeof code === 'string' ? { code } : {}),
    ...(typeof statusCode === 'number' ? { statusCode } : {}),
  };
}

/**
 * Flatten `error -> cause -> cause…` (including `AggregateError.errors`, as
 * thrown by failed `fetch` connects) into one list, outermost first. Lets a
 * single log line show e.g. DataError -> TypeError: fetch failed -> ETIMEDOUT
 * without relying on the logging backend to expand nested causes.
 */
export function buildErrorChain(error: unknown): ErrorChainEntry[] {
  const chain: ErrorChainEntry[] = [];
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (depth >= MAX_CHAIN_DEPTH || seen.has(value)) return;
    if (typeof value === 'object' && value !== null) seen.add(value);
    chain.push(describeError(value));
    if (typeof value !== 'object' || value === null) return;
    const { cause, errors } = value as { cause?: unknown; errors?: unknown };
    if (Array.isArray(errors)) {
      for (const inner of errors) visit(inner, depth + 1);
    }
    if (cause !== undefined) visit(cause, depth + 1);
  };
  visit(error, 0);
  return chain;
}

/** One-line `DataError: msg <- TypeError: fetch failed <- AggregateError [ETIMEDOUT]`. */
export function formatErrorChain(chain: ErrorChainEntry[]): string {
  return chain
    .map((c) => {
      const base = c.message ? `${c.name}: ${c.message}` : c.name;
      return c.code ? `${base} [${c.code}]` : base;
    })
    .join(' <- ');
}

export function buildRequestErrorLogFields(
  error: unknown,
  request: RequestErrorLogRequest,
  context: RequestErrorLogContext,
): {
  err: unknown;
  errorChain: ErrorChainEntry[];
  rootCause: string;
  digest?: string;
  method: string;
  path: string;
  routePath: string;
  routeType: string;
  routerKind: string;
} {
  const errorChain = buildErrorChain(error);
  const digest = (error as { digest?: unknown } | null)?.digest;
  const root = errorChain.at(-1);
  return {
    err: error,
    errorChain,
    rootCause: root ? formatErrorChain([root]) : '',
    ...(typeof digest === 'string' ? { digest } : {}),
    method: request.method,
    path: sanitizeRequestPath(request.path),
    routePath: context.routePath,
    routeType: context.routeType,
    routerKind: context.routerKind,
  };
}

const MAX_MESSAGE_ROOT_CAUSE_LENGTH = 200;

/**
 * Headline for the "Request Error" log line so a reader of the message alone
 * gets a rough idea of what failed and where:
 * `Request Error: GET /admin/[orgUId]/shifts (render) -> TypeError: fetch failed [ETIMEDOUT]`.
 *
 * Uses the route pattern (`routePath`), never the concrete `path`, so org /
 * user IDs stay out of the headline. Keeps the stable `Request Error` prefix
 * for existing Loki queries.
 */
export function formatRequestErrorMessage(
  fields: Pick<
    ReturnType<typeof buildRequestErrorLogFields>,
    'method' | 'routePath' | 'routeType' | 'rootCause'
  >,
): string {
  const where = [fields.method, fields.routePath].filter(Boolean).join(' ');
  const type = fields.routeType ? ` (${fields.routeType})` : '';
  const rootCause =
    fields.rootCause.length > MAX_MESSAGE_ROOT_CAUSE_LENGTH
      ? `${fields.rootCause.slice(0, MAX_MESSAGE_ROOT_CAUSE_LENGTH)}…`
      : fields.rootCause;
  const cause = rootCause ? ` -> ${rootCause}` : '';
  return `Request Error: ${where}${type}${cause}`;
}
