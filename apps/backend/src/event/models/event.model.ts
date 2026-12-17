import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { createPaginatedResponseType } from '../../graphql/paginated-response.model';
import { JoinStatus } from '../../shared/enums/join-status.enum';
import { type FocalPoint, FocalPointModel } from '../../shared/focal-point';
import { Shift } from '../../shift/models/shift.model';
import { PublicUser } from '../../user/models/public-user.model';
import { EventInviteStatus } from '../enums';

@ObjectType()
export class Event {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  title!: string;

  @Field(() => String, { nullable: true })
  description!: string | null;

  @Field(() => String)
  slug!: string;

  @Field(() => String, { nullable: true })
  location?: string | null;

  @Field(() => String, { nullable: true })
  coverUrl?: string | null;

  @Field(() => FocalPointModel, { nullable: true })
  coverFocalPoint?: FocalPoint | null;

  @Field(() => String, { nullable: true })
  coverImageUrl?: string | null;

  @Field(() => ID)
  organizationUnitId!: string;

  @Field(() => PublicUser, { nullable: true })
  organizer?: PublicUser | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Organizer's email. Only returned to users with volunteer:view in the event's unit.",
  })
  organizerEmail?: string | null;

  @Field(() => Date)
  startsAt!: Date;

  @Field(() => Date)
  endsAt!: Date;

  @Field(() => Boolean)
  joinRequiresApproval!: boolean;

  @Field(() => Boolean)
  isDeleted!: boolean;

  @Field(() => Int)
  shiftsCount!: number;

  @Field(() => Int)
  requiredFormsCount!: number;

  @Field(() => Int)
  signedUpCount!: number;

  @Field(() => JoinStatus)
  myJoinStatus!: JoinStatus;

  @Field(() => EventInviteStatus, { nullable: true })
  myInviteStatus?: EventInviteStatus | null;

  @Field(() => [Shift])
  shifts!: Shift[];

  @Field(() => Date)
  createdAt!: Date;
}

export const EventPaginatedResponse = createPaginatedResponseType<Event>(
  Event,
  'Event',
);

export type EventPaginatedResponse = InstanceType<
  typeof EventPaginatedResponse
>;
