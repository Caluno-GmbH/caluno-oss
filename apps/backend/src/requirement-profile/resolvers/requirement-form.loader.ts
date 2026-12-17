import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { RegisterLoader } from '../../graphql/interceptors';
import { FormBlockMapper } from '../mappers/form-block.mapper';
import { FormBlockFieldMapper } from '../mappers/form-block-field.mapper';
import { RequirementFormBlockRefMapper } from '../mappers/requirement-form-block-ref.mapper';
import type { FormBlock } from '../models/form-block.model';
import type { FormBlockField } from '../models/form-block-field.model';
import type { RequirementFormBlockRef } from '../models/requirement-form-block-ref.model';
import { FormBlockService, RequirementFormService } from '../services';

/** Batches the per-form / per-block field lookups of the form-builder queries. */
@RegisterLoader()
@Injectable({ scope: Scope.REQUEST })
export class RequirementFormLoader {
  constructor(
    private readonly requirementFormService: RequirementFormService,
    private readonly formBlockService: FormBlockService,
    private readonly requirementFormBlockRefMapper: RequirementFormBlockRefMapper,
    private readonly formBlockFieldMapper: FormBlockFieldMapper,
    private readonly formBlockMapper: FormBlockMapper,
  ) {}

  public readonly blockRefsByFormId = new DataLoader<
    string,
    RequirementFormBlockRef[]
  >(async (formIds) => {
    const refs = await this.requirementFormService.findBlockRefsByFormIds([
      ...formIds,
    ]);
    const byFormId = groupBy(refs, (ref) => ref.formId);
    return formIds.map((id) =>
      this.requirementFormBlockRefMapper.toArray(byFormId.get(id) ?? []),
    );
  });

  public readonly submissionCountByFormId = new DataLoader<string, number>(
    async (formIds) => {
      const counts =
        await this.requirementFormService.countSubmissionsByFormIds([
          ...formIds,
        ]);
      return formIds.map((id) => counts.get(id) ?? 0);
    },
  );

  public readonly fieldsByBlockId = new DataLoader<string, FormBlockField[]>(
    async (blockIds) => {
      const fields = await this.formBlockService.findFieldsByBlockIds([
        ...blockIds,
      ]);
      const byBlockId = groupBy(fields, (field) => field.blockId);
      return blockIds.map((id) =>
        this.formBlockFieldMapper.toArray(byBlockId.get(id) ?? []),
      );
    },
  );

  public readonly isEditableByBlockId = new DataLoader<string, boolean>(
    async (blockIds) => {
      const editable = await this.formBlockService.isEditableByBlockIds([
        ...blockIds,
      ]);
      return blockIds.map((id) => editable.get(id) ?? true);
    },
  );

  public readonly blockById = new DataLoader<string, FormBlock>(
    async (blockIds) => {
      const blocks = await this.formBlockService.findByIds([...blockIds]);
      const byId = new Map(blocks.map((block) => [block.id, block]));
      return blockIds.map((id) => {
        try {
          return this.formBlockMapper.toModelOrThrow(byId.get(id));
        } catch (error) {
          return error instanceof Error ? error : new Error(String(error));
        }
      });
    },
  );
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = grouped.get(k);
    if (list) list.push(item);
    else grouped.set(k, [item]);
  }
  return grouped;
}
