-- Phase 6: trust layer. Two-sided weighments, disputes with full history,
-- settlement tracking (record only), consented reputation cards and
-- suppressed aggregate market rates. Self-reported data is never "verified".

-- ── Disputes ────────────────────────────────────────────────────────────────
create type public.dispute_status as enum ('raised', 'evidence_added', 'responded', 'resolved', 'withdrawn');

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade, -- business whose record is disputed
  subject_type text not null check (subject_type in ('receipt', 'weighment', 'settlement')),
  subject_id uuid not null,
  raised_by text not null check (raised_by in ('counterparty', 'owner')),
  counterparty_name text,
  status public.dispute_status not null default 'raised',
  disputed_kg numeric(12, 1),
  disputed_paise bigint check (disputed_paise >= 0),
  reason text check (length(reason) <= 500),
  resolution text check (resolution in ('accepted', 'rejected', 'corrected')),
  resolution_note text check (length(resolution_note) <= 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index disputes_one_open on public.disputes (subject_type, subject_id) where status not in ('resolved', 'withdrawn');

-- Append-only history of every step.
create table public.dispute_events (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes (id) on delete cascade,
  actor text not null check (actor in ('owner', 'counterparty')),
  kind text not null check (kind in ('raised', 'evidence', 'response', 'resolved', 'withdrawn')),
  note text check (length(note) <= 1000),
  evidence_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Same transitions as backend/app/state_machines.py DISPUTE.
create or replace function private.dispute_can(p_from public.dispute_status, p_to public.dispute_status) returns boolean
language sql immutable as $$
  select (p_from, p_to) in (
    ('raised', 'evidence_added'), ('raised', 'responded'), ('raised', 'withdrawn'),
    ('evidence_added', 'evidence_added'), ('evidence_added', 'responded'), ('evidence_added', 'withdrawn'),
    ('responded', 'evidence_added'), ('responded', 'resolved'), ('responded', 'withdrawn'))
$$;

create or replace function private.dispute_step(p_dispute uuid, p_to public.dispute_status, p_actor text, p_kind text, p_note text, p_evidence text)
returns void language plpgsql security definer set search_path = public, private as $$
declare v public.disputes;
begin
  select * into v from public.disputes where id = p_dispute for update;
  if not found then raise exception 'dispute not found' using errcode = 'P0002'; end if;
  if not private.dispute_can(v.status, p_to) then
    raise exception 'a dispute cannot go from % to %', v.status, p_to using errcode = '55000';
  end if;
  update public.disputes set status = p_to, resolved_at = case when p_to = 'resolved' then now() else resolved_at end where id = v.id;
  insert into public.dispute_events (dispute_id, actor, kind, note, evidence_path) values (v.id, p_actor, p_kind, left(p_note, 1000), p_evidence);
end $$;

create or replace function private.open_dispute(p_org uuid, p_type text, p_subject uuid, p_by text, p_name text, p_kg numeric, p_paise bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.disputes where subject_type = p_type and subject_id = p_subject and status not in ('resolved', 'withdrawn');
  if v is not null then
    insert into public.dispute_events (dispute_id, actor, kind, note) values (v, p_by, 'evidence', left(p_reason, 1000));
    update public.disputes set status = case when private.dispute_can(status, 'evidence_added') then 'evidence_added'::public.dispute_status else status end where id = v;
    return v;
  end if;
  insert into public.disputes (org_id, subject_type, subject_id, raised_by, counterparty_name, disputed_kg, disputed_paise, reason)
  values (p_org, p_type, p_subject, p_by, p_name, p_kg, p_paise, left(p_reason, 500)) returning id into v;
  insert into public.dispute_events (dispute_id, actor, kind, note) values (v, p_by, 'raised', left(p_reason, 1000));
  insert into public.audit_logs (actor_kind, org_id, action, table_name, row_id) values ('system', p_org, 'dispute.raised', 'disputes', v);
  return v;
end $$;

-- ── Two-sided weighments ────────────────────────────────────────────────────
alter table public.weighment_observations
  add column share_token text unique check (length(share_token) >= 32),
  add column counterparty_status public.receipt_party_status not null default 'pending',
  add column counterparty_kg numeric(12, 1),
  add column counterparty_note text check (length(counterparty_note) <= 500),
  add column counterparty_at timestamptz;

-- ── Settlements (record only: Tolofy never holds or moves trade money) ──────
create table public.settlement_obligations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  pool_id uuid not null references public.pools (id) on delete cascade,
  party_name text not null,
  party_org_id uuid references public.organizations (id),
  side text not null check (side in ('receivable', 'payable')),
  amount_paise bigint not null check (amount_paise >= 0),
  due_date date not null,
  disputed_paise bigint not null default 0 check (disputed_paise >= 0),
  dispute_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pool_id, side, party_name)
);

create table public.settlement_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  obligation_id uuid not null references public.settlement_obligations (id) on delete cascade,
  client_id uuid not null,
  amount_paise bigint not null check (amount_paise > 0),
  reference text,
  paid_at timestamptz not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, client_id)
);

create view public.settlement_balances with (security_invoker = true) as
  select o.*, coalesce(sum(p.amount_paise), 0) as paid_paise,
         greatest(0, o.amount_paise - coalesce(sum(p.amount_paise), 0)) as due_paise,
         max(p.paid_at) as last_paid_at,
         case
           when o.disputed_paise > 0 then 'disputed'
           when coalesce(sum(p.amount_paise), 0) >= o.amount_paise then 'paid'
           when o.due_date < (now() at time zone 'Asia/Kolkata')::date then 'overdue'
           when coalesce(sum(p.amount_paise), 0) > 0 then 'partially_paid'
           else 'pending'
         end as state
  from public.settlement_obligations o left join public.settlement_payments p on p.obligation_id = o.id
  group by o.id;

-- ── Reputation (shared only with consent) ───────────────────────────────────
create table public.reputation_snapshots (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  token text not null unique check (length(token) >= 32),
  period_days int not null,
  card jsonb not null, -- frozen numbers the owner saw and agreed to share
  consented_by uuid not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['disputes','dispute_events','settlement_obligations','settlement_payments','reputation_snapshots'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
grant select on public.settlement_balances to authenticated;

create policy disputes_member on public.disputes for select to authenticated using (public.is_org_member(org_id));
create policy dispute_events_member on public.dispute_events for select to authenticated
  using (exists (select 1 from public.disputes d where d.id = dispute_id and public.is_org_member(d.org_id)));
create policy settlement_obligations_member on public.settlement_obligations for select to authenticated using (public.is_org_member(org_id));
create policy settlement_payments_member on public.settlement_payments for select to authenticated using (public.is_org_member(org_id));
create policy reputation_member on public.reputation_snapshots for select to authenticated using (public.is_org_member(org_id));
