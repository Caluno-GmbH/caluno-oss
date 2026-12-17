import { getISOWeek, isBefore } from 'date-fns';
import {
  addDays,
  appTz,
  dayKey,
  isSameDay,
  startOfDay,
  startOfWeek,
} from '@/lib/formatting/zoned';

export interface ShiftInstanceDay {
  date: Date;
  instances: Array<{
    id: string;
    actualStartsAt: string;
    actualEndsAt: string;
  }>;
}

export function getCurrentWeekStart(reference: Date): Date {
  return startOfWeek(reference);
}

export function toWeekParam(reference: Date): string {
  return dayKey(getCurrentWeekStart(reference));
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
  return getCurrentWeekStart(addDays(weekStart, direction === 'prev' ? -7 : 7));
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
  return { weekStart, weekEnd: addDays(weekStart, 7) };
}

export function getDaysForWeek(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

export function getDayInstances<
  T extends { actualStartsAt: string; actualEndsAt: string },
>(day: Date, instances: T[]): T[] {
  return instances.filter((instance) =>
    isSameDay(new Date(instance.actualStartsAt), day),
  );
}

/**
 * Adds a linked occurrence (e.g. a past one from an invite link) that the
 * upcoming-only list lacks. An occurrence of another shift is ignored.
 */
export function withPreselectedInstance<
  T extends { id: string; masterId: string },
>(instances: T[], preselected: T | undefined, shiftId: string): T[] {
  if (
    !preselected ||
    preselected.masterId !== shiftId ||
    instances.some((i) => i.id === preselected.id)
  ) {
    return instances;
  }
  return [preselected, ...instances];
}

/** True when the occurrence started before today in the app timezone (matches the backend's join cutoff). */
export function isInstanceInPast(actualStartsAt: string, now: Date): boolean {
  return isBefore(new Date(actualStartsAt), startOfDay(now));
}
