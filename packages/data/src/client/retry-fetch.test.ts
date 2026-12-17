import { describe, expect, it, mock } from 'bun:test';
import { createRetryFetch, isSafeToRetry } from './retry-fetch';

const query = {
  method: 'POST',
  body: JSON.stringify({ query: 'query A { a }' }),
};
const mutation = {
  method: 'POST',
  body: JSON.stringify({ query: 'mutation M { m }' }),
};
const reset = () =>
  Object.assign(new Error('ECONNRESET: closed'), { code: 'ECONNRESET' });
const ok = () => new Response('{}');

describe('createRetryFetch', () => {
  it('retries queries on ECONNRESET and succeeds', async () => {
    const base = mock()
      .mockRejectedValueOnce(reset())
      .mockResolvedValueOnce(ok());
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await f('http://x', query);
    expect(base).toHaveBeenCalledTimes(2);
  });

  it('gives up after maxRetries', async () => {
    const base = mock().mockRejectedValue(reset());
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1, maxRetries: 2 });
    await expect(f('http://x', query)).rejects.toThrow('ECONNRESET');
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('never retries mutations', async () => {
    const base = mock().mockRejectedValue(reset());
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await expect(f('http://x', mutation)).rejects.toThrow('ECONNRESET');
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('does not retry non-network errors', async () => {
    const base = mock().mockRejectedValue(new Error('boom'));
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await expect(f('http://x', query)).rejects.toThrow('boom');
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('detects the code on error.cause', async () => {
    const base = mock()
      .mockRejectedValueOnce(new Error('x', { cause: { code: 'ECONNRESET' } }))
      .mockResolvedValueOnce(ok());
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await f('http://x', query);
    expect(base).toHaveBeenCalledTimes(2);
  });

  it('retries a failed dual-stack connect once by default (production)', async () => {
    // Node: TypeError(fetch failed) -> AggregateError -> ETIMEDOUT / ENETUNREACH
    const connectFailure = () =>
      new TypeError('fetch failed', {
        cause: Object.assign(new AggregateError([]), {
          errors: [
            Object.assign(new Error('connect ETIMEDOUT'), {
              code: 'ETIMEDOUT',
            }),
            Object.assign(new Error('connect ENETUNREACH'), {
              code: 'ENETUNREACH',
            }),
          ],
        }),
      });
    const base = mock().mockRejectedValue(connectFailure());
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await expect(f('http://x', query)).rejects.toThrow('fetch failed');
    expect(base).toHaveBeenCalledTimes(2);

    const recovering = mock()
      .mockRejectedValueOnce(connectFailure())
      .mockResolvedValueOnce(ok());
    await createRetryFetch({ fetch: recovering, baseDelayMs: 1 })(
      'http://x',
      query,
    );
    expect(recovering).toHaveBeenCalledTimes(2);
  });

  it('retries a coded connect timeout once', async () => {
    const base = mock().mockRejectedValue(
      Object.assign(new Error('x'), { code: 'UND_ERR_CONNECT_TIMEOUT' }),
    );
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await expect(f('http://x', query)).rejects.toThrow('x');
    expect(base).toHaveBeenCalledTimes(2);
  });

  it('does not retry 503 by default (production)', async () => {
    const base = mock().mockResolvedValue(new Response(null, { status: 503 }));
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    expect((await f('http://x', query)).status).toBe(503);
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('aborts an attempt that exceeds timeoutMs', async () => {
    const base = mock(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          );
        }),
    );
    const f = createRetryFetch({ fetch: base, timeoutMs: 20 });
    await expect(f('http://x', query)).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('honours the caller signal alongside the timeout', async () => {
    const controller = new AbortController();
    const base = mock((_input: RequestInfo | URL, init?: RequestInit) => {
      controller.abort();
      return Promise.resolve(new Response(String(init?.signal?.aborted)));
    });
    const f = createRetryFetch({ fetch: base, timeoutMs: 1000 });
    const res = await f('http://x', { ...query, signal: controller.signal });
    expect(await res.text()).toBe('true');
  });

  it('does not retry when the signal is already aborted', async () => {
    const base = mock().mockRejectedValue(reset());
    const controller = new AbortController();
    controller.abort();
    const f = createRetryFetch({ fetch: base, baseDelayMs: 1 });
    await expect(
      f('http://x', { ...query, signal: controller.signal }),
    ).rejects.toThrow('ECONNRESET');
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe('createRetryFetch while the backend is unreachable', () => {
  const refused = () =>
    new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });

  it('waits for the backend when unreachableRetries is set', async () => {
    const base = mock()
      .mockRejectedValueOnce(refused())
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ok());
    const f = createRetryFetch({
      fetch: base,
      baseDelayMs: 1,
      unreachableRetries: 3,
    });
    await f('http://x', query);
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('retries a 503 for queries', async () => {
    const base = mock()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(ok());
    const f = createRetryFetch({
      fetch: base,
      baseDelayMs: 1,
      unreachableRetries: 2,
      retryUnreachableStatuses: true,
    });
    expect((await f('http://x', query)).status).toBe(200);
  });

  it('returns the last 503 once retries are exhausted', async () => {
    const base = mock().mockResolvedValue(new Response(null, { status: 503 }));
    const f = createRetryFetch({
      fetch: base,
      baseDelayMs: 1,
      unreachableRetries: 2,
      retryUnreachableStatuses: true,
    });
    expect((await f('http://x', query)).status).toBe(503);
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('never retries mutations', async () => {
    const base = mock().mockRejectedValue(refused());
    const f = createRetryFetch({
      fetch: base,
      baseDelayMs: 1,
      unreachableRetries: 3,
    });
    await expect(f('http://x', mutation)).rejects.toThrow('fetch failed');
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe('isSafeToRetry', () => {
  it('rejects batched, non-string, invalid and missing bodies', () => {
    expect(
      isSafeToRetry({ body: JSON.stringify([{ query: 'query A { a }' }]) }),
    ).toBe(false);
    expect(isSafeToRetry({ body: new Uint8Array() })).toBe(false);
    expect(isSafeToRetry({ body: 'not json' })).toBe(false);
    expect(isSafeToRetry(undefined)).toBe(false);
  });

  it('accepts plain queries', () => {
    expect(isSafeToRetry(query)).toBe(true);
  });
});
