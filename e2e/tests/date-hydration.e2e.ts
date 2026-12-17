import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { BASE_URL } from '../pages/AuthPage';
import { LoginPage } from '../pages/LoginPage';

// Needs the e2e seed (`bun run --cwd apps/backend db:fixtures:e2e`), like the
// other specs that log in as `demo+testing_*` accounts.
//
// Run against a deployed environment (containers run in UTC) or a local
// frontend started with `TZ=UTC`, so the server zone differs from the browser.
//
// Dates must render identically on the server (UTC, Node ICU) and in the
// browser (any zone, its own ICU), otherwise React reports a hydration
// mismatch. Each browser zone below differs from the server's; the browser
// clock is also moved to just after Berlin midnight on the next day, so any
// render-time `new Date()` would disagree with the server's request time.
const MEMBER_EMAIL = 'demo+testing_member02@caluno.org';
const MEMBER_PASSWORD = 'abcd1234';
const PUBLIC_EVENT_ID = '579c7351-933b-4a32-9678-37aee42649d6';
const EVENT_ASSISTANCE_SHIFT_ID = 'b13bdd59-9965-49c2-84be-7c943c6d8a79';

const TIME_ZONES = ['Europe/Berlin', 'America/New_York', 'Asia/Tokyo'];
const LOCALES = ['de', 'en'] as const;

const PAGES = [
  '/',
  '/my-shifts',
  `/shifts/${EVENT_ASSISTANCE_SHIFT_ID}`,
  `/events/${PUBLIC_EVENT_ID}`,
];

// Dev builds spell the error out; production builds (staging) only report
// the minified React error codes 418 (text), 423 and 425.
const HYDRATION_ERROR =
  /hydrat|did not match|server rendered (html|text) didn't match|text content does not match|Minified React error #(418|423|425)/i;

/** Just after Berlin midnight on the day after today (Berlin). */
function nextBerlinDayJustAfterMidnight(): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const berlinMidnightUtc = new Date(`${parts}T00:00:00.000Z`);
  // 23:00Z on today's Berlin date is 00:00 (winter) or 01:00 (summer) Berlin
  // the next day.
  return new Date(berlinMidnightUtc.getTime() + 23 * 3600_000);
}

/**
 * Moves `Date.now()` and `new Date()` to `time` while the clock keeps running.
 *
 * Not `page.clock.install`: it swaps `Date` for a fake class, so
 * `@date-fns/tz`'s `TZDate` (which extends `Date`) loses its zone handling and
 * dates render in the browser zone. That reported a hydration mismatch in every
 * non-Berlin zone that the app does not have. A Proxy keeps the real `Date`
 * prototype chain, so subclasses behave as in production.
 */
async function shiftBrowserClock(page: Page, time: Date): Promise<void> {
  await page.addInitScript((target: number) => {
    const RealDate = Date;
    const offset = target - RealDate.now();
    window.Date = new Proxy(RealDate, {
      construct(Target, args, newTarget) {
        const fixed = args.length === 0 ? [RealDate.now() + offset] : args;
        return Reflect.construct(Target, fixed, newTarget);
      },
      get(Target, prop, receiver) {
        if (prop === 'now') return () => RealDate.now() + offset;
        return Reflect.get(Target, prop, receiver);
      },
    });
  }, time.getTime());
}

function collectHydrationErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && HYDRATION_ERROR.test(message.text())) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    if (HYDRATION_ERROR.test(error.message)) errors.push(error.message);
  });
  return errors;
}

test.describe('dates hydrate without mismatch', () => {
  let authState: Awaited<ReturnType<BrowserContext['storageState']>>;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const login = new LoginPage(page);
    await login.goto();
    await login.login(MEMBER_EMAIL, MEMBER_PASSWORD);
    await page.waitForURL((url) => !url.pathname.endsWith('/login'));
    authState = await context.storageState();
    await context.close();
  });

  for (const timezoneId of TIME_ZONES) {
    test(`no hydration errors with the browser in ${timezoneId}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        timezoneId,
        storageState: authState,
      });
      try {
        const page = await context.newPage();
        await shiftBrowserClock(page, nextBerlinDayJustAfterMidnight());
        const errors = collectHydrationErrors(page);

        for (const locale of LOCALES) {
          for (const path of PAGES) {
            await page.goto(`${BASE_URL}/${locale}${path}`, {
              waitUntil: 'load',
            });
            await expect(page.locator('main, h1').first()).toBeVisible();
            await page.waitForLoadState('networkidle').catch(() => {});
          }
        }

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
