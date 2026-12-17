'use client';

import {
  fromGraphQLError,
  JoinStatus,
  RequiredFormTargetType,
  ShiftInviteStatus,
  ShiftVisibility,
} from '@repo/data';
import type { RequiredForm } from '@repo/data/react';
import {
  useJoinShiftInstance,
  useShiftInstanceSeatOffer,
  useUpdateShiftInstanceInviteStatus,
} from '@repo/data/react';
import { Button, cn } from '@repo/ui';
import { parseISO } from 'date-fns';
import {
  BanIcon,
  CheckIcon,
  ClockIcon,
  ListPlusIcon,
  ListXIcon,
  Undo2Icon,
  XIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useRequiredFormsGate } from '@/domain/requirement-form/use-required-forms-gate';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useAppNow } from '@/lib/formatting/use-app-now';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { canOfferSeat, isShortNotice } from '../lib/seat-offer';
import { showCancelOutcome } from './cancel-outcome-dialog';
import { useOrgContact } from './cancel-shift-contact';
import { CancelShiftDialog } from './cancel-shift-dialog';

function getErrorMessage(error: unknown): string {
  return fromGraphQLError(error).message;
}

interface JoinShiftButtonProps {
  shiftId: string;
  instanceId?: string;
  organizationUnitId: string;
  visibility: ShiftVisibility;
  isAuthenticated: boolean;
  autoJoin?: boolean;
  isFull?: boolean;
  /** Org-membership state — drives the pending/rejected CTA for non-invited users. */
  membershipState?: JoinStatus;
  onMembershipStateChange?: (status: JoinStatus) => void;
  inviteStatus?: ShiftInviteStatus | null;
  onInviteStatusChange?: (status: ShiftInviteStatus) => void;
  /** Instance start, used for the cancel-confirm dialog copy. */
  startsAt?: string;
  endsAt?: string;
  shiftTitle?: string;
  /** When the own seat is on offer (VOLI-1203). */
  mySeatOfferedAt?: string | null;
  /** The occurrence is full, but someone offers a seat to take over. */
  takingOver?: boolean;
  /** Approval-required occurrences cannot offer a seat. */
  joinRequiresApproval?: boolean;
  label?: string;
  className?: string;
  /** True when the user already clicked join for this instance and the backend returned a pending membership request. */
  isPendingIntended?: boolean;
  shiftRequiredForms?: RequiredForm[];
  instanceRequiredForms?: RequiredForm[];
  organizationUnitRequiredForms?: RequiredForm[];
  /** Replaces the success toast after a direct (non-auto) join with a seat. */
  onJoined?: () => void;
}

