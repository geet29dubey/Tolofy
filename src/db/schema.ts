import type { SqlDriver } from './driver';

/**
 * Local, on-device schema. Append-only list: never edit a shipped migration,
 * add a new one. user_version tracks what has been applied.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    kind TEXT NOT NULL DEFAULT 'both',
    notes TEXT,
    sync_state TEXT NOT NULL DEFAULT 'queued',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE entries (
    id TEXT PRIMARY KEY,
    org_id TEXT,
    direction TEXT NOT NULL CHECK (direction IN ('buy','sell')),
    customer_id TEXT REFERENCES customers(id),
    counterparty_name TEXT NOT NULL,
    counterparty_phone TEXT,
    grade_code TEXT NOT NULL,
    weight_tenths INTEGER NOT NULL CHECK (weight_tenths > 0),
    rate_paise INTEGER NOT NULL CHECK (rate_paise >= 0),
    deductions TEXT NOT NULL DEFAULT '[]',
    payment_mode TEXT NOT NULL,
    paid_paise INTEGER NOT NULL DEFAULT 0,
    payment_ref TEXT,
    channel TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    due_date TEXT,
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    supersedes_id TEXT REFERENCES entries(id),
    voided INTEGER NOT NULL DEFAULT 0,
    receipt_token TEXT NOT NULL UNIQUE,
    receipt_status TEXT NOT NULL DEFAULT 'private',
    sample INTEGER NOT NULL DEFAULT 0,
    sync_state TEXT NOT NULL DEFAULT 'queued',
    created_at TEXT NOT NULL
  );
  CREATE INDEX entries_occurred_idx ON entries (occurred_at DESC);
  CREATE TABLE payments (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL REFERENCES entries(id),
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    mode TEXT NOT NULL,
    ref TEXT,
    paid_at TEXT NOT NULL,
    sync_state TEXT NOT NULL DEFAULT 'queued',
    created_at TEXT NOT NULL
  );
  CREATE TABLE outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    idempotency_key TEXT NOT NULL UNIQUE,
    op TEXT NOT NULL,
    record_table TEXT NOT NULL,
    record_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','failed','done')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT,
    last_error TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX outbox_status_idx ON outbox (status, seq);
  `,
  `
  CREATE TABLE storefront (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    published INTEGER NOT NULL DEFAULT 0,
    display_name TEXT NOT NULL,
    show_materials INTEGER NOT NULL DEFAULT 1,
    grade_codes TEXT NOT NULL DEFAULT '[]',
    zones TEXT NOT NULL DEFAULT '[]',
    pickup_days TEXT NOT NULL DEFAULT '[]',
    show_rates INTEGER NOT NULL DEFAULT 0,
    rates TEXT NOT NULL DEFAULT '{}',
    show_phone INTEGER NOT NULL DEFAULT 0,
    phone TEXT,
    note TEXT,
    sync_state TEXT NOT NULL DEFAULT 'queued',
    updated_at TEXT NOT NULL
  );
  `,
  `
  -- Phase 8: lookups of corrected versions and payments by entry stay fast on large ledgers.
  CREATE INDEX IF NOT EXISTS entries_supersedes_idx ON entries (supersedes_id);
  CREATE INDEX IF NOT EXISTS payments_entry_idx ON payments (entry_id);
  CREATE INDEX IF NOT EXISTS outbox_record_idx ON outbox (record_id, status);
  `,
  `
  -- Customers removed in the app or on the server: hidden from lists, kept for past entries.
  ALTER TABLE customers ADD COLUMN removed INTEGER NOT NULL DEFAULT 0;
  `,
];

export async function migrate(db: SqlDriver): Promise<void> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[v] ?? '');
      await db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
