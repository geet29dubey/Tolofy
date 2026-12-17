import type { SqlDriver } from './driver';
import { newId, newToken } from './ids';
import type {
  Channel,
  Customer,
  Deduction,
  Direction,
  LedgerEntry,
  Payment,
  PaymentMode,
  ReceiptStatus,
  Storefront,
  SyncState,
} from '@/features/ledger/types';

/** Shape returned by public.my_ledger_download(); ids are the ids this app gave the records. */
export interface LedgerDownload {
  /** Customer ids removed on the server (older servers leave this out). */
  removed_customers?: string[];
  customers: { id: string; name: string; phone: string | null; kind: Customer['kind']; notes: string | null; created_at: string; updated_at: string }[];
  entries: {
    id: string; direction: LedgerEntry['direction']; customer_id: string | null; counterparty_name: string; counterparty_phone: string | null;
    grade_code: string; weight_tenths: number; rate_paise: number; deductions: LedgerEntry['deductions']; payment_mode: LedgerEntry['paymentMode'];
    paid_paise: number; payment_ref: string | null; channel: LedgerEntry['channel']; occurred_at: string; due_date: string | null; notes: string | null;
    version: number; supersedes_id: string | null; voided: boolean; receipt_token: string; receipt_status: ReceiptStatus; sample: boolean; created_at: string;
  }[];
  payments: { id: string; entry_id: string; amount_paise: number; mode: Payment['mode']; ref: string | null; paid_at: string; created_at: string }[];
  storefront: {
    id: string; slug: string; published: boolean; display_name: string; show_materials: boolean; grade_codes: string[]; zones: string[];
    pickup_days: number[]; rates: Record<string, number>; show_phone: boolean; phone: string | null; note: string | null; updated_at: string;
  } | null;
}

export type OutboxOp = 'upsert_customer' | 'remove_customer' | 'sync_ledger_entry' | 'record_payment' | 'upsert_storefront';

export interface OutboxItem {
  seq: number;
  idempotencyKey: string;
  op: OutboxOp;
  recordTable: 'customers' | 'entries' | 'payments' | 'storefront';
  recordId: string;
  payload: string;
  status: 'queued' | 'failed' | 'done';
  attempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
}

export interface NewEntryInput {
  direction: Direction;
  customerId: string | null;
  counterpartyName: string;
  counterpartyPhone: string | null;
  gradeCode: string;
  weightTenths: number;
  ratePaise: number;
  deductions: Deduction[];
  paymentMode: PaymentMode;
  paidPaise: number;
  paymentRef: string | null;
  channel: Channel;
  occurredAt?: string;
  dueDate?: string | null;
  notes?: string | null;
  sample?: boolean;
}

interface EntryRow {
  id: string;
  org_id: string | null;
  direction: Direction;
  customer_id: string | null;
  counterparty_name: string;
  counterparty_phone: string | null;
  grade_code: string;
  weight_tenths: number;
  rate_paise: number;
  deductions: string;
  payment_mode: PaymentMode;
  paid_paise: number;
  payment_ref: string | null;
  channel: Channel;
  occurred_at: string;
  due_date: string | null;
  notes: string | null;
  version: number;
  supersedes_id: string | null;
  voided: number;
  receipt_token: string;
  receipt_status: ReceiptStatus;
  sample: number;
  sync_state: SyncState;
  created_at: string;
}

const toEntry = (r: EntryRow): LedgerEntry => ({
  id: r.id,
  orgId: r.org_id,
  direction: r.direction,
  customerId: r.customer_id,
  counterpartyName: r.counterparty_name,
  counterpartyPhone: r.counterparty_phone,
  gradeCode: r.grade_code,
  weightTenths: r.weight_tenths,
  ratePaise: r.rate_paise,
  deductions: JSON.parse(r.deductions) as Deduction[],
  paymentMode: r.payment_mode,
  paidPaise: r.paid_paise,
  paymentRef: r.payment_ref,
  channel: r.channel,
  occurredAt: r.occurred_at,
  dueDate: r.due_date,
  notes: r.notes,
  version: r.version,
  supersedesId: r.supersedes_id,
  voided: r.voided === 1,
  receiptToken: r.receipt_token,
  receiptStatus: r.receipt_status,
  sample: r.sample === 1,
  syncState: r.sync_state,
  createdAt: r.created_at,
});

