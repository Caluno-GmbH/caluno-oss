import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { JoinStatus } from '../../shared/enums/join-status.enum';
import { RequiredFormRef } from './organization-unit-required-form.model';
import { PublicOrganization } from './public-organization.model';

/**
 * Organization unit projection for anonymous and non-member callers. Never add
 * internal or personal fields here (legalRep, idVerificationEnabled, contact
 * person, phone); those stay on the member-only `OrganizationUnit`. Commercial
 * or internal organization flags stay on the member-only `Organization` and are
 * exposed here through `PublicOrganization`.
 */
@ObjectType()
export class PublicOrganizationUnit {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String)
  slug!: string;

  /** Not a GraphQL field: lets the `organization` field resolver load its parent. */
  organizationId!: string;

  @Field(() => String, { nullable: true })
  description?: string | null;

  @Field(() => String, { nullable: true })
  logoUrl?: string | null;

  @Field(() => String, { nullable: true })
  coverUrl?: string | null;

  @Field(() => String, { nullable: true })
  street?: string | null;

  @Field(() => String, { nullable: true })
  zipCode?: string | null;

  @Field(() => String, { nullable: true })
  city?: string | null;

  @Field(() => Int)
  memberCount!: number;

  @Field(() => Int)
  openShiftsCount!: number;

  @Field(() => JoinStatus)
  myMembershipState!: JoinStatus;

  @Field(() => PublicOrganization)
  organization!: PublicOrganization;

  @Field(() => [RequiredFormRef])
  requiredForms!: RequiredFormRef[];
}
