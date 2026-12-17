import 'reflect-metadata';
import { beforeAll, describe, expect, it, setDefaultTimeout } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { OrganizationUnitDataService } from '../src/organization/organization-unit-data.service';
import {
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

setDefaultTimeout(20_000);

describe('OrganizationUnitDataService.listInclusiveAncestorUnitIds', () => {
  let db: Database;
  let service: OrganizationUnitDataService;
  let organizationId: string;
  let typeId: string;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    db = context.db;
    service = new OrganizationUnitDataService(db);
    const { organization, type } = await createOrganizationWithType(
      db,
      `Ancestors ${crypto.randomUUID()}`,
    );
    organizationId = organization.id;
    typeId = type.id;
  });

  const unit = (name: string, parentId?: string) =>
    createUnit(db, {
      organizationId,
      typeId,
      name: `${name}-${crypto.randomUUID()}`,
      parentId,
    });

  it('returns the unit and its ancestors, nearest first', async () => {
    const root = await unit('root');
    const mid = await unit('mid', root.id);
    const leaf = await unit('leaf', mid.id);

    expect(await service.listInclusiveAncestorUnitIds(leaf.id)).toEqual([
      leaf.id,
      mid.id,
      root.id,
    ]);
    expect(await service.listInclusiveAncestorUnitIds(root.id)).toEqual([
      root.id,
    ]);
  });

  it('returns an empty chain for an unknown unit', async () => {
    expect(
      await service.listInclusiveAncestorUnitIds(crypto.randomUUID()),
    ).toEqual([]);
  });

  it('stops on a cyclic parent chain', async () => {
    // One root per organization, so the cycle gets its own.
    const { organization, type } = await createOrganizationWithType(
      db,
      `Cycle ${crypto.randomUUID()}`,
    );
    const base = { organizationId: organization.id, typeId: type.id };
    const a = await createUnit(db, { ...base, name: 'a' });
    const b = await createUnit(db, { ...base, name: 'b', parentId: a.id });
    await db
      .update(schema.organizationUnits)
      .set({ parentId: b.id })
      .where(eq(schema.organizationUnits.id, a.id));

    expect(await service.listInclusiveAncestorUnitIds(a.id)).toEqual([
      a.id,
      b.id,
    ]);
  });
});
