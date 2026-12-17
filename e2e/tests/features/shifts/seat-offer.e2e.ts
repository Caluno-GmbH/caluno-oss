import { expect, type Page, test } from '@playwright/test';
import { BASE_URL } from '../../../pages/AuthPage';
import {
  ADMIN_EMAIL,
  adminOrgUnitId,
  createSingleSeatOccurrence,
  inviteStatuses,
  joinViaApi,
  loginAs,
  memberEmail,
  occurrenceUrl,
  type SeededOccurrence,
} from '../../../utils/seat-offer';

// VOLI-1203. Depends on the Testing seed (`bun run db:fixtures:e2e`); each run
// creates its own single-place assignment, so reruns do not interfere.
const OFFERER = memberEmail(7);
const TAKER = memberEmail(8);

async function openCancelChoice(page: Page) {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText(/^Can't make it on/)).toBeVisible();
  return dialog;
}

test.describe
  .serial('seat offer instead of cancelling', () => {
    let occurrence: SeededOccurrence;
    let orgUnitId: string;
    let admin: Page;
    let offerer: Page;

    test.beforeAll(async ({ browser }) => {
      admin = await loginAs(browser, ADMIN_EMAIL, { width: 1280, height: 720 });
      orgUnitId = await adminOrgUnitId(admin);
      occurrence = await createSingleSeatOccurrence(
        admin,
        orgUnitId,
        'E2E Seat Offer',
      );
      offerer = await loginAs(browser, OFFERER);
      await joinViaApi(offerer, occurrence.instanceId);
    });

    test.afterAll(async () => {
      await admin?.context().close();
      await offerer?.context().close();
    });

    test('a joined volunteer offers the place and stays planned in #test', async () => {
      await offerer.goto(occurrenceUrl(occurrence));
      const dialog = await openCancelChoice(offerer);
      await dialog.getByRole('button', { name: /^Offer your place/ }).click();

      await expect(
        offerer.getByRole('heading', { name: 'Your place is offered' }),
      ).toBeVisible();
      await offerer.getByRole('button', { name: 'Done' }).click();

      await expect(
        offerer.getByRole('button', { name: 'Withdraw offer' }),
      ).toBeVisible();
      await expect(offerer.getByText('1 of 1')).toBeVisible();
      expect(
        await inviteStatuses(admin, orgUnitId, occurrence.instanceId),
      ).toContainEqual({ email: OFFERER, status: 'JOINED' });
    });

    test('the volunteer withdraws the offer and is planned as before #test', async () => {
      await offerer.getByRole('button', { name: 'Withdraw offer' }).click();
      await expect(offerer.getByText('Offer withdrawn')).toBeVisible();
      await expect(
        offerer.getByRole('button', { name: 'Cancel', exact: true }),
      ).toBeVisible();
      await expect(
        offerer.getByRole('button', { name: 'Withdraw offer' }),
      ).toHaveCount(0);

      // Offer again for the takeover below.
      const dialog = await openCancelChoice(offerer);
      await dialog.getByRole('button', { name: /^Offer your place/ }).click();
      await offerer.getByRole('button', { name: 'Done' }).click();
      await expect(
        offerer.getByRole('button', { name: 'Withdraw offer' }),
      ).toBeVisible();
    });

    test('discovery shows the offered place without names #test', async ({
      browser,
    }) => {
      const taker = await loginAs(browser, TAKER);
      await taker.goto(`${BASE_URL}/en/discover`);
      const header = taker.locator(`a[href*="${occurrence.instanceId}"]`, {
        hasText: 'Someone is looking for a replacement. Can you take over?',
      });
      await expect(header).toBeVisible({ timeout: 30_000 });
      await expect(header).not.toContainText('member');
      await taker.context().close();
    });

    test('another volunteer takes over the full assignment #test', async ({
      browser,
    }) => {
      const taker = await loginAs(browser, TAKER);
      await taker.goto(occurrenceUrl(occurrence));
      await expect(taker.getByText(/1 to take over/)).toBeVisible();
      await taker.getByRole('button', { name: 'Take over the place' }).click();
      await expect(
        taker.getByRole('heading', { name: "You're in!" }),
      ).toBeVisible();
      await taker.context().close();

      const statuses = await inviteStatuses(
        admin,
        orgUnitId,
        occurrence.instanceId,
      );
      expect(statuses).toContainEqual({ email: TAKER, status: 'JOINED' });
      expect(statuses).toContainEqual({
        email: OFFERER,
        status: 'VOLUNTEER_CANCELLED',
      });
      expect(statuses.filter((s) => s.status === 'JOINED')).toHaveLength(1);
    });

    test('cancelling still works inside 48 hours #test', async ({
      browser,
    }) => {
      const taker = await loginAs(browser, TAKER);
      await taker.goto(occurrenceUrl(occurrence));
      const dialog = await openCancelChoice(taker);
      await dialog
        .getByRole('button', { name: /^Cancel You definitely/ })
        .click();
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

      await expect(
        taker.getByRole('heading', { name: 'You cancelled' }),
      ).toBeVisible();
      // Contact box when the org has phone/email, else the extra sentence.
      await expect(
        taker.getByText(/very short notice|such short notice/).first(),
      ).toBeVisible();
      await taker.context().close();

      expect(
        await inviteStatuses(admin, orgUnitId, occurrence.instanceId),
      ).toContainEqual({ email: TAKER, status: 'VOLUNTEER_CANCELLED' });
    });
  });
