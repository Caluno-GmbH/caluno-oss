'use client';

import { ActionBar } from '@/domain/shift/components/action-bar';
import { type ShiftListQuery, shiftsListPath } from '@/domain/shift/routes';
import { useRouter } from '@/i18n/navigation';

type ShiftViewActionBarProps = {
  id: string;
  organizationUnitId: string;
  returnQuery: ShiftListQuery;
};

export function ShiftViewActionBar({
  id,
  organizationUnitId,
  returnQuery,
}: ShiftViewActionBarProps) {
  const router = useRouter();

  return (
    <ActionBar
      id={id}
      organizationUnitId={organizationUnitId}
      onDeleteSuccess={() =>
        router.push(shiftsListPath(organizationUnitId, returnQuery))
      }
    />
  );
}
