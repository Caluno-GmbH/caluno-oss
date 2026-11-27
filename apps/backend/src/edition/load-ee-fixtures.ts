import type { Database } from '../database/database.module';
import type { DemoOrganizationHandles } from '../database/demo-organization';
import type { FixtureUser } from '../database/fixture-helpers';
import { hasEeEdition } from './edition';

/**
 * Seed hooks contributed by the EE tree. The core seed/fixture scripts call
 * these when present; OSS trees get `undefined` and skip them.
 */
export interface EeFixtures {
  /** Reference data every EE environment needs (e.g. reimbursement types). */
  seedReferenceData(db: Database): Promise<void>;
  seedDemoAccounting(
    db: Database,
    input: {
      org: DemoOrganizationHandles;
      coordinatorId: string;
      memberEmail: (index: number) => string;
    },
  ): Promise<void>;
  seedTestingOverviewAccounting(
    db: Database,
    args: {
      organizationId: string;
      rootUnitId: string;
      adminId: string;
      volunteers: FixtureUser[];
    },
  ): Promise<void>;
  finalizeTestingAccounting(
    db: Database,
    organizationId: string,
  ): Promise<void>;
}

export function loadEeFixtures(): EeFixtures | undefined {
  if (!hasEeEdition()) {
    return undefined;
  }

  // Dynamic require so TypeScript/OSS builds do not hard-depend on ee/.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../ee/ee-fixtures') as { eeFixtures: EeFixtures };
  return mod.eeFixtures;
}
