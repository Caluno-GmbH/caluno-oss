import type { Type } from '@nestjs/common';
import { hasEeEdition } from './edition';

/**
 * Load EE Nest modules when `src/ee` exists (private / hosted builds).
 * OSS trees without `ee/` get an empty list — core app still boots.
 */
export function loadEeModules(): Type<unknown>[] {
  if (!hasEeEdition()) {
    return [];
  }

  // Dynamic require so TypeScript/OSS builds do not hard-depend on ee/.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../ee/ee.module') as { EeModule: Type<unknown> };
  return [mod.EeModule];
}
