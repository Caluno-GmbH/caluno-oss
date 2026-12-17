'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Locale } from '@repo/data';
import { Button, cn, DatePickerWithTimeRange, Input, Textarea } from '@repo/ui';
import { Lock, Upload, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Resolver, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from '@/i18n/navigation';
import { privacyPolicyPdfUrl } from '@/lib/privacy-policy';
import { getAcceptForPurpose } from '@/lib/storage/allowed-mime-types';
import {
  readPendingShiftImage,
  storePendingShiftImage,
} from './credential-handoff';
import type { ShiftDraft } from './draft';
import { FieldError, inputClass, Label } from './form-helpers';
import { useOnboardingDraft } from './use-onboarding-draft';

function buildSchema(
  t: ReturnType<typeof useTranslations<'Onboarding.assignment'>>,
) {
  return z
    .object({
      name: z.string().trim().min(1, t('errorRequired')),
      startsAt: z.date({ message: t('errorDateRequired') }),
      endsAt: z.date({ message: t('errorDateRequired') }),
      location: z.string().optional(),
      instructions: z.string().optional(),
      openShift: z.boolean().optional(),
      maxVolunteers: z.coerce
        .number()
        .int()
        .nonnegative()
        .nullable()
        .optional(),
    })
    .superRefine((data, ctx) => {
      if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt)
        ctx.addIssue({
          code: 'custom',
          path: ['endsAt'],
          message: t('errorEndBeforeStart'),
        });
    });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function OnboardingShiftForm(props: {
  defaultValues?: Partial<ShiftDraft>;
  onChange: (draft: Partial<ShiftDraft>) => void;
  onImagePreview: (url: string | null, file: File | null) => void;
  onSkip?: () => void;
}) {
  const t = useTranslations('Onboarding.assignment');
  const tOnboarding = useTranslations('Onboarding');
  const locale = useLocale() as Locale;
  const privacyUrl = privacyPolicyPdfUrl(locale);
  const router = useRouter();
  const { setShift } = useOnboardingDraft();
  const schema = useMemo(() => buildSchema(t), [t]);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues: {
      name: props.defaultValues?.name ?? '',
      startsAt: props.defaultValues?.startsAt
        ? new Date(props.defaultValues.startsAt)
        : undefined,
      endsAt: props.defaultValues?.endsAt
        ? new Date(props.defaultValues.endsAt)
        : undefined,
      location: props.defaultValues?.location ?? '',
      instructions: props.defaultValues?.instructions ?? '',
      openShift: props.defaultValues?.openShift ?? true,
      maxVolunteers: props.defaultValues?.maxVolunteers ?? null,
    },
  });

  const previewUrlRef = useRef<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (file) {
      const url = URL.createObjectURL(file);
      storePendingShiftImage(file);
      previewUrlRef.current = url;
      setImagePreviewUrl(url);
      props.onImagePreview(url, file);
    } else {
      storePendingShiftImage(null);
      previewUrlRef.current = null;
      setImagePreviewUrl(null);
      props.onImagePreview(null, null);
    }
  }

  function handleImageClear() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    storePendingShiftImage(null);
    previewUrlRef.current = null;
    setImagePreviewUrl(null);
    props.onImagePreview(null, null);
  }

  useEffect(() => {
    const file = readPendingShiftImage();
    if (!file) return;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setImagePreviewUrl(url);
    props.onImagePreview(url, file);
  }, [props.onImagePreview]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    function toDraft(values: Partial<FormValues>) {
      return {
        name: values.name || undefined,
        startsAt: values.startsAt?.toISOString(),
        endsAt: values.endsAt?.toISOString(),
        location: values.location || undefined,
        instructions: values.instructions || undefined,
        openShift: values.openShift,
        maxVolunteers: values.maxVolunteers ?? null,
      };
    }
    // Fire immediately so the preview matches defaultValues on mount.
    props.onChange(toDraft(getValues()));
    const { unsubscribe } = watch((values) => props.onChange(toDraft(values)));
    return unsubscribe;
  }, [watch, props.onChange, getValues]);

  const onSubmit = handleSubmit((data) => {
    setShift({
      name: data.name,
      startsAt: data.startsAt.toISOString(),
      endsAt: data.endsAt.toISOString(),
      location: data.location || undefined,
      instructions: data.instructions || undefined,
      openShift: data.openShift,
      maxVolunteers: data.maxVolunteers ?? null,
    });
    router.push('/onboarding/account');
  });

  return (
    <form
      key={props.defaultValues ? 'ready' : 'empty'}
      onSubmit={onSubmit}
      method="post"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="shrink-0">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {t('heading')}
        </h1>
        <p className="mt-2 max-w-[42ch] text-base leading-relaxed text-muted-foreground">
          {t('subtitle')}
        </p>
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-thin -ml-1.5 pl-1.5 pr-6 pb-10 md:pr-10">
        <div className="flex flex-col gap-2">
          {imagePreviewUrl ? (
            <div className="relative">
              {/* biome-ignore lint/performance/noImgElement: local object URL preview — Next/Image does not support blob: URLs */}
              <img
                src={imagePreviewUrl}
                className="h-40 w-full rounded-xl object-cover"
                aria-hidden
                alt=""
              />
              <button
                type="button"
                onClick={handleImageClear}
                className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-card/90 px-2 py-1 text-xs font-medium text-foreground shadow-sm"
              >
                <X className="size-3" aria-hidden />
                {t('imageRemove')}
              </button>
            </div>
          ) : (
            <label className="flex h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary">
              <Upload className="size-6" aria-hidden />
              <span className="text-sm font-medium">{t('imageLabel')}</span>
              <input
                type="file"
                accept={getAcceptForPurpose('shift_image')}
                className="sr-only"
                onChange={handleImageChange}
              />
            </label>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="name">{t('nameLabel')}</Label>
          <Input
            id="name"
            required
            {...register('name')}
            placeholder={t('namePlaceholder')}
            className={inputClass}
          />
          <FieldError message={errors.name?.message} />
        </div>

        <DatePickerWithTimeRange
          value={{
            start: watch('startsAt') ?? null,
            end: watch('endsAt') ?? null,
          }}
          onChange={(start, end) => {
            setValue('startsAt', (start ?? undefined) as Date, {
              shouldValidate: true,
            });
            setValue('endsAt', (end ?? undefined) as Date, {
              shouldValidate: true,
            });
          }}
          errors={[errors.startsAt?.message, errors.endsAt?.message]}
          allowOvernight={false}
          messages={{ datePlaceholder: t('datePlaceholder') }}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="location" hint={t('locationHint')}>
            {t('locationLabel')}
          </Label>
          <Input
            id="location"
            {...register('location')}
            placeholder={t('locationPlaceholder')}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="instructions" hint={t('instructionsHint')}>
            {t('instructionsLabel')}
          </Label>
          <Textarea
            id="instructions"
            rows={4}
            {...register('instructions')}
            placeholder={t('instructionsPlaceholder')}
            className={cn(inputClass, 'resize-none')}
          />
        </div>
      </div>

      <div className="shrink-0 flex flex-col">
        <div className="-mt-10 h-10 pointer-events-none bg-gradient-to-t from-card to-transparent" />
        <div className="flex flex-col gap-3 bg-card pr-6 pb-10 md:pr-10 md:pb-12">
          <Button type="submit" size="xl" className="w-full rounded-xl">
            {t('cta')}
          </Button>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="size-4" aria-hidden />
            {tOnboarding.rich('trust', {
              privacyLink: (chunks) => (
                <a
                  href={privacyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
          {props.onSkip ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={props.onSkip}
            >
              {t('skipCta')}
            </Button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
