'use client';

import { cn } from '@repo/ui';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { wobblyRoundedRectPath } from './wobbly-rect-path';

const EASE = [0.4, 0, 0.2, 1] as const;
const OPEN_DELAY = 0.1;
const DURATION = 0.25;

type OnboardingBenefitCardProps = {
  Icon: LucideIcon;
  title: string;
  subtitle?: string;
  open: boolean;
  seed?: number;
  onSelect?: () => void;
};

function useBorderBoxSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setSize({ w: rect.width, h: rect.height });
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.borderBoxSize?.[0];
      if (box) setSize({ w: box.inlineSize, h: box.blockSize });
      else {
        const r = el.getBoundingClientRect();
        setSize({ w: r.width, h: r.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function OnboardingBenefitCard({
  Icon,
  title,
  subtitle,
  open,
  seed = 1,
  onSelect,
}: OnboardingBenefitCardProps) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { w, h } = useBorderBoxSize(ref);
  const uid = useId().replace(/:/g, '');
  const greyId = `wob-grey-${uid}`;
  const coralId = `wob-coral-${uid}`;

  const d =
    w > 0 && h > 0
      ? wobblyRoundedRectPath(w, h, 16, { inset: 2, seed, amplitude: 1.5 })
      : '';

  return (
    <motion.div
      ref={ref}
      layout={reduceMotion ? false : 'position'}
      transition={{
        layout: {
          duration: DURATION,
          ease: EASE,
          delay: open && !reduceMotion ? OPEN_DELAY : 0,
        },
      }}
      className="relative flex min-w-0 cursor-pointer flex-col p-6 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      onClick={onSelect}
      tabIndex={0}
      role="button"
      aria-pressed={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.();
        }
      }}
    >
      <svg
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-[filter] duration-[250ms]',
          open ? 'drop-shadow-md delay-100' : 'drop-shadow-sm delay-0',
        )}
        viewBox={`0 0 ${Math.max(w, 1)} ${Math.max(h, 1)}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={greyId} x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0"
              stopColor="color-mix(in oklch, var(--border) 45%, var(--card))"
            />
            <stop offset="1" stopColor="var(--border)" />
          </linearGradient>
          <linearGradient id={coralId} x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0"
              stopColor="color-mix(in oklch, var(--primary) 50%, var(--card))"
            />
            <stop offset="1" stopColor="var(--primary)" />
          </linearGradient>
        </defs>
        {d ? (
          <>
            <path d={d} fill="var(--card)" />
            <path
              d={d}
              fill="none"
              stroke={`url(#${greyId})`}
              strokeWidth={4}
              strokeLinejoin="round"
            />
            <path
              d={d}
              fill="none"
              stroke={`url(#${coralId})`}
              strokeWidth={4}
              strokeLinejoin="round"
              className={cn(
                'transition-opacity duration-[250ms]',
                open ? 'opacity-100 delay-100' : 'opacity-0 delay-0',
              )}
            />
          </>
        ) : null}
      </svg>

      <div className="relative flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="break-words hyphens-auto font-bold text-card-foreground text-lg leading-tight">
            {title}
          </p>
          <AnimatePresence initial={false}>
            {open && subtitle ? (
              reduceMotion ? (
                <p className="text-muted-foreground text-sm">{subtitle}</p>
              ) : (
                <motion.div
                  className="overflow-hidden"
                  initial={{ opacity: 0, height: 0, filter: 'blur(4px)' }}
                  animate={{
                    opacity: 1,
                    height: 'auto',
                    filter: 'blur(0px)',
                    transition: {
                      duration: DURATION,
                      ease: EASE,
                      delay: OPEN_DELAY,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    height: 0,
                    filter: 'blur(4px)',
                    transition: { duration: DURATION, ease: EASE },
                  }}
                >
                  <p className="text-muted-foreground text-sm">{subtitle}</p>
                </motion.div>
              )
            ) : null}
          </AnimatePresence>
        </div>
        <Icon className="size-6 shrink-0 text-primary-text" aria-hidden />
      </div>
    </motion.div>
  );
}
