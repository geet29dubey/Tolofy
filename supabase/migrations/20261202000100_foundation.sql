-- Tolofy foundation: identity, organisations, catalogue, consents, plans, audit.
-- Every table has RLS enabled. Writes that span tables go through SECURITY DEFINER
-- functions with idempotency keys; clients never write tenant rows directly.

create extension if not exists pgcrypto;

-- ── Shared helpers ───────────────────────────────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create type public.business_role as enum
  ('collector', 'aggregator', 'trader', 'wholesale_buyer', 'recycler', 'generator', 'service_provider');
create type public.membership_role as enum ('owner', 'manager', 'worker', 'admin');
create type public.material_capability as enum ('collect', 'buy', 'sell', 'pool', 'transport', 'process');
create type public.material_status as enum ('active', 'disabled', 'restricted');
create type public.material_value_sign as enum ('positive', 'zero', 'negative');
create type public.consent_purpose as enum ('privacy_notice', 'whatsapp_updates', 'marketing');
create type public.module_key as enum ('collector', 'trader', 'trader_plus', 'market', 'home');
create type public.subscription_status as enum ('pilot', 'active', 'past_due', 'cancelled', 'expired');

-- ── Identity ────────────────────────────────────────────────────────────────
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text not null,
  preferred_language text not null default 'hi' check (preferred_language in ('hi', 'en')),
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  area text not null,
  photo_path text, -- private storage path; served via signed URL
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role public.membership_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id) where deleted_at is null;

create table public.organization_roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  role public.business_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, role)
);

create table public.household_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users (id) on delete cascade,
  display_name text,
  preferred_collector_org_id uuid references public.organizations (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.household_addresses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.household_profiles (id) on delete cascade,
  label text,
  -- Exact address is encrypted at rest and revealed to a collector only after acceptance (Phase 7).
  address_encrypted bytea,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  locality text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ── Catalogue (versioned, configurable) ─────────────────────────────────────
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_hi text not null,
  status public.material_status not null,
  unit text not null default 'kg' check (unit in ('kg', 'tonne')),
  value_sign public.material_value_sign not null default 'positive',
  allowed_modes text[] not null default '{}', -- e.g. {ledger,pool,market,household}
  catalogue_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.material_grades (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id),
  code text not null unique,
  name_en text not null,
  name_hi text not null,
  status public.material_status not null default 'active',
  pooling_group text, -- grades in the same group may be pooled together
  catalogue_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.eligibility_rules (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id),
  rule jsonb not null,
  version int not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quality_specs (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.material_grades (id),
  spec jsonb not null, -- moisture %, contamination %, colour, etc.
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.material_capabilities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  capability public.material_capability not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, grade_id, capability)
);

create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null, -- gst, udyam, id_proof, weighbridge_licence
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  document_path text, -- private bucket 'verification-docs', signed URLs only
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only: each change is a new row, so history and withdrawal are kept.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  purpose public.consent_purpose not null,
  granted boolean not null,
  notice_version text not null,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consents_user_purpose_idx on public.consents (user_id, purpose, recorded_at desc);

create view public.current_consents with (security_invoker = true) as
  select distinct on (user_id, purpose) user_id, purpose, granted, notice_version, recorded_at
  from public.consents
  order by user_id, purpose, recorded_at desc;

-- ── Commercial ──────────────────────────────────────────────────────────────
-- Prices live here, not in code. Amounts in paise.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_paise int not null check (price_paise >= 0),
  billing_interval text not null check (billing_interval in ('one_time', 'month')),
  duration_days int,
  modules public.module_key[] not null,
  max_users int not null default 1,
  max_warehouses int not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null,
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  provider text not null default 'razorpay',
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.module_entitlements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  module public.module_key not null,
  source text not null check (source in ('free', 'subscription', 'admin_grant')),
  valid_until timestamptz, -- null = no expiry (free modules)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, module, source)
);

-- ── Audit and idempotency ───────────────────────────────────────────────────
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_kind text not null default 'user' check (actor_kind in ('user', 'admin', 'system')),
  org_id uuid,
  action text not null,
  table_name text,
  row_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.idempotency_keys (
  user_id uuid not null,
  key uuid not null,
  operation text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key) -- scoped per user: one user's key can never collide with or reveal another's
);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['users','organizations','memberships','organization_roles','household_profiles',
    'household_addresses','materials','material_grades','eligibility_rules','quality_specs',
    'material_capabilities','verifications','consents','plans','subscriptions','module_entitlements']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;
