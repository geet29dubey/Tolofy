import { expect, test } from '@playwright/test';
import { onboard, tid } from './helpers';

test('records open in one tab at a time; another tab can take over', async ({ page, context }) => {
  await onboard(page);
  await page.goto('/customers');
  await tid(page, 'customer-add').click();
  await tid(page, 'customer-name').fill('Two Tab Test');
  await tid(page, 'customer-save').click();
  await expect(page.getByText('Two Tab Test')).toBeVisible();

  const second = await context.newPage();
  await second.goto('/customers');
  await expect(tid(second, 'tab-busy')).toBeVisible();
  await tid(second, 'tab-busy-use-here').click();
  await expect(second.getByText('Two Tab Test')).toBeVisible({ timeout: 20_000 });
  await expect(tid(second, 'tab-busy')).toHaveCount(0);

  // The first tab now says so instead of showing an empty hisaab.
  await page.goto('/customers');
  await expect(tid(page, 'tab-busy')).toBeVisible();
});
