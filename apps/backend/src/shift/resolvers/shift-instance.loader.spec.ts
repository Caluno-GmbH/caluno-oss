jest.mock('nanoid', () => ({
  customAlphabet: () => () => 'abcdefghijkl',
}));

import type { UserEntity } from '../../auth/schemas/auth.schema';
import type { OrganizationUnitDataService } from '../../organization/organization-unit-data.service';
import type { ShiftCallOutService } from '../services/shift-call-out.service';
import type { ShiftService } from '../shift.service';
import { ShiftInstanceLoader } from './shift-instance.loader';

const shiftCallOutServiceStub = {
  getCallOutHistory: jest.fn().mockResolvedValue(new Map()),
} as unknown as ShiftCallOutService;

const organizationUnitDataServiceStub = {
  listInclusiveDescendantUnitIds: jest.fn().mockResolvedValue([]),
} as unknown as OrganizationUnitDataService;

describe('ShiftInstanceLoader', () => {
  describe('myInvitedAtByKey', () => {
    it('returns the createdAt for a matching instance and user', async () => {
      const createdAt = new Date('2026-08-12T10:00:00Z');
      const findInviteStatusesForUser = jest
        .fn()
        .mockResolvedValue([
          { shiftInstanceId: 'instance-1', status: 'INVITED', createdAt },
        ]);
      const loader = new ShiftInstanceLoader(
        { findInviteStatusesForUser } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const result = await loader.myInvitedAtByKey.load('instance-1:user-1');

      expect(result).toEqual(createdAt);
      expect(findInviteStatusesForUser).toHaveBeenCalledWith('user-1', [
        'instance-1',
      ]);
    });

    it('returns null when the user has no invite for the instance', async () => {
      const findInviteStatusesForUser = jest.fn().mockResolvedValue([]);
      const loader = new ShiftInstanceLoader(
        { findInviteStatusesForUser } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const result = await loader.myInvitedAtByKey.load('instance-1:user-1');

      expect(result).toBeNull();
    });

    it('batches multiple loads for the same user into one service call', async () => {
      const createdAt1 = new Date('2026-08-01T00:00:00Z');
      const createdAt2 = new Date('2026-08-02T00:00:00Z');
      const findInviteStatusesForUser = jest.fn().mockResolvedValue([
        {
          shiftInstanceId: 'instance-1',
          status: 'INVITED',
          createdAt: createdAt1,
        },
        {
          shiftInstanceId: 'instance-2',
          status: 'INVITED',
          createdAt: createdAt2,
        },
      ]);
      const loader = new ShiftInstanceLoader(
        { findInviteStatusesForUser } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const [result1, result2] = await Promise.all([
        loader.myInvitedAtByKey.load('instance-1:user-1'),
        loader.myInvitedAtByKey.load('instance-2:user-1'),
      ]);

      expect(result1).toEqual(createdAt1);
      expect(result2).toEqual(createdAt2);
      expect(findInviteStatusesForUser).toHaveBeenCalledTimes(1);
      expect(findInviteStatusesForUser).toHaveBeenCalledWith('user-1', [
        'instance-1',
        'instance-2',
      ]);
    });
  });

  describe('timeEntriesByKey', () => {
    it('returns the entries for a matching org unit and instance', async () => {
      const entry = {
        id: 'entry-1',
        shiftInstanceId: 'instance-1',
        startedAt: new Date('2026-09-02T08:00:00.000Z'),
        endedAt: null,
      };
      const findTimeEntriesForInstances = jest.fn().mockResolvedValue([entry]);
      const loader = new ShiftInstanceLoader(
        { findTimeEntriesForInstances } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const result = await loader.timeEntriesByKey.load('ou-1:instance-1');

      expect(result).toEqual([entry]);
      expect(findTimeEntriesForInstances).toHaveBeenCalledWith(
        ['instance-1'],
        'ou-1',
      );
    });

    it('returns an empty array when the instance has no entries', async () => {
      const findTimeEntriesForInstances = jest.fn().mockResolvedValue([]);
      const loader = new ShiftInstanceLoader(
        { findTimeEntriesForInstances } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const result = await loader.timeEntriesByKey.load('ou-1:instance-1');

      expect(result).toEqual([]);
    });

    it('batches multiple instance loads into one service call, grouped correctly', async () => {
      const entryA = {
        id: 'entry-a',
        shiftInstanceId: 'instance-1',
        startedAt: new Date('2026-09-02T08:00:00.000Z'),
        endedAt: null,
      };
      const entryB = {
        id: 'entry-b',
        shiftInstanceId: 'instance-2',
        startedAt: new Date('2026-09-03T08:00:00.000Z'),
        endedAt: null,
      };
      const findTimeEntriesForInstances = jest
        .fn()
        .mockResolvedValue([entryA, entryB]);
      const loader = new ShiftInstanceLoader(
        { findTimeEntriesForInstances } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const [result1, result2] = await Promise.all([
        loader.timeEntriesByKey.load('ou-1:instance-1'),
        loader.timeEntriesByKey.load('ou-1:instance-2'),
      ]);

      expect(result1).toEqual([entryA]);
      expect(result2).toEqual([entryB]);
      expect(findTimeEntriesForInstances).toHaveBeenCalledTimes(1);
      expect(findTimeEntriesForInstances).toHaveBeenCalledWith(
        ['instance-1', 'instance-2'],
        'ou-1',
      );
    });

    it('scopes each org unit to its own service call', async () => {
      const entryA = {
        id: 'entry-a',
        shiftInstanceId: 'instance-1',
        startedAt: new Date('2026-09-02T08:00:00.000Z'),
        endedAt: null,
      };
      const findTimeEntriesForInstances = jest
        .fn()
        .mockImplementation((_ids: string[], orgUnitId: string) =>
          Promise.resolve(orgUnitId === 'ou-1' ? [entryA] : []),
        );
      const loader = new ShiftInstanceLoader(
        { findTimeEntriesForInstances } as unknown as ShiftService,
        shiftCallOutServiceStub,
        organizationUnitDataServiceStub,
      );

      const [result1, result2] = await Promise.all([
        loader.timeEntriesByKey.load('ou-1:instance-1'),
        loader.timeEntriesByKey.load('ou-2:instance-1'),
      ]);

      expect(result1).toEqual([entryA]);
      expect(result2).toEqual([]);
      expect(findTimeEntriesForInstances).toHaveBeenCalledTimes(2);
      expect(findTimeEntriesForInstances).toHaveBeenCalledWith(
        ['instance-1'],
        'ou-1',
      );
      expect(findTimeEntriesForInstances).toHaveBeenCalledWith(
        ['instance-1'],
        'ou-2',
      );
    });
  });
});

describe('ShiftInstanceLoader.volunteersByKey', () => {
  const user = (id: string) => ({ id }) as unknown as UserEntity;

  const buildLoader = (findVolunteersByInstanceIds: jest.Mock) =>
    new ShiftInstanceLoader(
      { findVolunteersByInstanceIds } as unknown as ShiftService,
      shiftCallOutServiceStub,
      organizationUnitDataServiceStub,
    );

  it('batches loads for the same org unit into one service call', async () => {
    const findVolunteersByInstanceIds = jest.fn().mockResolvedValue(
      new Map([
        ['instance-1', [user('user-1')]],
        ['instance-2', [user('user-2'), user('user-3')]],
      ]),
    );
    const loader = buildLoader(findVolunteersByInstanceIds);

    const [first, second] = await Promise.all([
      loader.volunteersByKey.load('org-1:instance-1'),
      loader.volunteersByKey.load('org-1:instance-2'),
    ]);

    expect(findVolunteersByInstanceIds).toHaveBeenCalledTimes(1);
    expect(findVolunteersByInstanceIds).toHaveBeenCalledWith(
      ['instance-1', 'instance-2'],
      'org-1',
    );
    expect(first.map((u) => u.id)).toEqual(['user-1']);
    expect(second.map((u) => u.id)).toEqual(['user-2', 'user-3']);
  });

  it('returns an empty list for instances without volunteers', async () => {
    const loader = buildLoader(jest.fn().mockResolvedValue(new Map()));

    await expect(
      loader.volunteersByKey.load('org-1:instance-1'),
    ).resolves.toEqual([]);
  });

  it('keeps org units separate so each batch stays tenant-scoped', async () => {
    const findVolunteersByInstanceIds = jest
      .fn()
      .mockImplementation(async (_ids: string[], orgUnitId: string) =>
        orgUnitId === 'org-1'
          ? new Map([['instance-1', [user('user-1')]]])
          : new Map([['instance-1', [user('user-2')]]]),
      );
    const loader = buildLoader(findVolunteersByInstanceIds);

    const [a, b] = await Promise.all([
      loader.volunteersByKey.load('org-1:instance-1'),
      loader.volunteersByKey.load('org-2:instance-1'),
    ]);

    expect(findVolunteersByInstanceIds).toHaveBeenCalledTimes(2);
    expect(a.map((u) => u.id)).toEqual(['user-1']);
    expect(b.map((u) => u.id)).toEqual(['user-2']);
  });
});

describe('ShiftInstanceLoader call-out history', () => {
  const batch = {
    sentAt: new Date('2026-09-01T10:00:00.000Z'),
    recipientCount: 1,
    source: 'MANUAL',
    sentById: 'manager-1',
  };

  function buildLoader(getCallOutHistory: jest.Mock) {
    const listInclusiveDescendantUnitIds = jest
      .fn()
      .mockImplementation(async (unitId: string) =>
        unitId === 'ou-a' ? ['ou-a', 'ou-a-child'] : [unitId],
      );
    return {
      loader: new ShiftInstanceLoader(
        {} as unknown as ShiftService,
        { getCallOutHistory } as unknown as ShiftCallOutService,
        {
          listInclusiveDescendantUnitIds,
        } as unknown as OrganizationUnitDataService,
      ),
      listInclusiveDescendantUnitIds,
    };
  }

  it("restricts history to the header unit's subtree", async () => {
    const getCallOutHistory = jest
      .fn()
      .mockResolvedValue(new Map([['instance-1', [batch]]]));
    const { loader } = buildLoader(getCallOutHistory);

    await expect(loader.callOutsByKey.load('ou-a:instance-1')).resolves.toEqual(
      [batch],
    );
    expect(getCallOutHistory).toHaveBeenCalledWith(
      ['instance-1'],
      ['ou-a', 'ou-a-child'],
    );
  });

  it('returns no history for an instance outside the scope', async () => {
    const getCallOutHistory = jest.fn().mockResolvedValue(new Map());
    const { loader } = buildLoader(getCallOutHistory);

    await expect(loader.callOutsByKey.load('ou-b:instance-1')).resolves.toEqual(
      [],
    );
    expect(getCallOutHistory).toHaveBeenCalledWith(['instance-1'], ['ou-b']);
  });

  it('batches instances per header unit and keeps results per key', async () => {
    const getCallOutHistory = jest
      .fn()
      .mockImplementation(async (_ids: string[], scope: string[]) =>
        scope.includes('ou-a')
          ? new Map([
              ['instance-1', [batch]],
              ['instance-2', []],
            ])
          : new Map([['instance-1', []]]),
      );
    const { loader } = buildLoader(getCallOutHistory);

    const [inScope, empty, foreign] = await Promise.all([
      loader.callOutsByKey.load('ou-a:instance-1'),
      loader.callOutsByKey.load('ou-a:instance-2'),
      loader.callOutsByKey.load('ou-b:instance-1'),
    ]);

    expect(inScope).toEqual([batch]);
    expect(empty).toEqual([]);
    expect(foreign).toEqual([]);
    expect(getCallOutHistory).toHaveBeenCalledTimes(2);
    expect(getCallOutHistory).toHaveBeenCalledWith(
      ['instance-1', 'instance-2'],
      ['ou-a', 'ou-a-child'],
    );
  });
});
