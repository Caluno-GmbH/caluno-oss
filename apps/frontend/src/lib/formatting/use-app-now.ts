import { useNow } from 'next-intl';
import { useMemo, useSyncExternalStore } from 'react';
import { startOfDay } from './zoned';

const TICK_MS = 60_000;

let current = new Date();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(() => {
    current = new Date();
    for (const notify of listeners) notify();
  }, TICK_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function getSnapshot(): Date {
  if (Date.now() - current.getTime() >= TICK_MS) current = new Date();
  return current;
}

/**
 * "Now" for render output in client components. Hydration renders with the
 * request time from the server (`now` in the next-intl request config), so
 * server and browser HTML match; afterwards it follows the browser clock,
 * refreshed every minute. Reading `new Date()` during render instead makes
 * the two passes disagree.
 */
export function useAppNow(): Date {
  const requestNow = useNow();
  return useSyncExternalStore(subscribe, getSnapshot, () => requestNow);
}

const getTodaySnapshot = () => startOfDay(getSnapshot()).getTime();

/**
 * Start of today in the app zone, for output that only depends on the
 * calendar day. Same hydration rules as `useAppNow`, but the value (and the
 * re-render) only changes at Berlin midnight, not every minute.
 */
export function useAppToday(): Date {
  const requestNow = useNow();
  const todayStart = useSyncExternalStore(subscribe, getTodaySnapshot, () =>
    startOfDay(requestNow).getTime(),
  );
  return useMemo(() => startOfDay(new Date(todayStart)), [todayStart]);
}
