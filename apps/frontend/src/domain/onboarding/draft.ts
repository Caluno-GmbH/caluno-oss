export type OrganisationDraft = {
  name: string;
  description?: string;
  logoFileId?: string;
  contactEmail?: string;
  phone?: string;
  websiteUrl?: string;
  street?: string;
  zipCode?: string;
  city?: string;
  volunteerCount?: string;
};

export type ShiftDraft = {
  name?: string;
  startsAt?: string;
  endsAt?: string;
  location?: string;
  instructions?: string;
  openShift?: boolean;
  maxVolunteers?: number | null;
};

export type OnboardingDraft = {
  organisation?: OrganisationDraft;
  shift?: ShiftDraft;
};

export const MAX_VOLUNTEER_COUNT = 1_000_000;

// The estimate is collected as free text; only a whole number from 1 up to
// MAX_VOLUNTEER_COUNT is sent on.
export function parseVolunteerCount(value: string | undefined): number | null {
  const trimmed = value?.trim() ?? '';
  if (!/^\d+$/.test(trimmed)) return null;
  const count = Number.parseInt(trimmed, 10);
  return count >= 1 && count <= MAX_VOLUNTEER_COUNT ? count : null;
}

export const DRAFT_STORAGE_KEY = 'caluno.onboarding.draft';

export function parseDraft(raw: string | null): OnboardingDraft {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      return parsed as OnboardingDraft;
    return {};
  } catch {
    return {};
  }
}

export function serializeDraft(draft: OnboardingDraft): string {
  return JSON.stringify(draft);
}
