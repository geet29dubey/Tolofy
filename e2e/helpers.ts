import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const tid = (p: Page, id: string) => p.locator(`[data-testid="${id}"]:visible`).first();

export async function onboard(p: Page, o: { lang?: 'en' | 'hi'; role?: string; account?: 'business' | 'household'; name?: string; pincode?: string; grades?: string[] } = {}) {
  await p.goto('/');
  await tid(p, `choose-${o.lang ?? 'en'}`).click();
  await tid(p, 'phone-input').fill('9876543210');
  await tid(p, 'send-otp').click();
  await tid(p, 'otp-input').fill('123456');
  await tid(p, 'verify-otp').click();
  await tid(p, 'consent-privacy').click();
  await tid(p, 'agree').click();
  if (o.account) await tid(p, `account-${o.account}`).click();
  if (o.account === 'household') return;
  await tid(p, `role-${o.role ?? 'collector'}`).click();
  await tid(p, 'roles-continue').click();
  await tid(p, 'profile-name').fill(o.name ?? 'Gupta Kabadi');
  await tid(p, 'profile-pincode').fill(o.pincode ?? '110092');
  await tid(p, 'profile-area').fill('Shahdara');
  for (const g of o.grades ?? ['gatta', 'akhbaar']) await tid(p, `grade-${g}`).click();
  await tid(p, 'profile-save').click();
  for (let i = 0; i < 3; i++) await tid(p, 'intro-next').click();
  await expect(tid(p, 'tab-home')).toBeVisible();
}

export async function typeVoiceEntry(p: Page, text: string) {
  await p.goto('/ledger/voice');
  await Promise.race([tid(p, 'voice-type').waitFor(), tid(p, 'voice-typed').waitFor()]).catch(() => undefined);
  if (await tid(p, 'voice-type').isVisible()) await tid(p, 'voice-type').click();
  await tid(p, 'voice-typed').fill(text);
  await tid(p, 'voice-read').click();
  await tid(p, 'voice-save').click();
  await expect(tid(p, 'receipt-card')).toBeVisible();
}

/** axe-core WCAG 2.1 A/AA scan of what is on screen. Returns violations for assertion. */
export async function axe(p: Page) {
  // @axe-core/playwright types a slightly older Page; the runtime API is the same.
  const r = await new AxeBuilder({ page: p as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

/** Every visible button / checkbox / tab is at least 44×44 CSS px (48 dp target, minus browser rounding). */
export async function smallTargets(p: Page) {
  return p.evaluate(() => {
    const els = Array.from(document.querySelectorAll('[role="button"], [role="checkbox"], [role="radio"], [role="tab"], button, a[href]'));
    return els
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; })
      .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; })
      .map((e) => `${e.getAttribute('data-testid') ?? e.textContent?.slice(0, 30)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
  });
}
