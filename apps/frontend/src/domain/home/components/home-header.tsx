'use client';

import { Button } from '@repo/ui';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/base/avatar';
import { Logo } from '@repo/ui/logo';
import { cn } from '@repo/ui/utils';
import { BellIcon, UserIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ProfileDropdown } from '@/components/navigation/ProfileDropdown';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { Link } from '@/i18n/navigation';
import { INSTALL_PROMPT_ATTRIBUTE } from '../lib/install-prompt-capture';
import {
  InstallAppButton,
  InstallHelpDialog,
  useInstallPrompt,
} from './install-app-prompt';

export type HomeHeaderVariant = 'open' | 'on-scroll';

export interface HomeHeaderProps {
  variant?: HomeHeaderVariant;
  avatarUrl?: string;
  avatarName?: string;
  avatarHref?: string;
  title?: string;
  notificationCount?: number;
  onNotificationsClick?: () => void;
  className?: string;
}

function _BellButton({
  count,
  onClick,
}: {
  count: number;
  onClick?: () => void;
}) {
  const classes = cn(
    'relative flex size-11 shrink-0 items-center justify-center',
    'rounded-[11px] border border-border bg-background',
    'text-foreground transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1',
    onClick && 'hover:bg-accent',
  );

  const content = (
    <>
      <BellIcon className="size-5" />
      <NotificationBadge count={count} />
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="Benachrichtigungen"
        className={classes}
      >
        {content}
      </button>
    );
  }

  return (
    <span aria-hidden className={classes}>
      {content}
    </span>
  );
}

function NotificationBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground">
      {count > 9 ? '9+' : count}
    </span>
  );
}

function AvatarTrigger({
  avatarUrl,
  avatarName,
  isOpen,
}: {
  avatarUrl?: string;
  avatarName?: string;
  isOpen: boolean;
}) {
  const avatarSize = isOpen ? 56 : 32;
  const iconSize = isOpen ? 24 : 16;
  const buttonSize = isOpen ? 56 : 44;
  const t = useTranslations('Navigation');
  const tCommon = useTranslations('Common');
  // A red dot on the avatar signals documents needing the volunteer's
  // signature; the exact count lives in the dropdown ("My documents" badge).
  const [summary, setSummary] = useState<{ pending: number }>();
  const hasPendingDocuments = (summary?.pending ?? 0) > 0;

  const avatar = (
    <motion.div
      initial={{ width: avatarSize, height: avatarSize }}
      animate={{ width: avatarSize, height: avatarSize }}
      transition={{ duration: 0.2 }}
      className="shrink-0"
    >
      <Avatar className="size-full border border-border shadow-sm">
        <AvatarImage
          src={avatarUrl}
          alt={
            avatarName
              ? tCommon('avatarAlt', { name: avatarName })
              : t('profile')
          }
        />
        <AvatarFallback>
          <motion.div
            initial={{ width: iconSize, height: iconSize }}
            animate={{ width: iconSize, height: iconSize }}
            transition={{ duration: 0.2 }}
          >
            <UserIcon className="size-full text-muted-foreground" />
          </motion.div>
        </AvatarFallback>
      </Avatar>
    </motion.div>
  );

  return (
    <>
      <EeClientSlot ee="my-document-summary" onValue={setSummary} />
      <ProfileDropdown>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('profile')}
          className="relative size-auto"
        >
          <motion.span
            initial={{ width: buttonSize, height: buttonSize }}
            animate={{ width: buttonSize, height: buttonSize }}
            transition={{ duration: 0.2 }}
            className="flex items-center justify-center"
          >
            {avatar}
          </motion.span>
          {hasPendingDocuments && (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-background"
            />
          )}
        </Button>
      </ProfileDropdown>
    </>
  );
}

export function HomeHeader({
  variant,
  avatarUrl,
  avatarName,
  title,
  className,
}: HomeHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const t = useTranslations('Navigation');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isOpen = variant !== undefined ? variant === 'open' : !scrolled;
  const install = useInstallPrompt();
  const logoAsInstall = !isOpen && install.available;
  // Keeps the inline capture script and the header on the same attribute name.
  const installPromptMarker = { [INSTALL_PROMPT_ATTRIBUTE]: '' };

  return (
    <>
      <header
        {...installPromptMarker}
        className={cn('sticky top-0 z-40 w-full bg-muted py-3', className)}
      >
        <div className="container mx-auto max-w-4xl px-6">
          {/* Fixed height: a sticky bar changing height shifts the content. */}
          <div className="flex h-14 w-full items-center justify-between gap-3">
            <AvatarTrigger
              avatarUrl={avatarUrl}
              avatarName={avatarName}
              isOpen={isOpen}
            />

            <div className="flex shrink-0 items-center gap-3">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={logoAsInstall ? 'install' : 'logo'}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.15 }}
                >
                  {logoAsInstall ? (
                    <InstallAppButton onClick={install.install} />
                  ) : (
                    <Link href="/" aria-label={t('home')}>
                      <Logo width={96} />
                    </Link>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>
      {title && (
        <div className="bg-muted">
          <div className="container mx-auto max-w-4xl px-6 pb-3">
            <h1 className="w-full text-xl font-bold leading-tight text-foreground">
              {title}
            </h1>
          </div>
        </div>
      )}
      <InstallHelpDialog
        open={install.helpOpen}
        onOpenChange={install.onOpenChange}
        onDismiss={install.dismiss}
        platform={install.platform}
      />
    </>
  );
}
