'use client';

import type { ChangeArea } from '@repo/data';
import { useAreaListener } from '@repo/data/react';
import { useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';

/**
 * Re-runs the server components of the current page when the change feed
 * reports any of `areas`. Renders nothing. For server-rendered pages that have
 * no client query to invalidate; a no-op where no change feed runs.
 */
export function RefreshOnChange({ areas }: { areas: readonly ChangeArea[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  useAreaListener(areas, () => {
    startTransition(() => {
      router.refresh();
    });
  });

  return null;
}
