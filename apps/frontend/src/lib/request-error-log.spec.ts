import { describe, expect, it } from 'bun:test';
import { DataError } from '@repo/data';
import {
  buildErrorChain,
  buildRequestErrorLogFields,
  formatErrorChain,
  formatRequestErrorMessage,
  isBenignClientAbortError,
  isBenignRequestError,
  isClientDisconnectError,
  isNextControlFlowError,
  sanitizeRequestPath,
} from './request-error-log';

describe('isBenignClientAbortError', () => {
  it('matches the destination-stream-closed-early message', () => {
    expect(
      isBenignClientAbortError(
        new Error('The destination stream closed early.'),
      ),
    ).toBe(true);
  });

  it('matches AbortError and ResponseAborted by name', () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    expect(isBenignClientAbortError(abort)).toBe(true);

    const responseAborted = new Error('response aborted');
    responseAborted.name = 'ResponseAborted';
    expect(isBenignClientAbortError(responseAborted)).toBe(true);
  });

  it('does not match genuine application errors', () => {
    expect(isBenignClientAbortError(new Error('boom'))).toBe(false);
    expect(isBenignClientAbortError('string')).toBe(false);
    expect(isBenignClientAbortError(null)).toBe(false);
  });
});

describe('isNextControlFlowError', () => {
  it('matches Next redirect / notFound digests', () => {
    expect(
      isNextControlFlowError(
        Object.assign(new Error('redirect'), {
          digest: 'NEXT_REDIRECT;replace;/login;307;',
        }),
      ),
    ).toBe(true);
    expect(
      isNextControlFlowError(
        Object.assign(new Error('not found'), { digest: 'NEXT_NOT_FOUND' }),
      ),
    ).toBe(true);
  });

  it('does not match hashed application digests', () => {
    expect(
      isNextControlFlowError(
        Object.assign(new Error('boom'), { digest: '366472912' }),
      ),
    ).toBe(false);
  });
});

describe('isBenignRequestError', () => {
  it('skips Next redirect digests (successful login redirect)', () => {
    expect(
      isBenignRequestError(
        Object.assign(new Error('redirect'), {
          digest: 'NEXT_REDIRECT;replace;/login;307;',
        }),
      ),
    ).toBe(true);
  });

  it('does not skip UNAUTHENTICATED DataErrors (redirect failed)', () => {
    expect(
      isBenignRequestError(
        new DataError('Unauthorized', { code: 'UNAUTHENTICATED' }),
      ),
    ).toBe(false);
  });

  it('does not skip other DataErrors', () => {
    expect(
      isBenignRequestError(new DataError('nope', { code: 'INTERNAL_ERROR' })),
    ).toBe(false);
  });
});

describe('sanitizeRequestPath', () => {
  it('returns the path unchanged when there is no query string', () => {
    expect(sanitizeRequestPath('/de/admin/orgs')).toBe('/de/admin/orgs');
  });

  it('strips the query string so tokens and codes never reach Loki', () => {
    expect(sanitizeRequestPath('/de/invite?token=secret&code=abc')).toBe(
      '/de/invite',
    );
  });
});

describe('buildRequestErrorLogFields', () => {
  it('builds a Loki-safe payload with sanitized path and route context', () => {
    const error = new Error('boom');
    const fields = buildRequestErrorLogFields(
      error,
      { method: 'GET', path: '/de/shifts?token=x' },
      {
        routerKind: 'App Router',
        routePath: '/[locale]/(public)/shifts/[shiftId]',
        routeType: 'render',
      },
    );

    expect(fields).toEqual({
      err: error,
      errorChain: [{ name: 'Error', message: 'boom' }],
      rootCause: 'Error: boom',
      method: 'GET',
      path: '/de/shifts',
      routePath: '/[locale]/(public)/shifts/[shiftId]',
      routeType: 'render',
      routerKind: 'App Router',
    });
  });
});

describe('buildErrorChain', () => {
  it('flattens DataError -> fetch failed -> AggregateError into one chain', () => {
    const connect = Object.assign(new Error('connect ETIMEDOUT'), {
      code: 'ETIMEDOUT',
    });
    const aggregate = Object.assign(new AggregateError([connect], ''), {
      code: 'ETIMEDOUT',
    });
    const fetchFailed = new TypeError('fetch failed', { cause: aggregate });
    const error = new DataError('An unexpected error occurred', {
      cause: fetchFailed,
    });

    const chain = buildErrorChain(error);

    expect(chain.map((c) => c.name)).toEqual([
      'DataError',
      'TypeError',
      'AggregateError',
      'Error',
    ]);
    expect(formatErrorChain(chain)).toBe(
      'DataError: An unexpected error occurred <- TypeError: fetch failed <- AggregateError [ETIMEDOUT] <- Error: connect ETIMEDOUT [ETIMEDOUT]',
    );
  });

  it('survives cyclic causes', () => {
    const a = new Error('a');
    const b = new Error('b', { cause: a });
    (a as { cause?: unknown }).cause = b;
    expect(buildErrorChain(a)).toHaveLength(2);
  });
});

describe('isClientDisconnectError', () => {
  const incomingAbort = () =>
    Object.assign(new Error('aborted'), {
      code: 'ECONNRESET',
      stack:
        'Error: aborted\n    at abortIncoming (node:internal/http/server:942:17)\n    at socketOnClose (node:internal/http/server:935:3)',
    });

  it('matches Node incoming-request aborts', () => {
    expect(isClientDisconnectError(incomingAbort())).toBe(true);
  });

  it('does not match outgoing ECONNRESET (e.g. backend fetch)', () => {
    expect(
      isClientDisconnectError(
        Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }),
      ),
    ).toBe(false);
    expect(
      isClientDisconnectError(
        Object.assign(new Error('aborted'), {
          code: 'ECONNRESET',
          stack:
            'Error: aborted\n    at TLSSocket.onSocketClose (node:_http_client:1)',
        }),
      ),
    ).toBe(false);
  });

  it('does not match other errors', () => {
    expect(isClientDisconnectError(new Error('aborted'))).toBe(false);
    expect(isClientDisconnectError(null)).toBe(false);
  });
});

describe('formatRequestErrorMessage', () => {
  it('summarises method, route pattern, route type and root cause', () => {
    const error = new Error('fetch failed', {
      cause: Object.assign(new Error('connect ETIMEDOUT'), {
        code: 'ETIMEDOUT',
      }),
    });
    const fields = buildRequestErrorLogFields(
      error,
      { path: '/admin/org-123/shifts?token=secret', method: 'GET' },
      {
        routerKind: 'App Router',
        routePath: '/admin/[orgUId]/shifts',
        routeType: 'render',
      },
    );
    const message = formatRequestErrorMessage(fields);
    expect(message).toBe(
      'Request Error: GET /admin/[orgUId]/shifts (render) -> Error: connect ETIMEDOUT [ETIMEDOUT]',
    );
    expect(message).not.toContain('org-123');
    expect(message).not.toContain('secret');
  });

  it('omits missing parts and keeps the stable prefix', () => {
    expect(
      formatRequestErrorMessage({
        method: 'POST',
        routePath: '',
        routeType: '',
        rootCause: '',
      }),
    ).toBe('Request Error: POST');
  });

  it('truncates very long root causes', () => {
    const message = formatRequestErrorMessage({
      method: 'GET',
      routePath: '/x',
      routeType: 'route',
      rootCause: 'a'.repeat(500),
    });
    expect(message.length).toBeLessThan(260);
    expect(message.endsWith('a…')).toBe(true);
  });
});
