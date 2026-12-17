'use client';

import { RequiredFormTargetType } from '@repo/data';
import type { RequiredForm } from '@repo/data/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  type RequiredFormItem,
  RequiredFormRenderer,
} from '@/domain/requirement-form/components/required-form-renderer';
import { ShiftPageHeader } from '@/domain/shift/components/shift-page-header';
import { useRouter } from '@/i18n/navigation';

const NOTHING_SUBMITTED = new Set<string>();

interface RequiredFormsGateProps {
  next: string;
  forms: Array<{
    form: RequiredForm;
    targetType: RequiredFormTargetType;
    targetId: string;
    organizationName: string;
    organizationUnitId: string;
    organizationUnitName: string;
  }>;
  profileData: Record<string, string>;
  storedFieldValues: Record<string, string>;
}

export function RequiredFormsGate({
  next,
  forms,
  profileData,
  storedFieldValues,
}: RequiredFormsGateProps) {
  const t = useTranslations('RequiredFormsGate');
  const router = useRouter();

  // Positional order keeps the server's unit-name + attachment order intact:
  // the renderer sorts by `order` alone.
  const items = useMemo<RequiredFormItem[]>(
    () =>
      forms.map((row, index) => ({
        form: row.form,
        order: index,
        targetType: row.targetType,
        targetId: row.targetId,
        contextLabel: row.organizationUnitName,
        orgName: row.organizationName,
      })),
    [forms],
  );

  const handleComplete = async () => {
    router.push(next);
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <ShiftPageHeader backHref={next} />
      <div className="mx-auto max-w-2xl px-4 py-10">
        <RequiredFormRenderer
          title={t('title')}
          description={t('description')}
          targetType={RequiredFormTargetType.OrganizationUnit}
          targetId={forms[0]?.organizationUnitId ?? ''}
          forms={items}
          profileData={profileData}
          storedFieldValues={storedFieldValues}
          initialSubmittedFormIds={NOTHING_SUBMITTED}
          onComplete={handleComplete}
        />
      </div>
    </div>
  );
}
