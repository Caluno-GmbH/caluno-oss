import 'reflect-metadata';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { PERMISSIONS } from '../src/auth/constants';
import { PERMISSIONS_KEY } from '../src/auth/decorators/permissions.decorator';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { ShiftQueryResolver } from '../src/shift/resolvers/shift-query.resolver';
import { createShift } from './factories';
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
import {
  applyBunAuthMocks,
  getAuthMockUserId,
  setAuthMockUserId,
} from './helpers/auth-mocks';
import { graphqlRequestRequiringData } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

type ListResult = {
  shiftInstanceList: {
    items: Array<{
      id: string;
      overrideTitle: string | null;
      master: { id: string };
    }>;
    pagination: { total: number };
  };
};

const QUERY = `
  query List($limit: Int!, $offset: Int!, $sort: ShiftInstanceSortField, $order: SortOrder, $search: String, $location: String) {
    shiftInstanceList(limit: $limit, offset: $offset, sort: $sort, order: $order, search: $search, location: $location) {
      items { id overrideTitle master { id } }
      pagination { total }
    }
  }
`;

describe('shiftInstanceList query', () => {
  let app: INestApplication;
  let db: Database;
  let adminUserId: string;
  let organizationUnitId: string;
  let otherUnitInstanceId: string;
  let weeklyIds: string[];
  let oneOffId: string;
  let cancelledId: string;
  let weeklyShiftId: string;
  let oneOffShiftId: string;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    adminUserId = getAuthMockUserId();

    const { organization, type } = await createOrganizationWithType(
      db,
      `Instance List Org ${crypto.randomUUID()}`,
    );
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    organizationUnitId = unit.id;

    const membership = await addMembership(db, adminUserId, unit.id);
    const role = await createRole(db, { organizationId: organization.id });
    const shiftView = await db.query.permissions.findFirst({
      where: { key: PERMISSIONS.SHIFT_VIEW },
    });
    if (!shiftView) throw new Error('SHIFT_VIEW permission not seeded');
    await grantPermissionToRole(db, {
      roleId: role.id,
      permissionId: shiftView.id,
    });
    await assignRoleToMembership(db, {
      membershipId: membership.id,
      roleId: role.id,
    });

    const day = 24 * 60 * 60 * 1000;
    const hour = 60 * 60 * 1000;
    const base = Date.now() + day;

    // Weekly series starting tomorrow: dates on day 1, 8, 15, 22.
    const weekly = await createShift(db, {
      organizationUnitId,
      title: 'Zeta Lesestunde',
      location: 'Bibliothek',
      startsAt: new Date(base),
      endsAt: new Date(base + hour),
      rrule: 'FREQ=WEEKLY;COUNT=4',
    });
    weeklyShiftId = weekly.id;
    const weeklyInstances = await db.query.shiftInstances.findMany({
      where: { masterId: weekly.id },
      orderBy: { actualStartsAt: 'asc' },
    });
    weeklyIds = weeklyInstances.map((i) => i.id);

    // One-off between the first two weekly dates.
    const oneOff = await createShift(db, {
      organizationUnitId,
      title: 'Alpha Sommerfest',
      location: 'Garten',
      startsAt: new Date(base + 3 * day),
      endsAt: new Date(base + 3 * day + hour),
    });
    oneOffShiftId = oneOff.id;
    const [oneOffInstance] = await db.query.shiftInstances.findMany({
      where: { masterId: oneOff.id },
    });
    if (!oneOffInstance) throw new Error('one-off instance missing');
    oneOffId = oneOffInstance.id;

    // Second weekly date gets its own title and location.
    const overridden = weeklyIds[1];
    const cancelled = weeklyIds[2];
    if (!overridden || !cancelled) throw new Error('weekly instances missing');
    await db
      .update(schema.shiftInstances)
      .set({ overrideTitle: 'Beta Sonderlesung', overrideLocation: 'Aula' })
      .where(eq(schema.shiftInstances.id, overridden));
    await db
      .update(schema.shiftInstances)
      .set({ isCancelled: true })
      .where(eq(schema.shiftInstances.id, cancelled));
    cancelledId = cancelled;

    const otherUnit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'other',
      parentId: unit.id,
    });
    const other = await createShift(db, {
      organizationUnitId: otherUnit.id,
      title: 'Other unit',
      startsAt: new Date(base),
      endsAt: new Date(base + hour),
    });
    const [otherInstance] = await db.query.shiftInstances.findMany({
      where: { masterId: other.id },
    });
    if (!otherInstance) throw new Error('other instance missing');
    otherUnitInstanceId = otherInstance.id;
  });

  afterAll(() => {
    setAuthMockUserId(adminUserId);
  });

  const list = (variables: Record<string, unknown> = {}) =>
    graphqlRequestRequiringData<ListResult>(
      app,
      {
        query: QUERY,
        variables: { limit: 20, offset: 0, ...variables },
        headers: { 'x-organization-unit-id': organizationUnitId },
      },
      'shiftInstanceList',
    );

  it('lists every non-cancelled date in the window, soonest first', async () => {
    const data = await list();
    const ids = data.shiftInstanceList.items.map((i) => i.id);

    expect(ids).toEqual([weeklyIds[0], oneOffId, weeklyIds[1], weeklyIds[3]]);
    expect(data.shiftInstanceList.pagination.total).toBe(4);
    expect(ids).not.toContain(cancelledId);
    expect(ids).not.toContain(otherUnitInstanceId);
    expect(data.shiftInstanceList.items.map((i) => i.master.id)).toEqual([
      weeklyShiftId,
      oneOffShiftId,
      weeklyShiftId,
      weeklyShiftId,
    ]);
  });

  it('paginates over dates, not series', async () => {
    const data = await list({ limit: 2, offset: 2 });
    expect(data.shiftInstanceList.items.map((i) => i.id)).toEqual([
      weeklyIds[1],
      weeklyIds[3],
    ]);
    expect(data.shiftInstanceList.pagination.total).toBe(4);
  });

  it('sorts by the resolved title', async () => {
    const data = await list({ sort: 'TITLE', order: 'ASC' });
    expect(data.shiftInstanceList.items.map((i) => i.id)).toEqual([
      oneOffId,
      weeklyIds[1],
      weeklyIds[0],
      weeklyIds[3],
    ]);
  });

  it('searches and filters by the override title and location', async () => {
    const byTitle = await list({ search: 'Sonderlesung' });
    expect(byTitle.shiftInstanceList.items.map((i) => i.id)).toEqual([
      weeklyIds[1],
    ]);

    const byLocation = await list({ location: 'Bibliothek' });
    expect(byLocation.shiftInstanceList.items.map((i) => i.id)).toEqual([
      weeklyIds[0],
      weeklyIds[3],
    ]);
  });

  it('is gated on SHIFT_VIEW', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        ShiftQueryResolver.prototype.shiftInstanceList,
      ),
    ).toEqual([PERMISSIONS.SHIFT_VIEW]);
  });
});
