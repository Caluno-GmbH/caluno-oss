import { registerEnumType } from '@nestjs/graphql';

/**
 * How an org unit turns planned attendance (JOINED invites) into time entries.
 * OFF: never. AUTO: core job records planned times when an occurrence ends.
 * CONFIRM: EE only — a coordinator confirms who was there first; core creates
 * nothing for CONFIRM units.
 */
export enum PlannedAttendanceMode {
  OFF = 'OFF',
  AUTO = 'AUTO',
  CONFIRM = 'CONFIRM',
}

registerEnumType(PlannedAttendanceMode, {
  name: 'PlannedAttendanceMode',
});
