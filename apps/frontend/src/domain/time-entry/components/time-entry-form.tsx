'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { invalidateTimeEntryQueries, useQueryClient } from '@repo/data/react';
import {
  Checkbox,
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  DatePickerWithTimeRange,
  Field,
  FieldError,
  FieldLabel,
  PersonName,
  Textarea,
} from '@repo/ui';
import { useTranslations } from 'next-intl';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { FormSheet, useFormSheet } from '@/components/form-sheet';
import { hasDirtyFields } from '@/components/form-sheet-close';
import { useRouter } from '@/i18n/navigation';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { clientTimeEntrySchema, type TimeEntryFormValues } from '../schemas';
import type { TimeEntryShiftInstance } from '../shift-instance-options';
import {
  type PickerValue,
  ShiftPicker,
} from './shift-instance-picker/shift-instance-picker';

/**
 * The combobox matches on the option label, so the label is what the coordinator
 * can search. Volunteers without a name fall back to their email, preserving the
 * display the plain Select had.
 */
type VolunteerOption = { value: string; label: string; email: string };

interface TimeEntryFormProps {
  organizationUnitId: string;
  volunteers?: Array<{ id: string; name: string; email: string }>;
  initialValues?: Partial<TimeEntryFormValues>;
  mutate: (formData: TimeEntryFormValues) => Promise<{
    serverError?: string;
    data?: { id: string };
  }>;
  /** EE slot (paid time / reimbursement type); rendered inside the form's `FormProvider` and sets `reimbursementTypeKey` on it. */
  reimbursementSlot?: ReactNode;
  title: string;
  description: string;
  isEdit?: boolean;
}

