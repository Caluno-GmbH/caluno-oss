import { graphqlBatch, view } from '../lib/client.ts';
import { pickRandom, type SetupData } from '../lib/data.ts';
import { think } from '../lib/time.ts';

/**
 * Anonymous visitor (10% of users).
 *
 * Someone who isn't signed in opens a random organization's public page,
 * with its public shifts and events, then pauses 5–15 s.
 *
 * Writes: none.
 */
export function visitorJourney(data: SetupData) {
  const unit = pickRandom(data.units);
  const session = {};

  view(session, `/orgs/${unit.id}`, () =>
    graphqlBatch(session, [
      { name: 'GetPublicOrganizationUnit', variables: { id: unit.id } },
      {
        name: 'GetPublicShiftsByOrganizationUnit',
        variables: { organizationUnitId: unit.id },
      },
      {
        name: 'GetPublicEventsByOrganizationUnit',
        variables: { organizationUnitId: unit.id },
      },
    ]),
  );
  think();
}
