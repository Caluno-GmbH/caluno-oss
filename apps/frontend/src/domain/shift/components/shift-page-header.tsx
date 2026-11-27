'use client';

import { DetailPageHeader } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useBackNavigation } from '@/hooks/use-back-navigation';

interface ShiftPageHeaderProps {
  logoUrl?: string | null;
  /** Parent page in the navigation hierarchy. */
  backHref: string;
}

export function ShiftPageHeader({ logoUrl, backHref }: ShiftPageHeaderProps) {
  const handleBack = useBackNavigation(backHref);
  const t = useTranslations('ShiftDetail');

  return (
    <DetailPageHeader
      transparent
      onBack={handleBack}
      backLabel={t('back')}
      logoUrl={logoUrl}
    />
  );
}
