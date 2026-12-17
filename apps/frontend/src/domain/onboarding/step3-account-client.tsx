'use client';

import { useRouter } from '@/i18n/navigation';
import type { AccountStepError } from './account-step-error';
import { FunnelShell } from './funnel-shell';
import { OnboardingAccountForm } from './onboarding-account-form';
import { Step3Panel } from './step3-panel';
import { useOnboardingDraft } from './use-onboarding-draft';

export function Step3AccountClient({
  error,
}: {
  error: AccountStepError | null;
}) {
  const router = useRouter();
  const { draft } = useOnboardingDraft();

  function handleSuccess() {
    router.push('/onboarding/trial');
  }

  return (
    <FunnelShell step={3} rightPanel={<Step3Panel />}>
      <OnboardingAccountForm
        defaultEmail={draft.organisation?.contactEmail}
        orgName={draft.organisation?.name}
        error={error}
        onSuccess={handleSuccess}
      />
    </FunnelShell>
  );
}
