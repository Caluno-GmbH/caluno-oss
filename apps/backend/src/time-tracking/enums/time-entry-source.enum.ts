import { registerEnumType } from '@nestjs/graphql';

/** Where a time entry came from. Null on entries created before this existed. */
export enum TimeEntrySource {
  CHECK_IN = 'CHECK_IN',
  MANUAL = 'MANUAL',
  PLANNING_AUTO = 'PLANNING_AUTO',
  PLANNING_CONFIRMED = 'PLANNING_CONFIRMED',
}

registerEnumType(TimeEntrySource, {
  name: 'TimeEntrySource',
});
