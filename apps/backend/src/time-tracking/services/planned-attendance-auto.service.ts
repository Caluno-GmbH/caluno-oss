import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import type { Database } from '../../database/database.module';
import { DATABASE_CONNECTION } from '../../database/database-connection';
import * as schema from '../../database/schema';
import { PlannedAttendanceMode } from '../../organization/enums/planned-attendance-mode.enum';
import { AccountingEvent } from '../../shared/accounting-events';
import { ShiftInviteStatus } from '../../shift/enums';
import { TimeEntryClosureKind, TimeEntrySource } from '../enums';

/** Occurrences handled per tick; the rest wait for the next hourly tick. */
export const PLANNED_ATTENDANCE_BATCH_SIZE = 200;

export interface PlannedAttendanceAutoSummary {
  occurrences: number;
  entries: number;
}

interface DueOccurrence {
  id: string;
  organizationUnitId: string;
  startsAt: Date;
  endsAt: Date;
  reimbursementTypeKey: schema.TimeEntryInsert['reimbursementTypeKey'];
}

/**
 * Automatic mode of planned attendance: once an occurrence in an AUTO org unit
 * has ended, every volunteer with a JOINED invite and no time entry on that
 * occurrence gets a closed entry with the planned start and end.
 *
 * Only occurrences ending after the unit switched to AUTO are considered, so
 * turning the mode on never records past assignments. Each occurrence is
 * processed once (`planned_attendance_applied_at`).
 */
@Injectable()
export class PlannedAttendanceAutoService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async runTick(now: Date = new Date()): Promise<PlannedAttendanceAutoSummary> {
    const due = await this.findDueOccurrences(now);
    let entries = 0;
    for (const occurrence of due) {
      entries += await this.applyOccurrence(occurrence, now);
    }
    return { occurrences: due.length, entries };
  }

  private async findDueOccurrences(now: Date): Promise<DueOccurrence[]> {
    const instance = schema.shiftInstances;
    const shift = schema.shifts;
    const unit = schema.organizationUnits;

    const rows = await this.db
      .select({
        id: instance.id,
        organizationUnitId: shift.organizationUnitId,
        startsAt: instance.actualStartsAt,
        endsAt: instance.actualEndsAt,
        overrideReimbursementTypeKey: instance.overrideReimbursementTypeKey,
        reimbursementTypeKey: shift.reimbursementTypeKey,
      })
      .from(instance)
      .innerJoin(shift, eq(shift.id, instance.masterId))
      .innerJoin(unit, eq(unit.id, shift.organizationUnitId))
      .where(
        and(
          eq(unit.plannedAttendanceMode, PlannedAttendanceMode.AUTO),
          isNull(unit.deletedAt),
          isNotNull(unit.plannedAttendanceModeChangedAt),
          eq(shift.isDeleted, false),
          eq(instance.isCancelled, false),
          isNull(instance.plannedAttendanceAppliedAt),
          eq(instance.plannedAttendanceConfirmRequired, false),
          lte(instance.actualEndsAt, now),
          gt(instance.actualEndsAt, unit.plannedAttendanceModeChangedAt),
        ),
      )
      .orderBy(asc(instance.actualEndsAt))
      .limit(PLANNED_ATTENDANCE_BATCH_SIZE);

    return rows.map((row) => ({
      id: row.id,
      organizationUnitId: row.organizationUnitId,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      reimbursementTypeKey:
        row.overrideReimbursementTypeKey ?? row.reimbursementTypeKey ?? null,
    }));
  }

  /** Creates the entries for one occurrence and marks it applied, atomically. */
  private async applyOccurrence(
    occurrence: DueOccurrence,
    now: Date,
  ): Promise<number> {
    const created = await this.db.transaction(async (tx) => {
      // Claim the occurrence first; a concurrent run (or a confirm) that got
      // there earlier leaves nothing to update and we create nothing.
      const [claimed] = await tx
        .update(schema.shiftInstances)
        .set({ plannedAttendanceAppliedAt: now })
        .where(
          and(
            eq(schema.shiftInstances.id, occurrence.id),
            isNull(schema.shiftInstances.plannedAttendanceAppliedAt),
          ),
        )
        .returning({ id: schema.shiftInstances.id });
      if (!claimed) return [];

      const joined = await tx
        .select({ userId: schema.shiftInstanceInvites.userId })
        .from(schema.shiftInstanceInvites)
        .where(
          and(
            eq(schema.shiftInstanceInvites.instanceId, occurrence.id),
            eq(schema.shiftInstanceInvites.status, ShiftInviteStatus.JOINED),
          ),
        );
      if (joined.length === 0) return [];

      const tracked = await tx
        .select({ volunteerId: schema.timeEntries.volunteerId })
        .from(schema.timeEntries)
        .where(
          and(
            eq(schema.timeEntries.shiftInstanceId, occurrence.id),
            inArray(
              schema.timeEntries.volunteerId,
              joined.map((row) => row.userId),
            ),
          ),
        );
      const alreadyTracked = new Set(tracked.map((row) => row.volunteerId));
      const toCreate = joined.filter((row) => !alreadyTracked.has(row.userId));
      if (toCreate.length === 0) return [];

      return tx
        .insert(schema.timeEntries)
        .values(
          toCreate.map((row) => ({
            shiftInstanceId: occurrence.id,
            organizationUnitId: occurrence.organizationUnitId,
            volunteerId: row.userId,
            startedAt: occurrence.startsAt,
            endedAt: occurrence.endsAt,
            closureKind: TimeEntryClosureKind.MANUAL,
            source: TimeEntrySource.PLANNING_AUTO,
            reimbursementTypeKey: occurrence.reimbursementTypeKey,
            createdById: null,
          })),
        )
        .returning({
          id: schema.timeEntries.id,
          reimbursementTypeKey: schema.timeEntries.reimbursementTypeKey,
        });
    });

    // Same contract as any closed entry: accounting (EE) picks up entries that
    // carry a reimbursement type.
    for (const entry of created) {
      if (entry.reimbursementTypeKey) {
        this.eventEmitter.emit(AccountingEvent.TIME_ENTRY_CLOSED, {
          timeEntryId: entry.id,
        });
      }
    }
    return created.length;
  }
}
