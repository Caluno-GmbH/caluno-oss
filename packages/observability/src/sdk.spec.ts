import { describe, expect, it } from 'bun:test';
import {
  addBreadcrumb,
  Client,
  type ClientOptions,
  captureException,
  createTransport,
  type Event,
  flush,
  initAndBind,
  resolvedSyncPromise,
  setUser,
  startSpan,
} from '@sentry/core';
import { buildBaseOptions } from './options';

class TestClient extends Client<ClientOptions> {
  constructor(options: ClientOptions) {
    super(options);
  }
  eventFromException(exception: unknown) {
    return resolvedSyncPromise<Event>({
      exception: {
        values: [{ type: 'Error', value: (exception as Error).message }],
      },
    });
  }
  eventFromMessage(message: string) {
    return resolvedSyncPromise<Event>({ message });
  }
}

async function captureEnvelopes(run: () => void): Promise<string[]> {
  const sent: string[] = [];
  initAndBind(TestClient, {
    ...buildBaseOptions({
      dsn: 'https://key@relay.example.org/42',
      environment: 'development',
    }),
    integrations: [],
    stackParser: () => [],
    transport: (options) =>
      createTransport(options, async (request) => {
        sent.push(
          typeof request.body === 'string'
            ? request.body
            : new TextDecoder().decode(request.body),
        );
        return { statusCode: 200 };
      }),
  });
  run();
  await flush(2000);
  return sent;
}

describe('SDK envelopes built from buildBaseOptions', () => {
  it('carry no tokens, emails or share tokens in events, transactions or headers', async () => {
    const sent = await captureEnvelopes(() => {
      setUser({ id: 'user-1', email: 'anna@example.org' });
      addBreadcrumb({
        category: 'navigation',
        data: { from: '/de/verify-email?token=SECRET', to: '/de/admin' },
      });
      startSpan(
        {
          name: 'GET /de/reset-password?token=SECRET',
          attributes: { 'sentry.source': 'custom' },
        },
        () => {
          startSpan(
            {
              name: 'GET https://api.example.org/orgs/o1/forms/SHARETOKEN',
              op: 'http.client',
              attributes: {
                'url.full':
                  'https://api.example.org/f/SHARETOKEN?email=anna@example.org',
              },
            },
            () => {},
          );
          captureException(new Error('failed at /f/SHARETOKEN?token=SECRET'));
        },
      );
    });

    const types = sent.map(
      (envelope) => JSON.parse(envelope.split('\n')[1] ?? '{}').type,
    );
    expect(types).toContain('transaction');
    expect(types).toContain('event');
    for (const envelope of sent) {
      expect(envelope).not.toContain('SECRET');
      expect(envelope).not.toContain('SHARETOKEN');
      expect(envelope).not.toContain('anna@example.org');
    }
    const transaction =
      sent.find((e) => e.includes('"type":"transaction"')) ?? '';
    expect(
      JSON.parse(transaction.split('\n')[0] ?? '{}').trace.transaction,
    ).toBe('GET /de/reset-password');
    const transactionEvent = JSON.parse(transaction.split('\n')[2] ?? '{}');
    expect(transactionEvent.user).toBeUndefined();

    const error = sent.find((e) => e.includes('"type":"event"')) ?? '';
    const errorEvent = JSON.parse(error.split('\n')[2] ?? '{}');
    expect(errorEvent.user).toEqual({ id: 'user-1' });
  });
});
