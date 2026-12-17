'use client';

import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@repo/ui';
import {
  CalendarIcon,
  CalendarPlusIcon,
  Check,
  ClockIcon,
  MapPinIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { useFormatting } from '@/lib/formatting/use-formatting';
import {
  type CalendarSource,
  downloadCalendarEntry,
  toCalendarEntry,
} from './add-to-calendar-button';

// Module-level like the toaster: the joining component often unmounts
// (list refetch, refresh) before the volunteer has read the dialog.
let current: CalendarSource | null = null;
const listeners = new Set<() => void>();

function setCurrent(next: CalendarSource | null) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const showJoinedDialog = (source: CalendarSource) => setCurrent(source);

/** Mounted once in the root layout, next to the toaster. */
export function JoinedSuccessDialog() {
  const source = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  const onClose = () => setCurrent(null);
  const t = useTranslations('CalendarExport');
  const { formatDate, formatTimeRange, formatDateRange } = useFormatting();

  const entry = source ? toCalendarEntry(source) : null;
  const isMultiDay =
    entry != null &&
    entry.startsAt.toDateString() !== entry.endsAt.toDateString();

  return (
    <Dialog open={entry != null} onOpenChange={(open) => !open && onClose()}>
      {entry && (
        <DialogContent className="@container max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto px-4 pt-10 pb-4 sm:max-w-md sm:p-6">
          <DialogHeader className="items-center gap-3 text-center sm:gap-4">
            <div className="flex size-16 items-center justify-center rounded-full bg-success sm:mt-6 sm:size-20">
              <Check
                className="size-8 text-success-foreground sm:size-10"
                strokeWidth={3}
              />
            </div>
            <DialogTitle className="text-xl font-bold sm:text-2xl">
              {t('joinedTitle')}
            </DialogTitle>
            <DialogDescription className="max-w-sm text-balance text-center">
              {source?.event ? t('joinedBodyEvent') : t('joinedBodyShift')}
            </DialogDescription>
          </DialogHeader>

          <Card className="bg-muted shadow-none">
            <CardContent className="flex flex-col items-center gap-2 text-center">
              <p className="break-words font-bold">{entry.title}</p>
              {isMultiDay ? (
                <p className="flex items-center gap-1.5 text-sm">
                  <CalendarIcon className="size-4 shrink-0" />
                  {formatDateRange(entry.startsAt, entry.endsAt)}
                </p>
              ) : (
                <>
                  <p className="flex items-center gap-1.5 text-sm">
                    <CalendarIcon className="size-4 shrink-0" />
                    {formatDate(entry.startsAt, 'weekdayLongDayMonthLong')}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm">
                    <ClockIcon className="size-4 shrink-0" />
                    {formatTimeRange(entry.startsAt, entry.endsAt)}
                  </p>
                </>
              )}
              {entry.location && (
                <p className="text-balance break-words text-sm text-muted-foreground">
                  <MapPinIcon className="mr-1.5 inline size-4 -translate-y-px" />
                  {entry.location}
                </p>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col gap-2">
            <Button
              type="button"
              size="xl"
              className="w-full px-4 has-[>svg]:px-4"
              onClick={() => downloadCalendarEntry(entry)}
            >
              <CalendarPlusIcon className="size-5" />
              <span className="@min-[19rem]:hidden">
                {t('addToCalendarShort')}
              </span>
              <span className="hidden @min-[19rem]:inline">
                {t('addToCalendar')}
              </span>
            </Button>
            <Button type="button" variant="ghost" size="lg" onClick={onClose}>
              {t('joinedDone')}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
