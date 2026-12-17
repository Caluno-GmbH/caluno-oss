import { describe, expect, it, mock } from 'bun:test';
import type { FormBlockMapper } from '../mappers/form-block.mapper';
import type { FormBlockFieldMapper } from '../mappers/form-block-field.mapper';
import type { RequirementFormBlockRefMapper } from '../mappers/requirement-form-block-ref.mapper';
import type { FormBlockService, RequirementFormService } from '../services';
import { RequirementFormLoader } from './requirement-form.loader';

const arrayMapper = {
  toArray: (entities: unknown[]) => entities,
  toModelOrThrow: (entity: unknown) => {
    if (!entity) throw new Error('not found');
    return entity;
  },
};

function makeLoader(overrides: {
  refs?: { formId: string; id: string }[];
  fields?: { blockId: string; id: string }[];
  editable?: Map<string, boolean>;
  counts?: Map<string, number>;
  blocks?: { id: string }[];
}) {
  const findBlockRefsByFormIds = mock(async () => overrides.refs ?? []);
  const countSubmissionsByFormIds = mock(
    async () => overrides.counts ?? new Map<string, number>(),
  );
  const findFieldsByBlockIds = mock(async () => overrides.fields ?? []);
  const isEditableByBlockIds = mock(
    async () => overrides.editable ?? new Map<string, boolean>(),
  );
  const findByIds = mock(async () => overrides.blocks ?? []);
  const loader = new RequirementFormLoader(
    {
      findBlockRefsByFormIds,
      countSubmissionsByFormIds,
    } as unknown as RequirementFormService,
    {
      findFieldsByBlockIds,
      isEditableByBlockIds,
      findByIds,
    } as unknown as FormBlockService,
    arrayMapper as unknown as RequirementFormBlockRefMapper,
    arrayMapper as unknown as FormBlockFieldMapper,
    arrayMapper as unknown as FormBlockMapper,
  );
  return {
    loader,
    findBlockRefsByFormIds,
    countSubmissionsByFormIds,
    findFieldsByBlockIds,
    isEditableByBlockIds,
    findByIds,
  };
}

describe('RequirementFormLoader', () => {
  it('groups block refs per form in one query, keeping order', async () => {
    const { loader, findBlockRefsByFormIds } = makeLoader({
      refs: [
        { formId: 'f1', id: 'r1' },
        { formId: 'f2', id: 'r2' },
        { formId: 'f1', id: 'r3' },
      ],
    });

    const [f1, f2, f3] = await Promise.all([
      loader.blockRefsByFormId.load('f1'),
      loader.blockRefsByFormId.load('f2'),
      loader.blockRefsByFormId.load('f3'),
    ]);

    expect(findBlockRefsByFormIds).toHaveBeenCalledTimes(1);
    expect(f1.map((r) => (r as unknown as { id: string }).id)).toEqual([
      'r1',
      'r3',
    ]);
    expect(f2).toHaveLength(1);
    expect(f3).toEqual([]);
  });

  it('defaults submission count to 0 for forms without submissions', async () => {
    const { loader, countSubmissionsByFormIds } = makeLoader({
      counts: new Map([['f1', 4]]),
    });

    const [a, b] = await Promise.all([
      loader.submissionCountByFormId.load('f1'),
      loader.submissionCountByFormId.load('f2'),
    ]);

    expect(countSubmissionsByFormIds).toHaveBeenCalledTimes(1);
    expect([a, b]).toEqual([4, 0]);
  });

  it('groups fields per block in one query', async () => {
    const { loader, findFieldsByBlockIds } = makeLoader({
      fields: [
        { blockId: 'b1', id: 'x' },
        { blockId: 'b2', id: 'y' },
      ],
    });

    const [b1, b3] = await Promise.all([
      loader.fieldsByBlockId.load('b1'),
      loader.fieldsByBlockId.load('b3'),
    ]);

    expect(findFieldsByBlockIds).toHaveBeenCalledTimes(1);
    expect(b1).toHaveLength(1);
    expect(b3).toEqual([]);
  });

  it('resolves editability per block, defaulting to editable', async () => {
    const { loader, isEditableByBlockIds } = makeLoader({
      editable: new Map([['b1', false]]),
    });

    const [b1, b2] = await Promise.all([
      loader.isEditableByBlockId.load('b1'),
      loader.isEditableByBlockId.load('b2'),
    ]);

    expect(isEditableByBlockIds).toHaveBeenCalledTimes(1);
    expect([b1, b2]).toEqual([false, true]);
  });

  it('batches blockById and rejects only the missing block', async () => {
    const { loader, findByIds } = makeLoader({ blocks: [{ id: 'b1' }] });

    const [ok, missing] = await Promise.allSettled([
      loader.blockById.load('b1'),
      loader.blockById.load('nope'),
    ]);

    expect(findByIds).toHaveBeenCalledTimes(1);
    expect(ok.status).toBe('fulfilled');
    expect(missing.status).toBe('rejected');
  });
});
