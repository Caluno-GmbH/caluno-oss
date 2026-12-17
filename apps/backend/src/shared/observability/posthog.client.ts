import { PostHog } from 'posthog-node';

const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

export function createPostHogClient(
  env: NodeJS.Dict<string> = process.env,
): PostHog | null {
  const apiKey = env.POSTHOG_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new PostHog(apiKey, {
    host: env.POSTHOG_HOST || DEFAULT_POSTHOG_HOST,
  });
}
