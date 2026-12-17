import { describe, expect, it, mock } from 'bun:test';
import type { AdvisoryLockService } from '../database/advisory-lock.service';
import { runLockedSchedulerTick } from './run-locked-scheduler-tick';

const SUMMARY = { candidates: 2, failed: 0 };

interface RecordedLog {
  level: 'log' | 'error';
  fields: Record<string, unknown>;
  message: string;
}

function captureLogger() {
  const records: RecordedLog[] = [];
  const record =
    (level: RecordedLog['level']) =>
    (fields: Record<string, unknown>, message: string) => {
      records.push({ level, fields, message });
    };

  return {
    records,
    logger: { log: record('log'), error: record('error') },
  };
}

function findLog(records: RecordedLog[], event: string) {
  return records.find((entry) => entry.fields.event === event);
}

describe('runLockedSchedulerTick', () => {
  it('runs under the lock and logs finished with the summary', async () => {
    const run: () => Promise<typeof SUMMARY> = mock(async () => SUMMARY);
    const lockKeys: number[] = [];
    const { logger, records } = captureLogger();

    await runLockedSchedulerTick({
      logger,
      advisoryLock: {
        tryWithLock: async (key, work) => {
          lockKeys.push(key);
          return work();
        },
      } as unknown as AdvisoryLockService,
      lockKey: 42,
      event: 'example_tick',
      run,
    });

    expect(lockKeys).toEqual([42]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(findLog(records, 'example_tick.started')).toBeUndefined();
    const finished = findLog(records, 'example_tick.finished');
    expect(finished?.level).toBe('log');
    expect(finished?.fields).toMatchObject(SUMMARY);
    expect(typeof finished?.fields.duration_ms).toBe('number');
  });

  it('logs nothing when the tick processed nothing', async () => {
    const { logger, records } = captureLogger();

    await runLockedSchedulerTick({
      logger,
      advisoryLock: {
        tryWithLock: (_key, work) => work(),
      } as unknown as AdvisoryLockService,
      lockKey: 42,
      event: 'example_tick',
      run: async () => ({ candidates: 0, failed: 0 }),
    });

    expect(records).toEqual([]);
  });

  it('honours a custom hasActivity', async () => {
    const { logger, records } = captureLogger();

    await runLockedSchedulerTick({
      logger,
      advisoryLock: {
        tryWithLock: (_key, work) => work(),
      } as unknown as AdvisoryLockService,
      lockKey: 42,
      event: 'example_tick',
      run: async () => ({ candidates: 3, swept: 0 }),
      hasActivity: (s) => s.swept > 0,
    });

    expect(records).toEqual([]);
  });

  it('skips silently when the lock is held', async () => {
    const run: () => Promise<typeof SUMMARY> = mock(async () => SUMMARY);
    const { logger, records } = captureLogger();

    await runLockedSchedulerTick({
      logger,
      advisoryLock: {
        tryWithLock: async () => null,
      } as unknown as AdvisoryLockService,
      lockKey: 42,
      event: 'example_tick',
      run,
    });

    expect(run).not.toHaveBeenCalled();
    expect(records).toEqual([]);
  });

  it('logs failures and does not rethrow', async () => {
    const boom = new Error('boom');
    const { logger, records } = captureLogger();

    await expect(
      runLockedSchedulerTick({
        logger,
        advisoryLock: {
          tryWithLock: (_key, work) => work(),
        } as unknown as AdvisoryLockService,
        lockKey: 42,
        event: 'example_tick',
        run: () => Promise.reject(boom) as Promise<typeof SUMMARY>,
      }),
    ).resolves.toBeUndefined();

    const failed = findLog(records, 'example_tick.failed');
    expect(failed?.level).toBe('error');
    expect(failed?.fields.err).toBe(boom);
    expect(typeof failed?.fields.duration_ms).toBe('number');
    expect(findLog(records, 'example_tick.finished')).toBeUndefined();
  });

  it('rejects summaries without a numeric field at compile time', () => {
    const noop = {
      logger: { log: () => undefined, error: () => undefined },
      advisoryLock: {} as AdvisoryLockService,
      lockKey: 1,
      event: 'example_tick',
    };

    const rejected = () =>
      // @ts-expect-error summary has no numeric field
      runLockedSchedulerTick({ ...noop, run: async () => ({ label: 'x' }) });

    expect(rejected).toBeDefined();
  });
});
