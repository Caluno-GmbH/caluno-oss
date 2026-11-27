import { hasEeEdition } from './edition';

/**
 * Drizzle relations for the database client: core relations in OSS trees,
 * core + EE relations when `src/ee` is present.
 *
 * Returns `undefined` for OSS so callers fall back to core relations.
 */
export function loadEeRelations(): Record<string, unknown> | undefined {
  if (!hasEeEdition()) {
    return undefined;
  }

  // Dynamic require so TypeScript/OSS builds do not hard-depend on ee/.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../ee/ee-relations') as {
    eeRelations: Record<string, unknown>;
  };
  return mod.eeRelations;
}
