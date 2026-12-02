import { loadProfit } from '../profit';
import { reconcile, totalLoss } from '../reconcile';
import { monthlyValueReport, netPerKgMargin } from '../report';
import type { Allocation, LoadCost, Observation, ReconException } from '../types';
import type { LedgerEntry, Payment } from '@/features/ledger/types';
import { computeDues, summariseDues } from '@/features/dues/compute';

const obs = (step: Observation['step'], kg: number, extra: Partial<Observation> = {}): Observation => ({
  id: `${step}-${extra.version ?? 1}`, step, kg, source: 'weighbridge', ticketNo: null, evidencePath: null, party: 'self',
  observedAt: '2026-12-01T00:00:00Z', version: 1, supersedesId: null, ...extra,
});
const exc = (to: Observation['step'], diffKg: number, c: ReconException['classification'], extra: Partial<ReconException> = {}): ReconException => ({
  id: `x-${to}-${extra.version ?? 1}`, fromStep: 'dispatch', toStep: to, diffKg, classification: c, note: null, evidencePath: null,
  recoveredPaise: 0, version: 1, supersedesId: null, createdAt: '2026-12-05T00:00:00Z', ...extra,
});

describe('reconciliation stepper (10,000 → 9,950 → 9,800 → 9,650)', () => {
  const observations = [
    obs('supplier_receipt', 10000), obs('warehouse_intake', 9950), obs('dispatch', 9820),
    obs('dispatch', 9800, { id: 'dispatch-2', version: 2, supersedesId: 'dispatch-1' }), obs('buyer_received', 9650), obs('accepted', 9500),
  ];
  const steps = reconcile(observations, [exc('buyer_received', -100, 'transit'), exc('accepted', -150, 'quality_deduction')]);

  it('shows kg at each step and the difference between steps, using the latest correction', () => {
    expect(steps.map((s) => [s.step, s.kg, s.diffKg])).toEqual([
      ['supplier_receipt', 10000, null], ['warehouse_intake', 9950, -50], ['dispatch', 9800, -150],
      ['buyer_received', 9650, -150], ['accepted', 9500, -150],
    ]);
    expect(steps[2]!.history.map((h) => h.kg)).toEqual([9820]);
  });
  it('splits each difference into classified and unexplained', () => {
    expect(steps[3]).toMatchObject({ explainedKg: -100, unexplainedKg: -50 });
    expect(steps[4]).toMatchObject({ explainedKg: -150, unexplainedKg: 0 });
    expect(steps[1]!.unexplainedKg).toBe(-50);
  });
  it('totals the loss end to end', () => expect(totalLoss(steps)).toEqual({ firstKg: 10000, lastKg: 9500, lossKg: -500 }));
  it('handles missing steps', () => {
    const s = reconcile([obs('dispatch', 2280), obs('accepted', 2200)], []);
    expect(s.map((x) => x.diffKg)).toEqual([null, null, null, null, -80]);
  });
});

describe('profit per load', () => {
  const allocations: Allocation[] = [
    { id: 'a', kind: 'own_stock', supplierName: 'Own', kg: 6000, ratePaise: 900, gradeCode: 'gatta' },
    { id: 'b', kind: 'commitment', supplierName: 'C', kg: 4000, ratePaise: 1000, gradeCode: 'gatta' },
  ];
  const costs: LoadCost[] = [
    { id: '1', kind: 'freight', amountPaise: 400000, projected: true, note: null },
    { id: '2', kind: 'pickup', amountPaise: 100000, projected: true, note: null },
    { id: '3', kind: 'freight', amountPaise: 420000, projected: false, note: null },
    { id: '4', kind: 'weighment', amountPaise: 30000, projected: false, note: null },
  ];
  it('projects contribution, ₹/kg and break-even', () => {
    const { projected, actual } = loadProfit({ allocations, buyerRatePaise: 1050, buyerDeductionPaise: 0, observations: [], costs });
    // proceeds 10,000 × 10.50 = 1,05,000; suppliers 54,000 + 40,000 = 94,000; costs 5,000 → 6,000
    expect(projected).toMatchObject({ kg: 10000, buyerProceedsPaise: 10500000, supplierPaymentsPaise: 9400000, totalCostsPaise: 500000,
      contributionPaise: 600000, contributionPerKgPaise: 60, breakEvenRatePaise: 990 });
    expect(actual).toBeNull();
  });
  it('computes actual from accepted weight, supplier receipt, buyer deductions and actual costs', () => {
    const { actual } = loadProfit({ allocations, buyerRatePaise: 1050, buyerDeductionPaise: 50000,
      observations: [obs('supplier_receipt', 10000), obs('accepted', 9500)], costs });
    // proceeds 9,500 × 10.50 − 500 = 99,250; suppliers 94,000; costs 4,500 → 750
    expect(actual).toMatchObject({ kg: 9500, buyerProceedsPaise: 9925000, supplierPaymentsPaise: 9400000, totalCostsPaise: 450000, contributionPaise: 75000 });
    expect(actual!.breakEvenRatePaise).toBe(Math.ceil((9400000 + 450000) / 9500));
  });
});

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: Math.random().toString(36), orgId: null, direction: 'buy', customerId: null, counterpartyName: 'x', counterpartyPhone: null, gradeCode: 'gatta',
  weightTenths: 10000, ratePaise: 900, deductions: [], paymentMode: 'cash', paidPaise: 0, paymentRef: null, channel: 'walk_in',
  occurredAt: '2026-12-02T06:00:00Z', dueDate: null, notes: null, version: 1, supersedesId: null, voided: false, receiptToken: 't',
  receiptStatus: 'private', sample: false, syncState: 'synced', createdAt: '2026-12-02T06:00:00Z', ...over,
});

