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
import type { Database } from '../src/database/database.module';
import { TenantScopeService } from '../src/organization/tenant-scope.service';
import {
  addMembership,
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import { createUser } from './factories/user.factory';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

type Verdict = 'in' | 'out';

/**
 * `assertUsersInScope` replaces a per-user loop of `assertUserInScope` in
 * request-time checks. It guards tenant isolation, so it must give the same
 * verdict as the single-user check for every membership shape.
 */
describe('TenantScopeService.assertUsersInScope vs assertUserInScope', () => {
  let app: INestApplication;
  let db: Database;
  let service: TenantScopeService;
  let headerUnitId: string;
  const users = new Map<string, { id: string; expected: Verdict }>();

  const verdictOf = async (run: () => Promise<void>): Promise<Verdict> => {
    try {
      await run();
      return 'in';
    } catch (error) {
      expect((error as Error).message).toMatch(/not found/i);
      return 'out';
    }
  };

  const seedUser = async (
    key: string,
    expected: Verdict,
    unitIds: string[],
  ) => {
    const user = await createUser(db);
    for (const unitId of unitIds) {
      await addMembership(db, user.id, unitId);
    }
    users.set(key, { id: user.id, expected });
  };

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    service = app.get(TenantScopeService, { strict: false });

    // root -> branch (header) -> leaf -> deepLeaf; root -> sibling
    const { organization, type } = await createOrganizationWithType(
      db,
      `Scope Org ${crypto.randomUUID()}`,
    );
    const unit = (name: string, parentId: string | null) =>
      createUnit(db, {
        organizationId: organization.id,
        typeId: type.id,
        name: `${name} ${crypto.randomUUID()}`,
        parentId,
      });
    const root = await unit('root', null);
    const branch = await unit('branch', root.id);
    const leaf = await unit('leaf', branch.id);
    const deepLeaf = await unit('deep', leaf.id);
    const sibling = await unit('sibling', root.id);
    const deletedLeaf = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `deleted ${crypto.randomUUID()}`,
      parentId: branch.id,
      deletedAt: new Date(),
    });
    headerUnitId = branch.id;

    const foreign = await createOrganizationWithType(
      db,
      `Foreign Org ${crypto.randomUUID()}`,
    );
    const foreignRoot = await createUnit(db, {
      organizationId: foreign.organization.id,
      typeId: foreign.type.id,
      name: `foreign ${crypto.randomUUID()}`,
    });

    await seedUser('header-unit', 'in', [branch.id]);
    await seedUser('child', 'in', [leaf.id]);
    await seedUser('grandchild', 'in', [deepLeaf.id]);
    await seedUser('sibling-and-leaf', 'in', [sibling.id, leaf.id]);
    await seedUser('many-in-scope', 'in', [branch.id, leaf.id, deepLeaf.id]);
    // Characterization: neither check filters on organization_units.deleted_at,
    // so a membership in a soft-deleted unit still counts as in scope. See the
    // note in the PR before changing this; both methods must change together.
    await seedUser('soft-deleted-unit-only', 'in', [deletedLeaf.id]);
    await seedUser('ancestor-only', 'out', [root.id]);
    await seedUser('sibling-only', 'out', [sibling.id]);
    await seedUser('foreign-only', 'out', [foreignRoot.id]);
    await seedUser('sibling-and-foreign', 'out', [sibling.id, foreignRoot.id]);
    await seedUser('no-membership', 'out', []);
  });

  it('gives the same verdict as the single-user check for every shape', async () => {
    for (const [key, { id, expected }] of users) {
      const single = await verdictOf(() =>
        service.assertUserInScope(headerUnitId, id),
      );
      const batch = await verdictOf(() =>
        service.assertUsersInScope(headerUnitId, [id]),
      );
      expect({ key, single }).toEqual({ key, single: expected });
      expect({ key, batch }).toEqual({ key, batch: expected });
    }
  });

  it('accepts a batch of only in-scope users', async () => {
    const ids = [...users.values()]
      .filter((user) => user.expected === 'in')
      .map((user) => user.id);
    await expect(
      service.assertUsersInScope(headerUnitId, ids),
    ).resolves.toBeUndefined();
  });

  it('rejects the whole batch if any single user is out of scope', async () => {
    const inIds = [...users.values()]
      .filter((user) => user.expected === 'in')
      .map((user) => user.id);
    for (const [key, { id, expected }] of users) {
      if (expected === 'in') continue;
      const verdict = await verdictOf(() =>
        service.assertUsersInScope(headerUnitId, [...inIds, id]),
      );
      expect({ key, verdict }).toEqual({ key, verdict: 'out' });
    }
  });

  it('rejects an unknown user id and ignores duplicates', async () => {
    const child = users.get('child')?.id as string;
    expect(
      await verdictOf(() =>
        service.assertUsersInScope(headerUnitId, [child, 'no-such-user']),
      ),
    ).toBe('out');
    await expect(
      service.assertUsersInScope(headerUnitId, [child, child]),
    ).resolves.toBeUndefined();
  });
});
