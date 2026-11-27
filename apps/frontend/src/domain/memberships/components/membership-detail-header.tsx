'use client';

import { DetailPageHeader } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useBackNavigation } from '@/hooks/use-back-navigation';

type MembershipDetailHeaderProps = {
  title?: string;
  logoUrl?: string | null;
  /** Parent page in the navigation hierarchy. */
  backHref: string;
};

export const MembershipDetailHeader = ({
  title,
  logoUrl,
  backHref,
}: MembershipDetailHeaderProps) => {
  const handleBack = useBackNavigation(backHref);
  const t = useTranslations('Common');
  return (
    <DetailPageHeader
      title={title}
      onBack={handleBack}
      backLabel={t('back')}
      logoUrl={logoUrl}
    />
  );
};
