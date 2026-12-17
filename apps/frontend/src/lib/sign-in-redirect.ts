import { resolveNextPath } from './terms-next-path';

export type RedirectSearchParams = {
  [key: string]: string | string[] | undefined;
};

/** Serializes search params for a redirect target, preserving repeated keys. */
export function buildSearchString(search: RedirectSearchParams): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') {
      params.append(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
    }
  }
  return params.toString();
}

/** Appends the current search params to a path, preserving repeated keys. */
export function buildRedirectTarget(
  pathname: string,
  search: RedirectSearchParams,
): string {
  const query = buildSearchString(search);
  return query ? `${pathname}?${query}` : pathname;
}

export function buildSignInHref(
  requestPath: string | null | undefined,
): string {
  const next = resolveNextPath(requestPath);

  return next === '/'
    ? '/login'
    : `/login?redirectTo=${encodeURIComponent(next)}`;
}
