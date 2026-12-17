'use client';

import {
  JoinStatus,
  type PublicShiftInstance,
  ShiftInviteStatus,
  ShiftVisibility,
} from '@repo/data';
import type { RequiredForm } from '@repo/data/react';
import { Badge, Button, Card } from '@repo/ui';
import { parseISO } from 'date-fns';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  HourglassIcon,
  RepeatIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import type { ShiftInstanceForCalendar } from '@/domain/calendar/calendar-entries';
import {
  AddToCalendarButton,
  type CalendarSource,
} from '@/domain/calendar/components/add-to-calendar-button';
import { showJoinedDialog } from '@/domain/calendar/components/joined-success-dialog';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { useAppNow } from '@/lib/formatting/use-app-now';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { hasSeatToTakeOver } from '../lib/seat-offer';
import { isInstanceInPast } from '../lib/shift-instances';
import { JoinShiftButton } from './join-shift-button';
import { ShiftDayPicker } from './shift-day-picker';

interface ShiftActionCardProps {
  shiftId: string;
  organizationUnitId: string;
  instances: PublicShiftInstance[];
  visibility: ShiftVisibility;
  isAuthenticated: boolean;
  autoJoin?: boolean;
  preselectedInstanceId?: string;
  /** The viewer's org-membership state for this shift's org. */
  membershipState: JoinStatus;
  /** Master capacity, used when the instance has no override. */
  masterMaxVolunteers?: number | null;
  /** Master approval requirement, used when the instance has no override. */
  masterJoinRequiresApproval: boolean;
  /** Required forms configured on the shift itself. */
  shiftRequiredForms?: RequiredForm[];
  /** Required forms configured on the shift's organization unit. */
  organizationUnitRequiredForms?: RequiredForm[];
  /** Shift details for the calendar file offered once the volunteer has a seat. */
  calendarShift?: ShiftInstanceForCalendar['master'];
}

const isParticipatingInvite = (
  status: ShiftInviteStatus | null | undefined,
): boolean => status === ShiftInviteStatus.Joined;

