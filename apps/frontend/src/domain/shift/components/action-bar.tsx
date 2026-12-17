'use client';

import { Button } from '@repo/ui';
import { Copy, Loader2, Trash } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { DeleteAlertDialog } from '@/components/delete-alert-dialog';
import { Link } from '@/i18n/navigation';
import { deleteShift } from '../actions';
import { shiftDuplicatePath } from '../routes';

type ActionBarProps = {
  id: string;
  organizationUnitId: string;
  onDeleteSuccess: () => void;
};

/** Duplicate and delete buttons of the shift detail page header. */
export const ActionBar = ({
  id,
  organizationUnitId,
  onDeleteSuccess,
}: ActionBarProps) => {
  const [isDeleting, startDeleteTransition] = useTransition();
  const t = useTranslations('Shift');

  const handleDelete = () => {
    startDeleteTransition(async () => {
      const result = await deleteShift({ id, organizationUnitId });
      if (result?.serverError) {
        toast.error(t('action.deleteError', { error: result.serverError }));
      } else {
        toast.success(t('action.deleteSuccess'));
        onDeleteSuccess();
      }
    });
  };

  return (
    <>
      <Link
        href={shiftDuplicatePath(organizationUnitId, id, {
          redirectToDetail: true,
        })}
      >
        <Button
          size="icon-sm"
          variant="outline"
          tooltip={t('action.duplicateAria')}
        >
          <Copy />
        </Button>
      </Link>

      <DeleteAlertDialog
        title={t('action.deleteTitle')}
        description={t('action.deleteDescription')}
        onDelete={handleDelete}
        trigger={
          <Button
            size="icon-sm"
            variant="destructive"
            tooltip={t('action.deleteTitle')}
            disabled={isDeleting}
          >
            {isDeleting ? <Loader2 className="animate-spin" /> : <Trash />}
          </Button>
        }
      />
    </>
  );
};
