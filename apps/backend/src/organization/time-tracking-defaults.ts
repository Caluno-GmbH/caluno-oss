import { hasEeEdition } from '../edition/edition';
import { PlannedAttendanceMode } from './enums/planned-attendance-mode.enum';

export type TimeTrackingSettings = {
  checkInTimeTrackingEnabled: boolean;
  plannedAttendanceMode: PlannedAttendanceMode;
};

/**
 * How a new organization's root unit tracks times: simplified tracking only.
 * EE confirms planned attendance first; OSS records it automatically, since
 * the confirm step ships only with EE.
 */
export const rootUnitTimeTracking = (): TimeTrackingSettings => ({
  checkInTimeTrackingEnabled: false,
  plannedAttendanceMode: hasEeEdition()
    ? PlannedAttendanceMode.CONFIRM
    : PlannedAttendanceMode.AUTO,
});

/** A new sub-unit tracks times the way its parent does. */
export const inheritedTimeTracking = (
  parent: TimeTrackingSettings,
): TimeTrackingSettings => ({
  checkInTimeTrackingEnabled: parent.checkInTimeTrackingEnabled,
  plannedAttendanceMode: parent.plannedAttendanceMode,
});
