/**
 * Shared helpers for browser QA scripts (pnpm qa:smoke and the qa agent's throwaway scripts).
 *
 *   import { launch, signIn, scrollGlitches, BASE } from '../scripts/qa-lib.mjs';
 *   const browser = await launch();
 *   const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
 *   await signIn(page);
 *   console.log(await scrollGlitches(page)); // [] when fine
 */
import { chromium } from 'playwright';
import { policyPdf } from './demo-policy.mjs';

export const BASE = (process.env.QA_BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');

/**
 * Chromium with **visible scrollbars**. Headless Chromium hides them by default
 * (--hide-scrollbars), so double-scrollbar and overflow bugs don't show in screenshots.
 */
export function launch(options = {}) {
  return chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'], ...options });
}

/** Signs in with QA_EMAIL / QA_PASSWORD, or the demo account. */
export async function signIn(page) {
  await page.goto(`${BASE}/sign-in`);
  if (process.env.QA_EMAIL && process.env.QA_PASSWORD) {
    await page.getByLabel('Email').fill(process.env.QA_EMAIL);
    await page.locator('input[autocomplete="current-password"]').fill(process.env.QA_PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  } else {
    await page.getByRole('button', { name: /demo account/i }).click();
  }
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 15_000 });
}

/**
 * Scroll containers that scroll by only a few pixels — the signature of a double scrollbar or an
 * off-by-border height (e.g. a dialog 2px taller than its max-height). Measured, not eyeballed.
 * Returns [] when there are none.
 */
export function scrollGlitches(page, maxPx = 6) {
  return page.evaluate((max) => {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      for (const [axis, overflow, size, client] of [
        ['vertical', s.overflowY, el.scrollHeight, el.clientHeight],
        ['horizontal', s.overflowX, el.scrollWidth, el.clientWidth],
      ]) {
        const extra = size - client;
        if (
          (overflow === 'auto' || overflow === 'scroll') &&
          client > 0 &&
          extra > 0 &&
          extra <= max
        ) {
          const name =
            el.tagName.toLowerCase() +
            (el.getAttribute('aria-label')
              ? `[aria-label="${el.getAttribute('aria-label')}"]`
              : '') +
            (typeof el.className === 'string' && el.className
              ? `.${el.className.split(' ').slice(0, 3).join('.')}`
              : '');
          out.push(`${axis} scroll of only ${extra}px on <${name}> (likely a double scrollbar)`);
        }
      }
    }
    return out;
  }, maxPx);
}

/**
 * Makes the open page believe a newer version of the site was released, then comes back to the
 * tab, so it shows its "new version" message. Call `page.clock.install()` before opening the page.
 */
export async function releaseNewVersion(page) {
  const home = `${BASE}/`;
  await page.route(home, async (route) => {
    if (route.request().resourceType() !== 'fetch') return route.fallback();
    const response = await route.fetch();
    const newer = '<script type="module" src="/assets/index-newer.js"></script></head>';
    await route.fulfill({
      response,
      body: (await response.text()).replace('</head>', newer),
    });
  });
  // The page looks at most once a minute.
  await page.clock.fastForward('02:00');
  const looked = page.waitForResponse(home);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await looked;
  await page.waitForTimeout(300);
  await page.unroute(home);
}

/** In an open Add document form: attaches an invented insurance policy and fills the form in from it. */
export async function fillFromPolicy(page) {
  const form = page.getByRole('dialog', { name: 'Add document' });
  await form.getByRole('radio', { name: 'Travel insurance' }).click();
  await form.locator('input[type=file]').setInputFiles({
    name: 'policy.pdf',
    mimeType: 'application/pdf',
    buffer: policyPdf(),
  });
  await form.getByRole('button', { name: 'Fill in from this file' }).click();
  await form.getByText(/^Filled in:/).waitFor();
}

/** The demo data's ids, so paths can use :trip, :laterTrip, :booking and the rest. */
export async function discover(page) {
  return page.evaluate(async () => {
    const q = (query, variables) =>
      fetch('/graphql', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      }).then((r) => r.json());
    const trips = (await q('{ trips { id name } }')).data?.trips ?? [];
    const trip = trips[0]?.id ?? null;
    // The seed's later trip, for what Lisbon can't show.
    const laterTrip = trips.find((t) => t.name === 'Tel Aviv weekend')?.id ?? null;
    const found = trip
      ? (
          await q(
            'query($id: ID!) { trip(id: $id) { bookings { id } expenses { id isSettlement } days { id activities { id link description booking { id } replacedBooking { id } backups { id } } } privateDocuments { id isMine } } }',
            {
              id: trip,
            },
          )
        ).data?.trip
      : null;
    const booking = found?.bookings[0]?.id ?? null;
    const expense = found?.expenses.find((e) => !e.isSettlement)?.id ?? null;
    // An activity with notes and a link, and backups when one has those too, so its sheet shows them.
    const planned = found?.days.flatMap((d) => d.activities) ?? [];
    const full = planned.filter((a) => a.link && a.description);
    const activity = (full.find((a) => a.backups.length) ?? full[0] ?? planned[0])?.id ?? null;
    // A booked activity's backup, which also says what a switch does to the booking.
    const backed = planned.filter((a) => a.backups.length);
    const backup = (backed.find((a) => a.booking) ?? backed[0])?.backups[0]?.id ?? null;
    // One done instead of something booked, which leads to that booking.
    const replaced = planned.find((a) => a.replacedBooking)?.id ?? null;
    // A private document of the demo account's own, so its Edit shows.
    const document = found?.privateDocuments.find((d) => d.isMine)?.id ?? null;
    const today = found?.days[2]?.id ?? null;
    // Tomorrow: the seed puts today third.
    const day = found?.days[3]?.id ?? null;
    // The demo forecast's storm falls on the day after it.
    const stormDay = found?.days[4]?.id ?? null;
    return {
      trip,
      laterTrip,
      booking,
      expense,
      activity,
      backup,
      replaced,
      day,
      stormDay,
      today,
      document,
    };
  });
}

/** Types wrong passwords on the sign-in page until Ogdan asks to wait. An invented email each time. */
export async function wrongPasswords(page) {
  await page.locator('input[type=email]').fill(`guess-${Date.now()}@example.com`);
  for (let i = 0; i < 6; i++) {
    await page.locator('input[type=password]').fill(`wrong-password-${i}`);
    const answered = page.waitForResponse((r) => r.url().includes('/graphql'));
    await page.keyboard.press('Enter');
    await answered;
    await page.waitForTimeout(200);
  }
}
