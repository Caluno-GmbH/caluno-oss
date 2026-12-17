import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Event } from '../../event/models/event.model';
import { createPaginatedResponseType } from '../../graphql/paginated-response.model';
import { PublicOrganization } from '../../organization/models/public-organization.model';
import { PublicOrganizationUnit } from '../../organization/models/public-organization-unit.model';
import { type FocalPoint, FocalPointModel } from '../../shared/focal-point';
import { ReimbursementTypeKey } from '../../shared/reimbursement-type-key';
import { PublicUser } from '../../user/models/public-user.model';
import { ShiftVisibility } from '../enums';
import type { ShiftInstance } from './shift-instance.model';
import { ShiftInstance as ShiftInstanceModel } from './shift-instance.model';

@ObjectType()
export class Shift {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  title!: string;

  @Field(() => String)
  slug!: string;

  @Field(() => String, { nullable: true })
  instructions?: string | null;

  @Field(() => PublicOrganization)
  organization!: PublicOrganization;

  @Field(() => PublicOrganizationUnit)
  organizationUnit!: PublicOrganizationUnit;

  @Field(() => ID)
  organizationUnitId!: string;

  @Field(() => PublicUser, { nullable: true })
  createdBy?: PublicUser | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Creator's email. Only returned to users with volunteer:view in the shift's unit.",
  })
  createdByEmail?: string | null;

  @Field(() => String, { nullable: true })
  location?: string | null;

  @Field(() => String, { nullable: true })
  imageUrl?: string | null;

  @Field(() => FocalPointModel, { nullable: true })
  imageFocalPoint?: FocalPoint | null;

  @Field(() => ShiftVisibility)
  visibility!: ShiftVisibility;

  @Field(() => Int, { nullable: true })
  maxVolunteers?: number | null;

  @Field(() => Int, { nullable: true })
  minVolunteers?: number | null;

  @Field(() => Boolean)
  joinRequiresApproval!: boolean;

  @Field(() => String, { nullable: true })
  rrule?: string | null;

  // Which Pauschalentyp compensates volunteers for this shift, if any. Null
  // means the shift is unpaid. Intentionally exposes only the key — never
  // the rate/limit amounts — to volunteer-facing invite surfaces.
  @Field(() => ReimbursementTypeKey, { nullable: true })
  reimbursementTypeKey?: ReimbursementTypeKey | null;

  @Field(() => Event, { nullable: true })
  event?: Event | null;

  @Field(() => Date)
  originalStartsAt!: Date;

  @Field(() => Int)
  durationMinutes!: number;

  @Field(() => Boolean)
  isDeleted!: boolean;

  @Field(() => Int)
  requiredFormsCount!: number;

  @Field(() => Date)
  createdAt!: Date;

  @Field(() => [ShiftInstanceModel])
  instances!: ShiftInstance[];
}

export const ShiftPaginatedResponse = createPaginatedResponseType<Shift>(
  Shift,
  'Shift',
);

export type ShiftPaginatedResponse = InstanceType<
  typeof ShiftPaginatedResponse
>;
