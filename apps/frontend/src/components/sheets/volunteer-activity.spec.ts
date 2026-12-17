import { describe, expect, it } from 'bun:test';
import { ShiftInviteStatus, type VolunteerActivityEntry } from '@repo/data';
import { summarizeActivity } from './volunteer-activity';

// Wednesday, 9 December 2026, noon local time.
const NOW = new Date(2026, 11, 9, 12);

const entry = (
  id: string,
  start: Date,
  hours: number,
  overrides: Partial<VolunteerActivityEntry> = {},
): VolunteerActivityEntry => ({
  shiftInstanceId: id,
  title: id,
  location: null,
  startsAt: start.toISOString(),
  endsAt: new Date(start.getTime() + hours * 3_600_000).toISOString(),
  inviteStatus: ShiftInviteStatus.Joined,
  checkedIn: false,
  ...overrides,
});

describe('summarizeActivity', () => {
  const activity = summarizeActivity(
    [
      entry('monday-attended', new Date(2026, 11, 7, 9), 2, {
        checkedIn: true,
      }),
      entry('tuesday-no-check-in', new Date(2026, 11, 8, 9), 3),
      entry('tuesday-cancelled', new Date(2026, 11, 8, 14), 4, {
        inviteStatus: ShiftInviteStatus.VolunteerCancelled,
      }),
      entry('friday', new Date(2026, 11, 11, 9), 1.5),
      entry('next-week', new Date(2026, 11, 16, 9), 2),
      entry('june', new Date(2026, 5, 1, 9), 5, { checkedIn: true }),
      entry('next-year', new Date(2027, 0, 4, 9), 2),
    ],
    NOW,
  );

  it('marks the state of each entry', () => {
    const status = Object.fromEntries(
      [...activity.past, ...activity.upcoming].map((e) => [e.id, e.status]),
    );
    expect(status).toEqual({
      'monday-attended': 'attended',
      'tuesday-no-check-in': 'noCheckIn',
      'tuesday-cancelled': 'cancelled',
      june: 'attended',
      friday: 'planned',
      'next-week': 'planned',
      'next-year': 'planned',
    });
  });

  it('lists past entries newest first and upcoming soonest first', () => {
    expect(activity.past.map((e) => e.id)).toEqual([
      'tuesday-cancelled',
      'tuesday-no-check-in',
      'monday-attended',
      'june',
    ]);
    expect(activity.upcoming.map((e) => e.id)).toEqual([
      'friday',
      'next-week',
      'next-year',
    ]);
  });

  it('counts planned hours with or without a check-in, never cancelled ones', () => {
    expect(activity.week).toEqual({ total: 6.5, upcoming: 1.5 });
    expect(activity.month).toEqual({ total: 8.5, upcoming: 3.5 });
    expect(activity.year).toEqual({ total: 13.5, upcoming: 3.5 });
  });
});
