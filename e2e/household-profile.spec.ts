import { expect, test } from '@playwright/test';
import { axe, tid } from './helpers';

/** Household profile, in the sample mode (Home build: npm run e2e:home). */
test.skip(process.env.E2E_FEATURE_HOME !== 'true', 'Tolofy Home is switched off in this build');

test('household edits name, addresses, materials and how they are paid', async ({ page }) => {
  await page.goto('/');
  await tid(page, 'choose-en').click();
  await tid(page, 'phone-input').fill('9876588881');
  await tid(page, 'send-otp').click();
  await tid(page, 'otp-input').fill('123456');
  await tid(page, 'verify-otp').click();
  await tid(page, 'consent-privacy').click();
  await tid(page, 'agree').click();
  await tid(page, 'account-household').click();
  await tid(page, 'hh-name').fill('Mehta family');
  await tid(page, 'hh-address').fill('B-12, Rose Apartments');
  await tid(page, 'hh-pincode').fill('110092');
  await tid(page, 'hh-locality').fill('Shahdara');
  await tid(page, 'household-save').click();

  // The profile opens from the header icon and from the home screen.
  await tid(page, 'header-profile').click();
  await expect(page).toHaveURL(/household\/profile/);
  await expect(tid(page, 'hh-profile-phone')).toContainText('98765 88881');
  expect(await axe(page)).toEqual([]);

  // Name.
  await tid(page, 'hh-profile-name').fill('Mehta ghar');
  await tid(page, 'hh-profile-name-save').click();
  await expect(tid(page, 'hh-profile-name-save')).toHaveCount(0);

  // Addresses: add a second one, edit the first.
  await tid(page, 'hh-address-add').click();
  await tid(page, 'hh-address-label').fill('Office');
  await tid(page, 'hh-address-text').fill('3rd floor, Laxmi Nagar Complex');
  await tid(page, 'hh-address-pincode').fill('110092');
  await tid(page, 'hh-address-locality').fill('Laxmi Nagar');
  await tid(page, 'hh-address-save').click();
  await expect(tid(page, 'hh-address-1')).toContainText('Office');
  await tid(page, 'hh-address-edit-0').click();
  await tid(page, 'hh-address-text').fill('B-14, Rose Apartments');
  await tid(page, 'hh-address-save').click();
  await expect(tid(page, 'hh-address-0')).toContainText('B-14, Rose Apartments');

  // Materials save as they are tapped.
  await tid(page, 'hh-profile-mat-paper').click();

  // Payments: UPI only needs a UPI ID; a bad one is refused.
  await tid(page, 'hh-payout-upi').click();
  await tid(page, 'hh-payout-save').click();
  await expect(page.getByText('add your UPI ID')).toBeVisible();
  await tid(page, 'hh-upi').fill('mehta@bad id');
  await tid(page, 'hh-payout-save').click();
  await expect(page.getByText('like name@bank').first()).toBeVisible();
  await tid(page, 'hh-upi').fill('Mehta.Family@okicici');
  await tid(page, 'hh-payout-save').click();
  await expect(tid(page, 'hh-payout-saved')).toBeVisible();
  await expect(page.getByText('No payments yet.')).toBeVisible();

  // Booking offers both addresses.
  await page.goto('/household');
  await expect(page.getByText('Namaste, Mehta ghar')).toBeVisible();
  await tid(page, 'hh-book').click();
  await expect(tid(page, 'hh-addr-1')).toContainText('Office');
  await tid(page, 'hh-addr-1').click();
  await expect(tid(page, 'hh-pick-address')).toContainText('Laxmi Nagar Complex');

  // A booked address is locked; the other can be removed.
  await tid(page, 'grade-gatta').click();
  await tid(page, 'hh-kg').fill('5');
  await tid(page, 'hh-add').click();
  await tid(page, 'hh-slot-0').click();
  await tid(page, 'hh-request').click();
  await expect(tid(page, 'hh-state')).toHaveText('Collector assigned');
  await page.goto('/household/profile');
  await expect(tid(page, 'hh-address-1')).toContainText('A pickup is booked');
  page.once('dialog', (d) => d.accept());
  await tid(page, 'hh-address-remove-0').click();
  await expect(tid(page, 'hh-address-1')).toHaveCount(0);
  await expect(tid(page, 'hh-address-0')).toContainText('Office');
});
