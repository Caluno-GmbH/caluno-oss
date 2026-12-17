import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AnyColumn,
  and,
  eq,
  ilike,
  isNotNull,
  lte,
  not,
  or,
  sql,
} from 'drizzle-orm';
import type { Database } from '../../database/database.module';
import { DATABASE_CONNECTION } from '../../database/database-connection';
import * as schema from '../../database/schema';
import { MetricService } from '../../metric/metric.service';
import { METRIC_KEY } from '../../metric/metric-key';
import { ShiftInviteStatus } from '../../shift/enums';

export const SLACK_REPORTING_WEBHOOK_URL_ENV =
  'SLACK_REPORTING_WEBHOOK_URL' as const;

/** Case-insensitive suffix match for fixture / demo accounts. */
export const CALUNO_ORG_EMAIL_LIKE = '%@caluno.org' as const;

/** Case-insensitive suffix match for internal accounts on any `.internal` subdomain. */
export const CALUNO_INTERNAL_EMAIL_LIKE = '%@%.internal' as const;

/** Case-insensitive suffix match for internal accounts on the bare `internal` domain. */
export const CALUNO_BARE_INTERNAL_EMAIL_LIKE = '%@internal' as const;

/** True for emails outside *@caluno.org, *@*.internal, and *@internal. */
function isExternalEmail(email: AnyColumn) {
  return and(
    not(ilike(email, CALUNO_ORG_EMAIL_LIKE)),
    not(
      or(
        ilike(email, CALUNO_INTERNAL_EMAIL_LIKE),
        ilike(email, CALUNO_BARE_INTERNAL_EMAIL_LIKE),
      ),
    ),
  );
}

const WEBHOOK_TIMEOUT_MS = 10_000;

export interface SlackReportSummary {
  verified_user_count: number;
  volunteered_hours: number;
  planned_hours_past: number;
  planned_hours_future: number;
  slack_sent: boolean;
}

export function buildVerifiedUserSlackMessage(
  count: number,
  volunteeredHours: number,
  plannedHoursPast: number,
  plannedHoursFuture: number,
): string {
  return `Verified user accounts: ${count}\nVolunteered hours: ${volunteeredHours}\nPlanned hours past (ended assignments * joined users): ${plannedHoursPast}\nPlanned hours future (upcoming and running assignments * joined users): ${plannedHoursFuture}`;
}

/**
 * Counts email-verified users (excluding *@caluno.org, *@*.internal, and *@internal)
 * and posts the totals to a Slack Incoming Webhook when `SLACK_REPORTING_WEBHOOK_URL` is set.
 */
@Injectable()
export class SlackReportService {
  private readonly logger = new Logger(SlackReportService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
    private readonly configService: ConfigService,
    private readonly metricService: MetricService,
  ) {}

  async runTick(): Promise<SlackReportSummary> {
    const verifiedUserCount =
      await this.countVerifiedUsersExcludingCalunoAccounts();
    const volunteeredHours = await this.sumVolunteeredHours();
    const plannedHours = await this.sumPlannedHours();
    await this.metricService.record({
      [METRIC_KEY.userAccounts]: verifiedUserCount,
      [METRIC_KEY.volunteeredHours]: volunteeredHours,
      [METRIC_KEY.plannedHoursPast]: plannedHours.past,
      [METRIC_KEY.plannedHoursFuture]: plannedHours.future,
    });
    const webhookUrl = this.configService
      .get<string>(SLACK_REPORTING_WEBHOOK_URL_ENV)
      ?.trim();

    if (!webhookUrl) {
      this.logger.log(
        {
          event: 'slack_report.skipped_no_webhook',
          verified_user_count: verifiedUserCount,
          volunteered_hours: volunteeredHours,
          planned_hours_past: plannedHours.past,
          planned_hours_future: plannedHours.future,
        },
        'SLACK_REPORTING_WEBHOOK_URL unset; skipping Slack post',
      );
      return {
        verified_user_count: verifiedUserCount,
        volunteered_hours: volunteeredHours,
        planned_hours_past: plannedHours.past,
        planned_hours_future: plannedHours.future,
        slack_sent: false,
      };
    }

    await this.postSlackMessage(
      webhookUrl,
      buildVerifiedUserSlackMessage(
        verifiedUserCount,
        volunteeredHours,
        plannedHours.past,
        plannedHours.future,
      ),
    );

    return {
      verified_user_count: verifiedUserCount,
      volunteered_hours: volunteeredHours,
      planned_hours_past: plannedHours.past,
      planned_hours_future: plannedHours.future,
      slack_sent: true,
    };
  }

  async countVerifiedUsersExcludingCalunoAccounts(): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.users)
      .where(
        and(
          eq(schema.users.emailVerified, true),
          isExternalEmail(schema.users.email),
        ),
      );

    return Number(row?.total ?? 0);
  }

  /**
   * Sum of closed time entries that ended in the past, rounded to full hours.
   * Excludes entries of *@caluno.org, *@*.internal, and *@internal volunteers.
   */
  async sumVolunteeredHours(): Promise<number> {
    const [row] = await this.db
      .select({
        hours: sql<number>`coalesce(round(sum(extract(epoch from (${schema.timeEntries.endedAt} - ${schema.timeEntries.startedAt})) / 3600.0)), 0)::int`,
      })
      .from(schema.timeEntries)
      .innerJoin(
        schema.users,
        eq(schema.timeEntries.volunteerId, schema.users.id),
      )
      .where(
        and(
          isNotNull(schema.timeEntries.endedAt),
          lte(schema.timeEntries.endedAt, new Date()),
          isExternalEmail(schema.users.email),
        ),
      );

    return Number(row?.hours ?? 0);
  }

  /**
   * Sum over all non-cancelled shift instances of (duration x number of JOINED
   * volunteers), rounded to full hours and split by whether the instance has
   * already ended (`past`) or is upcoming or running (`future`). Excludes
   * *@caluno.org, *@*.internal, and *@internal volunteers.
   */
  async sumPlannedHours(): Promise<{ past: number; future: number }> {
    const now = new Date();
    const instanceHours = sql`extract(epoch from (${schema.shiftInstances.actualEndsAt} - ${schema.shiftInstances.actualStartsAt})) / 3600.0`;
    const [row] = await this.db
      .select({
        past: sql<number>`coalesce(round(sum(${instanceHours}) filter (where ${schema.shiftInstances.actualEndsAt} <= ${now})), 0)::int`,
        future: sql<number>`coalesce(round(sum(${instanceHours}) filter (where ${schema.shiftInstances.actualEndsAt} > ${now})), 0)::int`,
      })
      .from(schema.shiftInstanceInvites)
      .innerJoin(
        schema.shiftInstances,
        eq(schema.shiftInstanceInvites.instanceId, schema.shiftInstances.id),
      )
      .innerJoin(
        schema.users,
        eq(schema.shiftInstanceInvites.userId, schema.users.id),
      )
      .where(
        and(
          eq(schema.shiftInstanceInvites.status, ShiftInviteStatus.JOINED),
          eq(schema.shiftInstances.isCancelled, false),
          isExternalEmail(schema.users.email),
        ),
      );

    return {
      past: Number(row?.past ?? 0),
      future: Number(row?.future ?? 0),
    };
  }

  private async postSlackMessage(url: string, text: string): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(
        `Slack webhook responded ${response.status}${body ? ` — ${body.slice(0, 200)}` : ''}`,
      );
    }
  }
}
