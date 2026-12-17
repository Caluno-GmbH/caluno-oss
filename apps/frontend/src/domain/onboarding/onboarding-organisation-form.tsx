'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Locale } from '@repo/data';
import { Button, cn, Input } from '@repo/ui';
import { Lock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from '@/i18n/navigation';
import { privacyPolicyPdfUrl } from '@/lib/privacy-policy';
import { clearCreationState } from './creation-state';
import { type OrganisationDraft, parseVolunteerCount } from './draft';
import { FieldError, inputClass, Label } from './form-helpers';
import { useOnboardingDraft } from './use-onboarding-draft';

function buildSchema(
  t: ReturnType<typeof useTranslations<'Onboarding.organisation'>>,
) {
  return z.object({
    name: z.string().trim().min(1, t('errorRequired')),
    contactEmail: z.union([z.string().email(t('errorEmail')), z.literal('')]),
    volunteerCount: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || parseVolunteerCount(value) !== null,
        t('errorVolunteerCount'),
      )
      .optional(),
    description: z.string().optional(),
    phone: z.string().optional(),
    websiteUrl: z.union([
      z
        .string()
        .url(t('errorUrl'))
        .refine((u) => /^https?:\/\//i.test(u), t('errorUrl')),
      z.literal(''),
    ]),
    street: z.string().optional(),
    zipCode: z.string().optional(),
    city: z.string().optional(),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function OnboardingOrganisationForm() {
  const t = useTranslations('Onboarding.organisation');
  const tOnboarding = useTranslations('Onboarding');
  const locale = useLocale() as Locale;
  const privacyUrl = privacyPolicyPdfUrl(locale);
  const router = useRouter();
  const { draft, setOrganisation } = useOnboardingDraft();
  const org = draft.organisation;
  const schema = useMemo(() => buildSchema(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: org?.name ?? '',
      contactEmail: org?.contactEmail ?? '',
      volunteerCount: org?.volunteerCount ?? '',
      description: org?.description ?? '',
      phone: org?.phone ?? '',
      websiteUrl: org?.websiteUrl ?? '',
      street: org?.street ?? '',
      zipCode: org?.zipCode ?? '',
      city: org?.city ?? '',
    },
  });

  // Sync form values when the draft hydrates from localStorage (useForm
  // only reads defaultValues once at mount, so org is undefined at that point).
  useEffect(() => {
    if (org) {
      reset({
        name: org.name ?? '',
        contactEmail: org.contactEmail ?? '',
        volunteerCount: org.volunteerCount ?? '',
        description: org.description ?? '',
        phone: org.phone ?? '',
        websiteUrl: org.websiteUrl ?? '',
        street: org.street ?? '',
        zipCode: org.zipCode ?? '',
        city: org.city ?? '',
      });
    }
  }, [org, reset]);

  function onSubmit(values: FormValues) {
    const next: OrganisationDraft = { name: values.name };
    if (values.contactEmail) next.contactEmail = values.contactEmail;
    if (values.volunteerCount) next.volunteerCount = values.volunteerCount;
    if (values.description) next.description = values.description;
    if (values.phone) next.phone = values.phone;
    if (values.websiteUrl) next.websiteUrl = values.websiteUrl;
    if (values.street) next.street = values.street;
    if (values.zipCode) next.zipCode = values.zipCode;
    if (values.city) next.city = values.city;
    setOrganisation(next);
    clearCreationState();
    router.push('/onboarding/assignment');
  }

  return (
    <form
      key={org ? 'ready' : 'empty'}
      onSubmit={handleSubmit(onSubmit)}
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
        {/* Required fields */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">{t('nameLabel')}</Label>
          <Input
            id="name"
            placeholder={t('namePlaceholder')}
            className={inputClass}
            {...register('name')}
          />
          <FieldError message={errors.name?.message} />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="contactEmail" hint={t('emailHint')}>
            {t('emailLabel')}
          </Label>
          <Input
            id="contactEmail"
            type="email"
            placeholder={t('emailPlaceholder')}
            className={inputClass}
            {...register('contactEmail')}
          />
          <FieldError message={errors.contactEmail?.message} />
        </div>

        {/* Optional section */}
        <div className="flex items-baseline gap-2 border-t border-border pt-4">
          <span className="text-base font-semibold text-foreground">
            {t('moreDetails')}
          </span>
          <span className="text-sm text-muted-foreground">
            · {t('optional')}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="volunteerCount" hint={t('volunteerCountHint')}>
            {t('volunteerCountLabel')}
          </Label>
          <Input
            id="volunteerCount"
            inputMode="numeric"
            placeholder={t('volunteerCountPlaceholder')}
            className={inputClass}
            {...register('volunteerCount')}
          />
          <FieldError message={errors.volunteerCount?.message} />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="description">{t('descriptionLabel')}</Label>
          <Input
            id="description"
            placeholder={t('descriptionPlaceholder')}
            className={inputClass}
            {...register('description')}
          />
        </div>

        <div className="flex gap-3">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="phone">{t('phoneLabel')}</Label>
            <Input
              id="phone"
              type="tel"
              placeholder={t('phonePlaceholder')}
              className={inputClass}
              {...register('phone')}
            />
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="websiteUrl">{t('websiteLabel')}</Label>
            <Input
              id="websiteUrl"
              type="url"
              placeholder={t('websitePlaceholder')}
              className={inputClass}
              {...register('websiteUrl')}
            />
            <FieldError message={errors.websiteUrl?.message} />
          </div>
        </div>

        <fieldset className="flex flex-col gap-2 rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-semibold text-foreground">
            {t('addressLabel')}
          </legend>
          <Input
            id="street"
            placeholder={t('streetPlaceholder')}
            className={inputClass}
            {...register('street')}
          />
          <div className="flex gap-3">
            <Input
              id="zipCode"
              placeholder={t('zipPlaceholder')}
              className={cn(inputClass, 'w-1/3')}
              {...register('zipCode')}
            />
            <Input
              id="city"
              placeholder={t('cityPlaceholder')}
              className={cn(inputClass, 'flex-1')}
              {...register('city')}
            />
          </div>
        </fieldset>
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
        </div>
      </div>
    </form>
  );
}
