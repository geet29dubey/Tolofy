-- Phase 5: Tolofy Trader (paid). Pools, lot reservations, dispatch, weight
-- reconciliation, load costs, team and billing. Trader functions need the
-- 'trader' module; team and extra warehouses need 'trader_plus'.

-- ── Supplier terms, warehouses ──────────────────────────────────────────────
alter table public.private_customers add column payment_terms_days int not null default 0 check (payment_terms_days between 0 and 180);

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 60),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  area text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);

-- ── Pool economics and reservations ─────────────────────────────────────────
alter table public.pools
  add column buyer_name text,
  add column buyer_rate_paise int check (buyer_rate_paise >= 0),
  add column buyer_payment_days int check (buyer_payment_days between 0 and 120),
  add column warehouse_id uuid references public.warehouses (id),
  add column locked_at timestamptz;

-- A reservation of a quantity for a pool: from the trader's own stock or an accepted commitment.
-- Splitting = several allocations from one source; merging = several sources in one pool.
create table public.lot_allocations (
  id uuid primary key default gen_random_uuid(),
  pool_id uuid not null references public.pools (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade, -- pool owner
  kind text not null check (kind in ('own_stock', 'commitment')),
  commitment_id uuid references public.pool_commitments (id),
  supplier_name text not null,
  grade_id uuid not null references public.material_grades (id),
  kg numeric(12, 1) not null check (kg > 0),
  rate_paise int not null check (rate_paise >= 0), -- acquisition cost per kg
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'commitment') = (commitment_id is not null))
);
create index lot_allocations_pool_idx on public.lot_allocations (pool_id) where released_at is null;

-- ── Dispatch and reconciliation ─────────────────────────────────────────────
create type public.weigh_step as enum ('supplier_receipt', 'warehouse_intake', 'dispatch', 'buyer_received', 'accepted');

create table public.manifests (
  id uuid primary key default gen_random_uuid(),
  pool_id uuid not null unique references public.pools (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  vehicle_no text not null check (length(vehicle_no) between 4 and 15),
  driver_name text,
  buyer_reconfirmed_at timestamptz not null,
  buyer_reconfirm_note text,
  buyer_deduction_paise bigint not null default 0 check (buyer_deduction_paise >= 0),
  dispatched_at timestamptz not null default now(),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every weight is an observation; corrections are new versions that supersede, never overwrite.
create table public.weighment_observations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  manifest_id uuid not null references public.manifests (id) on delete cascade,
  step public.weigh_step not null,
  kg numeric(12, 1) not null check (kg >= 0),
  source text not null check (source in ('weighbridge', 'scale', 'manual')),
  ticket_no text,
  evidence_path text,
  party text not null default 'self' check (party in ('self', 'supplier', 'buyer', 'transporter')),
  observed_at timestamptz not null default now(),
  version int not null default 1,
  supersedes_id uuid references public.weighment_observations (id),
  recorded_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index weighment_one_successor on public.weighment_observations (supersedes_id) where supersedes_id is not null;

create table public.reconciliation_exceptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  manifest_id uuid not null references public.manifests (id) on delete cascade,
  from_step public.weigh_step not null,
  to_step public.weigh_step not null,
  diff_kg numeric(12, 1) not null,
  classification text not null check (classification in ('warehouse', 'transit', 'quality_deduction', 'other')),
  note text check (length(note) <= 500),
  evidence_path text,
  recovered_paise bigint not null default 0 check (recovered_paise >= 0), -- recovered from a supplier or transporter
  version int not null default 1,
  supersedes_id uuid references public.reconciliation_exceptions (id),
  recorded_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.load_costs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  pool_id uuid not null references public.pools (id) on delete cascade,
  kind text not null check (kind in ('pickup', 'freight', 'sorting', 'weighment', 'other')),
  amount_paise bigint not null check (amount_paise >= 0),
  projected boolean not null, -- projected (plan) vs actual (paid)
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Team ────────────────────────────────────────────────────────────────────
create table public.team_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  phone text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  role public.membership_role not null check (role in ('manager', 'worker')),
  token text not null unique check (length(token) >= 32),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Billing (SaaS fees only; never trade money) ─────────────────────────────
alter table public.plans add column razorpay_plan_id text; -- set by an admin for monthly plans
alter table public.subscriptions add column plan_code text, add column cancel_at_period_end boolean not null default false;
create unique index subscriptions_one_live on public.subscriptions (org_id) where status in ('pilot', 'active', 'past_due');

create table public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  plan_code text not null,
  amount_paise int not null,
  provider text not null default 'razorpay',
  provider_payment_id text not null unique,
  invoice_url text,
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, event_id)
);

do $$
declare t text;
begin
  foreach t in array array['warehouses','lot_allocations','manifests','weighment_observations','reconciliation_exceptions',
                            'load_costs','team_invites','billing_payments','webhook_events'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  foreach t in array array['warehouses','lot_allocations','manifests','weighment_observations','reconciliation_exceptions','load_costs','billing_payments'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_org_member(org_id))', t || '_member', t);
  end loop;
end $$;
-- Team invites: owners and managers see their org's invites. webhook_events: service role only.
grant select on public.team_invites to authenticated;
create policy team_invites_admin on public.team_invites for select to authenticated
  using (public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));
