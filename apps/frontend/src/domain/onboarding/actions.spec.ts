import { describe, expect, it, mock, test } from 'bun:test';
import { ShiftVisibility } from '@repo/data';
import type { ShiftExtras } from './actions';
import type { ShiftDraft } from './draft';

const createMock = mock(async () => ({ id: 'shift1' }));
const findInstancesMock = mock(async () => [{ id: 'inst1' }]);

mock.module('@/lib/data-client', () => ({
  getDataClient: async () => ({
    shift: {
      create: createMock,
      findInstances: findInstancesMock,
    },
  }),
}));

const { buildOrgInput, buildShiftInput, createOnboardingShift } = await import(
  './actions'
);

test('buildOrgInput maps name and optional fields', async () => {
  expect(
    await buildOrgInput({
      name: 'Testverein',
      city: 'Hamburg',
      contactEmail: 'a@b.de',
    }),
  ).toEqual({ name: 'Testverein', city: 'Hamburg', contactEmail: 'a@b.de' });
});

test('buildOrgInput sends the volunteer estimate as estimatedVolunteerCount', async () => {
  const result = await buildOrgInput({ name: 'X', volunteerCount: '15' });
  expect(result.estimatedVolunteerCount).toBe(15);
  expect('volunteerCount' in result).toBe(false);
});

test('buildOrgInput leaves out a missing or invalid volunteer estimate', async () => {
  for (const volunteerCount of [undefined, '', 'ten', '0', '1.5']) {
    const result = await buildOrgInput({ name: 'X', volunteerCount });
    expect('estimatedVolunteerCount' in result).toBe(false);
  }
});

test('buildShiftInput maps name to title and sets AllMembers visibility by default', async () => {
  const result = await buildShiftInput(
    {
      name: 'Treffen',
      startsAt: '2027-01-01T10:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
    },
    { fallbackTitle: 'Fallback' },
  );
  expect(result.title).toBe('Treffen');
  expect(result.visibility).toBe(ShiftVisibility.AllMembers);
  expect(result.startsAt).toBe('2027-01-01T10:00:00.000Z');
});

test('buildShiftInput uses fallback title when name is undefined', async () => {
  const result = await buildShiftInput(
    {
      startsAt: '2027-01-01T10:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
    },
    { fallbackTitle: 'My first shift' },
  );
  expect(result.title).toBe('My first shift');
});

test('buildShiftInput passes through optional fields', async () => {
  const result = await buildShiftInput(
    {
      name: 'T',
      startsAt: 's',
      endsAt: 'e',
      location: 'Hamburg',
      instructions: 'Bring a bag',
      maxVolunteers: 10,
    },
    { fallbackTitle: 'Fallback' },
  );
  expect(result.location).toBe('Hamburg');
  expect(result.instructions).toBe('Bring a bag');
  expect(result.maxVolunteers).toBe(10);
});

test('buildShiftInput includes imageFileId only when given', async () => {
  const draft = { name: 'T', startsAt: 's', endsAt: 'e' };
  const without = await buildShiftInput(draft, { fallbackTitle: 'F' });
  expect('imageFileId' in without).toBe(false);
  const withImage = await buildShiftInput(draft, {
    fallbackTitle: 'F',
    imageFileId: 'file-1',
  });
  expect(withImage.imageFileId).toBe('file-1');
});

const DRAFT: ShiftDraft = { name: 'x' };
const EXTRAS: ShiftExtras = { fallbackTitle: 'x' };

describe('createOnboardingShift', () => {
  it('returns the created shift id and its first instance id', async () => {
    findInstancesMock.mockResolvedValueOnce([{ id: 'inst1' }]);
    const result = await createOnboardingShift('root1', DRAFT, EXTRAS);
    expect(result).toEqual({ shiftId: 'shift1', instanceId: 'inst1' });
  });

  it('returns a null instance id when the shift has no instances', async () => {
    findInstancesMock.mockResolvedValueOnce([]);
    const result = await createOnboardingShift('root1', DRAFT, EXTRAS);
    expect(result).toEqual({ shiftId: 'shift1', instanceId: null });
  });

  it('returns a null instance id when the instance lookup fails', async () => {
    findInstancesMock.mockRejectedValueOnce(new Error('network'));
    const result = await createOnboardingShift('root1', DRAFT, EXTRAS);
    expect(result).toEqual({ shiftId: 'shift1', instanceId: null });
  });
});
