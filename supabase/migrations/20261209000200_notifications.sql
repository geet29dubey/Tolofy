-- Phase 8: notifications. Events enqueue rows here; the backend dispatcher delivers them by
-- push and (only with WhatsApp consent) WhatsApp, respecting each user's quiet hours.

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android', 'ios', 'web')),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notification_prefs (
  user_id uuid primary key references public.users (id) on delete cascade,
  push_enabled boolean not null default true,
  quiet_enabled boolean not null default true,
  quiet_start smallint not null default 21 check (quiet_start between 0 and 23), -- IST hour
  quiet_end smallint not null default 8 check (quiet_end between 0 and 23),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('pool_invitation', 'requirement_expiring', 'dispute_raised', 'dues_reminder', 'pickup_update', 'subscription_renewal')),
  params jsonb not null default '{}',
  dedupe_key text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'skipped', 'failed')),
  channels text[] not null default '{}',
  not_before timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_due_idx on public.notifications (not_before) where status = 'queued';

do $$
declare t text;
begin
  foreach t in array array['push_tokens', 'notification_prefs', 'notifications'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_self', t);
  end loop;
end $$;

-- ── Enqueue helpers ─────────────────────────────────────────────────────────
create or replace function private.notify_user(p_user uuid, p_kind text, p_params jsonb, p_dedupe text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, params, dedupe_key) values (p_user, p_kind, p_params, p_dedupe)
  on conflict (user_id, dedupe_key) do nothing
$$;

-- Owners and managers of a business get its notifications.
create or replace function private.notify_org(p_org uuid, p_kind text, p_params jsonb, p_dedupe text) returns void
language sql security definer set search_path = public, private as $$
  select private.notify_user(m.user_id, p_kind, p_params, p_dedupe)
  from public.memberships m where m.org_id = p_org and m.deleted_at is null and m.role in ('owner', 'manager')
$$;

create or replace function private.on_commitment_insert() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.notify_org(new.org_id, 'pool_invitation',
    jsonb_build_object('organiser', (select o.name from public.pools p join public.organizations o on o.id = p.org_id where p.id = new.pool_id),
                       'kg', new.invited_kg, 'rate_paise', new.offered_rate_paise), 'invite:' || new.id);
  return new;
end $$;
create trigger notify_pool_invitation after insert on public.pool_commitments for each row execute function private.on_commitment_insert();

create or replace function private.on_dispute_insert() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.notify_org(new.org_id, 'dispute_raised',
    jsonb_build_object('subject', new.subject_type, 'counterparty', new.counterparty_name), 'dispute:' || new.id);
  return new;
end $$;
create trigger notify_dispute after insert on public.disputes for each row execute function private.on_dispute_insert();

create or replace function private.on_pickup_event() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare r public.pickup_requests; v_user uuid;
begin
  select * into r from public.pickup_requests where id = new.request_id;
  select user_id into v_user from public.household_profiles where id = r.household_id;
  if new.to_state in ('accepted', 'scheduled', 'missed', 'weighed', 'cancelled') and new.actor <> 'household' then
    perform private.notify_user(v_user, 'pickup_update', jsonb_build_object('state', new.to_state), 'pickup:' || r.id || ':' || new.to_state || ':' || new.id);
  end if;
  if new.to_state in ('customer_accepted', 'rejected', 'disputed', 'cancelled') and new.actor = 'household' and r.assigned_org_id is not null then
    perform private.notify_org(r.assigned_org_id, 'pickup_update', jsonb_build_object('state', new.to_state, 'locality', r.locality), 'pickup:' || r.id || ':' || new.to_state || ':' || new.id);
  end if;
  return new;
end $$;
create trigger notify_pickup after insert on public.pickup_events for each row execute function private.on_pickup_event();

-- Time-based notifications, run by the dispatcher (cron) every few minutes. Dedupe keys make it safe to run often.
create or replace function private.enqueue_scheduled_notifications() returns int
language plpgsql security definer set search_path = public, private as $$
declare before int; after int;
begin
  select count(*) into before from public.notifications;
  -- Buyer requirements closing within 24 hours.
  perform private.notify_org(r.org_id, 'requirement_expiring', jsonb_build_object('requirement_id', r.id, 'expires_at', r.expires_at),
                             'req-expiring:' || r.id || ':' || r.expires_at::date)
  from public.buyer_requirements r where r.status = 'open' and r.expires_at between now() and now() + interval '24 hours';
  -- Plans ending within 3 days (pilot and cancelled-at-period-end plans do not renew on their own).
  perform private.notify_org(s.org_id, 'subscription_renewal', jsonb_build_object('plan_code', s.plan_code, 'ends_at', s.current_period_end),
                             'renewal:' || s.id || ':' || s.current_period_end::date)
  from public.subscriptions s where s.status in ('pilot', 'active', 'past_due') and s.current_period_end between now() and now() + interval '3 days';
  -- Overdue money owed to the business: one summary a week.
  perform private.notify_org(x.org_id, 'dues_reminder', jsonb_build_object('count', x.n, 'due_paise', x.due),
                             'dues:' || x.org_id || ':' || to_char(now() at time zone 'Asia/Kolkata', 'IYYY-IW'))
  from (select b.org_id, count(*) as n, sum(b.due_paise) as due from public.settlement_balances b
        where b.side = 'receivable' and b.state = 'overdue' group by b.org_id) x;
  select count(*) into after from public.notifications;
  return after - before;
end $$;

-- ── App RPCs ────────────────────────────────────────────────────────────────
create or replace function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.ensure_user_row();
  if p_token !~ '^(Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]|[A-Za-z0-9:_-]{20,255})$' then raise exception 'invalid token' using errcode = '22023'; end if;
  insert into public.push_tokens (user_id, token, platform) values (auth.uid(), p_token, p_platform)
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, last_seen_at = now(), revoked_at = null;
end $$;

create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  update public.push_tokens set revoked_at = now() where token = p_token and user_id = auth.uid()
$$;

create or replace function public.set_notification_prefs(p_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.ensure_user_row();
  insert into public.notification_prefs (user_id, push_enabled, quiet_enabled, quiet_start, quiet_end)
  values (auth.uid(), coalesce((p_payload ->> 'push_enabled')::boolean, true), coalesce((p_payload ->> 'quiet_enabled')::boolean, true),
          coalesce((p_payload ->> 'quiet_start')::smallint, 21), coalesce((p_payload ->> 'quiet_end')::smallint, 8))
  on conflict (user_id) do update set push_enabled = excluded.push_enabled, quiet_enabled = excluded.quiet_enabled,
    quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end;
end $$;

create or replace function public.my_notifications(p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'params', n.params, 'created_at', n.created_at, 'read', n.read_at is not null)
         order by n.created_at desc), '[]')
  from (select * from public.notifications where user_id = auth.uid() order by created_at desc limit least(p_limit, 200)) n
$$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

do $$
declare f text;
begin
  foreach f in array array['register_push_token(text, text)', 'unregister_push_token(text)', 'set_notification_prefs(jsonb)',
                           'my_notifications(int)', 'mark_notifications_read()'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Trigger and dispatcher helpers are for the database owner / service role only.
  revoke execute on all functions in schema private from public;
end $$;
