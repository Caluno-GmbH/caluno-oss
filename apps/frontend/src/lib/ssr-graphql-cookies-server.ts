import { headers } from 'next/headers';
import { GRAPHQL_API_URL } from './constants';
import { installSsrGraphqlCookieForwarding } from './ssr-graphql-cookies';

/**
 * Re-asserts the SSR cookie forwarding for the current request. `register()`
 * installs it once, but in dev a recompile can leave SSR rendering with an
 * unwrapped `fetch`, and client hooks (`useQuery` during SSR) then reach the
 * API without a session: a false UNAUTHENTICATED and a login redirect. Server
 * code that renders a page calls this, which is a no-op while the wrapper is
 * still in place.
 */
export function ensureSsrGraphqlCookieForwarding(): void {
  installSsrGraphqlCookieForwarding({
    graphqlUrl: GRAPHQL_API_URL,
    readCookieHeader: async () => {
      try {
        const cookie = (await headers()).get('cookie') ?? undefined;
        return cookie && cookie.length > 0 ? cookie : undefined;
      } catch {
        return undefined;
      }
    },
  });
}
