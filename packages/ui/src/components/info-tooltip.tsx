'use client';

import { type ReactNode, useRef, useState } from 'react';
import { cn } from '../lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

type InfoTooltipProps = {
  /** Shown in the tooltip; also the trigger's name unless `ariaLabel` is set. */
  label: string;
  /** Fuller name for assistive tech when the visible label relies on context. */
  ariaLabel?: string;
  /** Decorative content, e.g. an icon. */
  children: ReactNode;
  className?: string;
};

/**
 * Explains a non-interactive icon. Opens on hover and keyboard focus like
 * `ActionTooltip`, and also on tap — Radix tooltips ignore touch.
 */
export function InfoTooltip({
  label,
  ariaLabel,
  children,
  className,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const press = useRef<{ touch: boolean; wasOpen: boolean } | null>(null);

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel ?? label}
          className={cn(
            'inline-flex shrink-0 cursor-help items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
            className,
          )}
          onPointerDown={(event) => {
            // Radix may already close the tooltip on this press, so remember
            // the state the tap should toggle from.
            press.current = {
              touch: event.pointerType === 'touch',
              wasOpen: open,
            };
            event.preventDefault();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(press.current?.touch ? !press.current.wasOpen : true);
            press.current = null;
          }}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{label}</TooltipContent>
    </Tooltip>
  );
}
