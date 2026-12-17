import { resolveNextPath } from './terms-next-path';

export function resolveRequiredFormsNext(value: unknown): string {
  if (typeof value !== 'string' || value.includes('\\')) return '/';
  return resolveNextPath(value);
}

/**
 * Fails open so a backend incident cannot lock volunteers out, but Next.js
 * control-flow errors (redirect, dynamic bailout) must still propagate.
 */
export async function loadOutstandingFormsFailOpen<T>(
  load: () => Promise<T>,
  {
    rethrow,
    onError,
  }: { rethrow: (error: unknown) => void; onError: (error: unknown) => void },
): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    rethrow(error);
    onError(error);
    return null;
  }
}
