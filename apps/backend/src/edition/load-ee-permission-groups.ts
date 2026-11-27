import type { PermissionGroupDefinition } from '../auth/constants/permission-groups';
import { hasEeEdition } from './edition';

/** Extra permission groups from the EE tree; empty in OSS trees. */
export function loadEePermissionGroups(): readonly PermissionGroupDefinition[] {
  if (!hasEeEdition()) {
    return [];
  }

  // Dynamic require so TypeScript/OSS builds do not hard-depend on ee/.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../ee/permission-groups') as {
    EE_PERMISSION_GROUPS: readonly PermissionGroupDefinition[];
  };
  return mod.EE_PERMISSION_GROUPS;
}
