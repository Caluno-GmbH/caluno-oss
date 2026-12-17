import { ShiftInviteStatus, type VolunteerActivityEntry } from '@repo/data';

export type ActivityStatus = 'planned' | 'attended' | 'noCheckIn' | 'cancelled';

export interface ActivityEntry {
  id: string;
  title: string;
  location: string | null;
  start: Date;
  end: Date;
  status: ActivityStatus;
}

export interface PlannedHours {
  total: number;
  upcoming: number;
}

export interface VolunteerActivity {
  upcoming: ActivityEntry[];
  past: ActivityEntry[];
  week: PlannedHours;
  month: PlannedHours;
  year: PlannedHours;
}

const DAY_MS = 86_400_000;

/** How far back and ahead the profile looks. */
export function activityRange(now: Date): { from: Date; until: Date } {
  return {
    from: new Date(now.getTime() - 366 * DAY_MS),
    until: new Date(now.getTime() + 366 * DAY_MS),
  };
}

function toEntry(raw: VolunteerActivityEntry, now: Date): ActivityEntry {
  const start = new Date(raw.startsAt);
  const end = new Date(raw.endsAt);
  const status: ActivityStatus =
    raw.inviteStatus === ShiftInviteStatus.VolunteerCancelled
      ? 'cancelled'
      : end >= now
        ? 'planned'
        : raw.checkedIn
          ? 'attended'
          : 'noCheckIn';
  return {
    id: raw.shiftInstanceId,
    title: raw.title,
    location: raw.location ?? null,
    start,
    end,
    status,
  };
}

const hoursOf = (entry: ActivityEntry) =>
  (entry.end.getTime() - entry.start.getTime()) / 3_600_000;

function startOfWeek(d: Date) {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

/**
 * Hours count planned time, not tracked time: many organisations don't
 * record check-ins, so tracked hours would read as missing work.
 */
export function summarizeActivity(
  raw: VolunteerActivityEntry[],
  now = new Date(),
): VolunteerActivity {
  const entries = raw
    .map((entry) => toEntry(entry, now))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const plannedBetween = (from: Date, until: Date): PlannedHours => {
    const inRange = entries.filter(
      (e) => e.status !== 'cancelled' && e.start >= from && e.start < until,
    );
    const sum = (list: ActivityEntry[]) =>
      list.reduce((total, e) => total + hoursOf(e), 0);
    return {
      total: sum(inRange),
      upcoming: sum(inRange.filter((e) => e.end >= now)),
    };
  };

  const weekStart = startOfWeek(now);
  return {
    upcoming: entries.filter((e) => e.end >= now),
    past: entries.filter((e) => e.end < now).reverse(),
    week: plannedBetween(
      weekStart,
      new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + 7,
      ),
    ),
    month: plannedBetween(
      new Date(now.getFullYear(), now.getMonth(), 1),
      new Date(now.getFullYear(), now.getMonth() + 1, 1),
    ),
    year: plannedBetween(
      new Date(now.getFullYear(), 0, 1),
      new Date(now.getFullYear() + 1, 0, 1),
    ),
  };
}
