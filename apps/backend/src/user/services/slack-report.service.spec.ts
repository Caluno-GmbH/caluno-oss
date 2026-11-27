import { afterEach, describe, expect, it, mock } from 'bun:test';
import { and, eq, ilike, isNotNull, lte, not, or } from 'drizzle-orm';
import * as schema from '../../database/schema';
import {
  buildVerifiedUserSlackMessage,
  CALUNO_BARE_INTERNAL_EMAIL_LIKE,
  CALUNO_INTERNAL_EMAIL_LIKE,
  CALUNO_ORG_EMAIL_LIKE,
  SLACK_REPORTING_WEBHOOK_URL_ENV,
  SlackReportService,
} from './slack-report.service';

describe('buildVerifiedUserSlackMessage', () => {
  it('formats the approved Slack text', () => {
    expect(buildVerifiedUserSlackMessage(42, 130)).toBe(
      'Verified user accounts: 42\nVolunteered hours: 130',
    );
  });
});

describe('SlackReportService', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function build(options: {
    count?: number;
    hours?: number;
    webhookUrl?: string | undefined;
  }) {
    let capturedWhere: unknown;
    let capturedHoursWhere: unknown;

    const db = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: async (whereClause: unknown) => {
              capturedHoursWhere = whereClause;
              return [{ hours: options.hours ?? 0 }];
            },
          }),
          where: async (whereClause: unknown) => {
            capturedWhere = whereClause;
            return [{ total: options.count ?? 0 }];
          },
        }),
      }),
    };

    const configService = {
      get: (key: string) =>
        key === SLACK_REPORTING_WEBHOOK_URL_ENV
          ? options.webhookUrl
          : undefined,
    };

    const service = new SlackReportService(db as never, configService as never);

    return {
      service,
      getCapturedWhere: () => capturedWhere,
      getCapturedHoursWhere: () => capturedHoursWhere,
    };
  }

  it('counts only verified users outside *@caluno.org, *@*.internal, and *@internal', async () => {
    const { service, getCapturedWhere, getCapturedHoursWhere } = build({
      count: 7,
      hours: 5,
      webhookUrl: undefined,
    });

    const summary = await service.runTick();

    expect(summary).toEqual({
      verified_user_count: 7,
      volunteered_hours: 5,
      slack_sent: false,
    });
    const externalEmail = and(
      not(ilike(schema.users.email, CALUNO_ORG_EMAIL_LIKE)),
      not(
        or(
          ilike(schema.users.email, CALUNO_INTERNAL_EMAIL_LIKE),
          ilike(schema.users.email, CALUNO_BARE_INTERNAL_EMAIL_LIKE),
        ),
      ),
    );
    expect(getCapturedWhere()).toEqual(
      and(eq(schema.users.emailVerified, true), externalEmail),
    );
    expect(getCapturedHoursWhere()).toEqual(
      and(
        isNotNull(schema.timeEntries.endedAt),
        lte(schema.timeEntries.endedAt, expect.any(Date)),
        externalEmail,
      ),
    );
  });

  it('skips the Slack post when the webhook env is unset', async () => {
    const fetchImpl = mock(async () => new Response('ok'));
    globalThis.fetch = fetchImpl as never;

    const { service } = build({ count: 3, webhookUrl: undefined });
    const summary = await service.runTick();

    expect(summary.slack_sent).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('skips the Slack post when the webhook env is blank', async () => {
    const fetchImpl = mock(async () => new Response('ok'));
    globalThis.fetch = fetchImpl as never;

    const { service } = build({ count: 3, webhookUrl: '   ' });
    const summary = await service.runTick();

    expect(summary.slack_sent).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts the count to Slack when the webhook env is set', async () => {
    const fetchImpl = mock(async () => new Response('ok', { status: 200 }));
    globalThis.fetch = fetchImpl as never;

    const { service } = build({
      count: 12,
      hours: 34,
      webhookUrl: 'https://hooks.slack.com/services/T/B/X',
    });
    const summary = await service.runTick();

    expect(summary).toEqual({
      verified_user_count: 12,
      volunteered_hours: 34,
      slack_sent: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [
      string,
      RequestInit | undefined,
    ];
    expect(url).toBe('https://hooks.slack.com/services/T/B/X');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init?.body))).toEqual({
      text: 'Verified user accounts: 12\nVolunteered hours: 34',
    });
  });

  it('throws when Slack responds non-OK so the locked tick logs failure', async () => {
    globalThis.fetch = mock(
      async () => new Response('nope', { status: 500 }),
    ) as never;

    const { service } = build({
      count: 1,
      webhookUrl: 'https://hooks.slack.com/services/T/B/X',
    });

    await expect(service.runTick()).rejects.toThrow(
      /Slack webhook responded 500/,
    );
  });
});
