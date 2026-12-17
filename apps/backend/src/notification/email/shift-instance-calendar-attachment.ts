import {
  buildIcsCalendar,
  eventUid,
  icsFileName,
  shiftInstanceUid,
} from '@repo/ics';
import type { EmailAttachment } from './email-transport.service';
import { eventPublicUrl, shiftPublicUrl } from './templates/shared';

const EMAIL_TIME_ZONE = 'Europe/Berlin';

export interface ShiftInstanceCalendarData {
  shiftId: string;
  instanceId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  organizationUnitName: string;
  startsAt: Date;
  endsAt: Date;
}

interface CalendarAttachmentOptions {
  /** Marks the existing calendar entry (same UID) as cancelled. */
  cancelled?: boolean;
  /** The volunteer the file is mailed to; named as attendee on cancellations. */
  recipientEmail?: string;
}

/** Same sender the mail goes out from, so the organizer matches across files. */
function organizer() {
  return {
    name: 'Caluno',
    email: process.env.EMAIL_FROM_ADDRESS || 'noreply@caluno.org',
  };
}

const attendee = (email?: string) => (email ? { email } : undefined);

function toAttachment(
  entry: Parameters<typeof buildIcsCalendar>[0][number],
  { cancelled = false, recipientEmail }: CalendarAttachmentOptions,
): EmailAttachment {
  const method = cancelled ? 'CANCEL' : 'PUBLISH';
  const ics = buildIcsCalendar([{ ...entry, cancelled }], {
    method,
    organizer: organizer(),
    attendee: attendee(recipientEmail),
  });
  return {
    filename: icsFileName(entry.title, entry.startsAt, EMAIL_TIME_ZONE),
    content: Buffer.from(ics, 'utf8'),
    contentType: `text/calendar; charset=utf-8; method=${method}`,
  };
}

/**
 * Same UID as the in-app download, so importing both updates one entry
 * instead of creating a duplicate.
 */
export function shiftInstanceCalendarAttachment(
  data: ShiftInstanceCalendarData,
  options: CalendarAttachmentOptions = {},
): EmailAttachment {
  const url = shiftPublicUrl(data.shiftId, data.instanceId);
  return toAttachment(
    {
      uid: shiftInstanceUid(data.instanceId),
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      title: data.shiftTitle,
      location: data.shiftLocation,
      description: `${data.organizationUnitName}\n\n${url}`,
      url,
    },
    options,
  );
}

export interface EventCalendarData {
  eventId: string;
  eventTitle: string;
  eventLocation?: string | null;
  organizationUnitName: string;
  startsAt: Date;
  endsAt: Date;
}

export function eventCalendarAttachment(
  data: EventCalendarData,
  options: CalendarAttachmentOptions = {},
): EmailAttachment {
  const url = eventPublicUrl(data.eventId);
  return toAttachment(
    {
      uid: eventUid(data.eventId),
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      title: data.eventTitle,
      location: data.eventLocation,
      description: `${data.organizationUnitName}\n\n${url}`,
      url,
    },
    options,
  );
}

export interface ShiftSeriesCalendarData {
  shiftId: string;
  shiftTitle: string;
  shiftLocation?: string | null;
  organizationUnitName: string;
}

/** One file that marks every listed date of the series as cancelled. */
export function shiftSeriesCalendarCancellation(
  data: ShiftSeriesCalendarData,
  instances: { instanceId: string; startsAt: Date; endsAt: Date }[],
  recipientEmail?: string,
): EmailAttachment {
  const ics = buildIcsCalendar(
    instances.map((instance) => {
      const url = shiftPublicUrl(data.shiftId, instance.instanceId);
      return {
        uid: shiftInstanceUid(instance.instanceId),
        startsAt: instance.startsAt,
        endsAt: instance.endsAt,
        title: data.shiftTitle,
        location: data.shiftLocation,
        description: `${data.organizationUnitName}\n\n${url}`,
        url,
        cancelled: true,
      };
    }),
    {
      method: 'CANCEL',
      organizer: organizer(),
      attendee: attendee(recipientEmail),
    },
  );
  return {
    filename: icsFileName(data.shiftTitle),
    content: Buffer.from(ics, 'utf8'),
    contentType: 'text/calendar; charset=utf-8; method=CANCEL',
  };
}
