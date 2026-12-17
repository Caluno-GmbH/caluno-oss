import type { Logger } from '@nestjs/common';
import type { AdvisoryLockService } from '../database/advisory-lock.service';

/** Hourly on the hour, Europe/Berlin — the default cadence for locked ticks. */
export const HOURLY_BERLIN_CRON = '0 * * * *' as const;
export const BERLIN_CRON_OPTIONS = { timeZone: 'Europe/Berlin' } as const;

export interface LockedSchedulerTickOptions<TSummary extends object> {
  logger: Pick<Logger, 'log' | 'error'>;
  advisoryLock: AdvisoryLockService;
  /** Postgres advisory lock key from `ADVISORY_LOCK_KEYS`. */
  lockKey: number;
  /**
   * Structured-log event stem, e.g. `understaffed_tick` →
   * `.finished` / `.failed`.
   */
  event: string;
  run: () => Promise<TSummary>;
  /**
   * Whether the tick did anything worth logging. Defaults to "any numeric
   * summary field is above zero". Idle ticks log nothing.
   */
  hasActivity?: (summary: TSummary) => boolean;
}

type NumericKeys<T> = {
  [K in keyof T]-?: NonNullable<T[K]> extends number ? K : never;
}[keyof T];

/**
 * Compile-time guard: resolves to `unknown` (no-op in an intersection) when
 * `T` has at least one numeric field, otherwise to a marker type that makes
 * the call fail. Without a numeric field the default `hasActivity` could
 * never report activity.
 */
type RequireNumericField<T> = [NumericKeys<T>] extends [never]
  ? { summaryNeedsAtLeastOneNumericField: never }
  : unknown;

const hasPositiveCount = (summary: object): boolean =>
  Object.values(summary).some((v) => typeof v === 'number' && v > 0);

/**
 * Shared body for thin Nest `@Cron` scheduler services: run under an advisory
 * lock and log summary / failure. A tick that finds the lock taken, or that
 * processed nothing, logs nothing, so a frequent cron on many replicas stays
 * quiet. Failures are always logged. Errors are swallowed so a failed tick
 * never kills the Nest scheduler process.
 */
export async function runLockedSchedulerTick<TSummary extends object>(
  options: LockedSchedulerTickOptions<TSummary> & RequireNumericField<TSummary>,
): Promise<void> {
  const {
    logger,
    advisoryLock,
    lockKey,
    event,
    run,
    hasActivity = hasPositiveCount,
  } = options;
  let startedAt = Date.now();

  try {
    const summary = await advisoryLock.tryWithLock(lockKey, () => {
      startedAt = Date.now();
      return run();
    });
    // Another instance holds the lock, or the tick was idle: nothing to report.
    if (summary === null || !hasActivity(summary)) return;

    logger.log(
      {
        event: `${event}.finished`,
        duration_ms: Date.now() - startedAt,
        ...summary,
      },
      `${event} finished`,
    );
  } catch (error) {
    logger.error(
      {
        event: `${event}.failed`,
        duration_ms: Date.now() - startedAt,
        err: error,
      },
      `${event} failed`,
    );
  }
}
