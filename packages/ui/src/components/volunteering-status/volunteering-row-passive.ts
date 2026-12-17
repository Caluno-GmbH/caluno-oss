import type {
  ShiftVolunteeringDisplayState,
  ShiftVolunteeringPhase,
  VolunteeringActionLabel,
} from './types';

const PASSIVE_DURING_SHIFT: ShiftVolunteeringDisplayState[] = [
  'invited',
  'requested',
  'waitlisted',
  'declined',
  'rejected',
  'cancelled',
];

/**
 * During a shift, rows still waiting on an answer fall back to a passive
 * presentation: no default actions, plus an explanatory hint. A caller that
 * passes `actionsOverride` has decided which actions apply (e.g. an admin
 * "Remind" on an invited row), so that decision wins and the row is not
 * passive -- otherwise the override is silently dropped.
 */
export function resolveRowActions({
  phase,
  state,
  actionsOverride,
  defaultActions,
}: {
  phase: ShiftVolunteeringPhase | undefined;
  state: ShiftVolunteeringDisplayState;
  actionsOverride: VolunteeringActionLabel[] | undefined;
  defaultActions: VolunteeringActionLabel[];
}): { passive: boolean; actions: VolunteeringActionLabel[] } {
  const passive =
    actionsOverride === undefined &&
    phase === 'during' &&
    PASSIVE_DURING_SHIFT.includes(state);
  return {
    passive,
    actions: passive ? [] : (actionsOverride ?? defaultActions),
  };
}
