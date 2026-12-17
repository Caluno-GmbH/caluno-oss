'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import { readPendingSignup, readStep3Mode } from './credential-handoff';
import { FunnelShell } from './funnel-shell';
import { OnboardingTrialForm } from './onboarding-trial-form';
import { Step4Panel } from './step4-panel';

export function Step4TermsClient() {
  const router = useRouter();

  useEffect(() => {
    const mode = readStep3Mode();
    // Signup credentials live in memory only, so a reload sends the user back
    // to re-enter them.
    if (!mode || (mode === 'signup' && !readPendingSignup())) {
      router.replace('/onboarding/account');
    }
  }, [router]);

  return (
    <FunnelShell step={4} rightPanel={<Step4Panel />}>
      <OnboardingTrialForm />
    </FunnelShell>
  );
}
