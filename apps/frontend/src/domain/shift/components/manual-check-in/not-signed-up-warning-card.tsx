'use client';

import { ShiftInviteStatus } from '@repo/data';
import { Card, CardContent } from '@repo/ui';
import { UserRoundX } from 'lucide-react';
import { useTranslations } from 'next-intl';

type NotSignedUpStatusKey =
  | 'none'
  | 'invited'
  | 'awaitingApproval'
  | 'waitlist'
  | 'declined'
  | 'cancelled';

function notSignedUpStatusKey(
  status: ShiftInviteStatus | null,
): NotSignedUpStatusKey {
  switch (status) {
    case ShiftInviteStatus.AdminInvited:
      return 'invited';
    case ShiftInviteStatus.AwaitingAdminApproval:
      return 'awaitingApproval';
    case ShiftInviteStatus.WaitlistJoined:
      return 'waitlist';
    case ShiftInviteStatus.VolunteerRejected:
      return 'declined';
    case ShiftInviteStatus.VolunteerCancelled:
      return 'cancelled';
    default:
      return 'none';
  }
}

type NotSignedUpWarningCardProps = {
  shiftInviteStatus: ShiftInviteStatus | null;
};

/**
 * Informational only: a member who is not signed up can still be checked in,
 * and the check-in puts them on the assignment (over capacity included). No
 * action here — the check-in button is the single way forward.
 */
export function NotSignedUpWarningCard({
  shiftInviteStatus,
}: NotSignedUpWarningCardProps) {
  const t = useTranslations('CheckIn');
  const statusKey = notSignedUpStatusKey(shiftInviteStatus);

  return (
    <Card className="border-alert">
      <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-alert/10 text-alert">
          <UserRoundX className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="font-semibold">{t('notSignedUpTitle')}</p>
          {statusKey !== 'none' && (
            <p className="text-sm text-muted-foreground">
              {t(`notSignedUpStatus.${statusKey}`)}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {t('notSignedUpAddsToShift')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
