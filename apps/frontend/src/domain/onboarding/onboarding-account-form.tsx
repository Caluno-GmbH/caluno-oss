'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Locale } from '@repo/data';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  MIN_PASSWORD_SCORE,
  passwordUserInputs,
} from '@repo/password-policy';
import { Button, Input } from '@repo/ui';
import { Lock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PasswordField } from '@/components/password-field';
import { Link, useRouter } from '@/i18n/navigation';
import { signIn } from '@/lib/auth';
import { scorePassword } from '@/lib/password-strength';
import { privacyPolicyPdfUrl } from '@/lib/privacy-policy';
import { termsPdfUrl } from '@/lib/terms';
import { getVerifyEmailPath } from '@/lib/verify-email-url';
import type { AccountStepError } from './account-step-error';
import {
  markStep3Done,
  readReturnedSignupDetails,
  storePendingSignup,
} from './credential-handoff';
import { FieldError, Label as FieldLabel, inputClass } from './form-helpers';

type SchemaMessage = (
  key: 'errorRequired' | 'errorEmail' | 'errorPasswordMin' | 'errorPasswordMax',
) => string;

// Mirrors the sign-up rules the backend enforces at step 4, so problems show
// up on this step instead of after the user has moved on.
export function createSignupSchema(message: SchemaMessage) {
  return z.object({
    firstname: z.string().trim().min(1, message('errorRequired')),
    lastname: z.string().trim().min(1, message('errorRequired')),
    email: z.string().trim().email(message('errorEmail')),
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, message('errorPasswordMin'))
      .max(MAX_PASSWORD_LENGTH, message('errorPasswordMax')),
  });
}

export function createLoginSchema(message: SchemaMessage) {
  return z.object({
    email: z.string().trim().email(message('errorEmail')),
    password: z.string().min(1, message('errorRequired')),
  });
}

type SignupValues = z.infer<ReturnType<typeof createSignupSchema>>;
type LoginValues = z.infer<ReturnType<typeof createLoginSchema>>;
type Mode = 'signup' | 'login';

export interface OnboardingAccountFormProps {
  defaultEmail?: string;
  orgName?: string;
  error?: AccountStepError | null;
  onSuccess: () => void;
}

