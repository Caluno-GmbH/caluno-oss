import { Field, ID, ObjectType } from '@nestjs/graphql';

/**
 * Organization projection for anonymous and cross-tenant callers. Never add
 * commercial or internal fields here (`accountingEnabled`, `root`, `units`);
 * those stay on the member-only `Organization`.
 */
@ObjectType()
export class PublicOrganization {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String)
  slug!: string;

  @Field(() => String, { nullable: true })
  logoUrl?: string | null;

  @Field(() => String, { nullable: true })
  websiteUrl?: string | null;

  @Field(() => String, { nullable: true })
  contactEmail?: string | null;

  @Field(() => String, { nullable: true })
  phone?: string | null;

  @Field(() => String, { nullable: true })
  street?: string | null;

  @Field(() => String, { nullable: true })
  zipCode?: string | null;

  @Field(() => String, { nullable: true })
  city?: string | null;

  @Field(() => String, { nullable: true })
  description?: string | null;
}
