'use client';

import { DetailPageHeader } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useBackNavigation } from '@/hooks/use-back-navigation';

export function InvitationsPageHeader() {
  const handleBack = useBackNavigation('/');
  const t = useTranslations('VolunteerHome');
  const tCommon = useTranslations('Common');

  return (
    <DetailPageHeader
      title={t('invitationsHeading')}
      onBack={handleBack}
      backLabel={tCommon('back')}
    />
  );
}
