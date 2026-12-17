import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { RegisterLoader } from '../../graphql/interceptors';
import { ShiftSeatOfferService } from './shift-seat-offer.service';

@RegisterLoader()
@Injectable({ scope: Scope.REQUEST })
export class ShiftSeatOfferLoader {
  constructor(private readonly seatOfferService: ShiftSeatOfferService) {}

  public readonly openOfferCountByInstanceId = new DataLoader<string, number>(
    async (instanceIds) => {
      const counts = await this.seatOfferService.countOpenOffers(instanceIds);
      return instanceIds.map((id) => counts.get(id) ?? 0);
    },
  );

  /** Keyed by `${instanceId}:${userId}`. */
  public readonly ownOfferByKey = new DataLoader<string, Date | null>(
    async (keys) => {
      const instancesByUser = new Map<string, string[]>();
      for (const key of keys) {
        const [instanceId, userId] = key.split(':');
        instancesByUser.set(userId, [
          ...(instancesByUser.get(userId) ?? []),
          instanceId,
        ]);
      }

      const offerByKey = new Map<string, Date>();
      for (const [userId, instanceIds] of instancesByUser) {
        const offers = await this.seatOfferService.findOwnOffers(
          userId,
          instanceIds,
        );
        for (const [instanceId, offeredAt] of offers) {
          offerByKey.set(`${instanceId}:${userId}`, offeredAt);
        }
      }
      return keys.map((key) => offerByKey.get(key) ?? null);
    },
  );
}
