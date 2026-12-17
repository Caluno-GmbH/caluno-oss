/** Postgres SQLSTATE `invalid_text_representation` (e.g. a malformed uuid). */
const INVALID_TEXT_REPRESENTATION = '22P02';

/**
 * True when `error` (or anything in its `cause` chain) is Postgres rejecting a
 * malformed uuid, e.g. `where id = 'not-a-uuid'` on a uuid column. Drizzle wraps
 * the driver error in a `DrizzleQueryError`, so the pg error sits on `.cause`.
 *
 * Only uuid is matched: other 22P02 casualties (enums, ints) can indicate real
 * bugs and must keep surfacing as internal errors.
 */
export function isInvalidUuidDbError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const { code, message, cause } = current as {
      code?: unknown;
      message?: unknown;
      cause?: unknown;
    };
    if (
      code === INVALID_TEXT_REPRESENTATION &&
      typeof message === 'string' &&
      message.includes('type uuid')
    ) {
      return true;
    }
    current = cause;
  }
  return false;
}

/**
 * SQL text of the failing query for logging, truncated. Drizzle exposes it as
 * `query` on `DrizzleQueryError`; bind values live in `params` and are never
 * part of this text.
 */
export function getDbQuerySnippet(error: unknown): string {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const { query, cause } = current as { query?: unknown; cause?: unknown };
    if (typeof query === 'string') {
      return query;
    }
    current = cause;
  }
  return 'unknown';
}
