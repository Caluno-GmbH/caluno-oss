import { describe, expect, it, mock } from 'bun:test';
import {
  applyCookieHeader,
  createGraphqlCookieFetch,
  installSsrGraphqlCookieForwarding,
  isGraphqlRequestUrl,
} from './ssr-graphql-cookies';

const GRAPHQL_URL = 'https://api.example.test/graphql';

describe('isGraphqlRequestUrl', () => {
  it('matches the endpoint and its query string', () => {
    expect(isGraphqlRequestUrl(GRAPHQL_URL, GRAPHQL_URL)).toBe(true);
    expect(isGraphqlRequestUrl(`${GRAPHQL_URL}?op=Get`, GRAPHQL_URL)).toBe(
      true,
    );
  });

  it('matches a normalised URL against a differently spelled config', () => {
    expect(
      isGraphqlRequestUrl(
        new URL('HTTPS://API.example.test:443/graphql').toString(),
        'https://api.example.test:443/graphql/',
      ),
    ).toBe(true);
  });

  it('ignores other paths and origins on the same host', () => {
    expect(
      isGraphqlRequestUrl(
        'https://api.example.test/graphql-other',
        GRAPHQL_URL,
      ),
    ).toBe(false);
    expect(
      isGraphqlRequestUrl('http://api.example.test/graphql', GRAPHQL_URL),
    ).toBe(false);
    expect(isGraphqlRequestUrl('not a url', GRAPHQL_URL)).toBe(false);
  });

  it('ignores other hosts', () => {
    expect(
      isGraphqlRequestUrl('https://api.example.test/api/auth', GRAPHQL_URL),
    ).toBe(false);
  });
});

describe('applyCookieHeader', () => {
  it('sets the cookie when the request has none', () => {
    const next = applyCookieHeader(undefined, 'session=abc');
    expect(new Headers(next?.headers).get('cookie')).toBe('session=abc');
  });

  it('leaves an existing cookie header in place', () => {
    const init = { headers: { cookie: 'session=already' } };
    expect(applyCookieHeader(init, 'session=other')).toBe(init);
  });

  it('ignores a blank cookie', () => {
    expect(applyCookieHeader(undefined, '  ')).toBeUndefined();
  });
});

describe('createGraphqlCookieFetch', () => {
  it('forwards the request cookie only to the GraphQL endpoint', async () => {
    const baseFetch = mock(async () => new Response('ok'));
    const fetchWithCookie = createGraphqlCookieFetch(baseFetch, {
      graphqlUrl: GRAPHQL_URL,
      readCookieHeader: () => 'better-auth.session_token=1',
    });

    await fetchWithCookie(GRAPHQL_URL, { method: 'POST' });
    await fetchWithCookie('https://api.example.test/other', { method: 'POST' });

    const graphqlInit = baseFetch.mock.calls[0]?.[1] as RequestInit;
    const otherInit = baseFetch.mock.calls[1]?.[1] as RequestInit;
    expect(new Headers(graphqlInit.headers).get('cookie')).toBe(
      'better-auth.session_token=1',
    );
    expect(otherInit.headers).toBeUndefined();
  });

  it('forwards the cookie when fetch is given a URL object', async () => {
    const baseFetch = mock(async () => new Response('ok'));
    const fetchWithCookie = createGraphqlCookieFetch(baseFetch, {
      graphqlUrl: 'https://API.example.test:443/graphql',
      readCookieHeader: () => 'better-auth.session_token=1',
    });

    await fetchWithCookie(new URL(GRAPHQL_URL), { method: 'POST' });

    const init = baseFetch.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get('cookie')).toBe(
      'better-auth.session_token=1',
    );
  });

  it('still fetches when the cookie reader throws', async () => {
    const baseFetch = mock(async () => new Response('ok'));
    const fetchWithCookie = createGraphqlCookieFetch(baseFetch, {
      graphqlUrl: GRAPHQL_URL,
      readCookieHeader: () => {
        throw new Error('headers() outside a request');
      },
    });

    await fetchWithCookie(GRAPHQL_URL, { method: 'POST' });
    expect(baseFetch).toHaveBeenCalledTimes(1);
    const init = baseFetch.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toBeUndefined();
  });
});

describe('installSsrGraphqlCookieForwarding', () => {
  const options = {
    graphqlUrl: GRAPHQL_URL,
    readCookieHeader: () => 'session=abc',
  };

  async function withFetch(
    fn: (setFetch: (f: typeof fetch) => void) => Promise<void>,
  ) {
    const original = globalThis.fetch;
    try {
      await fn((f) => {
        globalThis.fetch = f;
      });
    } finally {
      globalThis.fetch = original;
    }
  }

  it('wraps fetch once and is a no-op on repeat calls', async () => {
    await withFetch(async (setFetch) => {
      const base = mock(async () => new Response('ok'));
      setFetch(base as unknown as typeof fetch);

      installSsrGraphqlCookieForwarding(options);
      const wrapped = globalThis.fetch;
      installSsrGraphqlCookieForwarding(options);

      expect(globalThis.fetch).toBe(wrapped);
      await globalThis.fetch(GRAPHQL_URL, { method: 'POST' });
      expect(base).toHaveBeenCalledTimes(1);
      const init = base.mock.calls[0]?.[1] as unknown as RequestInit;
      expect(new Headers(init.headers).get('cookie')).toBe('session=abc');
    });
  });

  it('reinstalls when something replaced fetch with an unwrapped one', async () => {
    await withFetch(async (setFetch) => {
      setFetch(mock(async () => new Response('ok')) as unknown as typeof fetch);
      installSsrGraphqlCookieForwarding(options);

      const replacement = mock(async () => new Response('ok'));
      setFetch(replacement as unknown as typeof fetch);
      installSsrGraphqlCookieForwarding(options);

      await globalThis.fetch(GRAPHQL_URL, { method: 'POST' });
      const init = replacement.mock.calls[0]?.[1] as unknown as RequestInit;
      expect(new Headers(init.headers).get('cookie')).toBe('session=abc');
    });
  });
});
