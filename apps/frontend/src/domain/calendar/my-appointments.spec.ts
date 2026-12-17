import { describe, expect, it } from 'bun:test';
import { EventInviteStatus, ShiftInviteStatus } from '@repo/data';
import {
  buildMyAppointmentsIcs,
  collectMyAppointments,
} from './my-appointments';

const page = <T>(items: T[]) => ({
  items,
  pagination: { total: items.length, limit: 100, offset: 0, hasMore: false },
});

function fakeSources() {
  const calls: { shift: unknown[]; event: unknown[] } = {
    shift: [],
    event: [],
  };
  const sources = {
    shift: {
      findMyShiftInstances: async (options: unknown) => {
        calls.shift.push(options);
        return page([
          {
            id: 'inst-2',
            actualStartsAt: '2026-12-12T09:00:00.000Z',
            actualEndsAt: '2026-12-12T10:00:00.000Z',
            master: { id: 'shift-1', title: 'Vorlesen' },
          },
        ]);
      },
    },
    event: {
      findMyEvents: async (options: unknown) => {
        calls.event.push(options);
        return page([
          {
            id: 'ev-1',
            title: 'Sommerfest',
            startsAt: '2026-12-05T12:00:00.000Z',
            endsAt: '2026-12-05T18:00:00.000Z',
          },
        ]);
      },
    },
  };
  // biome-ignore lint/suspicious/noExplicitAny: fakes cover only the fields the mapper reads
  return { sources: sources as any, calls };
}

describe('collectMyAppointments', () => {
  it('asks only for dates the volunteer holds a seat on', async () => {
    const { sources, calls } = fakeSources();
    await collectMyAppointments(sources, { baseUrl: 'https://example.test' });
    expect(calls.shift[0]).toMatchObject({
      statuses: [ShiftInviteStatus.Joined],
    });
    expect(calls.event[0]).toMatchObject({
      statuses: [EventInviteStatus.Joined],
    });
  });

  it('merges shifts and events in start order', async () => {
    const { sources } = fakeSources();
    const entries = await collectMyAppointments(sources, {
      baseUrl: 'https://example.test',
    });
    expect(entries.map((e) => e.uid)).toEqual([
      'event-ev-1@caluno.org',
      'shift-instance-inst-2@caluno.org',
    ]);
  });
});

describe('buildMyAppointmentsIcs', () => {
  it('names the calendar and includes every entry', async () => {
    const { sources } = fakeSources();
    const ics = await buildMyAppointmentsIcs(sources, {
      baseUrl: 'https://example.test',
      calendarName: 'Caluno – meine Termine',
    });
    expect(ics).toContain('X-WR-CALNAME:Caluno – meine Termine');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});
