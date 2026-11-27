import { sleep } from 'k6';
import exec from 'k6/execution';
import { graphql, graphqlBatch } from '../lib/client.ts';
import {
  type SetupData,
  type VolunteerFixture,
  volunteersOfUnit,
} from '../lib/data.ts';

/**
 * Call-out rush (spike profile only).
 *
 * The understaffed-shift email just went out and volunteers react at once:
 * 1. Opens the "Urgent Call-out" shift for tomorrow from the email.
 * 2. Waits 1–4 s, then tries to join it.
 * 3. Opens "My shifts", then waits 2–7 s before starting over.
 *
 * Each org has one call-out shift (in its Nord unit), with 10 spots. Users
 * are spread over all of them, and the Nord unit's volunteers race for the
 * same spots: joins after the shift is full are refused. Writes: joins.
 */
export function callOutJourney(data: SetupData) {
  const hot = data.units.filter((unit) => unit.callOutInstanceId);
  if (hot.length === 0) {
    return;
  }
  const vu = exec.vu.idInTest - 1;
  const unit = hot[vu % hot.length] as (typeof hot)[number];
  const candidates = volunteersOfUnit(unit.id);
  if (candidates.length === 0) {
    return;
  }
  const volunteer = candidates[
    Math.floor(vu / hot.length) % candidates.length
  ] as VolunteerFixture;
  const session = { cookie: volunteer.cookie };
  const instanceId = unit.callOutInstanceId as string;

  graphqlBatch(session, [
    { name: 'GetPublicShiftInstance', variables: { id: instanceId } },
    { name: 'GetMe' },
  ]);
  sleep(1 + Math.random() * 3);
  graphql(session, 'JoinShiftInstance', { instanceId });
  graphql(session, 'GetMyShiftInstances', { limit: 15 });
  sleep(2 + Math.random() * 5);
}
