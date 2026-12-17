'use client';

import type { GetPermissionGroupsQuery } from '@repo/data';
import { Card, Label, Separator, Switch } from '@repo/ui';
import { togglePermission } from '../lib/permission-selection';
import {
  PermissionDescription,
  PermissionGroupTitle,
  PermissionLabel,
} from './permission-text';

type PermissionGroup = GetPermissionGroupsQuery['permissionGroups'][number];

interface PermissionPickerProps {
  groups?: PermissionGroup[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

export function PermissionPicker({
  groups = [],
  selectedIds,
  onChange,
  disabled = false,
}: PermissionPickerProps) {
  const permissions = groups.flatMap((group) =>
    group.items.map((item) => item.permission),
  );
  const toggle = (id: string) =>
    onChange(togglePermission(selectedIds, id, permissions));

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <Card key={group.key} className="gap-4.5 p-4">
          <h3 className="text-lg font-semibold">
            <PermissionGroupTitle groupKey={group.key} />
          </h3>
          <Separator />
          <div
            className={`grid gap-x-6 gap-y-3 ${
              group.items.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {group.items.map((item) => {
              const switchId = `permission-${item.permission.id}`;
              return (
                <div key={item.permission.id}>
                  <div className="flex items-center gap-3">
                    <Switch
                      id={switchId}
                      size="sm"
                      checked={selectedIds.includes(item.permission.id)}
                      onCheckedChange={() => toggle(item.permission.id)}
                      disabled={disabled}
                    />
                    <Label
                      htmlFor={switchId}
                      className="cursor-pointer text-base font-bold"
                    >
                      <PermissionLabel permissionKey={item.permission.key} />
                    </Label>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <PermissionDescription
                      permissionKey={item.permission.key}
                    />
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}
