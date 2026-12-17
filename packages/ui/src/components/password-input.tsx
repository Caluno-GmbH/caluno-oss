'use client';

import { Eye, EyeOff } from 'lucide-react';
import * as React from 'react';

import { cn } from '../lib/utils';
import { Input } from './input';

type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  /** Accessible name of the toggle while the password is hidden. */
  showPasswordLabel: string;
  /** Accessible name of the toggle while the password is visible. */
  hidePasswordLabel: string;
  /** Classes for the wrapper (margins, width); `className` styles the input. */
  wrapperClassName?: string;
};

/**
 * Password field with a show/hide toggle. Props and `ref` pass through to the
 * underlying input, so it works with `register(...)` and native form posts.
 * The labels are required because this package has no i18n.
 */
function PasswordInput({
  className,
  wrapperClassName,
  showPasswordLabel,
  hidePasswordLabel,
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className={cn('relative', wrapperClassName)}>
      <Input
        {...props}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn(className, 'pr-11')}
      />
      <button
        type="button"
        // Keep focus (and the caret) in the input so typing can continue.
        // Keyboard users still reach the button with Tab and press it normally.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? hidePasswordLabel : showPasswordLabel}
        aria-pressed={visible}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50"
      >
        {visible ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
      </button>
    </div>
  );
}

export { PasswordInput };
