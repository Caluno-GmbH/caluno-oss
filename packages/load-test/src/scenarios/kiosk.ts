import { sleep } from 'k6';
import exec from 'k6/execution';
import { graphql } from '../lib/client.ts';
import {
  coordinatorForVu,
  pickRandom,
  type SetupData,
  unitState,
  volunteersOfUnit,
} from '../lib/data.ts';
import { daysFrom, startOfToday, think } from '../lib/time.ts';

/**
 * Check-in desk (5% of users).
 *
 * A coordinator staffing the desk at today's check-in shift:
 * 1. Loads today's check-in shifts.
 * 2. Scans a random volunteer of their unit: looks up the check-in code and
 *    whether that volunteer can be checked into the desk shift.
 * 3. Checks the volunteer in.
 * 4. After a pause, checks them out again if the check-in succeeded.
 *
 * Pauses 5–15 s after checking in and after checking out. No page loads,
 * API calls only. Writes: one check-in and one check-out (a time entry) per
 * round.
 */
export function kioskJourney(data: SetupData) {
  const coordinator = coordinatorForVu(exec.vu.idInTest);
  const unit = unitState(data, coordinator.unitId);
  const unitVolunteers = volunteersOfUnit(coordinator.unitId);
  if (!unit?.checkInInstanceId || unitVolunteers.length === 0) {
    return;
  }
  const session = { cookie: coordinator.cookie, unitId: coordinator.unitId };
  const volunteer = pickRandom(unitVolunteers);

  graphql(session, 'GetCheckInShiftInstances', {
    startsAfter: startOfToday().toISOString(),
    endsBefore: daysFrom(startOfToday(), 1).toISOString(),
  });
  graphql(session, 'GetCheckInContext', { checkInId: volunteer.checkInId });
  graphql(session, 'GetCheckInReadiness', {
    checkInId: volunteer.checkInId,
    shiftInstanceId: unit.checkInInstanceId,
  });
  const checkIn = graphql(session, 'CheckInVolunteer', {
    volunteerId: volunteer.id,
    shiftInstanceId: unit.checkInInstanceId,
  });
  think();

  const timeEntryId = (checkIn?.checkInVolunteer as { id?: string } | undefined)
    ?.id;
  if (timeEntryId) {
    sleep(1);
    graphql(session, 'CheckOutVolunteer', { timeEntryId });
  }
  think();
}