/** Wire format sent to the server; matches public.sync_ledger_entry(jsonb). */
export function entryPayload(e: LedgerEntry) {
  return {
    client_id: e.id,
    direction: e.direction,
    customer_client_id: e.customerId,
    counterparty_name: e.counterpartyName,
    counterparty_phone: e.counterpartyPhone,
    grade_code: e.gradeCode,
    weight_kg: e.weightTenths / 10,
    rate_paise: e.ratePaise,
    deductions: e.deductions,
    payment_mode: e.paymentMode,
    paid_paise: e.paidPaise,
    payment_ref: e.paymentRef,
    channel: e.channel,
    occurred_at: e.occurredAt,
    due_date: e.dueDate,
    notes: e.notes,
    version: e.version,
    supersedes_client_id: e.supersedesId,
    voided: e.voided,
    receipt_token: e.receiptToken,
    sample: e.sample,
  };
}

export class LedgerRepo {
  constructor(
    private readonly db: SqlDriver,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private iso = () => this.now().toISOString();

  private async enqueue(op: OutboxOp, table: OutboxItem['recordTable'], recordId: string, payload: unknown, key = newId()) {
    await this.db.run(
      `INSERT INTO outbox (idempotency_key, op, record_table, record_id, payload, created_at) VALUES (?,?,?,?,?,?)`,
      [key, op, table, recordId, JSON.stringify(payload), this.iso()],
    );
  }

  // ── Customers (private to this business) ──────────────────────────────────
  async upsertCustomer(input: { id?: string; name: string; phone: string | null; kind: Customer['kind']; notes?: string | null }): Promise<string> {
    const id = input.id ?? newId();
    const ts = this.iso();
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO customers (id, name, phone, kind, notes, sync_state, created_at, updated_at)
         VALUES (?,?,?,?,?, 'queued', ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, phone=excluded.phone, kind=excluded.kind,
           notes=excluded.notes, removed=0, sync_state='queued', updated_at=excluded.updated_at`,
        [id, input.name.trim(), input.phone, input.kind, input.notes ?? null, ts, ts],
      );
      await this.enqueue('upsert_customer', 'customers', id, {
        client_id: id, name: input.name.trim(), phone: input.phone, kind: input.kind, notes: input.notes ?? null,
      });
    });
    return id;
  }

  /** Hides a customer here and tells the server. Past entries keep their name and stay as they are. */
  async removeCustomer(id: string): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run(`UPDATE customers SET removed = 1, sync_state = 'queued', updated_at = ? WHERE id = ?`, [this.iso(), id]);
      await this.enqueue('remove_customer', 'customers', id, { client_id: id });
    });
  }

  async listCustomers(): Promise<Customer[]> {
    const rows = await this.db.all<{ id: string; name: string; phone: string | null; kind: Customer['kind']; notes: string | null; sync_state: SyncState; created_at: string }>(
      `SELECT * FROM customers WHERE removed = 0 ORDER BY name COLLATE NOCASE`,
    );
    return rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone, kind: r.kind, notes: r.notes, syncState: r.sync_state, createdAt: r.created_at }));
  }

  // ── Ledger entries ────────────────────────────────────────────────────────
  /** Saves an entry and its outbox item in one transaction. Returns the new entry. */
  async addEntry(input: NewEntryInput, correction?: { supersedes: LedgerEntry }): Promise<LedgerEntry> {
    if (input.weightTenths <= 0) throw new Error('weight must be positive');
    if (input.ratePaise < 0) throw new Error('rate cannot be negative');
    if (input.paidPaise < 0) throw new Error('paid cannot be negative');
    const id = newId();
    const ts = this.iso();
    const entry: LedgerEntry = {
      id,
      orgId: null,
      direction: input.direction,
      customerId: input.customerId,
      counterpartyName: input.counterpartyName.trim(),
      counterpartyPhone: input.counterpartyPhone,
      gradeCode: input.gradeCode,
      weightTenths: input.weightTenths,
      ratePaise: input.ratePaise,
      deductions: input.deductions,
      paymentMode: input.paymentMode,
      paidPaise: input.paidPaise,
      paymentRef: input.paymentRef,
      channel: input.channel,
      occurredAt: input.occurredAt ?? ts,
      dueDate: input.dueDate ?? null,
      notes: input.notes ?? null,
      version: correction ? correction.supersedes.version + 1 : 1,
      supersedesId: correction ? correction.supersedes.id : null,
      voided: false,
      // A correction keeps the same receipt link so the counterparty sees the latest version.
      receiptToken: correction ? correction.supersedes.receiptToken : newToken(),
      receiptStatus: 'private',
      sample: input.sample ?? false,
      syncState: 'queued',
      createdAt: ts,
    };
    await this.db.transaction(async () => {
      if (correction) {
        // Free the unique token on the old version; the old row itself is kept unchanged otherwise.
        await this.db.run(`UPDATE entries SET receipt_token = receipt_token || ':v' || version WHERE id = ?`, [correction.supersedes.id]);
      }
      await this.db.run(
        `INSERT INTO entries (id, org_id, direction, customer_id, counterparty_name, counterparty_phone, grade_code,
           weight_tenths, rate_paise, deductions, payment_mode, paid_paise, payment_ref, channel, occurred_at, due_date,
           notes, version, supersedes_id, voided, receipt_token, receipt_status, sample, sync_state, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          entry.id, null, entry.direction, entry.customerId, entry.counterpartyName, entry.counterpartyPhone, entry.gradeCode,
          entry.weightTenths, entry.ratePaise, JSON.stringify(entry.deductions), entry.paymentMode, entry.paidPaise,
          entry.paymentRef, entry.channel, entry.occurredAt, entry.dueDate, entry.notes, entry.version, entry.supersedesId,
          0, entry.receiptToken, entry.receiptStatus, entry.sample ? 1 : 0, 'queued', entry.createdAt,
        ],
      );
      await this.enqueue('sync_ledger_entry', 'entries', id, entryPayload(entry), id);
    });
    return entry;
  }

  async listEntries(opts: { includeHistory?: boolean } = {}): Promise<LedgerEntry[]> {
    const rows = await this.db.all<EntryRow>(
      opts.includeHistory
        ? `SELECT * FROM entries ORDER BY occurred_at DESC, created_at DESC`
        : `SELECT * FROM entries e WHERE e.voided = 0
             AND NOT EXISTS (SELECT 1 FROM entries n WHERE n.supersedes_id = e.id)
           ORDER BY occurred_at DESC, created_at DESC`,
    );
    return rows.map(toEntry);
  }

  async getEntry(id: string): Promise<LedgerEntry | null> {
    const r = await this.db.get<EntryRow>(`SELECT * FROM entries WHERE id = ?`, [id]);
    return r ? toEntry(r) : null;
  }

  async entryHistory(id: string): Promise<LedgerEntry[]> {
    const rows = await this.db.all<EntryRow>(
      `WITH RECURSIVE chain(id) AS (
         SELECT ? UNION SELECT e.supersedes_id FROM entries e JOIN chain c ON e.id = c.id WHERE e.supersedes_id IS NOT NULL
       ) SELECT * FROM entries WHERE id IN (SELECT id FROM chain) ORDER BY version DESC`,
      [id],
    );
    return rows.map(toEntry);
  }

  async setReceiptStatus(receiptToken: string, status: ReceiptStatus): Promise<void> {
    await this.db.run(`UPDATE entries SET receipt_status = ? WHERE receipt_token = ?`, [status, receiptToken]);
  }

  // ── Payments against an entry (partial payments) ────────────────────────
  async addPayment(input: { entryId: string; amountPaise: number; mode: Payment['mode']; ref: string | null }): Promise<string> {
    if (input.amountPaise <= 0) throw new Error('payment must be positive');
    const id = newId();
    const ts = this.iso();
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO payments (id, entry_id, amount_paise, mode, ref, paid_at, created_at) VALUES (?,?,?,?,?,?,?)`,
        [id, input.entryId, input.amountPaise, input.mode, input.ref, ts, ts],
      );
      await this.enqueue('record_payment', 'payments', id, {
        client_id: id, entry_client_id: input.entryId, amount_paise: input.amountPaise, mode: input.mode, ref: input.ref, paid_at: ts,
      }, id);
    });
    return id;
  }

  async listPayments(): Promise<Payment[]> {
    const rows = await this.db.all<{ id: string; entry_id: string; amount_paise: number; mode: Payment['mode']; ref: string | null; paid_at: string; sync_state: SyncState }>(
      `SELECT * FROM payments ORDER BY paid_at DESC`,
    );
    return rows.map((r) => ({ id: r.id, entryId: r.entry_id, amountPaise: r.amount_paise, mode: r.mode, ref: r.ref, paidAt: r.paid_at, syncState: r.sync_state }));
  }

  // ── Outbox ────────────────────────────────────────────────────────────────
  async pendingOutbox(limit = 25): Promise<OutboxItem[]> {
    const rows = await this.db.all<{
      seq: number; idempotency_key: string; op: OutboxOp; record_table: OutboxItem['recordTable']; record_id: string;
      payload: string; status: OutboxItem['status']; attempts: number; next_attempt_at: string | null; last_error: string | null;
    }>(
      `SELECT * FROM outbox WHERE status = 'queued' AND (next_attempt_at IS NULL OR next_attempt_at <= ?) ORDER BY seq LIMIT ?`,
      [this.iso(), limit],
    );
    return rows.map((r) => ({
      seq: r.seq, idempotencyKey: r.idempotency_key, op: r.op, recordTable: r.record_table, recordId: r.record_id,
      payload: r.payload, status: r.status, attempts: r.attempts, nextAttemptAt: r.next_attempt_at, lastError: r.last_error,
    }));
  }

  async outboxCounts(): Promise<{ queued: number; failed: number }> {
    const r = await this.db.get<{ queued: number; failed: number }>(
      `SELECT SUM(status='queued') AS queued, SUM(status='failed') AS failed FROM outbox`,
    );
    return { queued: r?.queued ?? 0, failed: r?.failed ?? 0 };
  }

  async markDone(item: OutboxItem): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run(`UPDATE outbox SET status='done', last_error=NULL WHERE seq = ?`, [item.seq]);
      // Record is synced only when nothing else for it is still waiting.
      await this.db.run(
        `UPDATE ${item.recordTable} SET sync_state='synced' WHERE id = ?
           AND NOT EXISTS (SELECT 1 FROM outbox WHERE record_id = ? AND status != 'done')`,
        [item.recordId, item.recordId],
      );
    });
  }

  /** Transient failure: retry later with exponential backoff (max 30 min). */
  async markRetry(item: OutboxItem, error: string): Promise<void> {
    const delayMs = Math.min(30 * 60_000, 2 ** item.attempts * 5_000);
    const next = new Date(this.now().getTime() + delayMs).toISOString();
    await this.db.run(`UPDATE outbox SET attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE seq = ?`, [next, error, item.seq]);
  }

  /** Permanent failure (server rejected the data): surface it on the record. */
  async markFailed(item: OutboxItem, error: string): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run(`UPDATE outbox SET status='failed', attempts = attempts + 1, last_error = ? WHERE seq = ?`, [error, item.seq]);
      await this.db.run(`UPDATE ${item.recordTable} SET sync_state='failed' WHERE id = ?`, [item.recordId]);
    });
  }

  /** User taps "retry" on a failed record. */
  async retryFailed(): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run(`UPDATE outbox SET status='queued', next_attempt_at=NULL WHERE status='failed'`);
      for (const t of ['customers', 'entries', 'payments', 'storefront'] as const) {
        await this.db.run(`UPDATE ${t} SET sync_state='queued' WHERE sync_state='failed'`);
      }
    });
  }

  async receiptTokens(): Promise<string[]> {
    const rows = await this.db.all<{ receipt_token: string }>(
      `SELECT receipt_token FROM entries WHERE receipt_token NOT LIKE '%:v%' AND sync_state = 'synced'`,
    );
    return rows.map((r) => r.receipt_token);
  }

  // ── Storefront (one per business) ─────────────────────────────────────────
  async getStorefront(): Promise<Storefront | null> {
    const r = await this.db.get<{
      id: string; slug: string; published: number; display_name: string; show_materials: number; grade_codes: string; zones: string;
      pickup_days: string; show_rates: number; rates: string; show_phone: number; phone: string | null; note: string | null;
      sync_state: SyncState; updated_at: string;
    }>(`SELECT * FROM storefront LIMIT 1`);
    if (!r) return null;
    return {
      id: r.id, slug: r.slug, published: r.published === 1, displayName: r.display_name, showMaterials: r.show_materials === 1,
      gradeCodes: JSON.parse(r.grade_codes) as string[], zones: JSON.parse(r.zones) as string[], pickupDays: JSON.parse(r.pickup_days) as number[],
      showRates: r.show_rates === 1, rates: JSON.parse(r.rates) as Record<string, number>, showPhone: r.show_phone === 1, phone: r.phone,
      note: r.note, syncState: r.sync_state, updatedAt: r.updated_at,
    };
  }

  async saveStorefront(sf: Omit<Storefront, 'syncState' | 'updatedAt'>): Promise<void> {
    const ts = this.iso();
    await this.db.transaction(async () => {
      await this.db.run(`DELETE FROM storefront WHERE id != ?`, [sf.id]);
      await this.db.run(
        `INSERT INTO storefront (id, slug, published, display_name, show_materials, grade_codes, zones, pickup_days, show_rates, rates,
           show_phone, phone, note, sync_state, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, 'queued', ?)
         ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, published=excluded.published, display_name=excluded.display_name,
           show_materials=excluded.show_materials, grade_codes=excluded.grade_codes, zones=excluded.zones, pickup_days=excluded.pickup_days,
           show_rates=excluded.show_rates, rates=excluded.rates, show_phone=excluded.show_phone, phone=excluded.phone, note=excluded.note,
           sync_state='queued', updated_at=excluded.updated_at`,
        [sf.id, sf.slug, sf.published ? 1 : 0, sf.displayName.trim(), sf.showMaterials ? 1 : 0, JSON.stringify(sf.gradeCodes),
          JSON.stringify(sf.zones), JSON.stringify(sf.pickupDays), sf.showRates ? 1 : 0, JSON.stringify(sf.rates), sf.showPhone ? 1 : 0,
          sf.phone, sf.note, ts],
      );
      await this.enqueue('upsert_storefront', 'storefront', sf.id, {
        slug: sf.slug, published: sf.published, display_name: sf.displayName.trim(), show_materials: sf.showMaterials,
        grade_codes: sf.gradeCodes, zones: sf.zones, pickup_days: sf.pickupDays, show_rates: sf.showRates, rates: sf.rates,
        show_phone: sf.showPhone, phone: sf.phone, note: sf.note,
      });
    });
  }

  /**
   * Adds records downloaded from the server (public.my_ledger_download) that this device does not have.
   * Never overwrites a local row: anything already here, including unsent changes, wins. Rows arrive oldest
   * version first, so a correction always finds the entry it replaces.
   */
  async importDownload(d: LedgerDownload): Promise<{ customers: number; entries: number; payments: number }> {
    const count = async () => {
      const r = await this.db.get<{ c: number; e: number; p: number }>(
        `SELECT (SELECT COUNT(*) FROM customers) AS c, (SELECT COUNT(*) FROM entries) AS e, (SELECT COUNT(*) FROM payments) AS p`,
      );
      return { customers: r?.c ?? 0, entries: r?.e ?? 0, payments: r?.p ?? 0 };
    };
    const before = await count();
    await this.db.transaction(async () => {
      for (const c of d.customers) {
        await this.db.run(
          `INSERT OR IGNORE INTO customers (id, name, phone, kind, notes, sync_state, created_at, updated_at) VALUES (?,?,?,?,?, 'synced', ?, ?)`,
          [c.id, c.name, c.phone, c.kind, c.notes, c.created_at, c.updated_at],
        );
      }
      for (const e of d.entries) {
        await this.db.run(
          `INSERT OR IGNORE INTO entries (id, org_id, direction, customer_id, counterparty_name, counterparty_phone, grade_code,
             weight_tenths, rate_paise, deductions, payment_mode, paid_paise, payment_ref, channel, occurred_at, due_date,
             notes, version, supersedes_id, voided, receipt_token, receipt_status, sample, sync_state, created_at)
           SELECT ?, NULL, ?, (SELECT id FROM customers WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                  (SELECT id FROM entries WHERE id = ?), ?, ?, ?, ?, 'synced', ?`,
          [
            e.id, e.direction, e.customer_id, e.counterparty_name, e.counterparty_phone, e.grade_code, e.weight_tenths, e.rate_paise,
            JSON.stringify(e.deductions), e.payment_mode, e.paid_paise, e.payment_ref, e.channel, e.occurred_at, e.due_date, e.notes,
            e.version, e.supersedes_id, e.voided ? 1 : 0, e.receipt_token, e.receipt_status, e.sample ? 1 : 0, e.created_at,
          ],
        );
      }
      for (const p of d.payments) {
        await this.db.run(
          `INSERT OR IGNORE INTO payments (id, entry_id, amount_paise, mode, ref, paid_at, sync_state, created_at)
           SELECT ?, ?, ?, ?, ?, ?, 'synced', ? WHERE EXISTS (SELECT 1 FROM entries WHERE id = ?)`,
          [p.id, p.entry_id, p.amount_paise, p.mode, p.ref, p.paid_at, p.created_at, p.entry_id],
        );
      }
      // Customers removed elsewhere (another phone, or deleted on the server) disappear here too, unless this
      // phone has unsent changes to them. A synced customer the server no longer has at all was deleted there.
      const live = d.customers.map((c) => c.id);
      for (const id of d.removed_customers ?? []) {
        await this.db.run(`UPDATE customers SET removed = 1 WHERE id = ? AND sync_state = 'synced'`, [id]);
      }
      for (const id of live) {
        await this.db.run(`UPDATE customers SET removed = 0 WHERE id = ? AND sync_state = 'synced'`, [id]); // brought back elsewhere
      }
      await this.db.run(
        `UPDATE customers SET removed = 1 WHERE sync_state = 'synced' AND removed = 0
           AND id NOT IN (${live.map(() => '?').join(',') || "''"})`,
        live,
      );
      const sf = d.storefront;
      if (sf) {
        await this.db.run(
          `INSERT INTO storefront (id, slug, published, display_name, show_materials, grade_codes, zones, pickup_days, show_rates, rates,
             show_phone, phone, note, sync_state, updated_at)
           SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?, 'synced', ? WHERE NOT EXISTS (SELECT 1 FROM storefront)`,
          [
            sf.id, sf.slug, sf.published ? 1 : 0, sf.display_name, sf.show_materials ? 1 : 0, JSON.stringify(sf.grade_codes),
            JSON.stringify(sf.zones), JSON.stringify(sf.pickup_days), Object.keys(sf.rates).length > 0 ? 1 : 0, JSON.stringify(sf.rates),
            sf.show_phone ? 1 : 0, sf.phone, sf.note, sf.updated_at,
          ],
        );
      }
    });
    const after = await count();
    return { customers: after.customers - before.customers, entries: after.entries - before.entries, payments: after.payments - before.payments };
  }

  async wipe(): Promise<void> {
    await this.db.exec(`DELETE FROM outbox; DELETE FROM payments; DELETE FROM entries; DELETE FROM customers; DELETE FROM storefront;`);
  }
}
