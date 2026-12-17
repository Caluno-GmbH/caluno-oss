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
import { and, eq } from 'drizzle-orm';
import { PermissionKey } from '../src/auth/enums';
import { ChangeArea } from '../src/change-feed/enums';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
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
import { createUser } from './factories/user.factory';
import { applyBunAuthMocks, setAuthMockUserId } from './helpers/auth-mocks';
import { graphqlRequestRequiringData } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

/**
 * The memberships change-feed area is core, so its trigger and visibility are
 * covered here rather than in the EE change-feed specs (stripped from OSS).
 */

const CHANGES_SINCE = `
  query ChangesSince($cursor: String) {
    changesSince(cursor: $cursor) {
      changes {
        id
        area
      }
    }
  }
`;

type Fixture = { organizationId: string; rootId: string; childId: string };

describe('memberships change feed', () => {
  let app: INestApplication;
  let db: Database;
  let testUserId: string;

  const createFixture = async (): Promise<Fixture> => {
    const { organization, type } = await createOrganizationWithType(
      db,
      `Memberships Feed Org ${crypto.randomUUID()}`,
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
    return {
      organizationId: organization.id,
      rootId: root.id,
      childId: child.id,
    };
  };

  /** A user with a membership (and optional permission role) in one unit. */
  const createMember = async (
    fixture: Fixture,
    unitId: string,
    keys: PermissionKey[],
  ) => {
    const user = await createUser(db);
    const membership = await addMembership(db, user.id, unitId);
    if (keys.length > 0) {
      const role = await createRole(db, {
        organizationId: fixture.organizationId,
      });
      for (const key of keys) {
        const permission = await db.query.permissions.findFirst({
          where: { key },
        });
        if (!permission) throw new Error(`Missing seeded permission ${key}`);
        await grantPermissionToRole(db, {
          roleId: role.id,
          permissionId: permission.id,
        });
      }
      await assignRoleToMembership(db, {
        membershipId: membership.id,
        roleId: role.id,
      });
    }
    return user;
  };

  const insertEntry = async (values: {
    organizationUnitId: string;
    userId: string;
  }) => {
    const [entry] = await db
      .insert(schema.changeFeedEntries)
      .values({ area: ChangeArea.MEMBERSHIPS, ...values })
      .returning();
    if (!entry) throw new Error('Failed to insert change feed entry');
    return entry;
  };

  const poll = async (header: string) => {
    const data = await graphqlRequestRequiringData<{
      changesSince: { changes: Array<{ id: string; area: string }> };
    }>(
      app,
      {
        query: CHANGES_SINCE,
        variables: {},
        headers: { 'x-organization-unit-id': header },
      },
      'changesSince',
    );
    return data.changesSince;
  };

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db as unknown as Database;
    testUserId = context.testUserId;
  });

  afterEach(() => {
    setAuthMockUserId(testUserId);
  });

  it('records a memberships entry with unit and user on insert, update and delete', async () => {
    const fixture = await createFixture();
    const member = await createUser(db);

    const membership = await addMembership(db, member.id, fixture.rootId);
    await db
      .update(schema.memberships)
      .set({ idVerifiedAt: new Date() })
      .where(eq(schema.memberships.id, membership.id));
    await db
      .delete(schema.memberships)
      .where(eq(schema.memberships.id, membership.id));

    const entries = await db
      .select()
      .from(schema.changeFeedEntries)
      .where(
        and(
          eq(schema.changeFeedEntries.organizationUnitId, fixture.rootId),
          eq(schema.changeFeedEntries.area, ChangeArea.MEMBERSHIPS),
          eq(schema.changeFeedEntries.userId, member.id),
        ),
      );

    expect(entries).toHaveLength(3);
    for (const entry of entries) {
      expect(entry.area).toBe(ChangeArea.MEMBERSHIPS);
      expect(entry.organizationUnitId).toBe(fixture.rootId);
      expect(entry.userId).toBe(member.id);
    }
  });

  it('returns memberships entries to a volunteer:view admin, including a child unit', async () => {
    const fixture = await createFixture();
    const admin = await createMember(fixture, fixture.rootId, [
      PermissionKey.VOLUNTEER_VIEW,
    ]);
    const otherUser = await createUser(db);

    const rootEntry = await insertEntry({
      organizationUnitId: fixture.rootId,
      userId: otherUser.id,
    });
    const childEntry = await insertEntry({
      organizationUnitId: fixture.childId,
      userId: otherUser.id,
    });

    setAuthMockUserId(admin.id);
    const feed = await poll(fixture.rootId);
    const ids = feed.changes.map((change) => change.id);

    expect(ids).toContain(String(rootEntry.id));
    expect(ids).toContain(String(childEntry.id));
    expect(feed.changes).toContainEqual({
      id: String(rootEntry.id),
      area: 'MEMBERSHIPS',
    });
  });

  it("hides memberships unit entries without volunteer:view but keeps the member's own", async () => {
    const fixture = await createFixture();
    const member = await createMember(fixture, fixture.rootId, []);
    const otherUser = await createUser(db);

    const unitEntry = await insertEntry({
      organizationUnitId: fixture.rootId,
      userId: otherUser.id,
    });
    const ownEntry = await insertEntry({
      organizationUnitId: fixture.rootId,
      userId: member.id,
    });

    setAuthMockUserId(member.id);
    const feed = await poll(fixture.rootId);
    const ids = feed.changes.map((change) => change.id);

    expect(ids).not.toContain(String(unitEntry.id));
    expect(ids).toContain(String(ownEntry.id));
  });
});
