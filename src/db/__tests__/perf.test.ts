/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { migrate } from '../schema';
import { LedgerRepo } from '../repo';
import { setIdGenerator } from '../ids';
import { nodeDriver } from '../testing/nodeDriver';
import { computeDues, summariseDues } from '@/features/dues/compute';
import { stockByGrade } from '@/features/stock/compute';
import { todaySummary } from '@/features/ledger/today';
import { monthlyValueReport } from '@/features/trader/report';

setIdGenerator(randomUUID);

/**
 * Guards against accidental O(n²) work. A busy collector writes ~30 entries a day; 5,000 is
 * about 6 months. Budgets are generous for CI machines; a low-end phone is roughly 5–10× slower,
 * so these keep screen data under ~1 s there.
 */
describe('performance with a 5,000-entry ledger', () => {
  it('loads and derives every screen quickly', async () => {
    const db = nodeDriver();
    await migrate(db);
    const repo = new LedgerRepo(db);
    const grades = ['gatta', 'akhbaar', 'mixed_paper', 'pet_clear', 'iron'];
    const start = Date.now() - 180 * 86_400_000;
    for (let i = 0; i < 5000; i++) {
      const e = await repo.addEntry({
        direction: i % 3 === 0 ? 'sell' : 'buy', customerId: null, counterpartyName: `C${i % 200}`, counterpartyPhone: null,
        gradeCode: grades[i % grades.length]!, weightTenths: 100 + (i % 900), ratePaise: 800 + (i % 400), deductions: [],
        paymentMode: i % 4 === 0 ? 'credit' : 'cash', paidPaise: 0, paymentRef: null, channel: 'walk_in',
        occurredAt: new Date(start + i * 3_000_000).toISOString(),
      });
      if (i % 50 === 0) await repo.addEntry({ ...e, weightTenths: e.weightTenths + 5, occurredAt: e.occurredAt } as never, { supersedes: e });
      if (i % 4 === 0 && i % 8 === 0) await repo.addPayment({ entryId: e.id, amountPaise: 1000, mode: 'cash', ref: null });
    }

    let t0 = performance.now();
    const all = await repo.listEntries({ includeHistory: true });
    const payments = await repo.listPayments();
    const current = await repo.listEntries();
    const loadMs = performance.now() - t0;

    t0 = performance.now();
    const dues = computeDues(all, payments);
    summariseDues(dues);
    stockByGrade(all);
    todaySummary(all);
    monthlyValueReport({ month: { year: 2026, month: 11 }, entries: all, payments, exceptions: [] });
    const deriveMs = performance.now() - t0;

    expect(all.length).toBe(5100);
    expect(current.length).toBe(5000);
    expect(loadMs).toBeLessThan(1500);
    expect(deriveMs).toBeLessThan(500);
    console.log(`5,000 entries: load ${loadMs.toFixed(0)} ms, derive ${deriveMs.toFixed(0)} ms`);
  }, 60_000);
});