export function OnboardingAccountForm({
  defaultEmail,
  orgName,
  error = null,
  onSuccess,
}: OnboardingAccountFormProps) {
  const emailTaken = error === 'email-taken';
  const [mode, setMode] = useState<Mode>(emailTaken ? 'login' : 'signup');
  const [isTransitioning, setIsTransitioning] = useState(false);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setIsTransitioning(true);
    setTimeout(() => {
      setMode(next);
      setIsTransitioning(false);
    }, 150);
  }
  const t = useTranslations('Onboarding.account');
  const tOnboarding = useTranslations('Onboarding');
  const tAuth = useTranslations('Auth.login');
  const locale = useLocale() as Locale;

  const localSignupSchema = useMemo(() => createSignupSchema(t), [t]);
  const localLoginSchema = useMemo(() => createLoginSchema(t), [t]);
  const router = useRouter();

  const returnedDetails = readReturnedSignupDetails();

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(localSignupSchema),
    defaultValues: {
      email: returnedDetails?.email ?? defaultEmail ?? '',
      firstname: returnedDetails?.firstname ?? '',
      lastname: returnedDetails?.lastname ?? '',
      password: '',
    },
  });

  const [signupEmail, signupFirstname, signupLastname] = signupForm.watch([
    'email',
    'firstname',
    'lastname',
  ]);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(localLoginSchema),
    defaultValues: {
      email: defaultEmail ?? '',
      password: '',
    },
  });

  useEffect(() => {
    if (error === 'weak-password') {
      signupForm.setError('password', { message: t('errorPasswordWeak') });
    } else if (error === 'signup-failed') {
      signupForm.setError('root', { message: t('errorSignupFailed') });
    }
  }, [error, signupForm.setError, t]);

  async function handleSignup(values: SignupValues) {
    const inputs = passwordUserInputs({
      email: values.email,
      name: `${values.firstname} ${values.lastname}`,
      firstname: values.firstname,
      lastname: values.lastname,
    });
    const strength = await scorePassword(values.password, inputs).catch(
      () => null,
    );
    if (strength && strength.score < MIN_PASSWORD_SCORE) {
      signupForm.setError('password', { message: t('errorPasswordWeak') });
      return;
    }

    storePendingSignup({
      email: values.email,
      password: values.password,
      firstname: values.firstname,
      lastname: values.lastname,
    });
    markStep3Done('signup');
    onSuccess();
  }

  async function handleLogin(values: LoginValues) {
    try {
      const result = await signIn.email({
        email: values.email,
        password: values.password,
      });
      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          markStep3Done('login');
          router.push(
            getVerifyEmailPath({
              basePath: '/onboarding/verify-email',
              email: values.email,
              redirectTo: '/onboarding/trial',
            }),
          );
          return;
        }
        loginForm.setError('root', { message: t('errorLogin') });
        return;
      }
      markStep3Done('login');
      onSuccess();
    } catch {
      loginForm.setError('root', { message: t('errorLogin') });
    }
  }

  const termsUrl = termsPdfUrl(locale);
  const privacyUrl = privacyPolicyPdfUrl(locale);
  const communityUrl = 'https://caluno.org/community-standards';

  const modeToggle = (
    <div className="grid grid-cols-2 rounded-xl bg-muted p-1">
      <button
        type="button"
        onClick={() => switchMode('signup')}
        className={`py-2 text-sm transition-colors rounded-lg ${
          mode === 'signup'
            ? 'bg-card shadow-sm font-semibold text-foreground'
            : 'text-muted-foreground'
        }`}
      >
        {t('tabSignup')}
      </button>
      <button
        type="button"
        onClick={() => switchMode('login')}
        className={`py-2 text-sm transition-colors rounded-lg ${
          mode === 'login'
            ? 'bg-card shadow-sm font-semibold text-foreground'
            : 'text-muted-foreground'
        }`}
      >
        {t('tabLogin')}
      </button>
    </div>
  );

  if (mode === 'login') {
    return (
      <form
        onSubmit={loginForm.handleSubmit(handleLogin)}
        method="post"
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="shrink-0">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {t('loginHeading')}
          </h1>
          <p className="mt-2 max-w-[42ch] text-base leading-relaxed text-muted-foreground">
            {t('loginSubtitle')}
          </p>
        </div>

        <div className="mt-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-thin -ml-1.5 pl-1.5 pr-6 pb-10 md:pr-10">
          {modeToggle}

          <div
            className="flex flex-col gap-4 transition-opacity duration-150"
            style={{ opacity: isTransitioning ? 0 : 1 }}
          >
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="login-email">{t('emailLabel')}</FieldLabel>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder={t('emailPlaceholder')}
                className={inputClass}
                {...loginForm.register('email')}
              />
              {emailTaken && (
                <p className="text-sm text-destructive">
                  {t('errorEmailTaken')}
                </p>
              )}
              <FieldError message={loginForm.formState.errors.email?.message} />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="login-password">
                  {t('passwordLabel')}
                </FieldLabel>
                <Link
                  href={`/forgot-password?redirectTo=${encodeURIComponent('/onboarding/trial')}`}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  {tAuth('forgotPasswordLink')}
                </Link>
              </div>
              <PasswordField
                id="login-password"
                placeholder={t('passwordPlaceholder')}
                className={inputClass}
                {...loginForm.register('password')}
              />
              <FieldError
                message={loginForm.formState.errors.password?.message}
              />
            </div>

            {loginForm.formState.errors.root ? (
              <p className="text-sm text-destructive">
                {loginForm.formState.errors.root.message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 flex flex-col">
          <div className="-mt-10 h-10 pointer-events-none bg-gradient-to-t from-card to-transparent" />
          <div className="flex flex-col gap-3 bg-card pr-6 pb-10 md:pr-10 md:pb-12">
            <Button
              type="submit"
              size="xl"
              className="w-full rounded-xl"
              disabled={loginForm.formState.isSubmitting}
            >
              {t('loginCta')}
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

  return (
    <form
      onSubmit={signupForm.handleSubmit(handleSignup)}
      method="post"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="shrink-0">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {t('signupHeading')}
        </h1>
        <p className="mt-2 max-w-[42ch] text-base leading-relaxed text-muted-foreground">
          {orgName
            ? t('signupSubtitle', { orgName })
            : t('signupSubtitleGeneric')}
        </p>
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-thin -ml-1.5 pl-1.5 pr-6 pb-10 md:pr-10">
        {modeToggle}

        <div
          className="flex flex-col gap-4 transition-opacity duration-150"
          style={{ opacity: isTransitioning ? 0 : 1 }}
        >
          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-2">
              <FieldLabel htmlFor="firstname">{t('firstnameLabel')}</FieldLabel>
              <Input
                id="firstname"
                autoComplete="given-name"
                placeholder={t('firstnamePlaceholder')}
                className={inputClass}
                {...signupForm.register('firstname')}
              />
              <FieldError
                message={signupForm.formState.errors.firstname?.message}
              />
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <FieldLabel htmlFor="lastname">{t('lastnameLabel')}</FieldLabel>
              <Input
                id="lastname"
                autoComplete="family-name"
                placeholder={t('lastnamePlaceholder')}
                className={inputClass}
                {...signupForm.register('lastname')}
              />
              <FieldError
                message={signupForm.formState.errors.lastname?.message}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="email">{t('emailLabel')}</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t('emailPlaceholder')}
              className={inputClass}
              {...signupForm.register('email')}
            />
            <FieldError message={signupForm.formState.errors.email?.message} />
          </div>

          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="password" hint={t('passwordHint')}>
              {t('passwordLabel')}
            </FieldLabel>
            <PasswordField
              id="password"
              placeholder={t('passwordPlaceholder')}
              className={inputClass}
              {...signupForm.register('password')}
              strength={{
                className: '',
                identity: {
                  email: signupEmail,
                  firstname: signupFirstname,
                  lastname: signupLastname,
                },
              }}
            />
            <FieldError
              message={signupForm.formState.errors.password?.message}
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 flex flex-col">
        <div className="-mt-10 h-10 pointer-events-none bg-gradient-to-t from-card to-transparent" />
        <div className="flex flex-col gap-3 bg-card pr-6 pb-10 md:pr-10 md:pb-12">
          {signupForm.formState.errors.root ? (
            <p className="text-sm text-destructive">
              {signupForm.formState.errors.root.message}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground leading-relaxed">
            {t.rich('legalText', {
              termsLink: (chunks) => (
                <a
                  href={termsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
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
              communityLink: (chunks) => (
                <a
                  href={communityUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
          <Button
            type="submit"
            size="xl"
            className="w-full rounded-xl"
            disabled={signupForm.formState.isSubmitting}
          >
            {t('signupCta')}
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
