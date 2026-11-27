'use client';

import { DetailPageHeader } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useBackNavigation } from '@/hooks/use-back-navigation';

type ProfilePageHeaderProps = {
  title?: string;
  /** Parent page in the navigation hierarchy. */
  backHref: string;
};

export const ProfilePageHeader = ({
  title,
  backHref,
}: ProfilePageHeaderProps) => {
  const tProfile = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const handleBack = useBackNavigation(backHref);

  return (
    <DetailPageHeader
      title={title ?? tProfile('pageTitle')}
      onBack={handleBack}
      backLabel={tCommon('back')}
    />
  );
};
