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
import { PermissionKey } from '../src/auth/enums';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { applyBunAuthMocks, setAuthMockUserId } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

void PermissionKey.SHIFT_EDIT;

const CALL_OUTS_PAIR = `
  query PublicShiftInstanceCallOutsPair($a: ID!, $b: ID!) {
    a: publicShiftInstance(id: $a) { id callOuts { recipientCount } }
    b: publicShiftInstance(id: $b) { id callOuts { recipientCount } }
  }
`;

const CALL_OUTS = `
  query PublicShiftInstanceCallOuts($id: ID!) {
    publicShiftInstance(id: $id) {
      id
      callOuts { recipientCount sentBy { name } }
      lastCallOut { recipientCount sentBy { name } }
    }
  }
`;

type CallOutsResponse = {
  publicShiftInstance: {
    id: string;
    callOuts: Array<{ recipientCount: number }> | null;
    lastCallOut: { recipientCount: number } | null;
  } | null;
};

describe('shift instance call-out history tenant scope', () => {
  let app: INestApplication;
  let db: Database;
  let testUserId: string;
  let unitBId: string;
  let orgBId: string;
  let createShift: typeof import('./factories/index.js').createShift;
  let createUser: typeof import('./factories/index.js').createUser;
  let createOrganizationWithType: typeof import('./factories/org.factory.js').createOrganizationWithType;
  let createUnit: typeof import('./factories/org.factory.js').createUnit;

  const createInstanceWithCallOut = async (organizationUnitId: string) => {
    const manager = await createUser(db);
    const recipient = await createUser(db);
    const shift = await createShift(db, {
      organizationUnitId,
      createdById: manager.id,
    });
    const instance = await db.query.shiftInstances.findFirst({
      where: { masterId: shift.id },
    });
    if (!instance) throw new Error('Expected a shift instance');
    await db.insert(schema.shiftCallOutRecipients).values({
      instanceId: instance.id,
      recipientId: recipient.id,
      sentById: manager.id,
      sentAt: new Date(),
    });
    return instance;
  };

  const queryCallOuts = (instanceId: string, headerUnitId = unitBId) =>
    graphqlRequest<CallOutsResponse>(app, {
      query: CALL_OUTS,
      variables: { id: instanceId },
      headers: { 'x-organization-unit-id': headerUnitId },
    });

  beforeAll(async () => {
    ({ createShift, createUser } = await import('./factories/index.js'));
    ({ createOrganizationWithType, createUnit } = await import(
      './factories/org.factory.js'
    ));

    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    testUserId = context.testUserId;
    unitBId = context.organizationUnitId;
    orgBId = context.organizationId;
  });

  const createUnitInOrgB = async (parentId: string | null) => {
    const unitB = await db.query.organizationUnits.findFirst({
      where: { id: unitBId },
    });
    if (!unitB) throw new Error('Expected header unit');
    return createUnit(db, {
      organizationId: orgBId,
      typeId: unitB.typeId,
      name: `Unit ${crypto.randomUUID()}`,
      parentId,
    });
  };

  afterEach(() => {
    setAuthMockUserId(testUserId);
  });

  it('hides call-out history of another org instance when header is B', async () => {
    const orgA = await createOrganizationWithType(
      db,
      `Org A ${crypto.randomUUID()}`,
    );
    const unitA = await createUnit(db, {
      organizationId: orgA.organization.id,
      typeId: orgA.type.id,
      name: `Unit A ${crypto.randomUUID()}`,
    });
    const instance = await createInstanceWithCallOut(unitA.id);

    const response = await queryCallOuts(instance.id);

    expect(response.errors).toBeUndefined();
    expect(response.data?.publicShiftInstance?.id).toBe(instance.id);
    expect(response.data?.publicShiftInstance?.callOuts).toEqual([]);
    expect(response.data?.publicShiftInstance?.lastCallOut).toBeNull();
  });

  it('returns call-out history for an instance in the header unit', async () => {
    const instance = await createInstanceWithCallOut(unitBId);

    const response = await queryCallOuts(instance.id);

    expect(response.errors).toBeUndefined();
    expect(response.data?.publicShiftInstance?.callOuts).toHaveLength(1);
    expect(
      response.data?.publicShiftInstance?.lastCallOut?.recipientCount,
    ).toBe(1);
  });

  it('returns call-out history for an instance in a child of the header unit', async () => {
    const child = await createUnitInOrgB(unitBId);
    const instance = await createInstanceWithCallOut(child.id);

    const response = await queryCallOuts(instance.id);

    expect(response.errors).toBeUndefined();
    expect(response.data?.publicShiftInstance?.callOuts).toHaveLength(1);
  });

  it('hides call-out history of a sibling unit and the parent unit', async () => {
    const headerChild = await createUnitInOrgB(unitBId);
    const sibling = await createUnitInOrgB(unitBId);
    const siblingInstance = await createInstanceWithCallOut(sibling.id);
    const parentInstance = await createInstanceWithCallOut(unitBId);

    for (const instance of [siblingInstance, parentInstance]) {
      const response = await queryCallOuts(instance.id, headerChild.id);

      expect(response.errors).toBeUndefined();
      expect(response.data?.publicShiftInstance?.callOuts).toEqual([]);
      expect(response.data?.publicShiftInstance?.lastCallOut).toBeNull();
    }
  });

  it('scopes each instance separately when loaded in one request', async () => {
    const headerChild = await createUnitInOrgB(unitBId);
    const sibling = await createUnitInOrgB(unitBId);
    const own = await createInstanceWithCallOut(headerChild.id);
    const foreign = await createInstanceWithCallOut(sibling.id);

    const response = await graphqlRequest<{
      a: { callOuts: unknown[] } | null;
      b: { callOuts: unknown[] } | null;
    }>(app, {
      query: CALL_OUTS_PAIR,
      variables: { a: own.id, b: foreign.id },
      headers: { 'x-organization-unit-id': headerChild.id },
    });

    expect(response.errors).toBeUndefined();
    expect(response.data?.a?.callOuts).toHaveLength(1);
    expect(response.data?.b?.callOuts).toEqual([]);
  });
});
