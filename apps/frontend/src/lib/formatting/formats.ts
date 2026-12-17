import {
  format as dateFnsFormat,
  formatDuration as dateFnsFormatDuration,
  intervalToDuration,
  isSameMonth,
  isSameYear,
  parseISO,
} from 'date-fns';
import { intlLocaleTag, localeDateFns } from '@/i18n/locales';
import { appTz, isSameDay } from './zoned';

type PatternLocale = 'de' | 'en';

/**
 * Named date shapes. Each maps to a date-fns pattern per locale, so server
 * and browser render identical strings (Intl output depends on the runtime's
 * ICU data and differs between Node and browsers).
 */
const DATE_PRESETS = {
  weekdayShort: { de: 'EEE', en: 'EEE' },
  weekdayNarrow: { de: 'EEEEE', en: 'EEEEE' },
  dayNumeric: { de: 'd', en: 'd' },
  monthShort: { de: 'MMM', en: 'MMM' },
  monthYear: { de: 'LLLL yyyy', en: 'LLLL yyyy' },
  dayMonthShort: { de: 'd. MMM', en: 'd MMM' },
  dayMonthLong: { de: 'd. MMMM', en: 'd MMMM' },
  dayMonthNumeric: { de: 'd.M.', en: 'dd/MM' },
  dayMonthYearShort: { de: 'PP', en: 'PP' },
  dateLong: { de: 'PPP', en: 'PPP' },
  weekdayDayMonthShort: { de: 'EEE, d. MMM', en: 'EEE d MMM' },
  weekdayDayMonthYearShort: { de: 'EEE, d. MMM yyyy', en: 'EEE, d MMM yyyy' },
  weekdayDayMonthLong: { de: 'EEE, d. MMMM', en: 'EEE d MMMM' },
  weekdayLongDayMonthLong: { de: 'EEEE, d. MMMM', en: 'EEEE d MMMM' },
  weekdayDayMonthNumeric: { de: 'EEE, dd.MM.', en: 'EEE dd/MM' },
  dateTimeMedium: { de: 'P, p', en: 'PP, p' },
} satisfies Record<string, Record<PatternLocale, string>>;

export type DatePreset = keyof typeof DATE_PRESETS;

export const DATE_PRESET_NAMES = Object.keys(DATE_PRESETS) as DatePreset[];

/** Accepts an app locale (`de`) or an Intl tag (`en-GB`); anything else is German. */
export const datePattern = (preset: DatePreset, locale: string): string =>
  DATE_PRESETS[preset][locale.toLowerCase().startsWith('en') ? 'en' : 'de'];

