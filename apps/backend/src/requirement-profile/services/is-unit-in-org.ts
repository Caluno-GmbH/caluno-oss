import type { Database } from '../../database/database.module';
import { ForbiddenGraphQLError } from '../../graphql/errors';

export async function unitBelongsToOrg(
  db: Database,
  organizationUnitId: string,
  organizationId: string,
): Promise<boolean> {
  if (!organizationUnitId || !organizationId) {
    return false;
  }

  const organizationUnit = await db.query.organizationUnits.findFirst({
    where: { id: organizationUnitId, organizationId },
    columns: { id: true },
  });

  return organizationUnit !== undefined;
}

export async function isUnitInOrg(
  db: Database,
  organizationUnitId: string,
  organizationId: string,
): Promise<void> {
  if (!(await unitBelongsToOrg(db, organizationUnitId, organizationId))) {
    throw new ForbiddenGraphQLError(
      'You can only perform this action if you are a member of an organization unit within this organization.',
    );
  }
}
