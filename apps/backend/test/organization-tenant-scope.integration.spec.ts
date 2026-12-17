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
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const ORGANIZATION = `
  query Organization($id: String!) {
    organization(id: $id) { id name }
  }
`;

describe('organization tenant scope', () => {
  let app: INestApplication;
  let db: Database;
  let unitId: string;
  let organizationId: string;
  let orgFactories: typeof import('./factories/org.factory.js');

  beforeAll(async () => {
    orgFactories = await import('./factories/org.factory.js');
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    unitId = context.organizationUnitId;
    organizationId = context.organizationId;
  });

  const request = (id: string) =>
    graphqlRequest<{ organization: { id: string } | null }>(app, {
      query: ORGANIZATION,
      variables: { id },
      headers: { 'x-organization-unit-id': unitId },
    });

  it('returns the caller’s own organization', async () => {
    const response = await request(organizationId);

    expect(response.errors).toBeUndefined();
    expect(response.data?.organization?.id).toBe(organizationId);
  });

  it('answers another organization exactly like a missing one', async () => {
    const { organization } =
      await orgFactories.createOrganizationWithRootUnit(db);

    const foreign = await request(organization.id);
    const missing = await request(crypto.randomUUID());

    expect(foreign.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    expect(missing.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    expect(foreign.errors?.[0]?.message).toBe(missing.errors?.[0]?.message);
    expect(foreign.data?.organization ?? null).toBeNull();
  });
});
