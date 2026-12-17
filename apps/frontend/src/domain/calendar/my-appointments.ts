import {
  EventInviteStatus,
  type EventRepository,
  ShiftInviteStatus,
  type ShiftRepository,
  SortOrder,
} from '@repo/data';
import { buildIcsCalendar, type CalendarEntry } from '@repo/ics';
import { startOfDay } from '@/lib/formatting/zoned';
import {
  eventToCalendarEntry,
  shiftInstanceToCalendarEntry,
} from './calendar-entries';
import { collectAllPages } from './collect-appointments';

interface AppointmentSources {
  shift: Pick<ShiftRepository, 'findMyShiftInstances'>;
  event: Pick<EventRepository, 'findMyEvents'>;
}

/** Upcoming dates the volunteer holds a seat on, plus joined events, oldest first. */
export async function collectMyAppointments(
  sources: AppointmentSources,
  { baseUrl, now = new Date() }: { baseUrl: string; now?: Date },
): Promise<CalendarEntry[]> {
  const [instances, events] = await Promise.all([
    collectAllPages((offset, limit) =>
      sources.shift.findMyShiftInstances({
        startsAfter: startOfDay(now),
        order: SortOrder.Asc,
        statuses: [ShiftInviteStatus.Joined],
        offset,
        limit,
      }),
    ),
    collectAllPages((offset, limit) =>
      sources.event.findMyEvents({
        order: SortOrder.Asc,
        statuses: [EventInviteStatus.Joined],
        offset,
        limit,
      }),
    ),
  ]);

  return [
    ...instances.map((instance) =>
      shiftInstanceToCalendarEntry(instance, { baseUrl }),
    ),
    ...events.map((event) => eventToCalendarEntry(event, { baseUrl })),
  ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export async function buildMyAppointmentsIcs(
  sources: AppointmentSources,
  options: { baseUrl: string; calendarName: string; now?: Date },
): Promise<string> {
  const entries = await collectMyAppointments(sources, options);
  return buildIcsCalendar(entries, options);
}
