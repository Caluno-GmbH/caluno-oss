import { isClientDisconnectError } from './request-error-log';

/**
 * Next.js prints every uncaught render error to stderr (`⨯ Error …` plus
 * its stack, cause and options as one multi-line `console.error` call) right
 * after calling our `onRequestError`. `onRequestError` already writes the same
 * failure as one structured pino line, so the Next dump is pure duplicate noise
 * in Loki.
 *
 * Next has no public switch for that log (`silenceLog` is only set for
 * recovered `use cache` errors). Instead of matching on message text we track
 * the *identity* of errors we have logged: `onRequestError` marks the error
 * object, and the filtered `console.error` drops only calls that receive that
 * same object (Next calls `console.error('⨯', err)`). Everything else —
 * other console.error output, unlogged errors — passes through untouched.
 *
 * Order matters: Next awaits `onRequestError` before it logs, so the mark is
 * always set in time.
 */
const loggedErrors = new WeakSet<object>();

export function markRequestErrorLogged(error: unknown): void {
  if (typeof error === 'object' && error !== null) {
    loggedErrors.add(error);
  }
}

export function isRequestErrorLogged(value: unknown): boolean {
  return typeof value === 'object' && value !== null && loggedErrors.has(value);
}

type ConsoleError = (...args: unknown[]) => void;

/**
 * Returns a `console.error` replacement that skips already-logged errors and
 * downgrades client disconnects (ECONNRESET "aborted" on the incoming socket)
 * that Next prints outside `onRequestError` to `info`: expected on mobile,
 * not a server failure.
 */
export function createDuplicateErrorFilter(
  original: ConsoleError,
  downgraded: ConsoleError = console.info.bind(console),
): ConsoleError {
  return (...args) => {
    if (args.some(isRequestErrorLogged)) {
      return;
    }
    if (args.some(isClientDisconnectError)) {
      downgraded(...args);
      return;
    }
    original(...args);
  };
}

let installed = false;

export function installDuplicateNextErrorFilter(): void {
  if (installed) return;
  installed = true;
  console.error = createDuplicateErrorFilter(
    console.error.bind(console),
    console.info.bind(console),
  );
}
