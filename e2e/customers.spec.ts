import { expect, test } from '@playwright/test';
import { onboard, tid } from './helpers';

test('a removed customer disappears from the list and from new entries', async ({ page }) => {
  await onboard(page);
  await page.goto('/customers');
  await tid(page, 'customer-add').click();
  await tid(page, 'customer-name').fill('Mehul Remove');
  await tid(page, 'customer-save').click();
  await expect(page.getByText('Mehul Remove')).toBeVisible();

  await page.getByText('Mehul Remove').click();
  page.once('dialog', (d) => void d.accept());
  await tid(page, 'customer-remove').click();
  await expect(tid(page, 'customer-add')).toBeVisible();
  await expect(page.getByText('Mehul Remove')).toHaveCount(0);

  await page.goto('/hisaab');
  await tid(page, 'new-buy').click();
  await tid(page, 'entry-name').fill('Mehul');
  await expect(page.getByText('Mehul Remove')).toHaveCount(0);
});
