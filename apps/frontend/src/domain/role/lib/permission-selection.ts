import { PermissionKey } from '@repo/data';

export interface SelectablePermission {
  id: string;
  key: string;
}

const VIEW_FOR_EDIT: Partial<Record<string, PermissionKey>> = {
  [PermissionKey.OrgEdit]: PermissionKey.OrgView,
  [PermissionKey.VolunteerEdit]: PermissionKey.VolunteerView,
  [PermissionKey.ShiftEdit]: PermissionKey.ShiftView,
  [PermissionKey.RequirementProfileEdit]: PermissionKey.RequirementProfileView,
};

/**
 * Toggles one permission. Edit implies view: turning edit on also turns its
 * view on, and turning view off also turns its edit off.
 */
export function togglePermission(
  selectedIds: string[],
  id: string,
  permissions: SelectablePermission[],
): string[] {
  const key = permissions.find((p) => p.id === id)?.key;
  const idOf = (k: string | undefined) =>
    k ? permissions.find((p) => p.key === k)?.id : undefined;

  if (selectedIds.includes(id)) {
    const editKey = Object.keys(VIEW_FOR_EDIT).find(
      (edit) => VIEW_FOR_EDIT[edit] === key,
    );
    const editId = idOf(editKey);
    return selectedIds.filter((sid) => sid !== id && sid !== editId);
  }

  const viewId = idOf(key ? VIEW_FOR_EDIT[key] : undefined);
  const next = [...selectedIds];
  if (viewId && !next.includes(viewId)) next.push(viewId);
  next.push(id);
  return next;
}
