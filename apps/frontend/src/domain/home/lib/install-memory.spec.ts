import { describe, expect, it } from 'bun:test';
import {
  clearInstallMemory,
  INSTALL_PROMPT_STORAGE_KEY,
  isInstallPromptHidden,
  isInstallPromptMemoryExpired,
  markDismissed,
  markInstalled,
  markShown,
  readInstallMemory,
  writeInstallMemory,
} from './install-memory';

const NOW = Date.UTC(2026, 11, 11);
const DAY = 24 * 60 * 60 * 1000;

function memoryStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) {
    values.set(INSTALL_PROMPT_STORAGE_KEY, initial);
  }
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('readInstallMemory', () => {
  it('returns empty when storage is unavailable', () => {
    expect(readInstallMemory(null)).toEqual({});
  });

  it('returns empty for corrupt JSON', () => {
    expect(readInstallMemory(memoryStorage('{'))).toEqual({});
  });

  it('keeps only valid timestamps', () => {
    expect(
      readInstallMemory(
        memoryStorage(
          JSON.stringify({
            installedAt: 5,
            dismissedAt: 'yesterday',
            lastShownAt: -1,
          }),
        ),
      ),
    ).toEqual({ installedAt: 5 });
  });
});

describe('writeInstallMemory', () => {
  it('round-trips the memory', () => {
    const storage = memoryStorage();
    writeInstallMemory(storage, { dismissedAt: 5 });
    expect(readInstallMemory(storage)).toEqual({ dismissedAt: 5 });
  });

  it('does not throw when storage rejects the write', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => writeInstallMemory(storage, { installedAt: 1 })).not.toThrow();
  });
});

describe('isInstallPromptHidden', () => {
  it('hides for a year after installing', () => {
    expect(isInstallPromptHidden({ installedAt: NOW - DAY }, NOW)).toBe(true);
    expect(isInstallPromptHidden({ installedAt: NOW - 366 * DAY }, NOW)).toBe(
      false,
    );
  });

  it('hides for a year after dismissing', () => {
    expect(isInstallPromptHidden({ dismissedAt: NOW - DAY }, NOW)).toBe(true);
    expect(isInstallPromptHidden({ dismissedAt: NOW - 366 * DAY }, NOW)).toBe(
      false,
    );
  });

  it('hides for 30 days after the dialog was closed', () => {
    expect(isInstallPromptHidden({ lastShownAt: NOW - 29 * DAY }, NOW)).toBe(
      true,
    );
    expect(isInstallPromptHidden({ lastShownAt: NOW - 31 * DAY }, NOW)).toBe(
      false,
    );
  });

  it('ignores timestamps in the future', () => {
    expect(isInstallPromptHidden({ installedAt: NOW + DAY }, NOW)).toBe(false);
  });
});

describe('isInstallPromptMemoryExpired', () => {
  it('is false for an empty record', () => {
    expect(isInstallPromptMemoryExpired({}, NOW)).toBe(false);
  });

  it('is false while a value is still active', () => {
    expect(isInstallPromptMemoryExpired({ installedAt: NOW - DAY }, NOW)).toBe(
      false,
    );
  });

  it('is true when every stored value has lapsed', () => {
    expect(
      isInstallPromptMemoryExpired(
        {
          installedAt: NOW - 366 * DAY,
          lastShownAt: NOW - 31 * DAY,
        },
        NOW,
      ),
    ).toBe(true);
  });
});

describe('clearInstallMemory', () => {
  it('removes the key when the storage supports it', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    };

    writeInstallMemory(storage, { installedAt: 5 });
    clearInstallMemory(storage);

    expect(readInstallMemory(storage)).toEqual({});
  });
});

describe('memory marks', () => {
  it('marks an install without losing the other timestamps', () => {
    expect(markInstalled({ dismissedAt: 1 }, 2)).toEqual({
      dismissedAt: 1,
      installedAt: 2,
    });
  });

  it('marks a dismissal', () => {
    expect(markDismissed({}, 2)).toEqual({ dismissedAt: 2 });
  });

  it('marks when the dialog was last shown', () => {
    expect(markShown({ installedAt: 1 }, 2)).toEqual({
      installedAt: 1,
      lastShownAt: 2,
    });
  });
});
