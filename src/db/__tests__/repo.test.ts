/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { migrate } from '../schema';
import { LedgerRepo, type NewEntryInput } from '../repo';
import { PermanentSyncError, SyncEngine, type SyncTransport } from '../sync';
import { setIdGenerator } from '../ids';
import { nodeDriver } from '../testing/nodeDriver';
import { loadSampleData } from '../sample';
import { entryTotals } from '@/features/ledger/compute';
import { stockByGrade } from '@/features/stock/compute';
import { computeDues, summariseDues } from '@/features/dues/compute';

setIdGenerator(randomUUID);

let clock = new Date('2026-12-02T06:00:00Z');
async function setup() {
  const db = nodeDriver();
  await migrate(db);
  await migrate(db); // idempotent
  return new LedgerRepo(db, () => clock);
}

const buy = (over: Partial<NewEntryInput> = {}): NewEntryInput => ({
  direction: 'buy',
  customerId: null,
  counterpartyName: 'Ramesh',
  counterpartyPhone: null,
  gradeCode: 'gatta',
  weightTenths: 385,
  ratePaise: 1200,
  deductions: [],
  paymentMode: 'cash',
  paidPaise: 46200,
  paymentRef: null,
  channel: 'walk_in',
  ...over,
});

describe('ledger repository', () => {
  beforeEach(() => (clock = new Date('2026-12-02T06:00:00Z')));

  it('saves an entry and its outbox item together', async () => {
    const repo = await setup();
    const e = await repo.addEntry(buy());
    expect((await repo.listEntries()).map((x) => x.id)).toEqual([e.id]);
    const ob = await repo.pendingOutbox();
    expect(ob).toHaveLength(1);
    expect(ob[0]?.idempotencyKey).toBe(e.id);
    expect(JSON.parse(ob[0]!.payload)).toMatchObject({ client_id: e.id, weight_kg: 38.5, rate_paise: 1200 });
  });

  it('matches the receipt reference: 38.5 kg × ₹12 − ₹38 freight = ₹424', async () => {
    const repo = await setup();
    const e = await repo.addEntry(buy({ deductions: [{ kind: 'amount', reason: 'freight', value: 3800 }], paidPaise: 0, paymentMode: 'credit' }));
    const t = entryTotals(e);
    expect(t.grossPaise).toBe(46200);
    expect(t.netPaise).toBe(42400);
    expect(t.duePaise).toBe(42400);
  });

  it('rejects invalid weights and leaves nothing behind', async () => {
    const repo = await setup();
    await expect(repo.addEntry(buy({ weightTenths: 0 }))).rejects.toThrow();
    expect(await repo.listEntries()).toEqual([]);
    expect(await repo.pendingOutbox()).toEqual([]);
  });

  it('corrections create a new version and keep the old one', async () => {
    const repo = await setup();
    const v1 = await repo.addEntry(buy());
    const v2 = await repo.addEntry(buy({ weightTenths: 380 }), { supersedes: v1 });
    expect(v2.version).toBe(2);
    expect(v2.receiptToken).toBe(v1.receiptToken);
    expect((await repo.listEntries()).map((x) => x.id)).toEqual([v2.id]);
    const hist = await repo.entryHistory(v2.id);
    expect(hist.map((h) => [h.version, h.weightTenths])).toEqual([[2, 380], [1, 385]]);
  });

  it('computes stock from buys minus sales, using latest versions only', async () => {
    const repo = await setup();
    const v1 = await repo.addEntry(buy({ weightTenths: 1000, deductions: [{ kind: 'weight', reason: 'moisture', value: 20 }] }));
    await repo.addEntry(buy({ weightTenths: 990, deductions: [{ kind: 'weight', reason: 'moisture', value: 20 }] }), { supersedes: v1 });
    await repo.addEntry(buy({ gradeCode: 'akhbaar', weightTenths: 500 }));
    await repo.addEntry(buy({ direction: 'sell', weightTenths: 400, counterpartyName: 'Verma' }));
    const stock = stockByGrade(await repo.listEntries({ includeHistory: true }));
    expect(stock.find((s) => s.gradeCode === 'gatta')).toMatchObject({ boughtTenths: 970, soldTenths: 400, onHandTenths: 570 });
    expect(stock.find((s) => s.gradeCode === 'akhbaar')?.onHandTenths).toBe(500);
  });

  it('tracks partial payments and ageing buckets, and payments survive corrections', async () => {
    const repo = await setup();
    clock = new Date('2026-09-01T06:00:00Z');
    const sale = await repo.addEntry(buy({ direction: 'sell', paymentMode: 'credit', paidPaise: 0, weightTenths: 1000, ratePaise: 1000 })); // ₹1,000
    await repo.addPayment({ entryId: sale.id, amountPaise: 30000, mode: 'upi', ref: 'UPI123' });
    const fixed = await repo.addEntry(buy({ direction: 'sell', paymentMode: 'credit', paidPaise: 0, weightTenths: 1200, ratePaise: 1000, occurredAt: sale.occurredAt }), { supersedes: sale });
    clock = new Date('2026-12-02T06:00:00Z');
    await repo.addEntry(buy({ paymentMode: 'credit', paidPaise: 10000 })); // we owe 462 - 100
    const dues = computeDues(await repo.listEntries({ includeHistory: true }), await repo.listPayments(), clock);
    const receive = dues.find((d) => d.side === 'receive')!;
    expect(receive.entry.id).toBe(fixed.id);
    expect(receive.duePaise).toBe(120000 - 30000);
    expect(receive.bucket).toBe('90_plus');
    const sum = summariseDues(dues);
    expect(sum.pay.total).toBe(36200);
    expect(sum.pay.buckets['0_30']).toBe(36200);
  });
});

