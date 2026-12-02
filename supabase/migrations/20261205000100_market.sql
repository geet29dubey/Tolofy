-- Phase 4: Tolofy Market — buyer requirements, offers and listings, matching,
-- pools and pool invitations. Tolofy never buys, holds stock or money, and
-- never auto-sells: every commitment is an explicit, revocable choice.

create type public.requirement_status as enum ('open', 'fulfilled', 'withdrawn');
create type public.offer_status as enum ('open', 'accepted', 'declined', 'withdrawn');
create type public.pool_status as enum ('planning', 'locked', 'dispatched', 'closed', 'cancelled');
create type public.commitment_state as enum ('invited', 'accepted', 'declined', 'withdrawn');

-- Matching thresholds, kept in one place so they can be tuned.
create or replace function private.market_min_pincode_prefix() returns int language sql immutable as $$ select 2 $$;
create or replace function private.requirement_ttl() returns interval language sql immutable as $$ select interval '7 days' $$;

create or replace function private.pincode_prefix(a text, b text) returns int
language sql immutable as $$
  select coalesce(max(n), 0) from generate_series(1, 6) n where left(a, n) = left(b, n)
$$;

create or replace function private.org_has_business_role(p_org uuid, p_roles public.business_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.organization_roles r where r.org_id = p_org and r.role = any (p_roles))
$$;

-- Verified record = receipts the counterparty confirmed (both sides agreed). Self-reported entries never count.
create or replace function private.verified_trades(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.receipts r
  where r.org_id = p_org and r.counterparty_status = 'confirmed' and r.updated_at > now() - interval '180 days'
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────
create table public.buyer_requirements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  min_lot_kg numeric(12, 1) not null check (min_lot_kg > 0),
  max_lot_kg numeric(12, 1) not null,
  target_kg numeric(12, 1) not null,
  indicative_rate_paise int check (indicative_rate_paise >= 0),
  acceptance_terms text not null check (length(acceptance_terms) between 3 and 500),
  max_moisture_pct numeric(4, 1) check (max_moisture_pct between 0 and 100),
  freight_terms text not null check (freight_terms in ('buyer_pays', 'seller_pays', 'shared')),
  payment_days int not null check (payment_days between 0 and 120),
  delivery_pincode text not null check (delivery_pincode ~ '^[1-9][0-9]{5}$'),
  delivery_area text not null,
  status public.requirement_status not null default 'open',
  confirmed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  sample boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_lot_kg >= min_lot_kg and target_kg >= min_lot_kg)
);
create index buyer_requirements_open_idx on public.buyer_requirements (grade_id, expires_at) where status = 'open';

-- An offer answers a requirement; a listing (requirement_id null) publishes available stock.
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  requirement_id uuid references public.buyer_requirements (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  qty_kg numeric(12, 1) not null check (qty_kg > 0),
  net_rate_paise int check (net_rate_paise >= 0),
  collection_date date not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  area text not null,
  status public.offer_status not null default 'open',
  expires_at timestamptz not null,
  sample boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offers_requirement_idx on public.offers (requirement_id) where status = 'open';

create table public.pools (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  requirement_id uuid references public.buyer_requirements (id),
  grade_id uuid not null references public.material_grades (id),
  target_kg numeric(12, 1) not null check (target_kg > 0),
  consolidation_date date not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  area text not null,
  status public.pool_status not null default 'planning',
  sample boolean not null default false,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pool_commitments (
  id uuid primary key default gen_random_uuid(),
  pool_id uuid not null references public.pools (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  state public.commitment_state not null default 'invited',
  invited_kg numeric(12, 1) not null check (invited_kg > 0),
  committed_kg numeric(12, 1) check (committed_kg > 0),
  offered_rate_paise int not null check (offered_rate_paise >= 0), -- per kg, paid by the pool organiser
  freight_paise_per_kg int not null default 0 check (freight_paise_per_kg >= 0),
  expected_deduction_pct numeric(4, 1) not null default 0 check (expected_deduction_pct between 0 and 50),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pool_id, org_id)
);

-- Stock is visible to another business only through an explicit, revocable grant.
create table public.stock_visibility_grants (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  grantee_org_id uuid references public.organizations (id) on delete cascade, -- null = market listing
  grade_id uuid not null references public.material_grades (id),
  qty_kg numeric(12, 1) not null,
  source text not null check (source in ('listing', 'pool_commitment')),
  source_id uuid not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);

do $$
declare t text;
begin
  foreach t in array array['buyer_requirements','offers','pools','pool_commitments','stock_visibility_grants'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Own rows only. Cross-business views go through the RPCs below, which expose only market fields.
create policy requirements_own on public.buyer_requirements for select to authenticated using (public.is_org_member(org_id));
create policy offers_own_or_buyer on public.offers for select to authenticated using (
  public.is_org_member(org_id)
  or exists (select 1 from public.buyer_requirements r where r.id = requirement_id and public.is_org_member(r.org_id)));
-- Helpers avoid policy recursion between pools and pool_commitments.
create or replace function public.can_see_pool(p_pool uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pools p where p.id = p_pool and public.is_org_member(p.org_id))
      or exists (select 1 from public.pool_commitments c where c.pool_id = p_pool and public.is_org_member(c.org_id))
$$;
create or replace function public.owns_pool(p_pool uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pools p where p.id = p_pool and public.is_org_member(p.org_id))
$$;
revoke all on function public.can_see_pool(uuid) from public;
revoke all on function public.owns_pool(uuid) from public;
grant execute on function public.can_see_pool(uuid) to authenticated;
grant execute on function public.owns_pool(uuid) to authenticated;

create policy pools_party on public.pools for select to authenticated using (public.can_see_pool(id));
-- An invitee sees only its own commitment; the organiser sees all commitments in its pool.
create policy commitments_party on public.pool_commitments for select to authenticated
  using (public.is_org_member(org_id) or public.owns_pool(pool_id));
create policy grants_party on public.stock_visibility_grants for select to authenticated using (
  public.is_org_member(org_id) or (grantee_org_id is not null and public.is_org_member(grantee_org_id)));
