'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { openSectionId, type WeekCardSection } from './week-section-ids';

export { openSectionId, type WeekCardSection };

const KEY_PREFIX = 'weekplan_open_sections:';
// Plenty for a few weeks of browsing; stops the list growing for the whole tab session.
export const MAX_OPEN_SECTIONS = 200;

const listeners = new Set<() => void>();

export const openSectionsStorageKey = (orgUId: string) =>
  `${KEY_PREFIX}${orgUId}`;

export function parseOpenSections(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function withSectionsOpen(
  ids: readonly string[],
  changed: readonly string[],
  open: boolean,
): string[] {
  const changedSet = new Set(changed);
  const rest = ids.filter((existing) => !changedSet.has(existing));
  if (!open) return rest;
  return [...rest, ...changedSet].slice(-MAX_OPEN_SECTIONS);
}

export function withSectionOpen(
  ids: readonly string[],
  id: string,
  open: boolean,
): string[] {
  return withSectionsOpen(ids, [id], open);
}

// The section is controlled by this store, so blocked storage (privacy
// settings) must still let it open: memory keeps the state until reload.
const memory = new Map<string, string[]>();

const EMPTY: ReadonlySet<string> = new Set();

// Every subscribed section checks the store on each change; parse the stored
// list once per value instead of once per section.
const parsed = new Map<string, { raw: string; open: ReadonlySet<string> }>();

function readOpenSet(orgUId: string): ReadonlySet<string> {
  if (typeof window === 'undefined') return EMPTY;
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(openSectionsStorageKey(orgUId));
  } catch {
    return new Set(memory.get(orgUId));
  }
  if (raw === null) return EMPTY;
  const cached = parsed.get(orgUId);
  if (cached?.raw === raw) return cached.open;
  const open = new Set(parseOpenSections(raw));
  parsed.set(orgUId, { raw, open });
  return open;
}

export function readOpenSections(orgUId: string): string[] {
  return [...readOpenSet(orgUId)];
}

export function setSectionOpen(orgUId: string, id: string, open: boolean) {
  setSectionsOpen(orgUId, [id], open);
}

/** Opens or closes several sections with one write and one notification. */
export function setSectionsOpen(
  orgUId: string,
  ids: readonly string[],
  open: boolean,
) {
  if (typeof window === 'undefined' || ids.length === 0) return;
  const next = withSectionsOpen(readOpenSections(orgUId), ids, open);
  memory.set(orgUId, next);
  try {
    sessionStorage.setItem(
      openSectionsStorageKey(orgUId),
      JSON.stringify(next),
    );
  } catch (error) {
    console.error('Failed to store open week plan sections', error);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWeekSectionOpen(
  orgUId: string,
  instanceId: string,
  section: WeekCardSection,
): [boolean, (open: boolean) => void] {
  const id = openSectionId(instanceId, section);
  const open = useSyncExternalStore(
    subscribe,
    () => readOpenSet(orgUId).has(id),
    () => false,
  );
  const setOpen = useCallback(
    (next: boolean) => setSectionOpen(orgUId, id, next),
    [orgUId, id],
  );
  return [open, setOpen];
}

/** True when every given section is open; false for an empty list. */
export function useAllSectionsOpen(
  orgUId: string,
  ids: readonly string[],
): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (ids.length === 0) return false;
      const open = readOpenSet(orgUId);
      return ids.every((id) => open.has(id));
    },
    () => false,
  );
}
