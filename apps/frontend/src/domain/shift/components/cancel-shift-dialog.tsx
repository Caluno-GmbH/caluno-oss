'use client';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  cn,
} from '@repo/ui';
import { ChevronRightIcon, RepeatIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentProps, useCallback, useState } from 'react';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { useMoreBelow } from '../lib/use-more-below';
import { type OrgContact, ShortNoticeContact } from './cancel-shift-contact';

/**
 * Published by the EE reason picker through `onValue`: records the chosen
 * reason once the cancellation went through. Absent in OSS.
 */
export type SubmitCancelReason = (instanceId: string) => Promise<void>;

/** Keeps tall dialogs reachable on small phones and above the keyboard. */
const DIALOG_CONTENT_CLASS =
  'grid-cols-[minmax(0,1fr)] max-h-[calc(100dvh-2rem)] overflow-y-auto';

type ButtonProps = ComponentProps<typeof Button>;

export interface CancelDialogProps {
  dateLabel: string;
  shiftTitle?: string;
  isPending: boolean;
  onCancel: (submitReason: SubmitCancelReason | null) => void;
  /** Omitted when offering is not possible: the dialog opens on the cancel step. */
  onOffer?: () => void;
  /** Present inside 48 h: asks the volunteer to contact the organisation. */
  contact?: OrgContact;
  triggerLabel?: string;
  triggerVariant?: ButtonProps['variant'];
  triggerSize?: ButtonProps['size'];
  hasOpenOffer?: boolean;
  className?: string;
}

const OPTION_CLASS =
  'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function CancelShiftDialog({
  dateLabel,
  shiftTitle = '',
  isPending,
  onCancel,
  onOffer,
  contact,
  triggerLabel,
  triggerVariant = 'outline',
  triggerSize = 'xl',
  hasOpenOffer = false,
  className,
}: CancelDialogProps) {
  const t = useTranslations('Shift.seatOffer');
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'choose' | 'cancel'>('choose');
  const [submitReason, setSubmitReason] = useState<SubmitCancelReason | null>(
    null,
  );
  const publishSubmitReason = useCallback(
    (submit: SubmitCancelReason) => setSubmitReason(() => submit),
    [],
  );
  const choosing = step === 'choose' && onOffer;
  const { contentRef, moreBelow, update } = useMoreBelow();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setStep('choose');
        setSubmitReason(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant={triggerVariant}
          size={triggerSize}
          className={className}
        >
          {triggerLabel ?? t('cancelOption')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        ref={contentRef}
        onScroll={update}
        className={DIALOG_CONTENT_CLASS}
      >
        {choosing ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('chooseTitle', { date: dateLabel })}
              </AlertDialogTitle>
              <AlertDialogDescription>{t('chooseBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOffer();
                }}
                className={cn(
                  OPTION_CLASS,
                  'border-2 border-primary bg-primary/5 hover:bg-primary/10',
                )}
              >
                <RepeatIcon className="mt-0.5 size-6 shrink-0 text-primary" />
                <span className="flex-1 space-y-1">
                  <span className="block text-lg font-bold">
                    {t('offerOption')}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t('offerOptionBody')}
                  </span>
                </span>
                <ChevronRightIcon className="size-5 shrink-0 self-center text-muted-foreground" />
              </button>
              <button
                type="button"
                onClick={() => setStep('cancel')}
                className={cn(OPTION_CLASS, 'hover:bg-accent')}
              >
                <XIcon className="mt-0.5 size-6 shrink-0 text-muted-foreground" />
                <span className="flex-1 space-y-1">
                  <span className="block text-lg font-bold">
                    {t('cancelOption')}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t('cancelOptionBody')}
                  </span>
                </span>
                <ChevronRightIcon className="size-5 shrink-0 self-center text-muted-foreground" />
              </button>
            </div>
            <AlertDialogCancel variant="ghost" size="lg">
              {t('stay')}
            </AlertDialogCancel>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('cancelTitle', { date: dateLabel })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {hasOpenOffer ? t('cancelBodyWithOffer') : t('cancelBody')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {contact && (
              <ShortNoticeContact
                contact={contact}
                dateLabel={dateLabel}
                shiftTitle={shiftTitle}
              />
            )}
            <EeClientSlot
              ee="shift-cancel-reason-picker"
              onValue={publishSubmitReason}
            />
            <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-col gap-2 border-t bg-background px-6 pt-3 pb-6">
              {moreBelow && (
                <div className="pointer-events-none absolute inset-x-0 bottom-full h-14 bg-gradient-to-t from-background to-transparent" />
              )}
              <Button
                size="xl"
                className="w-full"
                disabled={isPending}
                onClick={() => {
                  setOpen(false);
                  onCancel(submitReason);
                }}
              >
                {t('confirmCancel')}
              </Button>
              {onOffer ? (
                <Button
                  variant="ghost"
                  size="lg"
                  onClick={() => setStep('choose')}
                >
                  {t('back')}
                </Button>
              ) : (
                <AlertDialogCancel variant="ghost" size="lg">
                  {t('stay')}
                </AlertDialogCancel>
              )}
            </div>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
