import { addDays, startOfDay } from '@/lib/formatting/zoned';

export function getEventDayRange(startsAt: string, endsAt: string): Date[] {
  const start = startOfDay(new Date(startsAt));
  const end = startOfDay(new Date(endsAt));
  const days: Date[] = [];
  let current = start;
  while (current.getTime() <= end.getTime()) {
    days.push(new Date(current));
    current = addDays(current, 1);
  }
  return days;
}
