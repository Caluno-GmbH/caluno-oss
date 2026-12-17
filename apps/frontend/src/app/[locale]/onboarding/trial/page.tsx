import { setRequestLocale } from 'next-intl/server';
import { Step4TermsClient } from '@/domain/onboarding/step4-terms-client';

interface TrialPageProps {
  params: Promise<{ locale: string }>;
}

export default async function TrialPage({ params }: TrialPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Step4TermsClient />;
}
