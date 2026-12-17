/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { migrate } from '../schema';
import { LedgerRepo, type LedgerDownload } from '../repo';
import { setIdGenerator } from '../ids';
import { nodeDriver } from '../testing/nodeDriver';
import { computeDues } from '@/features/dues/compute';

setIdGenerator(randomUUID);

const C1 = '17000000-0000-0000-0000-0000000000c1';
const E1 = '17000000-0000-0000-0000-0000000000e1';
const E2 = '17000000-0000-0000-0000-0000000000e2';
const base = {
  direction: 'buy' as const, customer_id: C1, counterparty_name: 'Salim', counterparty_phone: null, grade_code: 'gatta', rate_paise: 1000,
  payment_mode: 'credit' as const, paid_paise: 0, payment_ref: null, channel: 'walk_in' as const, occurred_at: '2026-12-10T06:00:00Z',
  due_date: null, notes: null, voided: false, sample: false, created_at: '2026-12-10T06:00:00Z',
};
const download: LedgerDownload = {
  customers: [{ id: C1, name: 'Salim', phone: '+919822222222', kind: 'supplier', notes: null, created_at: '2026-12-10T05:00:00Z', updated_at: '2026-12-10T05:00:00Z' }],
  entries: [
    { ...base, id: E1, weight_tenths: 125, deductions: [{ kind: 'weight', reason: 'moisture', value: 5 }], version: 1, supersedes_id: null,
      receipt_token: 'k170000000000000000000000000000001:v1', receipt_status: 'private' },
    { ...base, id: E2, weight_tenths: 130, deductions: [], version: 2, supersedes_id: E1,
      receipt_token: 'k170000000000000000000000000000001', receipt_status: 'confirmed' },
  ],
  payments: [{ id: '17000000-0000-0000-0000-0000000000a1', entry_id: E2, amount_paise: 5000, mode: 'cash', ref: null, paid_at: '2026-12-11T07:00:00Z', created_at: '2026-12-11T07:00:00Z' }],
  storefront: { id: 'sf1', slug: 'khan-kabadi-x1', published: true, display_name: 'Khan Kabadi', show_materials: true, grade_codes: ['gatta'], zones: ['Camp'],
    pickup_days: [1], rates: { gatta: 1100 }, show_phone: false, phone: null, note: null, updated_at: '2026-12-10T05:00:00Z' },
};

async function freshRepo() {
  const db = nodeDriver();
  await migrate(db);
  return new LedgerRepo(db);
}

describe('importDownload (records come back after signing in again)', () => {
  it('restores customers, every entry version, payments and the storefront, already synced', async () => {
    const repo = await freshRepo();
    await expect(repo.importDownload(download)).resolves.toEqual({ customers: 1, entries: 2, payments: 1 });
    const customers = await repo.listCustomers();
    expect(customers).toMatchObject([{ id: C1, name: 'Salim', phone: '+919822222222', syncState: 'synced' }]);
    const current = await repo.listEntries();
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({ id: E2, weightTenths: 130, supersedesId: E1, receiptStatus: 'confirmed', syncState: 'synced', customerId: C1 });
    expect(await repo.entryHistory(E2)).toHaveLength(2);
    expect((await repo.listPayments())[0]).toMatchObject({ entryId: E2, amountPaise: 5000 });
    expect(await repo.getStorefront()).toMatchObject({ slug: 'khan-kabadi-x1', showRates: true, rates: { gatta: 1100 }, pickupDays: [1] });
    // Nothing goes back to the server: these records came from it.
    expect(await repo.outboxCounts()).toEqual({ queued: 0, failed: 0 });
    const dues = computeDues(current, await repo.listPayments(), new Date('2026-12-12T00:00:00Z'));
    expect(dues.length).toBeGreaterThan(0);
  });

  it('downloading twice adds nothing and never overwrites what is on the phone', async () => {
    const repo = await freshRepo();
    await repo.upsertCustomer({ id: C1, name: 'Salim bhai', phone: null, kind: 'both' });
    await repo.importDownload(download);
    await expect(repo.importDownload(download)).resolves.toEqual({ customers: 0, entries: 0, payments: 0 });
    expect((await repo.listCustomers())[0]).toMatchObject({ name: 'Salim bhai', syncState: 'queued' });
  });

  it('keeps an entry whose customer was removed, without the link', async () => {
    const repo = await freshRepo();
    await repo.importDownload({ ...download, customers: [] });
    expect((await repo.listEntries())[0]?.customerId).toBeNull();
  });

  it('drops customers removed on another phone or deleted on the server, but not ones with unsent changes', async () => {
    const repo = await freshRepo();
    await repo.importDownload(download);
    await repo.upsertCustomer({ name: 'New here', phone: null, kind: 'both' }); // not on the server yet
    await repo.importDownload({ ...download, customers: [], removed_customers: [] }); // Salim deleted on the server
    expect((await repo.listCustomers()).map((c) => c.name)).toEqual(['New here']);
    expect((await repo.listEntries())[0]?.counterpartyName).toBe('Salim'); // past entries untouched
    await repo.importDownload(download); // saved again elsewhere: comes back
    expect((await repo.listCustomers()).map((c) => c.name).sort()).toEqual(['New here', 'Salim']);
  });

  it('removing a customer hides them and tells the server', async () => {
    const repo = await freshRepo();
    await repo.importDownload(download);
    await repo.removeCustomer(C1);
    expect(await repo.listCustomers()).toHaveLength(0);
    const [item] = await repo.pendingOutbox();
    expect(item).toMatchObject({ op: 'remove_customer', recordId: C1 });
    expect(JSON.parse(item?.payload ?? '{}')).toEqual({ client_id: C1 });
    // A download before that reaches the server does not bring them back.
    await repo.importDownload(download);
    expect(await repo.listCustomers()).toHaveLength(0);
  });
});