export const TimeEntryForm = ({
  organizationUnitId,
  volunteers = [],
  mutate,
  initialValues,
  title,
  description,
  isEdit = false,
  reimbursementSlot,
}: TimeEntryFormProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('TimeEntry.form');
  const tValidation = useTranslations('TimeEntry.validation');
  const { formatTimeRelativeToStart } = useFormatting();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string>();
  const [selectedInstance, setSelectedInstance] =
    useState<TimeEntryShiftInstance>();

  const { open, setOpen } = useFormSheet();

  const schema = clientTimeEntrySchema(
    {
      organizationUnitRequired: tValidation('organizationUnitRequired'),
      shiftInstanceRequired: tValidation('shiftInstanceRequired'),
      volunteerRequired: tValidation('volunteerRequired'),
      startedAtRequired: tValidation('startedAtRequired'),
      endedAtRequired: tValidation('endedAtRequired'),
      timeEntryIdRequired: tValidation('timeEntryIdRequired'),
      endBeforeStart: tValidation('endBeforeStart'),
      startAfterShiftEnd: (shiftEnd, start) =>
        tValidation('startAfterShiftEnd', {
          end: formatTimeRelativeToStart(shiftEnd, start),
        }),
    },
    // Edit mode: an untouched start/instance is not re-validated against the
    // shift end (legacy entries may start after it).
    isEdit
      ? {
          startedAt: initialValues?.startedAt,
          shiftInstanceId: initialValues?.shiftInstanceId,
        }
      : undefined,
  );

  const form = useForm<TimeEntryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      organizationUnitId,
      shiftId: '',
      shiftInstanceId: '',
      volunteerId: '',
      hasShift: initialValues?.hasShift ?? true,
      ...initialValues,
    },
  });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = form;

  const shiftId = watch('shiftId');
  const shiftInstanceId = watch('shiftInstanceId');
  const startedAt = watch('startedAt');
  const endedAt = watch('endedAt');
  const volunteerId = watch('volunteerId');

  const volunteerOptions = useMemo<VolunteerOption[]>(
    () =>
      volunteers.map((volunteer) => ({
        value: volunteer.id,
        label: volunteer.name || volunteer.email,
        email: volunteer.email,
      })),
    [volunteers],
  );
  const selectedVolunteer =
    volunteerOptions.find((option) => option.value === volunteerId) ?? null;

  // The schema checks check-in against the selected instance's end. Cleared
  // together with the shift (hasShift off / no instance) so it never lingers.
  const hasShift = watch('hasShift');
  useEffect(() => {
    setValue(
      'shiftInstanceEndsAt',
      hasShift && selectedInstance
        ? new Date(selectedInstance.actualEndsAt)
        : null,
    );
  }, [hasShift, selectedInstance, setValue]);

  //  When an instance is selected, default the time entry to the instances date range
  //  But don't overwrite any initial range that would be set via the Edit form
  useEffect(() => {
    if (
      selectedInstance &&
      !initialValues?.startedAt &&
      !initialValues?.endedAt
    ) {
      setValue('startedAt', new Date(selectedInstance.actualStartsAt));
      setValue('endedAt', new Date(selectedInstance.actualEndsAt));
    }
  }, [
    selectedInstance,
    setValue,
    initialValues?.endedAt,
    initialValues?.startedAt,
  ]);

  const handleInstanceSelect = useCallback(
    (value: PickerValue, instance?: TimeEntryShiftInstance) => {
      setValue('shiftId', value.shiftId, { shouldDirty: true });
      setValue('shiftInstanceId', value.shiftInstanceId ?? '', {
        shouldDirty: true,
      });
      setSelectedInstance(instance);
    },
    [setValue],
  );

  // Keep the existing object when a refetch re-resolves the same instance, so the
  // "default times to the instance range" effect doesn't clobber manual edits.
  const handleInstanceResolved = useCallback(
    (instance: TimeEntryShiftInstance) =>
      setSelectedInstance((prev) =>
        prev?.id === instance.id ? prev : instance,
      ),
    [],
  );

  const onSubmit = async (formData: TimeEntryFormValues) => {
    setServerError(undefined);

    const payload = formData.hasShift
      ? formData
      : { ...formData, shiftId: undefined, shiftInstanceId: undefined };

    startTransition(async () => {
      const result = await mutate(payload);
      if (result.serverError) {
        setServerError(result.serverError);
      } else {
        await setOpen(false);
        // The timesheets table is a client query (30s staleTime), so the route
        // refresh alone leaves the edited or new row stale; accounting views
        // derive from the entry's hours too.
        invalidateTimeEntryQueries(queryClient);
        router.refresh();
      }
    });
  };

  return (
    <FormSheet
      dirty={hasDirtyFields(form.formState.dirtyFields)}
      onSubmit={handleSubmit(onSubmit)}
      title={title}
      description={description}
      pending={pending}
      open={open}
      onOpenChange={setOpen}
      formError={serverError}
    >
      <Field>
        <label
          className="flex items-center gap-2 text-sm"
          htmlFor="not-tied-to-shift"
        >
          <Checkbox
            id="not-tied-to-shift"
            checked={!watch('hasShift')}
            onCheckedChange={(checked) => {
              setValue('hasShift', !checked, { shouldDirty: true });
              if (checked) {
                setValue('shiftId', '', { shouldDirty: true });
                setValue('shiftInstanceId', '', { shouldDirty: true });
                setSelectedInstance(undefined);
              }
            }}
            disabled={pending}
          />
          {t('notTiedToShiftLabel')}
        </label>
      </Field>

      {watch('hasShift') && (
        <>
          <ShiftPicker
            value={{ shiftId, shiftInstanceId }}
            onChange={handleInstanceSelect}
            onInstanceResolved={handleInstanceResolved}
            disabled={pending}
            defaultDate={initialValues?.startedAt ?? null}
          />
          {errors.shiftInstanceId && (
            <FieldError>{errors.shiftInstanceId.message}</FieldError>
          )}
        </>
      )}

      {reimbursementSlot && (
        <FormProvider {...form}>{reimbursementSlot}</FormProvider>
      )}

      <Field>
        <FieldLabel htmlFor="volunteerId">
          {t('selectVolunteerLabel')}{' '}
          <span className="text-destructive">*</span>
        </FieldLabel>
        <Combobox
          items={volunteerOptions}
          value={selectedVolunteer}
          onValueChange={(option: VolunteerOption | null) =>
            setValue('volunteerId', option?.value ?? '', {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
          disabled={pending || isEdit}
        >
          <ComboboxInput
            id="volunteerId"
            placeholder={t('selectVolunteerPlaceholder')}
            className="w-full"
            disabled={pending || isEdit}
          />
          <ComboboxContent>
            <ComboboxEmpty>{t('noVolunteersFound')}</ComboboxEmpty>
            <ComboboxList>
              {(option: VolunteerOption) => (
                <ComboboxItem key={option.value} value={option}>
                  <PersonName name={option.label} email={option.email} />
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        {errors.volunteerId && (
          <FieldError>{errors.volunteerId.message}</FieldError>
        )}
      </Field>

      <Field>
        <FieldLabel>
          {t('startEndTimeLabel')}
          <span className="text-destructive"> *</span>
        </FieldLabel>
        <DatePickerWithTimeRange
          value={{
            start: startedAt ? new Date(startedAt) : null,
            end: endedAt ? new Date(endedAt) : null,
          }}
          onChange={(start, end) => {
            setValue('startedAt', start as Date, {
              shouldDirty: true,
              shouldValidate: true,
            });
            setValue('endedAt', end as Date, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
          errors={[errors.startedAt?.message, errors.endedAt?.message]}
          disabled={pending}
          allowOvernight
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="notes">{t('notesLabel')}</FieldLabel>
        <Textarea
          id="notes"
          rows={4}
          placeholder={t('notesPlaceholder')}
          disabled={pending}
          {...register('notes')}
        />
        {errors.notes && <FieldError>{errors.notes.message}</FieldError>}
      </Field>
    </FormSheet>
  );
};
