import {
  createDataClient as createBaseDataClient,
  type DataClient,
} from '@repo/data';
import { headers } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import {
  createGetDataClient,
  type ServerDataClientConfig,
} from './data-client-core';
import { logger } from './logger';
import { SERVER_GRAPHQL_API_URL } from './server-api-url';
import { ensureSsrGraphqlCookieForwarding } from './ssr-graphql-cookies-server';

/** Server data clients always log retries through pino. */
const createDataClient = (config: ServerDataClientConfig) =>
  createBaseDataClient({ ...config, logger });

const globalForData = globalThis as unknown as {
  dataClient: DataClient | undefined;
};

export const data =
  globalForData.dataClient ??
  createDataClient({
    url: SERVER_GRAPHQL_API_URL,
    credentials: 'include',
  });

if (process.env.NODE_ENV !== 'production') {
  globalForData.dataClient = data;
}

const getDataClientImpl = createGetDataClient({
  createDataClient,
  getLocale,
  getHeaders: headers,
  redirect,
});

/**
 * Every server page and layout gets its client here, so this is where SSR
 * cookie forwarding is re-asserted before client hooks render (see
 * `ensureSsrGraphqlCookieForwarding`).
 */
export const getDataClient: typeof getDataClientImpl = (options) => {
  ensureSsrGraphqlCookieForwarding();
  return getDataClientImpl(options);
};
