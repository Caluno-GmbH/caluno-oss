'use client';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui';
import {
  ChevronsRightIcon,
  DownloadIcon,
  EllipsisIcon,
  EllipsisVerticalIcon,
  ShareIcon,
  SquarePlusIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { getInstallHelp } from '../lib/install-help';
import {
  clearInstallMemory,
  type InstallPromptMemory,
  isInstallPromptHidden,
  isInstallPromptMemoryExpired,
  markDismissed,
  markInstalled,
  markShown,
  readInstallMemory,
  writeInstallMemory,
} from '../lib/install-memory';
import {
  detectInstallPlatform,
  type InstallPlatform,
} from '../lib/install-platform';
import {
  INSTALL_PROMPT_EVENT,
  INSTALL_PROMPT_GLOBAL,
} from '../lib/install-prompt-capture';
import {
  afterInstalled,
  afterPromptUsed,
  type InstallPromptState,
  isInstallAvailable,
} from '../lib/install-prompt-state';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type CapturedWindow = Window & {
  [INSTALL_PROMPT_GLOBAL]?: BeforeInstallPromptEvent;
};

const INITIAL_STATE: InstallPromptState = {
  detected: 'unsupported',
  hasDeferredPrompt: false,
  installed: false,
};

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// The button shows whenever Caluno runs in a browser tab that can install it.
// Install/dismiss state is remembered locally so it does not show again, but
// iOS Safari cannot report an install done outside this dialog.
export function useInstallPrompt() {
  const [state, setState] = useState<InstallPromptState>(INITIAL_STATE);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [helpOpen, setHelpOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const memory = useRef<InstallPromptMemory>({});

  const remember = useCallback(
    (
      update: (
        current: InstallPromptMemory,
        now: number,
      ) => InstallPromptMemory,
    ) => {
      const now = Date.now();
      const next = update(memory.current, now);
      memory.current = next;
      writeInstallMemory(getStorage(), next);
      setHidden(isInstallPromptHidden(next, now));
    },
    [],
  );

  const rememberInstalled = useCallback(
    () => remember(markInstalled),
    [remember],
  );
  const rememberDismissed = useCallback(
    () => remember(markDismissed),
    [remember],
  );
  const rememberShown = useCallback(() => remember(markShown), [remember]);

  useEffect(() => {
    const storage = getStorage();
    const stored = readInstallMemory(storage);
    const now = Date.now();
    if (isInstallPromptMemoryExpired(stored, now)) {
      clearInstallMemory(storage);
      memory.current = {};
      setHidden(false);
    } else {
      memory.current = stored;
      setHidden(isInstallPromptHidden(stored, now));
    }

    if (isStandalone()) {
      rememberInstalled();
      setState((current) => afterInstalled(current));
      return;
    }

    const detected = detectInstallPlatform(
      navigator.userAgent,
      navigator.maxTouchPoints,
    );
    setState((current) => ({ ...current, detected }));

    const readCaptured = () => {
      const captured =
        (window as CapturedWindow)[INSTALL_PROMPT_GLOBAL] ?? null;
      setDeferred(captured);
      setState((current) => ({
        ...current,
        hasDeferredPrompt: captured !== null,
      }));
    };
    const onInstalled = () => {
      delete (window as CapturedWindow)[INSTALL_PROMPT_GLOBAL];
      setDeferred(null);
      setState((current) => afterInstalled(current));
      rememberInstalled();
    };

    readCaptured();
    window.addEventListener(INSTALL_PROMPT_EVENT, readCaptured);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener(INSTALL_PROMPT_EVENT, readCaptured);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [rememberInstalled]);

  const install = useCallback(async () => {
    if (!deferred) {
      setHelpOpen(true);
      return;
    }

    try {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      delete (window as CapturedWindow)[INSTALL_PROMPT_GLOBAL];
      setDeferred(null);
      if (outcome === 'accepted') {
        setState((current) => afterInstalled(current));
        rememberInstalled();
      } else {
        setState((current) => afterPromptUsed(current));
        rememberShown();
      }
    } catch {
      // A prompt can only be shown once; fall back to the written steps.
      delete (window as CapturedWindow)[INSTALL_PROMPT_GLOBAL];
      setDeferred(null);
      setState((current) => afterPromptUsed(current));
      rememberShown();
      setHelpOpen(true);
    }
  }, [deferred, rememberInstalled, rememberShown]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setHelpOpen(open);
      if (!open) rememberShown();
    },
    [rememberShown],
  );

  const dismiss = useCallback(() => {
    rememberDismissed();
    setHelpOpen(false);
  }, [rememberDismissed]);

  return {
    available: !hidden && isInstallAvailable(state),
    platform: state.detected,
    install,
    helpOpen,
    onOpenChange: handleOpenChange,
    dismiss,
  };
}

export function InstallAppButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations('InstallApp');
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      aria-label={t('button')}
      className="h-8 gap-1.5 rounded-full px-3 text-sm"
    >
      <DownloadIcon className="size-4" />
      {t('button')}
    </Button>
  );
}

export function InstallHelpDialog({
  open,
  onOpenChange,
  onDismiss,
  platform,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss: () => void;
  platform: InstallPlatform;
}) {
  const t = useTranslations('InstallApp');
  const help = getInstallHelp(platform);
  const icon = (Icon: typeof ShareIcon) => () => (
    <Icon
      aria-hidden
      className="mx-0.5 inline size-[1.1em] -translate-y-px align-middle"
    />
  );
  const tags = {
    share: icon(ShareIcon),
    more: icon(EllipsisIcon),
    menu: icon(EllipsisVerticalIcon),
    add: icon(SquarePlusIcon),
    overflow: icon(ChevronsRightIcon),
  };
  const steps: { key: string; content: ReactNode }[] = help.stepKeys.map(
    (key) => ({
      key,
      content: t.rich(key, tags),
    }),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(help.titleKey)}</DialogTitle>
          <DialogDescription>{t(help.bodyKey)}</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-3">
          {steps.map((step, index) => (
            <li key={step.key} className="flex items-start gap-3 text-base">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                {index + 1}
              </span>
              <span className="pt-0.5">{step.content}</span>
            </li>
          ))}
        </ol>
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" onClick={onDismiss}>
            {t('dontShowAgain')}
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {t('gotIt')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
