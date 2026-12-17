import { setRequestLocale } from 'next-intl/server';
import { FunnelShell } from '@/domain/onboarding/funnel-shell';
import { OnboardingOrganisationForm } from '@/domain/onboarding/onboarding-organisation-form';
import { Step1Panel } from '@/domain/onboarding/step1-panel';

interface OrganisationPageProps {
  params: Promise<{ locale: string }>;
}

export default async function OrganisationPage({
  params,
}: OrganisationPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <FunnelShell step={1} rightPanel={<Step1Panel />}>
      <OnboardingOrganisationForm />
    </FunnelShell>
  );
}
