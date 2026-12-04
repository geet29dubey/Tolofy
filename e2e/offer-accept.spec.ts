import { expect, test } from '@playwright/test';
import { axe, onboard, tid } from './helpers';

test('buyer accepts an offer and gets the seller\'s number', async ({ page }) => {
  await onboard(page, { role: 'recycler', name: 'Okhla Paper Mill', grades: ['gatta'] });

  // Post a requirement (the practice market adds two sample offers to it).
  await page.goto('/market');
  await tid(page, 'mkt-mine').click();
  await tid(page, 'post-requirement').click();
  await tid(page, 'grade-gatta').click();
  await tid(page, 'post-min').fill('100');
  await tid(page, 'post-max').fill('5000');
  await tid(page, 'post-target').fill('2000');
  await tid(page, 'post-terms').fill('Dry, no plastic');
  await tid(page, 'post-save').click();
  await tid(page, 'view-offers-gatta').click();
  await expect(tid(page, 'match-0')).toBeVisible();

  // Declining asks first; cancelling keeps the offer.
  page.once('dialog', (d) => void d.dismiss());
  await tid(page, 'decline-0').click();
  await expect(tid(page, 'match-0')).toBeVisible();

  // Accept: the offer moves to "Accepted offers" with Call and WhatsApp.
  page.once('dialog', (d) => void d.accept());
  await tid(page, 'accept-0').click();
  await expect(tid(page, 'seller-phone')).toHaveText('+91 99999 99999');
  await expect(tid(page, 'seller-call')).toBeVisible();
  await expect(tid(page, 'seller-whatsapp')).toBeVisible();
  await expect(tid(page, 'add-to-load')).toHaveCount(0); // recyclers do not run loads

  expect(await axe(page)).toEqual([]);
});
