import { describe, expect, it } from 'bun:test';
import {
  createLoginSchema,
  createSignupSchema,
} from './onboarding-account-form';

const signupSchema = createSignupSchema((key) => key);
const loginSchema = createLoginSchema((key) => key);

const valid = {
  firstname: 'A',
  lastname: 'B',
  email: 'a@b.com',
  password: 'pass1234',
};

function signupIssues(overrides: Partial<typeof valid>) {
  const result = signupSchema.safeParse({ ...valid, ...overrides });
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe('signup schema', () => {
  it('accepts valid data without a consent field', () => {
    const result = signupSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect('consent' in result.data).toBe(false);
  });
  it('rejects empty or whitespace-only names, like the backend', () => {
    expect(signupIssues({ firstname: '' })).toEqual(['errorRequired']);
    expect(signupIssues({ lastname: '   ' })).toEqual(['errorRequired']);
  });
  it('trims names and email', () => {
    const result = signupSchema.parse({
      ...valid,
      firstname: ' Ada ',
      email: ' ada@example.com ',
    });
    expect(result.firstname).toBe('Ada');
    expect(result.email).toBe('ada@example.com');
  });
  it('rejects passwords outside 8 to 128 characters', () => {
    expect(signupIssues({ password: 'short' })).toEqual(['errorPasswordMin']);
    expect(signupIssues({ password: 'a'.repeat(129) })).toEqual([
      'errorPasswordMax',
    ]);
    expect(signupIssues({ password: 'a'.repeat(128) })).toEqual([]);
  });
});

describe('login schema', () => {
  it('accepts email and a non-empty password', () => {
    expect(
      loginSchema.safeParse({ email: 'a@b.de', password: 'any' }).success,
    ).toBe(true);
  });
  it('rejects an empty password', () => {
    expect(
      loginSchema.safeParse({ email: 'a@b.de', password: '' }).success,
    ).toBe(false);
  });
});
