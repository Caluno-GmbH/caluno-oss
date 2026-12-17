export const INSTALL_PROMPT_STORAGE_KEY = 'caluno.installPrompt.v1';
export const INSTALL_MEMORY_TTL_MS = 365 * 24 * 60 * 60 * 1000;
export const INSTALL_PROMPT_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export type InstallPromptMemory = {
  installedAt?: number;
  dismissedAt?: number;
  lastShownAt?: number;
};

type InstallPromptStorage = Pick<Storage, 'getItem' | 'setItem'> &
  Partial<Pick<Storage, 'removeItem'>>;

function timestamp(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

export function readInstallMemory(
  storage: InstallPromptStorage | null | undefined,
): InstallPromptMemory {
  if (!storage) return {};
  try {
    const raw = storage.getItem(INSTALL_PROMPT_STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const record = parsed as Record<string, unknown>;
    return {
      installedAt: timestamp(record.installedAt),
      dismissedAt: timestamp(record.dismissedAt),
      lastShownAt: timestamp(record.lastShownAt),
    };
  } catch {
    return {};
  }
}

export function writeInstallMemory(
  storage: InstallPromptStorage | null | undefined,
  memory: InstallPromptMemory,
): void {
  if (!storage) return;
  try {
    storage.setItem(INSTALL_PROMPT_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Private mode or a full quota: keep the in-memory state only.
  }
}

function isWithinWindow(
  timestampValue: number | undefined,
  now: number,
  windowMs: number,
) {
  if (timestampValue === undefined) return false;
  const elapsed = now - timestampValue;
  return elapsed >= 0 && elapsed < windowMs;
}

export function isInstallPromptHidden(
  memory: InstallPromptMemory,
  now: number,
): boolean {
  return (
    isWithinWindow(memory.installedAt, now, INSTALL_MEMORY_TTL_MS) ||
    isWithinWindow(memory.dismissedAt, now, INSTALL_MEMORY_TTL_MS) ||
    isWithinWindow(memory.lastShownAt, now, INSTALL_PROMPT_COOLDOWN_MS)
  );
}

export function isInstallPromptMemoryExpired(
  memory: InstallPromptMemory,
  now: number,
): boolean {
  const hasStoredValue =
    memory.installedAt !== undefined ||
    memory.dismissedAt !== undefined ||
    memory.lastShownAt !== undefined;

  return hasStoredValue && !isInstallPromptHidden(memory, now);
}

export function clearInstallMemory(
  storage: InstallPromptStorage | null | undefined,
): void {
  try {
    storage?.removeItem?.(INSTALL_PROMPT_STORAGE_KEY);
  } catch {
    // Private mode or a missing API: nothing else to clean up.
  }
}

export function markInstalled(
  memory: InstallPromptMemory,
  now: number,
): InstallPromptMemory {
  return { ...memory, installedAt: now };
}

export function markDismissed(
  memory: InstallPromptMemory,
  now: number,
): InstallPromptMemory {
  return { ...memory, dismissedAt: now };
}

export function markShown(
  memory: InstallPromptMemory,
  now: number,
): InstallPromptMemory {
  return { ...memory, lastShownAt: now };
}
