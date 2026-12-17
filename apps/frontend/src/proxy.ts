import type { Locale } from '@repo/data';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n/routing';
import { USER_LOCALE_COOKIE } from '@/lib/locale-constants';
import { isSupportedLocale, stripLocalePrefix } from '@/lib/locale-path';
import { hasSessionCookie } from '@/lib/session-cookie';

type Middleware = (request: NextRequest) => NextResponse;

const intlMiddleware = createMiddleware(routing);

/**
 * Pure locale-preference decision. Returns a 307 redirect to the
 * `caluno.locale` preference when it is supported and differs from the URL
 * locale, otherwise `null` (let the next middleware handle the request).
 *
 * Kept free of next-intl so it can be unit-tested in isolation.
 */
export function localePreferenceRedirect(
  request: NextRequest,
): NextResponse | null {
  // Only authenticated users have an explicit stored preference. Logged-out
  // visitors fall through to next-intl (URL-authoritative + Accept-Language
  // detection) so they can still switch locale via the URL.
  if (!hasSessionCookie(request)) {
    return null;
  }

  const cookieLocale = request.cookies.get(USER_LOCALE_COOKIE)?.value;

  if (!cookieLocale || !isSupportedLocale(cookieLocale)) {
    return null;
  }

  const currentLocale =
    getLocaleFromPathname(request.nextUrl.pathname) ?? routing.defaultLocale;

  if (currentLocale === cookieLocale) {
    return null;
  }

  return redirectToLocale(request, cookieLocale);
}

/**
 * Compose a locale-preference redirect in front of another middleware. The
 * preference wins; anything it does not handle falls through to `next`.
 */
export function withLocalePreference(next: Middleware): Middleware {
  return (request) => localePreferenceRedirect(request) ?? next(request);
}

/**
 * Query params that must never travel in a URL. A login/signup/reset form
 * submitted before hydration (or by a password manager calling
 * `form.submit()`) falls back to the browser's default GET and serialises its
 * fields into the query string. Strip them before anything else so the URL is
 * also cleaned from history/referrers and locale/auth redirects cannot echo it.
 */
const CREDENTIAL_PARAMS = [
  'password',
  'newPassword',
  'confirmPassword',
  'currentPassword',
  'otp',
] as const;

/** Auth pages where an `email` query param is never legitimate. */
const AUTH_PATHS_WITHOUT_EMAIL_PARAM = new Set([
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
]);

/**
 * Redirects to the same URL without leaked credentials. Pure enough to be
 * unit-tested; returns `null` when the URL is clean.
 */
export function credentialParamRedirect(
  request: NextRequest,
): NextResponse | null {
  const params = new URLSearchParams(request.nextUrl.searchParams);
  let stripped = false;

  for (const name of CREDENTIAL_PARAMS) {
    if (params.has(name)) {
      params.delete(name);
      stripped = true;
    }
  }

  if (
    AUTH_PATHS_WITHOUT_EMAIL_PARAM.has(
      stripLocalePrefix(request.nextUrl.pathname),
    ) &&
    params.has('email')
  ) {
    params.delete('email');
    stripped = true;
  }

  if (!stripped) {
    return null;
  }

  const url = request.nextUrl.clone();
  url.search = params.toString();

  return NextResponse.redirect(url, 307);
}

export function withCredentialStrip(next: Middleware): Middleware {
  return (request) => credentialParamRedirect(request) ?? next(request);
}

export function withPathnameHeader(next: Middleware): Middleware {
  return (request) => {
    request.headers.set('x-pathname', request.nextUrl.pathname);
    return next(request);
  };
}

// The intl fallback is load-bearing: it prefixes bare paths (localePrefix
// 'always') and runs Accept-Language detection for visitors without a
// preference cookie.
export const proxy = withPathnameHeader(
  withCredentialStrip(withLocalePreference(intlMiddleware)),
);

function redirectToLocale(request: NextRequest, cookieLocale: Locale) {
  const pathWithoutLocale = stripLocalePrefix(request.nextUrl.pathname);
  const targetPathname =
    pathWithoutLocale === '/'
      ? `/${cookieLocale}`
      : `/${cookieLocale}${pathWithoutLocale}`;

  const url = request.nextUrl.clone();
  url.pathname = targetPathname;

  return NextResponse.redirect(url, 307);
}

function getLocaleFromPathname(pathname: string): Locale | undefined {
  const firstSegment = pathname.split('/')[1];
  return firstSegment && isSupportedLocale(firstSegment)
    ? firstSegment
    : undefined;
}

export const config = {
  // The `sentry-tunnel` exclusion is prefix-based: only the tunnel route
  // handler (`app/sentry-tunnel`) may use that prefix, or a page would
  // silently bypass this middleware.
  matcher: ['/((?!api|_next|_vercel|sentry-tunnel|.*\\..*).*)'],
};
