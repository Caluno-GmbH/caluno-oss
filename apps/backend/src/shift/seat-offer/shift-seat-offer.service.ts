import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, lte, ne } from 'drizzle-orm';
import type { Database } from '../../database/database.module';
import { DATABASE_CONNECTION } from '../../database/database-connection';
import * as schema from '../../database/schema';
import {
  ConflictGraphQLError,
  NotFoundGraphQLError,
} from '../../graphql/errors';
import { NotificationService } from '../../notification/notification.service';
import type { ShiftInstanceSeatOfferKind } from '../../notification/payloads/shift-instance-seat-offer.payload';
import { ShiftInviteStatus } from '../enums';
import type { ShiftEntity } from '../schemas/shift.schema';
import type { ShiftInstanceEntity } from '../schemas/shift-instance.schema';
import type { ShiftInstanceInviteEntity } from '../schemas/shift-instance-invite.schema';
import { canOfferSeatAt, SEAT_OFFER_CUTOFF_MS } from './seat-offer';

type InstanceWithMaster = ShiftInstanceEntity & { master: ShiftEntity };

export interface SeatTakeoverResult {
  offererUserId: string;
  previousTakerStatus: ShiftInviteStatus | null;
}

/**
 * A volunteer can offer their seat instead of cancelling (VOLI-1203). They
 * stay JOINED until someone takes over, so the seat count never changes and
 * no waitlist or "volunteer left" email fires until the handover.
 */
@Injectable()
export class ShiftSeatOfferService {
  private readonly logger = new Logger(ShiftSeatOfferService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
    private readonly notificationService: NotificationService,
  ) {}

  async offer(
    userId: string,
    instance: InstanceWithMaster,
    joinRequiresApproval: boolean,
    now: Date = new Date(),
  ): Promise<ShiftInstanceInviteEntity> {
    if (joinRequiresApproval) {
      throw new ConflictGraphQLError(
        'Seats cannot be offered when joining needs approval',
      );
    }
    if (!canOfferSeatAt(instance.actualStartsAt, now)) {
      throw new ConflictGraphQLError('It is too late to offer this seat');
    }

    const invite = await this.findJoinedInvite(instance.id, userId);
    if (invite.seatOfferedAt) {
      return invite;
    }

    const [updated] = await this.db
      .update(schema.shiftInstanceInvites)
      .set({ seatOfferedAt: now })
      .where(eq(schema.shiftInstanceInvites.id, invite.id))
      .returning();

    void this.notifyWaitlist(instance);
    return updated;
  }

  async withdraw(
    userId: string,
    instanceId: string,
  ): Promise<ShiftInstanceInviteEntity> {
    const invite = await this.findJoinedInvite(instanceId, userId);
    if (!invite.seatOfferedAt) {
      return invite;
    }

    const [updated] = await this.db
      .update(schema.shiftInstanceInvites)
      .set({ seatOfferedAt: null })
      .where(eq(schema.shiftInstanceInvites.id, invite.id))
      .returning();
    return updated;
  }

  /** Whether another volunteer currently has an open offer to take over. */
  async hasOpenOffer(
    instance: InstanceWithMaster,
    excludeUserId: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    if (!canOfferSeatAt(instance.actualStartsAt, now)) {
      return false;
    }

    const [offer] = await this.db
      .select({ id: schema.shiftInstanceInvites.id })
      .from(schema.shiftInstanceInvites)
      .where(this.openOfferWhere(instance.id, excludeUserId))
      .limit(1);
    return !!offer;
  }

