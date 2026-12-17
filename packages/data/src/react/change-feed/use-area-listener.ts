'use client';

import { useEffect, useRef } from 'react';
import { useBackgroundRefreshHoldState } from './background-refresh-hold';
import type { ChangeArea } from './query-meta';

/**
 * Runs `callback` when the change feed reports any of `areas` (or resets). The
 * callback may change every render without re-registering. Outside a
 * `DataProvider` with the feed enabled this is a safe no-op, so public pages
 * can render it unconditionally.
 */
export function useAreaListener(
  areas: readonly ChangeArea[],
  callback: () => void,
): void {
  const registerAreaListener =
    useBackgroundRefreshHoldState()?.registerAreaListener;
  const callbackRef = useRef(callback);
  // Update after commit, not during render: a render React discards must not
  // swap in a callback from UI that never landed. Declared before the
  // registering effect, so the ref is current before the listener exists.
  useEffect(() => {
    callbackRef.current = callback;
  });
  const areasKey = areas.join(',');

  // biome-ignore lint/correctness/useExhaustiveDependencies: `areasKey` stands in for the `areas` array, whose identity changes every render.
  useEffect(() => {
    if (!registerAreaListener) {
      return;
    }
    return registerAreaListener(areas, () => callbackRef.current());
  }, [registerAreaListener, areasKey]);
}
