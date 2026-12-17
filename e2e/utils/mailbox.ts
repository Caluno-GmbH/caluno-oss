import { request } from '@playwright/test';

// Staging mail goes to a shared Mailpit sink with a REST API behind basic auth.
// MAILBOX_PASSWORD is required (CI secret locally via env); no committed default.
const MAILBOX_URL =
  process.env.MAILBOX_URL ?? 'https://staging.mailbox.caluno.org';
const MAILBOX_USER = process.env.MAILBOX_USER ?? 'mailpit';

function authHeader(): string {
  const password = process.env.MAILBOX_PASSWORD;
  if (!password) {
    throw new Error(
      'MAILBOX_PASSWORD is not set. It is required to read verification emails from the staging mailbox.',
    );
  }
  return `Basic ${Buffer.from(`${MAILBOX_USER}:${password}`).toString('base64')}`;
}

// biome-ignore lint/complexity/noStaticOnlyClass: namespacing mailbox helpers under a class for a cleaner import surface
export class Mailbox {
  // Unique recipient per run; Mailpit accepts any domain.
  static uniqueAddress(prefix = 'caluno-e2e'): string {
    const unique = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    return `${prefix}-${unique}@example.com`;
  }

  // Polls Mailpit for the verification email to `address` and returns its
  // 6-digit code.
  static async getVerificationCode(
    address: string,
    timeoutMs = 60_000,
  ): Promise<string> {
    const api = await request.newContext({
      baseURL: MAILBOX_URL,
      extraHTTPHeaders: { Authorization: authHeader() },
      // Don't inherit the suite's storageState (may not exist yet in beforeAll).
      storageState: undefined,
    });
    try {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const search = await api.get('/api/v1/search', {
          params: { query: `to:${address}` },
        });
        if (!search.ok()) {
          throw new Error(
            `Mailbox search failed: HTTP ${search.status()} from ${MAILBOX_URL} (check MAILBOX_USER/MAILBOX_PASSWORD)`,
          );
        }
        const { messages } = await search.json();
        if (messages?.length) {
          const message = await api.get(`/api/v1/message/${messages[0].ID}`);
          const { Text, HTML } = await message.json();
          const code = `${Text ?? ''}\n${HTML ?? ''}`.match(/\b(\d{6})\b/);
          if (code) return code[1];
        }
        await new Promise((resolve) => setTimeout(resolve, 2_000));
      }
      throw new Error(
        `No verification email for ${address} in the mailbox within ${timeoutMs}ms`,
      );
    } finally {
      await api.dispose();
    }
  }
}