  /**
   * Moves the oldest open offer on the instance to `takerUserId` under a row
   * lock, so two volunteers cannot take the same seat. Returns null when no
   * offer is open (or the last one was just taken by a concurrent request).
   */
  async takeOver(
    takerUserId: string,
    instance: InstanceWithMaster,
    now: Date = new Date(),
  ): Promise<SeatTakeoverResult | null> {
    if (!canOfferSeatAt(instance.actualStartsAt, now)) {
      return null;
    }

    const result = await this.db.transaction(async (tx) => {
      await tx
        .select({ id: schema.shiftInstances.id })
        .from(schema.shiftInstances)
        .where(eq(schema.shiftInstances.id, instance.id))
        .for('update');

      const [offer] = await tx
        .select()
        .from(schema.shiftInstanceInvites)
        .where(this.openOfferWhere(instance.id, takerUserId))
        .orderBy(asc(schema.shiftInstanceInvites.seatOfferedAt))
        .limit(1);

      if (!offer) {
        return null;
      }

      const [existing] = await tx
        .select({ status: schema.shiftInstanceInvites.status })
        .from(schema.shiftInstanceInvites)
        .where(
          and(
            eq(schema.shiftInstanceInvites.instanceId, instance.id),
            eq(schema.shiftInstanceInvites.userId, takerUserId),
          ),
        );

      await tx
        .update(schema.shiftInstanceInvites)
        .set({
          status: ShiftInviteStatus.VOLUNTEER_CANCELLED,
          seatOfferedAt: null,
          remindedAt: null,
        })
        .where(eq(schema.shiftInstanceInvites.id, offer.id));

      await tx
        .insert(schema.shiftInstanceInvites)
        .values({
          instanceId: instance.id,
          userId: takerUserId,
          status: ShiftInviteStatus.JOINED,
        })
        .onConflictDoUpdate({
          target: [
            schema.shiftInstanceInvites.instanceId,
            schema.shiftInstanceInvites.userId,
          ],
          set: {
            status: ShiftInviteStatus.JOINED,
            seatOfferedAt: null,
            remindedAt: null,
          },
        });

      return {
        offererUserId: offer.userId,
        previousTakerStatus: existing?.status ?? null,
      };
    });

    if (result) {
      void this.notify('takenOver', instance, [result.offererUserId]);
      void this.notify('tookOver', instance, [takerUserId]);
    }
    return result;
  }

  private openOfferWhere(instanceId: string, excludeUserId: string) {
    return and(
      eq(schema.shiftInstanceInvites.instanceId, instanceId),
      eq(schema.shiftInstanceInvites.status, ShiftInviteStatus.JOINED),
      isNotNull(schema.shiftInstanceInvites.seatOfferedAt),
      ne(schema.shiftInstanceInvites.userId, excludeUserId),
    );
  }

  /** Open offers per instance, for discovery. Counts no identities. */
  async countOpenOffers(
    instanceIds: readonly string[],
    now: Date = new Date(),
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (instanceIds.length === 0) {
      return counts;
    }

    const rows = await this.db
      .select({ instanceId: schema.shiftInstanceInvites.instanceId })
      .from(schema.shiftInstanceInvites)
      .innerJoin(
        schema.shiftInstances,
        eq(schema.shiftInstances.id, schema.shiftInstanceInvites.instanceId),
      )
      .where(
        and(
          inArray(schema.shiftInstanceInvites.instanceId, [...instanceIds]),
          eq(schema.shiftInstanceInvites.status, ShiftInviteStatus.JOINED),
          isNotNull(schema.shiftInstanceInvites.seatOfferedAt),
          gt(
            schema.shiftInstances.actualStartsAt,
            new Date(now.getTime() + SEAT_OFFER_CUTOFF_MS),
          ),
        ),
      );

    for (const row of rows) {
      counts.set(row.instanceId, (counts.get(row.instanceId) ?? 0) + 1);
    }
    return counts;
  }

  /** The user's own open offers, keyed by instance. */
  async findOwnOffers(
    userId: string,
    instanceIds: readonly string[],
  ): Promise<Map<string, Date>> {
    const offers = new Map<string, Date>();
    if (instanceIds.length === 0) {
      return offers;
    }

    const rows = await this.db
      .select({
        instanceId: schema.shiftInstanceInvites.instanceId,
        seatOfferedAt: schema.shiftInstanceInvites.seatOfferedAt,
      })
      .from(schema.shiftInstanceInvites)
      .where(
        and(
          eq(schema.shiftInstanceInvites.userId, userId),
          inArray(schema.shiftInstanceInvites.instanceId, [...instanceIds]),
          isNotNull(schema.shiftInstanceInvites.seatOfferedAt),
        ),
      );

    for (const row of rows) {
      if (row.seatOfferedAt) {
        offers.set(row.instanceId, row.seatOfferedAt);
      }
    }
    return offers;
  }

