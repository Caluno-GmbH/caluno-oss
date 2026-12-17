import { Field, ID, ObjectType } from '@nestjs/graphql';

import { createPaginatedResponseType } from '../../graphql/paginated-response.model';
import { PublicOrganizationUnit } from './public-organization-unit.model';

@ObjectType()
export class Organization {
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

  @Field(() => Boolean)
  accountingEnabled!: boolean;

  // Public projection: the full unit carries contact person, phone, legal
  // representative and ID-verification flags that must not be reachable
  // through the anonymous `publicOrganizationUnit.organization` path.
  @Field(() => PublicOrganizationUnit)
  root!: PublicOrganizationUnit;

  @Field(() => [PublicOrganizationUnit])
  units!: PublicOrganizationUnit[];

  @Field(() => Date)
  createdAt!: Date;

  @Field(() => Date, { nullable: true })
  updatedAt?: Date | null;
}

export const OrganizationPaginatedResponse =
  createPaginatedResponseType<Organization>(Organization, 'Organization');

export type OrganizationPaginatedResponse = InstanceType<
  typeof OrganizationPaginatedResponse
>;
