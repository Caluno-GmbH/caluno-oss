'use client';

import { Button } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { uploadFile } from '@/lib/storage/upload-file';
import { createOnboardingOrg, createOnboardingShift } from './actions';
import {
  clearPendingOrg,
  readCreated,
  readPendingOrg,
  writeCreated,
  writePendingOrg,
} from './creation-state';
import {
  clearReadyToCreate,
  isReadyToCreate,
  readPendingShiftImage,
  storePendingShiftImage,
} from './credential-handoff';
import { destination } from './landing';
import { useOnboardingDraft } from './use-onboarding-draft';

async function uploadShiftImage(rootId: string): Promise<string | undefined> {
  const file = readPendingShiftImage();
  if (!file) return undefined;
  try {
    const { fileId } = await uploadFile({
      purpose: 'shift_image',
      file,
      organizationUnitId: rootId,
    });
    return fileId;
  } catch {
    // A failed image upload must not block onboarding; the shift is created
    // without it and the image can be added from the shift page.
    return undefined;
  }
}

export function CreatingClient({ userId }: { userId: string }) {
  const router = useRouter();
  const { draft, ready, clear } = useOnboardingDraft();
  const t = useTranslations('Onboarding.trial.creating');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ranAttempt = useRef<number | null>(null);

  useEffect(() => {
    // Wait for the draft to load from localStorage, and run once per attempt
    // (draft/clear change after creation and must not re-trigger it).
    if (!ready || ranAttempt.current === attempt) return;
    ranAttempt.current = attempt;

    const created = readCreated(userId);
    if (created) {
      router.replace(
        destination(created.rootId, created.shiftId, created.instanceId),
      );
      return;
    }

    const organisation = draft.organisation;
    if (!isReadyToCreate() || !organisation?.name.trim()) {
      router.replace('/onboarding/organisation');
      return;
    }

    async function run(org: NonNullable<typeof organisation>) {
      try {
        // Reuse an org this user created in a previous attempt whose shift
        // step failed, so a retry never creates a duplicate organization.
        const pending =
          readPendingOrg(userId) ??
          ({ userId, ...(await createOnboardingOrg(org)) } as const);
        writePendingOrg(pending);

        // A skipped shift step leaves draft.shift undefined — create the org
        // only and land on the dashboard instead of a shift detail page.
        let shiftId: string | null = null;
        let instanceId: string | null = null;
        if (draft.shift) {
          const imageFileId = await uploadShiftImage(pending.rootId);
          ({ shiftId, instanceId } = await createOnboardingShift(
            pending.rootId,
            draft.shift,
            {
              fallbackTitle: t('defaultShiftTitle'),
              imageFileId,
            },
          ));
        }

        writeCreated({ userId, rootId: pending.rootId, shiftId, instanceId });
        clearPendingOrg();
        clearReadyToCreate();
        storePendingShiftImage(null);
        clear();
        router.replace(destination(pending.rootId, shiftId, instanceId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'unknown error');
      }
    }

    void run(organisation);
  }, [ready, attempt, userId, draft, clear, router, t]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
        <p className="text-sm text-destructive">{t('createError')}</p>
        {process.env.NODE_ENV !== 'production' && error ? (
          <p className="max-w-md text-xs text-muted-foreground">{error}</p>
        ) : null}
        <Button
          type="button"
          variant="link"
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        >
          {t('retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
      <p className="text-lg font-semibold">{t('heading')}</p>
      <p className="text-sm text-muted-foreground">{t('body')}</p>
    </div>
  );
}
