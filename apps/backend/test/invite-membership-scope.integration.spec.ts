import 'reflect-metadata';
import {
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import type { Database } from '../src/database/database.module';
import * as schema from '../src/database/schema';
import { ShiftInviteStatus, ShiftVisibility } from '../src/shift/enums';
import { ShiftService } from '../src/shift/shift.service';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { graphqlRequest } from './helpers/graphql-request';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const CREATE_SHIFT = `
  mutation CreateShift($input: CreateShiftInput!) {
    createShift(input: $input) { id }
  }
`;

const UPDATE_SHIFT_MEMBERS = `
  mutation UpdateMembers($instanceId: String!, $memberIds: [String!]!) {
    updateMembersForShiftInstance(instanceId: $instanceId, memberIds: $memberIds) { id }
  }
`;

const CREATE_EVENT = `
  mutation CreateEvent($input: CreateEventInput!) {
    createEvent(input: $input) { id }
  }
`;

const INVITE_TO_EVENT = `
  mutation InviteMembers($eventId: ID!, $memberIds: [String!]!) {
    inviteMembersToEvent(eventId: $eventId, memberIds: $memberIds) { id }
  }
`;

describe('invites are limited to members of the unit or an ancestor', () => {
  let app: INestApplication;
  let db: Database;
  let unitBId: string;
  let orgBId: string;
  let factories: typeof import('./factories/index.js');
  let orgFactories: typeof import('./factories/org.factory.js');

  beforeAll(async () => {
    factories = await import('./factories/index.js');
    orgFactories = await import('./factories/org.factory.js');
    const context = await getGraphqlTestContext();
    app = context.app;
    db = context.db;
    unitBId = context.organizationUnitId;
    orgBId = context.organizationId;
  });

  const createMemberOfOtherOrg = async () => {
    const orgA = await orgFactories.createOrganizationWithType(
      db,
      `Org A ${crypto.randomUUID()}`,
    );
    const unitA = await orgFactories.createUnit(db, {
      organizationId: orgA.organization.id,
      typeId: orgA.type.id,
      name: `Unit A ${crypto.randomUUID()}`,
    });
    const user = await factories.createUser(db);
    await orgFactories.addMembership(db, user.id, unitA.id);
    return user;
  };

  const request = (
    query: string,
    variables: Record<string, unknown>,
    headerUnitId = unitBId,
  ) =>
    graphqlRequest<Record<string, { id: string } | null>>(app, {
      query,
      variables,
      headers: { 'x-organization-unit-id': headerUnitId },
    });

  const shiftInput = (invitedMemberIds: string[]) => ({
    title: `Invite Scope Shift ${crypto.randomUUID()}`,
    startsAt: '2030-01-01T08:00:00.000Z',
    endsAt: '2030-01-01T10:00:00.000Z',
    visibility: 'INVITED_MEMBERS',
    invitedMemberIds,
  });

  const eventInput = (invitedMemberIds: string[]) => ({
    title: `Invite Scope Event ${crypto.randomUUID()}`,
    startsAt: '2030-01-01T08:00:00.000Z',
    endsAt: '2030-01-01T18:00:00.000Z',
    invitedMemberIds,
  });

  it('rejects createShift inviting a member of another organization', async () => {
    const outsider = await createMemberOfOtherOrg();
    const input = shiftInput([outsider.id]);

    const response = await request(CREATE_SHIFT, { input });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    const shift = await db.query.shifts.findFirst({
      where: { title: input.title },
    });
    expect(shift).toBeUndefined();
  });

  it('rejects updateMembersForShiftInstance adding a member of another organization', async () => {
    const outsider = await createMemberOfOtherOrg();
    const shift = await factories.createShift(db, {
      organizationUnitId: unitBId,
      visibility: ShiftVisibility.INVITED_MEMBERS,
    });
    const instance = await db.query.shiftInstances.findFirst({
      where: { masterId: shift.id },
    });
    if (!instance) throw new Error('Expected a shift instance');

    const response = await request(UPDATE_SHIFT_MEMBERS, {
      instanceId: instance.id,
      memberIds: [outsider.id],
    });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    const invites = await db.query.shiftInstanceInvites.findMany({
      where: { userId: outsider.id },
    });
    expect(invites).toHaveLength(0);
  });

  it('rejects createEvent inviting a member of another organization', async () => {
    const outsider = await createMemberOfOtherOrg();
    const input = eventInput([outsider.id]);

    const response = await request(CREATE_EVENT, { input });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    const event = await db.query.events.findFirst({
      where: { title: input.title },
    });
    expect(event).toBeUndefined();
  });

  it('rejects inviteMembersToEvent for a member of another organization', async () => {
    const outsider = await createMemberOfOtherOrg();
    const event = await factories.createEvent(db, {
      organizationUnitId: unitBId,
    });

    const response = await request(INVITE_TO_EVENT, {
      eventId: event.id,
      memberIds: [outsider.id],
    });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    const invites = await db.query.eventInvites.findMany({
      where: { userId: outsider.id },
    });
    expect(invites).toHaveLength(0);
  });

  it('rejects the whole batch when one invitee is not a member', async () => {
    const outsider = await createMemberOfOtherOrg();
    const member = await factories.createUser(db);
    await orgFactories.addMembership(db, member.id, unitBId);
    const event = await factories.createEvent(db, {
      organizationUnitId: unitBId,
    });

    const response = await request(INVITE_TO_EVENT, {
      eventId: event.id,
      memberIds: [member.id, outsider.id],
    });

    expect(response.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    const invites = await db.query.eventInvites.findMany({
      where: { eventId: event.id },
    });
    expect(invites).toHaveLength(0);
  });

  it('allows inviting a member of an ancestor unit from a child unit', async () => {
    const unitB = await db.query.organizationUnits.findFirst({
      where: { id: unitBId },
    });
    if (!unitB) throw new Error('Expected header unit');
    const childUnit = await orgFactories.createUnit(db, {
      organizationId: orgBId,
      typeId: unitB.typeId,
      name: `Child ${crypto.randomUUID()}`,
      parentId: unitBId,
    });
    const ancestorMember = await factories.createUser(db);
    await orgFactories.addMembership(db, ancestorMember.id, unitBId);

    const response = await request(
      CREATE_SHIFT,
      { input: shiftInput([ancestorMember.id]) },
      childUnit.id,
    );

    expect(response.errors).toBeUndefined();
    expect(response.data?.createShift?.id).toBeDefined();
  });

  it('lets a member join a shift whose invite list holds a former member', async () => {
    const formerMember = await createMemberOfOtherOrg();
    const shift = await factories.createShift(db, {
      organizationUnitId: unitBId,
      visibility: ShiftVisibility.ALL_MEMBERS,
    });
    // Stale series invite with no active instance invite, as left behind when
    // someone leaves an ancestor unit.
    await db.insert(schema.shiftInvites).values({
      shiftId: shift.id,
      userId: formerMember.id,
      status: ShiftInviteStatus.VOLUNTEER_REJECTED,
    });
    const joiner = await factories.createUser(db);
    await orgFactories.addMembership(db, joiner.id, unitBId);

    await app.get(ShiftService).joinShift(joiner.id, shift.id);

    const joinerInvite = await db.query.shiftInvites.findFirst({
      where: { shiftId: shift.id, userId: joiner.id },
    });
    expect(joinerInvite?.status).toBe(ShiftInviteStatus.JOINED);
  });
});
