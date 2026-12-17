import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { RequiredFormsBannerSlot } from '@/components/required-forms-banner-slot';
import { HomeHeader } from '@/domain/home/components/home-header';
import { EeSlot } from '@/edition/enterprise-slot';
import { requireAuth } from '@/lib/auth-server';
import { getDataClient } from '@/lib/data-client';

interface RootPagesLayoutProps {
  children: ReactNode;
}

export default async function RootPagesLayout({
  children,
}: RootPagesLayoutProps) {
  await requireAuth();
  const t = await getTranslations('Common');
  const me = await getDataClient().then((data) => data.user.getMe());

  return (
    <>
      <HomeHeader
        title={t('greeting', { name: me.name })}
        avatarUrl={me.image ?? undefined}
        avatarName={me.name}
      />
      <div className="mx-auto w-full max-w-4xl px-6 pt-6 pb-4">
        <RequiredFormsBannerSlot />
        <EeSlot ee="document-request-banner" />
        {children}
      </div>
    </>
  );
}
