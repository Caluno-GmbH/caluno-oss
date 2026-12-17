export type OnboardingStep = 1 | 2 | 3 | 4;

export type StepState = 'complete' | 'active' | 'upcoming';

export const ONBOARDING_STEPS: { step: OnboardingStep; labelKey: string }[] = [
  { step: 1, labelKey: 'organisation' },
  { step: 2, labelKey: 'assignment' },
  { step: 3, labelKey: 'account' },
  { step: 4, labelKey: 'trial' },
];

export function deriveStepState(
  current: OnboardingStep,
  step: OnboardingStep,
): StepState {
  if (step < current) return 'complete';
  if (step === current) return 'active';
  return 'upcoming';
}
