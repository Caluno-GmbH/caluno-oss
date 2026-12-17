import { afterEach, describe, expect, it, mock } from 'bun:test';
import { lookupSession } from './session-fetch';

const realFetch = globalThis.fetch;

function stubFetch(...responses: Array<Response | Error>) {
  const fetchMock = mock(async () => {
    const next = responses.shift();
    if (!next) throw new Error('unexpected extra fetch');
    if (next instanceof Error) throw next;
    return next;
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const timeout = () =>
  Object.assign(new Error('timed out'), { name: 'TimeoutError' });
const signedIn = () => Response.json({ user: { id: 'u1' } });

describe('lookupSession', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('retries once after a timeout and returns the session', async () => {
    const fetchMock = stubFetch(timeout(), signedIn());
    expect((await lookupSession('c=1')).state).toBe('signed-in');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once after a 5xx', async () => {
    const fetchMock = stubFetch(
      new Response(null, { status: 503 }),
      signedIn(),
    );
    expect((await lookupSession('c=1')).state).toBe('signed-in');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('is unknown when the retry fails too', async () => {
    const fetchMock = stubFetch(timeout(), timeout());
    expect(await lookupSession('c=1')).toEqual({
      state: 'unknown',
      reason: 'TimeoutError',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 429', async () => {
    const fetchMock = stubFetch(new Response(null, { status: 429 }));
    expect(await lookupSession('c=1')).toEqual({
      state: 'unknown',
      reason: 'status 429',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry a signed-out answer', async () => {
    const fetchMock = stubFetch(Response.json(null));
    expect((await lookupSession('c=1')).state).toBe('signed-out');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
