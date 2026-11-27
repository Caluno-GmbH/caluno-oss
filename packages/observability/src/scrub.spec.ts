import { describe, expect, it } from 'bun:test';
import type { ErrorEvent, TransactionEvent } from '@sentry/core';
import { redactText, redactUrls, scrubEvent } from './scrub';

describe('scrubEvent', () => {
  it('filters sensitive request headers and drops cookies', () => {
    const event = {
      request: {
        headers: {
          Authorization: 'Bearer secret',
          Cookie: 'session=abc',
          'Content-Type': 'application/json',
        },
        cookies: { session: 'abc' },
      },
    } as unknown as ErrorEvent;
    const result = scrubEvent(event);
    expect(result.request?.headers?.Authorization).toBe('[Filtered]');
    expect(result.request?.headers?.Cookie).toBe('[Filtered]');
    expect(result.request?.headers?.['Content-Type']).toBe('application/json');
    expect(result.request?.cookies).toBeUndefined();
  });
  it('strips user down to the id', () => {
    const event = {
      user: {
        id: 'u1',
        email: 'a@b.c',
        ip_address: '1.2.3.4',
        username: 'anna',
      },
    } as unknown as ErrorEvent;
    expect(scrubEvent(event).user).toEqual({ id: 'u1' });
  });
  it('scrubs transaction events the same way', () => {
    const event = {
      type: 'transaction',
      transaction: 'POST /graphql',
      request: {
        headers: {
          authorization: 'Bearer secret',
          'content-type': 'application/json',
        },
        cookies: { session: 'abc' },
      },
      user: { id: 'u1', email: 'a@b.c' },
    } as unknown as TransactionEvent;
    const result = scrubEvent(event);
    expect(result.request?.headers?.authorization).toBe('[Filtered]');
    expect(result.request?.headers?.['content-type']).toBe('application/json');
    expect(result.request?.cookies).toBeUndefined();
    expect(result.user).toBeUndefined();
  });
  it('keeps only the id on error events', () => {
    const event = {
      user: { id: 'u1', email: 'a@b.c', username: 'anna' },
    } as unknown as ErrorEvent;
    expect(scrubEvent(event).user).toEqual({ id: 'u1' });
  });
  it('drops query strings from the request and breadcrumb urls', () => {
    const event = {
      request: {
        url: 'https://app.example.org/reset-password?token=secret#top',
        query_string: 'token=secret',
      },
      breadcrumbs: [
        {
          category: 'navigation',
          data: { from: '/verify-email?token=a', to: '/de/admin' },
        },
        {
          category: 'fetch',
          data: {
            url: 'https://api.example.org/graphql?email=a@b.c',
            status_code: 500,
          },
        },
        { category: 'console', message: 'no data' },
      ],
    } as unknown as ErrorEvent;
    const result = scrubEvent(event);
    expect(result.request?.url).toBe('https://app.example.org/reset-password');
    expect(result.request?.query_string).toBeUndefined();
    expect(result.breadcrumbs?.[0]?.data).toEqual({
      from: '/verify-email',
      to: '/de/admin',
    });
    expect(result.breadcrumbs?.[1]?.data).toEqual({
      url: 'https://api.example.org/graphql',
      status_code: 500,
    });
  });
  it('filters the referer header', () => {
    const event = {
      request: { headers: { Referer: 'https://app.example.org/f/abc' } },
    } as unknown as ErrorEvent;
    expect(scrubEvent(event).request?.headers?.Referer).toBe('[Filtered]');
  });
});

describe('redactUrls', () => {
  it('drops query strings and fragments from urls and paths in text', () => {
    expect(
      redactUrls('GET https://x.org/a/b?token=1&e=a@b.c failed (see /c#frag)'),
    ).toBe('GET https://x.org/a/b failed (see /c)');
  });
  it('replaces share-link tokens in paths', () => {
    expect(redactUrls('/de/orgs/acme/forms/abc123/thanks')).toBe(
      '/de/orgs/acme/forms/[token]/thanks',
    );
    expect(redactUrls('https://app.example.org/f/abc123?x=1')).toBe(
      'https://app.example.org/f/[token]',
    );
  });
  it('leaves SQL placeholders and plain text alone', () => {
    expect(redactUrls('select * from users where id = ? and x = ?')).toBe(
      'select * from users where id = ? and x = ?',
    );
    expect(redactUrls('Is this right?')).toBe('Is this right?');
  });
  it('replaces emails and IPv4 addresses for the no-Relay path', () => {
    expect(redactText('failed for anna@example.org from 203.0.113.7')).toBe(
      'failed for [email] from [ip]',
    );
  });
});

describe('scrubEvent layered defence', () => {
  it('filters forwarded IP headers and drops request env/sdk client ip', () => {
    const event = {
      request: {
        headers: {
          'X-Forwarded-For': '203.0.113.7',
          'X-Sentry-Forwarded-For': '198.51.100.9',
          'CF-Connecting-IP': '203.0.113.8',
          'X-Real-IP': '203.0.113.9',
        },
        env: { REMOTE_ADDR: '203.0.113.10' },
      },
      sdk: { name: 'sentry.javascript.nextjs', client_ip: '203.0.113.11' },
    } as unknown as ErrorEvent;
    const result = scrubEvent(event);
    for (const value of Object.values(result.request?.headers ?? {})) {
      expect(value).toBe('[Filtered]');
    }
    expect(result.request?.env).toBeUndefined();
    expect(
      (result.sdk as { client_ip?: unknown } | undefined)?.client_ip,
    ).toBeUndefined();
  });

  it('redacts URLs and raw ids in extra, contexts, tags and nested span data', () => {
    const event = {
      extra: {
        volunteerId: 'vol-123',
        actorUserId: 'user-456',
        path: '/orgs/acme/forms/SHARETOKEN/thanks?token=SECRET',
        nested: { userId: 'u-1', note: 'see /f/SHARETOKEN' },
      },
      contexts: {
        trace: { data: { userId: 'u-1', url: '/c?token=SECRET' } },
      },
      tags: { userId: 'u-1', route: '/f/SHARETOKEN' },
      spans: [
        {
          description: 'GET /f/SHARETOKEN?token=SECRET',
          data: {
            userId: 'u-1',
            http: { url: '/orgs/acme/forms/SHARETOKEN?token=SECRET' },
          },
          tags: { userId: 'u-1' },
        },
      ],
    } as unknown as TransactionEvent;
    const result = scrubEvent(event);
    expect(result.extra).toEqual({
      volunteerId: '[Filtered]',
      actorUserId: '[Filtered]',
      path: '/orgs/acme/forms/[token]/thanks',
      nested: { userId: '[Filtered]', note: 'see /f/[token]' },
    });
    expect(result.contexts?.trace?.data).toEqual({
      userId: '[Filtered]',
      url: '/c',
    });
    expect(result.tags).toEqual({
      userId: '[Filtered]',
      route: '/f/[token]',
    });
    expect(result.spans?.[0]?.description).toBe('GET /f/[token]');
    expect(result.spans?.[0]?.data as unknown).toEqual({
      userId: '[Filtered]',
      http: { url: '/orgs/acme/forms/[token]' },
    });
    expect((result.spans?.[0] as { tags?: unknown } | undefined)?.tags).toEqual(
      { userId: '[Filtered]' },
    );
  });
});
