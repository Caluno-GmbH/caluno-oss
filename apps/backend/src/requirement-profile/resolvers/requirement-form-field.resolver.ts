import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Loader } from '../../graphql/decorators';
import { RequirementForm } from '../models/requirement-form.model';
import { RequirementFormBlockRef } from '../models/requirement-form-block-ref.model';
import { RequirementFormLoader } from './requirement-form.loader';

@Resolver(() => RequirementForm)
export class RequirementFormFieldResolver {
  @AllowAnonymous()
  @ResolveField(() => [RequirementFormBlockRef], { nullable: true })
  async blockRefs(
    @Parent() form: RequirementForm,
    @Loader(RequirementFormLoader) loader: RequirementFormLoader,
  ): Promise<RequirementFormBlockRef[]> {
    return loader.blockRefsByFormId.load(form.id);
  }

  @ResolveField(() => Number)
  async submissionCount(
    @Parent() form: RequirementForm,
    @Loader(RequirementFormLoader) loader: RequirementFormLoader,
  ): Promise<number> {
    return loader.submissionCountByFormId.load(form.id);
  }
}