export function JoinShiftButton({
  shiftId,
  instanceId,
  organizationUnitId,
  visibility,
  isAuthenticated,
  autoJoin = false,
  isFull = false,
  membershipState = JoinStatus.None,
  onMembershipStateChange,
  inviteStatus,
  onInviteStatusChange,
  startsAt,
  endsAt,
  shiftTitle = '',
  mySeatOfferedAt = null,
  takingOver = false,
  joinRequiresApproval = false,
  label,
  className,
  isPendingIntended = false,
  shiftRequiredForms = [],
  instanceRequiredForms = [],
  organizationUnitRequiredForms = [],
  onJoined,
}: JoinShiftButtonProps) {
  const pathname = usePathname();
  const router = useRouter();
  const joinShiftInstance = useJoinShiftInstance();
  const respondToInvite = useUpdateShiftInstanceInviteStatus();
  const t = useTranslations('Shift');
  const tCommon = useTranslations('Common');
  const { formatDate } = useFormatting();
  const tSeat = useTranslations('Shift.seatOffer');
  const now = useAppNow();
  const orgContact = useOrgContact(organizationUnitId);
  const seatOffer = useShiftInstanceSeatOffer();

  const [_hasAutoJoined, _setHasAutoJoined] = useState(false);
  const autoJoinExecuted = useRef(false);

  const handleRespond = useCallback(
    async (nextInviteStatus: ShiftInviteStatus, successMessage: string) => {
      if (!instanceId) {
        toast.error('This shift link is missing an instance.');
        return;
      }
      try {
        const updated = await respondToInvite.mutateAsync({
          instanceId,
          status: nextInviteStatus,
        });
        const resolvedStatus = updated.status;
        toast.success(
          resolvedStatus === ShiftInviteStatus.AwaitingAdminApproval
            ? t('join.requestSent')
            : resolvedStatus === ShiftInviteStatus.WaitlistJoined
              ? t('join.waitlistJoined')
              : successMessage,
        );
        onInviteStatusChange?.(resolvedStatus);
        router.refresh();
      } catch (error) {
        toast.error(getErrorMessage(error) ?? t('join.failed'));
      }
    },
    [instanceId, respondToInvite, router, t, onInviteStatusChange],
  );

  const handleCancel = useCallback(
    async (successMessage: string | null) => {
      if (!instanceId) {
        toast.error('This shift link is missing an instance.');
        return false;
      }
      try {
        await respondToInvite.mutateAsync({
          instanceId,
          status: ShiftInviteStatus.VolunteerCancelled,
        });
        if (successMessage) toast.success(successMessage);
        onInviteStatusChange?.(ShiftInviteStatus.VolunteerCancelled);
        router.refresh();
        return true;
      } catch (error) {
        toast.error(getErrorMessage(error) ?? t('join.failed'));
        return false;
      }
    },
    [instanceId, respondToInvite, router, t, onInviteStatusChange],
  );

  const targetRequiredForms = [...shiftRequiredForms, ...instanceRequiredForms];

  const { needsCombinedForms, goToCombinedForms } = useRequiredFormsGate(
    membershipState,
    targetRequiredForms,
    organizationUnitRequiredForms,
    instanceId ? `/shifts/${shiftId}/instances/${instanceId}/join-forms` : null,
  );

  const handleJoin = useCallback(
    async (isAuto = false) => {
      if (!isAuthenticated) {
        const baseRedirectTo = `/shifts/${shiftId}?${new URLSearchParams({
          ...(needsCombinedForms
            ? { showJoinForms: 'true' }
            : { autoJoin: 'true' }),
          ...(instanceId ? { instanceId } : {}),
        })}`;
        const searchParams = new URLSearchParams({
          orgUId: organizationUnitId,
          redirectTo: baseRedirectTo,
        });
        // Full navigation so `/api/invite` can Set-Cookie `pending_invite`.
        window.location.href = `/api/invite?${searchParams}`;
        return;
      }

      if (!instanceId) {
        toast.error('This shift link is missing an instance.');
        return;
      }

      if (needsCombinedForms) {
        goToCombinedForms();
        return;
      }

      try {
        const result = await joinShiftInstance.mutateAsync(instanceId);

        const inviteStatusFromResult = result.shiftInstance?.myInviteStatus;

        if (result.status === JoinStatus.Joined) {
          if (onJoined && !isAuto) onJoined();
          else if (takingOver) toast.success(tSeat('takenOver'));
          else toast.success(t('join.joined'));
          onInviteStatusChange?.(
            inviteStatusFromResult ?? ShiftInviteStatus.Joined,
          );
          if (isAuto) router.push('/');
        } else if (result.status === JoinStatus.WaitlistJoined) {
          toast.success(t('join.waitlistJoined'));
          onInviteStatusChange?.(
            inviteStatusFromResult ?? ShiftInviteStatus.WaitlistJoined,
          );
          if (isAuto) router.push('/');
        } else if (result.status === JoinStatus.PendingApproval) {
          toast.success(t('join.requestSent'));
          onInviteStatusChange?.(
            inviteStatusFromResult ?? ShiftInviteStatus.AwaitingAdminApproval,
          );
          if (isAuto) router.push('/');
        } else if (result.status === JoinStatus.PendingMembership) {
          toast.success(t('join.pending'));
          onMembershipStateChange?.(JoinStatus.PendingMembership);
          if (isAuto) router.push('/');
        } else if (result.status === JoinStatus.Rejected) {
          toast.error(t('join.rejected'));
          onMembershipStateChange?.(JoinStatus.Rejected);
        } else if (result.status === JoinStatus.RequirementsNeeded) {
          const missingForms = (result.requiredForms ?? []).filter(
            (f) => !f.submitted,
          );
          if (missingForms.length > 0) {
            const redirectTo = encodeURIComponent(
              isAuto ? '/' : `${pathname}${window.location.search}`,
            );
            if (
              missingForms[0]?.targetType === RequiredFormTargetType.Shift ||
              missingForms[0]?.targetType ===
                RequiredFormTargetType.ShiftInstance
            ) {
              router.push(
                `/shifts/${shiftId}/instances/${instanceId}/forms?redirectTo=${redirectTo}`,
              );
            } else {
              router.push(
                `/join/${organizationUnitId}/forms?redirectTo=${redirectTo}`,
              );
            }
            return;
          }

          toast.info(t('join.requirementsFallback'));
        } else {
          toast.error(t('join.unexpected'));
        }

        router.refresh();
      } catch (error) {
        toast.error(getErrorMessage(error) ?? t('join.failed'));
      }
    },
    [
      isAuthenticated,
      shiftId,
      instanceId,
      joinShiftInstance,
      router,
      pathname,
      t,
      organizationUnitId,
      onInviteStatusChange,
      onMembershipStateChange,
      onJoined,
      takingOver,
      tSeat,
      needsCombinedForms,
      goToCombinedForms,
    ],
  );

  // Accept / re-enter / waitlist claim go through the join path (also for
  // invite-only shifts) so missing forms surface as REQUIREMENTS_NEEDED.
  const handleReenter = useCallback(async () => {
    await handleJoin();
  }, [handleJoin]);

  useEffect(() => {
    if (
      autoJoin &&
      isAuthenticated &&
      instanceId &&
      !autoJoinExecuted.current &&
      visibility === ShiftVisibility.AllMembers
    ) {
      autoJoinExecuted.current = true;
      const url = new URL(window.location.href);
      url.searchParams.delete('autoJoin');
      window.history.replaceState({}, '', url.toString());

      handleJoin(true);
    }
  }, [autoJoin, isAuthenticated, instanceId, visibility, handleJoin]);

  // A full shift any member can join offers the waitlist instead of a dead end.
  const showWaitlistCta = isFull && visibility === ShiftVisibility.AllMembers;

  if (inviteStatus === ShiftInviteStatus.AdminInvited) {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <Button
          onClick={handleReenter}
          disabled={
            joinShiftInstance.isPending ||
            respondToInvite.isPending ||
            !instanceId
          }
          size="xl"
        >
          <CheckIcon />
          {t('join.accept')}
        </Button>
        <Button
          onClick={() =>
            handleRespond(
              ShiftInviteStatus.VolunteerRejected,
              t('join.declined'),
            )
          }
          disabled={
            joinShiftInstance.isPending ||
            respondToInvite.isPending ||
            !instanceId
          }
          variant="outline"
          size="xl"
        >
          <XIcon />
          {t('join.decline')}
        </Button>
      </div>
    );
  }

  if (
    (inviteStatus === ShiftInviteStatus.VolunteerCancelled ||
      inviteStatus === ShiftInviteStatus.VolunteerRejected) &&
    !showWaitlistCta
  ) {
    return (
      <Button
        onClick={handleReenter}
        disabled={
          joinShiftInstance.isPending ||
          respondToInvite.isPending ||
          !instanceId
        }
        size="xl"
        className={className}
      >
        {t('join.reenter')}
      </Button>
    );
  }

  if (inviteStatus === ShiftInviteStatus.WaitlistJoined) {
    if (!isFull) {
      // A seat is free — the waitlisted volunteer can claim it directly
      // (first come, first served; backend re-checks capacity).
      return (
        <Button
          onClick={handleReenter}
          disabled={
            joinShiftInstance.isPending ||
            respondToInvite.isPending ||
            !instanceId
          }
          size="xl"
          className={className}
        >
          {joinShiftInstance.isPending || respondToInvite.isPending
            ? t('join.joining')
            : (label ?? t('join.joinShift'))}
        </Button>
      );
    }

    return (
      <Button
        onClick={() => handleCancel(t('join.leftWaitlist'))}
        disabled={respondToInvite.isPending || !instanceId}
        variant="secondary"
        size="xl"
        className={className}
      >
        <ListXIcon className="size-5" />
        {t('join.leaveWaitlist')}
      </Button>
    );
  }

  if (inviteStatus === ShiftInviteStatus.AwaitingAdminApproval) {
    return (
      <Button
        onClick={() =>
          handleRespond(
            ShiftInviteStatus.VolunteerRejected,
            t('join.withdrewApproval'),
          )
        }
        disabled={respondToInvite.isPending || !instanceId}
        variant="outline"
        size="xl"
        className={className}
      >
        <BanIcon className="size-5" />
        {tCommon('cancel')}
      </Button>
    );
  }

  if (inviteStatus === ShiftInviteStatus.Joined) {
    const dateLabel = startsAt
      ? formatDate(parseISO(startsAt), 'weekdayDayMonthLong')
      : '';
    const offered = mySeatOfferedAt != null && canOfferSeat(startsAt, now);
    const canCreateOffer = canOfferSeat(startsAt, now, joinRequiresApproval);
    const shortNotice = isShortNotice(startsAt, now);
    const contact = shortNotice ? orgContact : undefined;
    const outcome = {
      shiftTitle,
      startsAt: startsAt ?? '',
      endsAt: endsAt ?? startsAt ?? '',
    };
    const setOffer = async (offer: boolean) => {
      if (!instanceId) return false;
      try {
        await seatOffer.mutateAsync({ instanceId, offer });
        router.refresh();
        return true;
      } catch (error) {
        toast.error(getErrorMessage(error) ?? tSeat('offerFailed'));
        return false;
      }
    };
    const cancelTrigger = (
      <CancelShiftDialog
        dateLabel={dateLabel}
        shiftTitle={shiftTitle}
        isPending={respondToInvite.isPending}
        contact={contact}
        onCancel={(submitReason) => {
          void handleCancel(null).then(async (ok) => {
            if (!ok) return;
            if (instanceId) await submitReason?.(instanceId).catch(() => {});
            showCancelOutcome({
              kind: 'cancelled',
              ...outcome,
              contact: shortNotice ? { ...orgContact, dateLabel } : undefined,
            });
          });
        }}
        onOffer={
          offered || !canCreateOffer
            ? undefined
            : () => {
                void setOffer(true).then((ok) => {
                  if (ok) showCancelOutcome({ kind: 'offered', ...outcome });
                });
              }
        }
        {...(offered
          ? {
              hasOpenOffer: true,
              triggerLabel: tSeat('cancelFully'),
              triggerVariant: 'ghost',
              triggerSize: 'lg',
            }
          : { className })}
      />
    );

    if (!offered) return cancelTrigger;

    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <Button
          variant="outline"
          size="xl"
          className="w-full"
          disabled={seatOffer.isPending}
          onClick={() => {
            void setOffer(false).then((ok) => {
              if (ok)
                toast.success(tSeat('withdrawn'), {
                  description: tSeat('withdrawnBody'),
                });
            });
          }}
        >
          <Undo2Icon className="size-5" />
          {tSeat('withdraw')}
        </Button>
        {cancelTrigger}
      </div>
    );
  }

  if (inviteStatus === ShiftInviteStatus.AdminRejected) {
    return (
      <Button disabled variant="outline" size="xl" className={className}>
        {t('join.rejectedCta')}
      </Button>
    );
  }

  // No instance invite: fall back to the org-membership state.
  if (membershipState === JoinStatus.Rejected) {
    return (
      <Button disabled variant="outline" size="xl" className={className}>
        {t('join.rejectedCta')}
      </Button>
    );
  }

  if (isPendingIntended) {
    return (
      <Button disabled variant="secondary" size="xl" className={className}>
        <ClockIcon className="size-5" />
        {t('join.pendingCta')}
      </Button>
    );
  }

  if (showWaitlistCta) {
    return (
      <Button
        onClick={() => handleJoin()}
        disabled={joinShiftInstance.isPending || !instanceId}
        size="xl"
        className={className}
      >
        <ListPlusIcon className="size-5" />
        {joinShiftInstance.isPending
          ? t('join.joining')
          : t('join.joinWaitlist')}
      </Button>
    );
  }

  if (isFull) {
    return (
      <Button disabled variant="outline" size="xl" className={className}>
        {t('join.full')}
      </Button>
    );
  }

  if (visibility !== ShiftVisibility.AllMembers) {
    return (
      <Button disabled variant="outline" size="xl" className={className}>
        {t('join.inviteOnly')}
      </Button>
    );
  }

  return (
    <Button
      onClick={() => handleJoin()}
      disabled={joinShiftInstance.isPending || !instanceId}
      size="xl"
      className={className}
    >
      {joinShiftInstance.isPending
        ? t('join.joining')
        : (label ?? t('join.joinShift'))}
    </Button>
  );
}
