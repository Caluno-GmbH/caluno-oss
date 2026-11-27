/**
 * Counts how many in-app history entries lie behind the current one.
 *
 * Every pushState gets an index (previous + 1) stored in `history.state`;
 * replaceState keeps the current index. Because the index lives in the history
 * entry itself, it is right after browser back/forward and refreshes too. A
 * fresh entry (deep link, new tab) has no index, i.e. depth 0.
 */
const KEY = '__calunoDepth';
let installed = false;

export function historyDepth(): number {
  const depth = (window.history.state as Record<string, unknown> | null)?.[KEY];
  return typeof depth === 'number' ? depth : 0;
}

function withDepth(data: unknown, depth: number): Record<string, unknown> {
  const base = data && typeof data === 'object' ? data : {};
  return { ...(base as Record<string, unknown>), [KEY]: depth };
}

/** Idempotent; wraps `history.pushState` / `replaceState` once per page load. */
export function installHistoryDepthTracking(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const { pushState, replaceState } = window.history;

  window.history.pushState = function (data, unused, url) {
    return pushState.call(
      this,
      withDepth(data, historyDepth() + 1),
      unused,
      url,
    );
  };
  window.history.replaceState = function (data, unused, url) {
    return replaceState.call(
      this,
      withDepth(data, historyDepth()),
      unused,
      url,
    );
  };
}
