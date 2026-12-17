import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { DataError } from '@repo/data';

let authenticated = false;
let findById: () => Promise<unknown> = async () => {
  throw new DataError('Shift not found', { code: 'NOT_FOUND' });
};

const redirectMock = mock((_args: { href: string; locale: string }) => {
  throw new Error('NEXT_REDIRECT');
});

mock.module('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith('NEXT_')) {
      throw error;
    }
  },
}));

mock.module('@/i18n/navigation', () => ({
  redirect: redirectMock,
}));

mock.module('@/i18n/routing', () => ({
  resolveLocale: (locale: string) => locale,
}));

mock.module('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}));

mock.module('@/lib/auth-server', () => ({
  isAuthenticated: async () => authenticated,
}));

mock.module('@/lib/data-client', () => ({
  getDataClient: async () => ({
    shift: {
      findById: () => findById(),
      findPublicInstance: async () => undefined,
    },
  }),
}));

mock.module('@/components/detail-hero', () => ({
  DetailHero: () => null,
}));

mock.module('@/domain/shift/components/shift-detail-content', () => ({
  ShiftDetailContent: () => null,
}));

mock.module('@/domain/shift/components/shift-page-header', () => ({
  ShiftPageHeader: () => null,
}));

const { default: ShiftPage, generateMetadata } = await import('./page');

const renderShiftPage = (
  shiftId: string,
  search: Record<string, string | string[] | undefined> = {},
) =>
  ShiftPage({
    params: Promise.resolve({ locale: 'en', shiftId }),
    searchParams: Promise.resolve(search),
  });

describe('ShiftPage not-found policy', () => {
  beforeEach(() => {
    authenticated = false;
    findById = async () => {
      throw new DataError('Shift not found', { code: 'NOT_FOUND' });
    };
    redirectMock.mockClear();
  });

  it('redirects a logged-out visitor to login with the original search params', async () => {
    await expect(
      renderShiftPage('shift-redirect', {
        instanceId: ['instance-1', 'instance-2'],
        autoJoin: 'true',
      }),
    ).rejects.toThrow('NEXT_REDIRECT');

    expect(redirectMock).toHaveBeenCalledWith({
      href: '/login?redirectTo=%2Fshifts%2Fshift-redirect%3FinstanceId%3Dinstance-1%26instanceId%3Dinstance-2%26autoJoin%3Dtrue',
      locale: 'en',
    });
  });

  it('renders notFound for a logged-in visitor when the shift is not visible', async () => {
    authenticated = true;

    await expect(renderShiftPage('shift-not-found')).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('does not 404 from metadata; the page owns the not-found decision', async () => {
    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: 'en', shiftId: 'shift-metadata' }),
        searchParams: Promise.resolve({}),
      }),
    ).resolves.toEqual({ title: 'Shift — Caluno' });
  });
});
