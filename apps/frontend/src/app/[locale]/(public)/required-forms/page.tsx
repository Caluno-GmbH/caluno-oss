import { unstable_rethrow } from 'next/navigation';
import { buildStoredFieldValues } from '@/domain/requirement-form/resolve-required-forms';
import { profileFieldValues } from '@/domain/user/lib/profile-field-values';
import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/routing';
import { getSession } from '@/lib/auth-server';
import { getDataClient } from '@/lib/data-client';
import { resolveRequiredFormsNext } from '@/lib/required-forms-gate';
import { fetchOutstandingRequiredForms } from '@/lib/required-forms-gate-server';
import { requireTermsAccepted } from '@/lib/terms-gate-server';
import { RequiredFormsGate } from './required-forms-gate';

interface RequiredFormsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function RequiredFormsPage({
  params,
  searchParams,
}: RequiredFormsPageProps) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  const next = resolveRequiredFormsNext((await searchParams).next);

  const session = await getSession();
  if (!session?.user) {
    redirect({ href: '/login', locale });
  }

  await requireTermsAccepted(locale);

  const outstanding = await fetchOutstandingRequiredForms();
  if (!outstanding || outstanding.length === 0) {
    redirect({ href: next, locale });
    return null;
  }

  const data = await getDataClient();
  const onFailure =
    <T,>(fallback: T) =>
    (error: unknown) => {
      unstable_rethrow(error);
      return fallback;
    };
  // Stored values are per organization, so one unit per organization is enough.
  const unitIdPerOrganization = new Map(
    outstanding.map((row) => [row.organizationId, row.organizationUnitId]),
  );
  const [userProfile, ...storedRowsPerOrganization] = await Promise.all([
    data.user.getMe().catch(onFailure(null)),
    ...[...unitIdPerOrganization.values()].map((unitId) =>
      data.requirementForm
        .findMyStoredFormFieldValues(unitId)
        .catch(onFailure([])),
    ),
  ]);

  return (
    <RequiredFormsGate
      next={next}
      forms={outstanding}
      profileData={profileFieldValues(userProfile)}
      storedFieldValues={buildStoredFieldValues(
        storedRowsPerOrganization.flat(),
      )}
    />
  );
}
