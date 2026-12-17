'use client';

import { useTranslations } from 'next-intl';
import { VerifyEmailForm } from '@/app/[locale]/(auth)/verify-email/verify-email-form';
import { FunnelShell } from './funnel-shell';
import { Step4Panel } from './step4-panel';

interface OnboardingVerifyClientProps {
  initialEmail: string;
  initialCodeSent: boolean;
  redirectTo: string;
}

export function OnboardingVerifyClient({
  initialEmail,
  initialCodeSent,
  redirectTo,
}: OnboardingVerifyClientProps) {
  const t = useTranslations('Auth.verifyEmail');

  return (
    <FunnelShell step={4} rightPanel={<Step4Panel />}>
      <div className="flex min-h-0 flex-1 flex-col">
        <h1 className="shrink-0 text-3xl font-bold tracking-tight text-foreground">
          {t('title')}
        </h1>
        <div className="mt-6 min-h-0 flex-1 overflow-y-auto scrollbar-thin pr-6 pb-10 md:pr-10">
          <VerifyEmailForm
            initialEmail={initialEmail}
            initialCodeSent={initialCodeSent}
            redirectTo={redirectTo}
          />
        </div>
      </div>
    </FunnelShell>
  );
}
