import 'reflect-metadata';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
  spyOn,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { PlannedAttendanceMode } from '../src/organization/enums/planned-attendance-mode.enum';
import { AccountingEvent } from '../src/shared/accounting-events';
import { ReimbursementTypeKey } from '../src/shared/reimbursement-type-key';
import { ShiftInviteStatus } from '../src/shift/enums';
import { TimeEntrySource } from '../src/time-tracking/enums';
import { PlannedAttendanceAutoService } from '../src/time-tracking/services/planned-attendance-auto.service';
import {
  cancelShiftInstance,
  createShift,
  createShiftInstance,
  createShiftInstanceInvite,
  createTimeEntry,
  createUser,
} from './factories';
import {
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const MODE_CHANGED_AT = new Date('2026-11-01T00:00:00.000Z');
const NOW = new Date('2026-11-10T12:00:00.000Z');
const STARTS = new Date('2026-11-09T14:00:00.000Z');
const ENDS = new Date('2026-11-09T15:30:00.000Z');

describe('PlannedAttendanceAutoService', () => {
  let app: INestApplication;
  let db: Database;
  let service: PlannedAttendanceAutoService;
  let emit: ReturnType<typeof spyOn>;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    service = app.get(PlannedAttendanceAutoService);
    emit = spyOn(app.get(EventEmitter2), 'emit');
    // Drain occurrences other specs may have left due at NOW.
    await service.runTick(NOW);
  });

  afterAll(() => {
    emit.mockRestore();
  });

  const unitWithMode = async (
    mode: PlannedAttendanceMode,
    changedAt: Date | null = MODE_CHANGED_AT,
  ) => {
    const name = `planned-${crypto.randomUUID()}`;
    const { organization, type } = await createOrganizationWithType(db, name);
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name,
    });
    await db
      .update(schema.organizationUnits)
      .set({
        plannedAttendanceMode: mode,
        plannedAttendanceModeChangedAt: changedAt,
      })
      .where(eq(schema.organizationUnits.id, unit.id));
    return unit;
  };

  const occurrenceIn = async (
    organizationUnitId: string,
    overrides: Partial<typeof schema.shiftInstances.$inferInsert> = {},
    reimbursementTypeKey: ReimbursementTypeKey | null = null,
  ) => {
    const shift = await createShift(db, {
      organizationUnitId,
      reimbursementTypeKey,
    });
    return createShiftInstance(db, shift.id, {
      actualStartsAt: STARTS,
      actualEndsAt: ENDS,
      ...overrides,
    });
  };

  const join = async (
    instanceId: string,
    status = ShiftInviteStatus.JOINED,
  ) => {
    const user = await createUser(db);
    await createShiftInstanceInvite(db, {
      instanceId,
      userId: user.id,
      status,
    });
    return user;
  };

  const entriesOf = (instanceId: string) =>
    db
      .select()
      .from(schema.timeEntries)
      .where(eq(schema.timeEntries.shiftInstanceId, instanceId));

  it('records planned times for JOINED volunteers without an entry, once', async () => {
    const unit = await unitWithMode(PlannedAttendanceMode.AUTO);
    const instance = await occurrenceIn(unit.id);
    const planned = await join(instance.id);
    const checkedIn = await join(instance.id);
    await join(instance.id, ShiftInviteStatus.WAITLIST_JOINED);
    await createTimeEntry(db, {
      organizationUnitId: unit.id,
      volunteerId: checkedIn.id,
      shiftInstanceId: instance.id,
      startedAt: STARTS,
      endedAt: ENDS,
    });

    const first = await service.runTick(NOW);
    expect(first.entries).toBe(1);

    const entries = await entriesOf(instance.id);
    const created = entries.filter(
      (entry) => entry.source === TimeEntrySource.PLANNING_AUTO,
    );
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      volunteerId: planned.id,
      organizationUnitId: unit.id,
      startedAt: STARTS,
      endedAt: ENDS,
      createdById: null,
    });
    expect(entries).toHaveLength(2);

    const [applied] = await db
      .select()
      .from(schema.shiftInstances)
      .where(eq(schema.shiftInstances.id, instance.id));
    expect(applied?.plannedAttendanceAppliedAt).toEqual(NOW);

    // Re-running, or a volunteer joining afterwards, creates nothing.
    await join(instance.id);
    const second = await service.runTick(NOW);
    expect(second.entries).toBe(0);
    expect(await entriesOf(instance.id)).toHaveLength(2);
  });

  it('ignores occurrences that ended before the mode was switched on', async () => {
    const unit = await unitWithMode(PlannedAttendanceMode.AUTO);
    const instance = await occurrenceIn(unit.id, {
      actualStartsAt: new Date('2026-10-20T14:00:00.000Z'),
      actualEndsAt: new Date('2026-10-20T15:00:00.000Z'),
    });
    await join(instance.id);

    await service.runTick(NOW);
    expect(await entriesOf(instance.id)).toHaveLength(0);
  });

  it('ignores occurrences that have not ended yet', async () => {
    const unit = await unitWithMode(PlannedAttendanceMode.AUTO);
    const instance = await occurrenceIn(unit.id, {
      actualStartsAt: new Date('2026-11-10T11:00:00.000Z'),
      actualEndsAt: new Date('2026-11-10T13:00:00.000Z'),
    });
    await join(instance.id);

    await service.runTick(NOW);
    expect(await entriesOf(instance.id)).toHaveLength(0);
  });

  it('ignores cancelled occurrences', async () => {
    const unit = await unitWithMode(PlannedAttendanceMode.AUTO);
    const instance = await occurrenceIn(unit.id);
    await join(instance.id);
    await cancelShiftInstance(db, instance.id);

    await service.runTick(NOW);
    expect(await entriesOf(instance.id)).toHaveLength(0);
  });

  it('creates nothing for OFF and CONFIRM units', async () => {
    for (const mode of [
      PlannedAttendanceMode.OFF,
      PlannedAttendanceMode.CONFIRM,
    ]) {
      const unit = await unitWithMode(mode);
      const instance = await occurrenceIn(unit.id);
      await join(instance.id);

      await service.runTick(NOW);
      expect(await entriesOf(instance.id)).toHaveLength(0);
    }
  });

  it('only acts on the unit whose mode is AUTO, not its child units', async () => {
    const parent = await unitWithMode(PlannedAttendanceMode.AUTO);
    const child = await createUnit(db, {
      organizationId: parent.organizationId,
      typeId: parent.typeId,
      name: `child-${crypto.randomUUID()}`,
      parentId: parent.id,
    });
    const instance = await occurrenceIn(child.id);
    await join(instance.id);

    await service.runTick(NOW);
    expect(await entriesOf(instance.id)).toHaveLength(0);
  });

  it('emits TIME_ENTRY_CLOSED for entries with a reimbursement type', async () => {
    const unit = await unitWithMode(PlannedAttendanceMode.AUTO);
    const instance = await occurrenceIn(
      unit.id,
      {},
      ReimbursementTypeKey.EHRENAMT,
    );
    await join(instance.id);
    emit.mockClear();

    await service.runTick(NOW);
    const [entry] = await entriesOf(instance.id);
    expect(entry?.reimbursementTypeKey).toBe(ReimbursementTypeKey.EHRENAMT);
    expect(emit).toHaveBeenCalledWith(AccountingEvent.TIME_ENTRY_CLOSED, {
      timeEntryId: entry?.id,
    });
  });
});
