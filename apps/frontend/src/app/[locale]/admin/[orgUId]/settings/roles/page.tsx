import { PermissionKey } from '@repo/data';
import { Alert, AlertDescription, AlertTitle, Button } from '@repo/ui';
import { Lock, PlusIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { AdminPageHeader } from '@/components/admin-page-header';
import { RolesTable } from '@/domain/role/components/roles-table';
import { canManageRoles } from '@/domain/role/lib/role-access';
import { Link } from '@/i18n/navigation';
import { getDataClient } from '@/lib/data-client';
import { requireOrgAccess } from '@/lib/org-context-server';
import { checkPermission, requirePermission } from '@/lib/permissions-server';
import { resolveRootOrgIdentity } from '@/lib/resolve-root-org-identity';

interface RolesPageProps {
  params: Promise<{ orgUId: string; locale: string }>;
}

export default async function RolesPage({ params }: RolesPageProps) {
  const { orgUId, locale } = await params;
  const { org } = await requireOrgAccess(orgUId);
  await requirePermission(orgUId, PermissionKey.OrgView);
  const [hasRoleManage] = await checkPermission(
    orgUId,
    PermissionKey.RoleManage,
  );
  // Roles are org-wide; the backend only accepts role mutations from the top unit.
  const canEdit = canManageRoles({
    isRoot: org.isRoot,
    hasRoleManage,
  });
  const data = await getDataClient({ orgUId });
  const t = await getTranslations({ locale, namespace: 'Role' });

  const [roles, root] = await Promise.all([
    data.role.findAll(),
    resolveRootOrgIdentity(orgUId),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('page.title')}
        subtitle={t('page.subtitle', { orgName: root.name })}
        actions={
          canEdit ? (
            <Button asChild>
              <Link href={`/admin/${orgUId}/settings/roles/new`}>
                <PlusIcon />
                {t('page.createButton')}
              </Link>
            </Button>
          ) : null
        }
      />

      {!canEdit && (
        <Alert>
          <Lock />
          <AlertTitle>{t('page.readOnlyTitle')}</AlertTitle>
          <AlertDescription>{t('page.readOnlyDescription')}</AlertDescription>
        </Alert>
      )}

      {roles.length > 0 ? (
        <RolesTable roles={roles} />
      ) : (
        <div className="text-muted-foreground">{t('page.empty')}</div>
      )}
    </div>
  );
}
