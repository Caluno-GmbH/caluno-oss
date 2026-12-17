import { type Browser, expect, type Page } from '@playwright/test';
import { API_URL, BASE_URL } from '../pages/AuthPage';
import { LoginPage } from '../pages/LoginPage';

// Testing seed (apps/backend/src/database/fixtures.ts) accounts. member07-09
// are not used by other specs, so seat offers here never collide with them.
export const SEED_PASSWORD = 'abcd1234';
export const ADMIN_EMAIL = 'demo+testing_admin@caluno.org';
export const memberEmail = (n: number) =>
  `demo+testing_member${String(n).padStart(2, '0')}@caluno.org`;

// Volunteer screens are checked at phone size.
export const PHONE_VIEWPORT = { width: 375, height: 812 };

export async function loginAs(
  browser: Browser,
  email: string,
  viewport = PHONE_VIEWPORT,
): Promise<Page> {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const login = new LoginPage(page);
  await login.goto();
  await login.login(email, SEED_PASSWORD);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), {
    timeout: 30_000,
    waitUntil: 'commit',
  });
  return page;
}

export async function graphql<T>(
  page: Page,
  query: string,
  variables?: Record<string, unknown>,
  orgUnitId?: string,
): Promise<T> {
  const response = await page.request.post(`${API_URL}/graphql`, {
    headers: orgUnitId ? { 'x-organization-unit-id': orgUnitId } : {},
    data: { query, variables },
  });
  const body = (await response.json()) as { data?: T; errors?: unknown[] };
  if (!response.ok() || body.errors) {
    throw new Error(
      `GraphQL failed: ${JSON.stringify(body.errors ?? response.status())}`,
    );
  }
  return body.data as T;
}

export async function adminOrgUnitId(adminPage: Page): Promise<string> {
  await adminPage.goto(`${BASE_URL}/en/admin`, { waitUntil: 'load' });
  await adminPage.waitForURL(/\/en\/admin\/[^/]+/, { timeout: 20_000 });
  const orgUId = new URL(adminPage.url()).pathname.split('/')[3];
  if (!orgUId) throw new Error('Missing org unit id from admin URL');
  return orgUId;
}

export interface SeededOccurrence {
  shiftId: string;
  instanceId: string;
  title: string;
}

/**
 * One-off assignment with a single place, starting in about 26 hours: late
 * enough to offer the place (more than 5 h), early enough to count as short
 * notice (less than 48 h).
 */
export async function createSingleSeatOccurrence(
  adminPage: Page,
  orgUnitId: string,
  titlePrefix: string,
): Promise<SeededOccurrence> {
  const startsAt = new Date(Date.now() + 26 * 3600_000);
  startsAt.setUTCMinutes(0, 0, 0);
  const endsAt = new Date(startsAt.getTime() + 3600_000);
  const title = `${titlePrefix} ${Date.now()}`;

  const { createShift } = await graphql<{ createShift: { id: string } }>(
    adminPage,
    `mutation ($input: CreateShiftInput!) { createShift(input: $input) { id } }`,
    {
      input: {
        title,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        maxVolunteers: 1,
        visibility: 'ALL_MEMBERS',
      },
    },
    orgUnitId,
  );
  const { shiftInstances } = await graphql<{
    shiftInstances: Array<{ id: string }>;
  }>(
    adminPage,
    'query ($shiftId: ID!) { shiftInstances(shiftId: $shiftId) { id } }',
    { shiftId: createShift.id },
    orgUnitId,
  );
  const instanceId = shiftInstances[0]?.id;
  if (!instanceId) throw new Error('Created shift has no occurrence');
  return { shiftId: createShift.id, instanceId, title };
}

export async function joinViaApi(page: Page, instanceId: string) {
  const { joinShiftInstance } = await graphql<{
    joinShiftInstance: { status: string };
  }>(
    page,
    'mutation ($instanceId: String!) { joinShiftInstance(instanceId: $instanceId) { status } }',
    { instanceId },
  );
  expect(joinShiftInstance.status).toBe('JOINED');
}

export async function inviteStatuses(
  adminPage: Page,
  orgUnitId: string,
  instanceId: string,
): Promise<Array<{ email: string; status: string }>> {
  const { shiftInstance } = await graphql<{
    shiftInstance: {
      invites: Array<{ status: string; user: { email: string } }>;
    };
  }>(
    adminPage,
    'query ($id: ID!) { shiftInstance(id: $id) { invites { status user { email } } } }',
    { id: instanceId },
    orgUnitId,
  );
  return shiftInstance.invites.map((i) => ({
    email: i.user.email,
    status: i.status,
  }));
}

export const occurrenceUrl = (o: SeededOccurrence) =>
  `${BASE_URL}/en/shifts/${o.shiftId}?instanceId=${o.instanceId}`;
