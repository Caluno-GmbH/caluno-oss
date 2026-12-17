'use client';

import {
  isRecurringRrule,
  MembershipRequestStatus,
  PermissionKey,
  ShiftInviteStatus,
  ShiftVisibility,
  type WeeklyShiftInstance,
} from '@repo/data';
import { useHasPermission } from '@repo/data/react';
import {
  ActionTooltip,
  Badge,
  Button,
  Card,
  InfoTooltip,
  type VolunteeringShiftCardVolunteer,
  VolunteeringShiftCardVolunteers,
} from '@repo/ui';
import {
  LockKeyhole,
  RepeatIcon,
  TriangleAlert,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { useSheetTrigger } from '@/hooks/use-sheet';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { updateShiftInstanceInviteStatus } from '../actions';
import {
  partitionInvitesByWaitlist,
  toInviteDisplayState,
} from '../invite-status-display';
import { shiftInstanceDetailPath, shiftInvitePath } from '../routes';
import { getStaffingState, staffingBadgeText } from '../staffing';
import {
  getRecurrencePattern,
  getStaffingLabel,
  type RecurrencePattern,
  type StaffingLabel,
} from '../week-card-labels';
import { useWeekSectionOpen } from '../week-open-sections';
import { useInviteStateLabel } from './use-invite-state-label';

type ShiftCardProps = {
  instance: WeeklyShiftInstance;
  canManage?: boolean;
  orgUId: string;
};

function StaffingBadge({
  count,
  min,
  max,
  interactive,
}: {
  count: number;
  min: number | null | undefined;
  max: number | null | undefined;
  interactive?: boolean;
}) {
  const state = getStaffingState(count, min, max);

  const variant =
    state === 'full' ? 'success' : state === 'alert' ? 'alert' : 'outline';

  const showTriangle =
    state === 'alert' && min != null && count < min && count > 0;
  const Icon = showTriangle ? TriangleAlert : UsersRound;

  return (
    <Badge
      variant={variant}
      className={`w-full flex-1 justify-center self-stretch gap-1${interactive ? ' cursor-pointer' : ''}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {staffingBadgeText(count, min, max, state)}
    </Badge>
  );
}

function useWeekCardLabels() {
  const t = useTranslations('Shift');

  const recurrence = (pattern: RecurrencePattern): string => {
    switch (pattern.kind) {
      case 'preset':
        return t('card.recurring', {
          pattern: t(`recurrence.preset.${pattern.preset}`),
        });
      case 'days':
        return t('card.recurring', {
          pattern: pattern.days
            .map((day) => t(`recurrence.weekDay.${day}`))
            .join(', '),
        });
      default:
        return t('card.recurringOther');
    }
  };

  const staffing = (label: StaffingLabel): string => {
    switch (label.key) {
      case 'none':
        return t('card.staffing.none');
      case 'belowMin':
        return t('card.staffing.belowMin', {
          count: label.count,
          min: label.min,
        });
      case 'ofMax':
        return t('card.staffing.ofMax', {
          count: label.count,
          max: label.max,
        });
      case 'noMax':
        return t('card.staffing.noMax', { count: label.count });
    }
  };

  return { recurrence, staffing };
}

export function ShiftCard({
  instance,
  canManage = false,
  orgUId,
}: ShiftCardProps) {
  const t = useTranslations('Shift');
  const { formatTime } = useFormatting();
  const router = useRouter();
  const labels = useWeekCardLabels();
  const stateLabel = useInviteStateLabel();
  const [pending, startTransition] = useTransition();
  const [volunteersOpen, setVolunteersOpen] = useWeekSectionOpen(
    orgUId,
    instance.id,
    'volunteers',
  );
  const [waitlistOpen, setWaitlistOpen] = useWeekSectionOpen(
    orgUId,
    instance.id,
    'waitlist',
  );
  const canViewVolunteers = useHasPermission(PermissionKey.VolunteerView);
  const { open: openVolunteerSheet } = useSheetTrigger('volunteer-profile');
  const profileOpener = (user: {
    id: string;
    name: string;
    email?: string | null;
  }) =>
    canViewVolunteers
      ? () =>
          openVolunteerSheet({
            shiftInstanceId: instance.id,
            userId: user.id,
            volunteerName: user.name,
            volunteerStatus: MembershipRequestStatus.Accepted,
          })
      : undefined;

  const participatingCount = instance.volunteers?.length ?? 0;
  const { invites, waitlisted } = partitionInvitesByWaitlist(
    instance.invites ?? [],
  );
  const min = instance.overrideMinVolunteers ?? instance.master.minVolunteers;
  const max = instance.overrideMaxVolunteers ?? instance.master.maxVolunteers;
  const state = getStaffingState(participatingCount, min, max);

  const staffingLabel = labels.staffing(
    getStaffingLabel(participatingCount, min, max, state),
  );
  const isRecurring = isRecurringRrule(instance.master.rrule);

  const isAtCapacity = max != null && participatingCount >= max;
  const showButton = canManage && !isAtCapacity;
  const buttonVariant = state === 'alert' ? 'default' : 'outline';

  const startTime = formatTime(new Date(instance.actualStartsAt));
  const endTime = formatTime(new Date(instance.actualEndsAt));

  const invitedVolunteers: VolunteeringShiftCardVolunteer[] = invites.map(
    (invite) => ({
      id: invite.user.id,
      name: invite.user.name,
      email: invite.user.email,
      state: toInviteDisplayState(invite.status as ShiftInviteStatus),
      statusLabel: stateLabel(
        toInviteDisplayState(invite.status as ShiftInviteStatus),
      ),
      onSelect: profileOpener(invite.user),
    }),
  );

  const waitlistVolunteers: VolunteeringShiftCardVolunteer[] = waitlisted.map(
    (invite) => ({
      id: invite.user.id,
      name: invite.user.name,
      email: invite.user.email,
      state: 'waitlisted',
      statusLabel: stateLabel('waitlisted'),
      onSelect: profileOpener(invite.user),
      action: canManage ? (
        <Button
          size="icon-sm"
          variant="outline"
          tooltip={t('card.inviteToShift')}
          disabled={pending}
          onClick={() => inviteFromWaitlist(invite.user.id)}
        >
          <UserPlus className="size-4" />
        </Button>
      ) : undefined,
    }),
  );

  const inviteFromWaitlist = (userId: string) => {
    startTransition(async () => {
      const result = await updateShiftInstanceInviteStatus(
        orgUId,
        instance.id,
        {
          userId,
          status: ShiftInviteStatus.Joined,
        },
      );
      if (result?.serverError) {
        toast.error(t('card.waitlistInviteError'));
        return;
      }
      toast.success(t('card.waitlistInviteSuccess'));
      router.refresh();
    });
  };

  const instanceHref = shiftInstanceDetailPath(
    orgUId,
    instance.master.id,
    instance.id,
  );

  const title = instance.overrideTitle ?? instance.master.title;

  return (
    <Card className="min-w-0 rounded-xl gap-1 shadow-sm pt-4 pb-2 px-2 overflow-hidden">
      <div className="flex flex-col gap-2 items-end">
        <div className="flex w-full items-start gap-1">
          <Link
            href={instanceHref}
            className="flex min-w-0 flex-1 flex-col gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('card.openInstanceAria')}
          >
            <p className="min-w-0 text-base font-bold leading-none tabular-nums text-muted-foreground">
              {startTime} - {endTime}
            </p>
            <ActionTooltip label={title}>
              <p className="line-clamp-3 hyphens-auto break-words text-lg text-card-foreground">
                {title}
              </p>
            </ActionTooltip>
          </Link>
          {isRecurring && (
            <InfoTooltip
              label={labels.recurrence(
                getRecurrencePattern(instance.master.rrule),
              )}
              className="-mr-1.5 -mt-1.5 p-1.5 text-muted-foreground"
            >
              <RepeatIcon aria-hidden className="size-3.5" />
            </InfoTooltip>
          )}
        </div>

        <div className="flex w-full items-stretch gap-1">
          {showButton ? (
            <ActionTooltip label={staffingLabel}>
              <Link
                href={shiftInvitePath(orgUId, instance.master.id, instance.id)}
                className="flex flex-1"
              >
                <StaffingBadge
                  count={participatingCount}
                  min={min}
                  max={max}
                  interactive
                />
              </Link>
            </ActionTooltip>
          ) : (
            <InfoTooltip label={staffingLabel} className="flex flex-1">
              <StaffingBadge count={participatingCount} min={min} max={max} />
            </InfoTooltip>
          )}

          {showButton && (
            <Link
              href={shiftInvitePath(orgUId, instance.master.id, instance.id)}
            >
              <Button
                size="icon-sm"
                variant={buttonVariant}
                tooltip={t('card.inviteAria')}
              >
                <UserPlus className="size-4" />
              </Button>
            </Link>
          )}
        </div>

        <EeClientSlot
          ee="pauschale-marker"
          instanceId={instance.id}
          className="self-start"
        />

        {instance.master.visibility === ShiftVisibility.InvitedMembers && (
          <span className="flex w-full items-center gap-1 text-sm text-muted-foreground">
            <LockKeyhole aria-hidden className="size-3" />
            {t('visibility.INVITED_MEMBERS')}
          </span>
        )}
      </div>

      <VolunteeringShiftCardVolunteers
        volunteers={invitedVolunteers}
        phase="before"
        sectionLabel={t('inviteStatus.volunteersTitle')}
        open={volunteersOpen}
        onOpenChange={setVolunteersOpen}
      />
      <VolunteeringShiftCardVolunteers
        volunteers={waitlistVolunteers}
        phase="before"
        sectionLabel={t('card.waitlist')}
        open={waitlistOpen}
        onOpenChange={setWaitlistOpen}
      />
    </Card>
  );
}
