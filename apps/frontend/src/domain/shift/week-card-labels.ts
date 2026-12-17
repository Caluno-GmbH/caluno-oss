import {
  ALL_RECURRENCE_DAYS,
  parseRruleDays,
  type RecurrenceDayValue,
  WEEKEND_DAYS,
  WORKING_DAYS,
} from '@repo/data';
import type { StaffingState } from './staffing';

export type RecurrencePattern =
  | { kind: 'preset'; preset: 'daily' | 'workingDays' | 'weekend' }
  | { kind: 'days'; days: RecurrenceDayValue[] }
  | { kind: 'other' };

const isExactly = (
  days: readonly RecurrenceDayValue[],
  expected: readonly RecurrenceDayValue[],
) => days.length === expected.length && expected.every((d) => days.includes(d));

export function getRecurrencePattern(
  rrule: string | null | undefined,
): RecurrencePattern {
  if (!rrule || !/FREQ=(WEEKLY|DAILY)/.test(rrule)) return { kind: 'other' };
  // Every second week etc. would read as weekly; the generic label is honest.
  if (/INTERVAL=(?!1(?:;|$))\d+/.test(rrule)) return { kind: 'other' };

  const days = parseRruleDays(rrule);
  if (days.length === 0) return { kind: 'other' };
  if (isExactly(days, ALL_RECURRENCE_DAYS)) {
    return { kind: 'preset', preset: 'daily' };
  }
  if (isExactly(days, WORKING_DAYS)) {
    return { kind: 'preset', preset: 'workingDays' };
  }
  if (isExactly(days, WEEKEND_DAYS)) {
    return { kind: 'preset', preset: 'weekend' };
  }
  return {
    kind: 'days',
    days: ALL_RECURRENCE_DAYS.filter((d) => days.includes(d)),
  };
}

export type StaffingLabel =
  | { key: 'none' }
  | { key: 'belowMin'; count: number; min: number }
  | { key: 'ofMax'; count: number; max: number }
  | { key: 'noMax'; count: number };

/** Spells out what the staffing badge's number and icon mean. */
export function getStaffingLabel(
  count: number,
  min: number | null | undefined,
  max: number | null | undefined,
  state: StaffingState,
): StaffingLabel {
  if (count === 0) return { key: 'none' };
  if (state === 'alert' && min != null) {
    return { key: 'belowMin', count, min };
  }
  if (max != null) return { key: 'ofMax', count, max };
  return { key: 'noMax', count };
}
