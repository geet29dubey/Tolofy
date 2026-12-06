import { expect, test } from '@playwright/test';
import { tid } from './helpers';

test.use({ geolocation: { latitude: 28.6692, longitude: 77.2952 }, permissions: ['geolocation'] });

test('business profile can be filled from the current location, then edited', async ({ page }) => {
  // The web build looks the address up with OpenStreetMap; answer it locally.
  await page.route('https://nominatim.openstreetmap.org/**', (route) =>
    route.fulfill({ json: { address: { postcode: '110032', suburb: 'Shahdara', road: 'GT Road', city: 'Delhi' } } }));

  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876577777');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'role-collector').click();
  await tid(page, 'roles-continue').click();

  await tid(page, 'profile-use-location').click();
  await expect(tid(page, 'profile-use-location-msg')).toContainText('Filled from your location');
  await expect(tid(page, 'profile-pincode')).toHaveValue('110032');
  await expect(tid(page, 'profile-area')).toHaveValue('Shahdara');
  // Still editable by hand.
  await tid(page, 'profile-area').fill('Shahdara East');
  await expect(tid(page, 'profile-area')).toHaveValue('Shahdara East');
});

test('a refused location permission explains how to type the address instead', async ({ browser }) => {
  const ctx = await browser.newContext({ permissions: [] });
  const page = await ctx.newPage();
  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876577778');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'role-collector').click();
  await tid(page, 'roles-continue').click();
  await tid(page, 'profile-use-location').click();
  await expect(tid(page, 'profile-use-location-msg')).toContainText('Type the address');
  await ctx.close();
});
