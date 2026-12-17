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
import type { Database } from '../src/database/database.module';
import { createEvent, createShift, createUser } from './factories';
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

describe('personal data exposure (VOLI-1667)', () => {
  let app: INestApplication;
  let db: Database;
  let organizationUnitId: string;
  let organizationId: string;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    organizationUnitId = context.organizationUnitId;
    organizationId = context.organizationId;
  });

  const expectValidationError = async (query: string, fragment: string) => {
    let message = '';
    try {
      await graphqlRequest(app, { query });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('GRAPHQL_VALIDATION_FAILED');
    expect(message).toContain(fragment);
  };

  it('does not allow selecting email or checkInId on an event organizer', async () => {
    const query = (field: string) =>
      `{ publicEvent(id: "00000000-0000-0000-0000-000000000000") { organizer { ${field} } } }`;
    await expectValidationError(query('email'), 'on type \\"PublicUser\\"');
    await expectValidationError(query('checkInId'), 'on type \\"PublicUser\\"');
  });

  it('does not allow selecting private fields on publicOrganizationUnit', async () => {
    for (const field of [
      'phone',
      'contactPersonName',
      'legalRep',
      'idVerificationEnabled',
    ]) {
      await expectValidationError(
        `{ publicOrganizationUnit(id: "${organizationUnitId}") { ${field} } }`,
        `Cannot query field \\"${field}\\" on type \\"PublicOrganizationUnit\\"`,
      );
    }
  });

  it('does not expose internal units through publicOrganizationUnit.organization', async () => {
    const query = (fields: string) =>
      `{ publicOrganizationUnit(id: "${organizationUnitId}") { organization { ${fields} } } }`;

    await expectValidationError(
      query('root { legalRep }'),
      'Cannot query field \\"root\\" on type \\"PublicOrganization\\"',
    );
    await expectValidationError(
      query('units { id }'),
      'Cannot query field \\"units\\" on type \\"PublicOrganization\\"',
    );
    await expectValidationError(
      query('accountingEnabled'),
      'Cannot query field \\"accountingEnabled\\" on type \\"PublicOrganization\\"',
    );
  });

  it('does not expose accountingEnabled on a shift organization', async () => {
    await expectValidationError(
      `{ shift(id: "00000000-0000-0000-0000-000000000000") { organization { accountingEnabled } } }`,
      'Cannot query field \\"accountingEnabled\\" on type \\"PublicOrganization\\"',
    );
  });

  it('returns only the organizer id, name and image', async () => {
    const creator = await createUser(db);
    const event = await createEvent(db, {
      organizationUnitId,
      createdById: creator.id,
    });
    setAuthMockUserId((await createUser(db)).id);

    const response = await graphqlRequest<{
      publicEvent: {
        organizer: { id: string; name: string };
        organizerEmail: string | null;
      };
    }>(app, {
      query: `query($id: ID!) { publicEvent(id: $id) { organizer { id name } organizerEmail } }`,
      variables: { id: event.id },
    });

    expect(response.data?.publicEvent.organizer.id).toBe(creator.id);
    expect(response.data?.publicEvent.organizerEmail).toBeNull();
  });

  it('returns organizerEmail only with volunteer:view in the unit', async () => {
    const creator = await createUser(db);
    const event = await createEvent(db, {
      organizationUnitId,
      createdById: creator.id,
    });
    const admin = await createUser(db);
    const membership = await addMembership(db, admin.id, organizationUnitId);
    const role = await createRole(db, { organizationId });
    const permission = await db.query.permissions.findFirst({
      where: { key: PERMISSIONS.VOLUNTEER_VIEW },
    });
    if (!permission) throw new Error('VOLUNTEER_VIEW permission not seeded');
    await grantPermissionToRole(db, {
      roleId: role.id,
      permissionId: permission.id,
    });
    await assignRoleToMembership(db, {
      membershipId: membership.id,
      roleId: role.id,
    });
    setAuthMockUserId(admin.id);

    const response = await graphqlRequest<{
      publicEvent: { organizerEmail: string | null };
    }>(app, {
      query: `query($id: ID!) { publicEvent(id: $id) { organizerEmail } }`,
      variables: { id: event.id },
    });

    expect(response.data?.publicEvent.organizerEmail).toBe(creator.email);
  });

  it('returns no organizationUnit(id) to users outside the unit', async () => {
    const { organization, type } = await createOrganizationWithType(
      db,
      `Foreign Org ${crypto.randomUUID()}`,
    );
    const foreignUnit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    const outsider = await createUser(db);
    setAuthMockUserId(outsider.id);

    const response = await graphqlRequest<{
      organizationUnit: { id: string } | null;
    }>(app, {
      query: `query($id: String!) { organizationUnit(id: $id) { id legalRep } }`,
      variables: { id: foreignUnit.id },
    });

    expect(response.errors).toBeUndefined();
    expect(response.data?.organizationUnit).toBeNull();

    const member = await createUser(db);
    await addMembership(db, member.id, foreignUnit.id);
    setAuthMockUserId(member.id);
    const memberResponse = await graphqlRequest<{
      organizationUnit: { id: string } | null;
    }>(app, {
      query: `query($id: String!) { organizationUnit(id: $id) { id } }`,
      variables: { id: foreignUnit.id },
    });
    expect(memberResponse.data?.organizationUnit?.id).toBe(foreignUnit.id);
  });

  it('lets a child-unit member read the root unit of their organization', async () => {
    const { organization, type } = await createOrganizationWithType(
      db,
      `Tree Org ${crypto.randomUUID()}`,
    );
    const root = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    const child = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'child',
      parentId: root.id,
    });
    const admin = await createUser(db);
    await addMembership(db, admin.id, child.id);
    setAuthMockUserId(admin.id);

    const response = await graphqlRequest<{
      organizationUnit: { id: string } | null;
    }>(app, {
      query: `query($id: String!) { organizationUnit(id: $id) { id } }`,
      variables: { id: root.id },
    });

    expect(response.data?.organizationUnit?.id).toBe(root.id);
  });

  it('exposes only the public unit fields on Shift.organizationUnit', async () => {
    let message = '';
    try {
      await graphqlRequest(app, {
        query: `{ shift(id: "00000000-0000-0000-0000-000000000000") { organizationUnit { legalRep } } }`,
      });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('GRAPHQL_VALIDATION_FAILED');
    expect(message).toContain('on type \\"PublicOrganizationUnit\\"');

    const shift = await createShift(db, { organizationUnitId });
    const response = await graphqlRequest<{
      shift: { organizationUnit: { id: string; organization: { id: string } } };
    }>(app, {
      query: `query($id: String!) { shift(id: $id) { organizationUnit { id organization { id } } } }`,
      variables: { id: shift.id },
    });
    expect(response.data?.shift.organizationUnit.id).toBe(organizationUnitId);
    expect(response.data?.shift.organizationUnit.organization.id).toBe(
      organizationId,
    );
  });
});
