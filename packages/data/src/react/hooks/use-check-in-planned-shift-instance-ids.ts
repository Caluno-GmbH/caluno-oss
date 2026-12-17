'use client';

import { useQuery } from '@tanstack/react-query';
import { TimeEntryRepository } from '../../repositories/time-entry/time-entry.repository';
import { useSdk } from './use-graphql-client';

export function useCheckInPlannedShiftInstanceIds(
  organizationUnitId: string,
  checkInId: string,
) {
  const sdk = useSdk();
  const repository = new TimeEntryRepository(sdk);

  return useQuery({
    queryKey: [
      'check-in-planned-shift-instance-ids',
      organizationUnitId,
      checkInId,
    ],
    queryFn: () =>
      repository.getCheckInPlannedShiftInstanceIds(
        organizationUnitId,
        checkInId,
      ),
    enabled: !!organizationUnitId && !!checkInId,
  });
}
