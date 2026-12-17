'use client';

import { passwordUserInputs } from '@repo/password-policy';
import { PasswordInput } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { type ComponentProps, useState } from 'react';
import { PasswordStrengthMeter } from '@/app/[locale]/(auth)/password-strength-meter';

type PasswordFieldProps = Omit<
  ComponentProps<typeof PasswordInput>,
  'showPasswordLabel' | 'hidePasswordLabel'
> & {
  /**
   * Show the live strength meter below the field. Use it where a password is
   * being chosen, not where an existing one is typed.
   */
  strength?: {
    /** Personal details that make a password easier to guess. */
    identity?: { email?: string; firstname?: string; lastname?: string };
    className?: string;
  };
};

/**
 * The app's password input: show/hide toggle with localized labels and, when
 * asked, the strength meter. Props and `ref` pass through, so it works with
 * `register(...)` and native form posts.
 *
 * `strength` marks a field where a password is being chosen, so it also
 * defaults `autoComplete` to `new-password`; without it the field takes an
 * existing password (`current-password`). Override `autoComplete` for a
 * confirm field. No `minLength` is set here: forms that validate natively pass
 * `MIN_PASSWORD_LENGTH` themselves, and a login must never enforce a minimum,
 * since passwords set under an older policy have to keep working.
 */
export function PasswordField({
  strength,
  onChange,
  ...props
}: PasswordFieldProps) {
  const t = useTranslations('Auth.passwordToggle');
  const [value, setValue] = useState(
    String(props.value ?? props.defaultValue ?? ''),
  );

  return (
    <>
      <PasswordInput
        autoComplete={strength ? 'new-password' : 'current-password'}
        {...props}
        onChange={(event) => {
          setValue(event.target.value);
          onChange?.(event);
        }}
        showPasswordLabel={t('show')}
        hidePasswordLabel={t('hide')}
      />
      {strength ? (
        <PasswordStrengthMeter
          password={props.value !== undefined ? String(props.value) : value}
          userInputs={passwordUserInputs({
            ...strength.identity,
            name: `${strength.identity?.firstname ?? ''} ${strength.identity?.lastname ?? ''}`,
          })}
          className={strength.className ?? 'mt-2'}
        />
      ) : null}
    </>
  );
}
