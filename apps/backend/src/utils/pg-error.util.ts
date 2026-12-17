const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;

/**
 * Drizzle wraps the postgres driver error in a DrizzleQueryError whose message
 * is only the SQL, so the real reason lives on `cause`. Extract the safe,
 * structural fields. `detail` and `where` are deliberately left out: they
 * embed the offending row values (ids, emails).
 */
export function getPgCauseInfo(
  error: unknown,
): Record<string, string> | undefined {
  const cause =
    error instanceof Error && 'cause' in error ? error.cause : undefined;
  if (!cause || typeof cause !== 'object') {
    return undefined;
  }
  const record = cause as Record<string, unknown>;
  if (typeof record.code !== 'string' || !SQLSTATE_PATTERN.test(record.code)) {
    return undefined;
  }
  const info: Record<string, string> = { code: record.code };
  for (const key of ['constraint', 'table', 'column', 'schema'] as const) {
    if (typeof record[key] === 'string') {
      info[key] = record[key];
    }
  }
  return info;
}
