import { Field, ID, ObjectType } from '@nestjs/graphql';
import { createPaginatedResponseType } from '../../graphql/paginated-response.model';
import { OrganizationUnit } from '../../organization/models/organization-unit.model';
import { ReimbursementTypeKey } from '../../shared/reimbursement-type-key';
import { ShiftInstance } from '../../shift/models/shift-instance.model';
import { User } from '../../user/models/user.model';
import { TimeEntrySource } from '../enums/time-entry-source.enum';
import { TimeEntryStatus } from '../enums/time-entry-status.enum';

@ObjectType()
export class TimeEntry {
  @Field(() => ID)
  id!: string;

  @Field(() => Date)
  startedAt!: Date;

  @Field(() => Date, { nullable: true })
  endedAt?: Date | null;

  @Field(() => TimeEntryStatus)
  status!: TimeEntryStatus;

  @Field(() => TimeEntrySource, {
    nullable: true,
    description:
      'Where the entry came from; null for entries created before it was recorded.',
  })
  source?: TimeEntrySource | null;

  @Field(() => String, { nullable: true })
  notes?: string | null;

  @Field(() => ReimbursementTypeKey, { nullable: true })
  reimbursementTypeKey?: ReimbursementTypeKey | null;

  @Field(() => Date)
  createdAt!: Date;

  @Field(() => User, { nullable: true })
  createdBy?: User | null;

  @Field(() => User)
  volunteer!: User;

  @Field(() => ShiftInstance, { nullable: true })
  shiftInstance?: ShiftInstance | null;

  @Field(() => OrganizationUnit)
  organizationUnit!: OrganizationUnit;
}

export const TimeEntryPaginatedResponse =
  createPaginatedResponseType<TimeEntry>(TimeEntry, 'TimeEntry');

export type TimeEntryPaginatedResponse = InstanceType<
  typeof TimeEntryPaginatedResponse
>;
