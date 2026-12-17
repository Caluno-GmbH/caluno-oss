import { describe, expect, it } from 'bun:test';
import {
  getAdjacentWeekParam,
  getAdjacentWeekStart,
  getCurrentWeekStart,
  getDayInstances,
  getWeekNumber,
  getWeekRange,
  isInstanceInPast,
  toWeekParam,
  withPreselectedInstance,
} from './shift-instances';

describe('getDayInstances', () => {
  it('places an overnight instance on the start day only', () => {
    const start = new Date('2026-09-11T18:00:00.000Z'); // Friday 20:00 Berlin
    const end = new Date('2026-09-11T23:00:00.000Z'); // Saturday 01:00 Berlin
    const instance = {
      id: 'overnight',
      actualStartsAt: start.toISOString(),
      actualEndsAt: end.toISOString(),
    };

    const friday = new Date('2026-09-11T10:00:00.000Z');
    const saturday = new Date('2026-09-12T10:00:00.000Z');

    expect(getDayInstances(friday, [instance]).map((i) => i.id)).toEqual([
      'overnight',
    ]);
    expect(getDayInstances(saturday, [instance])).toEqual([]);
  });
});

describe('getWeekRange', () => {
  it('keeps a Sunday-night start in the week that contains Sunday', () => {
    const sundayNight = new Date('2026-09-13T18:00:00.000Z'); // Sunday 20:00 Berlin
    const { weekStart, weekEnd } = getWeekRange(sundayNight);
    expect(sundayNight.getTime()).toBeGreaterThanOrEqual(weekStart.getTime());
    expect(sundayNight.getTime()).toBeLessThan(weekEnd.getTime());
    const mondayMorning = new Date('2026-09-13T23:00:00.000Z'); // Monday 01:00 Berlin
    expect(mondayMorning.getTime()).toBeGreaterThanOrEqual(weekEnd.getTime());
  });
});

describe('toWeekParam', () => {
  it('formats the Monday of a Sunday-evening reference in the app timezone', () => {
    expect(toWeekParam(new Date('2026-09-13T18:00:00.000Z'))).toBe(
      '2026-09-07',
    );
  });

  it('rolls over to the next Monday once it is Monday in Berlin', () => {
    expect(toWeekParam(new Date('2026-09-13T23:00:00.000Z'))).toBe(
      '2026-09-14',
    );
  });

  it('round-trips from a week start', () => {
    const { weekStart } = getWeekRange(new Date('2026-09-10T12:00:00.000Z'));
    expect(toWeekParam(weekStart)).toBe('2026-09-07');
  });
});

// Week starts arrive from the server as plain Dates at Monday 00:00 Berlin,
// i.e. Sunday evening in UTC — the browser timezone must not shift them.
describe('getAdjacentWeekParam', () => {
  const weekStart = new Date('2026-09-06T22:00:00.000Z'); // Monday 2026-09-07 00:00 Berlin

  it('moves exactly one Berlin week forward and back', () => {
    expect(getAdjacentWeekParam(weekStart, 'next')).toBe('2026-09-14');
    expect(getAdjacentWeekParam(weekStart, 'prev')).toBe('2026-08-31');
  });

  it('crosses the autumn DST change', () => {
    const lastSummerWeek = new Date('2026-10-18T22:00:00.000Z'); // Monday 2026-10-19 00:00 CEST
    expect(getAdjacentWeekParam(lastSummerWeek, 'next')).toBe('2026-10-26');
    const firstWinterWeek = new Date('2026-10-25T23:00:00.000Z'); // Monday 2026-10-26 00:00 CET
    expect(getAdjacentWeekParam(firstWinterWeek, 'prev')).toBe('2026-10-19');
  });

  it('crosses the spring DST change', () => {
    const lastWinterWeek = new Date('2026-03-22T23:00:00.000Z'); // Monday 2026-03-23 00:00 CET
    expect(getAdjacentWeekParam(lastWinterWeek, 'next')).toBe('2026-03-30');
    const firstSummerWeek = new Date('2026-03-29T22:00:00.000Z'); // Monday 2026-03-30 00:00 CEST
    expect(getAdjacentWeekParam(firstSummerWeek, 'prev')).toBe('2026-03-23');
  });
});

