import { expect, test } from '@playwright/test';
import { axe, onboard, tid } from './helpers';

// A 1×1 PNG stands in for a photo of the ID.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('a collector sends an ID photo for checking', async ({ page }) => {
  await onboard(page);
  await page.goto('/trust-card');
  await expect(tid(page, 'verify-status')).toContainText('Not verified yet');
  await expect(tid(page, 'verify-send')).toBeDisabled();

  await tid(page, 'verify-type-aadhaar_masked').click();
  await expect(page.getByText('only the last 4 digits show')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await tid(page, 'verify-front-choose').click();
  await (await chooser).setFiles({ name: 'id-front.png', mimeType: 'image/png', buffer: PNG });
  await expect(tid(page, 'verify-front-added')).toBeVisible();
  await expect(tid(page, 'verify-send')).toBeDisabled(); // consent first
  await tid(page, 'verify-consent').click();
  expect(await axe(page)).toEqual([]);
  await tid(page, 'verify-send').click();
  await expect(tid(page, 'verify-status')).toContainText('Being checked by Tolofy');
  await expect(tid(page, 'verify-send')).toHaveCount(0);

  // Still there after a reload.
  await page.reload();
  await expect(tid(page, 'verify-status')).toContainText('Being checked by Tolofy');
});
