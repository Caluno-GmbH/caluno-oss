import { PermissionKey, ShiftVisibility } from '@repo/data';
import { Button } from '@repo/ui';
import { Copy, Trash2 } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  DetailCoverImage,
  DetailCoverImagePlaceholder,
} from '@/components/detail-entity-image';
import { DeleteShiftInstanceDialog } from '@/domain/shift/components/delete-shift-instance-dialog';
import ShareLinkButton from '@/domain/shift/components/share-link-button';
import { ShiftInstanceInformationCard } from '@/domain/shift/components/shift-instance-information-card';
import { ShiftInstanceMetaCard } from '@/domain/shift/components/shift-instance-meta-card';
import { ShiftInstanceVolunteersPanel } from '@/domain/shift/components/shift-instance-volunteers-panel';
import { ShiftRequiredFormsPopover } from '@/domain/shift/components/shift-required-forms-popover';
import {
  shiftDuplicatePath,
  shiftInstanceEditPath,
} from '@/domain/shift/routes';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { EeSlot } from '@/edition/enterprise-slot';
import { Link } from '@/i18n/navigation';
import { getDataClient } from '@/lib/data-client';
import { requireOrgAccess } from '@/lib/org-context-server';
import { checkPermission } from '@/lib/permissions-server';
import { requireFound } from '@/lib/require-found';

interface ShiftInstanceDetailPageProps {
  params: Promise<{ orgUId: string; shiftId: string; instanceId: string }>;
}

export default async function ShiftInstanceDetailPage({
  params,
}: ShiftInstanceDetailPageProps) {
  const { orgUId, shiftId, instanceId } = await params;
  await requireOrgAccess(orgUId);
  const [canManage = false, canCheckIn = false] = await checkPermission(
    orgUId,
    PermissionKey.ShiftEdit,
    PermissionKey.CheckInManage,
  );

  const t = await getTranslations('Shift');
  const data = await getDataClient({ orgUId });

  const instance = await requireFound(() =>
    data.shift.findInstance(instanceId),
  );

  if (instance.isCancelled) {
    notFound();
  }

  const isInstanceInThePast = new Date(instance.actualEndsAt ?? 0) < new Date();
  const isOpenShift = instance.master.visibility === ShiftVisibility.AllMembers;
  const isRecurring = Boolean(instance.master.rrule);

  const title = instance.overrideTitle ?? instance.master.title;
  const imageUrl = instance.master.imageUrl;
  const canAddImage = canManage && !isInstanceInThePast;

  const callOuts = canManage
    ? await requireFound(() => data.shift.findCallOutHistory(instanceId))
    : null;

  return (
    <div className="@container space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="page-title line-clamp-2">{title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ShiftRequiredFormsPopover orgUId={orgUId} shiftId={shiftId} />
          {isOpenShift && (
            <ShareLinkButton
              size="sm"
              shiftId={shiftId}
              instanceId={instanceId}
              label={t('instanceDetail.inviteLink')}
            />
          )}

          {canManage ? (
            <Link
              href={shiftDuplicatePath(orgUId, shiftId, {
                redirectToDetail: true,
              })}
            >
              <Button
                variant="outline"
                size="icon-sm"
                tooltip={t('action.duplicateAria')}
              >
                <Copy />
              </Button>
            </Link>
          ) : null}

          {canManage ? (
            <DeleteShiftInstanceDialog
              orgUId={orgUId}
              instanceId={instanceId}
              isRecurring={isRecurring}
              instanceDate={new Date(instance.actualStartsAt)}
              disableDelete={isInstanceInThePast}
              trigger={
                <Button
                  variant="destructive"
                  size="icon-sm"
                  disabled={isInstanceInThePast}
                >
                  <Trash2 />
                </Button>
              }
            />
          ) : null}
        </div>
      </div>

      {/* EE: confirm who was there (planned attendance), only while open. */}
      {canManage && isInstanceInThePast ? (
        <EeClientSlot
          ee="planned-attendance-confirm"
          orgUId={orgUId}
          shiftInstanceId={instanceId}
        />
      ) : null}

      {imageUrl ? (
        <DetailCoverImage
          src={imageUrl}
          alt={t('detail.imageAlt', { title })}
          focalPoint={instance.master.imageFocalPoint}
        />
      ) : canManage ? (
        canAddImage ? (
          <Link
            href={shiftInstanceEditPath(orgUId, shiftId, instanceId)}
            className="block rounded-xl outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          >
            <DetailCoverImagePlaceholder
              label={t('instanceDetail.imagePlaceholder')}
              className="transition-colors hover:bg-muted/70 hover:text-foreground"
            />
          </Link>
        ) : (
          <DetailCoverImagePlaceholder
            label={t('instanceDetail.imagePlaceholder')}
          />
        )
      ) : null}

      <div className="grid grid-cols-1 @3xl:grid-cols-3 gap-6 items-stretch">
        <div className="@3xl:col-span-2 h-full">
          <ShiftInstanceInformationCard
            orgUId={orgUId}
            shiftId={shiftId}
            instanceId={instanceId}
            actualStartsAt={instance.actualStartsAt}
            actualEndsAt={instance.actualEndsAt}
            location={instance.overrideLocation ?? instance.master.location}
            instructions={
              instance.overrideInstructions ?? instance.master.instructions
            }
            rrule={instance.master.rrule}
            visibility={instance.master.visibility}
            joinRequiresApproval={
              instance.overrideJoinRequiresApproval ??
              instance.master.joinRequiresApproval
            }
            filledCount={instance.filledCount}
            maxVolunteers={
              instance.overrideMaxVolunteers ?? instance.master.maxVolunteers
            }
            canManage={canManage}
            isInstanceInThePast={isInstanceInThePast}
          />
        </div>
        <aside className="h-full">
          <ShiftInstanceMetaCard
            actualEndsAt={instance.actualEndsAt}
            createdAt={instance.master.createdAt}
            createdBy={instance.master.createdBy ?? null}
            callOuts={callOuts}
          />
        </aside>
      </div>

      <ShiftInstanceVolunteersPanel
        orgUId={orgUId}
        shiftId={shiftId}
        instanceId={instanceId}
        invites={instance.invites ?? []}
        timeEntries={instance.timeEntries ?? []}
        filledCount={instance.filledCount}
        maxVolunteers={
          instance.overrideMaxVolunteers ?? instance.master.maxVolunteers
        }
        canManage={canManage}
        canCheckIn={canCheckIn}
        isInstanceInThePast={isInstanceInThePast}
      />
      {canManage ? (
        <EeSlot
          ee="shift-instance-cancellations"
          instanceId={instanceId}
          invites={(instance.invites ?? []).map((invite) => ({
            userId: invite.user.id,
            name: invite.user.name,
            image: invite.user.image,
            status: invite.status,
            statusChangedAt: invite.statusChangedAt,
          }))}
        />
      ) : null}
    </div>
  );
}
