import * as Sentry from '@sentry/nextjs';
import type { Instrumentation } from 'next';
import {
  installDuplicateNextErrorFilter,
  markRequestErrorLogged,
} from './lib/next-duplicate-error-log';
import {
  buildRequestErrorLogFields,
  formatRequestErrorMessage,
  isBenignRequestError,
  isClientDisconnectError,
} from './lib/request-error-log';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
    const { logger } = await import('./lib/logger');
    if (process.env.NODE_ENV === 'production') {
      // Keep dev terminals readable; in deployed envs every stdout line must
      // be one JSON record for Loki (Next/Sentry output, stack traces).
      const { installConsoleBridge } = await import('./lib/console-bridge');
      installConsoleBridge(logger);
    }
    const { GRAPHQL_API_URL } = await import('./lib/constants');
    const { installSsrGraphqlCookieForwarding } = await import(
      './lib/ssr-graphql-cookies'
    );
    const { headers } = await import('next/headers');
    installSsrGraphqlCookieForwarding({
      graphqlUrl: GRAPHQL_API_URL,
      readCookieHeader: async () => {
        try {
          const cookie = (await headers()).get('cookie') ?? undefined;
          return cookie && cookie.length > 0 ? cookie : undefined;
        } catch {
          // Prerender / no request store. The call proceeds without a
          // session; a real UNAUTHENTICATED still redirects.
          return undefined;
        }
      },
    });
    installDuplicateNextErrorFilter();
    logger.info('caluno-frontend server started with structured logging');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

/**
 * Dual-write request errors to Loki (pino stdout) and Sentry.
 * Infra HTTP metrics alone do not produce log lines — without this,
 * Cockpit 500s have no matching `caluno-frontend` Loki record.
 *
 * Skipped (expected control flow, not server failures):
 * - Client-aborted RSC streams (vercel/next.js#96704)
 * - Next redirect / notFound digests
 *
 * Client-side disconnects (ECONNRESET "aborted" on the incoming socket) are
 * logged at info to Loki only: expected on mobile, not a server failure.
 *
 * GraphQL UNAUTHENTICATED is not skipped: successful login redirect is a
 * NEXT_REDIRECT digest; a bare UNAUTHENTICATED DataError means redirect
 * failed and should still alert.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (isBenignRequestError(error)) {
    return;
  }

  if (isClientDisconnectError(error)) {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      const { logger } = await import('./lib/logger');
      logger.info(
        buildRequestErrorLogFields(error, request, context),
        'Request aborted by client',
      );
      markRequestErrorLogged(error);
    }
    return;
  }

  // pino is Node-only; edge keeps Sentry-only reporting.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logger } = await import('./lib/logger');
    const fields = buildRequestErrorLogFields(error, request, context);
    logger.error(fields, formatRequestErrorMessage(fields));
    // Next prints the same error again right after this hook; see
    // next-duplicate-error-log.ts.
    markRequestErrorLogged(error);
  }

  Sentry.captureRequestError(error, request, context);
};
