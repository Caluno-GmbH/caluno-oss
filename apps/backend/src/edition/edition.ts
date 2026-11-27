import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * True when the EE tree (`src/ee`) is present and not disabled via
 * `CALUNO_EDITION=oss`. Presence-based; never import `src/ee` statically
 * from core code.
 */
export function hasEeEdition(): boolean {
  if (process.env.CALUNO_EDITION === 'oss') {
    return false;
  }
  const base = join(__dirname, '..', 'ee');
  return ['ee.module.ts', 'ee.module.js'].some((file) =>
    existsSync(join(base, file)),
  );
}
