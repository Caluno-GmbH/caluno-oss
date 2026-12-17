import { ShiftVisibility } from '@repo/data';
import { parseISO } from 'date-fns';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { duplicateShift } from '@/domain/shift/actions';
import { ShiftForm } from '@/domain/shift/components/shift-form';
import { EeSlot } from '@/edition/enterprise-slot';
import { getDataClient } from '@/lib/data-client';
import { pickFocalPoint } from '@/lib/focal-point';
import { requireFound } from '@/lib/require-found';

interface DuplicateShiftPageProps {
  params: Promise<{ orgUId: string; shiftId: string; locale: string }>;
  searchParams: Promise<{ redirect?: string; instanceId?: string }>;
}

export default async function DuplicateShiftPage({
  params,
  searchParams,
}: DuplicateShiftPageProps) {
  const { orgUId, shiftId, locale } = await params;
  const { redirect, instanceId } = await searchParams;
  const data = await getDataClient({ orgUId });
  const t = await getTranslations({ locale, namespace: 'Shift.sheet' });
  const shift = await requireFound(() => data.shift.findByIdDetailed(shiftId));
  // With an instanceId, copy that one date as a one-off (no recurrence).
  const instance = instanceId
    ? await requireFound(() => data.shift.findInstance(instanceId))
    : null;
  if (instance && instance.master.id !== shift.id) {
    notFound();
  }

  const linkedEventId = shift.event?.id;
  const event = linkedEventId
    ? await requireFound(() => data.event.findById(linkedEventId))
    : null;

  return (
    <ShiftForm
      reimbursementSlot={
        <EeSlot ee="shift-reimbursement-field" sourceShiftId={shift.id} />
      }
      title={t('duplicateTitle')}
      description={t('duplicateDescription')}
      orgUId={orgUId}
      mutate={duplicateShift.bind(
        null,
        orgUId,
        shift.id,
        shift.event?.id ?? null,
      )}
      redirectToDetailOnCreate={redirect === 'detail'}
      event={
        event
          ? {
              title: event.title,
              startsAt: new Date(event.startsAt),
              endsAt: new Date(event.endsAt),
            }
          : undefined
      }
      imagePreviewUrl={shift.imageUrl}
      initialRequiredFormIds={(instance ?? shift).requiredForms.map(
        (ref) => ref.form.id,
      )}
      initialValues={
        instance
          ? {
              imageFocalPoint: pickFocalPoint(shift.imageFocalPoint),
              name: t('duplicateNamePrefill', {
                name: instance.overrideTitle ?? shift.title,
              }),
              instructions:
                instance.overrideInstructions ??
                shift.instructions ??
                undefined,
              location:
                instance.overrideLocation ?? shift.location ?? undefined,
              startsAt: parseISO(instance.actualStartsAt),
              endsAt: parseISO(instance.actualEndsAt),
              openShift: shift.visibility === ShiftVisibility.AllMembers,
              joinRequiresApproval:
                instance.overrideJoinRequiresApproval ??
                shift.joinRequiresApproval,
              recurrenceDays: [],
              recurrenceEndsAt: undefined,
              minVolunteers:
                instance.overrideMinVolunteers ??
                shift.minVolunteers ??
                undefined,
              maxVolunteers:
                instance.overrideMaxVolunteers ??
                shift.maxVolunteers ??
                undefined,
            }
          : {
              imageFocalPoint: pickFocalPoint(shift.imageFocalPoint),
              name: t('duplicateNamePrefill', { name: shift.title }),
              instructions: shift.instructions ?? undefined,
              location: shift.location ?? undefined,
              startsAt: shift.startDate,
              endsAt: shift.endDate,
              openShift: shift.visibility === ShiftVisibility.AllMembers,
              joinRequiresApproval: shift.joinRequiresApproval,
              recurrenceDays: shift.recurrenceDays,
              recurrenceEndsAt: shift.recurrenceEndsAt,
              minVolunteers: shift.minVolunteers ?? undefined,
              maxVolunteers: shift.maxVolunteers ?? undefined,
            }
      }
    />
  );
}
