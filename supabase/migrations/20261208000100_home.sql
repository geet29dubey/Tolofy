-- Phase 7: Tolofy Home (households). Off by default: every household and
-- pickup function checks the server-side feature flag, not just the app.

create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.feature_flags (key, enabled) values ('home', false) on conflict do nothing;
alter table public.feature_flags enable row level security;
alter table public.feature_flags force row level security;
grant select on public.feature_flags to anon, authenticated;
create policy feature_flags_read on public.feature_flags for select to anon, authenticated using (true);

create or replace function private.require_feature(p_key text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce((select enabled from public.feature_flags where key = p_key), false) then
    raise exception 'this feature is not available yet' using errcode = '42501', hint = 'feature_disabled';
  end if;
end $$;

create type public.pickup_state as enum
  ('requested', 'accepted', 'scheduled', 'missed', 'weighed', 'customer_accepted', 'payment_confirmed', 'closed', 'cancelled', 'rejected', 'disputed');

-- Same transitions as backend/app/state_machines.py PICKUP.
create or replace function private.pickup_can(p_from public.pickup_state, p_to public.pickup_state) returns boolean
language sql immutable as $$
  select (p_from, p_to) in (
    ('requested', 'accepted'), ('requested', 'cancelled'), ('requested', 'rejected'),
    ('accepted', 'scheduled'), ('accepted', 'cancelled'),
    ('scheduled', 'weighed'), ('scheduled', 'missed'), ('scheduled', 'cancelled'),
    ('missed', 'scheduled'), ('missed', 'cancelled'),
    ('weighed', 'customer_accepted'), ('weighed', 'rejected'), ('weighed', 'disputed'),
    ('customer_accepted', 'payment_confirmed'), ('customer_accepted', 'disputed'),
    ('payment_confirmed', 'closed'), ('payment_confirmed', 'disputed'),
    ('disputed', 'customer_accepted'), ('disputed', 'payment_confirmed'), ('disputed', 'closed'), ('disputed', 'cancelled'))
$$;

-- ── Collectors who take household pickups ───────────────────────────────────
create table public.collector_profiles (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 2 and 60),
  photo_path text,                                   -- private bucket; shown via signed URL
  partner_id text not null unique,                   -- shown to households before the visit
  accepts_home_pickups boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collector_service_zones (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, pincode)
);

create table public.society_drives (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  society_name text not null check (length(trim(society_name)) between 2 and 80),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  locality text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Pickups ─────────────────────────────────────────────────────────────────
alter table public.household_profiles add column repeat_reminder_days int check (repeat_reminder_days between 7 and 120);

create table public.pickup_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.household_profiles (id) on delete cascade,
  address_id uuid not null references public.household_addresses (id),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  locality text not null,
  window_start timestamptz,
  window_end timestamptz,
  society_drive_id uuid references public.society_drives (id),
  preferred_org_id uuid references public.organizations (id),
  preferred_until timestamptz,          -- preferred collector sees it first, then it opens to all eligible
  assigned_org_id uuid references public.organizations (id),
  state public.pickup_state not null default 'requested',
  scheduled_for timestamptz,
  verify_code text check (verify_code ~ '^[0-9]{4}$'),
  code_verified_at timestamptz,
  code_attempts int not null default 0,
  notes text check (length(notes) <= 300),
  paid_paise bigint,
  payment_mode text check (payment_mode in ('cash', 'upi')),
  payment_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((window_start is not null and window_end > window_start) or society_drive_id is not null)
);
create index pickup_requests_open_idx on public.pickup_requests (pincode) where state = 'requested';

create table public.pickup_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  est_kg numeric(10, 1) not null check (est_kg > 0 and est_kg <= 500),
  photo_path text,
  actual_kg numeric(10, 1) check (actual_kg >= 0),
  rate_paise int check (rate_paise >= 0),
  deduction_paise int not null default 0 check (deduction_paise >= 0),
  deduction_reason text check (deduction_reason in ('moisture', 'dust', 'contamination', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pickup_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  from_state public.pickup_state,
  to_state public.pickup_state not null,
  actor text not null check (actor in ('household', 'collector', 'system')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pickup_receipts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.pickup_requests (id) on delete cascade,
  org_id uuid not null references public.organizations (id),
  receipt_no text not null unique,
  items jsonb not null,
  total_paise bigint not null,
  paid_paise bigint not null,
  payment_mode text not null,
  payment_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.pickup_requests (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (length(comment) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pickup_incidents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  reporter text not null check (reporter in ('household', 'collector')),
  reporter_user_id uuid not null,
  category text not null check (category in ('safety', 'behaviour', 'payment', 'no_show', 'weighing', 'other')),
  note text not null check (length(note) between 3 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.disputes drop constraint disputes_subject_type_check;
alter table public.disputes add constraint disputes_subject_type_check check (subject_type in ('receipt', 'weighment', 'settlement', 'pickup'));

do $$
declare t text;
begin
  foreach t in array array['collector_profiles','collector_service_zones','society_drives','pickup_requests','pickup_items','pickup_events',
                            'pickup_receipts','reviews','pickup_incidents'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Reads go through the RPCs below (which reveal the address only after acceptance).
-- Direct table access: collectors see their own profile/zones/drives/reviews; households see nothing directly.
grant select on public.collector_profiles, public.collector_service_zones, public.society_drives, public.reviews to authenticated;
create policy collector_profiles_own on public.collector_profiles for select to authenticated using (public.is_org_member(org_id));
create policy zones_own on public.collector_service_zones for select to authenticated using (public.is_org_member(org_id));
create policy drives_own on public.society_drives for select to authenticated using (public.is_org_member(org_id));
create policy reviews_own on public.reviews for select to authenticated using (public.is_org_member(org_id));
