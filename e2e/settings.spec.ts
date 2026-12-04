import { expect, test } from '@playwright/test';
import { onboard, tid } from './helpers';

test('sign out and account deletion work on the web', async ({ page }) => {
  await onboard(page);
  await page.goto('/settings');

  // Deletion asks first; cancelling does nothing.
  const seen: string[] = [];
  page.once('dialog', (d) => { seen.push(d.type()); void d.dismiss(); });
  await tid(page, 'request-delete').click();
  await expect.poll(() => seen).toEqual(['confirm']);

  // Confirming shows a result message (no backend in this build, so the offline note).
  page.on('dialog', (d) => { seen.push(d.type()); void d.accept(); });
  await tid(page, 'request-delete').click();
  await expect.poll(() => seen).toEqual(['confirm', 'confirm', 'alert']);

  // Sign out returns to the phone screen (language is kept) with no stored session.
  await tid(page, 'sign-out').click();
  await expect(tid(page, 'phone-input')).toBeVisible();
  await page.reload();
  await expect(tid(page, 'phone-input')).toBeVisible();
});
