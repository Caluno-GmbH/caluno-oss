import { describe, expect, it } from 'bun:test';
import { ShiftVisibility } from '@repo/data';
import { type ApiDateItem, toDateRow } from './shift-date-row';

const master: ApiDateItem['master'] = {
  id: 'shift-1',
  title: 'Lesestunde',
  rrule: 'FREQ=WEEKLY;BYDAY=WE',
  visibility: ShiftVisibility.AllMembers,
  location: 'Bibliothek',
  minVolunteers: 2,
  maxVolunteers: 4,
};

const item = (overrides: Partial<ApiDateItem> = {}): ApiDateItem => ({
  id: 'instance-1',
  actualStartsAt: '2026-12-02T14:00:00.000Z',
  actualEndsAt: '2026-12-02T15:30:00.000Z',
  overrideTitle: null,
  overrideLocation: null,
  overrideMinVolunteers: null,
  overrideMaxVolunteers: null,
  filledCount: 1,
  pendingCount: 0,
  master,
  ...overrides,
});

describe('toDateRow', () => {
  it('takes title, location and staffing from the series by default', () => {
    expect(toDateRow(item())).toMatchObject({
      id: 'instance-1',
      shiftId: 'shift-1',
      title: 'Lesestunde',
      resolvedLocation: 'Bibliothek',
      locationInherited: true,
      resolvedMin: 2,
      resolvedMax: 4,
    });
  });

  it("prefers the date's own overrides", () => {
    expect(
      toDateRow(
        item({
          overrideTitle: 'Sonderlesung',
          overrideLocation: 'Aula',
          overrideMinVolunteers: 1,
          overrideMaxVolunteers: 6,
        }),
      ),
    ).toMatchObject({
      title: 'Sonderlesung',
      resolvedLocation: 'Aula',
      locationInherited: false,
      resolvedMin: 1,
      resolvedMax: 6,
    });
  });

  it('marks dates of a repeating series as recurring', () => {
    expect(toDateRow(item()).isRecurring).toBe(true);
    expect(
      toDateRow(item({ master: { ...master, rrule: null } })).isRecurring,
    ).toBe(false);
  });
});
