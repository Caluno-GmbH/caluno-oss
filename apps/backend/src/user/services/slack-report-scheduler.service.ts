import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AdvisoryLockService } from '../../database/advisory-lock.service';
import { ADVISORY_LOCK_KEYS } from '../../database/advisory-lock-keys';
import {
  BERLIN_CRON_OPTIONS,
  runLockedSchedulerTick,
} from '../../shared/run-locked-scheduler-tick';
import { SlackReportService } from './slack-report.service';

/** Daily at 09:00 Europe/Berlin. */
export const SLACK_REPORT_CRON = '0 9 * * *' as const;

/**
 * Thin scheduler trigger for the daily verified-user Slack count. Kept
 * separate from SlackReportService so the report stays unit-
 * testable without Nest's scheduler.
 */
@Injectable()
export class SlackReportSchedulerService {
  private readonly logger = new Logger(SlackReportSchedulerService.name);

  constructor(
    private readonly reportService: SlackReportService,
    private readonly advisoryLock: AdvisoryLockService,
  ) {}

  @Cron(SLACK_REPORT_CRON, BERLIN_CRON_OPTIONS)
  async handleTick(): Promise<void> {
    await runLockedSchedulerTick({
      logger: this.logger,
      advisoryLock: this.advisoryLock,
      lockKey: ADVISORY_LOCK_KEYS.slackReportTick,
      event: 'slack_report_tick',
      run: () => this.reportService.runTick(),
    });
  }
}
