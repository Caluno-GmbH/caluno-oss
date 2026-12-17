import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { PublicUserMapper } from '../../user/mappers/public-user.mapper';
import { PublicUser } from '../../user/models/public-user.model';
import { UserService } from '../../user/user.service';
import { ShiftInstanceCallOutSummary } from '../models/shift-instance-call-out.model';

type ShiftInstanceCallOutSummaryWithSender = ShiftInstanceCallOutSummary & {
  sentById: string;
};

@Resolver(() => ShiftInstanceCallOutSummary)
export class ShiftInstanceCallOutSummaryFieldResolver {
  constructor(
    private readonly userService: UserService,
    private readonly publicUserMapper: PublicUserMapper,
  ) {}

  @ResolveField(() => PublicUser)
  async sentBy(
    @Parent() summary: ShiftInstanceCallOutSummaryWithSender,
  ): Promise<PublicUser> {
    const sender = await this.userService.findByIdOrThrow(summary.sentById);
    return this.publicUserMapper.toModelOrThrow(sender);
  }
}
