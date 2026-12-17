import { describe, expect, it } from 'bun:test';
import { ShiftInviteStatus } from '@repo/data';
import { openSectionId, weekSectionIds } from '../week-section-ids';

const invite = (status: ShiftInviteStatus) => ({ status });

describe('weekSectionIds', () => {
  it('lists only the sections a card shows', () => {
    const ids = weekSectionIds([
      {
        id: 'both',
        invites: [
          invite(ShiftInviteStatus.Joined),
          invite(ShiftInviteStatus.WaitlistJoined),
        ],
      },
      {
        id: 'volunteersOnly',
        invites: [invite(ShiftInviteStatus.AdminInvited)],
      },
      {
        id: 'waitlistOnly',
        invites: [invite(ShiftInviteStatus.WaitlistJoined)],
      },
      { id: 'empty', invites: [] },
      { id: 'missing', invites: null },
    ]);

    expect(ids).toEqual([
      openSectionId('both', 'volunteers'),
      openSectionId('both', 'waitlist'),
      openSectionId('volunteersOnly', 'volunteers'),
      openSectionId('waitlistOnly', 'waitlist'),
    ]);
  });

  it('returns nothing for an empty week', () => {
    expect(weekSectionIds([])).toEqual([]);
  });
});
