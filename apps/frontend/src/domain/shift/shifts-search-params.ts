import { ShiftInstanceSortField, ShiftVisibility } from '@repo/data';
import {
  createParser,
  parseAsString,
  parseAsStringEnum,
  parseAsStringLiteral,
} from 'nuqs/server';
import {
  createFilterParsers,
  createTableParsers,
} from '@/components/data-table/table-params';
import { ownDayKey, parseDayKey } from '@/lib/formatting/zoned';

/**
 * A calendar day as `yyyy-MM-dd`: parsed to app-zone midnight (same instant on
 * server and browser), written from the date's own day (picker-local midnight).
 */
export const parseAsLocalDate = createParser({
  parse: (value) => parseDayKey(value) ?? null,
  serialize: (date) => ownDayKey(date),
  eq: (a, b) => a.getTime() === b.getTime(),
});

export const shiftsSearchParams = {
  ...createTableParsers(
    Object.values(ShiftInstanceSortField) as ShiftInstanceSortField[],
    ShiftInstanceSortField.Date,
    'asc',
  ),
  ...createFilterParsers(),
  dateFrom: parseAsLocalDate,
  dateTo: parseAsLocalDate,
  location: parseAsString.withDefault(''),
  visibility: parseAsStringEnum(Object.values(ShiftVisibility)),
  fill: parseAsStringLiteral(['', 'below', 'full'] as const).withDefault(''),
};
