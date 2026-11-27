import { describe, expect, it } from 'bun:test';
import { forwardSentryEnvelope } from './tunnel';

const SERVER_DSN = 'https://serverkey@relay.example.org/42';

function envelope(dsn: string): string {
  return [
    JSON.stringify({ event_id: 'abc', dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify({ message: 'boom' }),
  ].join('\n');
}

function browserRequest(body: string): Request {
  return new Request('https://app.example.org/sentry-tunnel', {
    method: 'POST',
    body,
    headers: {
      'content-type': 'text/plain;charset=UTF-8',
      'x-forwarded-for': '203.0.113.7',
      'x-real-ip': '203.0.113.7',
      cookie: 'session=abc',
      'user-agent': 'Mozilla/5.0',
    },
  });
}

function recordingFetch(response = new Response('{}', { status: 200 })) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response;
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe('forwardSentryEnvelope', () => {
  it('forwards the envelope to the server DSN host without client headers', async () => {
    const body = envelope('https://browserkey@o1.ingest.de.sentry.io/42');
    const { calls, fetchImpl } = recordingFetch();

    const res = await forwardSentryEnvelope(
      browserRequest(body),
      SERVER_DSN,
      fetchImpl,
    );

    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://relay.example.org/api/42/envelope/');
    expect(calls[0]?.init.headers).toEqual({
      'content-type': 'application/x-sentry-envelope',
    });
    expect(new TextDecoder().decode(calls[0]?.init.body as Uint8Array)).toBe(
      body,
    );
  });

  it('keeps a DSN path prefix and port', async () => {
    const { calls, fetchImpl } = recordingFetch();
    await forwardSentryEnvelope(
      browserRequest(envelope('https://k@x/42')),
      'http://k@localhost:3333/prefix/42',
      fetchImpl,
    );
    expect(calls[0]?.url).toBe('http://localhost:3333/prefix/api/42/envelope/');
  });

  it('scrubs the DSC transaction and drops forwarded/remote fields in the envelope header', async () => {
    const body = [
      JSON.stringify({
        event_id: 'abc',
        dsn: 'https://k@x/42',
        forwarded_for: '203.0.113.7',
        remote_addr: '203.0.113.8',
        trace: {
          transaction: 'GET /orgs/o1/forms/SHARETOKEN?token=SECRET',
        },
      }),
      JSON.stringify({ type: 'event' }),
      JSON.stringify({ message: 'boom' }),
    ].join('\n');
    const { calls, fetchImpl } = recordingFetch();

    const res = await forwardSentryEnvelope(
      browserRequest(body),
      SERVER_DSN,
      fetchImpl,
    );

    expect(res.status).toBe(200);
    const forwarded = new TextDecoder().decode(
      calls[0]?.init.body as Uint8Array,
    );
    expect(forwarded).toContain('GET /orgs/o1/forms/[token]');
    expect(forwarded).not.toContain('SHARETOKEN');
    expect(forwarded).not.toContain('SECRET');
    expect(forwarded).not.toContain('forwarded_for');
    expect(forwarded).not.toContain('remote_addr');
  });

  it('rejects envelopes for another project', async () => {
    const { calls, fetchImpl } = recordingFetch();
    const res = await forwardSentryEnvelope(
      browserRequest(envelope('https://k@evil.example.com/7')),
      SERVER_DSN,
      fetchImpl,
    );
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('rejects a body without a parsable envelope header', async () => {
    const { calls, fetchImpl } = recordingFetch();
    const res = await forwardSentryEnvelope(
      browserRequest('not json\n{}'),
      SERVER_DSN,
      fetchImpl,
    );
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('is a 404 when no DSN is configured', async () => {
    const { calls, fetchImpl } = recordingFetch();
    const res = await forwardSentryEnvelope(
      browserRequest(envelope('https://k@x/42')),
      undefined,
      fetchImpl,
    );
    expect(res.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('passes rate-limit headers back to the SDK', async () => {
    const { fetchImpl } = recordingFetch(
      new Response(null, {
        status: 429,
        headers: {
          'retry-after': '60',
          'x-sentry-rate-limits': '60:error:organization',
          'set-cookie': 'upstream=1',
        },
      }),
    );
    const res = await forwardSentryEnvelope(
      browserRequest(envelope('https://k@x/42')),
      SERVER_DSN,
      fetchImpl,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(res.headers.get('x-sentry-rate-limits')).toBe(
      '60:error:organization',
    );
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('is a 502 when the upstream is unreachable', async () => {
    const fetchImpl = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    const res = await forwardSentryEnvelope(
      browserRequest(envelope('https://k@x/42')),
      SERVER_DSN,
      fetchImpl,
    );
    expect(res.status).toBe(502);
  });
  it('rejects bodies over 1 MiB, declared or streamed', async () => {
    const { calls, fetchImpl } = recordingFetch();
    const big = `${envelope('https://k@x/42')}\n${'x'.repeat(1024 * 1024)}`;

    const declared = await forwardSentryEnvelope(
      browserRequest(big),
      SERVER_DSN,
      fetchImpl,
    );
    const streamed = await forwardSentryEnvelope(
      new Request('https://app.example.org/sentry-tunnel', {
        method: 'POST',
        body: new Blob([big]).stream(),
        duplex: 'half',
      } as RequestInit),
      SERVER_DSN,
      fetchImpl,
    );

    expect(declared.status).toBe(413);
    expect(streamed.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it('never follows an upstream redirect', async () => {
    const { calls, fetchImpl } = recordingFetch(
      new Response(null, {
        status: 307,
        headers: { location: 'https://elsewhere.example.com/' },
      }),
    );
    const res = await forwardSentryEnvelope(
      browserRequest(envelope('https://k@x/42')),
      SERVER_DSN,
      fetchImpl,
    );
    expect(calls[0]?.init.redirect).toBe('manual');
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
    expect(res.status).toBe(502);
  });
});
