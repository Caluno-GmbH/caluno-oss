import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MembershipModule } from '../membership/membership.module';
import { NotificationModule } from '../notification/notification.module';
import { OrganizationModule } from '../organization/organization.module';
import { OrganizationUnitDataModule } from '../organization/organization-unit-data.module';
import { RequirementProfileModule } from '../requirement-profile/requirement-profile.module';
import { ShiftModule } from '../shift/shift.module';
import { UserModule } from '../user/user.module';
import { TimeEntryMapper } from './mappers/time-entry.mapper';
import {
  TimeEntryFieldResolver,
  TimeTrackingMutationResolver,
  TimeTrackingQueryResolver,
} from './resolvers';
import { TimeEntryLoader } from './resolvers/time-entry.loader';
import { PlannedAttendanceAutoService } from './services/planned-attendance-auto.service';
import { PlannedAttendanceAutoSchedulerService } from './services/planned-attendance-auto-scheduler.service';
import { TimeEntryAutoCloseSchedulerService } from './services/time-entry-auto-close-scheduler.service';
import { TimeEntryAutoCloseSweepService } from './services/time-entry-auto-close-sweep.service';
import { TimeEntryAutoClosedNotifier } from './services/time-entry-auto-closed-notifier.service';
import { TimeTrackingService } from './time-tracking.service';

@Module({
  imports: [
    DatabaseModule,
    MembershipModule,
    NotificationModule,
    OrganizationModule,
    OrganizationUnitDataModule,
    RequirementProfileModule,
    ShiftModule,
    UserModule,
  ],
  providers: [
    TimeTrackingService,
    TimeEntryMapper,
    TimeEntryFieldResolver,
    TimeEntryLoader,
    TimeEntryAutoClosedNotifier,
    TimeEntryAutoCloseSweepService,
    TimeEntryAutoCloseSchedulerService,
    PlannedAttendanceAutoService,
    PlannedAttendanceAutoSchedulerService,
    TimeTrackingMutationResolver,
    TimeTrackingQueryResolver,
  ],
  exports: [TimeTrackingService, TimeEntryMapper, TimeEntryAutoClosedNotifier],
})
export class TimeTrackingModule {}
