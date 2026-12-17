'use client';

import { isTransientAbortError } from '@repo/observability';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, startTransition, useEffect, useState } from 'react';
import { reportError } from '@/lib/report-error';

interface ErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
  /** Optional extra action rendered next to the try-again button. */
  secondaryAction?: ReactNode;
}

/**
 * A page that fails while the backend restarts (or hiccups) usually works a
 * moment later. Retry a few times with backoff before leaving it to the user.
 * Module-level so the budget survives the boundary re-mounting after a failed
 * retry. It never refills within a page load: a hard cap, so a persistent
 * failure can never turn into a refresh loop.
 */
const AUTO_RETRY_DELAYS_MS = [2000, 4000, 8000];
const autoRetry = { used: 0 };

function nextAutoRetryDelay(): number | null {
  return AUTO_RETRY_DELAYS_MS[autoRetry.used] ?? null;
}

/** Reusable route/segment-level error boundary UI. Generic copy; never shows stack traces. */
export function ErrorFallback({
  error,
  reset,
  secondaryAction,
}: ErrorFallbackProps) {
  const t = useTranslations('Error');
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  // A fetch cancelled mid-stream by navigation (e.g. switching orgs) is not a
  // real failure: refresh right away and don't flash the error card.
  const transient = isTransientAbortError(error);

  useEffect(() => {
    reportError(error);
  }, [error]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-arm only when a new error arrives
  useEffect(() => {
    const backoff = nextAutoRetryDelay();
    const delay = backoff !== null && transient ? 0 : backoff;
    if (delay === null) {
      setRetrying(false);
      return;
    }
    setRetrying(true);
    const timer = setTimeout(() => {
      autoRetry.used += 1;
      // Server component errors need a fresh server render, not just a client reset.
      startTransition(() => {
        router.refresh();
        reset();
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [error]);

  if (transient && retrying) {
    return (
      <div className="flex items-center justify-center p-4">
        <p className="text-sm text-muted-foreground" role="status">
          {t('reconnecting')}
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center p-4">
      <Card className="max-w-md w-full text-center px-2">
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">{t('generic')}</p>
          {retrying && (
            <p className="text-sm text-muted-foreground" role="status">
              {t('reconnecting')}
            </p>
          )}
          {error.digest && (
            <p className="text-xs text-muted-foreground">
              {t('digestLabel', { digest: error.digest })}
            </p>
          )}
        </CardContent>
        <CardFooter className="justify-center gap-2">
          <Button onClick={reset}>{t('tryAgain')}</Button>
          {secondaryAction}
        </CardFooter>
      </Card>
    </div>
  );
}
