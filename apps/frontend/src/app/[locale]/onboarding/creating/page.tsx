import { setRequestLocale } from 'next-intl/server';
import { CreatingClient } from '@/domain/onboarding/creating-client';
import { redirect } from '@/i18n/navigation';
import { getSession } from '@/lib/auth-server';

interface CreatingPageProps {
  params: Promise<{ locale: string }>;
}

export default async function CreatingPage({ params }: CreatingPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getSession();
  if (!session?.user) {
    redirect({ href: '/onboarding/trial', locale });
    return null;
  }
  return <CreatingClient userId={session.user.id} />;
}
