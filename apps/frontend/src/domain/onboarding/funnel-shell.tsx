'use client';

import { Logo } from '@repo/ui/logo';
import type { ReactNode } from 'react';
import { StepIndicator } from './step-indicator';
import type { OnboardingStep } from './steps';

interface FunnelShellProps {
  step: OnboardingStep;
  rightPanel: ReactNode;
  children: ReactNode;
  topAction?: ReactNode;
}

export function FunnelShell({
  step,
  rightPanel,
  children,
  topAction,
}: FunnelShellProps) {
  return (
    <div className="flex min-h-screen bg-accent p-6 md:h-screen md:min-h-0">
      <div className="grid flex-1 gap-2 md:min-h-0 md:grid-cols-2">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-card pl-6 md:pl-10">
          <div className="mx-auto flex w-full min-h-0 max-w-[720px] flex-1 flex-col pt-10 md:pt-14">
            <div className="shrink-0 flex items-center justify-between pb-8 pr-6 md:pr-10">
              <Logo width={150} />
              {topAction}
            </div>
            <div className="shrink-0 pb-6">
              <StepIndicator step={step} />
            </div>
            {children}
          </div>
        </div>
        <div className="flex min-h-0 flex-col overflow-y-auto px-4 py-8 md:px-8 md:py-10">
          <div className="flex-1 w-full min-h-0">{rightPanel}</div>
        </div>
      </div>
    </div>
  );
}
