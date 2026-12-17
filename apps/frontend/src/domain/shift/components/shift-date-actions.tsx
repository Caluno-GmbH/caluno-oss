'use client';

import { ActionsCell, Button } from '@repo/ui';
import { parseISO } from 'date-fns';
import { Copy, Edit, Trash } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAppNow } from '@/lib/formatting/use-app-now';
import { shiftDuplicatePath, shiftInstanceEditPath } from '../routes';
import { DeleteShiftInstanceDialog } from './delete-shift-instance-dialog';

interface ShiftDateActionsProps {
  orgUId: string;
  shiftId: string;
  instanceId: string;
  isRecurring: boolean;
  startsAt: string;
  endsAt: string;
}

/**
 * Row actions in the date list. They act on this one date; the whole series
 * is edited, copied or deleted from its own page.
 */
export function ShiftDateActions({
  orgUId,
  shiftId,
  instanceId,
  isRecurring,
  startsAt,
  endsAt,
}: ShiftDateActionsProps) {
  const t = useTranslations('Shift');
  const now = useAppNow();
  const isPast = parseISO(endsAt) < now;

  return (
    <ActionsCell className="flex-nowrap">
      <Link href={shiftInstanceEditPath(orgUId, shiftId, instanceId)}>
        <Button size="icon-sm" variant="outline" tooltip={t('action.editAria')}>
          <Edit />
        </Button>
      </Link>
      <Link href={shiftDuplicatePath(orgUId, shiftId, { instanceId })}>
        <Button
          size="icon-sm"
          variant="outline"
          tooltip={t('action.duplicateAria')}
        >
          <Copy />
        </Button>
      </Link>
      <DeleteShiftInstanceDialog
        orgUId={orgUId}
        instanceId={instanceId}
        isRecurring={isRecurring}
        instanceDate={parseISO(startsAt)}
        disableDelete={isPast}
        stayOnPage
        trigger={
          <Button
            size="icon-sm"
            variant="outline"
            tooltip={t('action.deleteTitle')}
            disabled={isPast}
          >
            <Trash />
          </Button>
        }
      />
    </ActionsCell>
  );
}
