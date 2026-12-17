import { describe, expect, it } from 'bun:test';
import {
  OperationTimedOutError,
  runWithConcurrency,
  withTimeout,
} from './concurrency.util';

describe('runWithConcurrency', () => {
  it('never exceeds the limit and runs every value', async () => {
    let inFlight = 0;
    let peak = 0;
    const seen: number[] = [];
    await runWithConcurrency(2, [1, 2, 3, 4, 5], async (value) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      seen.push(value);
      inFlight -= 1;
    });
    expect(peak).toBe(2);
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('handles an empty list', async () => {
    await runWithConcurrency(2, [], async () => {});
  });
});

describe('withTimeout', () => {
  it('returns the result when the work finishes in time', async () => {
    expect(await withTimeout(Promise.resolve('ok'), 50)).toBe('ok');
  });

  it('rejects with OperationTimedOutError when the work is too slow', async () => {
    const slow = new Promise<string>((resolve) =>
      setTimeout(() => resolve('late'), 100),
    );
    await expect(withTimeout(slow, 5)).rejects.toBeInstanceOf(
      OperationTimedOutError,
    );
  });
});
