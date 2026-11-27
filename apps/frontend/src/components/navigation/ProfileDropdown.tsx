'use client';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@repo/ui';
import { FileTextIcon, LogOutIcon, SettingsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type PropsWithChildren, useState } from 'react';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { useSignOut } from '@/hooks/use-sign-out';
import { useRouter } from '@/i18n/navigation';

type DocumentSummary = { total: number; pending: number; isError: boolean };

type ProfileDropdownProps = PropsWithChildren & {};

export function ProfileDropdown({ children }: ProfileDropdownProps) {
  const t = useTranslations('Navigation');
  const tCommon = useTranslations('Common');
  const router = useRouter();
  const [popoverOpen, setPopoverOpen] = useState(false);
  // Published by the EE `my-document-summary` slot; stays undefined without EE.
  const [summary, setSummary] = useState<DocumentSummary>();
  const signOut = useSignOut();

  const handleProfileOpen = async () => {
    setPopoverOpen(false);
    router.push('/profile');
  };

  const handleDocumentsOpen = () => {
    setPopoverOpen(false);
    router.push('/profile/documents');
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  // Fail-open: a summary-query error (e.g. a backend that doesn't have the
  // new query yet, or a transient failure) must never hide the entry — the
  // documents may still exist via the older org-scoped queries. Only a
  // confirmed zero total hides it.
  // Without EE nothing publishes a summary, so the entry stays hidden.
  const hasDocuments = !!summary && (summary.isError || summary.total > 0);
  const pendingCount = summary && !summary.isError ? summary.pending : 0;

  return (
    <>
      <EeClientSlot ee="my-document-summary" onValue={setSummary} />
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger className="rounded-full" asChild>
          {children}
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-fit flex-col p-1">
          {hasDocuments && (
            <Button
              variant="ghost"
              className="w-full justify-start px-2!"
              onClick={handleDocumentsOpen}
            >
              <FileTextIcon className="size-4 mr-2" />
              <span className="text-left">{t('myDocuments')}</span>
              {pendingCount > 0 && (
                <Badge
                  size="count"
                  className="ml-auto shrink-0"
                  role="img"
                  aria-label={t('myDocumentsBadge', { count: pendingCount })}
                >
                  {pendingCount > 99 ? '99+' : pendingCount}
                </Badge>
              )}
            </Button>
          )}

          <Button
            variant="ghost"
            className="w-full justify-start px-2!"
            onClick={handleProfileOpen}
          >
            <SettingsIcon className="size-4 mr-2 " />
            {t('profile')}
          </Button>

          <Button
            variant="ghost"
            className="w-full justify-start px-2!"
            onClick={handleSignOut}
          >
            <LogOutIcon className="mr-2 size-4" />
            {tCommon('signOut')}
          </Button>
        </PopoverContent>
      </Popover>
    </>
  );
}
