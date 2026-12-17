import {
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

describe('Malformed uuid arguments', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await getGraphqlTestContext());
  });

  it('answers a non-uuid id on a public query as NOT_FOUND, not INTERNAL_SERVER_ERROR', async () => {
    const response = await graphqlRequest(app, {
      query: `{ publicOrganizationUnit(id: "NWE5YWE3YT") { id } }`,
    });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    expect(JSON.stringify(response)).not.toContain('Failed query');
  });
});
