import {
  ALL_RECURRENCE_DAYS,
  getPresetFromDays,
  type RecurrenceDayValue,
  type RecurrencePresetValue,
} from './constants';

const SUCCESS_DIALOG_SHIFT_CREATED = 'success_dialog_shift_created';

const SUCCESS_DIALOG_SHIFT_CREATED_EVENT = `${SUCCESS_DIALOG_SHIFT_CREATED}:set`;

type SuccessDialogCreatedShift = {
  shiftId: string;
  instanceId?: string;
};

export const getSuccessDialogCreatedShift =
  (): SuccessDialogCreatedShift | null => {
    if (typeof window === 'undefined') return null;
    const data = sessionStorage.getItem(SUCCESS_DIALOG_SHIFT_CREATED);

    if (!data) return null;

    try {
      return JSON.parse(data);
    } catch (error) {
      console.error('Failed to parse success dialog shift created data', error);
      return null;
    }
  };

export const setSuccessDialogCreatedShift = (
  shift: SuccessDialogCreatedShift,
) => {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(SUCCESS_DIALOG_SHIFT_CREATED, JSON.stringify(shift));
  window.dispatchEvent(new Event(SUCCESS_DIALOG_SHIFT_CREATED_EVENT));
};

/**
 * Reads and removes the pending created shift. Consuming it (instead of
 * leaving it in storage until the dialog is closed) keeps the dialog from
 * reappearing when the user leaves the page and comes back.
 */
export const consumeSuccessDialogCreatedShift =
  (): SuccessDialogCreatedShift | null => {
    const shift = getSuccessDialogCreatedShift();
    if (shift) clearSuccessDialogCreatedShift();
    return shift;
  };

export const subscribeSuccessDialogCreatedShift = (
  listener: () => void,
): (() => void) => {
  window.addEventListener(SUCCESS_DIALOG_SHIFT_CREATED_EVENT, listener);
  return () =>
    window.removeEventListener(SUCCESS_DIALOG_SHIFT_CREATED_EVENT, listener);
};

export const clearSuccessDialogCreatedShift = () => {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SUCCESS_DIALOG_SHIFT_CREATED);
};

export type ShiftCreatedRecurrenceBadge =
  | {
      kind: 'preset';
      translationKey: 'oneTime' | 'daily' | 'workingDays' | 'weekend';
    }
  | { kind: 'custom'; days: RecurrenceDayValue[] };

const PRESET_TRANSLATION_KEYS: Record<
  Exclude<RecurrencePresetValue, 'custom'>,
  'oneTime' | 'daily' | 'workingDays' | 'weekend'
> = {
  none: 'oneTime',
  daily: 'daily',
  'working-days': 'workingDays',
  weekend: 'weekend',
};

export function resolveShiftCreatedRecurrenceBadge(
  recurrenceDays: RecurrenceDayValue[],
): ShiftCreatedRecurrenceBadge {
  const preset = getPresetFromDays(recurrenceDays);

  if (preset === 'custom') {
    return {
      kind: 'custom',
      days: ALL_RECURRENCE_DAYS.filter((day) => recurrenceDays.includes(day)),
    };
  }

  return { kind: 'preset', translationKey: PRESET_TRANSLATION_KEYS[preset] };
}

export function formatShiftOrgUnitLabel(organizationUnit: {
  name: string;
  organization: { name: string };
}): string {
  if (organizationUnit.name === organizationUnit.organization.name) {
    return organizationUnit.name;
  }
  return `${organizationUnit.organization.name} · ${organizationUnit.name}`;
}
