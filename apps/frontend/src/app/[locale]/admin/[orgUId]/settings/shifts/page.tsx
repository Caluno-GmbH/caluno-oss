import {
  OrganizationUnitAutomationKind,
  PermissionKey,
  PlannedAttendanceMode,
} from '@repo/data';
import { getTranslations } from 'next-intl/server';
import { AdminPageHeader } from '@/components/admin-page-header';
import { ShiftSettingsEditor } from '@/domain/org-unit/components/shift-settings-editor';
import type {
  AutomationControl,
  AutomationDraft,
  ShiftSettingsDraft,
} from '@/domain/org-unit/shift-settings-draft';
import { EeSlot } from '@/edition/enterprise-slot';
import { hasEeEdition } from '@/edition/has-ee-edition';
import { getDataClient } from '@/lib/data-client';
import { checkPermission, requirePermission } from '@/lib/permissions-server';
import { requireFound } from '@/lib/require-found';

interface ShiftSettingsPageProps {
  params: Promise<{ orgUId: string; locale: string }>;
}

export default async function ShiftSettingsPage({
  params,
}: ShiftSettingsPageProps) {
  const { orgUId, locale } = await params;
  await requirePermission(orgUId, PermissionKey.OrgView);
  const [canEdit = false] = await checkPermission(
    orgUId,
    PermissionKey.OrgEdit,
  );
  const data = await getDataClient({ orgUId });
  const t = await getTranslations({ locale, namespace: 'ShiftSettings' });

  const [orgUnit, automations] = await Promise.all([
    requireFound(() => data.organizationUnit.findById(orgUId)),
    data.organizationUnit.findAutomations(orgUId),
  ]);

  const draftFor = (
    kind: OrganizationUnitAutomationKind,
    control: AutomationControl,
  ): AutomationDraft | null => {
    const automation = automations.find((entry) => entry.kind === kind);
    if (!automation) return null;
    return {
      kind,
      control,
      enabled: automation.enabled,
      activeDays: [...automation.activeDays],
      leadTimeHours: automation.leadTimeHours ?? null,
      sendAtTime: automation.sendAtTime ?? null,
    };
  };

  const initialAutomations = [
    draftFor(OrganizationUnitAutomationKind.UrgentCall, 'leadTime'),
    draftFor(OrganizationUnitAutomationKind.DiscoveryEmail, 'sendTime'),
    draftFor(OrganizationUnitAutomationKind.PauseApproval, 'leadTime'),
  ].filter((automation): automation is AutomationDraft => automation !== null);

  const initialDraft: ShiftSettingsDraft = {
    automations: initialAutomations,
    idVerificationEnabled: orgUnit.idVerificationEnabled ?? false,
    plannedAttendanceMode:
      orgUnit.plannedAttendanceMode ?? PlannedAttendanceMode.Off,
    checkInTimeTrackingEnabled: orgUnit.checkInTimeTrackingEnabled ?? true,
  };

  return (
    <div className="flex h-[calc(100svh-6rem-1px)] w-full flex-col gap-6">
      <AdminPageHeader
        title={t('page.title')}
        subtitle={t('page.subtitle', { orgName: orgUnit.name })}
      />

      <ShiftSettingsEditor
        key={orgUId}
        organizationUnitId={orgUId}
        organizationId={orgUnit.organizationId}
        canEdit={canEdit}
        plannedAttendanceConfirmAvailable={hasEeEdition()}
        initialDraft={initialDraft}
        extraSections={
          <EeSlot
            ee="who-is-in-org-unit-settings"
            organizationUnitId={orgUId}
            canEdit={canEdit}
          />
        }
      />
    </div>
  );
}
