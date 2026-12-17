import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AdvisoryLockService } from '../../database/advisory-lock.service';
import { ADVISORY_LOCK_KEYS } from '../../database/advisory-lock-keys';
import {
  BERLIN_CRON_OPTIONS,
  HOURLY_BERLIN_CRON,
  runLockedSchedulerTick,
} from '../../shared/run-locked-scheduler-tick';
import { ShiftSeatOfferService } from './shift-seat-offer.service';

@Injectable()
export class ShiftSeatOfferSchedulerService {
  private readonly logger = new Logger(ShiftSeatOfferSchedulerService.name);

  constructor(
    private readonly seatOfferService: ShiftSeatOfferService,
    private readonly advisoryLock: AdvisoryLockService,
  ) {}

  @Cron(HOURLY_BERLIN_CRON, BERLIN_CRON_OPTIONS)
  async handleTick(): Promise<void> {
    await runLockedSchedulerTick({
      logger: this.logger,
      advisoryLock: this.advisoryLock,
      lockKey: ADVISORY_LOCK_KEYS.shiftSeatOfferExpiryTick,
      event: 'shift_seat_offer_expiry_tick',
      run: () => this.seatOfferService.expireDueOffers(),
    });
  }
}
