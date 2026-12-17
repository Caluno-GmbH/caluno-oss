/** Runs `run` over `values` with at most `concurrency` calls in flight. */
export async function runWithConcurrency<T>(
  concurrency: number,
  values: T[],
  run: (value: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, async () => {
      while (next < values.length) {
        await run(values[next++] as T);
      }
    }),
  );
}

export class OperationTimedOutError extends Error {}

/**
 * Rejects with `OperationTimedOutError` after `ms`. The work itself is not
 * cancelled: callers must make a late completion harmless.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new OperationTimedOutError()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
