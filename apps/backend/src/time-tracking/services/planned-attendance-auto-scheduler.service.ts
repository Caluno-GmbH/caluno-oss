import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AdvisoryLockService } from '../../database/advisory-lock.service';
import { ADVISORY_LOCK_KEYS } from '../../database/advisory-lock-keys';
import {
  BERLIN_CRON_OPTIONS,
  HOURLY_BERLIN_CRON,
  runLockedSchedulerTick,
} from '../../shared/run-locked-scheduler-tick';
import { PlannedAttendanceAutoService } from './planned-attendance-auto.service';

/**
 * Thin hourly trigger for PlannedAttendanceAutoService, under an advisory lock
 * so only one backend instance records planned attendance.
 */
@Injectable()
export class PlannedAttendanceAutoSchedulerService {
  private readonly logger = new Logger(
    PlannedAttendanceAutoSchedulerService.name,
  );

  constructor(
    private readonly service: PlannedAttendanceAutoService,
    private readonly advisoryLock: AdvisoryLockService,
  ) {}

  @Cron(HOURLY_BERLIN_CRON, BERLIN_CRON_OPTIONS)
  async handleTick(): Promise<void> {
    await runLockedSchedulerTick({
      logger: this.logger,
      advisoryLock: this.advisoryLock,
      lockKey: ADVISORY_LOCK_KEYS.plannedAttendanceAutoTick,
      event: 'planned_attendance_auto_tick',
      run: () => this.service.runTick(),
    });
  }
}