  /**
   * Ends offers that reached the cutoff. The volunteer stays JOINED and gets
   * one email; clearing `seatOfferedAt` is what keeps it to one.
   */
  async expireDueOffers(now: Date = new Date()): Promise<{ expired: number }> {
    const due = await this.db
      .select({
        inviteId: schema.shiftInstanceInvites.id,
        userId: schema.shiftInstanceInvites.userId,
        instanceId: schema.shiftInstanceInvites.instanceId,
      })
      .from(schema.shiftInstanceInvites)
      .innerJoin(
        schema.shiftInstances,
        eq(schema.shiftInstances.id, schema.shiftInstanceInvites.instanceId),
      )
      .where(
        and(
          isNotNull(schema.shiftInstanceInvites.seatOfferedAt),
          lte(
            schema.shiftInstances.actualStartsAt,
            new Date(now.getTime() + SEAT_OFFER_CUTOFF_MS),
          ),
        ),
      );

    let expired = 0;
    for (const row of due) {
      const [cleared] = await this.db
        .update(schema.shiftInstanceInvites)
        .set({ seatOfferedAt: null })
        .where(
          and(
            eq(schema.shiftInstanceInvites.id, row.inviteId),
            isNotNull(schema.shiftInstanceInvites.seatOfferedAt),
          ),
        )
        .returning({ status: schema.shiftInstanceInvites.status });

      if (!cleared || cleared.status !== ShiftInviteStatus.JOINED) {
        continue;
      }
      expired += 1;

      const instance = await this.db.query.shiftInstances.findFirst({
        where: {
          id: row.instanceId,
          isCancelled: false,
          actualStartsAt: { gt: now },
        },
        with: { master: true },
      });
      if (instance && !instance.master.isDeleted) {
        await this.notify('expired', instance, [row.userId]);
      }
    }

    return { expired };
  }

  private async findJoinedInvite(
    instanceId: string,
    userId: string,
  ): Promise<ShiftInstanceInviteEntity> {
    const invite = await this.db.query.shiftInstanceInvites.findFirst({
      where: { instanceId, userId },
    });
    if (!invite) {
      throw new NotFoundGraphQLError('Shift instance invite not found');
    }
    if (invite.status !== ShiftInviteStatus.JOINED) {
      throw new ConflictGraphQLError(
        'Only a joined volunteer can offer a seat',
      );
    }
    return invite;
  }

  private async notifyWaitlist(instance: InstanceWithMaster): Promise<void> {
    try {
      const waitlisted = await this.db.query.shiftInstanceInvites.findMany({
        where: {
          instanceId: instance.id,
          status: ShiftInviteStatus.WAITLIST_JOINED,
        },
        columns: { userId: true },
      });
      if (waitlisted.length > 0) {
        await this.notify(
          'offered',
          instance,
          waitlisted.map((invite) => invite.userId),
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to notify waitlist of offered seat: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async notify(
    kind: ShiftInstanceSeatOfferKind,
    instance: InstanceWithMaster,
    recipientUserIds: string[],
  ): Promise<void> {
    const organizationUnit = await this.db.query.organizationUnits.findFirst({
      where: { id: instance.master.organizationUnitId },
      columns: { id: true, name: true },
    });
    if (!organizationUnit) {
      return;
    }

    this.notificationService.notifyShiftInstanceSeatOffer({
      kind,
      organizationUnitId: organizationUnit.id,
      organizationUnitName: organizationUnit.name,
      shiftId: instance.master.id,
      shiftTitle: instance.overrideTitle ?? instance.master.title,
      shiftLocation: instance.overrideLocation ?? instance.master.location,
      instanceId: instance.id,
      startsAt: instance.actualStartsAt,
      endsAt: instance.actualEndsAt,
      recipientUserIds,
    });
  }
}
