import { describe, expect, it } from 'bun:test';
import {
  eventToCalendarEntry,
  shiftInstanceToCalendarEntry,
} from './calendar-entries';
import { collectAllPages } from './collect-appointments';

const baseUrl = 'https://example.test';

describe('shiftInstanceToCalendarEntry', () => {
  const instance = {
    id: 'inst-1',
    actualStartsAt: '2026-12-10T08:30:00.000Z',
    actualEndsAt: '2026-12-10T10:00:00.000Z',
    master: {
      id: 'shift-1',
      title: 'Vorlesen',
      location: 'Bibliothek',
      organizationUnit: { name: 'Lesepaten Nord' },
    },
  };

  it('uses a UID that stays the same for the same date', () => {
    const a = shiftInstanceToCalendarEntry(instance, { baseUrl });
    const b = shiftInstanceToCalendarEntry(instance, { baseUrl });
    expect(a.uid).toBe('shift-instance-inst-1@caluno.org');
    expect(a.uid).toBe(b.uid);
  });

  it('links back to the date and prefers the instance title', () => {
    const entry = shiftInstanceToCalendarEntry(
      { ...instance, overrideTitle: 'Vorlesen (Weihnachten)' },
      { baseUrl },
    );
    expect(entry.title).toBe('Vorlesen (Weihnachten)');
    expect(entry.url).toBe(
      'https://example.test/shifts/shift-1?instanceId=inst-1',
    );
    expect(entry.description).toBe(
      'Lesepaten Nord\n\nhttps://example.test/shifts/shift-1?instanceId=inst-1',
    );
  });

  it('marks cancelled dates', () => {
    expect(
      shiftInstanceToCalendarEntry(
        { ...instance, isCancelled: true },
        { baseUrl },
      ).cancelled,
    ).toBe(true);
  });
});

describe('eventToCalendarEntry', () => {
  it('maps an event with a stable UID and link', () => {
    const entry = eventToCalendarEntry(
      {
        id: 'ev-1',
        title: 'Sommerfest',
        startsAt: '2026-12-12T12:00:00.000Z',
        endsAt: '2026-12-12T18:00:00.000Z',
      },
      { baseUrl },
    );
    expect(entry.uid).toBe('event-ev-1@caluno.org');
    expect(entry.url).toBe('https://example.test/events/ev-1');
  });
});

describe('collectAllPages', () => {
  it('follows pages until hasMore is false', async () => {
    const offsets: number[] = [];
    const items = await collectAllPages(async (offset) => {
      offsets.push(offset);
      return {
        items: [offset],
        pagination: { hasMore: offset < 200 },
      };
    });
    expect(offsets).toEqual([0, 100, 200]);
    expect(items).toEqual([0, 100, 200]);
  });

  it('stops after a bounded number of pages', async () => {
    const items = await collectAllPages(async (offset) => ({
      items: [offset],
      pagination: { hasMore: true },
    }));
    expect(items).toHaveLength(20);
  });
});
