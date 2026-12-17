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
import { PermissionKey } from '../src/auth/enums';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

// Keep a value import from auth so Bun loads @nestjs/common before nestjs-i18n.
void PermissionKey.REQUIREMENT_PROFILE_VIEW;

const FORM_BLOCK = `
  query FormBlock($id: String!) {
    formBlock(id: $id) { id }
  }
`;

const UPDATE_FORM_BLOCK = `
  mutation UpdateFormBlock($id: String!, $input: UpdateFormBlockInput!) {
    updateFormBlock(id: $id, input: $input) { id }
  }
`;

const CREATE_FORM_BLOCK_FIELD = `
  mutation CreateFormBlockField($blockId: String!, $input: CreateFormBlockFieldInput!) {
    createFormBlockField(blockId: $blockId, input: $input) { id }
  }
`;

const UPDATE_FORM_BLOCK_FIELD = `
  mutation UpdateFormBlockField($fieldId: String!, $input: UpdateFormBlockFieldInput!) {
    updateFormBlockField(fieldId: $fieldId, input: $input) { id }
  }
`;

const DELETE_FORM_BLOCK_FIELD = `
  mutation DeleteFormBlockField($fieldId: String!) {
    deleteFormBlockField(fieldId: $fieldId) { id }
  }
`;

describe('form block tenant scope', () => {
  let app: INestApplication;
  let db: Database;
  let unitId: string;
  let factories: typeof import('./factories/index.js');
  let orgFactories: typeof import('./factories/org.factory.js');

  beforeAll(async () => {
    factories = await import('./factories/index.js');
    orgFactories = await import('./factories/org.factory.js');
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    unitId = context.organizationUnitId;
  });

  const request = (query: string, variables: Record<string, unknown>) =>
    graphqlRequest<Record<string, { id: string } | null>>(app, {
      query,
      variables,
      headers: { 'x-organization-unit-id': unitId },
    });

  const createForeignBlockWithField = async () => {
    const { organization, unit } =
      await orgFactories.createOrganizationWithRootUnit(db);
    const user = await factories.createUser(db);
    const { block } = await factories.createRequirementForm(db, {
      organizationId: organization.id,
      organizationUnitId: unit.id,
      createdById: user.id,
    });
    const [field] = await db
      .insert(schema.formBlockFields)
      .values({
        blockId: block.id,
        type: 'TEXT',
        label: 'Foreign field',
        fieldOrder: 1,
      })
      .returning();
    if (!field) throw new Error('Failed to create form block field');
    return { block, field };
  };

  const expectSameNotFound = (
    foreign: Awaited<ReturnType<typeof request>>,
    missing: Awaited<ReturnType<typeof request>>,
  ) => {
    expect(foreign.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    expect(missing.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    expect(foreign.errors?.[0]?.message).toBe(missing.errors?.[0]?.message);
  };

  it('formBlock answers another organization’s block like a missing one', async () => {
    const { block } = await createForeignBlockWithField();

    const foreign = await request(FORM_BLOCK, { id: block.id });
    const missing = await request(FORM_BLOCK, { id: crypto.randomUUID() });

    expect(foreign.errors).toBeUndefined();
    expect(missing.errors).toBeUndefined();
    expect(foreign.data?.formBlock).toBeNull();
    expect(missing.data?.formBlock).toBeNull();
  });

  it('updateFormBlock answers another organization’s block like a missing one', async () => {
    const { block } = await createForeignBlockWithField();
    const input = { title: `Renamed ${crypto.randomUUID()}` };

    expectSameNotFound(
      await request(UPDATE_FORM_BLOCK, { id: block.id, input }),
      await request(UPDATE_FORM_BLOCK, { id: crypto.randomUUID(), input }),
    );
  });

  it('createFormBlockField answers another organization’s block like a missing one', async () => {
    const { block } = await createForeignBlockWithField();
    const input = { type: 'TEXT', label: 'Injected' };

    expectSameNotFound(
      await request(CREATE_FORM_BLOCK_FIELD, { blockId: block.id, input }),
      await request(CREATE_FORM_BLOCK_FIELD, {
        blockId: crypto.randomUUID(),
        input,
      }),
    );
  });

  it('updateFormBlockField answers another organization’s field like a missing one', async () => {
    const { field } = await createForeignBlockWithField();
    const input = { label: 'Renamed' };

    expectSameNotFound(
      await request(UPDATE_FORM_BLOCK_FIELD, { fieldId: field.id, input }),
      await request(UPDATE_FORM_BLOCK_FIELD, {
        fieldId: crypto.randomUUID(),
        input,
      }),
    );
  });

  it('deleteFormBlockField answers another organization’s field like a missing one', async () => {
    const { field } = await createForeignBlockWithField();

    expectSameNotFound(
      await request(DELETE_FORM_BLOCK_FIELD, { fieldId: field.id }),
      await request(DELETE_FORM_BLOCK_FIELD, { fieldId: crypto.randomUUID() }),
    );

    const stored = await db.query.formBlockFields.findFirst({
      where: { id: field.id },
    });
    expect(stored).toBeDefined();
  });
});
