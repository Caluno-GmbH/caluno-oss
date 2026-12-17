import { DATE_PRESET_NAMES, formats } from '../formats';
import {
  addDays,
  dayKey,
  differenceInCalendarDays,
  isSameDay,
  startOfDay,
  startOfWeek,
} from '../zoned';

// Instants either side of Berlin midnight, and across both DST switches.
const INSTANTS = [
  '2026-12-06T23:30:00.000Z',
  '2026-12-07T00:30:00.000Z',
  '2026-03-28T23:30:00.000Z',
  '2026-03-29T00:30:00.000Z',
  '2026-10-24T22:30:00.000Z',
  '2026-10-25T01:30:00.000Z',
];

const NOW = new Date('2026-12-07T09:00:00.000Z');

export function render(locale: string): string[] {
  const f = formats(locale);
  const out: string[] = [];
  for (const iso of INSTANTS) {
    const date = new Date(iso);
    out.push(f.formatDate(date), f.formatDate(iso));
    for (const preset of DATE_PRESET_NAMES)
      out.push(f.formatDate(date, preset));
    out.push(
      f.formatDateTime(date),
      f.formatTime(date),
      f.formatRange(iso, '2026-12-08T10:00:00.000Z'),
      f.formatRange(iso, null),
      f.formatDateRange(iso, '2026-12-09T10:00:00.000Z'),
      f.formatDateRange(iso, '2027-01-09T10:00:00.000Z'),
      f.formatTimeRange(iso, '2026-12-08T10:00:00.000Z'),
      f.formatTimeRelativeToStart(new Date('2026-12-08T10:00:00.000Z'), date),
      JSON.stringify(f.formatWorkedPeriod(iso, '2026-12-08T10:00:00.000Z')),
      f.formatDuration(iso, NOW),
      f.formatDurationShort(iso, NOW),
      dayKey(startOfDay(date)),
      dayKey(startOfWeek(date)),
      dayKey(addDays(date, 1)),
      String(isSameDay(date, NOW)),
      String(differenceInCalendarDays(NOW, date)),
    );
  }
  return out;
}

if (import.meta.main) {
  console.log(JSON.stringify({ de: render('de'), en: render('en') }));
}
