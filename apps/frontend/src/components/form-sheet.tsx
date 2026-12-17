'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  cn,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  useIsMobile,
} from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { wait } from '@/lib/wait';
import { shouldConfirmClose } from './form-sheet-close';

type Props = React.PropsWithChildren & {
  title: string;
  description?: string;
  formError?: string;
  onSubmit: () => void;
  open?: boolean;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  submitDisabled?: boolean;
  /** Stretch body to fill space between header and footer (for flex-growing content like transfer lists). */
  fillContent?: boolean;
  /** Unsaved input: closing without saving asks first. */
  dirty?: boolean;
  wide?: boolean;
};

export const useFormSheet = (openedByNavigation = true) => {
  const router = useRouter();
  const pathname = usePathname();
  const sheetPath = useRef(pathname);
  const [open, setOpenState] = useState(true);

  // HACK: If you close the sheet, soft-navigate away and then soft-navigate back you will arrive at the correct url
  // but the sheet will still be closed from previously closing it. This forces it open again, on returning.
  useEffect(() => {
    if (pathname === sheetPath.current) {
      setOpenState(true);
    }
  }, [pathname]);

  const setOpen = async (opening: boolean, onClose?: () => void) => {
    setOpenState(opening);

    if (!opening) {
      // wait a moment to allow the sheet animation to slide closed, before going back.
      await wait(500);

      if (onClose) {
        onClose();
        return;
      }

      if (openedByNavigation) {
        router.back();
        return;
      }
    }
  };

  return { open, setOpen };
};

export const FormSheet = ({
  title,
  description,
  formError,
  onSubmit,
  open = true,
  onOpenChange,
  pending = false,
  submitDisabled = false,
  fillContent = false,
  dirty = false,
  wide = false,
  children,
}: Props) => {
  const isMobile = useIsMobile();
  const t = useTranslations('Common');
  const [confirmClose, setConfirmClose] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (shouldConfirmClose({ nextOpen, dirty, pending })) {
      setConfirmClose(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={cn(
          'flex w-full flex-col gap-0 overflow-hidden',
          wide ? 'md:max-w-4xl' : 'md:max-w-xl',
          isMobile
            ? 'top-6 rounded-t-2xl pb-[env(safe-area-inset-bottom)]'
            : 'h-full',
        )}
      >
        <form
          onSubmit={onSubmit}
          method="post"
          className="flex h-full min-h-0 flex-col"
        >
          <SheetHeader className="shrink-0 px-6 pt-6">
            <SheetTitle className="text-2xl font-bold">{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>

          <div
            className={cn(
              'px-6 pb-6 pt-5',
              fillContent
                ? 'flex min-h-0 flex-1 flex-col overflow-y-auto mask-linear-gradient(to_bottom,transparent_0,black_2rem,black_calc(100%-2rem),transparent_100%)]'
                : 'space-y-6 overflow-y-auto mask-linear-gradient(to_bottom,transparent_0,black_2rem,black_calc(100%-2rem),transparent_100%)]',
            )}
          >
            {formError && (
              <div className="shrink-0 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
                {formError}
              </div>
            )}

            {children}
          </div>

          <SheetFooter className="flex shrink-0 flex-row">
            <SheetClose asChild>
              <Button variant="secondary" className="flex-1" disabled={pending}>
                {t('cancel')}
              </Button>
            </SheetClose>

            <Button
              type="submit"
              className="flex-1"
              disabled={pending || submitDisabled}
            >
              {pending ? t('saving') : isMobile ? t('save') : t('saveChanges')}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('unsavedChangesTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('unsavedChangesDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('unsavedChangesStay')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => onOpenChange(false)}
            >
              {t('unsavedChangesLeave')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
};
