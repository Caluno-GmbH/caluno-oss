import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Loader } from '../../graphql/decorators';
import { FormBlock } from '../models/form-block.model';
import { RequirementFormBlockRef } from '../models/requirement-form-block-ref.model';
import { RequirementFormLoader } from './requirement-form.loader';

@Resolver(() => RequirementFormBlockRef)
export class RequirementFormBlockRefFieldResolver {
  @AllowAnonymous()
  @ResolveField(() => FormBlock)
  async block(
    @Parent() ref: RequirementFormBlockRef,
    @Loader(RequirementFormLoader) loader: RequirementFormLoader,
  ): Promise<FormBlock> {
    return loader.blockById.load(ref.blockId);
  }
}
