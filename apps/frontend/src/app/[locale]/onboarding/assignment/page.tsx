import { setRequestLocale } from 'next-intl/server';
import { Step2Client } from '@/domain/onboarding/step2-client';

interface AssignmentPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AssignmentPage({ params }: AssignmentPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Step2Client />;
}
