-- Phase 2: collector core — private customers, ledger, stock movements, dues,
-- payments and two-sided receipts. Money in paise; weight in kg (1 decimal).
-- Clients write only through the RPCs below; each is atomic and idempotent.

create type public.trade_direction as enum ('buy', 'sell');
create type public.payment_mode as enum ('cash', 'upi', 'credit');
create type public.trade_channel as enum ('walk_in', 'phone', 'whatsapp');
create type public.receipt_party_status as enum ('pending', 'confirmed', 'disputed');

-- ── Field encryption ────────────────────────────────────────────────────────
-- Key comes from Supabase Vault (secret 'field_encryption_key') when present,
-- else the 'app.field_key' setting (local tests). Never stored in a table.
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.field_key() returns text
language plpgsql stable security definer set search_path = public, private as $$
declare k text;
begin
  if exists (select 1 from information_schema.views where table_schema = 'vault' and table_name = 'decrypted_secrets') then
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'field_encryption_key' limit 1$q$ into k;
  end if;
  k := coalesce(k, nullif(current_setting('app.field_key', true), ''));
  if k is null then raise exception 'field encryption key not configured' using errcode = 'P0001'; end if;
  return k;
end $$;

-- pgcrypto lives in 'extensions' on Supabase and 'public' on plain Postgres; resolve at call time.
create or replace function private.extensions_pgp_sym_encrypt(p text) returns bytea
language plpgsql stable security definer set search_path = public, extensions, private as $$
begin return pgp_sym_encrypt(p, private.field_key()); end $$;
create or replace function private.enc(p text) returns bytea
language sql stable security definer set search_path = public, private as $$
  select case when p is null or p = '' then null else private.extensions_pgp_sym_encrypt(p) end
$$;
create or replace function public.dec(p bytea) returns text
language plpgsql stable security definer set search_path = public, extensions, private as $$
begin
  if p is null then return null; end if;
  return pgp_sym_decrypt(p, private.field_key());
end $$;
revoke all on function public.dec(bytea) from public;
grant execute on function public.dec(bytea) to authenticated; -- callers can only reach ciphertext RLS lets them read

-- ── Tables ──────────────────────────────────────────────────────────────────
create table public.private_customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  phone_enc bytea,
  kind text not null default 'both' check (kind in ('supplier', 'buyer', 'both')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (org_id, client_id)
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null,
  direction public.trade_direction not null,
  customer_id uuid references public.private_customers (id),
  counterparty_name text not null,
  counterparty_phone_enc bytea,
  grade_id uuid not null references public.material_grades (id),
  weight_kg numeric(12, 1) not null check (weight_kg > 0),
  rate_paise int not null check (rate_paise >= 0),
  net_weight_kg numeric(12, 1) not null,
  net_paise bigint not null,
  payment_mode public.payment_mode not null,
  paid_paise bigint not null default 0 check (paid_paise >= 0),
  payment_ref text,
  channel public.trade_channel not null,
  occurred_at timestamptz not null,
  due_date date,
  notes text,
  version int not null default 1,
  supersedes_id uuid references public.ledger_entries (id),
  chain_root_id uuid not null,
  voided boolean not null default false,
  sample boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, client_id)
);
create index ledger_entries_org_time_idx on public.ledger_entries (org_id, occurred_at desc);
create unique index ledger_entries_one_successor on public.ledger_entries (supersedes_id) where supersedes_id is not null;

create table public.ledger_deductions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.ledger_entries (id) on delete cascade,
  org_id uuid not null,
  kind text not null check (kind in ('weight', 'amount')),
  reason_code text not null check (reason_code in ('moisture', 'dust', 'contamination', 'freight', 'loading', 'other')),
  value numeric(12, 1) not null check (value >= 0), -- kg for weight, paise for amount
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only: a correction reverses the old movement and adds a new one.
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  delta_kg numeric(12, 1) not null,
  reason text not null check (reason in ('purchase', 'sale', 'correction_reversal', 'adjustment')),
  entry_id uuid references public.ledger_entries (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stock_movements_org_grade_idx on public.stock_movements (org_id, grade_id);

create view public.stock_on_hand with (security_invoker = true) as
  select org_id, grade_id, sum(delta_kg) as on_hand_kg, max(created_at) as last_movement_at
  from public.stock_movements group by org_id, grade_id;

-- One obligation per entry chain; corrections update the amount, payments stay attached.
create table public.obligations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  chain_root_id uuid not null unique,
  current_entry_id uuid not null references public.ledger_entries (id),
  customer_id uuid references public.private_customers (id),
  side text not null check (side in ('receivable', 'payable')),
  amount_paise bigint not null,
  paid_at_entry_paise bigint not null default 0,
  due_date date,
  disputed_paise bigint not null default 0, -- kept separate from what is owed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null,
  obligation_id uuid not null references public.obligations (id),
  amount_paise bigint not null check (amount_paise > 0),
  mode text not null check (mode in ('cash', 'upi')),
  reference text,
  paid_at timestamptz not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, client_id)
);

create view public.obligation_balances with (security_invoker = true) as
  select o.*, o.paid_at_entry_paise + coalesce(sum(p.amount_paise), 0) as paid_paise,
         greatest(0, o.amount_paise - o.paid_at_entry_paise - coalesce(sum(p.amount_paise), 0)) as due_paise
  from public.obligations o left join public.payments p on p.obligation_id = o.id
  group by o.id;

-- Two-sided receipt. The issuing business has confirmed by creating it; the
-- counterparty confirms or disputes through the link. One side only = private record.
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  token text not null unique check (length(token) >= 32),
  chain_root_id uuid not null unique,
  current_entry_id uuid not null references public.ledger_entries (id),
  counterparty_status public.receipt_party_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.receipt_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts (id) on delete cascade,
  entry_id uuid not null references public.ledger_entries (id), -- the version that was acknowledged
  action public.receipt_party_status not null check (action in ('confirmed', 'disputed')),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['private_customers','ledger_entries','ledger_deductions','stock_movements','obligations',
                            'payments','receipts','receipt_acknowledgements']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
grant select on public.stock_on_hand, public.obligation_balances to authenticated;

-- ── RLS: everything is private to the owning organisation ───────────────────
create policy customers_member on public.private_customers for select to authenticated using (public.is_org_member(org_id));
create policy entries_member on public.ledger_entries for select to authenticated using (public.is_org_member(org_id));
create policy deductions_member on public.ledger_deductions for select to authenticated using (public.is_org_member(org_id));
create policy movements_member on public.stock_movements for select to authenticated using (public.is_org_member(org_id));
create policy obligations_member on public.obligations for select to authenticated using (public.is_org_member(org_id));
create policy payments_member on public.payments for select to authenticated using (public.is_org_member(org_id));
create policy receipts_member on public.receipts for select to authenticated using (public.is_org_member(org_id));
create policy receipt_acks_member on public.receipt_acknowledgements for select to authenticated
  using (exists (select 1 from public.receipts r where r.id = receipt_id and public.is_org_member(r.org_id)));
