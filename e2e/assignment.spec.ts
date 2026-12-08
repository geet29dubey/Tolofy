import { expect, type Page, test } from '@playwright/test';
import { tid } from './helpers';

/** Collector assignment, in the sample mode (Home build: npm run e2e:home). */
test.skip(process.env.E2E_FEATURE_HOME !== 'true', 'Tolofy Home is switched off in this build');

const KEY = 'tolofy.devHome.v2';

async function signIn(page: Page, phone: string) {
  await page.goto('/');
  await Promise.race([tid(page, 'choose-en').waitFor(), tid(page, 'phone-input').waitFor()]);
  if (await tid(page, 'choose-en').isVisible()) await tid(page, 'choose-en').click(); // remembered after a sign-out
  await tid(page, 'phone-input').fill(phone);
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
}

async function household(page: Page, phone: string, name: string) {
  await signIn(page, phone);
  await tid(page, 'account-household').click();
  await tid(page, 'hh-name').fill(name);
  await tid(page, 'hh-address').fill('Flat 3, Lake View');
  await tid(page, 'hh-pincode').fill('110092');
  await tid(page, 'hh-locality').fill('Shahdara');
  await tid(page, 'household-save').click();
  await expect(tid(page, 'hh-sell-paper')).toBeVisible();
}

async function book(page: Page) {
  await tid(page, 'hh-sell-paper').click();
  await tid(page, 'grade-gatta').click();
  await tid(page, 'hh-kg').fill('12');
  await tid(page, 'hh-add').click();
  await tid(page, 'hh-slot-0').click();
  await tid(page, 'hh-request').click();
  await expect(tid(page, 'hh-state')).toHaveText('Collector assigned');
}

/** Moves the latest sample pickup in time and state, standing in for the clock and the collector's own app. */
async function shift(page: Page, patch: { state?: string; startMinutesFromNow: number }) {
  await page.evaluate(([key, p]) => {
    const st = JSON.parse(localStorage.getItem(key)!);
    const pk = st.pickups[st.pickups.length - 1];
    const start = Date.now() + p.startMinutesFromNow * 60_000;
    pk.windowStart = new Date(start).toISOString();
    pk.windowEnd = new Date(start + 120 * 60_000).toISOString();
    if (p.state) pk.state = p.state;
    localStorage.setItem(key, JSON.stringify(st));
  }, [KEY, patch] as const);
  await page.reload();
}

test('a booked slot gets a collector; the number stays masked until confirmed and near the window', async ({ page }) => {
  await household(page, '9876577771', 'Kapoor family');
  await book(page);
  await expect(tid(page, 'hh-collector')).toContainText('Ramesh (sample)');
  await expect(tid(page, 'hh-phone')).toContainText('+91 ••••• •••01');
  await expect(tid(page, 'hh-show-number')).toHaveCount(0);
  await expect(tid(page, 'hh-arrival')).toContainText(/Today|Tomorrow|\d/);

  // Confirmed but still hours away: still masked.
  await shift(page, { state: 'confirmed', startMinutesFromNow: 180 });
  await expect(tid(page, 'hh-state')).toHaveText('Collector confirmed');
  await expect(tid(page, 'hh-show-number')).toHaveCount(0);

  // Within 30 minutes of the window: the number can be shown.
  await shift(page, { startMinutesFromNow: 20 });
  await tid(page, 'hh-show-number').click();
  await expect(tid(page, 'hh-phone')).toContainText('98000 00101');
  await expect(tid(page, 'hh-call')).toBeVisible();
});

test('a collector no-show reassigns the pickup to someone else', async ({ page }) => {
  await household(page, '9876577772', 'Bose family');
  await book(page);
  await expect(tid(page, 'hh-collector')).toContainText('Ramesh (sample)');
  await expect(tid(page, 'hh-no-show')).toHaveCount(0); // not before the window starts

  await shift(page, { state: 'confirmed', startMinutesFromNow: -40 });
  page.once('dialog', (d) => d.accept());
  await tid(page, 'hh-no-show').click();
  await expect(tid(page, 'hh-no-show-done')).toBeVisible();
  await expect(tid(page, 'hh-collector')).toContainText('Salim (sample)');
  await expect(tid(page, 'hh-state')).toHaveText('Collector assigned');
});

test('request a different collector needs a reason and moves the pickup', async ({ page }) => {
  await household(page, '9876577773', 'Iyer family');
  await book(page);
  await tid(page, 'hh-different').click();
  await expect(tid(page, 'hh-different-send')).toBeDisabled();
  await tid(page, 'hh-reason-timing').click();
  await tid(page, 'hh-different-send').click();
  await expect(tid(page, 'hh-collector')).toContainText('Salim (sample)');
});

test('a collector invite link makes them the household’s preferred collector', async ({ page }) => {
  // Collector: turn on household pickups and share an invite.
  await signIn(page, '9876577774');
  await tid(page, 'account-business').click();
  await tid(page, 'role-collector').click();
  await tid(page, 'roles-continue').click();
  await tid(page, 'profile-name').fill('Anil Kabadi');
  await tid(page, 'profile-pincode').fill('110092');
  await tid(page, 'profile-area').fill('Shahdara');
  await tid(page, 'grade-gatta').click();
  await tid(page, 'profile-save').click();
  for (let i = 0; i < 3; i++) await tid(page, 'intro-next').click();
  await page.goto('/home-pickups');
  await tid(page, 'hp-edit').click();
  await tid(page, 'hp-name').fill('Anil');
  await tid(page, 'hp-save').click();
  await expect(tid(page, 'partner-id')).toBeVisible();
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ body: 'whatsapp' }));
  const popup = page.waitForEvent('popup');
  await tid(page, 'hp-invite-share').click();
  expect(decodeURIComponent((await popup).url())).toContain('/join/c/');
  const url = (await tid(page, 'hp-invite-url').textContent())!;
  const path = new URL(url).pathname;

  // Household: sign up, open the link, link the collector, book.
  await page.goto('/settings');
  await tid(page, 'sign-out').click();
  await expect(page).toHaveURL(/onboarding\/phone/);
  await household(page, '9876577775', 'Rao family');
  await page.goto(path);
  await expect(tid(page, 'invite-card')).toContainText('Anil');
  await tid(page, 'invite-accept').click();
  await expect(tid(page, 'invite-done')).toBeVisible();
  await page.goto('/household');
  await book(page);
  await expect(tid(page, 'hh-collector')).toContainText('Anil');

  // A used link does not work for anyone else.
  await page.goto('/settings');
  await tid(page, 'sign-out').click();
  await expect(page).toHaveURL(/onboarding\/phone/);
  await household(page, '9876577776', 'Das family');
  await page.goto(path);
  await tid(page, 'invite-accept').click();
  await expect(page.getByText('already used')).toBeVisible();
});
