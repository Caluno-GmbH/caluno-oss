import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { expandShift } from './rrule-expander';

const berlinWallClock = (date: Date): string =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Berlin',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);

// Servers run in UTC; recurrence must not depend on the host timezone.
describe('expandShift — Europe/Berlin wall-clock on a UTC host', () => {
  let originalTz: string | undefined;

  beforeAll(() => {
    originalTz = process.env.TZ;
    process.env.TZ = 'UTC';
  });

  afterAll(() => {
    if (originalTz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTz;
    }
  });

  it('keeps 09:00 Berlin across the spring-forward change', () => {
    // Wed 2027-03-17 09:00 CET (08:00Z). DST starts Sun 2027-03-28.
    const start = new Date(Date.UTC(2027, 2, 17, 8, 0));
    const rows = expandShift('FREQ=WEEKLY;BYDAY=WE;COUNT=4', start, 60);

    expect(rows.map((r) => berlinWallClock(r.actualStartsAt))).toEqual([
      '2027-03-17 09:00',
      '2027-03-24 09:00',
      '2027-03-31 09:00',
      '2027-04-07 09:00',
    ]);
    expect(rows[2]?.actualStartsAt.toISOString()).toBe(
      '2027-03-31T07:00:00.000Z',
    );
  });

  it('keeps 09:00 Berlin across the fall-back change', () => {
    // Wed 2027-10-20 09:00 CEST (07:00Z). DST ends Sun 2027-10-31.
    const start = new Date(Date.UTC(2027, 9, 20, 7, 0));
    const rows = expandShift('FREQ=WEEKLY;BYDAY=WE;COUNT=3', start, 60);

    expect(rows.map((r) => berlinWallClock(r.actualStartsAt))).toEqual([
      '2027-10-20 09:00',
      '2027-10-27 09:00',
      '2027-11-03 09:00',
    ]);
    expect(rows[2]?.actualStartsAt.toISOString()).toBe(
      '2027-11-03T08:00:00.000Z',
    );
  });

  it('keeps the Berlin weekday for shifts just after Berlin midnight', () => {
    // Fri 2027-03-26 00:30 CET is Thu 23:30Z — a UTC weekday rule would
    // pick Thursdays.
    const start = new Date(Date.UTC(2027, 2, 25, 23, 30));
    const rows = expandShift('FREQ=WEEKLY;BYDAY=FR;COUNT=3', start, 60);

    expect(rows.map((r) => berlinWallClock(r.actualStartsAt))).toEqual([
      '2027-03-26 00:30',
      '2027-04-02 00:30',
      '2027-04-09 00:30',
    ]);
  });

  it('honours UNTIL as a Berlin calendar day', () => {
    // UNTIL 2027-04-07 23:59 Berlin (CEST) = 21:59Z: the 07th still counts.
    const start = new Date(Date.UTC(2027, 2, 17, 8, 0));
    const rows = expandShift(
      'FREQ=WEEKLY;BYDAY=WE;UNTIL=20270407T215900Z',
      start,
      60,
    );
    expect(rows.map((r) => berlinWallClock(r.actualStartsAt)).at(-1)).toBe(
      '2027-04-07 09:00',
    );
    expect(rows).toHaveLength(4);
  });

  it('handles a DTSTART line baked into the stored rrule string', () => {
    const start = new Date(Date.UTC(2027, 2, 17, 8, 0));
    const rows = expandShift(
      'DTSTART:20270317T080000Z\nRRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=3',
      start,
      60,
    );
    expect(rows.map((r) => berlinWallClock(r.actualStartsAt))).toEqual([
      '2027-03-17 09:00',
      '2027-03-24 09:00',
      '2027-03-31 09:00',
    ]);
  });

  it('returns a single instance unchanged for a one-off shift', () => {
    const start = new Date(Date.UTC(2027, 2, 17, 8, 0));
    const rows = expandShift(null, start, 90);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actualStartsAt).toEqual(start);
    expect(rows[0]?.actualEndsAt).toEqual(
      new Date(start.getTime() + 90 * 60000),
    );
  });
});
