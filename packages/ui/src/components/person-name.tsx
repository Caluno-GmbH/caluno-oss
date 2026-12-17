'use client';

import { cn } from '../lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

type PersonNameProps = {
  name: string;
  email?: string | null | undefined;
  className?: string | undefined;
  /** Renders the name as a button, e.g. to open the person's profile. */
  onClick?: (() => void) | undefined;
};

// Names wrap instead of truncating; the email on hover tells apart people
// who share a name.
export function PersonName({
  name,
  email,
  className,
  onClick,
}: PersonNameProps) {
  const classes = cn(
    'min-w-0 whitespace-normal break-words hyphens-auto',
    onClick &&
      'cursor-pointer rounded-sm text-left underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
    className,
  );
  const label = onClick ? (
    <button type="button" className={classes} onClick={onClick}>
      {name}
    </button>
  ) : (
    <span className={classes}>{name}</span>
  );
  if (!email) return label;

  return (
    // The tooltip closes instantly when the pointer leaves the name, so it
    // never covers the next name in a list.
    <Tooltip disableHoverableContent>
      <TooltipTrigger asChild>{label}</TooltipTrigger>
      <TooltipContent className="max-w-[calc(100vw-2rem)] break-all data-[state=closed]:animate-none!">
        {email}
      </TooltipContent>
    </Tooltip>
  );
}
