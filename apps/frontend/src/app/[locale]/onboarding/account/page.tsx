import { setRequestLocale } from 'next-intl/server';
import { parseAccountStepError } from '@/domain/onboarding/account-step-error';
import { Step3AccountClient } from '@/domain/onboarding/step3-account-client';

interface AccountPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}

export default async function AccountPage({
  params,
  searchParams,
}: AccountPageProps) {
  const { locale } = await params;
  const { error } = await searchParams;
  setRequestLocale(locale);
  return <Step3AccountClient error={parseAccountStepError(error)} />;
}
