import { GraphQLClient } from 'graphql-request';
import { LOCALE_HEADER, type Locale } from '../constants';
import { createRetryFetch, type RetryLogger } from './retry-fetch';

export interface GraphQLClientConfig {
  url: string;
  credentials?: RequestCredentials;
  headers?: Record<string, string> | (() => Record<string, string>);
  locale?: Locale;
  /**
   * Receives retry warnings. Required so a server caller can't silently lose
   * them: the frontend passes its pino logger, browser code passes `console`.
   */
  logger: RetryLogger;
}

export function createGraphQLClient(
  config: GraphQLClientConfig,
): GraphQLClient {
  const localeHeaders = config.locale
    ? { [LOCALE_HEADER]: config.locale }
    : undefined;

  const client = new GraphQLClient(config.url, {
    credentials: config.credentials,
    fetch: createRetryFetch({ logger: config.logger }) as typeof fetch,
    headers: {
      'content-type': 'application/json',
      ...(typeof config.headers === 'function' ? undefined : config.headers),
      ...localeHeaders,
    },
  });

  if (typeof config.headers === 'function') {
    const getHeaders = config.headers;
    client.requestConfig.requestMiddleware = (request) => {
      return {
        ...request,
        headers: {
          'content-type': 'application/json',
          ...request.headers,
          ...getHeaders(),
          ...localeHeaders,
        },
      };
    };
  }

  return client;
}
