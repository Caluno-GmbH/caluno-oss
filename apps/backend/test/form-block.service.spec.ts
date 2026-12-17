import 'reflect-metadata';
import { beforeAll, describe, expect, it } from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type Database, DatabaseModule } from '../src/database/database.module';
import { DATABASE_CONNECTION } from '../src/database/database-connection';
import * as schema from '../src/database/schema';
import {
  BadRequestGraphQLError,
  NotFoundGraphQLError,
} from '../src/graphql/errors';
import { FieldType } from '../src/requirement-profile/enums';
import { FormBlockService } from '../src/requirement-profile/services/form-block.service';
import { PostHogService } from '../src/shared/observability/posthog.service';
import { FilePurpose, FileStatus, FileVisibility } from '../src/storage/enums';
import { FileService } from '../src/storage/services/file.service';
import { createUser } from './factories';
import {
  createOrganizationWithType,
  createUnit,
} from './factories/org.factory';
import {
  createFormSubmission,
  createRequirementForm,
} from './factories/requirement-form.factory';
import {
  closeTestingModuleAfterAll,
  ensureTestDatabase,
} from './helpers/ensure-test-database';

describe('FormBlockService gender profile field contract', () => {
  let moduleRef: TestingModule;
  let db: Database;
  let formBlockService: FormBlockService;

  closeTestingModuleAfterAll(() => moduleRef);
  beforeAll(async () => {
    await ensureTestDatabase();
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
    }).compile();
    db = moduleRef.get<Database>(DATABASE_CONNECTION);

    formBlockService = new FormBlockService(
      db,
      {} as FileService,
      { capture: () => {} } as unknown as PostHogService,
    );
  });

  const setupOrgWithBlock = async () => {
    const user = await createUser(db);
    const { organization, type } = await createOrganizationWithType(
      db,
      `Gender Contract Org ${crypto.randomUUID()}`,
    );
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    const { block, field } = await createRequirementForm(db, {
      organizationId: organization.id,
      organizationUnitId: unit.id,
      createdById: user.id,
    });
    return { user, organization, unit, block, field };
  };

  it('createField rejects a gender field with a non-choice type', async () => {
    const { user, unit, block } = await setupOrgWithBlock();

    await expect(
      formBlockService.createField(
        block.id,
        unit.id,
        { type: FieldType.TEXT, label: 'Gender', profileKey: 'gender' },
        user.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestGraphQLError);
  });

  it('createField rejects a gender field with custom options', async () => {
    const { user, unit, block } = await setupOrgWithBlock();

    await expect(
      formBlockService.createField(
        block.id,
        unit.id,
        {
          type: FieldType.SINGLE_CHOICE,
          label: 'Gender',
          profileKey: 'gender',
          options: ['Female'],
        },
        user.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestGraphQLError);
  });

  it('createField accepts a gender single-choice field without options', async () => {
    const { user, unit, block } = await setupOrgWithBlock();

    const updated = await formBlockService.createField(
      block.id,
      unit.id,
      { type: FieldType.SINGLE_CHOICE, label: 'Gender', profileKey: 'gender' },
      user.id,
    );

    const fields = await formBlockService.findFields(block.id);
    expect(fields.some((f) => f.profileKey === 'gender')).toBe(true);
    expect(updated.id).toBe(block.id);
  });

  it('create rejects a block containing a gender field with a non-choice type', async () => {
    const { user, organization, unit } = await setupOrgWithBlock();

    await expect(
      formBlockService.create(
        {
          organizationId: organization.id,
          title: `Block ${crypto.randomUUID()}`,
          fields: [
            { type: FieldType.TEXT, label: 'Gender', profileKey: 'gender' },
          ],
        },
        unit.id,
        user.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestGraphQLError);
  });

  it('updateField rejects binding an existing text field to gender', async () => {
    const { user, unit, field } = await setupOrgWithBlock();

    await expect(
      formBlockService.updateField(
        field.id,
        unit.id,
        { profileKey: 'gender' },
        user.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestGraphQLError);
  });

  it('updateField rejects adding options to an existing gender field', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const [genderField] = await db
      .insert(schema.formBlockFields)
      .values({
        blockId: block.id,
        type: 'SINGLE_CHOICE',
        label: 'Gender',
        profileKey: 'gender',
        options: [],
        fieldOrder: 1,
      })
      .returning();
    if (!genderField) throw new Error('Failed to create gender field');

    await expect(
      formBlockService.updateField(
        genderField.id,
        unit.id,
        { options: ['Female'] },
        user.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestGraphQLError);
  });

  it('updateField allows a label-only update on a gender field', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const [genderField] = await db
      .insert(schema.formBlockFields)
      .values({
        blockId: block.id,
        type: 'SINGLE_CHOICE',
        label: 'Gender',
        profileKey: 'gender',
        options: [],
        fieldOrder: 1,
      })
      .returning();
    if (!genderField) throw new Error('Failed to create gender field');

    await formBlockService.updateField(
      genderField.id,
      unit.id,
      { label: 'Gender identity' },
      user.id,
    );

    const updated = await db.query.formBlockFields.findFirst({
      where: { id: genderField.id },
    });
    expect(updated?.label).toBe('Gender identity');
    expect(updated?.profileKey).toBe('gender');
  });

  it('isEditableByBlockIds batches blocks and flags only submitted ones', async () => {
    const { user, organization, unit, block } = await setupOrgWithBlock();
    const other = await createRequirementForm(db, {
      organizationId: organization.id,
      organizationUnitId: unit.id,
      createdById: user.id,
    });
    const unreferenced = crypto.randomUUID();

    const before = await formBlockService.isEditableByBlockIds([
      block.id,
      other.block.id,
      unreferenced,
    ]);
    expect(before.get(block.id)).toBe(true);
    expect(before.get(other.block.id)).toBe(true);
    expect(before.get(unreferenced)).toBe(true);

    await createFormSubmission(db, {
      formId: other.form.id,
      userId: user.id,
      organizationUnitId: unit.id,
    });

    const after = await formBlockService.isEditableByBlockIds([
      block.id,
      other.block.id,
    ]);
    expect(after.get(block.id)).toBe(true);
    expect(after.get(other.block.id)).toBe(false);
    // Must agree with the single-block path.
    expect(await formBlockService.isEditable(other.block.id)).toBe(false);
  });

  it('findFieldsByBlockIds returns fields of many blocks ordered by fieldOrder', async () => {
    const { block, field, user, unit } = await setupOrgWithBlock();
    await formBlockService.createField(
      block.id,
      unit.id,
      { type: FieldType.TEXT, label: 'Second' },
      user.id,
    );

    const fields = await formBlockService.findFieldsByBlockIds([block.id]);
    expect(fields[0]?.id).toBe(field.id);
    expect(fields.length).toBeGreaterThanOrEqual(2);
    const orders = fields.map((f) => f.fieldOrder);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });
});

describe('FormBlockService document fields contract', () => {
  let moduleRef: TestingModule;
  let db: Database;
  let formBlockService: FormBlockService;

  closeTestingModuleAfterAll(() => moduleRef);
  beforeAll(async () => {
    await ensureTestDatabase();
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
    }).compile();
    db = moduleRef.get<Database>(DATABASE_CONNECTION);

    // Only the database-backed checks run here; storage, auth and analytics
    // are never touched by assertUploadedFilesInOrganization.
    const fileService = new FileService(
      db,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    formBlockService = new FormBlockService(db, fileService, {
      capture: () => {},
    } as unknown as PostHogService);
  });

  const setupOrgWithBlock = async () => {
    const user = await createUser(db);
    const { organization, type } = await createOrganizationWithType(
      db,
      `Document Contract Org ${crypto.randomUUID()}`,
    );
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    const { block } = await createRequirementForm(db, {
      organizationId: organization.id,
      organizationUnitId: unit.id,
      createdById: user.id,
    });
    return { user, organization, type, unit, block };
  };

  const insertFile = async (
    organizationUnitId: string,
    uploadedByUserId: string,
    overrides: { purpose?: FilePurpose; status?: FileStatus } = {},
  ) => {
    const id = crypto.randomUUID();
    const [file] = await db
      .insert(schema.files)
      .values({
        id,
        storageKey: `test/${id}`,
        bucket: 'test',
        visibility: FileVisibility.PRIVATE,
        purpose: overrides.purpose ?? FilePurpose.FORM_DOCUMENT,
        status: overrides.status ?? FileStatus.UPLOADED,
        mimeType: 'application/pdf',
        filename: 'code-of-conduct.pdf',
        uploadedByUserId,
        organizationUnitId,
      })
      .returning();
    if (!file) throw new Error('Failed to create file');
    return file.id;
  };

  const fileFromAnotherOrganization = async (
    overrides: { purpose?: FilePurpose; status?: FileStatus } = {},
  ) => {
    const user = await createUser(db);
    const { organization, type } = await createOrganizationWithType(
      db,
      `Foreign Document Org ${crypto.randomUUID()}`,
    );
    const unit = await createUnit(db, {
      organizationId: organization.id,
      typeId: type.id,
      name: 'root',
    });
    return insertFile(unit.id, user.id, overrides);
  };

  const insertDocumentField = async (
    blockId: string,
    documentFileIds: string[],
  ) => {
    const [field] = await db
      .insert(schema.formBlockFields)
      .values({
        blockId,
        type: 'DOCUMENT_ACKNOWLEDGEMENT',
        label: 'Code of Conduct',
        documentFileIds,
        fieldOrder: 1,
      })
      .returning();
    if (!field) throw new Error('Failed to create document field');
    return field;
  };

  const createDocumentField = (
    setup: Awaited<ReturnType<typeof setupOrgWithBlock>>,
    documentFileIds: string[],
  ) =>
    formBlockService.createField(
      setup.block.id,
      setup.unit.id,
      {
        type: FieldType.DOCUMENT_ACKNOWLEDGEMENT,
        label: 'Code of Conduct',
        documentFileIds,
      },
      setup.user.id,
    );

  const storedDocumentField = (blockId: string) =>
    db.query.formBlockFields.findFirst({
      where: { blockId, type: 'DOCUMENT_ACKNOWLEDGEMENT' },
    });

  const rejectionOf = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (error) {
      return error as Error;
    }
    throw new Error('Expected the call to be rejected');
  };

  it('createField stores multiple document file ids and validates each', async () => {
    const setup = await setupOrgWithBlock();
    const fileIds = [
      await insertFile(setup.unit.id, setup.user.id),
      await insertFile(setup.unit.id, setup.user.id),
    ];

    await createDocumentField(setup, fileIds);

    expect(
      (await storedDocumentField(setup.block.id))?.documentFileIds,
    ).toEqual(fileIds);
  });

  it('createField accepts a document uploaded in a sub-unit of the organization', async () => {
    const setup = await setupOrgWithBlock();
    const subUnit = await createUnit(db, {
      organizationId: setup.organization.id,
      typeId: setup.type.id,
      name: `sub ${crypto.randomUUID()}`,
      parentId: setup.unit.id,
    });
    const fileId = await insertFile(subUnit.id, setup.user.id);

    await createDocumentField(setup, [fileId]);

    expect(
      (await storedDocumentField(setup.block.id))?.documentFileIds,
    ).toEqual([fileId]);
  });

  it('createField rejects when any own document file has the wrong purpose', async () => {
    const setup = await setupOrgWithBlock();
    const good = await insertFile(setup.unit.id, setup.user.id);
    const bad = await insertFile(setup.unit.id, setup.user.id, {
      purpose: FilePurpose.PROFILE_PICTURE,
    });

    await expect(
      createDocumentField(setup, [good, bad]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(await storedDocumentField(setup.block.id)).toBeUndefined();
  });

  it('updateField replaces the whole document list', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const field = await insertDocumentField(block.id, [crypto.randomUUID()]);
    const replacement = [
      await insertFile(unit.id, user.id),
      await insertFile(unit.id, user.id),
    ];

    await formBlockService.updateField(
      field.id,
      unit.id,
      { documentFileIds: replacement },
      user.id,
    );

    const stored = await db.query.formBlockFields.findFirst({
      where: { id: field.id },
    });
    expect(stored?.documentFileIds).toEqual(replacement);
  });

  it('updateField clears documents with an empty list', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const field = await insertDocumentField(block.id, [crypto.randomUUID()]);

    await formBlockService.updateField(
      field.id,
      unit.id,
      { documentFileIds: [] },
      user.id,
    );

    const stored = await db.query.formBlockFields.findFirst({
      where: { id: field.id },
    });
    expect(stored?.documentFileIds).toEqual([]);
  });

  it('updateField keeps documents when input omits them', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const existing = [crypto.randomUUID()];
    const field = await insertDocumentField(block.id, existing);

    await formBlockService.updateField(
      field.id,
      unit.id,
      { label: 'Code of Conduct (updated)' },
      user.id,
    );

    const stored = await db.query.formBlockFields.findFirst({
      where: { id: field.id },
    });
    expect(stored?.documentFileIds).toEqual(existing);
    expect(stored?.label).toBe('Code of Conduct (updated)');
  });

  it('createField answers a foreign document exactly like a missing one', async () => {
    const setup = await setupOrgWithBlock();
    const foreign = await rejectionOf(
      createDocumentField(setup, [await fileFromAnotherOrganization()]),
    );
    const missing = await rejectionOf(
      createDocumentField(setup, [crypto.randomUUID()]),
    );

    expect(foreign).toBeInstanceOf(NotFoundGraphQLError);
    expect(missing).toBeInstanceOf(NotFoundGraphQLError);
    expect(foreign.message).toBe(missing.message);
    expect(await storedDocumentField(setup.block.id)).toBeUndefined();
  });

  it('createField never reveals the purpose or upload status of a foreign document', async () => {
    const setup = await setupOrgWithBlock();
    const wrongPurpose = await fileFromAnotherOrganization({
      purpose: FilePurpose.PROFILE_PICTURE,
    });
    const pending = await fileFromAnotherOrganization({
      status: FileStatus.PENDING,
    });

    await expect(
      createDocumentField(setup, [wrongPurpose]),
    ).rejects.toBeInstanceOf(NotFoundGraphQLError);
    await expect(createDocumentField(setup, [pending])).rejects.toBeInstanceOf(
      NotFoundGraphQLError,
    );
  });

  it('updateField rejects a document file from another organization', async () => {
    const { user, unit, block } = await setupOrgWithBlock();
    const existing = [crypto.randomUUID()];
    const field = await insertDocumentField(block.id, existing);
    const foreignFileId = await fileFromAnotherOrganization();

    await expect(
      formBlockService.updateField(
        field.id,
        unit.id,
        { documentFileIds: [foreignFileId] },
        user.id,
      ),
    ).rejects.toBeInstanceOf(NotFoundGraphQLError);

    const stored = await db.query.formBlockFields.findFirst({
      where: { id: field.id },
    });
    expect(stored?.documentFileIds).toEqual(existing);
  });

  it('create rejects a block whose fields use a document file from another organization', async () => {
    const { user, organization, unit } = await setupOrgWithBlock();
    const ownFileId = await insertFile(unit.id, user.id);
    const foreignFileId = await fileFromAnotherOrganization();
    const title = `Foreign Document Block ${crypto.randomUUID()}`;

    await expect(
      formBlockService.create(
        {
          organizationId: organization.id,
          title,
          fields: [
            {
              type: FieldType.DOCUMENT_ACKNOWLEDGEMENT,
              label: 'Own document',
              documentFileIds: [ownFileId],
            },
            {
              type: FieldType.DOCUMENT_ACKNOWLEDGEMENT,
              label: 'Code of Conduct',
              documentFileIds: [foreignFileId],
            },
          ],
        },
        unit.id,
        user.id,
      ),
    ).rejects.toBeInstanceOf(NotFoundGraphQLError);

    const block = await db.query.formBlocks.findFirst({
      where: { organizationId: organization.id, title },
    });
    expect(block).toBeUndefined();
  });
});
