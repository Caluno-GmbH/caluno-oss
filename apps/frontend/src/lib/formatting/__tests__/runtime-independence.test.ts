import { describe, expect, it } from 'bun:test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type DatePreset, formats } from '../formats';
import {
  addDays,
  dayKey,
  differenceInCalendarDays,
  parseDayKey,
  startOfDay,
  startOfWeek,
} from '../zoned';

const FIXTURE = fileURLToPath(
  new URL('./render-formats.fixture.ts', import.meta.url),
);

type Rendered = { de: string[]; en: string[] };

// The process zone is fixed at startup (Bun ignores later `process.env.TZ`
// writes), so each zone renders in its own subprocess.
function renderIn(timeZone: string): Promise<Rendered> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FIXTURE], {
      env: { ...process.env, TZ: timeZone },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve(JSON.parse(stdout)) : reject(new Error(stderr)),
    );
  });
}

describe('formatting is independent of the runtime time zone', () => {
  it('renders identical de and en strings under every process TZ', async () => {
    const [berlin, ...others] = await Promise.all(
      ['Europe/Berlin', 'UTC', 'America/Los_Angeles', 'Asia/Tokyo'].map(
        renderIn,
      ),
    );
    expect(berlin?.de.length).toBeGreaterThan(100);
    for (const rendered of others) expect(rendered).toEqual(berlin);
  });
});

describe('date presets', () => {
  const date = new Date('2026-09-08T10:00:00.000Z');
  const expected: Record<DatePreset, [string, string]> = {
    weekdayShort: ['Di.', 'Tue'],
    weekdayNarrow: ['D', 'T'],
    dayNumeric: ['8', '8'],
    monthShort: ['Sep.', 'Sep'],
    monthYear: ['September 2026', 'September 2026'],
    dayMonthShort: ['8. Sep.', '8 Sep'],
    dayMonthLong: ['8. September', '8 September'],
    dayMonthNumeric: ['8.9.', '08/09'],
    dayMonthYearShort: ['8. Sep. 2026', '8 Sep 2026'],
    dateLong: ['8. September 2026', '8 September 2026'],
    weekdayDayMonthShort: ['Di., 8. Sep.', 'Tue 8 Sep'],
    weekdayDayMonthYearShort: ['Di., 8. Sep. 2026', 'Tue, 8 Sep 2026'],
    weekdayDayMonthLong: ['Di., 8. September', 'Tue 8 September'],
    weekdayLongDayMonthLong: ['Dienstag, 8. September', 'Tuesday 8 September'],
    weekdayDayMonthNumeric: ['Di., 08.09.', 'Tue 08/09'],
    dateTimeMedium: ['08.09.2026, 12:00', '8 Sep 2026, 12:00'],
  };

  for (const [preset, [de, en]] of Object.entries(expected)) {
    it(preset, () => {
      expect(formats('de').formatDate(date, preset as DatePreset)).toBe(de);
      expect(formats('en').formatDate(date, preset as DatePreset)).toBe(en);
    });
  }
});

describe('formatDateRange', () => {
  it('collapses a shared month and year', () => {
    const from = '2026-12-07T10:00:00.000Z';
    const to = '2026-12-09T10:00:00.000Z';
    expect(formats('de').formatDateRange(from, to)).toBe('7.–9. Dezember 2026');
    expect(formats('en').formatDateRange(from, to)).toBe('7–9 December 2026');
  });

  it('collapses a shared year', () => {
    const from = '2026-11-07T10:00:00.000Z';
    const to = '2026-12-09T10:00:00.000Z';
    expect(formats('de').formatDateRange(from, to)).toBe(
      '7. November – 9. Dezember 2026',
    );
    expect(formats('en').formatDateRange(from, to)).toBe(
      '7 November – 9 December 2026',
    );
  });

  it('shows both years across a year boundary', () => {
    expect(
      formats('en').formatDateRange(
        '2026-12-30T10:00:00.000Z',
        '2027-01-02T10:00:00.000Z',
      ),
    ).toBe('30 December 2026 – 2 January 2027');
  });

  it('shows a single day once', () => {
    expect(
      formats('de').formatDateRange(
        '2026-12-07T08:00:00.000Z',
        '2026-12-07T20:00:00.000Z',
      ),
    ).toBe('7. Dezember 2026');
  });
});

describe('zoned calendar helpers', () => {
  it('puts 23:30Z on the next Berlin day in winter', () => {
    const late = new Date('2026-12-06T23:30:00.000Z');
    expect(dayKey(late)).toBe('2026-12-07');
    expect(startOfDay(late).getTime()).toBe(
      Date.parse('2026-12-06T23:00:00.000Z'),
    );
  });

  it('puts 22:30Z on the next Berlin day in summer', () => {
    const late = new Date('2026-06-14T22:30:00.000Z');
    expect(dayKey(late)).toBe('2026-06-15');
    expect(startOfDay(late).getTime()).toBe(
      Date.parse('2026-06-14T22:00:00.000Z'),
    );
  });

  it('handles the autumn DST switch (25 Oct 2026, 03:00 CEST → 02:00 CET)', () => {
    expect(dayKey(new Date('2026-10-24T22:30:00.000Z'))).toBe('2026-10-25');
    expect(dayKey(new Date('2026-10-25T22:30:00.000Z'))).toBe('2026-10-25');
    expect(dayKey(new Date('2026-10-25T23:30:00.000Z'))).toBe('2026-10-26');
    const sunday = startOfDay(new Date('2026-10-25T12:00:00.000Z'));
    expect(sunday.getTime()).toBe(Date.parse('2026-10-24T22:00:00.000Z'));
    expect(addDays(sunday, 1).getTime()).toBe(
      Date.parse('2026-10-25T23:00:00.000Z'),
    );
  });

  it('keeps 00:30Z on the same Berlin day', () => {
    expect(dayKey(new Date('2026-12-07T00:30:00.000Z'))).toBe('2026-12-07');
  });

  it('adds calendar days across the spring DST switch', () => {
    const before = startOfDay(new Date('2026-03-28T12:00:00.000Z'));
    const after = addDays(before, 1);
    expect(dayKey(after)).toBe('2026-03-29');
    expect(after.getTime()).toBe(Date.parse('2026-03-28T23:00:00.000Z'));
    expect(addDays(after, 1).getTime()).toBe(
      Date.parse('2026-03-29T22:00:00.000Z'),
    );
  });

  it('counts calendar days in Berlin', () => {
    expect(
      differenceInCalendarDays(
        new Date('2026-12-07T00:30:00.000Z'),
        new Date('2026-12-06T22:30:00.000Z'),
      ),
    ).toBe(1);
  });

  it('starts weeks on Monday', () => {
    expect(dayKey(startOfWeek(new Date('2026-12-06T12:00:00.000Z')))).toBe(
      '2026-11-30',
    );
  });

  it('parses a day key to Berlin midnight', () => {
    expect(parseDayKey('2026-12-07')?.getTime()).toBe(
      Date.parse('2026-12-06T23:00:00.000Z'),
    );
    expect(parseDayKey('2026-06-15')?.getTime()).toBe(
      Date.parse('2026-06-14T22:00:00.000Z'),
    );
  });

  it('rejects malformed or impossible day keys', () => {
    expect(parseDayKey('2026-02-30')).toBeUndefined();
    expect(parseDayKey('not-a-date')).toBeUndefined();
  });
});
