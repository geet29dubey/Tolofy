import type { LedgerRepo, NewEntryInput } from './repo';

const DAY = 86_400_000;

/**
 * Demo data, every row flagged sample=true and shown with "(sample)".
 * Rates are illustrative only, not market prices.
 */
export async function loadSampleData(repo: LedgerRepo, now = new Date()): Promise<void> {
  const ago = (d: number, h = 5) => new Date(now.getTime() - d * DAY - h * 3_600_000).toISOString();
  const ramesh = await repo.upsertCustomer({ name: 'Ramesh (sample)', phone: null, kind: 'supplier' });
  const sunita = await repo.upsertCustomer({ name: 'Sunita (sample)', phone: null, kind: 'supplier' });
  const verma = await repo.upsertCustomer({ name: 'Verma Traders (sample)', phone: null, kind: 'buyer' });

  const base = { deductions: [], paymentRef: null, channel: 'walk_in' as const, sample: true };
  const rows: NewEntryInput[] = [
    { ...base, direction: 'buy', customerId: ramesh, counterpartyName: 'Ramesh (sample)', counterpartyPhone: null, gradeCode: 'mixed_paper', weightTenths: 385, ratePaise: 1200, deductions: [{ kind: 'amount', reason: 'freight', value: 3800 }], paymentMode: 'cash', paidPaise: 42400, occurredAt: ago(0, 1) },
    { ...base, direction: 'buy', customerId: sunita, counterpartyName: 'Sunita (sample)', counterpartyPhone: null, gradeCode: 'gatta', weightTenths: 1240, ratePaise: 900, deductions: [{ kind: 'weight', reason: 'moisture', value: 40 }], paymentMode: 'upi', paidPaise: 108000, paymentRef: 'UPI-SAMPLE-01', occurredAt: ago(0, 3) },
    { ...base, direction: 'buy', customerId: ramesh, counterpartyName: 'Ramesh (sample)', counterpartyPhone: null, gradeCode: 'akhbaar', weightTenths: 2100, ratePaise: 1400, paymentMode: 'credit', paidPaise: 0, occurredAt: ago(12) },
    { ...base, direction: 'buy', customerId: sunita, counterpartyName: 'Sunita (sample)', counterpartyPhone: null, gradeCode: 'pet_clear', weightTenths: 640, ratePaise: 2200, paymentMode: 'cash', paidPaise: 140800, occurredAt: ago(3) },
    { ...base, direction: 'sell', customerId: verma, counterpartyName: 'Verma Traders (sample)', counterpartyPhone: null, gradeCode: 'gatta', weightTenths: 900, ratePaise: 1150, paymentMode: 'credit', paidPaise: 0, channel: 'phone', occurredAt: ago(41) },
    { ...base, direction: 'sell', customerId: verma, counterpartyName: 'Verma Traders (sample)', counterpartyPhone: null, gradeCode: 'akhbaar', weightTenths: 1500, ratePaise: 1650, paymentMode: 'credit', paidPaise: 100000, channel: 'whatsapp', occurredAt: ago(95) },
    { ...base, direction: 'buy', customerId: ramesh, counterpartyName: 'Ramesh (sample)', counterpartyPhone: null, gradeCode: 'gatta', weightTenths: 1800, ratePaise: 900, paymentMode: 'cash', paidPaise: 162000, occurredAt: ago(45) },
    { ...base, direction: 'buy', customerId: sunita, counterpartyName: 'Sunita (sample)', counterpartyPhone: null, gradeCode: 'akhbaar', weightTenths: 1600, ratePaise: 1400, paymentMode: 'cash', paidPaise: 224000, occurredAt: ago(96) },
  ];
  const saved = [];
  for (const r of rows) saved.push(await repo.addEntry(r));
  // A partial payment against the 41-day-old sale (₹1,035 billed, ₹500 received).
  const sale = saved[4];
  if (sale) await repo.addPayment({ entryId: sale.id, amountPaise: 50000, mode: 'upi', ref: 'UPI-SAMPLE-02' });
}
