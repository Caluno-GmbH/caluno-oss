import { Args, Context, ID, Query, Resolver } from '@nestjs/graphql';
import { PERMISSIONS } from '../../auth/constants';
import { Permissions } from '../../auth/decorators/permissions.decorator';
import type { AuthenticatedGraphQLContext } from '../../graphql/graphql.context';
import { VolunteerShiftActivity } from '../models/volunteer-shift-activity.model';
import { VolunteerActivityService } from '../services/volunteer-activity.service';

@Resolver(() => VolunteerShiftActivity)
export class VolunteerActivityQueryResolver {
  constructor(
    private readonly volunteerActivityService: VolunteerActivityService,
  ) {}

  @Permissions(PERMISSIONS.VOLUNTEER_VIEW)
  @Query(() => [VolunteerShiftActivity])
  async volunteerShiftActivity(
    @Args('volunteerId', { type: () => ID }) volunteerId: string,
    @Args('startsAfter', { type: () => Date }) startsAfter: Date,
    @Args('endsBefore', { type: () => Date }) endsBefore: Date,
    @Context() context: AuthenticatedGraphQLContext,
  ): Promise<VolunteerShiftActivity[]> {
    return this.volunteerActivityService.findForVolunteer(
      context.organizationUnitId,
      volunteerId,
      startsAfter,
      endsBefore,
    );
  }
}
