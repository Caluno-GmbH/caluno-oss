'use client';

import { MembershipRequestStatus, PermissionKey } from '@repo/data';
import {
  useAdminUserProfile,
  useFormSubmissionsForVolunteer,
  useHasPermission,
  useMemberships,
  useOrganizationUnit,
  useOrgUId,
  useUser,
} from '@repo/data/react';
import {
  Accordion,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  cn,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Skeleton,
  useIsMobile,
} from '@repo/ui';
import { ExternalLink, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { IdVerificationToggle } from '@/domain/memberships/components/id-verification-toggle';
import { RemoveMembershipButton } from '@/domain/memberships/components/remove-membership-button';
import type { VolunteerAllowanceState } from '@/domain/shift/allowance-display';
import { AllowanceBadge } from '@/domain/shift/components/allowance-badge';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { useSheet } from '@/hooks/use-sheet';
import { Link } from '@/i18n/navigation';
import { SheetSection } from './sheet-section';
import { VolunteerActivitySection } from './volunteer-activity-section';

function statusVariant(
  status: MembershipRequestStatus,
): 'default' | 'neutral' | 'error' {
  if (status === MembershipRequestStatus.Pending) return 'neutral';
  if (status === MembershipRequestStatus.Rejected) return 'error';
  return 'default';
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="text-muted-foreground w-24 shrink-0">{label}</span>
      <span className="break-all">{value}</span>
    </div>
  );
}

const CLOSED_SECTIONS_KEY = 'volunteer-sheet-closed-sections';
const ALL_SECTIONS = ['userInfo', 'reimbursement', 'activity', 'forms'];

// Persists the closed sections, so a section added later starts open.
function useOpenSections() {
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    const stored = localStorage.getItem(CLOSED_SECTIONS_KEY);
    if (stored) setClosed(JSON.parse(stored));
  }, []);
  return [
    ALL_SECTIONS.filter((section) => !closed.includes(section)),
    (open: string[]) => {
      const next = ALL_SECTIONS.filter((section) => !open.includes(section));
      setClosed(next);
      localStorage.setItem(CLOSED_SECTIONS_KEY, JSON.stringify(next));
    },
  ] as const;
}

function statusLabel(
  t: ReturnType<typeof useTranslations<'MembershipRequest.status'>>,
  status: MembershipRequestStatus,
) {
  switch (status) {
    case MembershipRequestStatus.Pending:
      return t('pending');
    case MembershipRequestStatus.Rejected:
      return t('rejected');
    case MembershipRequestStatus.Accepted:
      return t('approved');
    default:
      return t('pending');
  }
}

