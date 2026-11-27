'use client';

import { DetailPageHeader } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useBackNavigation } from '@/hooks/use-back-navigation';

interface OrgPageHeaderProps {
  logoUrl?: string | null;
  /** Parent page in the navigation hierarchy. */
  backHref: string;
}

export function OrgPageHeader({ logoUrl, backHref }: OrgPageHeaderProps) {
  const handleBack = useBackNavigation(backHref);
  const t = useTranslations('Common');

  return (
    <DetailPageHeader
      transparent
      onBack={handleBack}
      backLabel={t('back')}
      logoUrl={logoUrl}
    />
  );
}
