import { type CalendarEntry, eventUid, shiftInstanceUid } from '@repo/ics';
import { shiftPublicPath } from '@/domain/shift/share';

interface EntryContext {
  /** Absolute origin of the web app, e.g. https://app.caluno.org */
  baseUrl: string;
}

function describe(parts: Array<string | null | undefined>): string | null {
  const text = parts.filter((part) => part?.trim()).join('\n\n');
  return text || null;
}

export interface ShiftInstanceForCalendar {
  id: string;
  actualStartsAt: string;
  actualEndsAt: string;
  overrideTitle?: string | null;
  isCancelled?: boolean | null;
  master: {
    id: string;
    title: string;
    location?: string | null;
    instructions?: string | null;
    organizationUnit?: { name: string } | null;
  };
}

export function shiftInstanceToCalendarEntry(
  instance: ShiftInstanceForCalendar,
  { baseUrl }: EntryContext,
): CalendarEntry {
  const url = `${baseUrl}${shiftPublicPath(instance.master.id, instance.id)}`;
  return {
    uid: shiftInstanceUid(instance.id),
    startsAt: new Date(instance.actualStartsAt),
    endsAt: new Date(instance.actualEndsAt),
    title: instance.overrideTitle || instance.master.title,
    location: instance.master.location,
    // Same text as the mail attachment, which shares this UID.
    description: describe([instance.master.organizationUnit?.name, url]),
    url,
    cancelled: instance.isCancelled ?? false,
  };
}

export interface EventForCalendar {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string | null;
  description?: string | null;
  organizationUnit?: { name: string } | null;
}

export function eventToCalendarEntry(
  event: EventForCalendar,
  { baseUrl }: EntryContext,
): CalendarEntry {
  const url = `${baseUrl}/events/${event.id}`;
  return {
    uid: eventUid(event.id),
    startsAt: new Date(event.startsAt),
    endsAt: new Date(event.endsAt),
    title: event.title,
    location: event.location,
    description: describe([event.organizationUnit?.name, url]),
    url,
  };
}

export { eventUid, icsFileName, shiftInstanceUid } from '@repo/ics';
