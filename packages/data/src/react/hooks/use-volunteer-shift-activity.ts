'use client';

import { ShiftRepository, type VolunteerActivityEntry } from '@repo/data';
import { useQuery } from '@tanstack/react-query';
import { useSdk } from './use-graphql-client';

/** Shift occurrences a volunteer joined or cancelled, for the profile sheet. */
export function useVolunteerShiftActivity(
  volunteerId: string,
  startsAfter: Date,
  endsBefore: Date,
) {
  const sdk = useSdk();
  const repository = new ShiftRepository(sdk);

  return useQuery<VolunteerActivityEntry[]>({
    queryKey: [
      'volunteerShiftActivity',
      volunteerId,
      startsAfter.toISOString(),
      endsBefore.toISOString(),
    ],
    queryFn: () =>
      repository.findVolunteerActivity(volunteerId, startsAfter, endsBefore),
    staleTime: 30 * 1000,
  });
}
