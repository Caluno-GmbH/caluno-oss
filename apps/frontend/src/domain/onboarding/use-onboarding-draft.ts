'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DRAFT_STORAGE_KEY,
  type OnboardingDraft,
  type OrganisationDraft,
  parseDraft,
  type ShiftDraft,
  serializeDraft,
} from './draft';

export function useOnboardingDraft() {
  const [draft, setDraft] = useState<OnboardingDraft>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setDraft(parseDraft(localStorage.getItem(DRAFT_STORAGE_KEY)));
    setReady(true);
  }, []);

  const setOrganisation = useCallback((organisation: OrganisationDraft) => {
    setDraft((current) => {
      const next = { ...current, organisation };
      localStorage.setItem(DRAFT_STORAGE_KEY, serializeDraft(next));
      return next;
    });
  }, []);

  const setShift = useCallback((shift: ShiftDraft | undefined) => {
    setDraft((current) => {
      const next = { ...current, shift };
      localStorage.setItem(DRAFT_STORAGE_KEY, serializeDraft(next));
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setDraft({});
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  }, []);

  return { draft, ready, setOrganisation, setShift, clear };
}
