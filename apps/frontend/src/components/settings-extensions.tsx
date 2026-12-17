'use client';

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

/**
 * A settings section that lives outside a core settings form (e.g. an EE
 * slot) but saves with the page's one Save button. `save` runs only when
 * `dirty` is true and should throw on failure; `reset` drops the draft when
 * the page cancels.
 */
export type SettingsExtension = {
  dirty: boolean;
  save: () => Promise<void>;
  reset?: () => void;
};

type Registry = {
  register: (key: string, extension: SettingsExtension | null) => void;
  disabled: boolean;
};

export const SettingsExtensionContext = createContext<Registry | null>(null);

/** Joins the surrounding settings form's Save button. No-op outside a form. */
export function useSettingsExtension(
  key: string,
  extension: SettingsExtension,
): { disabled: boolean } {
  const registry = use(SettingsExtensionContext);
  const { dirty, save, reset } = extension;
  useEffect(() => {
    registry?.register(key, { dirty, save, reset });
  }, [registry, key, dirty, save, reset]);
  useEffect(() => () => registry?.register(key, null), [registry, key]);
  return { disabled: registry?.disabled ?? false };
}

/** Saves every dirty extension; rejects with the first failure. */
export async function saveDirtyExtensions(
  extensions: Iterable<SettingsExtension>,
): Promise<void> {
  for (const extension of extensions) {
    if (extension.dirty) await extension.save();
  }
}

/** For the form that owns the Save button: provide `registry`, read `dirty`. */
export function useSettingsExtensions(disabled: boolean) {
  const [extensions, setExtensions] = useState<
    ReadonlyMap<string, SettingsExtension>
  >(new Map());

  const register = useCallback(
    (key: string, extension: SettingsExtension | null) => {
      setExtensions((previous) => {
        const next = new Map(previous);
        if (extension) next.set(key, extension);
        else next.delete(key);
        return next;
      });
    },
    [],
  );

  const registry = useMemo(
    () => ({ register, disabled }),
    [register, disabled],
  );

  return {
    registry,
    dirty: [...extensions.values()].some((extension) => extension.dirty),
    saveAll: () => saveDirtyExtensions(extensions.values()),
    resetAll: () => {
      for (const extension of extensions.values()) extension.reset?.();
    },
  };
}
