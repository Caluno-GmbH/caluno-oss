import 'reflect-metadata';
import {
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { EventService } from '../src/event/event.service';
import { BadRequestGraphQLError } from '../src/graphql/errors/bad-request.error';
import { ShiftVisibility } from '../src/shift/enums';
import { ShiftService } from '../src/shift/shift.service';
import { FilePurpose, FileStatus, FileVisibility } from '../src/storage/enums';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

describe('image focal points', () => {
  let app: INestApplication;
  let db: Database;
  let organizationUnitId: string;
  let userId: string;
  let shiftService: ShiftService;
  let eventService: EventService;

  const uploadedImage = async (purpose: FilePurpose) => {
    const storageKey = `public/${organizationUnitId}/${crypto.randomUUID()}.png`;
    const [file] = await db
      .insert(schema.files)
      .values({
        storageKey,
        bucket: 'caluno',
        // Stored explicitly so URL resolution never needs storage env config,
        // which is absent when the whole repo's tests run from the root.
        publicUrl: `https://storage.test/${storageKey}`,
        visibility: FileVisibility.PUBLIC,
        purpose,
        mimeType: 'image/png',
        filename: 'cover.png',
        byteSize: 10,
        status: FileStatus.UPLOADED,
        uploadedByUserId: userId,
        organizationUnitId,
        uploadedAt: new Date(),
      })
      .returning();
    return file.id;
  };

  const inOneWeek = (hour: number) => {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    date.setHours(hour, 0, 0, 0);
    return date;
  };

  const shiftInput = () => ({
    title: 'Vorlesestunde',
    visibility: ShiftVisibility.ALL_MEMBERS,
    startsAt: inOneWeek(10),
    endsAt: inOneWeek(12),
  });

  beforeAll(async () => {
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    organizationUnitId = context.organizationUnitId;
    userId = context.testUserId;
    shiftService = app.get(ShiftService);
    eventService = app.get(EventService);
  });

  it('stores the focal point of a new shift image', async () => {
    const shift = await shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      imageFocalPoint: { x: 0.2, y: 0.3 },
    });

    expect(shift.imageFocalPoint).toEqual({ x: 0.2, y: 0.3 });
  });

  it('resets the focal point when the shift image is replaced', async () => {
    const shift = await shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      imageFocalPoint: { x: 0.2, y: 0.3 },
    });

    const updated = await shiftService.update(
      userId,
      shift.id,
      organizationUnitId,
      {
        ...shiftInput(),
        imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      },
    );

    expect(updated.imageFocalPoint).toBeNull();
  });

  it('copies image and focal point when duplicating without a new image', async () => {
    const source = await shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      imageFocalPoint: { x: 0.8, y: 0.1 },
    });

    const copy = await shiftService.duplicate(
      userId,
      organizationUnitId,
      source.id,
      shiftInput(),
    );

    expect(copy.imageUrl).toBe(source.imageUrl);
    expect(copy.imageFocalPoint).toEqual({ x: 0.8, y: 0.1 });
  });

  it('centres the copy when the point is reset while duplicating', async () => {
    const source = await shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      imageFocalPoint: { x: 0.8, y: 0.1 },
    });

    const copy = await shiftService.duplicate(
      userId,
      organizationUnitId,
      source.id,
      { ...shiftInput(), imageFocalPoint: null },
    );

    expect(copy.imageUrl).toBe(source.imageUrl);
    expect(copy.imageFocalPoint).toBeNull();
  });

  it('rejects coordinates outside the image', async () => {
    await expect(
      shiftService.create(userId, organizationUnitId, {
        ...shiftInput(),
        imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
        imageFocalPoint: { x: 1.5, y: 0.5 },
      }),
    ).rejects.toThrow(BadRequestGraphQLError);
  });

  const shiftWithPoint = async (point = { x: 0.2, y: 0.3 }) =>
    shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
      imageFocalPoint: point,
    });

  const reloadShift = (id: string) =>
    db.query.shifts.findFirst({ where: { id } });

  it('moves the focal point of a shift without touching the image', async () => {
    const shift = await shiftWithPoint();

    const updated = await shiftService.update(
      userId,
      shift.id,
      organizationUnitId,
      { imageFocalPoint: { x: 0.7, y: 0.6 } },
    );

    expect(updated.imageUrl).toBe(shift.imageUrl);
    expect(updated.imageFocalPoint).toEqual({ x: 0.7, y: 0.6 });
  });

  it('keeps the focal point when a shift update leaves the image untouched', async () => {
    const shift = await shiftWithPoint();

    const updated = await shiftService.update(
      userId,
      shift.id,
      organizationUnitId,
      { ...shiftInput(), title: 'Neuer Titel' },
    );

    expect(updated.title).toBe('Neuer Titel');
    expect(updated.imageUrl).toBe(shift.imageUrl);
    expect(updated.imageFocalPoint).toEqual({ x: 0.2, y: 0.3 });
  });

  it('resets the focal point when the shift image is cleared', async () => {
    const shift = await shiftWithPoint();

    const updated = await shiftService.update(
      userId,
      shift.id,
      organizationUnitId,
      { ...shiftInput(), imageFileId: null },
    );

    expect(updated.imageUrl).toBeNull();
    expect(updated.imageFocalPoint).toBeNull();
  });

  it('resets the focal point of a shift on an explicit null', async () => {
    const shift = await shiftWithPoint();

    const updated = await shiftService.update(
      userId,
      shift.id,
      organizationUnitId,
      { imageFocalPoint: null },
    );

    expect(updated.imageUrl).toBe(shift.imageUrl);
    expect(updated.imageFocalPoint).toBeNull();
  });

  it('does not keep a focal point on a shift without an image', async () => {
    const created = await shiftService.create(userId, organizationUnitId, {
      ...shiftInput(),
      imageFocalPoint: { x: 0.2, y: 0.3 },
    });
    expect(created.imageUrl).toBeNull();
    expect(created.imageFocalPoint).toBeNull();

    const updated = await shiftService.update(
      userId,
      created.id,
      organizationUnitId,
      { imageFocalPoint: { x: 0.6, y: 0.6 } },
    );
    expect(updated.imageFocalPoint).toBeNull();
  });

  it('does not keep a focal point on an event without a cover', async () => {
    const event = await eventService.create(userId, organizationUnitId, {
      title: 'Lesefest',
      startsAt: inOneWeek(9),
      endsAt: inOneWeek(18),
      coverFocalPoint: { x: 0.4, y: 0.6 },
    });
    expect(event.coverFocalPoint).toBeNull();

    const updated = await eventService.update(event.id, organizationUnitId, {
      coverFocalPoint: { x: 0.9, y: 0.9 },
    });
    expect(updated.coverFocalPoint).toBeNull();
  });

  describe('updating a shift instance', () => {
    const firstInstanceOf = async (masterId: string) => {
      const [instance] = await db.query.shiftInstances.findMany({
        where: { masterId },
        orderBy: { actualStartsAt: 'asc' },
      });
      return instance;
    };

    const instanceInput = () => ({
      title: 'Vorlesestunde',
      startsAt: inOneWeek(10),
      endsAt: inOneWeek(12),
    });

    it('moves the focal point of the master shift', async () => {
      const shift = await shiftWithPoint();
      const instance = await firstInstanceOf(shift.id);

      await shiftService.updateShiftInstance(
        instance.id,
        { ...instanceInput(), imageFocalPoint: { x: 0.9, y: 0.4 } },
        organizationUnitId,
      );

      const reloaded = await reloadShift(shift.id);
      expect(reloaded?.imageUrl).toBe(shift.imageUrl);
      expect(reloaded?.imageFocalPoint).toEqual({ x: 0.9, y: 0.4 });
    });

    it('keeps the focal point when the image is not part of the edit', async () => {
      const shift = await shiftWithPoint();
      const instance = await firstInstanceOf(shift.id);

      await shiftService.updateShiftInstance(
        instance.id,
        { ...instanceInput(), title: 'Neuer Titel' },
        organizationUnitId,
      );

      const reloaded = await reloadShift(shift.id);
      expect(reloaded?.title).toBe('Neuer Titel');
      expect(reloaded?.imageFocalPoint).toEqual({ x: 0.2, y: 0.3 });
    });

    it('resets the focal point when the image is replaced', async () => {
      const shift = await shiftWithPoint();
      const instance = await firstInstanceOf(shift.id);

      await shiftService.updateShiftInstance(
        instance.id,
        {
          ...instanceInput(),
          imageFileId: await uploadedImage(FilePurpose.SHIFT_IMAGE),
        },
        organizationUnitId,
      );

      const reloaded = await reloadShift(shift.id);
      expect(reloaded?.imageUrl).not.toBe(shift.imageUrl);
      expect(reloaded?.imageFocalPoint).toBeNull();
    });

    it('resets the focal point when the image is cleared', async () => {
      const shift = await shiftWithPoint();
      const instance = await firstInstanceOf(shift.id);

      await shiftService.updateShiftInstance(
        instance.id,
        { ...instanceInput(), imageFileId: null },
        organizationUnitId,
      );

      const reloaded = await reloadShift(shift.id);
      expect(reloaded?.imageUrl).toBeNull();
      expect(reloaded?.imageFocalPoint).toBeNull();
    });
  });

  const eventWithCover = async () =>
    eventService.create(userId, organizationUnitId, {
      title: 'Lesefest',
      startsAt: inOneWeek(9),
      endsAt: inOneWeek(18),
      coverFileId: await uploadedImage(FilePurpose.EVENT_IMAGE),
      coverFocalPoint: { x: 0.4, y: 0.6 },
    });

  it('resets the focal point when the event cover is replaced', async () => {
    const event = await eventWithCover();

    const updated = await eventService.update(event.id, organizationUnitId, {
      coverFileId: await uploadedImage(FilePurpose.EVENT_IMAGE),
    });

    expect(updated.coverUrl).not.toBe(event.coverUrl);
    expect(updated.coverFocalPoint).toBeNull();
  });

  it('resets the focal point when the event cover is cleared', async () => {
    const event = await eventWithCover();

    const updated = await eventService.update(event.id, organizationUnitId, {
      coverFileId: null,
    });

    expect(updated.coverUrl).toBeNull();
    expect(updated.coverFocalPoint).toBeNull();
  });

  it('keeps the event focal point when the cover is not part of the edit', async () => {
    const event = await eventWithCover();

    const updated = await eventService.update(event.id, organizationUnitId, {
      title: 'Lesefest 2',
    });

    expect(updated.title).toBe('Lesefest 2');
    expect(updated.coverUrl).toBe(event.coverUrl);
    expect(updated.coverFocalPoint).toEqual({ x: 0.4, y: 0.6 });
  });

  it('stores and updates the focal point of an event cover', async () => {
    const event = await eventService.create(userId, organizationUnitId, {
      title: 'Lesefest',
      startsAt: inOneWeek(9),
      endsAt: inOneWeek(18),
      coverFileId: await uploadedImage(FilePurpose.EVENT_IMAGE),
      coverFocalPoint: { x: 0.4, y: 0.6 },
    });
    expect(event.coverFocalPoint).toEqual({ x: 0.4, y: 0.6 });

    const moved = await eventService.update(event.id, organizationUnitId, {
      coverFocalPoint: { x: 0.9, y: 0.9 },
    });
    expect(moved.coverUrl).toBe(event.coverUrl);
    expect(moved.coverFocalPoint).toEqual({ x: 0.9, y: 0.9 });
  });
});
