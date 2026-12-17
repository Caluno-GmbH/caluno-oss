import { PostHog } from 'posthog-node';
import { POSTHOG_EVENT, POSTHOG_SURFACE } from './posthog.events';
import { createDailyDistinctId, PostHogService } from './posthog.service';

/**
 * Real SDK, no mocks: guards that events captured through PostHogService carry
 * no request-derived data ($ip, user agent, URL, session id). These appear when
 * PostHogInterceptor is registered, which is why it must not be. `beforeSend`
 * records the final event and drops it, so nothing is sent.
 */
describe('PostHogService event properties (real SDK)', () => {
  type SentEvent = {
    distinctId?: string;
    properties?: Record<string, unknown>;
  };
  let sent: SentEvent[];
  let client: PostHog;

  beforeEach(() => {
    sent = [];
    client = new PostHog('phc_test', {
      host: 'http://127.0.0.1:1',
      beforeSend: (message: SentEvent) => {
        sent.push(message);
        return null;
      },
    });
  });

  afterEach(async () => {
    await client.shutdown();
  });

  it('sends the HMAC distinct id and no request-derived properties', async () => {
    const service = new PostHogService(
      client,
      { ensureCurrent: jest.fn().mockResolvedValue('test-secret') } as never,
      { resolve: jest.fn().mockResolvedValue({}) } as never,
    );
    service.capture({
      event: POSTHOG_EVENT.USER_LOG_IN,
      userId: 'volunteer-1',
      properties: { surface: POSTHOG_SURFACE.AUTH },
    });
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
    }
    await client.flush();

    expect(sent).toHaveLength(1);
    expect(sent[0].distinctId).toBe(
      createDailyDistinctId('volunteer-1', 'test-secret'),
    );
    const keys = Object.keys(sent[0].properties ?? {});
    for (const forbidden of [
      '$ip',
      '$user_agent',
      '$current_url',
      '$request_path',
      '$request_method',
      '$session_id',
    ]) {
      expect(keys).not.toContain(forbidden);
    }
  });
});
