import { setRequestLocale } from 'next-intl/server';
import { OnboardingVerifyClient } from '@/domain/onboarding/onboarding-verify-client';
import { redirect } from '@/i18n/navigation';
import { resolveAuthPageRedirects } from '@/lib/auth-page-redirect';
import { getSession } from '@/lib/auth-server';

interface OnboardingVerifyEmailPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    email?: string;
    redirectTo?: string;
    codeSent?: string;
  }>;
}

export default async function OnboardingVerifyEmailPage({
  params,
  searchParams,
}: OnboardingVerifyEmailPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const resolvedSearchParams = await searchParams;
  const { formRedirectTo, authenticatedRedirect } =
    await resolveAuthPageRedirects(resolvedSearchParams);

  const session = await getSession();

  if (session?.user?.emailVerified) {
    redirect({ href: await authenticatedRedirect(), locale });
  }

  const initialEmail = resolvedSearchParams.email ?? session?.user?.email ?? '';

  return (
    <OnboardingVerifyClient
      initialEmail={initialEmail}
      initialCodeSent={resolvedSearchParams.codeSent === '1'}
      redirectTo={formRedirectTo}
    />
  );
}
