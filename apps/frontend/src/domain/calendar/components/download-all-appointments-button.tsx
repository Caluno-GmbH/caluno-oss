'use client';

import { ActionTooltip, Button, cn } from '@repo/ui';
import { CalendarArrowDownIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

/**
 * Plain link to a same-origin route that answers with text/calendar, so the
 * browser (and iOS Safari's "add to calendar" sheet) handles the file natively.
 */
export function DownloadAllAppointmentsButton({
  className,
  compact = false,
}: {
  className?: string;
  /** Small ghost button reading "Alle", full label in the tooltip. */
  compact?: boolean;
}) {
  const t = useTranslations('CalendarExport');
  const locale = useLocale();
  const href = `/api/calendar/my-dates?locale=${locale}`;

  if (compact) {
    return (
      <ActionTooltip label={t('downloadAll')}>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className={cn('rounded-xl', className)}
        >
          <a href={href} download aria-label={t('downloadAll')}>
            <CalendarArrowDownIcon />
            {t('downloadAllShort')}
          </a>
        </Button>
      </ActionTooltip>
    );
  }

  return (
    <Button asChild variant="outline" size="sm" className={className}>
      <a href={href} download>
        <CalendarArrowDownIcon />
        {t('downloadAll')}
      </a>
    </Button>
  );
}
