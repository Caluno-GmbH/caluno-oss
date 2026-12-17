/** RFC 5545 calendar files, shared so the app download and email attachments match. */
export interface CalendarEntry {
  /** Stable per appointment, so re-importing updates instead of duplicating. */
  uid: string;
  startsAt: Date;
  endsAt: Date;
  title: string;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  cancelled?: boolean;
  sequence?: number;
}

export interface CalendarOptions {
  /** Shown by Apple and Google as the import's calendar name. */
  calendarName?: string;
  /** CANCEL tells calendars to update an existing entry with the same UID to cancelled. */
  method?: 'PUBLISH' | 'CANCEL';
  /**
   * Written on every entry. Outlook and Google match a CANCEL to an earlier
   * import only when the entry names an organizer (RFC 5546).
   */
  organizer?: { name?: string; email: string };
  /** Written on CANCEL entries only; PUBLISH files must not carry attendees. */
  attendee?: { email: string };
  now?: Date;
}

const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;
const encoder = new TextEncoder();

export function formatIcsDate(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** RFC 5545 §3.1: lines longer than 75 octets continue on a line starting with a space. */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= MAX_LINE_OCTETS) return line;
  const parts: string[] = [];
  let current = '';
  let currentOctets = 0;
  for (const char of line) {
    const octets = encoder.encode(char).length;
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (currentOctets + octets > limit) {
      parts.push(current);
      current = '';
      currentOctets = 0;
    }
    current += char;
    currentOctets += octets;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

function quoteParam(value: string): string {
  return `"${value.replace(/["\r\n]/g, '')}"`;
}

function eventLines(
  entry: CalendarEntry,
  stamp: string,
  options: CalendarOptions,
): string[] {
  const lines = [
    'BEGIN:VEVENT',
    `UID:${entry.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsDate(entry.startsAt)}`,
    `DTEND:${formatIcsDate(entry.endsAt)}`,
    `SEQUENCE:${entry.sequence ?? (entry.cancelled ? 1 : 0)}`,
    `STATUS:${entry.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escapeIcsText(entry.title)}`,
  ];
  if (entry.location) {
    lines.push(`LOCATION:${escapeIcsText(entry.location)}`);
  }
  if (entry.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(entry.description)}`);
  }
  if (entry.url) lines.push(`URL:${entry.url}`);
  if (options.organizer) {
    const cn = options.organizer.name
      ? `;CN=${quoteParam(options.organizer.name)}`
      : '';
    lines.push(`ORGANIZER${cn}:mailto:${options.organizer.email}`);
  }
  if (options.attendee && options.method === 'CANCEL') {
    lines.push(
      `ATTENDEE;PARTSTAT=DECLINED;ROLE=REQ-PARTICIPANT:mailto:${options.attendee.email}`,
    );
  }
  lines.push('END:VEVENT');
  return lines;
}

export function buildIcsCalendar(
  entries: CalendarEntry[],
  options: CalendarOptions = {},
): string {
  const stamp = formatIcsDate(options.now ?? new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Caluno//Calendar export//DE',
    'CALSCALE:GREGORIAN',
    `METHOD:${options.method ?? 'PUBLISH'}`,
  ];
  if (options.calendarName) {
    lines.push(`X-WR-CALNAME:${escapeIcsText(options.calendarName)}`);
  }
  for (const entry of entries) lines.push(...eventLines(entry, stamp, options));
  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join(CRLF)}${CRLF}`;
}

const UID_DOMAIN = 'caluno.org';

export const shiftInstanceUid = (instanceId: string) =>
  `shift-instance-${instanceId}@${UID_DOMAIN}`;

export const eventUid = (eventId: string) => `event-${eventId}@${UID_DOMAIN}`;

function localDay(date: Date, timeZone?: string): string {
  if (!timeZone) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** File name safe on every OS: lowercase ASCII, dashes, `.ics`. */
export function icsFileName(
  title: string,
  date?: Date,
  timeZone?: string,
): string {
  const slug =
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 'ss')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'caluno';
  return `${slug}${date ? `-${localDay(date, timeZone)}` : ''}.ics`;
}
