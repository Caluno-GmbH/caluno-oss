'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Locale } from '@repo/data';
import { Button, Checkbox } from '@repo/ui';
import { CheckCircle2, Lock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from '@/i18n/navigation';
import { signIn, signUp } from '@/lib/auth';
import { API_URL } from '@/lib/constants';
import { privacyPolicyPdfUrl } from '@/lib/privacy-policy';
import { termsPdfUrl } from '@/lib/terms';
import { getVerifyEmailPath } from '@/lib/verify-email-url';
import {
  clearPendingSignup,
  clearStep3Mode,
  markReadyToCreate,
  readPendingSignup,
  readStep3Mode,
  returnSignupDetails,
} from './credential-handoff';
import { TRIAL_DURATION_DAYS } from './trial-config';

const schema = z.object({ consent: z.literal(true) });
type FormValues = z.infer<typeof schema>;

export function OnboardingTrialForm() {
  const t = useTranslations('Onboarding.trial.form');
  const tOnboarding = useTranslations('Onboarding');
  const locale = useLocale() as Locale;
  const router = useRouter();

  const {
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { consent: undefined as unknown as true },
  });

  const consentChecked = watch('consent') === true;

  const termsUrl = termsPdfUrl(locale);
  const trialTermsUrl = `${API_URL}/legal/trial-terms/current/${locale}`;
  const avvUrl = `${API_URL}/legal/avv/current/${locale}`;
  const servicesAndFeesUrl = `${API_URL}/legal/services-and-fees/current/${locale}`;
  const privacyUrl = privacyPolicyPdfUrl(locale);

  async function onSubmit(_values: FormValues) {
    const mode = readStep3Mode();

    if (mode === null) {
      setError('root', { message: t('errorNoAuth') });
      return;
    }

    if (mode === 'signup') {
      const creds = readPendingSignup();
      if (!creds) {
        setError('root', { message: t('errorNoAuth') });
        return;
      }

      const result = await signUp.email({
        name: `${creds.firstname} ${creds.lastname}`,
        firstname: creds.firstname,
        lastname: creds.lastname,
        email: creds.email,
        password: creds.password,
        privacyPolicyAccepted: true,
        termsAccepted: true,
      });

      if (result.error?.code === 'SIGNUP_EMAIL_UNAVAILABLE') {
        clearPendingSignup();
        clearStep3Mode();
        router.replace('/onboarding/account?error=email-taken');
        return;
      }

      if (result.error) {
        // Return to the account form with the reason, so the user can fix
        // their details instead of being bounced back without explanation.
        const weakPassword =
          result.error.code === 'PASSWORD_TOO_SHORT' ||
          result.error.code === 'PASSWORD_TOO_WEAK';
        returnSignupDetails();
        clearStep3Mode();
        router.replace(
          `/onboarding/account?error=${weakPassword ? 'weak-password' : 'signup-failed'}`,
        );
        return;
      }

      // Signup succeeded — now either auto-sign-in (dev) or verify email (prod).

      if (process.env.NODE_ENV !== 'production') {
        const signInResult = await signIn.email({
          email: creds.email,
          password: creds.password,
        });

        if (signInResult.error) {
          // Dev-only: signup worked but auto-sign-in failed — keep credentials
          // so the user can retry without re-entering them.
          setError('root', {
            message: signInResult.error.message ?? t('errorNoAuth'),
          });
          return;
        }

        clearPendingSignup();
        clearStep3Mode();
        markReadyToCreate();
        router.push('/onboarding/creating');
        router.refresh();
        return;
      }

      clearPendingSignup();
      clearStep3Mode();
      markReadyToCreate();
      router.push(
        getVerifyEmailPath({
          basePath: '/onboarding/verify-email',
          email: creds.email,
          redirectTo: '/onboarding/creating',
          codeSent: true,
        }),
      );
      return;
    }

    // mode === 'login'
    clearStep3Mode();
    markReadyToCreate();
    router.push('/onboarding/creating');
  }

  const linkClass = 'text-foreground underline underline-offset-2';

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      method="post"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="shrink-0">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {t('heading')}
        </h1>
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-thin -ml-1.5 pl-1.5 pr-6 pb-10 md:pr-10">
        {/* Zone A: Trial value + included scope */}
        <div className="rounded-xl bg-muted p-4">
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-bold leading-none text-foreground">
              {TRIAL_DURATION_DAYS}
            </span>
            <span className="text-lg font-semibold text-foreground">
              {t('trialDaysUnit')}
            </span>
          </div>
          <p className="mt-2 text-xl font-semibold text-foreground">
            {t('subtitle')}
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {[
              t('benefitAllFeatures'),
              t('benefitUnlimitedAssignments'),
              t('benefitVolunteers'),
            ].map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-success"
                  aria-hidden
                />
                <span className="text-base text-foreground">{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Zone B: Free-forever promise — readable base copy, not fine print */}
        <p className="text-lg text-foreground mb-4">{t('afterFree')}</p>

        {/* Zone C: Consent gate */}
        <div className="flex items-start gap-3">
          <Checkbox
            id="consent"
            checked={consentChecked}
            onCheckedChange={(checked) => {
              setValue(
                'consent',
                checked === true ? true : (undefined as unknown as true),
                {
                  shouldValidate: true,
                },
              );
            }}
          />
          <label htmlFor="consent" className="text-base leading-relaxed">
            {t.rich('consentLabel', {
              termsLink: (chunks) => (
                <a
                  href={termsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  {chunks}
                </a>
              ),
              trialTermsLink: (chunks) => (
                <a
                  href={trialTermsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  {chunks}
                </a>
              ),
              avvLink: (chunks) => (
                <a
                  href={avvUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  {chunks}
                </a>
              ),
              servicesAndFeesLink: (chunks) => (
                <a
                  href={servicesAndFeesUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  {chunks}
                </a>
              ),
            })}
          </label>
        </div>

        {errors.consent ? (
          <p className="text-sm text-destructive">{t('errorConsent')}</p>
        ) : null}
        {errors.root ? (
          <p className="text-sm text-destructive">{errors.root.message}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-col">
        <div className="-mt-10 h-10 pointer-events-none bg-gradient-to-t from-card to-transparent" />
        <div className="flex flex-col gap-3 bg-card pr-6 pb-10 md:pr-10 md:pb-12">
          <Button
            type="submit"
            size="xl"
            className="w-full rounded-xl"
            disabled={!consentChecked || isSubmitting}
          >
            {t('cta')}
          </Button>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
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