describe('sync engine', () => {
  const makeTransport = (behaviour: (op: string) => 'ok' | 'network' | 'reject') => {
    const calls: { op: string; key: string }[] = [];
    const t: SyncTransport = {
      async push(op, _p, key) {
        calls.push({ op, key });
        const b = behaviour(op);
        if (b === 'network') throw new Error('offline');
        if (b === 'reject') throw new PermanentSyncError('bad grade');
      },
      async receiptStatuses(tokens) {
        return Object.fromEntries(tokens.map((tk) => [tk, 'confirmed' as const]));
      },
    };
    return { t, calls };
  };

  it('pushes in order, marks records synced, and pulls receipt confirmations', async () => {
    const repo = await setup();
    const cid = await repo.upsertCustomer({ name: 'Ramesh', phone: null, kind: 'supplier' });
    const e = await repo.addEntry(buy({ customerId: cid }));
    const { t, calls } = makeTransport(() => 'ok');
    const r = await new SyncEngine(repo, t).sync();
    expect(r).toEqual({ pushed: 2, retried: 0, failed: 0 });
    expect(calls.map((c) => c.op)).toEqual(['upsert_customer', 'sync_ledger_entry']);
    const saved = await repo.getEntry(e.id);
    expect(saved?.syncState).toBe('synced');
    expect(saved?.receiptStatus).toBe('confirmed');
    expect(await repo.outboxCounts()).toEqual({ queued: 0, failed: 0 });
  });

  it('keeps items queued with backoff when offline, and replays the same idempotency key', async () => {
    const repo = await setup();
    const e = await repo.addEntry(buy());
    let online = false;
    const { t, calls } = makeTransport(() => (online ? 'ok' : 'network'));
    const engine = new SyncEngine(repo, t);
    expect(await engine.sync()).toMatchObject({ retried: 1 });
    expect((await repo.getEntry(e.id))?.syncState).toBe('queued');
    expect(await repo.pendingOutbox()).toHaveLength(0); // waiting for backoff
    clock = new Date(clock.getTime() + 60_000);
    online = true;
    expect(await engine.sync()).toMatchObject({ pushed: 1 });
    expect(calls.map((c) => c.key)).toEqual([e.id, e.id]);
  });

  it('marks a record failed on a permanent rejection and lets the user retry', async () => {
    const repo = await setup();
    const e = await repo.addEntry(buy());
    const { t } = makeTransport(() => 'reject');
    await new SyncEngine(repo, t).sync();
    expect((await repo.getEntry(e.id))?.syncState).toBe('failed');
    await repo.retryFailed();
    expect((await repo.getEntry(e.id))?.syncState).toBe('queued');
  });

  it('does nothing without a transport (dev mode keeps entries queued)', async () => {
    const repo = await setup();
    await repo.addEntry(buy());
    expect(await new SyncEngine(repo, null).sync()).toEqual({ pushed: 0, retried: 0, failed: 0 });
    expect(await repo.outboxCounts()).toEqual({ queued: 1, failed: 0 });
  });
});

describe('sample data', () => {
  it('is flagged, internally consistent, and produces dues on both sides', async () => {
    const repo = await setup();
    await loadSampleData(repo, clock);
    const entries = await repo.listEntries({ includeHistory: true });
    const payments = await repo.listPayments();
    expect(entries.every((e) => e.sample)).toBe(true);
    for (const e of entries) {
      const paid = e.paidPaise + payments.filter((p) => p.entryId === e.id).reduce((a, p) => a + p.amountPaise, 0);
      expect([e.counterpartyName, paid <= entryTotals(e).netPaise]).toEqual([e.counterpartyName, true]);
    }
    const s = summariseDues(computeDues(entries, payments, clock));
    expect(s.receive.total).toBe(53500 + 147500); // ₹535 + ₹1,475
    expect(s.receive.buckets['31_60']).toBe(53500);
    expect(s.receive.buckets['90_plus']).toBe(147500);
    expect(s.pay.total).toBe(294000); // ₹2,940 credit purchase
    const stock = stockByGrade(entries);
    expect(stock.every((l) => l.onHandTenths >= 0)).toBe(true);
  });
});
