import { Field, ID, ObjectType } from '@nestjs/graphql';

/**
 * Narrow user projection safe to expose across tenants and to anonymous
 * callers. Never add contact or account fields here (email, checkInId, locale,
 * notification preferences); expose those through permission-guarded fields.
 */
@ObjectType()
export class PublicUser {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String, { nullable: true })
  image?: string | null;
}
