import 'reflect-metadata';
import {
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { PERMISSIONS } from '../src/auth/constants';
import { PERMISSIONS_KEY } from '../src/auth/decorators/permissions.decorator';
import type { Database } from '../src/database/database.module';
import { ShiftInviteStatus } from '../src/shift/enums';
import { VolunteerActivityQueryResolver } from '../src/shift/resolvers/volunteer-activity-query.resolver';
import {
  createShift,
  createShiftInstanceInvite,
  createTimeEntry,
  createUser,
} from './factories';
import {
  addMembership,
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import {
  assignRoleToMembership,
  createRole,
  grantPermissionToRole,
} from './factories/role.factory';
import { applyBunAuthMocks, setAuthMockUserId } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(30_000);

const ACTIVITY = `
  query VolunteerShiftActivity($volunteerId: ID!, $startsAfter: DateTime!, $endsBefore: DateTime!) {
    volunteerShiftActivity(volunteerId: $volunteerId, startsAfter: $startsAfter, endsBefore: $endsBefore) {
      shiftInstanceId
      title
      inviteStatus
      checkedIn
    }
  }
`;

type Row = {
  shiftInstanceId: string;
  title: string;
  inviteStatus: ShiftInviteStatus;
  checkedIn: boolean;
};

const DAY = 86_400_000;

describe('volunteerShiftActivity', () => {
  let app: INestApplication;
  let db: Database;
  let unitId: string;
  let subUnitId: string;
  let otherOrgUnitId: string;
  let adminId: string;
  let volunteerId: string;

  const withRole = async (
    organizationId: string,
    unit: string,
    keys: string[],
  ) => {
    const role = await createRole(db, { organizationId });
    for (const key of keys) {
      const permission = await db.query.permissions.findFirst({
        where: { key },
      });
      if (!permission) throw new Error(`Permission ${key} not seeded`);
      await grantPermissionToRole(db, {
        roleId: role.id,
        permissionId: permission.id,
      });
    }
    const user = await createUser(db);
    const membership = await addMembership(db, user.id, unit);
    await assignRoleToMembership(db, {
      membershipId: membership.id,
      roleId: role.id,
    });
    return user.id;
  };

  const occurrence = async (
    organizationUnitId: string,
    title: string,
    offsetDays: number,
    status: ShiftInviteStatus,
  ) => {
    const startsAt = new Date(Date.now() + offsetDays * DAY);
    const shift = await createShift(db, {
      organizationUnitId,
      title,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 2 * 3_600_000),
    });
    const instance = await db.query.shiftInstances.findFirst({
      where: { masterId: shift.id },
    });
    if (!instance) throw new Error('Shift instance not created');
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: volunteerId,
      status,
    });
    return instance.id;
  };

  const query = (userId = volunteerId, rangeDays = 365, unit = unitId) =>
    graphqlRequest<{ volunteerShiftActivity: Row[] }>(app, {
      query: ACTIVITY,
      variables: {
        volunteerId: userId,
        startsAfter: new Date(Date.now() - rangeDays * DAY).toISOString(),
        endsBefore: new Date(Date.now() + rangeDays * DAY).toISOString(),
      },
      headers: { 'x-organization-unit-id': unit },
    });

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;

    const { organization, type } = await createOrganizationWithType(
      db,
      `Activity Org ${crypto.randomUUID()}`,
    );
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `root ${crypto.randomUUID()}`,
    });
    unitId = unit.id;
    const subUnit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `sub ${crypto.randomUUID()}`,
      parentId: unit.id,
    });
    subUnitId = subUnit.id;
    const other = await createOrganizationWithType(
      db,
      `Other Org ${crypto.randomUUID()}`,
    );
    const otherUnit = await createUnit(db, {
      organizationId: other.organization.id,
      typeId: other.type.id,
      name: `other ${crypto.randomUUID()}`,
    });
    otherOrgUnitId = otherUnit.id;

    adminId = await withRole(organization.id, unitId, ['volunteer:view']);
    volunteerId = (await createUser(db)).id;
    await addMembership(db, volunteerId, subUnitId);
    await addMembership(db, volunteerId, otherOrgUnitId);
  });

  it('lists joined and cancelled occurrences of the unit and its sub-units', async () => {
    const attended = await occurrence(
      unitId,
      'Attended',
      -10,
      ShiftInviteStatus.JOINED,
    );
    await createTimeEntry(db, {
      organizationUnitId: unitId,
      volunteerId,
      shiftInstanceId: attended,
      startedAt: new Date(Date.now() - 10 * DAY),
      endedAt: new Date(Date.now() - 10 * DAY + 3_600_000),
    });
    await occurrence(unitId, 'No check-in', -5, ShiftInviteStatus.JOINED);
    await occurrence(
      unitId,
      'Cancelled',
      -3,
      ShiftInviteStatus.VOLUNTEER_CANCELLED,
    );
    await occurrence(subUnitId, 'Upcoming', 4, ShiftInviteStatus.JOINED);
    await occurrence(
      unitId,
      'Only invited',
      6,
      ShiftInviteStatus.ADMIN_INVITED,
    );
    await occurrence(unitId, 'Waitlist', 7, ShiftInviteStatus.WAITLIST_JOINED);
    await occurrence(otherOrgUnitId, 'Other org', 2, ShiftInviteStatus.JOINED);

    setAuthMockUserId(adminId);
    const response = await query();

    expect(response.errors).toBeUndefined();
    expect(
      response.data?.volunteerShiftActivity.map(
        ({ title, inviteStatus, checkedIn }) => ({
          title,
          inviteStatus,
          checkedIn,
        }),
      ),
    ).toEqual([
      { title: 'Attended', inviteStatus: 'JOINED', checkedIn: true },
      { title: 'No check-in', inviteStatus: 'JOINED', checkedIn: false },
      {
        title: 'Cancelled',
        inviteStatus: 'VOLUNTEER_CANCELLED',
        checkedIn: false,
      },
      { title: 'Upcoming', inviteStatus: 'JOINED', checkedIn: false },
    ]);
  });

  it('shows a sub-unit admin nothing from the parent unit', async () => {
    setAuthMockUserId(adminId);
    const response = await query(volunteerId, 365, subUnitId);

    expect(response.errors).toBeUndefined();
    expect(
      response.data?.volunteerShiftActivity.map((row) => row.title),
    ).toEqual(['Upcoming']);
  });

  it('requires volunteer:view', () => {
    const required = Reflect.getMetadata(
      PERMISSIONS_KEY,
      VolunteerActivityQueryResolver.prototype.volunteerShiftActivity,
    );

    expect(required).toEqual([PERMISSIONS.VOLUNTEER_VIEW]);
  });

  it('rejects a range longer than the limit', async () => {
    setAuthMockUserId(adminId);
    const response = await query(volunteerId, 500);

    expect(response.errors?.[0]?.message).toContain('at most');
  });
});
