'use client';

import { buildIcsCalendar, type CalendarEntry } from '@repo/ics';
import { ActionTooltip, Button, cn } from '@repo/ui';
import { CalendarPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  type EventForCalendar,
  eventToCalendarEntry,
  icsFileName,
  type ShiftInstanceForCalendar,
  shiftInstanceToCalendarEntry,
} from '../calendar-entries';
import { downloadIcs } from '../download-ics';

export const appBaseUrl = () =>
  process.env.NEXT_PUBLIC_WEB_URL || window.location.origin;

export type CalendarSource =
  | { shiftInstance: ShiftInstanceForCalendar; event?: never }
  | { event: EventForCalendar; shiftInstance?: never };

export function toCalendarEntry(source: CalendarSource): CalendarEntry {
  const baseUrl = appBaseUrl();
  return source.shiftInstance
    ? shiftInstanceToCalendarEntry(source.shiftInstance, { baseUrl })
    : eventToCalendarEntry(source.event, { baseUrl });
}

export function downloadCalendarEntry(entry: CalendarEntry) {
  downloadIcs(
    buildIcsCalendar([entry]),
    icsFileName(entry.title, entry.startsAt),
  );
}

/** Secondary icon action for detail pages; the joined dialog carries the full-size CTA. */
export function AddToCalendarButton({
  className,
  ...source
}: { className?: string } & CalendarSource) {
  const t = useTranslations('CalendarExport');

  return (
    <ActionTooltip label={t('addToCalendar')}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={t('addToCalendar')}
        className={cn('shrink-0 rounded-xl', className)}
        onClick={() => downloadCalendarEntry(toCalendarEntry(source))}
      >
        <CalendarPlusIcon className="size-5" />
      </Button>
    </ActionTooltip>
  );
}
