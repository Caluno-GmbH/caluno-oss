'use client';

import {
  Button,
  Card,
  CardContent,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@repo/ui';
import { parseISO } from 'date-fns';
import { CalendarIcon, Check, ClockIcon, RepeatIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { useMoreBelow } from '../lib/use-more-below';
import {
  ContactRequest,
  hasContactWay,
  type OrgContact,
} from './cancel-shift-contact';

export interface CancelOutcome {
  kind: 'offered' | 'cancelled';
  shiftTitle: string;
  startsAt: string;
  endsAt: string;
  /** Set for short-notice cancellations: asks to get in touch. */
  contact?: OrgContact & { dateLabel: string };
}

// Module-level like JoinedSuccessDialog: the cancelling button re-renders
// into another state before the volunteer has read the dialog.
let current: CancelOutcome | null = null;
const listeners = new Set<() => void>();

function setCurrent(next: CancelOutcome | null) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const showCancelOutcome = (outcome: CancelOutcome) =>
  setCurrent(outcome);

const OFFER_STEPS = [
  'outcomeOfferedStep1',
  'outcomeOfferedStep2',
  'outcomeOfferedStep3',
] as const;

/** Mounted once in the root layout, next to JoinedSuccessDialog. */
export function CancelOutcomeDialog() {
  const outcome = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  const onClose = () => {
    setCurrent(null);
  };
  const t = useTranslations('Shift.seatOffer');
  const { formatDate, formatTimeRange } = useFormatting();
  const offered = outcome?.kind === 'offered';
  const { contentRef, moreBelow, update } = useMoreBelow();

  return (
    <Dialog open={outcome != null} onOpenChange={(open) => !open && onClose()}>
      {outcome && (
        <DialogContent
          ref={contentRef}
          onScroll={update}
          className="@container max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto px-4 pt-10 pb-4 sm:max-w-md sm:p-6"
        >
          <DialogHeader className="items-center gap-3 text-center sm:gap-4">
            <div
              className={cn(
                'flex size-16 items-center justify-center rounded-full sm:mt-6 sm:size-20',
                offered ? 'bg-muted' : 'bg-success',
              )}
            >
              {offered ? (
                <RepeatIcon
                  className="size-8 text-foreground sm:size-10"
                  strokeWidth={3}
                />
              ) : (
                <Check
                  className="size-8 text-success-foreground sm:size-10"
                  strokeWidth={3}
                />
              )}
            </div>
            <DialogTitle className="text-xl font-bold sm:text-2xl">
              {offered ? t('outcomeOfferedTitle') : t('outcomeCancelledTitle')}
            </DialogTitle>
            <DialogDescription className="max-w-sm text-balance text-center">
              {offered
                ? t('outcomeOfferedBody')
                : !outcome.contact
                  ? t('outcomeCancelledBody')
                  : hasContactWay(outcome.contact)
                    ? t('outcomeCancelledBodyShort')
                    : t('outcomeCancelledBodyShortNoContact')}
            </DialogDescription>
          </DialogHeader>

          <Card className="gap-0 bg-muted py-3 shadow-none">
            <CardContent className="flex flex-col items-center gap-0.5 text-center">
              <p className="mb-0.5 break-words font-bold">
                {outcome.shiftTitle}
              </p>
              <p className="flex items-center gap-1.5 text-sm">
                <CalendarIcon className="size-4 shrink-0" />
                {formatDate(
                  parseISO(outcome.startsAt),
                  'weekdayLongDayMonthLong',
                )}
              </p>
              <p className="flex items-center gap-1.5 text-sm">
                <ClockIcon className="size-4 shrink-0" />
                {formatTimeRange(outcome.startsAt, outcome.endsAt)}
              </p>
            </CardContent>
          </Card>

          {outcome.contact && hasContactWay(outcome.contact) && (
            <ContactRequest
              contact={outcome.contact}
              dateLabel={outcome.contact.dateLabel}
              shiftTitle={outcome.shiftTitle}
            />
          )}

          {offered && (
            <ol className="space-y-2 text-sm">
              {OFFER_STEPS.map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-bold text-xs tabular-nums">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{t(step)}</span>
                </li>
              ))}
            </ol>
          )}

          <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-col gap-2 border-t bg-background px-4 pt-3 pb-4 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
            {moreBelow && (
              <div className="pointer-events-none absolute inset-x-0 bottom-full h-14 bg-gradient-to-t from-background to-transparent" />
            )}
            <Button type="button" size="xl" onClick={onClose}>
              {t('outcomeDone')}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
