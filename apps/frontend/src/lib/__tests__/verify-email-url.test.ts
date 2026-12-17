import { describe, expect, it } from 'bun:test';
import { getVerifyEmailPath } from '../verify-email-url';

describe('getVerifyEmailPath', () => {
  it('defaults to /verify-email', () => {
    expect(getVerifyEmailPath({ email: 'a@b.de' })).toBe(
      '/verify-email?email=a%40b.de',
    );
  });
  it('uses a custom basePath', () => {
    expect(
      getVerifyEmailPath({
        email: 'a@b.de',
        basePath: '/onboarding/verify-email',
      }),
    ).toBe('/onboarding/verify-email?email=a%40b.de');
  });
  it('keeps the basePath with no params', () => {
    expect(getVerifyEmailPath({ basePath: '/onboarding/verify-email' })).toBe(
      '/onboarding/verify-email',
    );
  });
});
