'use client';

import { CalendarCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function PlannedHint() {
  const t = useTranslations('CheckIn');

  return (
    <div className="mt-0.5 flex items-center gap-1.5 text-sm text-success">
      <CalendarCheck className="size-4" />
      <p className="font-medium">{t('plannedHint')}</p>
    </div>
  );
}
