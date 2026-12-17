import { PostHog } from 'posthog-node';
import { createPostHogClient } from './posthog.client';

/**
 * Real SDK, no module mock: `jest.mock('posthog-node')` is process-wide under
 * `bun test` and replaced the SDK in posthog.event-properties.spec.ts too.
 * Constructing a client sends nothing; afterEach shuts it down.
 */
describe('createPostHogClient', () => {
  let client: PostHog | null = null;

  afterEach(async () => {
    await client?.shutdown();
    client = null;
  });

  it('does not construct a PostHog client when the API key is unset', () => {
    expect(createPostHogClient({})).toBeNull();
  });

  it('does not construct a PostHog client when the API key is empty', () => {
    expect(createPostHogClient({ POSTHOG_API_KEY: '' })).toBeNull();
  });

  it('constructs a client with the EU host by default', () => {
    client = createPostHogClient({ POSTHOG_API_KEY: 'phc_test' });
    expect(client).toBeInstanceOf(PostHog);
    expect(client?.apiKey).toBe('phc_test');
    expect(client?.host).toBe('https://eu.i.posthog.com');
  });

  it('uses POSTHOG_HOST when set', () => {
    client = createPostHogClient({
      POSTHOG_API_KEY: 'phc_test',
      POSTHOG_HOST: 'https://us.i.posthog.com',
    });
    expect(client?.host).toBe('https://us.i.posthog.com');
  });
});
