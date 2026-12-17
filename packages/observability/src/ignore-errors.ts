/** Browser/client noise that must never create Sentry issues. */
export const IGNORE_ERRORS: (string | RegExp)[] = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications.',
  /^AbortError/,
  'The operation was aborted',
  'The user aborted a request',
  'Failed to fetch',
  'Load failed',
  'NetworkError when attempting to fetch resource.',
  // Firefox: reading a response body whose fetch was aborted (e.g. by navigation).
  'Error in input stream',
  /chrome-extension:\/\//,
  /moz-extension:\/\//,
  /safari-web-extension:\/\//,
];

/**
 * Messages browsers use when an in-flight fetch/stream is cancelled, e.g. a
 * client navigation aborting pending RSC or GraphQL requests. These are
 * transient: a fresh render normally succeeds.
 */
const TRANSIENT_ABORT_MESSAGES: (string | RegExp)[] = [
  /^AbortError/,
  'The operation was aborted',
  'The user aborted a request',
  'Error in input stream',
];

export function isTransientAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'AbortError') return true;
  const { message } = error;
  return TRANSIENT_ABORT_MESSAGES.some((pattern) =>
    typeof pattern === 'string' ? message === pattern : pattern.test(message),
  );
}

/**
 * GraphQL `extensions.code` values that are expected control flow
 * (mirror the domain errors in apps/backend/src/graphql/errors/).
 */
export const EXPECTED_GRAPHQL_ERROR_CODES = [
  'BAD_REQUEST',
  'CONFLICT',
  'FORBIDDEN',
  'NOT_FOUND',
  'UNPROCESSABLE_ENTITY',
  'UNAUTHENTICATED',
] as const;

export function isExpectedGraphqlCode(code: unknown): boolean {
  return (
    typeof code === 'string' &&
    (EXPECTED_GRAPHQL_ERROR_CODES as readonly string[]).includes(code)
  );
}
