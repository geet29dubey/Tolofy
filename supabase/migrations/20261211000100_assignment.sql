-- Tolofy Home: Tolofy assigns the collector. Households pick a time slot, never a collector;
-- collectors no longer pick requests from an open list. This protects route density.
-- Home has been switched off since it shipped, so the status change below only moves test rows.

-- ── Pickup statuses ─────────────────────────────────────────────────────────
-- requested → assigned → confirmed → en_route → weighed → completed, plus no_show, cancelled, disputed.
drop function if exists private.pickup_move(uuid, public.pickup_state, text, text);
drop function if exists private.pickup_can(public.pickup_state, public.pickup_state);
drop function if exists public.list_open_pickups();
drop index if exists public.pickup_requests_open_idx;
alter type public.pickup_state rename to pickup_state_v1;
create type public.pickup_state as enum
  ('requested', 'assigned', 'confirmed', 'en_route', 'weighed', 'completed', 'no_show', 'cancelled', 'disputed');

create or replace function private.pickup_state_from_v1(p text) returns public.pickup_state
language sql immutable as $$
  select (case p when 'accepted' then 'assigned' when 'scheduled' then 'confirmed' when 'missed' then 'no_show'
                 when 'customer_accepted' then 'weighed' when 'payment_confirmed' then 'weighed' when 'closed' then 'completed'
                 when 'rejected' then 'cancelled' else p end)::public.pickup_state
$$;
alter table public.pickup_requests alter column state drop default;
alter table public.pickup_requests alter column state type public.pickup_state using private.pickup_state_from_v1(state::text);
alter table public.pickup_requests alter column state set default 'requested';
alter table public.pickup_events alter column from_state type public.pickup_state using private.pickup_state_from_v1(from_state::text);
alter table public.pickup_events alter column to_state type public.pickup_state using private.pickup_state_from_v1(to_state::text);
drop function private.pickup_state_from_v1(text);
drop type public.pickup_state_v1;

-- The one place that decides which status changes are allowed. private.pickup_move() checks it;
-- the backend (state_machines.PICKUP) and app (features/home/pickupTransitions.json) mirror it and a test compares them.
create table public.pickup_transitions (
  from_state public.pickup_state not null,
  to_state public.pickup_state not null,
  primary key (from_state, to_state)
);
insert into public.pickup_transitions (from_state, to_state) values
  ('requested', 'assigned'), ('requested', 'cancelled'),
  ('assigned', 'confirmed'), ('assigned', 'requested'), ('assigned', 'no_show'), ('assigned', 'cancelled'),
  ('confirmed', 'en_route'), ('confirmed', 'requested'), ('confirmed', 'no_show'), ('confirmed', 'cancelled'),
  ('en_route', 'weighed'), ('en_route', 'no_show'), ('en_route', 'cancelled'),
  ('weighed', 'completed'), ('weighed', 'disputed'),
  ('no_show', 'requested'), ('no_show', 'cancelled'),
  ('disputed', 'completed'), ('disputed', 'cancelled');
alter table public.pickup_transitions enable row level security;
alter table public.pickup_transitions force row level security;
revoke all on public.pickup_transitions from anon;
grant select on public.pickup_transitions to authenticated;
create policy pickup_transitions_read on public.pickup_transitions for select to authenticated using (true);

create or replace function private.pickup_can(p_from public.pickup_state, p_to public.pickup_state) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pickup_transitions where from_state = p_from and to_state = p_to)
$$;

-- ── Assignment settings: every weight and limit in one place ────────────────
create table public.assignment_settings (
  key text primary key,
  value numeric not null,
  note text not null,
  updated_at timestamptz not null default now()
);
insert into public.assignment_settings (key, value, note) values
  ('max_stops_per_slot',          6,    'Most stops one collector takes in one slot'),
  ('weight_route',                0.40, 'Score weight: route fit (distance or density with the collector''s other stops in the slot)'),
  ('weight_reliability',          0.30, 'Score weight: few no-shows and weight disputes'),
  ('weight_fairness',             0.15, 'Score weight: boost for new collectors'),
  ('weight_preference',           0.15, 'Score weight: household kept this collector or joined by their invite'),
  ('route_max_km',                3,    'A stop this far or further from the collector''s nearest stop has route fit 0'),
  ('route_fit_empty',             0.5,  'Route fit when the collector has no stops in the slot yet'),
  ('preference_min_route_fit',    0.4,  'Preference bonus only counts when route fit is at least this'),
  ('fairness_new_pickups',        20,   'Collectors with fewer completed pickups than this get a fairness boost (full at 0, none at this)'),
  ('reliability_days',            30,   'Days of history used for reliability'),
  ('keep_after_completed',        2,    'Completed pickups with the same collector before "keep this collector" is offered'),
  ('avoid_days',                  30,   'After "request a different collector", that collector is not assigned to the household for this many days'),
  ('booking_days_ahead',          7,    'Days of slots shown to households'),
  ('booking_min_lead_minutes',    60,   'A slot must start at least this many minutes after booking'),
  ('confirm_before_minutes',      60,   'An assigned collector who has not accepted this long before the window is replaced'),
  ('phone_reveal_before_minutes', 30,   'Phone numbers show from this long before the arrival window (once confirmed)'),
  ('phone_reveal_after_minutes',  60,   'Phone numbers stop showing this long after the window ends'),
  ('reminder_before_minutes',     120,  'Reminder with the arrival window is sent this long before it'),
  ('no_show_grace_minutes',       30,   'A confirmed collector who has not set off this long after the window ends is marked as a no-show'),
  ('invite_valid_days',           30,   'How long a collector invite link works');
alter table public.assignment_settings enable row level security;
alter table public.assignment_settings force row level security;
revoke all on public.assignment_settings from anon, authenticated;

