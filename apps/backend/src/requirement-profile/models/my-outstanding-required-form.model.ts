import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { RequiredFormTargetType } from '../enums';
import { RequirementForm } from './requirement-form.model';

@ObjectType()
export class MyOutstandingRequiredForm {
  @Field(() => RequirementForm)
  form!: RequirementForm;

  @Field(() => Int)
  order!: number;

  @Field(() => RequiredFormTargetType)
  targetType!: RequiredFormTargetType;

  @Field(() => ID)
  targetId!: string;

  @Field(() => ID)
  organizationId!: string;

  @Field(() => String)
  organizationName!: string;

  @Field(() => ID)
  organizationUnitId!: string;

  @Field(() => String)
  organizationUnitName!: string;
}
