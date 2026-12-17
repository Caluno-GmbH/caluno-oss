import { Field, ID, ObjectType } from '@nestjs/graphql';
import { ShiftInviteStatus } from '../enums';

/** One shift occurrence a volunteer was planned into (VOLI-1750). */
@ObjectType()
export class VolunteerShiftActivity {
  @Field(() => ID)
  shiftInstanceId!: string;

  @Field(() => String)
  title!: string;

  @Field(() => String, { nullable: true })
  location!: string | null;

  @Field(() => Date)
  startsAt!: Date;

  @Field(() => Date)
  endsAt!: Date;

  /** `JOINED` or `VOLUNTEER_CANCELLED`. */
  @Field(() => ShiftInviteStatus)
  inviteStatus!: ShiftInviteStatus;

  /** Whether a time entry exists for this volunteer on this occurrence. */
  @Field(() => Boolean)
  checkedIn!: boolean;
}
