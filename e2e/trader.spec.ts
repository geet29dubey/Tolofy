import { expect, test } from '@playwright/test';
import { onboard, tid, typeVoiceEntry } from './helpers';

test('trader: plan, pool, dispatch, reconciliation, two-sided weight, settlement', async ({ page, context }) => {
  await onboard(page, { role: 'aggregator', name: 'Shakti Aggregators', pincode: '110093', grades: ['gatta'] });
  await expect(tid(page, 'tab-pools')).toHaveCount(0); // paid tabs hidden before a plan
  await typeVoiceEntry(page, 'Supplier se 1000 kilo gatta 9 rupaye');
  await page.goto('/subscription');
  await tid(page, 'choose-trader_pilot').click();
  await expect(tid(page, 'current-plan')).toBeVisible();
  await page.goto('/trader/new-pool');
  await tid(page, 'grade-gatta').click();
  await tid(page, 'pool-buyer').fill('Mill');
  await tid(page, 'pool-rate').fill('10.50');
  await tid(page, 'pool-target').fill('1000');
  await tid(page, 'pool-create').click();
  await tid(page, 'reserve-own-gatta').click();
  await expect(tid(page, 'builder-progress')).toContainText('1.0 t of 1.0 t');
  await tid(page, 'pool-lock').click();
  await tid(page, 'pool-dispatch').click();
  await tid(page, 'manifest-vehicle').fill('DL1LA1234');
  await expect(tid(page, 'manifest-create')).toBeDisabled();
  await tid(page, 'manifest-reconfirm').click();
  await tid(page, 'manifest-create').click();
  for (const [step, kg] of [['dispatch', 1000], ['accepted', 980]] as const) {
    await tid(page, `weigh-${step}`).click();
    await tid(page, 'weigh-kg').fill(String(kg));
    await tid(page, 'weigh-save').click();
    await expect(tid(page, `two-sided-${step}`)).toBeVisible();
  }
  let wa = '';
  await context.route('https://wa.me/**', (r) => { wa = decodeURIComponent(r.request().url()); return r.fulfill({ body: 'ok' }); });
  await tid(page, 'share-weight-dispatch').click();
  await expect.poll(() => wa).toContain('/w/');
  const token = wa.match(/\/w\/([0-9a-f]{32})/)![1];
  const loadUrl = page.url();
  await page.goto(`/w/${token}`);
  await tid(page, 'w-dispute').click();
  await tid(page, 'their-kg').fill('990');
  await tid(page, 'w-dispute-send').click();
  await expect(tid(page, 'w-done')).toBeVisible();
  await page.goto(loadUrl);
  await expect(tid(page, 'two-sided-dispatch')).toContainText('990.0 kg');
  await tid(page, 'load-close').click();
  await tid(page, 'open-settlements').click();
  await expect(tid(page, 'settlement-receivable')).toContainText('₹10,290');
});
