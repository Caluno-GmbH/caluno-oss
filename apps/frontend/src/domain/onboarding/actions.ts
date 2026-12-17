'use server';

import type { CreateOrganizationInput, CreateShiftInput } from '@repo/data';
import { ShiftVisibility } from '@repo/data';
import { getDataClient } from '@/lib/data-client';
import {
  type OrganisationDraft,
  parseVolunteerCount,
  type ShiftDraft,
} from './draft';
import { pickOnboardingInstanceId } from './landing';

export async function buildOrgInput(
  draft: OrganisationDraft,
): Promise<CreateOrganizationInput> {
  const estimatedVolunteerCount = parseVolunteerCount(draft.volunteerCount);
  return {
    name: draft.name,
    ...(draft.description !== undefined && { description: draft.description }),
    ...(draft.logoFileId !== undefined && { logoFileId: draft.logoFileId }),
    ...(draft.contactEmail !== undefined && {
      contactEmail: draft.contactEmail,
    }),
    ...(draft.phone !== undefined && { phone: draft.phone }),
    ...(draft.websiteUrl !== undefined && { websiteUrl: draft.websiteUrl }),
    ...(draft.street !== undefined && { street: draft.street }),
    ...(draft.zipCode !== undefined && { zipCode: draft.zipCode }),
    ...(draft.city !== undefined && { city: draft.city }),
    ...(estimatedVolunteerCount !== null && { estimatedVolunteerCount }),
  };
}

export type ShiftExtras = {
  fallbackTitle: string;
  imageFileId?: string;
};

export async function buildShiftInput(
  draft: ShiftDraft,
  { fallbackTitle, imageFileId }: ShiftExtras,
): Promise<CreateShiftInput> {
  const fallbackStart = new Date();
  fallbackStart.setMinutes(0, 0, 0);
  const fallbackEnd = new Date(fallbackStart.getTime() + 60 * 60 * 1000);
  return {
    title: draft.name ?? fallbackTitle,
    startsAt: draft.startsAt ?? fallbackStart.toISOString(),
    endsAt: draft.endsAt ?? fallbackEnd.toISOString(),
    visibility:
      draft.openShift === false
        ? ShiftVisibility.InvitedMembers
        : ShiftVisibility.AllMembers,
    ...(draft.location !== undefined && { location: draft.location }),
    ...(draft.instructions !== undefined && {
      instructions: draft.instructions,
    }),
    ...(draft.maxVolunteers !== undefined &&
      draft.maxVolunteers !== null && { maxVolunteers: draft.maxVolunteers }),
    ...(imageFileId !== undefined && { imageFileId }),
  };
}

export async function createOnboardingOrg(
  orgDraft: OrganisationDraft,
): Promise<{ orgId: string; rootId: string }> {
  const orgClient = await getDataClient();
  const org = await orgClient.organization.create(
    await buildOrgInput(orgDraft),
  );

  return { orgId: org.id, rootId: org.root.id };
}

export async function createOnboardingShift(
  rootId: string,
  shiftDraft: ShiftDraft,
  extras: ShiftExtras,
): Promise<{ shiftId: string; instanceId: string | null }> {
  const shiftClient = await getDataClient({ orgUId: rootId });
  const shift = await shiftClient.shift.create(
    await buildShiftInput(shiftDraft, extras),
  );
  // The shift already exists: a failed lookup must not surface as an error,
  // or the creating screen's retry would create a second shift.
  const instanceId = await shiftClient.shift
    .findInstances(shift.id)
    .then(pickOnboardingInstanceId)
    .catch(() => null);

  return { shiftId: shift.id, instanceId };
}
