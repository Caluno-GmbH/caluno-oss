export type AccountStepError =
  'email-taken' | 'weak-password' | 'signup-failed';

const ACCOUNT_STEP_ERRORS: readonly AccountStepError[] = [
  'email-taken',
  'weak-password',
  'signup-failed',
];

export function parseAccountStepError(
  value: string | undefined,
): AccountStepError | null {
  return ACCOUNT_STEP_ERRORS.find((error) => error === value) ?? null;
}
