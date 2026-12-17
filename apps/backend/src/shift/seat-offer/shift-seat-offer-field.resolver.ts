import { Int, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { Loader } from '../../graphql/decorators';
import { ShiftInstance } from '../models/shift-instance.model';
import type { ShiftInstanceEntity } from '../schemas/shift-instance.schema';
import { ShiftSeatOfferLoader } from './shift-seat-offer.loader';

@Resolver(() => ShiftInstance)
export class ShiftSeatOfferFieldResolver {
  /** Seats someone offers to hand over; no identities, like filledCount. */
  @AllowAnonymous()
  @ResolveField(() => Int)
  async offeredSeatCount(
    @Parent() instance: ShiftInstanceEntity,
    @Loader(ShiftSeatOfferLoader) loader: ShiftSeatOfferLoader,
  ): Promise<number> {
    return loader.openOfferCountByInstanceId.load(instance.id);
  }

  @AllowAnonymous()
  @ResolveField(() => Date, { nullable: true })
  async mySeatOfferedAt(
    @Parent() instance: ShiftInstanceEntity,
    @Session() session: UserSession,
    @Loader(ShiftSeatOfferLoader) loader: ShiftSeatOfferLoader,
  ): Promise<Date | null> {
    if (!session?.user) {
      return null;
    }
    return loader.ownOfferByKey.load(`${instance.id}:${session.user.id}`);
  }
}
