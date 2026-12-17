'use client';

import { ShiftRepository } from '@repo/data';
import { useQueryClient } from '@tanstack/react-query';
import { useSdk } from './use-graphql-client';
import { useMutation } from './use-mutation';

/** Offer or withdraw the own seat on an occurrence (VOLI-1203). */
export function useShiftInstanceSeatOffer() {
  const sdk = useSdk();
  const queryClient = useQueryClient();
  const repository = new ShiftRepository(sdk);

  return useMutation({
    mutationFn: (variables: { instanceId: string; offer: boolean }) =>
      variables.offer
        ? repository.offerShiftInstanceSeat(variables.instanceId)
        : repository.withdrawShiftInstanceSeatOffer(variables.instanceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['publicShiftInstances'] });
      queryClient.invalidateQueries({ queryKey: ['myShiftInstances'] });
      queryClient.invalidateQueries({ queryKey: ['myShiftInstancesInfinite'] });
      queryClient.invalidateQueries({
        queryKey: ['availableShiftInstancesInfinite'],
      });
    },
  });
}
