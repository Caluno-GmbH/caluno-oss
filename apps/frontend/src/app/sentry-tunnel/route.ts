import { forwardSentryEnvelope } from '@repo/observability';

export async function POST(request: Request) {
  return forwardSentryEnvelope(
    request,
    process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  );
}
