import { dsnFromString } from '@sentry/core';
import { redactText } from './scrub';

const PASSTHROUGH_RESPONSE_HEADERS = ['retry-after', 'x-sentry-rate-limits'];
// Browser envelopes (errors, transactions, sessions) stay far below this;
// Relay rejects events over 1 MiB anyway.
const MAX_ENVELOPE_BYTES = 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;

async function readCapped(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const declared = Number(request.headers.get('content-length'));
  if (declared > maxBytes) return undefined;
  if (!request.body) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function envelopeProjectId(body: Uint8Array): string | undefined {
  const newline = body.indexOf(0x0a);
  const headerLine = new TextDecoder().decode(
    newline === -1 ? body : body.subarray(0, newline),
  );
  try {
    const header = JSON.parse(headerLine) as { dsn?: unknown };
    if (typeof header.dsn !== 'string') return undefined;
    return dsnFromString(header.dsn)?.projectId;
  } catch {
    return undefined;
  }
}

/**
 * The browser SDK puts the span/transaction name in the envelope header's
 * dynamic-sampling context. `scrubEvent` sanitises it on static events, but
 * replay/session envelopes never run through `beforeSend`; strip it here as
 * the last browser-side layer. `forwarded_for`/`remote_addr` are not set by
 * our SDKs and must not be trusted from a client.
 */
function scrubEnvelopeHeader(
  body: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  const newline = body.indexOf(0x0a);
  const headerLine = new TextDecoder().decode(
    newline === -1 ? body : body.subarray(0, newline),
  );
  let header: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(headerLine);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return body;
    }
    header = parsed as Record<string, unknown>;
  } catch {
    return body;
  }

  let changed = false;
  for (const key of ['forwarded_for', 'remote_addr']) {
    if (key in header) {
      delete header[key];
      changed = true;
    }
  }
  const trace = header.trace;
  if (trace && typeof trace === 'object' && !Array.isArray(trace)) {
    const traceRecord = trace as Record<string, unknown>;
    if (typeof traceRecord.transaction === 'string') {
      const redacted = redactText(traceRecord.transaction);
      if (redacted !== traceRecord.transaction) {
        traceRecord.transaction = redacted;
        changed = true;
      }
    }
  }
  if (!changed) return body;

  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const rest = newline === -1 ? new Uint8Array(0) : body.subarray(newline);
  const out = new Uint8Array(headerBytes.byteLength + rest.byteLength);
  out.set(headerBytes, 0);
  out.set(rest, headerBytes.byteLength);
  return out;
}

/**
 * Forwards a browser SDK envelope to the ingest host of `serverDsn` (the
 * Relay in deployed environments). Only the envelope body is sent on: no
 * client headers, so the visitor's IP never leaves our infrastructure.
 * Envelopes for any other project are rejected to keep this from being an
 * open proxy.
 */
export async function forwardSentryEnvelope(
  request: Request,
  serverDsn: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const dsn = serverDsn ? dsnFromString(serverDsn) : undefined;
  if (!dsn) return new Response(null, { status: 404 });

  const body = await readCapped(request, MAX_ENVELOPE_BYTES);
  if (!body) return new Response(null, { status: 413 });
  if (envelopeProjectId(body) !== dsn.projectId) {
    return new Response(null, { status: 400 });
  }
  const scrubbedBody = scrubEnvelopeHeader(body);

  const port = dsn.port ? `:${dsn.port}` : '';
  const path = dsn.path ? `/${dsn.path}` : '';
  const target = `${dsn.protocol}://${dsn.host}${port}${path}/api/${dsn.projectId}/envelope/`;

  let upstream: Response;
  try {
    upstream = await fetchImpl(target, {
      method: 'POST',
      headers: { 'content-type': 'application/x-sentry-envelope' },
      body: scrubbedBody,
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return new Response(null, { status: 502 });
  }
  if (upstream.status >= 300 && upstream.status < 400) {
    return new Response(null, { status: 502 });
  }

  const headers = new Headers();
  for (const name of PASSTHROUGH_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
