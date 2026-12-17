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
import type { Database } from '../src/database/database.module';
import { applyBunAuthMocks, setAuthMockUserId } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const CHECK_IN = `
  mutation CheckIn($shiftInstanceId: ID!) {
    checkIn(shiftInstanceId: $shiftInstanceId) { id }
  }
`;

const CHECK_OUT = `
  mutation CheckOut($shiftInstanceId: ID!) {
    checkOut(shiftInstanceId: $shiftInstanceId) { id }
  }
`;

describe('self check-in tenant scope', () => {
  let app: INestApplication;
  let db: Database;
  let testUserId: string;
  let unitId: string;
  let factories: typeof import('./factories/index.js');
  let orgFactories: typeof import('./factories/org.factory.js');

  beforeAll(async () => {
    factories = await import('./factories/index.js');
    orgFactories = await import('./factories/org.factory.js');
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    testUserId = context.testUserId;
    unitId = context.organizationUnitId;
  });

  afterEach(() => {
    setAuthMockUserId(testUserId);
  });

  const request = (query: string, shiftInstanceId: string) =>
    graphqlRequest<Record<string, { id: string } | null>>(app, {
      query,
      variables: { shiftInstanceId },
      headers: { 'x-organization-unit-id': unitId },
    });

  const createInstanceInOtherOrganization = async () => {
    const { unit } = await orgFactories.createOrganizationWithRootUnit(db);
    const shift = await factories.createShift(db, {
      organizationUnitId: unit.id,
    });
    const instance = await db.query.shiftInstances.findFirst({
      where: { masterId: shift.id },
    });
    if (!instance) throw new Error('Expected a shift instance');
    return instance;
  };

  for (const [name, mutation] of [
    ['checkIn', CHECK_IN],
    ['checkOut', CHECK_OUT],
  ] as const) {
    it(`${name} answers a non-member the same as a missing instance`, async () => {
      const instance = await createInstanceInOtherOrganization();
      const missingId = crypto.randomUUID();
      const outsider = await factories.createUser(db);
      setAuthMockUserId(outsider.id);

      const existing = await request(mutation, instance.id);
      const missing = await request(mutation, missingId);

      expect(existing.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
      expect(missing.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
      expect(existing.errors?.[0]?.message).toBe(
        `Shift instance with ID ${instance.id} not found`,
      );
      expect(missing.errors?.[0]?.message).toBe(
        `Shift instance with ID ${missingId} not found`,
      );
    });
  }
});