const DURATION_UNITS_DE = { hour: 'Std.', minute: 'Min.', sep: ' ' };
const DURATION_UNITS: Record<string, typeof DURATION_UNITS_DE> = {
  'en-GB': { hour: 'h', minute: 'm', sep: '' },
  'de-DE': DURATION_UNITS_DE,
};

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export const formats = (locale: string) => {
  // Parse date strings with date-fns (never `new Date(string)`) so parsing is
  // engine- and timezone-independent across SSR and the client.
  const toDate = (value: string | Date): Date =>
    value instanceof Date ? value : parseISO(value);

  const formatOptions = { locale: localeDateFns(locale), ...appTz };
  const format = (date: string | Date, formatting: string) =>
    dateFnsFormat(toDate(date), formatting, formatOptions);

  const formatDate = (date: string | Date, preset?: DatePreset) =>
    format(date, preset ? datePattern(preset, intlLocaleTag(locale)) : 'P');
  const formatDateTime = (date: string | Date) => format(date, 'Pp');

  // Compact clock for an end time shown next to a start: time only on the same
  // calendar day, otherwise prefixed with the weekday ("Fri 02:00").
  const formatTimeRelativeToStart = (end: Date, start: Date) =>
    isSameDay(end, start) ? format(end, 'HH:mm') : format(end, 'EEE HH:mm');
  const formatTime = (date: string | Date) => format(date, 'p');

  const formatRange = (
    from: string | Date,
    to?: string | Date | null,
    noEndDateLabel = 'open',
    fromFormat = 'Pp',
    toFormat = 'Pp',
  ) => {
    const fromDate = toDate(from);

    if (to) {
      const toDateValue = toDate(to);

      if (isSameDay(toDateValue, fromDate)) {
        return `${formatDate(fromDate)} ${formatTime(fromDate)} - ${formatTime(toDateValue)}`;
      }

      return `${format(fromDate, fromFormat)} - ${format(toDateValue, toFormat)}`;
    } else {
      return `${format(fromDate, fromFormat)} - ${noEndDateLabel}`;
    }
  };

  const formatDateRange = (from: string | Date, to: string | Date) => {
    const fromDate = toDate(from);
    const toDateValue = toDate(to);
    const end = format(toDateValue, 'PPP');
    const de = !intlLocaleTag(locale).startsWith('en');

    if (isSameDay(fromDate, toDateValue)) return end;
    if (isSameMonth(fromDate, toDateValue, appTz)) {
      return `${format(fromDate, de ? 'd.' : 'd')}–${end}`;
    }
    if (isSameYear(fromDate, toDateValue, appTz)) {
      return `${format(fromDate, datePattern('dayMonthLong', intlLocaleTag(locale)))} – ${end}`;
    }
    return `${format(fromDate, 'PPP')} – ${end}`;
  };

  const formatTimeRange = (from: string | Date, to: string | Date) =>
    `${formatTime(from)} - ${formatTime(to)}`;

  // Splits a worked period into a date line and a time-range line. When the
  // entry crosses midnight in Europe/Berlin, the end date is appended to the
  // time line so the range is unambiguous.
  const formatWorkedPeriod = (
    from: string | Date,
    to?: string | Date | null,
    openLabel = 'open',
  ): { date: string; time: string } => {
    const fromDate = toDate(from);
    const date = formatDate(fromDate);

    if (!to) {
      return { date, time: `${formatTime(fromDate)} - ${openLabel}` };
    }

    const toDateValue = toDate(to);
    const crossesDay = !isSameDay(fromDate, toDateValue);
    const endSuffix = crossesDay ? ` (${formatDate(toDateValue)})` : '';

    return {
      date,
      time: `${formatTime(fromDate)} - ${formatTime(toDateValue)}${endSuffix}`,
    };
  };

  const formatDuration = (from: Date | string, to?: Date | string | null) => {
    const start = toDate(from);
    const end = to ? toDate(to) : new Date();

    const duration = intervalToDuration({ start, end }, appTz);

    return dateFnsFormatDuration(duration, {
      zero: false,
      format: ['days', 'hours', 'minutes'],
      locale: localeDateFns(locale),
    });
  };

  const formatDurationByMinutes = (minutes: number): string => {
    const duration = intervalToDuration(
      { start: 0, end: minutes * 60 * 1000 },
      appTz,
    );

    return dateFnsFormatDuration(duration, {
      zero: false,
      format: ['days', 'hours', 'minutes'],
      locale: localeDateFns(locale),
    });
  };

  // Pinned, not Intl units: the test runtime's reduced ICU renders German as "h/min".
  const durationUnits =
    DURATION_UNITS[intlLocaleTag(locale)] ?? DURATION_UNITS_DE;

  const formatHoursMinutesShort = (totalMinutes: number): string => {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    const { hour, minute, sep } = durationUnits;
    if (h > 0 && m > 0) return `${h}${sep}${hour} ${m}${sep}${minute}`;
    if (h > 0) return `${h}${sep}${hour}`;
    return `${m}${sep}${minute}`;
  };

  const formatDurationShort = (
    from: Date | string,
    to?: Date | string | null,
  ): string => {
    const start = toDate(from);
    const end = to ? toDate(to) : new Date();
    const totalMinutes = Math.round((end.getTime() - start.getTime()) / 60_000);
    return formatHoursMinutesShort(totalMinutes);
  };

  const formatDurationByMinutesShort = (minutes: number): string =>
    formatHoursMinutesShort(minutes);

  return {
    formatDate,
    formatDateTime,
    formatTime,
    formatTimeRelativeToStart,
    formatRange,
    formatDateRange,
    formatTimeRange,
    formatWorkedPeriod,
    formatDuration,
    formatDurationByMinutes,
    formatDurationShort,
    formatDurationByMinutesShort,
  };
};
