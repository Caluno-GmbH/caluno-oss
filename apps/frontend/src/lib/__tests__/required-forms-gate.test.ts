import { describe, expect, it, mock } from 'bun:test';
import {
  loadOutstandingFormsFailOpen,
  resolveRequiredFormsNext,
} from '../required-forms-gate';

describe('resolveRequiredFormsNext', () => {
  it('keeps safe in-app paths without the locale prefix', () => {
    expect(resolveRequiredFormsNext('/my-shifts')).toBe('/my-shifts');
    expect(resolveRequiredFormsNext('/de/profile')).toBe('/profile');
  });

  it('falls back to / for open-redirect and non-path values', () => {
    for (const value of [
      '//evil.example',
      'https://evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      'my-shifts',
      '',
      undefined,
      ['/a', '/b'],
    ]) {
      expect(resolveRequiredFormsNext(value)).toBe('/');
    }
  });
});

describe('loadOutstandingFormsFailOpen', () => {
  const noop = () => {};

  it('returns the loaded forms', async () => {
    const result = await loadOutstandingFormsFailOpen(async () => [1, 2], {
      rethrow: noop,
      onError: noop,
    });
    expect(result).toEqual([1, 2]);
  });

  it('fails open and reports the error', async () => {
    const onError = mock(noop);
    const error = new Error('backend down');
    const result = await loadOutstandingFormsFailOpen(
      async () => {
        throw error;
      },
      { rethrow: noop, onError },
    );
    expect(result).toBeNull();
    expect(onError).toHaveBeenCalledWith(error);
  });

  it('rethrows Next control-flow errors instead of swallowing them', async () => {
    const redirectError = new Error('NEXT_REDIRECT');
    const onError = mock(noop);
    await expect(
      loadOutstandingFormsFailOpen(
        async () => {
          throw redirectError;
        },
        {
          rethrow: (error) => {
            throw error;
          },
          onError,
        },
      ),
    ).rejects.toBe(redirectError);
    expect(onError).not.toHaveBeenCalled();
  });
});
