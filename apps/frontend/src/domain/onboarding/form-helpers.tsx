import type { ReactNode } from 'react';

export const inputClass =
  'h-auto rounded-xl border-border bg-card px-3 py-3 text-sm shadow-none';

export function Label({
  children,
  hint,
  htmlFor,
}: {
  children: ReactNode;
  hint?: string;
  htmlFor: string;
}) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-semibold text-foreground">
      {children}
      {hint ? (
        <span className="ml-1 font-normal text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}
