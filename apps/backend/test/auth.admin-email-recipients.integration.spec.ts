import 'reflect-metadata';
import {
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import { AuthService } from '../src/auth/auth.service';
import type { Database } from '../src/database/database.module';
import {
  addMembership,
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import {
  assignRoleToMembership,
  createPermission,
  createRole,
  grantPermissionToRole,
} from './factories/role.factory';
import { createUser } from './factories/user.factory';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

describe('AuthService.findAdminEmailRecipients', () => {
  let db: Database;
  let service: AuthService;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    db = context.db;
    service = context.app.get(AuthService);
  });

  async function setupTree() {
    const { organization, type } = await createOrganizationWithType(
      db,
      `Admin Mail Org ${crypto.randomUUID()}`,
    );
    const root = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `Root ${crypto.randomUUID()}`,
    });
    const middle = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `Middle ${crypto.randomUUID()}`,
      parentId: root.id,
    });
    const leaf = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `Leaf ${crypto.randomUUID()}`,
      parentId: middle.id,
    });
    const permission = await createPermission(db, {});
    const adminRole = await createRole(db, { organizationId: organization.id });
    await grantPermissionToRole(db, {
      roleId: adminRole.id,
      permissionId: permission.id,
    });
    const plainRole = await createRole(db, { organizationId: organization.id });

    const member = async (unitId: string, roleId = adminRole.id) => {
      const user = await createUser(db);
      const membership = await addMembership(db, user.id, unitId);
      await assignRoleToMembership(db, { membershipId: membership.id, roleId });
      return user;
    };

    return {
      root,
      middle,
      leaf,
      permissionKey: permission.key,
      adminRole,
      plainRole,
      member,
    };
  }

  it('sends only to the admins of the unit itself, not to admins above it', async () => {
    const { root, leaf, permissionKey, member } = await setupTree();
    const rootAdmin = await member(root.id);
    const leafAdmin = await member(leaf.id);

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );
    const inherited = await service.findUsersWithPermission(
      leaf.id,
      permissionKey,
    );

    expect(recipients.map((user) => user.id)).toEqual([leafAdmin.id]);
    expect(inherited.map((user) => user.id).sort()).toEqual(
      [rootAdmin.id, leafAdmin.id].sort(),
    );
  });

  it('falls back to the nearest unit above that has admins', async () => {
    const { root, middle, leaf, permissionKey, member } = await setupTree();
    await member(root.id);
    const middleAdmin = await member(middle.id);

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );

    expect(recipients.map((user) => user.id)).toEqual([middleAdmin.id]);
  });

  it('lists an admin of both the unit and an ancestor once', async () => {
    const { root, leaf, permissionKey, adminRole, member } = await setupTree();
    const admin = await member(leaf.id);
    const rootMembership = await addMembership(db, admin.id, root.id);
    await assignRoleToMembership(db, {
      membershipId: rootMembership.id,
      roleId: adminRole.id,
    });

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );

    expect(recipients.map((user) => user.id)).toEqual([admin.id]);
  });

  it('sends to every admin of the fallback unit', async () => {
    const { root, leaf, permissionKey, member } = await setupTree();
    const first = await member(root.id);
    const second = await member(root.id);

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );

    expect(recipients.map((user) => user.id).sort()).toEqual(
      [first.id, second.id].sort(),
    );
  });

  it('skips members of the unit who lack the permission', async () => {
    const { root, leaf, permissionKey, plainRole, member } = await setupTree();
    await member(leaf.id, plainRole.id);
    const rootAdmin = await member(root.id);

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );

    expect(recipients.map((user) => user.id)).toEqual([rootAdmin.id]);
  });

  it('returns nobody when no unit in the chain has an admin', async () => {
    const { leaf, permissionKey } = await setupTree();

    const recipients = await service.findAdminEmailRecipients(
      leaf.id,
      permissionKey,
    );

    expect(recipients).toEqual([]);
  });
});
