import { expect, test } from '@playwright/test';
import { axe, onboard, smallTargets, tid, typeVoiceEntry } from './helpers';

test.describe('collector core', () => {
  test('ledger entry, receipt, correction, stock and dues', async ({ page }) => {
    await onboard(page);
    await page.goto('/hisaab');
    await tid(page, 'new-buy').click();
    await tid(page, 'entry-name').fill('Ramesh');
    await tid(page, 'entry-phone').fill('9811111111');
    await tid(page, 'grade-mixed_paper').click();
    await tid(page, 'field-weight').click();
    for (const k of '38.5') await tid(page, `numpad-${k}`).click();
    await tid(page, 'field-rate').click();
    for (const k of '12') await tid(page, `numpad-${k}`).click();
    await tid(page, 'add-ded-amount').click();
    for (const k of '38') await tid(page, `numpad-${k}`).click();
    await tid(page, 'mode-credit').click();
    await tid(page, 'entry-save').click();
    await expect(tid(page, 'receipt-net')).toHaveText('₹424');

    await tid(page, 'payment-open').click();
    for (const k of '200') await tid(page, `numpad-${k}`).click();
    await tid(page, 'payment-save').click();
    await tid(page, 'entry-correct').click();
    await tid(page, 'field-weight').click();
    for (let i = 0; i < 4; i++) await tid(page, 'numpad-del').click();
    for (const k of '38') await tid(page, `numpad-${k}`).click();
    await tid(page, 'entry-save').click();
    await expect(tid(page, 'receipt-net')).toHaveText('₹418');

    await page.goto('/stock');
    await expect(tid(page, 'stock-mixed_paper')).toContainText('38.0 kg');
    await page.goto('/dues');
    await tid(page, 'dues-pay').click();
    await expect(tid(page, 'due-Ramesh')).toContainText('₹218');
  });

  test('voice entry never saves without confirmation and flags missing fields', async ({ page }) => {
    await onboard(page, { lang: 'hi' });
    await page.goto('/ledger/voice');
    await Promise.race([tid(page, 'voice-type').waitFor(), tid(page, 'voice-typed').waitFor()]).catch(() => undefined);
    if (await tid(page, 'voice-type').isVisible()) await tid(page, 'voice-type').click();
    await tid(page, 'voice-typed').fill('Verma ko 20 kilo');
    await tid(page, 'voice-read').click();
    await expect(tid(page, 'voice-save')).toBeDisabled();
    await tid(page, 'grade-akhbaar').click();
    await tid(page, 'voice-rate').click();
    for (const k of '16') await tid(page, `numpad-${k}`).click();
    await expect(tid(page, 'voice-save')).toBeEnabled();
    await typeVoiceEntry(page, 'रमेश से साढ़े अड़तीस किलो गत्ता नौ रुपये');
    await expect(tid(page, 'receipt-net')).toHaveText('₹346.50');
  });

  test('receipt dispute: counterparty raises, owner answers then resolves', async ({ page, context }) => {
    await onboard(page);
    await typeVoiceEntry(page, 'Ramesh se 40 kilo gatta 9 rupaye');
    let wa = '';
    await context.route('https://wa.me/**', (r) => { wa = decodeURIComponent(r.request().url()); return r.fulfill({ body: 'ok' }); });
    await tid(page, 'share-link').click();
    await expect.poll(() => wa).toContain('/r/');
    const token = wa.match(/\/r\/([0-9a-f]{32})/)![1];
    await page.goto(`/r/${token}`);
    await tid(page, 'ack-dispute').click();
    await tid(page, 'dispute-note').fill('I gave 42 kg');
    await tid(page, 'dispute-send').click();
    await expect(tid(page, 'public-dispute')).toContainText('You raised an issue');
    await page.goto('/disputes');
    await expect(tid(page, 'dispute-resolve')).toHaveCount(0);
    await tid(page, 'dispute-note').fill('Corrected to 41 kg');
    await tid(page, 'dispute-respond').click();
    await tid(page, 'resolution-corrected').click();
    await tid(page, 'dispute-resolve').click();
    await expect(tid(page, 'dispute-receipt')).toContainText('Resolved');
  });

  test('accessibility: no WCAG A/AA violations and touch targets ≥ 44 px on key screens', async ({ page }) => {
    await onboard(page);
    await typeVoiceEntry(page, 'Ramesh se 40 kilo gatta 9 rupaye');
    for (const path of ['/home', '/hisaab', '/stock', '/market', '/profile', '/dues', '/settings']) {
      await page.goto(path);
      await page.waitForTimeout(700);
      expect(await axe(page), `axe on ${path}`).toEqual([]);
      expect(await smallTargets(page), `small targets on ${path}`).toEqual([]);
    }
  });
});
