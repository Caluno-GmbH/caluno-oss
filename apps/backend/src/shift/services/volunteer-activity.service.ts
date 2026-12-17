import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../database/database.module';
import { DATABASE_CONNECTION } from '../../database/database-connection';
import { BadRequestGraphQLError } from '../../graphql/errors';
import { OrganizationUnitDataService } from '../../organization/organization-unit-data.service';
import { ShiftInviteStatus } from '../enums';
import type { VolunteerShiftActivity } from '../models/volunteer-shift-activity.model';

export const VOLUNTEER_ACTIVITY_STATUSES = [
  ShiftInviteStatus.JOINED,
  ShiftInviteStatus.VOLUNTEER_CANCELLED,
] as const;

const MAX_RANGE_DAYS = 800;

@Injectable()
export class VolunteerActivityService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly organizationUnitDataService: OrganizationUnitDataService,
  ) {}

  /**
   * Occurrences of shifts in `organizationUnitId` (and its sub-units) that
   * the volunteer joined or cancelled, starting inside the range.
   */
  async findForVolunteer(
    organizationUnitId: string,
    volunteerId: string,
    startsAfter: Date,
    endsBefore: Date,
  ): Promise<VolunteerShiftActivity[]> {
    const rangeDays =
      (endsBefore.getTime() - startsAfter.getTime()) / 86_400_000;
    if (rangeDays <= 0 || rangeDays > MAX_RANGE_DAYS) {
      throw new BadRequestGraphQLError(
        `The range must be positive and at most ${MAX_RANGE_DAYS} days`,
      );
    }

    const unitIds =
      await this.organizationUnitDataService.listInclusiveDescendantUnitIds(
        organizationUnitId,
      );

    const instances = await this.db.query.shiftInstances.findMany({
      where: {
        isCancelled: false,
        actualStartsAt: { gte: startsAfter, lt: endsBefore },
        master: { isDeleted: false, organizationUnitId: { in: unitIds } },
        invites: {
          userId: volunteerId,
          status: { in: [...VOLUNTEER_ACTIVITY_STATUSES] },
        },
      },
      with: {
        master: { columns: { title: true, location: true } },
        invites: {
          where: { userId: volunteerId },
          columns: { status: true },
        },
      },
      orderBy: { actualStartsAt: 'asc' },
    });
    if (instances.length === 0) return [];

    const timeEntries = await this.db.query.timeEntries.findMany({
      where: {
        volunteerId,
        organizationUnitId: { in: unitIds },
        shiftInstanceId: { in: instances.map((instance) => instance.id) },
      },
      columns: { shiftInstanceId: true },
    });
    const checkedInIds = new Set(
      timeEntries.map((entry) => entry.shiftInstanceId),
    );

    return instances.flatMap((instance) => {
      const status = instance.invites[0]?.status;
      if (!status) return [];
      return {
        shiftInstanceId: instance.id,
        title: instance.overrideTitle ?? instance.master.title,
        location: instance.overrideLocation ?? instance.master.location,
        startsAt: instance.actualStartsAt,
        endsAt: instance.actualEndsAt,
        inviteStatus: status,
        checkedIn: checkedInIds.has(instance.id),
      };
    });
  }
}
