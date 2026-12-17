/**
 * Server-side GraphQL fetches from React Query run in Node, where
 * `credentials: 'include'` does not attach the incoming request's Cookie
 * header. Copy that header onto calls to our GraphQL endpoint so a logged-in
 * render is not a false UNAUTHENTICATED.
 *
 * An existing Cookie header is left alone — `getDataClient` already sets one.
 */

type FetchInput = Parameters<typeof fetch>[0];

export function graphqlRequestUrl(input: FetchInput): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function parseUrl(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

/**
 * Compares parsed origin + path, not raw strings: graphql-request hands fetch
 * a normalised `URL`, so `:443`, host case or a trailing slash in the
 * configured URL must not silently skip the cookie.
 */
export function isGraphqlRequestUrl(url: string, graphqlUrl: string): boolean {
  const request = parseUrl(url);
  const endpoint = parseUrl(graphqlUrl);
  if (!request || !endpoint) return false;
  const path = (u: URL) => u.pathname.replace(/\/+$/, '');
  return request.origin === endpoint.origin && path(request) === path(endpoint);
}

export function applyCookieHeader(
  init: RequestInit | undefined,
  cookieHeader: string | undefined,
): RequestInit | undefined {
  const cookie = cookieHeader?.trim();
  if (!cookie) return init;

  const headers = new Headers(init?.headers);
  if (headers.has('cookie')) return init;

  headers.set('cookie', cookie);
  return { ...init, headers };
}

export function createGraphqlCookieFetch(
  baseFetch: typeof fetch,
  options: {
    graphqlUrl: string;
    readCookieHeader: () => string | undefined | Promise<string | undefined>;
  },
): typeof fetch {
  return async (input, init) => {
    if (isGraphqlRequestUrl(graphqlRequestUrl(input), options.graphqlUrl)) {
      let cookie: string | undefined;
      try {
        cookie = await options.readCookieHeader();
      } catch {
        cookie = undefined;
      }
      init = applyCookieHeader(init, cookie);
    }
    return baseFetch(input, init);
  };
}

/**
 * `fetch` functions that already forward the cookie, or that a forwarding
 * wrapper already sits on top of. Tracking the functions instead of a global
 * "installed" flag lets the wrapper come back when dev recompiles or Next
 * re-patches `globalThis.fetch`, while still never stacking more than once per
 * replaced `fetch`.
 */
const HANDLED_FETCHES = new WeakSet<object>();

/**
 * Installs the cookie-forwarding wrapper unless the current `globalThis.fetch`
 * already carries it. Safe to call on every server render: a no-op when
 * nothing changed, a reinstall when something replaced `fetch`.
 * dev server reloads replace fetch.
 */
export function installSsrGraphqlCookieForwarding(options: {
  graphqlUrl: string;
  readCookieHeader: () => string | undefined | Promise<string | undefined>;
}): void {
  const current = globalThis.fetch;
  if (HANDLED_FETCHES.has(current)) return;
  const wrapped = createGraphqlCookieFetch(current.bind(globalThis), options);
  HANDLED_FETCHES.add(current);
  HANDLED_FETCHES.add(wrapped);
  globalThis.fetch = wrapped;
}
