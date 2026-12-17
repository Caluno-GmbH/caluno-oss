const KEY_PREFIX = 'weekplan_day_scroll:';

// `view` tells the pages that share the week calendar apart.
type StoredScroll = { view: string; week: string; left: number };

export const dayScrollStorageKey = (orgUId: string) => `${KEY_PREFIX}${orgUId}`;

export function parseDayScroll(
  raw: string | null,
  view: string,
  week: string,
): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredScroll> | null;
    return parsed?.view === view &&
      parsed.week === week &&
      typeof parsed.left === 'number' &&
      parsed.left > 0
      ? parsed.left
      : 0;
  } catch {
    return 0;
  }
}

export function readDayScroll(
  orgUId: string,
  view: string,
  week: string,
): number {
  if (typeof window === 'undefined') return 0;
  try {
    return parseDayScroll(
      sessionStorage.getItem(dayScrollStorageKey(orgUId)),
      view,
      week,
    );
  } catch {
    return 0;
  }
}

export function writeDayScroll(
  orgUId: string,
  view: string,
  week: string,
  left: number,
) {
  if (typeof window === 'undefined') return;
  try {
    const value: StoredScroll = { view, week, left: Math.round(left) };
    sessionStorage.setItem(dayScrollStorageKey(orgUId), JSON.stringify(value));
  } catch {
    // Best-effort: without storage the week just opens on Monday.
  }
}
