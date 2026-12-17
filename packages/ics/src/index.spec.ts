import { describe, expect, it } from 'bun:test';
import {
  buildIcsCalendar,
  escapeIcsText,
  foldIcsLine,
  formatIcsDate,
  icsFileName,
} from './index';

const now = new Date('2026-12-03T10:00:00.000Z');

describe('formatIcsDate', () => {
  it('writes UTC basic format so every calendar converts to local time', () => {
    expect(formatIcsDate(new Date('2026-12-10T08:30:00.000Z'))).toBe(
      '20261210T083000Z',
    );
  });
});

describe('escapeIcsText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeIcsText('a\\b; c, d\ne')).toBe('a\\\\b\\; c\\, d\\ne');
  });
});

describe('foldIcsLine', () => {
  it('keeps short lines as they are', () => {
    expect(foldIcsLine('SUMMARY:Lesen')).toBe('SUMMARY:Lesen');
  });

  it('folds at 75 octets without splitting multi-byte characters', () => {
    const line = `DESCRIPTION:${'ä'.repeat(80)}`;
    const folded = foldIcsLine(line);
    const encoder = new TextEncoder();
    for (const part of folded.split('\r\n')) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(
      folded
        .split('\r\n')
        .map((p, i) => (i ? p.slice(1) : p))
        .join(''),
    ).toBe(line);
  });
});

/** Undo RFC 5545 line folding so assertions see whole lines. */
const unfold = (ics: string) => ics.replace(/\r\n /g, '');

describe('buildIcsCalendar', () => {
  const entry = {
    uid: 'shift-instance-1@caluno.org',
    startsAt: new Date('2026-12-10T08:30:00.000Z'),
    endsAt: new Date('2026-12-10T10:00:00.000Z'),
    title: 'Vorlesen, Grundschule',
    location: 'Bibliothek Altona',
    url: 'https://example.test/shifts/1',
  };

  it('builds a valid calendar with CRLF line endings', () => {
    const ics = buildIcsCalendar([entry], { now, calendarName: 'Caluno' });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('X-WR-CALNAME:Caluno');
    expect(ics).toContain('UID:shift-instance-1@caluno.org');
    expect(ics).toContain('DTSTART:20261210T083000Z');
    expect(ics).toContain('DTEND:20261210T100000Z');
    expect(ics).toContain('DTSTAMP:20261203T100000Z');
    expect(ics).toContain('SUMMARY:Vorlesen\\, Grundschule');
    expect(ics).toContain('STATUS:CONFIRMED');
    expect(ics).not.toMatch(/[^\r]\n/);
  });

  it('writes the organizer, and the attendee on CANCEL files only', () => {
    const options = {
      now,
      organizer: { name: 'Caluno', email: 'noreply@caluno.org' },
      attendee: { email: 'volunteer@example.test' },
    };
    const cancel = unfold(
      buildIcsCalendar([{ ...entry, cancelled: true }], {
        ...options,
        method: 'CANCEL',
      }),
    );
    expect(cancel).toContain('ORGANIZER;CN="Caluno":mailto:noreply@caluno.org');
    expect(cancel).toContain('mailto:volunteer@example.test');

    const publish = unfold(buildIcsCalendar([entry], options));
    expect(publish).toContain(
      'ORGANIZER;CN="Caluno":mailto:noreply@caluno.org',
    );
    expect(publish).not.toContain('ATTENDEE');
  });

  it('marks cancelled dates and carries the sequence', () => {
    const ics = buildIcsCalendar([{ ...entry, cancelled: true, sequence: 2 }], {
      now,
    });
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('SEQUENCE:2');
  });

  it('writes one VEVENT per entry', () => {
    const ics = buildIcsCalendar(
      [entry, { ...entry, uid: 'event-2@caluno.org' }],
      {
        now,
      },
    );
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});

describe('icsFileName', () => {
  it('builds an ASCII slug with the local date', () => {
    expect(
      icsFileName('Lesen & Spaß in der Bücherei', new Date(2026, 11, 10, 9)),
    ).toBe('lesen-spass-in-der-bucherei-2026-12-10.ics');
  });

  it('uses the given time zone for the date', () => {
    expect(
      icsFileName(
        'Spätdienst',
        new Date('2026-12-10T23:30:00Z'),
        'Europe/Berlin',
      ),
    ).toBe('spatdienst-2026-12-11.ics');
  });

  it('falls back to a generic name', () => {
    expect(icsFileName('!!!')).toBe('caluno.ics');
  });
});

describe('cancellation', () => {
  it('marks the entry cancelled with a higher sequence', () => {
    const ics = buildIcsCalendar(
      [
        {
          uid: 'shift-instance-1@caluno.org',
          startsAt: new Date('2026-12-18T15:00:00Z'),
          endsAt: new Date('2026-12-18T16:00:00Z'),
          title: 'Lesen',
          cancelled: true,
        },
      ],
      { method: 'CANCEL', now: new Date('2026-12-04T16:00:00Z') },
    );
    expect(ics).toContain('METHOD:CANCEL');
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('SEQUENCE:1');
  });
});
