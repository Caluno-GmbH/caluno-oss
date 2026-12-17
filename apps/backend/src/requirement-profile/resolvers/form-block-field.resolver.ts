import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Loader } from '../../graphql/decorators';
import { FormBlock } from '../models/form-block.model';
import { FormBlockField } from '../models/form-block-field.model';
import { RequirementFormLoader } from './requirement-form.loader';

@Resolver(() => FormBlock)
export class FormBlockFieldResolver {
  @AllowAnonymous()
  @ResolveField(() => [FormBlockField], { nullable: true })
  async fields(
    @Parent() block: FormBlock,
    @Loader(RequirementFormLoader) loader: RequirementFormLoader,
  ): Promise<FormBlockField[]> {
    return loader.fieldsByBlockId.load(block.id);
  }

  @AllowAnonymous()
  @ResolveField(() => Boolean)
  async isEditable(
    @Parent() block: FormBlock,
    @Loader(RequirementFormLoader) loader: RequirementFormLoader,
  ): Promise<boolean> {
    return loader.isEditableByBlockId.load(block.id);
  }
}