export function ShiftActionCard({
  shiftId,
  organizationUnitId,
  instances,
  visibility,
  isAuthenticated,
  autoJoin,
  preselectedInstanceId,
  membershipState,
  masterMaxVolunteers,
  masterJoinRequiresApproval,
  shiftRequiredForms = [],
  organizationUnitRequiredForms = [],
  calendarShift,
}: ShiftActionCardProps) {
  const t = useTranslations('ShiftDetail');
  const { formatTimeRange, formatDate } = useFormatting();
  const now = useAppNow();
  const tSeat = useTranslations('Shift.seatOffer');
  const [selectedId, setSelectedId] = useState(() => {
    if (preselectedInstanceId) {
      return preselectedInstanceId;
    }
    const nextUpcoming = instances.find(
      (i) => parseISO(i.actualStartsAt).getTime() >= now.getTime(),
    );
    return (nextUpcoming ?? instances[0])?.id ?? '';
  });

  // Optimistic overrides so capacity/CTA update without a reload.
  const [membershipStateOverride, setMembershipStateOverride] =
    useState<JoinStatus | null>(null);
  const [inviteStatusOverrides, setInviteStatusOverrides] = useState<
    Record<string, ShiftInviteStatus>
  >({});
  const [pendingInstanceIds, setPendingInstanceIds] = useState<Set<string>>(
    new Set(),
  );

  const selected = useMemo(
    () => instances.find((i) => i.id === selectedId) ?? instances[0],
    [instances, selectedId],
  );

  if (!selected) {
    return null;
  }

  const isRecurring = instances.length > 1;
  const isPast = isInstanceInPast(selected.actualStartsAt, now);
  const nextUpcoming =
    isRecurring && isPast
      ? [...instances]
          .filter((i) => !isInstanceInPast(i.actualStartsAt, now))
          .sort(
            (a, b) =>
              parseISO(a.actualStartsAt).getTime() -
              parseISO(b.actualStartsAt).getTime(),
          )[0]
      : undefined;
  const max =
    selected.overrideMaxVolunteers ?? masterMaxVolunteers ?? undefined;
  const requiresApproval =
    selected.overrideJoinRequiresApproval ?? masterJoinRequiresApproval;
  const inviteStatus =
    inviteStatusOverrides[selected.id] ?? selected.myInviteStatus ?? null;
  const effectiveMembershipState = membershipStateOverride ?? membershipState;
  const isPendingIntended =
    selected.isIntendingToJoin || pendingInstanceIds.has(selected.id);
  const justJoined =
    isParticipatingInvite(inviteStatus) &&
    !isParticipatingInvite(selected.myInviteStatus);

  const filled = (selected.filledCount ?? 0) + (justJoined ? 1 : 0);
  const spotsLeft =
    selected.spotsLeft == null
      ? null
      : Math.max(0, selected.spotsLeft - (justJoined ? 1 : 0));
  const myOffer = selected.mySeatOfferedAt != null;
  const offeredSeats = hasSeatToTakeOver(
    selected.offeredSeatCount,
    selected.actualStartsAt,
    now,
  )
    ? selected.offeredSeatCount - (myOffer ? 1 : 0)
    : 0;
  const takingOver =
    !requiresApproval && spotsLeft === 0 && offeredSeats > 0 && !justJoined;
  const full = spotsLeft === 0 && !takingOver;
  const showWaitlistCta = full && visibility === ShiftVisibility.AllMembers;
  const unlimited = spotsLeft == null;
  const resolvedMax = max ?? (spotsLeft != null ? filled + spotsLeft : filled);

  const calendarSource: CalendarSource | null = calendarShift
    ? {
        shiftInstance: {
          id: selected.id,
          actualStartsAt: selected.actualStartsAt,
          actualEndsAt: selected.actualEndsAt,
          overrideTitle: selected.overrideTitle,
          master: calendarShift,
        },
      }
    : null;

  const longDate = formatDate(
    parseISO(selected.actualStartsAt),
    'weekdayDayMonthLong',
  );

  const getInviteStatusNote = () => {
    switch (inviteStatus) {
      case ShiftInviteStatus.AdminInvited:
        return t('respondBeforeNote', { date: longDate });
      case ShiftInviteStatus.Joined:
        if (myOffer) return tSeat('offeredNote');
        return t('cancelUntilNote', { date: longDate });
      case ShiftInviteStatus.VolunteerCancelled:
        return showWaitlistCta
          ? t('waitlistNote')
          : t('cancelledNote', { date: longDate });
      case ShiftInviteStatus.VolunteerRejected:
        return showWaitlistCta ? t('waitlistNote') : t('declinedNote');
      case ShiftInviteStatus.AwaitingAdminApproval:
        return t('pendingApprovalNote');
      case ShiftInviteStatus.WaitlistJoined:
        return full ? t('waitlistNote') : t('waitlistSpotOpenNote');
      default:
        if (effectiveMembershipState === JoinStatus.PendingMembership) {
          return t('pendingMembershipNote');
        }
        return full
          ? showWaitlistCta
            ? t('waitlistNote')
            : t('fullNote')
          : requiresApproval
            ? t('signUpApprovalNote')
            : t('signUpNote');
    }
  };

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-foreground">
          <ClockIcon className="size-6" />
          <span className="text-2xl font-bold">
            {formatTimeRange(selected.actualStartsAt, selected.actualEndsAt)}
          </span>
          {calendarSource && inviteStatus === ShiftInviteStatus.Joined && (
            <AddToCalendarButton className="ml-auto" {...calendarSource} />
          )}
        </div>

        {(!isRecurring || isPast) && (
          <div className="flex items-center gap-2 text-foreground">
            <CalendarIcon className="size-6" />
            <span className="text-xl font-bold">
              {formatDate(
                parseISO(selected.actualStartsAt),
                'weekdayDayMonthLong',
              )}
            </span>
          </div>
        )}
      </div>

      {isRecurring && (
        <ShiftDayPicker
          instances={instances}
          selectedId={selected.id}
          onSelect={setSelectedId}
        />
      )}

      {inviteStatus === ShiftInviteStatus.Joined &&
        (myOffer ? (
          <Badge variant="alert" className="gap-1">
            <RepeatIcon className="size-3.5" />
            {tSeat('offeredBadge')}
          </Badge>
        ) : (
          <Badge variant="neutral" className="gap-1">
            <CheckIcon className="size-3.5" />
            {t('acceptedBadge')}
          </Badge>
        ))}
      {inviteStatus === ShiftInviteStatus.AwaitingAdminApproval && (
        <Badge variant="alert" className="gap-1">
          <ClockIcon className="size-3.5" />
          {t('pendingApprovalBadge')}
        </Badge>
      )}
      {inviteStatus === ShiftInviteStatus.VolunteerCancelled &&
        !showWaitlistCta && (
          <Badge variant="error" className="gap-1">
            <XIcon className="size-3.5" />
            {t('cancelledBadge')}
          </Badge>
        )}
      {inviteStatus === ShiftInviteStatus.WaitlistJoined && full && (
        <Badge variant="outline" className="gap-1 bg-accent">
          <HourglassIcon className="size-3.5" />
          {t('waitlistBadge')}
        </Badge>
      )}

      {!unlimited && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-sm">
            <UsersIcon className="size-5 text-foreground" />
            <span>
              <span className="font-semibold text-foreground">
                {t('spotsTaken', { filled, max: resolvedMax })}
              </span>{' '}
              <span className="text-muted-foreground">
                {spotsLeft === 0
                  ? t('spotsFull')
                  : t('spotsFree', { n: spotsLeft })}
              </span>
              {offeredSeats > 0 && (
                <span className="text-muted-foreground">
                  {' '}
                  · {tSeat('toTakeOver', { n: offeredSeats })}
                </span>
              )}
            </span>
          </div>
        </div>
      )}

      <EeClientSlot ee="compensation-notice" instanceId={selected.id} />

      {isPast ? (
        <div className="space-y-2">
          <p className="text-center text-sm text-muted-foreground">
            {t('pastInstanceNote')}
          </p>
          {nextUpcoming && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setSelectedId(nextUpcoming.id)}
            >
              {t('nextInstanceCta')}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <JoinShiftButton
            key={selected.id}
            shiftId={shiftId}
            organizationUnitId={organizationUnitId}
            instanceId={selected.id}
            visibility={visibility}
            isAuthenticated={isAuthenticated}
            autoJoin={autoJoin}
            isFull={full}
            membershipState={effectiveMembershipState}
            onMembershipStateChange={(nextStatus) => {
              setMembershipStateOverride(nextStatus);
              if (nextStatus === JoinStatus.PendingMembership) {
                setPendingInstanceIds((previous) =>
                  new Set(previous).add(selected.id),
                );
              }
            }}
            inviteStatus={inviteStatus}
            onInviteStatusChange={(nextStatus) =>
              setInviteStatusOverrides((previous) => ({
                ...previous,
                [selected.id]: nextStatus,
              }))
            }
            isPendingIntended={isPendingIntended}
            startsAt={selected.actualStartsAt}
            endsAt={selected.actualEndsAt}
            shiftTitle={selected.overrideTitle || calendarShift?.title}
            mySeatOfferedAt={selected.mySeatOfferedAt}
            takingOver={takingOver}
            joinRequiresApproval={requiresApproval}
            shiftRequiredForms={shiftRequiredForms}
            instanceRequiredForms={selected.requiredForms?.map(
              (ref) => ref.form,
            )}
            organizationUnitRequiredForms={organizationUnitRequiredForms}
            onJoined={
              calendarSource
                ? () => showJoinedDialog(calendarSource)
                : undefined
            }
            className="w-full"
            label={
              takingOver
                ? tSeat('takeOverCta')
                : t('signUpCta', {
                    date: formatDate(
                      parseISO(selected.actualStartsAt),
                      'weekdayDayMonthShort',
                    ),
                  })
            }
          />
          <p className="text-center text-sm text-muted-foreground">
            {getInviteStatusNote()}
          </p>
        </div>
      )}

      {/* Below the CTA so a long roster never pushes the button out of view. */}
      <EeClientSlot
        ee="who-is-in-detail"
        instanceId={selected.id}
        isAuthenticated={isAuthenticated}
        inviteStatus={inviteStatus}
        className="border-t border-border pt-4"
      />
    </Card>
  );
}