describe('getWeekNumber', () => {
  it('returns the ISO week of the Berlin Monday', () => {
    expect(getWeekNumber(new Date('2026-09-06T22:00:00.000Z'))).toBe(37);
  });
});

describe('getAdjacentWeekStart', () => {
  // Summer time ends Sunday 25 Oct 2026; Monday 19 Oct is CEST, 26 Oct is CET.
  const oct19 = new Date('2026-10-18T22:00:00.000Z'); // Mon 19 Oct 00:00 Berlin
  const oct26 = new Date('2026-10-25T23:00:00.000Z'); // Mon 26 Oct 00:00 Berlin
  // Summer time starts Sunday 29 Mar 2026; Monday 23 Mar is CET, 30 Mar is CEST.
  const mar23 = new Date('2026-03-22T23:00:00.000Z'); // Mon 23 Mar 00:00 Berlin
  const mar30 = new Date('2026-03-29T22:00:00.000Z'); // Mon 30 Mar 00:00 Berlin

  it('steps forward across the end of summer time', () => {
    expect(getAdjacentWeekStart(oct19, 'next').getTime()).toBe(oct26.getTime());
  });

  it('steps back across the end of summer time', () => {
    expect(getAdjacentWeekStart(oct26, 'prev').getTime()).toBe(oct19.getTime());
  });

  it('steps forward across the start of summer time', () => {
    expect(getAdjacentWeekStart(mar23, 'next').getTime()).toBe(mar30.getTime());
  });

  it('steps back across the start of summer time', () => {
    expect(getAdjacentWeekStart(mar30, 'prev').getTime()).toBe(mar23.getTime());
  });

  it('returns to the start week after Earlier then Later', () => {
    const back = getAdjacentWeekStart(oct26, 'prev');
    expect(getAdjacentWeekStart(back, 'next').getTime()).toBe(oct26.getTime());
  });

  it('always lands on a week start', () => {
    const next = getAdjacentWeekStart(oct19, 'next');
    expect(getCurrentWeekStart(next).getTime()).toBe(next.getTime());
  });
});

describe('withPreselectedInstance', () => {
  const a = { id: 'a', masterId: 'shift' };
  const b = { id: 'b', masterId: 'shift' };
  const past = { id: 'past', masterId: 'shift' };

  it('prepends a preselected instance that is missing', () => {
    expect(withPreselectedInstance([a, b], past, 'shift')).toEqual([
      past,
      a,
      b,
    ]);
  });

  it('does not duplicate a preselected instance already present', () => {
    expect(withPreselectedInstance([a, b], b, 'shift')).toEqual([a, b]);
  });

  it('returns the list unchanged without a preselected instance', () => {
    expect(withPreselectedInstance([a, b], undefined, 'shift')).toEqual([a, b]);
  });

  it('ignores a preselected instance of another shift', () => {
    const foreign = { id: 'foreign', masterId: 'other-shift' };
    expect(withPreselectedInstance([a, b], foreign, 'shift')).toEqual([a, b]);
  });
});

describe('isInstanceInPast', () => {
  const now = new Date('2026-12-02T14:00:00.000Z'); // 15:00 Berlin

  it('is true for yesterday', () => {
    expect(isInstanceInPast('2026-12-01T17:00:00.000Z', now)).toBe(true);
  });

  it('is false for an occurrence that started earlier today', () => {
    expect(isInstanceInPast('2026-12-02T07:00:00.000Z', now)).toBe(false);
  });

  it('uses the app timezone day boundary, not UTC', () => {
    // 00:30 Berlin on Dec 2 is still "today" although it is Dec 1 in UTC.
    expect(isInstanceInPast('2026-12-01T23:30:00.000Z', now)).toBe(false);
  });

  it('is false for tomorrow', () => {
    expect(isInstanceInPast('2026-12-03T07:00:00.000Z', now)).toBe(false);
  });
});
