import 'reflect-metadata';
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
  spyOn,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { ConflictGraphQLError } from '../src/graphql/errors';
import { NotificationService } from '../src/notification/notification.service';
import { ShiftInviteStatus } from '../src/shift/enums';
import { ShiftSeatOfferService } from '../src/shift/seat-offer/shift-seat-offer.service';
import { ShiftService } from '../src/shift/shift.service';
import {
  createShift,
  createShiftInstanceInvite,
  createUser,
} from './factories';
import { addMembership } from './factories/org.factory';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const HOUR_MS = 60 * 60 * 1000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Seat offers (VOLI-1203)', () => {
  let app: INestApplication;
  let db: Database;
  let organizationUnitId: string;
  let shiftService: ShiftService;
  let seatOfferService: ShiftSeatOfferService;
  let notificationService: NotificationService;

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    organizationUnitId = context.organizationUnitId;
    shiftService = app.get(ShiftService);
    seatOfferService = app.get(ShiftSeatOfferService);
    notificationService = app.get(NotificationService);
  });

  afterEach(() => {
    mock.restore();
  });

  const member = async () => {
    const user = await createUser(db);
    await addMembership(db, user.id, organizationUnitId);
    return user;
  };

  /** A one-seat occurrence held by `offerer`, starting `startsInHours` from now. */
  const setup = async (startsInHours = 72) => {
    const startsAt = new Date(Date.now() + startsInHours * HOUR_MS);
    const shift = await createShift(db, {
      organizationUnitId,
      maxVolunteers: 1,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 2 * HOUR_MS),
    });
    const instance = await db.query.shiftInstances.findFirst({
      where: { masterId: shift.id },
    });
    if (!instance) throw new Error('instance missing');
    const offerer = await member();
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: offerer.id,
      status: ShiftInviteStatus.JOINED,
    });
    return { shift, instance, offerer };
  };

  const inviteOf = (instanceId: string, userId: string) =>
    db.query.shiftInstanceInvites.findFirst({ where: { instanceId, userId } });

  it('keeps the volunteer joined and emails the waitlist', async () => {
    const { instance, offerer } = await setup();
    const waiting = await member();
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: waiting.id,
      status: ShiftInviteStatus.WAITLIST_JOINED,
    });
    const notify = spyOn(notificationService, 'notifyShiftInstanceSeatOffer');

    const invite = await shiftService.offerShiftInstanceSeat(
      offerer.id,
      instance.id,
    );

    expect(invite.status).toBe(ShiftInviteStatus.JOINED);
    expect(invite.seatOfferedAt).toBeInstanceOf(Date);
    await sleep(50);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0]).toMatchObject({
      kind: 'offered',
      recipientUserIds: [waiting.id],
    });
  });

  it('refuses an offer within five hours of the start', async () => {
    const { instance, offerer } = await setup(4);

    await expect(
      shiftService.offerShiftInstanceSeat(offerer.id, instance.id),
    ).rejects.toBeInstanceOf(ConflictGraphQLError);
  });

  it('refuses an offer when joining needs approval', async () => {
    const { shift, instance, offerer } = await setup();
    await db
      .update(schema.shifts)
      .set({ joinRequiresApproval: true })
      .where(eq(schema.shifts.id, shift.id));

    await expect(
      shiftService.offerShiftInstanceSeat(offerer.id, instance.id),
    ).rejects.toBeInstanceOf(ConflictGraphQLError);
  });

  it('withdraws an offer', async () => {
    const { instance, offerer } = await setup();
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);

    const invite = await shiftService.withdrawShiftInstanceSeatOffer(
      offerer.id,
      instance.id,
    );

    expect(invite.status).toBe(ShiftInviteStatus.JOINED);
    expect(invite.seatOfferedAt).toBeNull();
  });

  it('hands the seat over when someone joins the full occurrence', async () => {
    const { instance, offerer } = await setup();
    const waiting = await member();
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: waiting.id,
      status: ShiftInviteStatus.WAITLIST_JOINED,
    });
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);
    const taker = await member();
    const seatOffer = spyOn(
      notificationService,
      'notifyShiftInstanceSeatOffer',
    );
    const spotOpened = spyOn(
      notificationService,
      'notifyShiftInstanceWaitlistSpotOpened',
    );
    const volunteerLeft = spyOn(
      notificationService,
      'notifyShiftInstanceVolunteerLeft',
    );
    const coordinatorJoined = spyOn(
      notificationService,
      'notifyShiftInstanceJoined',
    );

    await shiftService.joinShiftInstance(taker.id, instance.id);
    await sleep(50);

    expect((await inviteOf(instance.id, taker.id))?.status).toBe(
      ShiftInviteStatus.JOINED,
    );
    const left = await inviteOf(instance.id, offerer.id);
    expect(left?.status).toBe(ShiftInviteStatus.VOLUNTEER_CANCELLED);
    expect(left?.seatOfferedAt).toBeNull();
    expect(
      (await shiftService.getFilledCounts([instance.id])).get(instance.id),
    ).toBe(1);
    const seatOfferPayloads = seatOffer.mock.calls.map(([payload]) => payload);
    expect(seatOfferPayloads).toContainEqual(
      expect.objectContaining({
        kind: 'takenOver',
        recipientUserIds: [offerer.id],
      }),
    );
    expect(seatOfferPayloads).toContainEqual(
      expect.objectContaining({
        kind: 'tookOver',
        recipientUserIds: [taker.id],
      }),
    );
    expect(spotOpened).not.toHaveBeenCalled();
    expect(volunteerLeft).not.toHaveBeenCalled();
    expect(coordinatorJoined).not.toHaveBeenCalled();
  });

  it('lets a waitlisted volunteer take over through the normal join request', async () => {
    const { instance, offerer } = await setup();
    const waiting = await member();
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: waiting.id,
      status: ShiftInviteStatus.WAITLIST_JOINED,
    });
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);

    await shiftService.requestJoinShiftInstance(waiting.id, instance.id);

    expect((await inviteOf(instance.id, waiting.id))?.status).toBe(
      ShiftInviteStatus.JOINED,
    );
    expect((await inviteOf(instance.id, offerer.id))?.status).toBe(
      ShiftInviteStatus.VOLUNTEER_CANCELLED,
    );
  });

  it('lets exactly one of two simultaneous joiners take the seat', async () => {
    const { instance, offerer } = await setup();
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);
    const first = await member();
    const second = await member();

    const originalHasOpenOffer =
      seatOfferService.hasOpenOffer.bind(seatOfferService);
    let waiting = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const hasOpenOffer = spyOn(
      seatOfferService,
      'hasOpenOffer',
    ).mockImplementation(async (...args) => {
      const open = await originalHasOpenOffer(...args);
      if (open) {
        waiting += 1;
        if (waiting === 2) release();
        await gate;
      }
      return open;
    });

    const results = await Promise.allSettled([
      shiftService.joinShiftInstance(first.id, instance.id),
      shiftService.joinShiftInstance(second.id, instance.id),
    ]);

    expect(hasOpenOffer).toHaveBeenCalledTimes(2);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected?.reason).toBeInstanceOf(ConflictGraphQLError);

    const statuses = [
      (await inviteOf(instance.id, first.id))?.status,
      (await inviteOf(instance.id, second.id))?.status,
    ];
    expect(statuses.filter((s) => s === ShiftInviteStatus.JOINED)).toHaveLength(
      1,
    );
    expect(statuses).not.toContain(ShiftInviteStatus.WAITLIST_JOINED);
    expect(
      (await shiftService.getFilledCounts([instance.id])).get(instance.id),
    ).toBe(1);
  });

  it('ends a cancelled offer with the cancellation', async () => {
    const { instance, offerer } = await setup();
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);

    await shiftService.updateShiftInstanceInviteStatus(
      offerer.id,
      instance.id,
      ShiftInviteStatus.VOLUNTEER_CANCELLED,
    );

    expect((await inviteOf(instance.id, offerer.id))?.seatOfferedAt).toBeNull();
  });

  it('records when the status last changed', async () => {
    const { instance, offerer } = await setup();
    const before = (await inviteOf(instance.id, offerer.id))?.statusChangedAt;
    await sleep(20);

    await shiftService.updateShiftInstanceInviteStatus(
      offerer.id,
      instance.id,
      ShiftInviteStatus.VOLUNTEER_CANCELLED,
    );

    const after = (await inviteOf(instance.id, offerer.id))?.statusChangedAt;
    expect(after?.getTime()).toBeGreaterThan(before?.getTime() ?? 0);
  });

  it('expires due offers once and keeps the volunteer joined', async () => {
    const { instance, offerer } = await setup();
    await db
      .update(schema.shiftInstanceInvites)
      .set({ seatOfferedAt: null })
      .where(isNotNull(schema.shiftInstanceInvites.seatOfferedAt));
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);
    const stale = await member();
    await createShiftInstanceInvite(db, {
      instanceId: instance.id,
      userId: stale.id,
      status: ShiftInviteStatus.VOLUNTEER_CANCELLED,
    });
    await db
      .update(schema.shiftInstanceInvites)
      .set({ seatOfferedAt: new Date() })
      .where(eq(schema.shiftInstanceInvites.userId, stale.id));
    const notify = spyOn(notificationService, 'notifyShiftInstanceSeatOffer');
    const nearCutoff = new Date(
      instance.actualStartsAt.getTime() - 4 * HOUR_MS,
    );

    const firstExpiry = await seatOfferService.expireDueOffers(nearCutoff);
    const secondExpiry = await seatOfferService.expireDueOffers(nearCutoff);
    expect(firstExpiry).toEqual({ expired: 1 });
    expect(secondExpiry).toEqual({ expired: 0 });
    await sleep(50);

    const invite = await inviteOf(instance.id, offerer.id);
    expect(invite?.status).toBe(ShiftInviteStatus.JOINED);
    expect(invite?.seatOfferedAt).toBeNull();
    const expired = notify.mock.calls.filter(
      ([payload]) =>
        payload.kind === 'expired' && payload.instanceId === instance.id,
    );
    expect(expired).toHaveLength(1);
  });

  it("finds only the user's own open offers", async () => {
    const { instance, offerer } = await setup();
    const other = await member();
    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);

    expect(
      (await seatOfferService.findOwnOffers(offerer.id, [instance.id])).has(
        instance.id,
      ),
    ).toBe(true);
    expect(
      (await seatOfferService.findOwnOffers(other.id, [instance.id])).size,
    ).toBe(0);
  });

  it('counts open offers without naming anyone', async () => {
    const { instance, offerer } = await setup();
    expect(
      (await seatOfferService.countOpenOffers([instance.id])).get(instance.id),
    ).toBeUndefined();

    await shiftService.offerShiftInstanceSeat(offerer.id, instance.id);

    expect(
      (await seatOfferService.countOpenOffers([instance.id])).get(instance.id),
    ).toBe(1);
  });
});
