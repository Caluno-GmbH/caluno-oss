import {
  type GetShiftInstanceListQuery,
  isSingleOccurrenceRrule,
} from '@repo/data';
import { getStaffingState } from '../staffing';

export type ApiDateItem =
  GetShiftInstanceListQuery['shiftInstanceList']['items'][number];

/** One row per date (shift instance), carrying what it needs from its shift. */
export interface ShiftDateRow {
  id: string;
  shiftId: string;
  title: string;
  isRecurring: boolean;
  actualStartsAt: string;
  actualEndsAt: string;
  visibility: ApiDateItem['master']['visibility'];
  resolvedLocation: string | null;
  /** Whether location is inherited (no override) */
  locationInherited: boolean;
  resolvedMin: number | null;
  resolvedMax: number | null;
  filledCount: number;
  pendingCount: number;
}

export function toDateRow(item: ApiDateItem): ShiftDateRow {
  const { master } = item;
  return {
    id: item.id,
    shiftId: master.id,
    title: item.overrideTitle ?? master.title,
    isRecurring: !isSingleOccurrenceRrule(master.rrule),
    actualStartsAt: item.actualStartsAt,
    actualEndsAt: item.actualEndsAt,
    visibility: master.visibility,
    resolvedLocation: item.overrideLocation ?? master.location,
    locationInherited: item.overrideLocation == null,
    resolvedMin: item.overrideMinVolunteers ?? master.minVolunteers,
    resolvedMax: item.overrideMaxVolunteers ?? master.maxVolunteers,
    filledCount: item.filledCount,
    pendingCount: item.pendingCount,
  };
}

/** Tints the whole row when its (resolved) staffing is understaffed. */
export function getDateRowClassName(row: ShiftDateRow): string | undefined {
  return getStaffingState(row.filledCount, row.resolvedMin, row.resolvedMax) ===
    'alert'
    ? 'bg-alert/5'
    : undefined;
}
