'use client';

import { useCallback } from 'react';
import { useRouter } from '@/i18n/navigation';
import { historyDepth } from '@/lib/history-depth';

/**
 * Back handler for detail headers. While there are in-app history entries
 * behind this page (we got here by forward navigation) it uses browser back,
 * which restores the previous page and scroll position. Otherwise (direct
 * entry, or history used up) it replaces this page with the hierarchy parent
 * `fallbackHref`; replacing keeps the history from growing so repeated back
 * walks up the hierarchy.
 */
export function useBackNavigation(fallbackHref: string) {
  const router = useRouter();
  return useCallback(() => {
    if (historyDepth() > 0) router.back();
    else router.replace(fallbackHref);
  }, [router, fallbackHref]);
}