function VolunteerSheetContent({
  userId,
  name,
  status,
  canRemoveMembership,
  shiftInstanceId,
  onRemoved,
}: {
  userId: string;
  name: string;
  status: MembershipRequestStatus;
  canRemoveMembership: boolean;
  /** When opened from a shift instance, the allowance state is measured against it. */
  shiftInstanceId?: string;
  onRemoved: () => void;
}) {
  const t = useTranslations('Volunteer.sheet');
  const tCommon = useTranslations('Common');
  const tStatus = useTranslations('MembershipRequest.status');
  const orgUId = useOrgUId();
  const { data: user, isPending: userPending } = useUser(userId);
  const { data: userProfile, isPending: profilePending } =
    useAdminUserProfile(userId);
  const { data: submissions, isPending: submissionsPending } =
    useFormSubmissionsForVolunteer(userId);
  // Published by the EE `allowance-states` slot; stays undefined without EE.
  const [allowanceStates, setAllowanceStates] =
    useState<ReadonlyMap<string, VolunteerAllowanceState>>();
  const allowanceState = allowanceStates?.get(userId);
  const { data: memberships } = useMemberships(orgUId);
  const { data: orgUnit } = useOrganizationUnit(orgUId);
  const membership = memberships?.find((item) => item.user.id === userId);
  const canViewActivity = useHasPermission(PermissionKey.VolunteerView);
  const [openSections, setOpenSections] = useOpenSections();

  const street = userProfile?.street ?? null;
  const zip = userProfile?.zip ?? null;
  const city = userProfile?.city ?? null;
  const birthday = userProfile?.birthdate ?? null;

  return (
    <>
      <EeClientSlot
        ee="allowance-states"
        onValue={setAllowanceStates}
        volunteerIds={[userId]}
        shiftInstanceId={shiftInstanceId}
      />
      <div className="flex flex-col gap-6 mt-4">
        <div className="flex items-center gap-4">
          {userPending ? (
            <Skeleton className="size-10 rounded-full" />
          ) : (
            <Avatar size="lg">
              <AvatarImage
                src={user?.image ?? undefined}
                alt={tCommon('avatarAlt', { name: user?.name ?? name })}
              />
              <AvatarFallback>
                <UserRound className="size-6" />
              </AvatarFallback>
            </Avatar>
          )}
          <Badge variant={statusVariant(status)}>
            {statusLabel(tStatus, status)}
          </Badge>
          {allowanceState && <AllowanceBadge state={allowanceState} />}

          {membership && orgUnit?.idVerificationEnabled && (
            <IdVerificationToggle
              membershipId={membership.id}
              verified={membership.idVerifiedAt != null}
            />
          )}
        </div>

        <Accordion
          type="multiple"
          value={openSections}
          onValueChange={setOpenSections}
          className="-mt-2"
        >
          <SheetSection value="userInfo" title={t('userInfo')}>
            {userPending || profilePending ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-36" />
              </div>
            ) : (
              <div className="space-y-2">
                {/* Email and QR ID come from the fetched user, never the URL. */}
                <InfoRow label={t('emailLabel')} value={user?.email ?? ''} />
                {street && <InfoRow label={t('streetLabel')} value={street} />}
                {zip && <InfoRow label={t('zipLabel')} value={zip} />}
                {city && <InfoRow label={t('cityLabel')} value={city} />}
                {birthday && (
                  <InfoRow label={t('birthdayLabel')} value={birthday} />
                )}
                <InfoRow label={t('qrIdLabel')} value={user?.checkInId ?? ''} />
              </div>
            )}
          </SheetSection>

          <EeClientSlot
            ee="volunteer-yearly-reimbursement"
            volunteerId={userId}
          />

          {canViewActivity && (
            <SheetSection value="activity" title={t('activity.title')}>
              <VolunteerActivitySection userId={userId} />
            </SheetSection>
          )}

          <SheetSection value="forms" title={t('submittedForms')}>
            {submissionsPending ? (
              <div className="space-y-2">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : !submissions || submissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('noSubmissions')}
              </p>
            ) : (
              <div className="space-y-2">
                {submissions.map((submission) => (
                  <Link
                    key={submission.id}
                    href={`/admin/${orgUId}/volunteers/form-submission/${submission.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm hover:bg-accent transition-colors"
                  >
                    <span>{submission.form?.name ?? t('formFallback')}</span>
                    <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0 ml-2" />
                  </Link>
                ))}
              </div>
            )}
          </SheetSection>
        </Accordion>

        <EeClientSlot
          ee="volunteer-document-checks"
          membershipId={membership?.id}
          volunteerName={user?.name ?? name}
        />

        {membership && canRemoveMembership && (
          <>
            <Separator />
            <RemoveMembershipButton
              membershipId={membership.id}
              volunteerName={name}
              appearance="labeled"
              onRemoved={onRemoved}
            />
          </>
        )}
      </div>
    </>
  );
}

export function VolunteerSheet() {
  const isMobile = useIsMobile();
  const t = useTranslations('Volunteer.sheet');
  const { isOpen, close, getParam } = useSheet(
    'volunteer-profile',
    'userId',
    'volunteerName',
    'volunteerStatus',
    // No longer set by any caller; still cleared on close so links saved
    // before VOLI-1856 drop the email and QR ID from the URL.
    'volunteerEmail',
    'volunteerCheckInId',
    'canRemoveMembership',
    'shiftInstanceId',
    'section',
  );

  const userId = getParam('userId') ?? '';
  const name = getParam('volunteerName') ?? '';
  const status =
    (getParam('volunteerStatus') as MembershipRequestStatus) ??
    MembershipRequestStatus.Pending;
  const canRemoveMembership = getParam('canRemoveMembership') === 'true';
  const shiftInstanceId = getParam('shiftInstanceId') ?? undefined;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={cn(
          'flex flex-col w-full md:max-w-xl overflow-y-auto',
          isMobile &&
            'h-full max-h-[calc(100vh-1.5rem)] rounded-t-2xl pb-[env(safe-area-inset-bottom)]',
        )}
      >
        <SheetHeader className="px-6 pt-6">
          <SheetTitle>{name || t('titleFallback')}</SheetTitle>
        </SheetHeader>

        <div className="px-6 pb-10 flex-1">
          {isOpen && userId && (
            <VolunteerSheetContent
              userId={userId}
              name={name}
              status={status}
              canRemoveMembership={canRemoveMembership}
              shiftInstanceId={shiftInstanceId}
              onRemoved={close}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
