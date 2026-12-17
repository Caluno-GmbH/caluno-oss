import { SERVER_API_URL } from './server-api-url';

const SESSION_TIMEOUT_MS = 5000;
/** One retry: a single slow get-session (cold DB, CI load) must not take down a protected page. */
const SESSION_RETRY_DELAY_MS = 250;
/**
 * In development the backend restarts under the frontend. Keep asking while
 * it is unreachable (~15 s) so a reload during startup lands on the page
 * instead of an error.
 */
const DEV_UNREACHABLE_RETRIES = 10;
const DEV_UNREACHABLE_DELAY_MS = 1500;

// biome-ignore lint/suspicious/noExplicitAny: get-session's body is untyped, as before
type Session = any;

/**
 * `unknown` means the backend could not answer (timeout, network error, 429,
 * 5xx). Protected pages must not treat it as signed out: that logs users out
 * whenever the backend is under load.
 */
export type SessionLookup =
  | { state: 'signed-in'; session: Session }
  | { state: 'signed-out' }
  | { state: 'unknown'; reason: string };

export async function lookupSession(
  cookieHeader: string,
): Promise<SessionLookup> {
  const first = await lookupSessionOnce(cookieHeader);
  // 429 is not retried: it would only add load to a rate limiter that is already pushing back.
  if (first.state !== 'unknown' || first.reason === 'status 429') {
    return first;
  }
  await new Promise((resolve) => setTimeout(resolve, SESSION_RETRY_DELAY_MS));
  let lookup = await lookupSessionOnce(cookieHeader);
  if (process.env.NODE_ENV !== 'development') {
    return lookup;
  }
  for (
    let attempt = 0;
    attempt < DEV_UNREACHABLE_RETRIES &&
    lookup.state === 'unknown' &&
    lookup.reason !== 'status 429';
    attempt++
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, DEV_UNREACHABLE_DELAY_MS),
    );
    lookup = await lookupSessionOnce(cookieHeader);
  }
  return lookup;
}

async function lookupSessionOnce(cookieHeader: string): Promise<SessionLookup> {
  let response: Response;
  try {
    response = await fetch(`${SERVER_API_URL}/api/auth/get-session`, {
      headers: {
        cookie: cookieHeader,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
    });
  } catch (error) {
    return {
      state: 'unknown',
      reason: error instanceof Error ? error.name : 'fetch failed',
    };
  }

  if (response.status === 429 || response.status >= 500) {
    return { state: 'unknown', reason: `status ${response.status}` };
  }
  if (!response.ok) {
    return { state: 'signed-out' };
  }

  let session: Session;
  try {
    session = await response.json();
  } catch {
    return { state: 'unknown', reason: 'invalid response body' };
  }
  return session ? { state: 'signed-in', session } : { state: 'signed-out' };
}
