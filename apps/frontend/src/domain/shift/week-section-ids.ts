import { partitionInvitesByWaitlist } from './invite-status-display';

export type WeekCardSection = 'volunteers' | 'waitlist';

export const openSectionId = (instanceId: string, section: WeekCardSection) =>
  `${instanceId}:${section}`;

type WeekInstance = {
  id: string;
  invites?: Parameters<typeof partitionInvitesByWaitlist>[0] | null;
};

/**
 * Ids of the sections a week card shows. A card renders a section only when
 * it has volunteers, so "open all" must not count the empty ones.
 */
export function weekSectionIds(instances: readonly WeekInstance[]): string[] {
  return instances.flatMap((instance) => {
    const { invites, waitlisted } = partitionInvitesByWaitlist(
      instance.invites ?? [],
    );
    const ids: string[] = [];
    if (invites.length > 0) ids.push(openSectionId(instance.id, 'volunteers'));
    if (waitlisted.length > 0) ids.push(openSectionId(instance.id, 'waitlist'));
    return ids;
  });
}
