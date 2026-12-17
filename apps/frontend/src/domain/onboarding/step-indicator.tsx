'use client';

import { cn } from '@repo/ui';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  deriveStepState,
  ONBOARDING_STEPS,
  type OnboardingStep,
} from './steps';

export function StepIndicator({ step }: { step: OnboardingStep }) {
  const t = useTranslations('Onboarding.steps');
  const lastIndex = ONBOARDING_STEPS.length - 1;

  return (
    <div className="flex w-full flex-wrap items-center gap-y-2">
      {ONBOARDING_STEPS.map(({ step: s, labelKey }, index) => {
        const state = deriveStepState(step, s);
        return (
          <div key={s} className="flex items-center">
            <div className="flex shrink-0 items-center gap-2">
              <div
                className={cn(
                  'flex size-5 items-center justify-center rounded-full border-2',
                  state === 'upcoming'
                    ? 'border-border bg-card text-muted-foreground'
                    : 'border-primary bg-primary text-primary-foreground',
                )}
              >
                {state === 'complete' ? (
                  <Check className="size-3" aria-hidden />
                ) : (
                  <span className="text-xs font-bold">{s}</span>
                )}
              </div>
              <span
                className={cn(
                  'text-xs whitespace-nowrap',
                  state === 'active'
                    ? 'font-semibold text-foreground'
                    : state === 'complete'
                      ? 'font-normal text-foreground'
                      : 'font-normal text-muted-foreground',
                )}
              >
                {t(labelKey)}
              </span>
            </div>
            {index < lastIndex && (
              <div className="mx-2 h-0.5 min-w-2 max-w-6 flex-1 rounded-sm bg-border" />
            )}
          </div>
        );
      })}
    </div>
  );
}
