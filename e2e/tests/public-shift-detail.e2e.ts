import { expect, type Page, test } from '@playwright/test';
import { API_URL, BASE_URL } from '../pages/AuthPage';
import { LoginPage } from '../pages/LoginPage';
import { ShiftsPage } from '../pages/shifts/ShiftsPage';

const EVENT_ASSISTANCE_SHIFT_ID = 'b13bdd59-9965-49c2-84be-7c943c6d8a79';
const UNKNOWN_SHIFT_ID = '00000000-0000-0000-0000-000000000000';
// Mon/Tue/Wed series seeded three weeks in the past (Testing seed).
const PAST_SERIES_SHIFT_ID = '3ea18817-fad0-490a-9541-fad001421098';

// Event Assistance is open (ALL_MEMBERS) and pinned in the Testing seed.
// Invite-only coverage creates a fresh INVITED_MEMBERS shift as the e2e admin
// instead of looking up a seeded row by title (those rows do not pin a UUID).
const ADMIN_EMAIL = 'demo+testing_admin@caluno.org';
const ADMIN_PASSWORD = 'abcd1234';

async function adminGraphql<T>(
  page: Page,
  orgUnitId: string,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const response = await page.request.post(`${API_URL}/graphql`, {
    headers: { 'x-organization-unit-id': orgUnitId },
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

const startOfTodayBerlin = (): Date => {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
  }).format(new Date()); // yyyy-mm-dd
  // Midnight Berlin is at most 2h before midnight UTC; comparing against
  // UTC midnight minus 2h keeps "yesterday" occurrences safely in the past.
  return new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 2 * 3600_000);
};

test.describe('public shift detail page', () => {
  test('renders shift title and org name', async ({ page }) => {
    await page.goto(`${BASE_URL}/en/shifts/${EVENT_ASSISTANCE_SHIFT_ID}`);
    await expect(page.locator('h1')).toContainText('Event Assistance');
    await expect(page.getByRole('link', { name: 'Testing' })).toBeVisible();
  });

  test('shows event badge when shift is part of an event', async ({ page }) => {
    await page.goto(`${BASE_URL}/en/shifts/${EVENT_ASSISTANCE_SHIFT_ID}`);
    await expect(
      page.getByRole('link', { name: /public test event/i }),
    ).toBeVisible();
  });

  // Logged-out visitors cannot tell "missing" from "not visible to them", so
  // the page sends them to sign-in with a return path (see ab2301761).
  test('redirects logged-out visitors to login for unknown shift', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/en/shifts/${UNKNOWN_SHIFT_ID}`);
    await expect(page).toHaveURL(
      new RegExp(
        `/en/login\\?redirectTo=${encodeURIComponent(`/shifts/${UNKNOWN_SHIFT_ID}`)}`,
      ),
    );
    await expect(
      page.getByRole('heading', { name: 'Sign in', level: 1 }),
    ).toBeVisible();
  });

  // Invite-only shifts are members-only (425b1b404): logged-out visitors are
  // sent to sign-in and return to the shift afterwards.
  test('redirects logged-out visitors to login for invite-only shift', async ({
    page,
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const login = new LoginPage(adminPage);
    await login.goto();
    await login.login(ADMIN_EMAIL, ADMIN_PASSWORD);
    await adminPage.waitForURL(/\/en\/?$/, { timeout: 15_000 });

    await adminPage.goto(`${BASE_URL}/en/admin`, { waitUntil: 'load' });
    await adminPage.waitForURL(/\/en\/admin\/[^/]+/, { timeout: 20_000 });
    const orgUId = new URL(adminPage.url()).pathname.split('/')[3];

    const shifts = new ShiftsPage(adminPage);
    await shifts.goto(orgUId);
    await shifts.openCreateForm();
    const shiftId = await shifts.createShift({
      name: `E2E Invite-Only Public Detail ${Date.now()}`,
      startTime: '20:00',
      endTime: '23:00',
      recurrence: 'Does not repeat',
      openShift: false,
    });
    expect(shiftId, 'created invite-only shift should have an id').not.toBe('');
    await adminContext.close();

    await page.goto(`${BASE_URL}/en/shifts/${shiftId}`);
    await expect(page).toHaveURL(
      new RegExp(
        `/en/login\\?redirectTo=${encodeURIComponent(`/shifts/${shiftId}`)}`,
      ),
    );
  });

  test('opens a past occurrence of a recurring shift read-only #test', async ({
    page,
    browser,
  }) => {
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const login = new LoginPage(adminPage);
    await login.goto();
    await login.login(ADMIN_EMAIL, ADMIN_PASSWORD);
    await adminPage.waitForURL(/\/en\/?$/, { timeout: 15_000 });
    await adminPage.goto(`${BASE_URL}/en/admin`, { waitUntil: 'load' });
    await adminPage.waitForURL(/\/en\/admin\/[^/]+/, { timeout: 20_000 });
    const orgUId = new URL(adminPage.url()).pathname.split('/')[3];
    if (!orgUId) throw new Error('Missing org unit id from admin URL');

    const { shiftInstances } = await adminGraphql<{
      shiftInstances: Array<{ id: string; actualStartsAt: string }>;
    }>(
      adminPage,
      orgUId,
      'query ($shiftId: ID!) { shiftInstances(shiftId: $shiftId) { id actualStartsAt } }',
      { shiftId: PAST_SERIES_SHIFT_ID },
    );
    await adminContext.close();

    const cutoff = startOfTodayBerlin().getTime();
    const past = shiftInstances
      .filter((i) => new Date(i.actualStartsAt).getTime() < cutoff)
      .sort(
        (a, b) =>
          new Date(b.actualStartsAt).getTime() -
          new Date(a.actualStartsAt).getTime(),
      )[0];
    expect(past, 'seeded series should have a past occurrence').toBeDefined();
    if (!past) return;

    await page.goto(
      `${BASE_URL}/en/shifts/${PAST_SERIES_SHIFT_ID}?instanceId=${past.id}`,
    );

    // The app renders English dates in en-GB order ("Tue 1 December").
    const expectedDate = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      timeZone: 'Europe/Berlin',
    }).format(new Date(past.actualStartsAt));
    await expect(page.getByText(expectedDate, { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        'This date is in the past. Signing up is no longer possible.',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /sign up for/i }),
    ).toHaveCount(0);
  });
});
