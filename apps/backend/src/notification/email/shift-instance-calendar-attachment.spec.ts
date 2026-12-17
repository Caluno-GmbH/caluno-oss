import { describe, expect, it } from 'bun:test';
import {
  eventCalendarAttachment,
  shiftInstanceCalendarAttachment,
} from './shift-instance-calendar-attachment';

describe('shiftInstanceCalendarAttachment', () => {
  const data = {
    shiftId: 'shift-1',
    instanceId: 'instance-1',
    shiftTitle: 'Lesen im Park',
    shiftLocation: 'Altonaer Volkspark',
    organizationUnitName: 'Altonaer Lesepaten',
    startsAt: new Date('2026-12-14T23:30:00Z'),
    endsAt: new Date('2026-12-15T01:00:00Z'),
  };

  it('builds a PUBLISH calendar with the same UID as the app download', () => {
    const attachment = shiftInstanceCalendarAttachment(data);
    const ics = attachment.content.toString('utf8');

    expect(attachment.contentType).toBe(
      'text/calendar; charset=utf-8; method=PUBLISH',
    );
    expect(ics).toContain('METHOD:PUBLISH');
    expect(ics).toContain('UID:shift-instance-instance-1@caluno.org');
    expect(ics).toContain('DTSTART:20261214T233000Z');
    expect(ics).toContain('DTEND:20261215T010000Z');
    expect(ics).toContain('SUMMARY:Lesen im Park');
    expect(ics).toContain('LOCATION:Altonaer Volkspark');
    expect(ics).toContain('/shifts/shift-1?instanceId=instance-1');
  });

  it('names organizer on every file and the recipient on cancellations', () => {
    const publish = shiftInstanceCalendarAttachment(data).content.toString();
    expect(publish).toContain('ORGANIZER;CN="Caluno":mailto:');
    expect(publish).not.toContain('ATTENDEE');

    const cancel = shiftInstanceCalendarAttachment(data, {
      cancelled: true,
      recipientEmail: 'volunteer@example.test',
    })
      .content.toString()
      .replace(/\r\n /g, '');
    expect(cancel).toContain('ORGANIZER;CN="Caluno":mailto:');
    expect(cancel).toContain('mailto:volunteer@example.test');
  });

  it('names the file after the Berlin date of the shift', () => {
    expect(shiftInstanceCalendarAttachment(data).filename).toBe(
      'lesen-im-park-2026-12-15.ics',
    );
  });

  it('builds a cancellation that updates the existing entry', () => {
    const attachment = shiftInstanceCalendarAttachment(data, {
      cancelled: true,
    });
    const ics = attachment.content.toString('utf8');

    expect(attachment.contentType).toBe(
      'text/calendar; charset=utf-8; method=CANCEL',
    );
    expect(ics).toContain('METHOD:CANCEL');
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('SEQUENCE:1');
    expect(ics).toContain('UID:shift-instance-instance-1@caluno.org');
  });
});

describe('eventCalendarAttachment', () => {
  it('uses the event UID and link', () => {
    const ics = eventCalendarAttachment(
      {
        eventId: 'event-1',
        eventTitle: 'Lesesommer',
        organizationUnitName: 'Altonaer Lesepaten',
        startsAt: new Date('2026-12-14T13:00:00Z'),
        endsAt: new Date('2026-12-14T15:00:00Z'),
      },
      { cancelled: true },
    ).content.toString('utf8');

    expect(ics).toContain('UID:event-event-1@caluno.org');
    expect(ics).toContain('/events/event-1');
    expect(ics).toContain('STATUS:CANCELLED');
  });
});
