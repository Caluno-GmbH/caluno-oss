import 'reflect-metadata';
import {
  afterEach,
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
import { hasEeEdition } from '../src/edition/edition';
import { PlannedAttendanceMode } from '../src/organization/enums/planned-attendance-mode.enum';
import { OrganizationUnitMutationResolver } from '../src/organization/resolvers/organization-unit-mutation.resolver';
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
setDefaultTimeout(20_000);

const UPDATE = `
  mutation UpdateOrganizationUnit(
    $id: String!
    $input: UpdateOrganizationUnitInput!
  ) {
    updateOrganizationUnit(id: $id, input: $input) {
      id
      checkInTimeTrackingEnabled
      plannedAttendanceMode
    }
  }
`;

type UpdateResult = {
  updateOrganizationUnit?: {
    id: string;
    checkInTimeTrackingEnabled: boolean;
    plannedAttendanceMode: PlannedAttendanceMode;
  };
};

describe('time tracking method on the org unit', () => {
  let app: INestApplication;
  let db: Database;
  let testUserId: string;
  let organizationId: string;
  let unitId: string;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    testUserId = context.testUserId;

    const org = await createOrganizationWithType(
      db,
      `Time tracking ${crypto.randomUUID()}`,
    );
    organizationId = org.organization.id;
    const unit = await createUnit(db, {
      organizationId,
      typeId: org.type.id,
      name: 'Time tracking unit',
    });
    unitId = unit.id;
    await grantPermissions(testUserId, [PERMISSIONS.ORG_EDIT]);
  });

  afterEach(() => {
    setAuthMockUserId(testUserId);
  });

  /** Gives `userId` the given permissions on the test unit via a new role. */
  const grantPermissions = async (userId: string, keys: string[]) => {
    const role = await createRole(db, { organizationId });
    for (const key of keys) {
      const permission = await db.query.permissions.findFirst({
        where: { key },
      });
      if (!permission) throw new Error(`${key} permission not seeded`);
      await grantPermissionToRole(db, {
        roleId: role.id,
        permissionId: permission.id,
      });
    }
    const membership = await addMembership(db, userId, unitId);
    await assignRoleToMembership(db, {
      membershipId: membership.id,
      roleId: role.id,
    });
  };

  const update = (input: Record<string, unknown>) =>
    graphqlRequest<UpdateResult>(app, {
      query: UPDATE,
      variables: { id: unitId, input: { organizationId, ...input } },
      headers: { 'x-organization-unit-id': unitId },
    });

  const reset = () =>
    db
      .update(schema.organizationUnits)
      .set({
        checkInTimeTrackingEnabled: true,
        plannedAttendanceMode: PlannedAttendanceMode.OFF,
      })
      .where(eq(schema.organizationUnits.id, unitId));

  const createOrganization = async () => {
    const created = await graphqlRequest<{
      createOrganization?: { id: string };
    }>(app, {
      query: `
        mutation CreateOrganization($input: CreateOrganizationInput!) {
          createOrganization(input: $input) {
            id
          }
        }
      `,
      variables: {
        input: {
          name: `Default time tracking ${crypto.randomUUID()}`,
          contactEmail: `default-time-tracking-${crypto.randomUUID()}@example.com`,
        },
      },
    });
    expect(created.errors).toBeUndefined();
    const id = created.data?.createOrganization?.id;
    if (!id) throw new Error('Organization not created');
    const root = await db.query.organizationUnits.findFirst({
      where: { organizationId: id, parentId: { isNull: true } },
    });
    if (!root) throw new Error('Root unit not created');
    return root;
  };

  const createSubUnit = async (parent: {
    id: string;
    typeId: string;
    organizationId: string;
  }) => {
    const created = await graphqlRequest<{
      createOrganizationUnit?: { id: string };
    }>(app, {
      query: `
        mutation CreateOrganizationUnit($input: CreateOrganizationUnitInput!) {
          createOrganizationUnit(input: $input) {
            id
          }
        }
      `,
      variables: {
        input: {
          organizationId: parent.organizationId,
          parentId: parent.id,
          typeId: parent.typeId,
          name: `Sub-unit ${crypto.randomUUID()}`,
        },
      },
      headers: { 'x-organization-unit-id': parent.id },
    });
    expect(created.errors).toBeUndefined();
    const id = created.data?.createOrganizationUnit?.id;
    if (!id) throw new Error('Sub-unit not created');
    return db.query.organizationUnits.findFirst({ where: { id } });
  };

  it('starts a new organization with simplified tracking only, with confirmation in EE', async () => {
    const before = new Date();
    const root = await createOrganization();
    expect(root.checkInTimeTrackingEnabled).toBe(false);
    expect(root.plannedAttendanceMode).toBe(
      hasEeEdition()
        ? PlannedAttendanceMode.CONFIRM
        : PlannedAttendanceMode.AUTO,
    );
    // Set to creation time, so only assignments ending afterwards are recorded.
    expect(
      root.plannedAttendanceModeChangedAt?.getTime(),
    ).toBeGreaterThanOrEqual(before.getTime() - 1000);
  });

  it('gives a new sub-unit the time tracking of its parent', async () => {
    const root = await createOrganization();
    await db
      .update(schema.organizationUnits)
      .set({
        checkInTimeTrackingEnabled: true,
        plannedAttendanceMode: PlannedAttendanceMode.AUTO,
      })
      .where(eq(schema.organizationUnits.id, root.id));

    const sub = await createSubUnit(root);
    expect(sub?.checkInTimeTrackingEnabled).toBe(true);
    expect(sub?.plannedAttendanceMode).toBe(PlannedAttendanceMode.AUTO);
    expect(sub?.plannedAttendanceModeChangedAt).not.toBeNull();
  });

  it('keeps QR check-in for units that existed before (pilot setting)', async () => {
    const unit = await db.query.organizationUnits.findFirst({
      where: { id: unitId },
    });
    expect(unit?.checkInTimeTrackingEnabled).toBe(true);
    expect(unit?.plannedAttendanceMode).toBe(PlannedAttendanceMode.OFF);
  });

  it('allows both methods at once and switching QR off once planning is on', async () => {
    await reset();

    const both = await update({
      plannedAttendanceMode: PlannedAttendanceMode.AUTO,
    });
    expect(both.errors).toBeUndefined();
    expect(both.data?.updateOrganizationUnit).toMatchObject({
      checkInTimeTrackingEnabled: true,
      plannedAttendanceMode: PlannedAttendanceMode.AUTO,
    });

    const planningOnly = await update({ checkInTimeTrackingEnabled: false });
    expect(planningOnly.errors).toBeUndefined();
    expect(planningOnly.data?.updateOrganizationUnit).toMatchObject({
      checkInTimeTrackingEnabled: false,
      plannedAttendanceMode: PlannedAttendanceMode.AUTO,
    });
  });

  it('refuses to switch off the last method', async () => {
    await reset();

    const noQr = await update({ checkInTimeTrackingEnabled: false });
    expect(noQr.errors?.[0]?.message).toBe(
      'At least one time tracking method must stay on',
    );

    await update({ plannedAttendanceMode: PlannedAttendanceMode.AUTO });
    await update({ checkInTimeTrackingEnabled: false });
    const noPlanning = await update({
      plannedAttendanceMode: PlannedAttendanceMode.OFF,
    });
    expect(noPlanning.errors?.[0]?.message).toBe(
      'At least one time tracking method must stay on',
    );

    const both = await update({
      checkInTimeTrackingEnabled: false,
      plannedAttendanceMode: PlannedAttendanceMode.OFF,
    });
    expect(both.errors?.[0]?.message).toBe(
      'At least one time tracking method must stay on',
    );
  });

  it('enforces the rule in the database too', async () => {
    await reset();
    const write = async () => {
      await db
        .update(schema.organizationUnits)
        .set({ checkInTimeTrackingEnabled: false })
        .where(eq(schema.organizationUnits.id, unitId));
    };
    await expect(write()).rejects.toThrow();
  });

  // The test harness does not run the permission guard for GraphQL; like the
  // other specs, assert the guard's metadata on the resolver.
  it('needs org:edit ("Organisationsweite Einstellungen") to change the method', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        OrganizationUnitMutationResolver.prototype.updateOrganizationUnit,
      ),
    ).toEqual([PERMISSIONS.ORG_EDIT]);
  });
});
