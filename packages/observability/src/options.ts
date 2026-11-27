import type { ClientOptions } from '@sentry/core';
import { resolveSentryEnvironment } from './environments';
import { IGNORE_ERRORS } from './ignore-errors';
import { createTracesSampler } from './sampling';
import { scrubEvent } from './scrub';

export interface BaseOptionsInput {
  dsn?: string;
  environment?: string;
  release?: string;
  tracesSampleRateOverride?: string;
}

/** The subset of Sentry options shared by both apps. */
export type SharedSentryOptions = Pick<
  ClientOptions,
  | 'dsn'
  | 'enabled'
  | 'environment'
  | 'release'
  | 'dataCollection'
  | 'ignoreErrors'
  | 'tracesSampler'
  | 'traceLifecycle'
  | 'beforeSend'
  | 'beforeSendTransaction'
>;

export function buildBaseOptions(input: BaseOptionsInput): SharedSentryOptions {
  const environment = resolveSentryEnvironment(input.environment);
  return {
    dsn: input.dsn,
    // No DSN -> fully inert SDK (local dev stays Sentry-free).
    enabled: Boolean(input.dsn),
    environment,
    release: input.release,
    ignoreErrors: IGNORE_ERRORS,
    tracesSampler: createTracesSampler({
      environment,
      override: input.tracesSampleRateOverride,
    }),
    // Streaming (the SDK default) sends spans without `beforeSendTransaction`
    // and puts span names in the envelope header, out of `scrubEvent`'s reach.
    traceLifecycle: 'static',
    beforeSend: (event, _hint) => scrubEvent(event),
    beforeSendTransaction: (event, _hint) => scrubEvent(event),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: {
          deny: ['forwarded', '-ip', 'remote-', 'via', '-user', 'referer'],
        },
        response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      },
      httpBodies: [],
      // The policy is no query data: drop every query parameter, not just
      // known-sensitive keys. request.url/span urls are also redacted again in
      // scrubEvent, but this stops them being collected in the first place.
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
  };
}
