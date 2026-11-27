'use client';

import { useEffect } from 'react';
import { installHistoryDepthTracking } from '@/lib/history-depth';

/** Starts counting in-app history entries (see `historyDepth`). Renders nothing. */
export function HistoryDepthTracker() {
  useEffect(() => {
    installHistoryDepthTracking();
  }, []);
  return null;
}
