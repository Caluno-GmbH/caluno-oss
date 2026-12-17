import { describe, expect, it } from 'bun:test';
import { parseAccountStepError } from './account-step-error';

describe('parseAccountStepError', () => {
  it('accepts known error codes', () => {
    expect(parseAccountStepError('email-taken')).toBe('email-taken');
    expect(parseAccountStepError('weak-password')).toBe('weak-password');
    expect(parseAccountStepError('signup-failed')).toBe('signup-failed');
  });
  it('ignores unknown or missing values', () => {
    expect(parseAccountStepError('something-else')).toBeNull();
    expect(parseAccountStepError(undefined)).toBeNull();
  });
});