create or replace function private.setting(p_key text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  select value into v from public.assignment_settings where key = p_key;
  if v is null then raise exception 'missing assignment setting %', p_key; end if;
  return v;
end $$;

-- ── Zones and slots (set up by Tolofy staff) ────────────────────────────────
create table public.service_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  city text not null,
  pincodes text[] not null check (cardinality(pincodes) > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_zones_pincodes_idx on public.service_zones using gin (pincodes);

create table public.slots (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.service_zones (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),   -- ISO: 1 = Monday, IST
  start_time time not null,
  end_time time not null check (end_time > start_time),
  capacity int not null check (capacity between 1 and 500),     -- stops in this slot across all collectors
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zone_id, weekday, start_time)
);

create table public.collector_zones (
  org_id uuid not null references public.organizations (id) on delete cascade,
  zone_id uuid not null references public.service_zones (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, zone_id)
);

-- ── Household: address pin and a rough list of materials ────────────────────
-- The pin is rounded to 3 decimals (about 100 m): enough for route scoring, never an exact location.
alter table public.household_addresses
  add column pin_lat numeric(6, 3) check (pin_lat between 6 and 38),
  add column pin_lng numeric(6, 3) check (pin_lng between 68 and 98),
  add constraint household_addresses_pin_pair check ((pin_lat is null) = (pin_lng is null));
alter table public.household_profiles add column materials text[] not null default '{}';

-- ── Pickups: slot, assignment times, waitlist ───────────────────────────────
alter table public.pickup_requests
  add column slot_id uuid references public.slots (id),
  add column slot_date date,
  add column assigned_at timestamptz,
  add column confirmed_at timestamptz,
  add column waitlisted_at timestamptz,
  add constraint pickup_requests_slot_pair check ((slot_id is null) = (slot_date is null));
create index pickup_requests_slot_idx on public.pickup_requests (slot_id, slot_date);
create index pickup_requests_org_window_idx on public.pickup_requests (assigned_org_id, window_start);
create index pickup_requests_waitlist_idx on public.pickup_requests (waitlisted_at) where state = 'requested';
alter table public.pickup_events add column org_id uuid references public.organizations (id);  -- collector at the time

-- ── Preferences, reassignment requests, invites, flags ──────────────────────
create table public.household_collector_prefs (
  household_id uuid not null references public.household_profiles (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  keep boolean not null default false,
  avoid_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, org_id),
  check (not (keep and avoid_until is not null))
);
create unique index household_keeps_one on public.household_collector_prefs (household_id) where keep;

create table public.reassignment_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  household_id uuid not null references public.household_profiles (id) on delete cascade,
  from_org_id uuid not null references public.organizations (id),
  reason text not null check (reason in ('timing', 'behaviour', 'weighing', 'language', 'other')),
  note text check (length(note) <= 300),
  to_org_id uuid references public.organizations (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collector_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
  expires_at timestamptz not null,
  used_by uuid references public.household_profiles (id) on delete set null,
  used_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- For Tolofy's review: no-shows, declines and late confirmations by collectors.
create table public.collector_flags (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  kind text not null check (kind in ('no_show', 'decline', 'not_confirmed')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collector_flags_org_idx on public.collector_flags (org_id, created_at);

-- Audit: every assignment and reassignment, with the reason and every candidate's scores.
create table public.assignment_log (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pickup_requests (id) on delete cascade,
  action text not null check (action in ('assigned', 'reassigned', 'waitlisted', 'unassigned')),
  reason text not null check (reason in ('booking', 'decline', 'no_show', 'household_request', 'collector_cancel', 'not_confirmed', 'waitlist')),
  org_id uuid references public.organizations (id),
  previous_org_id uuid references public.organizations (id),
  slot_id uuid references public.slots (id),
  slot_date date,
  scores jsonb,             -- the chosen collector's score parts
  candidates jsonb not null default '[]',   -- every eligible candidate, ranked
  weights jsonb not null,   -- assignment_settings at the time
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assignment_log_request_idx on public.assignment_log (request_id, created_at);
create index assignment_log_org_idx on public.assignment_log (org_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['service_zones', 'slots', 'collector_zones', 'household_collector_prefs', 'reassignment_requests',
                           'collector_invites', 'collector_flags', 'assignment_log', 'assignment_settings'] loop
    if t <> 'assignment_settings' then
      execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
create trigger assignment_settings_updated_at before update on public.assignment_settings for each row execute function public.set_updated_at();

-- Direct reads: zones and slots are public reference data; a collector sees its own zones, invites and flags.
-- Households read their own preferences. Everything else only through the functions in the next migration.
grant select on public.service_zones, public.slots, public.collector_zones, public.collector_invites, public.collector_flags,
  public.household_collector_prefs to authenticated;
create policy service_zones_read on public.service_zones for select to authenticated using (active);
create policy slots_read on public.slots for select to authenticated using (active);
create policy collector_zones_own on public.collector_zones for select to authenticated using (public.is_org_member(org_id));
create policy collector_invites_own on public.collector_invites for select to authenticated using (public.is_org_member(org_id));
create policy collector_flags_own on public.collector_flags for select to authenticated using (public.is_org_member(org_id));
create policy household_prefs_own on public.household_collector_prefs for select to authenticated
  using (exists (select 1 from public.household_profiles h where h.id = household_id and h.user_id = auth.uid()));

-- New notification kinds.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'pool_invitation', 'requirement_expiring', 'dispute_raised', 'dues_reminder', 'pickup_update', 'subscription_renewal', 'offer_accepted',
  'pickup_assigned', 'pickup_reminder', 'pickup_reassigned', 'pickup_no_show', 'waitlist_slot_open'));
