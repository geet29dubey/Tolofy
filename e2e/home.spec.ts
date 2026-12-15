import { expect, test } from '@playwright/test';
import { axe, tid } from './helpers';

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
  await tid(page, 'hh-slot-0').click();
  await tid(page, 'hh-request').click();
  await expect(tid(page, 'hh-state')).toHaveText('Collector assigned');
  await expect(tid(page, 'hh-collector')).toContainText('Ramesh (sample)');
});

test('household sees material pictures and an indicative rate list', async ({ page }) => {
  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876533333');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'account-household').click();
  await tid(page, 'hh-name').fill('Verma family');
  await tid(page, 'hh-address').fill('House 4');
  await tid(page, 'hh-pincode').fill('110092');
  await tid(page, 'hh-locality').fill('Shahdara');
  await tid(page, 'household-save').click();

  // Picture grid: tapping Metal opens booking with only metal grades.
  await expect(tid(page, 'hh-sell-paper').locator('img')).toHaveCount(1);
  await tid(page, 'hh-sell-metal').click();
  await expect(tid(page, 'grade-copper')).toBeVisible();
  await expect(tid(page, 'grade-gatta')).toHaveCount(0);
  await tid(page, 'hh-show-all').click();
  await expect(tid(page, 'grade-gatta')).toBeVisible();
  await page.goBack();

  // Rate list: indicative note, local ranges, search and material filter.
  await tid(page, 'hh-rates').click();
  await expect(page.getByText('Tolofy does not set or promise prices')).toBeVisible();
  await expect(tid(page, 'rate-akhbaar')).toContainText('Near you');
  await tid(page, 'rates-plastic').click();
  await expect(tid(page, 'rate-akhbaar')).toHaveCount(0);
  await expect(tid(page, 'rate-pet_clear')).toBeVisible();
  await tid(page, 'rates-all').click();
  await tid(page, 'rates-search').fill('copper');
  await expect(tid(page, 'rate-copper')).toBeVisible();
  await expect(tid(page, 'rate-iron')).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
});

test.describe('household location', () => {
  test.use({ geolocation: { latitude: 18.52, longitude: 73.85 }, permissions: ['geolocation'] });
  test('household address can be filled from the current location', async ({ page }) => {
    await page.route('https://nominatim.openstreetmap.org/**', (route) =>
      route.fulfill({ json: { address: { postcode: '411001', suburb: 'Camp', road: 'MG Road', house_number: '7', city: 'Pune' } } }));
    await page.goto('/');
    await tid(page, 'choose-en').click();
    await tid(page, 'phone-input').fill('9876566666');
    await tid(page, 'send-otp').click();
    await tid(page, 'otp-input').fill('123456');
    await tid(page, 'verify-otp').click();
    await tid(page, 'consent-privacy').click();
    await tid(page, 'agree').click();
    await tid(page, 'account-household').click();
    await tid(page, 'hh-name').fill('Joshi family');
    await tid(page, 'hh-use-location').click();
    await expect(tid(page, 'hh-address')).toHaveValue('7, MG Road, Camp');
    await expect(tid(page, 'hh-pincode')).toHaveValue('411001');
    await expect(tid(page, 'hh-locality')).toHaveValue('Camp');
    await tid(page, 'household-save').click();
    await expect(tid(page, 'hh-sell-paper')).toBeVisible();
  });
});

test('household can sign out from Settings', async ({ page }) => {
  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876544444');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'account-household').click();
  await tid(page, 'hh-name').fill('Gupta family');
  await tid(page, 'hh-address').fill('House 9');
  await tid(page, 'hh-pincode').fill('110092');
  await tid(page, 'hh-locality').fill('Shahdara');
  await tid(page, 'household-save').click();
  await tid(page, 'hh-open-profile').click();
  await tid(page, 'hh-profile-settings').click();
  await tid(page, 'sign-out').click();
  await expect(page).toHaveURL(/onboarding\/phone/);
  await page.reload();
  await expect(tid(page, 'phone-input')).toBeVisible();
});
