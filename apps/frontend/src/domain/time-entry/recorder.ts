import { TimeEntrySource } from '@repo/data';

export interface Recorder {
  name: string | null;
  onBehalf: boolean;
}

interface RecorderEntry {
  volunteer?: { id: string } | null;
  createdBy?: { id: string; name: string; email: string } | null;
}

/**
 * Describes who recorded a time entry for display: the recorder's name (or
 * null when unknown), and whether it was recorded on the volunteer's behalf
 * (an admin entry) rather than by the volunteer themselves.
 */
export function describeRecorder(entry: RecorderEntry): Recorder {
  const creator = entry.createdBy;
  if (!creator) {
    return { name: null, onBehalf: false };
  }
  return {
    name: creator.name || creator.email,
    onBehalf: creator.id !== entry.volunteer?.id,
  };
}

interface OriginEntry extends RecorderEntry {
  source?: TimeEntrySource | null;
}

export type RecordedByMessage =
  | { key: 'table.fromPlanningAuto' }
  | { key: 'table.fromPlanningConfirmed'; values: { name: string } }
  | { key: 'table.recordedBy'; values: { name: string } }
  | { key: 'table.recordedByUnknown' };

/**
 * The "recorded by" line under an entry's creation time (`TimeEntry`
 * messages). Entries from planned attendance name their origin there instead
 * of carrying a separate badge.
 */
export function recordedByMessage(entry: OriginEntry): RecordedByMessage {
  const { name } = describeRecorder(entry);
  if (entry.source === TimeEntrySource.PlanningAuto) {
    return { key: 'table.fromPlanningAuto' };
  }
  if (entry.source === TimeEntrySource.PlanningConfirmed && name) {
    return { key: 'table.fromPlanningConfirmed', values: { name } };
  }
  return name
    ? { key: 'table.recordedBy', values: { name } }
    : { key: 'table.recordedByUnknown' };
}
