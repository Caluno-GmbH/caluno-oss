import * as rruleLib from 'rrule';
import { DAY_VALUE_TO_RRULE, type RecurrenceDay } from '../enums';
import { fromAppWallClock, toAppWallClock } from './app-time';

const { RRule, rrulestr } = rruleLib;

const MAX_INSTANCES = 730;
const EXPANSION_MONTHS = 12;

export interface ShiftInstanceData {
  actualStartsAt: Date;
  actualEndsAt: Date;
  occurrenceIndex: number;
}

export function expandShift(
  rruleString: string | null,
  dtstart: Date,
  durationMinutes: number,
): ShiftInstanceData[] {
  if (!rruleString) {
    return [
      {
        actualStartsAt: dtstart,
        actualEndsAt: new Date(dtstart.getTime() + durationMinutes * 60000),
        occurrenceIndex: 0,
      },
    ];
  }

  // Recurrence is calendar logic in the app timezone (Europe/Berlin), never
  // the host's: the server runs in UTC. So expand in "floating" Berlin wall
  // clock time (UTC fields = Berlin digits, where there is no DST), then map
  // each occurrence back to its real instant. That keeps 09:00 Berlin at
  // 09:00 Berlin across clock changes and applies BYDAY/UNTIL to Berlin days.
  const parsed = rrulestr(rruleString, { dtstart }).origOptions;
  const floatingStart = toAppWallClock(dtstart);
  const floatingUntil = parsed.until ? toAppWallClock(parsed.until) : undefined;
  const rrule = new RRule({
    ...parsed,
    dtstart: floatingStart,
    until: floatingUntil,
    tzid: null,
  });

  const maxDate = new Date();
  maxDate.setUTCMonth(maxDate.getUTCMonth() + EXPANSION_MONTHS);
  const floatingMax = toAppWallClock(maxDate);
  const expansionEnd =
    floatingUntil && floatingUntil < floatingMax ? floatingUntil : floatingMax;
  const occurrences = rrule.between(floatingStart, expansionEnd, true);

  if (occurrences.length > MAX_INSTANCES) {
    throw new Error(
      `rrule generate ${occurrences.length} instances. max allowed ${MAX_INSTANCES}.`,
    );
  }

  return occurrences.map((date, index) => {
    const actualStartsAt = fromAppWallClock(date);
    return {
      actualStartsAt,
      actualEndsAt: new Date(
        actualStartsAt.getTime() + durationMinutes * 60000,
      ),
      occurrenceIndex: index,
    };
  });
}

export function generateRrule(
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY',
  byday: RecurrenceDay[],
  until?: Date,
  count?: number,
): string {
  const tzid = 'Europe/Berlin';
  const freqMap = {
    DAILY: RRule.DAILY,
    WEEKLY: RRule.WEEKLY,
    MONTHLY: RRule.MONTHLY,
  };

  const options: Partial<rruleLib.Options> = {
    freq: freqMap[freq],
    dtstart: new Date(),
    tzid,
    interval: 1,
    wkst: RRule.MO,
  };

  if (byday?.length) {
    const weekdayMap: Record<string, number> = {
      MO: RRule.MO.weekday,
      TU: RRule.TU.weekday,
      WE: RRule.WE.weekday,
      TH: RRule.TH.weekday,
      FR: RRule.FR.weekday,
      SA: RRule.SA.weekday,
      SU: RRule.SU.weekday,
    };
    const rruleCodes = byday.map((day) => DAY_VALUE_TO_RRULE[day]);
    options.byweekday = rruleCodes.map((code) => weekdayMap[code]);
  }

  if (until) {
    options.until = until;
  }

  if (count) {
    options.count = count;
  }

  const rrule = new RRule(options);
  return rrule.toString().replace(/^RRULE:/, '');
}
