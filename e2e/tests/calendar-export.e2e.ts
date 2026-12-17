import { expect, test } from '@playwright/test';
import { BASE_URL } from '../pages/AuthPage';
import { LoginPage } from '../pages/LoginPage';

// Depends on the e2e seed (apps/backend/src/database/fixtures.ts,
// `bun run db:fixtures:e2e`); run with E2E_BASE_URL=http://localhost:3000.
const MEMBER_EMAIL = 'demo+testing_member02@caluno.org';
const MEMBER_PASSWORD = 'abcd1234';

test.describe('calendar export', () => {
  test('refuses anonymous downloads', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/api/calendar/my-dates`);
    expect(res.status()).toBe(401);
  });

  test('serves a signed-in volunteer their dates as .ics', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    const res = await login.login(MEMBER_EMAIL, MEMBER_PASSWORD);
    expect(res.ok()).toBe(true);

    const download = await page.request.get(
      `${BASE_URL}/api/calendar/my-dates?locale=en`,
    );
    expect(download.status()).toBe(200);
    expect(download.headers()['content-type']).toContain('text/calendar');
    expect(download.headers()['content-disposition']).toContain('.ics');
    const body = await download.text();
    expect(body.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(body).toContain('METHOD:PUBLISH');
  });
});