describe('monthly value report', () => {
  const dec = { year: 2026, month: 11 };
  it('net ₹/kg margin needs both sides of a grade', () => {
    expect(netPerKgMargin([entry({}), entry({ direction: 'sell', ratePaise: 1050, weightTenths: 5000 })])).toEqual({ marginPaisePerKg: 150, soldKg: 500 });
    expect(netPerKgMargin([entry({})]).marginPaisePerKg).toBeNull();
  });

  it('compares with the baseline and keeps cash-flow and recoveries in separate lines', () => {
    const sale = entry({ direction: 'sell', ratePaise: 1000, weightTenths: 10000, occurredAt: '2026-09-15T06:00:00Z', paymentMode: 'credit' });
    const entries = [
      entry({ occurredAt: '2026-10-10T06:00:00Z' }), entry({ direction: 'sell', ratePaise: 1000, occurredAt: '2026-10-12T06:00:00Z' }), // baseline ₹1/kg
      entry({}), entry({ direction: 'sell', ratePaise: 1100, weightTenths: 20000 }), // December ₹2/kg on 2,000 kg
      sale,
    ];
    const payments: Payment[] = [
      { id: 'p1', entryId: sale.id, amountPaise: 500000, mode: 'upi', ref: null, paidAt: '2026-12-03T06:00:00Z', syncState: 'synced' }, // overdue → cash-flow
    ];
    const exceptions = [
      exc('accepted', -150, 'quality_deduction', { recoveredPaise: 120000, evidencePath: 'org/p.jpg' }),
      exc('buyer_received', -50, 'transit', { recoveredPaise: 30000 }), // no evidence → not counted
    ];
    const r = monthlyValueReport({ month: dec, entries, payments, exceptions });
    expect(r.current).toEqual({ marginPaisePerKg: 200, soldKg: 2000 });
    // Baseline Sep–Nov, per grade: buys ₹9/kg, sales ₹10/kg (Sep + Oct) → ₹1/kg
    expect(r.baseline.marginPaisePerKg).toBe(100);
    expect(r.marginGainPaise).toBe((200 - 100) * 2000);
    expect(r.deductionsRecoveredPaise).toBe(120000);
    expect(r.deductionsWithoutEvidence).toBe(1);
    expect(r.overdueCollectedPaise).toBe(500000);
  });
});

describe('dues keep disputed amounts separate', () => {
  it('excludes disputed receipts from ageing totals', () => {
    const now = new Date('2026-12-02T06:00:00Z');
    const ok = entry({ direction: 'sell', paymentMode: 'credit', ratePaise: 1000, weightTenths: 1000 });
    const bad = entry({ direction: 'sell', paymentMode: 'credit', ratePaise: 1000, weightTenths: 2000, receiptStatus: 'disputed' });
    const s = summariseDues(computeDues([ok, bad], [], now));
    expect(s.receive).toMatchObject({ total: 100000, disputed: 200000 }); // ₹1,000 open, ₹2,000 disputed
    expect(s.receive.buckets['0_30']).toBe(100000);
  });
});
