import { tz } from '@date-fns/tz';
import { addDays, format, getISOWeek, isSameDay, startOfWeek } from 'date-fns';
import { DEFAULT_TIMEZONE } from '@/lib/formatting/formats';

const appTz = { in: tz(DEFAULT_TIMEZONE) };

export interface ShiftInstanceDay {
  date: Date;
  instances: Array<{
    id: string;
    actualStartsAt: string;
    actualEndsAt: string;
  }>;
}

export function getCurrentWeekStart(reference: Date): Date {
  return startOfWeek(reference, { weekStartsOn: 1, ...appTz });
}

export function toWeekParam(reference: Date): string {
  return format(getCurrentWeekStart(reference), 'yyyy-MM-dd', appTz);
}

/**
 * Steps `weekStart` by seven calendar days in the app timezone and snaps to
 * the resulting Monday. Never use fixed millisecond offsets for this: across a
 * DST change they land on Sunday 23:00 and snap back to the same week.
 *
 * Returns a `TZDate` (same as `getCurrentWeekStart`); callers that pass the
 * result across the server/client boundary must convert it with `getTime()`.
 */
export function getAdjacentWeekStart(
  weekStart: Date,
  direction: 'prev' | 'next',
): Date {
  return getCurrentWeekStart(
    addDays(weekStart, direction === 'prev' ? -7 : 7, appTz),
  );
}

export function getAdjacentWeekParam(
  weekStart: Date,
  direction: 'prev' | 'next',
): string {
  return toWeekParam(getAdjacentWeekStart(weekStart, direction));
}

export function getWeekNumber(weekStart: Date): number {
  return getISOWeek(weekStart, appTz);
}

export function getWeekRange(reference: Date): {
  weekStart: Date;
  weekEnd: Date;
} {
  const weekStart = getCurrentWeekStart(reference);
  return { weekStart, weekEnd: addDays(weekStart, 7, appTz) };
}

export function getDaysForWeek(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index, appTz),
  );
}

export function getDayInstances<
  T extends { actualStartsAt: string; actualEndsAt: string },
>(day: Date, instances: T[]): T[] {
  return instances.filter((instance) =>
    isSameDay(new Date(instance.actualStartsAt), day, appTz),
  );
}
