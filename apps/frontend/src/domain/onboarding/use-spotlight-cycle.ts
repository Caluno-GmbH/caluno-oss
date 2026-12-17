'use client';

import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { nextSpotlightIndex } from './spotlight-cycle';

export function useSpotlightCycle(
  count: number,
  opts?: { intervalMs?: number; paused?: boolean },
): { active: number; select: (index: number) => void } {
  const { intervalMs, paused } = opts ?? {};
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [resetKey, setResetKey] = useState(0);

  const select = useCallback((next: number) => {
    setIndex(next);
    setResetKey((k) => k + 1);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: resetKey is intentional — changing it restarts the interval to reset the auto-cycle timer after a manual select
  useEffect(() => {
    if (paused || reduceMotion || count <= 0) return;
    const id = setInterval(() => {
      setIndex((i) => nextSpotlightIndex(i, count));
    }, intervalMs ?? 3500);
    return () => clearInterval(id);
  }, [count, intervalMs, paused, reduceMotion, resetKey]);

  return { active: index, select };
}
