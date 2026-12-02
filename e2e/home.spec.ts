import { expect, test } from '@playwright/test';
import { tid } from './helpers';

/** Runs only against a build with EXPO_PUBLIC_FEATURE_HOME=true (npm run e2e:home). */
test.skip(process.env.E2E_FEATURE_HOME !== 'true', 'Tolofy Home is switched off in this build');

test('household books and is protected from blocked items', async ({ page }) => {
  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876522222');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'account-household').click();
  await tid(page, 'hh-name').fill('Sharma family');
  await tid(page, 'hh-address').fill('Flat 12, Green Apartments');
  await tid(page, 'hh-pincode').fill('110092');
  await tid(page, 'hh-locality').fill('Shahdara');
  await tid(page, 'household-save').click();
  await tid(page, 'hh-book').click();
  await expect(tid(page, 'hh-blocked')).toContainText('Batteries');
  await tid(page, 'grade-gatta').click();
  await tid(page, 'hh-kg').fill('20');
  await tid(page, 'hh-add').click();
  await tid(page, 'hh-request').click();
  await expect(tid(page, 'hh-state')).toHaveText('Looking for a collector');
});
