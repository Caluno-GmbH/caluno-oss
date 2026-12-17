'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { storePendingShiftImage } from './credential-handoff';
import type { ShiftDraft } from './draft';
import { FunnelShell } from './funnel-shell';
import { OnboardingShiftForm } from './onboarding-shift-form';
import { Step2ShiftPreview } from './step2-shift-preview';
import { useOnboardingDraft } from './use-onboarding-draft';

export function Step2Client() {
  const { draft, setShift } = useOnboardingDraft();
  const [previewShift, setPreviewShift] = useState<Partial<ShiftDraft>>({});
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (draft.shift) setPreviewShift(draft.shift);
  }, [draft.shift]);

  const handleImagePreview = useCallback(
    (url: string | null, _file: File | null) => setImagePreviewUrl(url),
    [],
  );

  return (
    <FunnelShell
      step={2}
      rightPanel={
        <Step2ShiftPreview
          shift={previewShift}
          orgName={draft.organisation?.name}
          imagePreviewUrl={imagePreviewUrl}
        />
      }
    >
      <OnboardingShiftForm
        key={draft.shift ? 'ready' : 'empty'}
        defaultValues={draft.shift}
        onChange={setPreviewShift}
        onImagePreview={handleImagePreview}
        onSkip={() => {
          setShift(undefined);
          storePendingShiftImage(null);
          router.push('/onboarding/account');
        }}
      />
    </FunnelShell>
  );
}
