import { setRequestLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';

interface OnboardingPageProps {
  params: Promise<{ locale: string }>;
}

export default async function OnboardingPage({ params }: OnboardingPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  redirect({ href: '/onboarding/organisation', locale });
}
