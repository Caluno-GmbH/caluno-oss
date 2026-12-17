import { TZDate, tz } from '@date-fns/tz';
import {
  addDays as dfAddDays,
  differenceInCalendarDays as dfDifferenceInCalendarDays,
  format as dfFormat,
  isSameDay as dfIsSameDay,
  startOfDay as dfStartOfDay,
  startOfWeek as dfStartOfWeek,
} from 'date-fns';

export const DEFAULT_TIMEZONE = 'Europe/Berlin';

export const appTz = { in: tz(DEFAULT_TIMEZONE) } as const;

export function startOfDay(date: Date): Date {
  return dfStartOfDay(date, appTz);
}

export function startOfWeek(date: Date): Date {
  return dfStartOfWeek(date, { weekStartsOn: 1, ...appTz });
}

export function addDays(date: Date, days: number): Date {
  return dfAddDays(date, days, appTz);
}

export function isSameDay(a: Date, b: Date): boolean {
  return dfIsSameDay(a, b, appTz);
}

export function differenceInCalendarDays(later: Date, earlier: Date): number {
  return dfDifferenceInCalendarDays(later, earlier, appTz);
}

/** `yyyy-MM-dd` of the app-zone calendar day. */
export function dayKey(date: Date): string {
  return dfFormat(date, 'yyyy-MM-dd', appTz);
}

/**
 * `yyyy-MM-dd` in the date's own zone: browser-local for a date the shared
 * date pickers produced, the app zone for a `TZDate` from these helpers.
 */
export function ownDayKey(date: Date): string {
  return dfFormat(date, 'yyyy-MM-dd');
}

/** App-zone midnight of a `yyyy-MM-dd` key; `undefined` when malformed. */
export function parseDayKey(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10));
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  const date = new TZDate(year, month - 1, day, DEFAULT_TIMEZONE);
  if (Number.isNaN(date.getTime()) || dayKey(date) !== value.slice(0, 10)) {
    return undefined;
  }
  return date;
}
