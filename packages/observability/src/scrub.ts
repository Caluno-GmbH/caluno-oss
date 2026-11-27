import type { ErrorEvent, TransactionEvent } from '@sentry/core';

const FILTERED_HEADER_NAMES = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'referer',
  // IP and forwarding headers. The SDK's dataCollection filters most of these
  // too; this is the second layer for events that bypass it.
  'forwarded',
  'via',
  'x-forwarded-for',
  'x-sentry-forwarded-for',
  'x-real-ip',
  'cf-connecting-ip',
  'true-client-ip',
  'x-client-ip',
  'x-cluster-client-ip',
  'remote-addr',
]);

// A query string or fragment on anything path-like (contains a `/`). Requiring
// the slash keeps SQL placeholders (`where id = ?`) intact.
const URL_QUERY = /(\S*\/[^\s?#"'`]*)[?#][^\s"'`)\]>]*/g;
// Share links carry their capability token as a path segment.
const PATH_TOKENS: [RegExp, string][] = [
  [/(\/orgs\/[^/\s?#"'`]+\/forms\/)[^/\s?#"'`]+/g, '$1[token]'],
  [/(\/f\/)[^/\s?#"'`]+/g, '$1[token]'],
];
// Keys whose value is a raw user identifier in arbitrary extra/context data.
// `documentId` and `organizationId` are deliberately not matched.
const RAW_ID_KEY =
  /(?:^|[._-])(?:user|volunteer|actor|member|person|account)(?:user)?[._-]?id$/i;
// Defense in depth for the SDK layer: the Relay applies the sophisticated
// email/IP rules, but events must stay clean even when the Relay is disabled.
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

/**
 * Removes query strings (reset/verification tokens, emails) and share-link
 * tokens from every URL or path inside `text`.
 */
export function redactUrls(text: string): string {
  let out = text.replace(URL_QUERY, '$1');
  for (const [pattern, replacement] of PATH_TOKENS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/** URLs/paths plus the email and IPv4 values the Relay would replace. */
export function redactText(text: string): string {
  return redactUrls(text).replace(EMAIL, '[email]').replace(IPV4, '[ip]');
}

/**
 * Recursively redacts URL-like strings and raw user-id values. Used for
 * `extra`, `contexts`, tags and span data, where the shape is arbitrary.
 */
function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      value[index] = redactValue(value[index]);
    }
    return value;
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      record[key] = RAW_ID_KEY.test(key)
        ? '[Filtered]'
        : redactValue(record[key]);
    }
  }
  return value;
}

function redactRecord(value: unknown): void {
  redactValue(value);
}

/**
 * PII scrubbing applied on top of `sendDefaultPii: false` (defense in depth).
 * Runs as `beforeSend` and `beforeSendTransaction`, which only works with
 * `traceLifecycle: 'static'` (see options.ts). Filters credentials, query
 * strings, share-link tokens and raw user ids from request data, breadcrumbs,
 * messages, exceptions, contexts, extra, transaction/span names and the trace
 * header; strips the user down to the id. The Relay applies the authoritative
 * rules (`packages/infra/sentry/relay-pii-config.json`).
 */
export function scrubEvent<T extends ErrorEvent | TransactionEvent>(
  event: T,
): T {
  const request = event.request;
  if (request) {
    if (request.headers) {
      for (const name of Object.keys(request.headers)) {
        const value = request.headers[name];
        if (FILTERED_HEADER_NAMES.has(name.toLowerCase())) {
          request.headers[name] = '[Filtered]';
        } else if (typeof value === 'string') {
          request.headers[name] = redactText(value);
        }
      }
    }
    delete request.cookies;
    delete request.query_string;
    delete request.env;
    if (request.url) request.url = redactText(request.url);
  }
  if (event.sdk) {
    delete (event.sdk as { client_ip?: unknown }).client_ip;
  }

  for (const breadcrumb of event.breadcrumbs ?? []) {
    if (breadcrumb.message) breadcrumb.message = redactText(breadcrumb.message);
    redactRecord(breadcrumb.data);
  }

  if (event.message) event.message = redactText(event.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = redactText(exception.value);
  }

  if (event.transaction) event.transaction = redactText(event.transaction);
  redactRecord(event.contexts);
  redactRecord(event.extra);
  redactRecord(event.tags);
  for (const span of event.spans ?? []) {
    if (span.description) span.description = redactText(span.description);
    redactRecord(span.data);
    redactRecord((span as { tags?: Record<string, unknown> }).tags);
  }

  const metadata = event.sdkProcessingMetadata;
  const dsc = metadata?.dynamicSamplingContext;
  if (metadata && dsc?.transaction) {
    metadata.dynamicSamplingContext = {
      ...dsc,
      transaction: redactText(dsc.transaction),
    };
  }

  if (event.user) {
    // The Relay builds the transaction item header's `user_id` from the event
    // user before PII processing, so a raw id would leak outside the PII
    // config. Transactions keep the user only through the hashed span
    // attributes; error events keep the id for the Relay to hash.
    if (event.type === 'transaction') {
      delete (event as { user?: unknown }).user;
    } else {
      event.user = { id: event.user.id };
    }
  }
  return event;
}
