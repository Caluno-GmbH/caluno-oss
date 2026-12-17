import { describe, expect, it } from 'bun:test';
import { deriveStepState, ONBOARDING_STEPS } from './steps';

describe('deriveStepState', () => {
  it('marks earlier steps complete', () => {
    expect(deriveStepState(2, 1)).toBe('complete');
  });

  it('marks the current step active', () => {
    expect(deriveStepState(2, 2)).toBe('active');
  });

  it('marks later steps upcoming', () => {
    expect(deriveStepState(1, 2)).toBe('upcoming');
  });

  it('shows account as step 3 label key', () => {
    expect(ONBOARDING_STEPS[2]).toEqual({ step: 3, labelKey: 'account' });
  });
  it('shows trial as step 4 label key', () => {
    expect(ONBOARDING_STEPS[3]).toEqual({ step: 4, labelKey: 'trial' });
  });
  it('step 3 is active when current is 3', () => {
    expect(deriveStepState(3, 3)).toBe('active');
  });
  it('step 4 is upcoming when current is 3', () => {
    expect(deriveStepState(3, 4)).toBe('upcoming');
  });
});
