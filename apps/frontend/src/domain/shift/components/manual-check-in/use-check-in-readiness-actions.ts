'use client';

import {
  useCheckInApproveMembershipRequest,
  useCheckInInviteToOrganization,
} from '@repo/data/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

/**
 * The readiness card's membership actions: invite to the org unit and accept
 * the open membership request. The assignment itself is no longer an action
 * here — checking in puts the volunteer on it.
 */
export function useCheckInReadinessActions({
  checkInId,
  orgUnitId,
  membershipRequestId,
}: {
  checkInId: string;
  orgUnitId: string;
  membershipRequestId: string | null;
}) {
  const t = useTranslations('CheckIn');

  // "Sent" is per org unit — tracked as the id it was sent for, so switching
  // to a different unit re-arms the button instead of carrying a stale
  // confirmation forward.
  const [orgInviteSentFor, setOrgInviteSentFor] = useState<string | null>(null);
  const inviteToOrgMutation = useCheckInInviteToOrganization(orgUnitId);
  const approveMembershipMutation =
    useCheckInApproveMembershipRequest(orgUnitId);

  const inviteToOrg = async () => {
    try {
      await inviteToOrgMutation.mutateAsync(checkInId);
      setOrgInviteSentFor(orgUnitId);
    } catch {
      toast.error(t('notMemberError'));
    }
  };

  const acceptMembership = async () => {
    if (!membershipRequestId) return;
    try {
      await approveMembershipMutation.mutateAsync(membershipRequestId);
    } catch {
      toast.error(t('acceptMembershipError'));
    }
  };

  return {
    inviteToOrg,
    isInviteToOrgPending: inviteToOrgMutation.isPending,
    isInviteToOrgSent: orgInviteSentFor === orgUnitId,
    acceptMembership,
    isAcceptMembershipPending: approveMembershipMutation.isPending,
  };
}
