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
import { applyBunAuthMocks, setAuthMockUserId } from './helpers/auth-mocks';
import { graphqlRequestRequiringData } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

// Keep a value import from auth so Bun loads @nestjs/common before nestjs-i18n.
void PermissionKey.REQUIREMENT_PROFILE_VIEW;

const MY_OUTSTANDING_REQUIRED_FORMS = `
  query MyOutstandingRequiredForms {
    myOutstandingRequiredForms {
      order
      targetType
      targetId
      organizationId
      organizationName
      organizationUnitId
      organizationUnitName
      form { id name }
    }
  }
`;

const MY_OUTSTANDING_REQUIRED_FORMS_COUNT = `
  query MyOutstandingRequiredFormsCount {
    myOutstandingRequiredFormsCount
  }
`;

type Response = {
  myOutstandingRequiredForms: Array<{
    order: number;
    targetType: string;
    targetId: string;
    organizationId: string;
    organizationName: string;
    organizationUnitId: string;
    organizationUnitName: string;
    form: { id: string; name: string };
  }>;
};

describe('myOutstandingRequiredForms', () => {
  let app: INestApplication;
  let db: Database;
  let testUserId: string;
  let factories: typeof import('./factories/index.js');
  let orgFactory: typeof import('./factories/org.factory.js');

  beforeAll(async () => {
    factories = await import('./factories/index.js');
    orgFactory = await import('./factories/org.factory.js');
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    testUserId = context.testUserId;
  });

  afterEach(() => {
    setAuthMockUserId(testUserId);
  });

  const setupMemberWithForm = async (formName: string) => {
    const user = await factories.createUser(db);
    const { organization, type } = await orgFactory.createOrganizationWithType(
      db,
      `Org ${crypto.randomUUID()}`,
    );
    const unit = await orgFactory.createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: `Unit ${crypto.randomUUID()}`,
    });
    await orgFactory.addMembership(db, user.id, unit.id);
    const { form } = await factories.createRequirementForm(db, {
      organizationId: organization.id,
      organizationUnitId: unit.id,
      createdById: user.id,
      name: formName,
    });
    await factories.setRequiredForms(db, {
      organizationUnitId: unit.id,
      formIds: [form.id],
    });
    return { user, organization, unit, form };
  };

  const query = (userId: string) => {
    setAuthMockUserId(userId);
    return graphqlRequestRequiringData<Response>(
      app,
      { query: MY_OUTSTANDING_REQUIRED_FORMS },
      'myOutstandingRequiredForms',
    );
  };

  it('returns only the session user’s outstanding forms', async () => {
    const a = await setupMemberWithForm('Form A');
    const b = await setupMemberWithForm('Form B');

    const forA = await query(a.user.id);
    expect(forA.myOutstandingRequiredForms).toEqual([
      {
        order: 0,
        targetType: 'ORGANIZATION_UNIT',
        targetId: a.unit.id,
        organizationId: a.organization.id,
        organizationName: a.organization.name,
        organizationUnitId: a.unit.id,
        organizationUnitName: a.unit.name,
        form: { id: a.form.id, name: 'Form A' },
      },
    ]);

    const forB = await query(b.user.id);
    expect(forB.myOutstandingRequiredForms.map((row) => row.form.id)).toEqual([
      b.form.id,
    ]);
  });

  it('returns an empty list once the form is submitted', async () => {
    const a = await setupMemberWithForm('Form A');
    await factories.createFormSubmission(db, {
      formId: a.form.id,
      userId: a.user.id,
      organizationUnitId: a.unit.id,
    });

    const result = await query(a.user.id);
    expect(result.myOutstandingRequiredForms).toEqual([]);
  });

  it('counts the session user’s outstanding forms without resolving them', async () => {
    const a = await setupMemberWithForm('Form A');
    const empty = await factories.createUser(db);

    const count = async (userId: string) => {
      setAuthMockUserId(userId);
      const data = await graphqlRequestRequiringData<{
        myOutstandingRequiredFormsCount: number;
      }>(
        app,
        { query: MY_OUTSTANDING_REQUIRED_FORMS_COUNT },
        'myOutstandingRequiredFormsCount',
      );
      return data.myOutstandingRequiredFormsCount;
    };

    expect(await count(a.user.id)).toBe(1);
    expect(await count(empty.id)).toBe(0);

    await factories.createFormSubmission(db, {
      formId: a.form.id,
      userId: a.user.id,
      organizationUnitId: a.unit.id,
    });
    expect(await count(a.user.id)).toBe(0);
  });
});
