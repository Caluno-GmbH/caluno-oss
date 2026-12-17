export type Recurrence =
  | 'Does not repeat'
  | 'Every day'
  | 'Every working day'
  | 'Every weekend day'
  | 'Custom recurrence';

export interface Shift {
  name: string;
  startTime: string;
  endTime: string;
  recurrence: Recurrence;
  weekdays?: string[]; // only for "Custom recurrence" (e.g. ['Mo','We','Fr'])
  openShift: boolean;
  location?: string;
  instructions?: string;
}

// One non-recurring + one recurring shift to cover both create paths.
export function buildShifts(runId: string): Shift[] {
  return [
    {
      name: `E2E Non-recurring Shift ${runId}`,
      startTime: '09:00',
      endTime: '17:00',
      recurrence: 'Does not repeat',
      openShift: true,
      location: 'Main Hall',
      instructions: 'Standard one-off shift',
    },
    {
      name: `E2E Recurring Shift ${runId}`,
      startTime: '08:00',
      endTime: '12:00',
      recurrence: 'Custom recurrence',
      weekdays: ['Mo', 'We', 'Fr'],
      openShift: false,
      location: 'Kitchen',
      instructions: 'Weekly recurring, invite-only',
    },
  ];
}

// All five recurrence presets exposed by the create-assignment form.
const RECURRENCE_PRESETS: Recurrence[] = [
  'Does not repeat',
  'Every day',
  'Every working day',
  'Every weekend day',
  'Custom recurrence',
];

// Custom recurrence has no preset days, so pick a few explicitly.
const CUSTOM_WEEKDAYS = ['Mo', 'We', 'Fr'];

function recurrenceAssignment(
  runId: string,
  recurrence: Recurrence,
  openShift: boolean,
): Shift {
  const visibility = openShift ? 'open' : 'invite-only';
  return {
    name: `E2E ${recurrence} ${visibility} ${runId}`,
    startTime: '09:00',
    endTime: '17:00',
    recurrence,
    weekdays: recurrence === 'Custom recurrence' ? CUSTOM_WEEKDAYS : undefined,
    openShift,
  };
}

// Recurrence coverage for the creation suite. Open assignments skip
// "Does not repeat" (already covered by the base non-recurring test);
// invite-only assignments cover all five presets.
export function buildRecurrenceAssignments(runId: string): {
  open: Shift[];
  inviteOnly: Shift[];
} {
  return {
    open: RECURRENCE_PRESETS.filter((r) => r !== 'Does not repeat').map((r) =>
      recurrenceAssignment(runId, r, true),
    ),
    inviteOnly: RECURRENCE_PRESETS.map((r) =>
      recurrenceAssignment(runId, r, false),
    ),
  };
}
