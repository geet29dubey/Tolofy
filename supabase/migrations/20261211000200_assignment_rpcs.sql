-- Assignment functions. Households see slots, never a list of collectors; Tolofy assigns by
-- eligibility and a weighted score (weights in public.assignment_settings) and logs every decision.
-- Phone numbers are never in pickup data: only pickup_collector_phone() / stop_household_phone(),
-- which check the status and the time window.

alter table public.assignment_settings disable trigger assignment_settings_updated_at;
insert into public.assignment_settings (key, value, note) values
  ('confirm_min_minutes', 15, 'A newly assigned collector always gets at least this long to accept')
on conflict (key) do nothing;
alter table public.assignment_settings enable trigger assignment_settings_updated_at;

-- ── Small helpers ───────────────────────────────────────────────────────────
create or replace function private.pickup_move(p_id uuid, p_to public.pickup_state, p_actor text, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_from public.pickup_state; v_org uuid;
begin
  select state, assigned_org_id into v_from, v_org from public.pickup_requests where id = p_id for update;
  if not private.pickup_can(v_from, p_to) then
    raise exception 'a pickup cannot go from % to %', v_from, p_to using errcode = '55000';
  end if;
  update public.pickup_requests set state = p_to where id = p_id;
  insert into public.pickup_events (request_id, from_state, to_state, actor, note, org_id) values (p_id, v_from, p_to, p_actor, left(p_note, 300), v_org);
end $$;

create or replace function private.ist_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function private.km(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric) returns numeric
language sql immutable as $$
  select (12742 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
          + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))::numeric
$$;

create or replace function private.mask_phone(p text) returns text
language sql immutable as $$ select case when p is null then null else '+91 ••••• •••' || right(p, 2) end $$;

create or replace function private.new_verify_code() returns text
language sql volatile set search_path = public, extensions as $$
  select lpad(((get_byte(b, 0) * 256 + get_byte(b, 1)) % 10000)::text, 4, '0') from (select gen_random_bytes(2) as b) x
$$;

create or replace function private.settings_json() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(key, value) from public.assignment_settings
$$;

-- Phone numbers show only once the pickup is confirmed, from shortly before the window until shortly after it.
create or replace function private.phone_open(p_state public.pickup_state, p_start timestamptz, p_end timestamptz) returns boolean
language sql stable security definer set search_path = public, private as $$
  select p_state in ('confirmed', 'en_route')
     and now() >= p_start - make_interval(mins => private.setting('phone_reveal_before_minutes')::int)
     and now() <= p_end + make_interval(mins => private.setting('phone_reveal_after_minutes')::int)
$$;

create or replace function private.fmt_slot(p_start timestamptz, p_end timestamptz) returns jsonb
language sql stable as $$
  select jsonb_build_object('date', to_char(p_start at time zone 'Asia/Kolkata', 'DD/MM'),
    'window', to_char(p_start at time zone 'Asia/Kolkata', 'HH24:MI') || '-' || to_char(p_end at time zone 'Asia/Kolkata', 'HH24:MI'))
$$;

-- Slot occurrences for a pincode from p_from, up to p_days ahead (IST dates).
create or replace function private.slot_instances(p_pincode text, p_from timestamptz, p_days int)
returns table (slot_id uuid, slot_date date, w_start timestamptz, w_end timestamptz, capacity int)
language sql stable security definer set search_path = public, private as $$
  select s.id, d.d, (d.d + s.start_time) at time zone 'Asia/Kolkata', (d.d + s.end_time) at time zone 'Asia/Kolkata', s.capacity
  from public.service_zones z
  join public.slots s on s.zone_id = z.id and s.active
  cross join lateral (select g::date as d from generate_series(private.ist_today(), private.ist_today() + p_days, interval '1 day') g) d
  where z.active and p_pincode = any (z.pincodes) and extract(isodow from d.d) = s.weekday
    and (d.d + s.start_time) at time zone 'Asia/Kolkata' >= p_from
  order by 3, s.id
$$;

-- One slot occurrence, if the slot is active, covers the pincode and falls on that weekday.
create or replace function private.slot_occurrence(p_slot uuid, p_date date, p_pincode text)
returns table (w_start timestamptz, w_end timestamptz, capacity int)
language sql stable security definer set search_path = public as $$
  select (p_date + s.start_time) at time zone 'Asia/Kolkata', (p_date + s.end_time) at time zone 'Asia/Kolkata', s.capacity
  from public.slots s join public.service_zones z on z.id = s.zone_id
  where s.id = p_slot and s.active and z.active and p_pincode = any (z.pincodes) and extract(isodow from p_date) = s.weekday
$$;

-- Stops already in a slot occurrence (across collectors) and in one collector's overlapping windows.
create or replace function private.slot_taken(p_slot uuid, p_date date, p_exclude uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.pickup_requests
  where slot_id = p_slot and slot_date = p_date and assigned_org_id is not null and id is distinct from p_exclude
    and state in ('assigned', 'confirmed', 'en_route', 'weighed', 'completed', 'disputed')
$$;

create or replace function private.collector_stops(p_org uuid, p_start timestamptz, p_end timestamptz, p_exclude uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.pickup_requests
  where assigned_org_id = p_org and id is distinct from p_exclude and state in ('assigned', 'confirmed', 'en_route')
    and window_start < p_end and window_end > p_start
$$;

-- Eligibility without the household-specific checks: active, verified, serves the pincode or its zone, has room.
create or replace function private.collector_can_take(p_org uuid, p_pincode text, p_start timestamptz, p_end timestamptz, p_exclude uuid default null) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from public.collector_profiles c join public.organizations o on o.id = c.org_id and o.deleted_at is null
                 where c.org_id = p_org and c.accepts_home_pickups)
     and exists (select 1 from public.verifications v where v.org_id = p_org and v.status = 'approved')
     and (exists (select 1 from public.collector_service_zones z where z.org_id = p_org and z.active and z.pincode = p_pincode)
          or exists (select 1 from public.collector_zones cz join public.service_zones s on s.id = cz.zone_id
                     where cz.org_id = p_org and cz.active and s.active and p_pincode = any (s.pincodes)))
     and private.collector_stops(p_org, p_start, p_end, p_exclude) < private.setting('max_stops_per_slot')
$$;

-- ── Scoring ─────────────────────────────────────────────────────────────────
-- Every eligible collector for one request in one slot occurrence, best first.
-- score = weight_route × route_fit + weight_reliability × reliability + weight_fairness × fairness + weight_preference × preference
-- Ties: fewer stops in the slot, then the collector assigned least recently, then org id.
create or replace function private.assignment_candidates(p_request uuid, p_slot uuid, p_date date, p_exclude uuid[] default '{}')
returns table (org_id uuid, stops int, route_fit numeric, reliability numeric, fairness numeric, preference numeric, score numeric, last_assigned_at timestamptz)
language sql stable security definer set search_path = public, private as $$
  with req as (
    select r.id, r.pincode, lower(trim(r.locality)) as locality, a.pin_lat, a.pin_lng, h.id as household_id, h.preferred_collector_org_id as pref_org,
           (select o.w_start from private.slot_occurrence(p_slot, p_date, r.pincode) o) as w_start,
           (select o.w_end from private.slot_occurrence(p_slot, p_date, r.pincode) o) as w_end
    from public.pickup_requests r join public.household_addresses a on a.id = r.address_id join public.household_profiles h on h.id = r.household_id
    where r.id = p_request
  ), s as (
    select private.setting('weight_route') as w_route, private.setting('weight_reliability') as w_rel, private.setting('weight_fairness') as w_fair,
           private.setting('weight_preference') as w_pref, private.setting('route_max_km') as max_km, private.setting('route_fit_empty') as fit_empty,
           private.setting('preference_min_route_fit') as pref_min, private.setting('fairness_new_pickups') as fair_n,
           make_interval(days => private.setting('reliability_days')::int) as rel_window
  ), eligible as (
    select c.org_id from public.collector_profiles c, req
    where req.w_start is not null
      and private.collector_can_take(c.org_id, req.pincode, req.w_start, req.w_end, req.id)
      and not (c.org_id = any (coalesce(p_exclude, '{}')))
      and not exists (select 1 from public.pickup_items i where i.request_id = req.id and not private.org_can(c.org_id, i.grade_id, 'collect'))
      and not exists (select 1 from public.household_collector_prefs p where p.household_id = req.household_id and p.org_id = c.org_id and p.avoid_until > now())
  ), parts as (
    select e.org_id,
      (select count(*)::int from public.pickup_requests o where o.assigned_org_id = e.org_id and o.id <> req.id and o.state in ('assigned', 'confirmed', 'en_route')
         and o.window_start < req.w_end and o.window_end > req.w_start) as stops,
      -- Nearest of the collector's other stops in this window: by distance when both have pins, else same locality (1) / same pincode (0.6).
      (select max(case when req.pin_lat is not null and a2.pin_lat is not null
                         then greatest(0, 1 - private.km(req.pin_lat, req.pin_lng, a2.pin_lat, a2.pin_lng) / s.max_km)
                       when o.pincode = req.pincode and lower(trim(o.locality)) = req.locality then 1
                       when o.pincode = req.pincode then 0.6 else 0 end)
         from public.pickup_requests o join public.household_addresses a2 on a2.id = o.address_id
         where o.assigned_org_id = e.org_id and o.id <> req.id and o.state in ('assigned', 'confirmed', 'en_route')
           and o.window_start < req.w_end and o.window_end > req.w_start) as near_fit,
      (select count(distinct l.request_id) from public.assignment_log l where l.org_id = e.org_id and l.action in ('assigned', 'reassigned')
         and l.created_at > now() - s.rel_window) as recent_jobs,
      (select count(*) from public.collector_flags f where f.org_id = e.org_id and f.kind = 'no_show' and f.created_at > now() - s.rel_window) as no_shows,
      (select count(*) from public.pickup_events ev where ev.org_id = e.org_id and ev.to_state = 'disputed' and ev.created_at > now() - s.rel_window) as disputes,
      (select count(*) from public.pickup_requests o where o.assigned_org_id = e.org_id and o.state = 'completed') as completed,
      (e.org_id = req.pref_org or exists (select 1 from public.household_collector_prefs p where p.household_id = req.household_id and p.org_id = e.org_id and p.keep)) as preferred,
      (select max(l.created_at) from public.assignment_log l where l.org_id = e.org_id and l.action in ('assigned', 'reassigned')) as last_assigned_at
    from eligible e, req, s
  ), scored as (
    select p.org_id, p.stops,
      round(coalesce(p.near_fit, s.fit_empty), 4) as route_fit,
      round(case when p.recent_jobs = 0 then 1 else greatest(0, 1 - (p.no_shows + p.disputes)::numeric / p.recent_jobs) end, 4) as reliability,
      round(greatest(0, s.fair_n - p.completed) / nullif(s.fair_n, 0), 4) as fairness,
      case when p.preferred and coalesce(p.near_fit, s.fit_empty) >= s.pref_min then 1 else 0 end::numeric as preference,
      p.last_assigned_at, s.w_route, s.w_rel, s.w_fair, s.w_pref
    from parts p, s
  )
  select org_id, stops, route_fit, reliability, coalesce(fairness, 0), preference,
         round(w_route * route_fit + w_rel * reliability + w_fair * coalesce(fairness, 0) + w_pref * preference, 4) as score, last_assigned_at
  from scored
  order by score desc, stops asc, last_assigned_at asc nulls first, org_id asc
$$;

-- ── Notifications to the household ──────────────────────────────────────────
create or replace function private.notify_household(p_request uuid, p_kind text, p_extra jsonb, p_dedupe text) returns void
language sql security definer set search_path = public, private as $$
  select private.notify_user(h.user_id, p_kind,
    jsonb_build_object('pickup_id', r.id, 'collector', (select c.display_name from public.collector_profiles c where c.org_id = r.assigned_org_id))
      || private.fmt_slot(r.window_start, r.window_end) || coalesce(p_extra, '{}'),
    p_dedupe)
  from public.pickup_requests r join public.household_profiles h on h.id = r.household_id where r.id = p_request
$$;

-- ── Assigning ───────────────────────────────────────────────────────────────
-- Tries one slot occurrence. Returns the collector, or null when the slot is full or nobody qualifies.
create or replace function private.assign_to_slot(p_request uuid, p_slot uuid, p_date date, p_reason text, p_previous uuid, p_exclude uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = public, private as $$
declare r public.pickup_requests; w record; v_pick record; v_cands jsonb;
begin
  select * into r from public.pickup_requests where id = p_request for update;
  if r.state <> 'requested' then raise exception 'pickup is not waiting for a collector' using errcode = '55000'; end if;
  select * into w from private.slot_occurrence(p_slot, p_date, r.pincode);
  if not found or private.slot_taken(p_slot, p_date, p_request) >= w.capacity then return null; end if;

  select coalesce(jsonb_agg(to_jsonb(c) - 'last_assigned_at'), '[]') into v_cands from private.assignment_candidates(p_request, p_slot, p_date, p_exclude) c;
  select * into v_pick from private.assignment_candidates(p_request, p_slot, p_date, p_exclude) limit 1;
  if v_pick.org_id is null then return null; end if;

  update public.pickup_requests set assigned_org_id = v_pick.org_id, slot_id = p_slot, slot_date = p_date, window_start = w.w_start, window_end = w.w_end,
    assigned_at = now(), confirmed_at = null, waitlisted_at = null, verify_code = private.new_verify_code(), code_attempts = 0, code_verified_at = null
  where id = p_request;
  perform private.pickup_move(p_request, 'assigned', 'system', p_reason);
  insert into public.assignment_log (request_id, action, reason, org_id, previous_org_id, slot_id, slot_date, scores, candidates, weights)
  values (p_request, case when p_previous is null then 'assigned' else 'reassigned' end, p_reason, v_pick.org_id, p_previous, p_slot, p_date,
          to_jsonb(v_pick) - 'last_assigned_at', v_cands, private.settings_json());
  perform private.notify_household(p_request, case when p_previous is null then 'pickup_assigned' else 'pickup_reassigned' end, null,
                                   'assign:' || p_request || ':' || v_pick.org_id || ':' || p_slot || ':' || p_date);
  return v_pick.org_id;
end $$;

create or replace function private.waitlist(p_request uuid, p_reason text, p_previous uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update public.pickup_requests set assigned_org_id = null, waitlisted_at = now(), verify_code = null where id = p_request;
  insert into public.assignment_log (request_id, action, reason, previous_org_id, slot_id, slot_date, weights)
  select id, 'waitlisted', p_reason, p_previous, slot_id, slot_date, private.settings_json() from public.pickup_requests where id = p_request;
end $$;

-- Collectors already taken off this pickup (declined, no-show, replaced, or asked away). Never assigned to it again.
create or replace function private.removed_orgs(p_request uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select l.org_id as x from public.assignment_log l where l.request_id = p_request
    union select l.previous_org_id from public.assignment_log l where l.request_id = p_request) y
  where x is not null and x is distinct from (select assigned_org_id from public.pickup_requests where id = p_request)
$$;

-- After a decline, no-show or "different collector": same slot if there is still time, else the next slots
-- (same day first), never a collector already taken off this pickup. Nobody → waitlist.
create or replace function private.reassign(p_request uuid, p_reason text, p_previous uuid) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare r public.pickup_requests; v_excl uuid[]; v_org uuid; i record;
begin
  select * into r from public.pickup_requests where id = p_request;
  update public.pickup_requests set assigned_org_id = null where id = p_request;
  v_excl := private.removed_orgs(p_request) || p_previous;

  if r.slot_id is not null and r.window_end > now() + interval '30 minutes' then
    v_org := private.assign_to_slot(p_request, r.slot_id, r.slot_date, p_reason, p_previous, v_excl);
    if v_org is not null then return v_org; end if;
  end if;
  for i in select * from private.slot_instances(r.pincode, now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int),
                                                 private.setting('booking_days_ahead')::int)
           where not (slot_id = r.slot_id and slot_date = r.slot_date) loop
    v_org := private.assign_to_slot(p_request, i.slot_id, i.slot_date, p_reason, p_previous, v_excl);
    if v_org is not null then return v_org; end if;
  end loop;
  perform private.waitlist(p_request, p_reason, p_previous);
  return null;
end $$;

-- Collector did not come (reported by the household, or the window passed without them setting off).
create or replace function private.handle_no_show(p_request uuid, p_actor text, p_note text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_prev uuid;
begin
  select assigned_org_id into v_prev from public.pickup_requests where id = p_request for update;
  perform private.pickup_move(p_request, 'no_show', p_actor, p_note);
  insert into public.collector_flags (org_id, request_id, kind, note) values (v_prev, p_request, 'no_show', left(p_note, 300));
  perform private.notify_household(p_request, 'pickup_no_show', null, 'no-show:' || p_request || ':' || v_prev);
  perform private.pickup_move(p_request, 'requested', 'system', 'finding another collector');
  return private.reassign(p_request, 'no_show', v_prev);
end $$;

-- ── Pickup as each side sees it ─────────────────────────────────────────────
create or replace function private.pickup_json(p_id uuid, p_for text) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'id', r.id, 'state', r.state, 'pincode', r.pincode, 'locality', r.locality, 'window_start', r.window_start, 'window_end', r.window_end,
    'slot_id', r.slot_id, 'slot_date', r.slot_date, 'assigned_at', r.assigned_at, 'confirmed_at', r.confirmed_at,
    'waitlisted', r.state = 'requested' and r.waitlisted_at is not null,
    'notes', r.notes, 'created_at', r.created_at, 'code_verified', r.code_verified_at is not null,
    'society_drive', (select jsonb_build_object('society_name', d.society_name, 'starts_at', d.starts_at, 'ends_at', d.ends_at) from public.society_drives d where d.id = r.society_drive_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'grade_code', g.code, 'est_kg', i.est_kg, 'actual_kg', i.actual_kg, 'rate_paise', i.rate_paise,
              'deduction_paise', i.deduction_paise, 'deduction_reason', i.deduction_reason) order by i.created_at)
              from public.pickup_items i join public.material_grades g on g.id = i.grade_id where i.request_id = r.id), '[]'),
    'total_paise', private.pickup_total(r.id), 'paid_paise', r.paid_paise, 'payment_mode', r.payment_mode, 'payment_ref', r.payment_ref,
    'receipt', (select to_jsonb(x) - 'id' - 'org_id' - 'request_id' - 'updated_at' from public.pickup_receipts x where x.request_id = r.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('to', e.to_state, 'actor', e.actor, 'note', e.note, 'at', e.created_at) order by e.created_at)
              from public.pickup_events e where e.request_id = r.id), '[]'),
    'dispute', private.dispute_thread('pickup', r.id),
    'phone_available', r.assigned_org_id is not null and private.phone_open(r.state, r.window_start, r.window_end))
  || case when p_for = 'household' then jsonb_build_object(
        'verify_code', case when r.state in ('assigned', 'confirmed', 'en_route') then r.verify_code end,
        'collector', case when r.assigned_org_id is not null then private.collector_identity(r.assigned_org_id) || jsonb_build_object(
            'phone_masked', private.mask_phone(private.org_contact_phone(r.assigned_org_id)),
            'kept', exists (select 1 from public.household_collector_prefs p where p.household_id = r.household_id and p.org_id = r.assigned_org_id and p.keep),
            'completed_together', (select count(*) from public.pickup_requests o where o.household_id = r.household_id and o.assigned_org_id = r.assigned_org_id and o.state = 'completed'))
          end,
        'can_keep', r.assigned_org_id is not null and (select count(*) from public.pickup_requests o where o.household_id = r.household_id
            and o.assigned_org_id = r.assigned_org_id and o.state = 'completed') >= private.setting('keep_after_completed'),
        'can_request_different', r.state in ('assigned', 'confirmed'),
        'can_report_no_show', r.state in ('assigned', 'confirmed', 'en_route') and now() >= r.window_start,
        'reviewed', exists (select 1 from public.reviews w where w.request_id = r.id))
      else jsonb_build_object(
        'household_name', h.display_name,
        'phone_masked', private.mask_phone(u.phone),
        -- The exact address and pin only once the collector has accepted the stop.
        'address', case when r.state in ('confirmed', 'en_route', 'weighed', 'completed', 'disputed') then public.dec(a.address_encrypted) end,
        'pin', case when r.state in ('confirmed', 'en_route', 'weighed', 'completed', 'disputed') and a.pin_lat is not null
                    then jsonb_build_object('lat', a.pin_lat, 'lng', a.pin_lng) end)
      end
  from public.pickup_requests r join public.household_profiles h on h.id = r.household_id
  join public.users u on u.id = h.user_id join public.household_addresses a on a.id = r.address_id
  where r.id = p_id
$$;

-- ── Household ───────────────────────────────────────────────────────────────
create or replace function public.household_setup(p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_id uuid; v_mats text[]; v_lat numeric; v_lng numeric; bad text;
begin
  perform private.require_feature('home');
  perform public.ensure_user_row();
  v_mats := coalesce(array(select jsonb_array_elements_text(p_payload -> 'materials')), '{}');
  select m into bad from unnest(v_mats) m
  where not exists (select 1 from public.materials x where x.code = m and x.status = 'active' and 'household' = any (x.allowed_modes)) limit 1;
  if bad is not null then raise exception '% cannot be picked up from homes', bad using errcode = '22023'; end if;
  v_lat := round((p_payload ->> 'lat')::numeric, 3);
  v_lng := round((p_payload ->> 'lng')::numeric, 3);
  if (v_lat is null) <> (v_lng is null) or v_lat not between 6 and 38 or v_lng not between 68 and 98 then
    raise exception 'the map pin must be in India' using errcode = '22023';
  end if;
  insert into public.household_profiles (user_id, display_name, materials) values (auth.uid(), p_payload ->> 'display_name', v_mats)
  on conflict (user_id) do update set display_name = excluded.display_name, deleted_at = null,
    materials = case when p_payload ? 'materials' then excluded.materials else household_profiles.materials end
  returning id into v_id;
  if p_payload ->> 'address' is not null then
    insert into public.household_addresses (household_id, label, address_encrypted, pincode, locality, pin_lat, pin_lng)
    values (v_id, coalesce(p_payload ->> 'label', 'Home'), private.enc(p_payload ->> 'address'), p_payload ->> 'pincode', p_payload ->> 'locality', v_lat, v_lng);
  end if;
  return v_id;
end $$;

create or replace function public.household_me() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  return jsonb_build_object('id', v.id, 'display_name', v.display_name, 'repeat_reminder_days', v.repeat_reminder_days, 'materials', to_jsonb(v.materials),
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'address', public.dec(a.address_encrypted),
                 'pincode', a.pincode, 'locality', a.locality, 'pin', case when a.pin_lat is not null then jsonb_build_object('lat', a.pin_lat, 'lng', a.pin_lng) end)
                 order by a.created_at) from public.household_addresses a where a.household_id = v.id and a.deleted_at is null), '[]'),
    'my_kabadiwala', case when v.preferred_collector_org_id is not null then private.collector_identity(v.preferred_collector_org_id) end,
    'kept_collector', (select private.collector_identity(p.org_id) from public.household_collector_prefs p where p.household_id = v.id and p.keep));
end $$;

create or replace function private.household_address(v public.household_profiles, p_address uuid) returns public.household_addresses
language plpgsql stable security definer set search_path = public as $$
declare a public.household_addresses;
begin
  select * into a from public.household_addresses where household_id = v.id and deleted_at is null and (p_address is null or id = p_address)
  order by created_at limit 1;
  if not found then raise exception 'add your address first' using errcode = 'P0002'; end if;
  return a;
end $$;

-- Slots that have a verified collector with room, in the household's zone. No collector names here.
create or replace function public.available_slots(p_address uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles; a public.household_addresses;
begin
  perform private.require_feature('home');
  v := private.my_household();
  a := private.household_address(v, p_address);
  return coalesce((select jsonb_agg(jsonb_build_object('slot_id', i.slot_id, 'date', i.slot_date, 'window_start', i.w_start, 'window_end', i.w_end,
           'spots_left', i.capacity - private.slot_taken(i.slot_id, i.slot_date)) order by i.w_start)
    from private.slot_instances(a.pincode, now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int), private.setting('booking_days_ahead')::int) i
    where private.slot_taken(i.slot_id, i.slot_date) < i.capacity
      and exists (select 1 from public.collector_profiles c where private.collector_can_take(c.org_id, a.pincode, i.w_start, i.w_end))), '[]');
end $$;

create or replace function private.add_pickup_items(p_request uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; v_grade uuid;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'add at least one item' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > 20 then raise exception 'too many items' using errcode = '22023'; end if;
  for item in select * from jsonb_array_elements(p_items) loop
    v_grade := null;
    select g.id into v_grade from public.material_grades g join public.materials m on m.id = g.material_id
     join public.eligibility_rules er on er.material_id = m.id and er.active
     where g.code = item ->> 'grade_code' and g.status = 'active' and m.status = 'active'
       and 'household' = any (m.allowed_modes) and (er.rule ->> 'household_allowed')::boolean;
    if v_grade is null then raise exception '% cannot be picked up from homes', item ->> 'grade_code' using errcode = '22023'; end if;
    if (item ->> 'est_kg')::numeric is null or (item ->> 'est_kg')::numeric <= 0 or (item ->> 'est_kg')::numeric > 500 then
      raise exception 'enter a weight between 0 and 500 kg' using errcode = '22023';
    end if;
    insert into public.pickup_items (request_id, grade_id, est_kg, photo_path) values (p_request, v_grade, (item ->> 'est_kg')::numeric, item ->> 'photo_path');
  end loop;
end $$;

-- Book a slot. Tolofy assigns the collector at once; if nobody qualifies the request waits on the waitlist.
create or replace function public.book_slot(p_idempotency_key uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; a public.household_addresses; v_prev jsonb; v_id uuid; w record; v_slot uuid; v_date date;
begin
  perform private.require_feature('home');
  v := private.my_household();
  v_prev := private.idem_get(p_idempotency_key, 'book_slot');
  if v_prev is not null then return private.pickup_json((v_prev ->> 'id')::uuid, 'household'); end if;
  a := private.household_address(v, (p_payload ->> 'address_id')::uuid);
  begin
    v_slot := (p_payload ->> 'slot_id')::uuid;
    v_date := (p_payload ->> 'date')::date;
  exception when others then raise exception 'pick a slot from the list' using errcode = '22023';
  end;
  select * into w from private.slot_instances(a.pincode, now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int),
                                              private.setting('booking_days_ahead')::int) i where i.slot_id = v_slot and i.slot_date = v_date;
  if not found then raise exception 'pick a slot from the list' using errcode = '22023'; end if;
  if private.slot_taken(v_slot, v_date) >= w.capacity then raise exception 'this slot just filled up; pick another' using errcode = '55000'; end if;

  insert into public.pickup_requests (household_id, address_id, pincode, locality, window_start, window_end, slot_id, slot_date, notes)
  values (v.id, a.id, a.pincode, coalesce(a.locality, ''), w.w_start, w.w_end, v_slot, v_date, left(p_payload ->> 'notes', 300))
  returning id into v_id;
  perform private.add_pickup_items(v_id, p_payload -> 'items');
  insert into public.pickup_events (request_id, to_state, actor) values (v_id, 'requested', 'household');
  if private.assign_to_slot(v_id, v_slot, v_date, 'booking', null) is null then
    perform private.waitlist(v_id, 'booking', null);
  end if;
  perform private.idem_put(p_idempotency_key, 'book_slot', jsonb_build_object('id', v_id));
  return private.pickup_json(v_id, 'household');
end $$;

-- A waitlisted request moves to a slot that has opened.
create or replace function public.move_to_slot(p_id uuid, p_slot uuid, p_date date) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests; w record;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if r.state <> 'requested' then raise exception 'this pickup already has a collector' using errcode = '55000'; end if;
  select * into w from private.slot_instances(r.pincode, now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int),
                                              private.setting('booking_days_ahead')::int) i where i.slot_id = p_slot and i.slot_date = p_date;
  if not found then raise exception 'pick a slot from the list' using errcode = '22023'; end if;
  update public.pickup_requests set slot_id = p_slot, slot_date = p_date, window_start = w.w_start, window_end = w.w_end where id = p_id;
  if private.assign_to_slot(p_id, p_slot, p_date, 'waitlist', null, private.removed_orgs(p_id)) is null then
    raise exception 'this slot just filled up; pick another' using errcode = '55000';
  end if;
  return private.pickup_json(p_id, 'household');
end $$;

-- Society drives keep their organiser: the drive's collector is assigned directly. Other bookings go through book_slot.
create or replace function public.request_pickup(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; v_prev jsonb; v_id uuid; a public.household_addresses; d public.society_drives;
begin
  perform private.require_feature('home');
  v := private.my_household();
  v_prev := private.idem_get(p_idempotency_key, 'request_pickup');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if p_payload ->> 'society_drive_id' is null then raise exception 'pick a time slot' using errcode = '22023'; end if;
  a := private.household_address(v, (p_payload ->> 'address_id')::uuid);
  select * into d from public.society_drives where id = (p_payload ->> 'society_drive_id')::uuid and cancelled_at is null and ends_at > now();
  if not found then raise exception 'this society drive is not open' using errcode = 'P0002'; end if;
  insert into public.pickup_requests (household_id, address_id, pincode, locality, window_start, window_end, society_drive_id, preferred_org_id, notes)
  values (v.id, a.id, a.pincode, coalesce(a.locality, ''), d.starts_at, d.ends_at, d.id, d.org_id, left(p_payload ->> 'notes', 300))
  returning id into v_id;
  perform private.add_pickup_items(v_id, p_payload -> 'items');
  insert into public.pickup_events (request_id, to_state, actor) values (v_id, 'requested', 'household');
  update public.pickup_requests set assigned_org_id = d.org_id, assigned_at = now(), verify_code = private.new_verify_code() where id = v_id;
  perform private.pickup_move(v_id, 'assigned', 'system', 'society drive');
  insert into public.assignment_log (request_id, action, reason, org_id, candidates, weights)
  values (v_id, 'assigned', 'booking', d.org_id, jsonb_build_array(jsonb_build_object('org_id', d.org_id, 'society_drive', true)), private.settings_json());
  perform private.idem_put(p_idempotency_key, 'request_pickup', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.get_pickup(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  if not exists (select 1 from public.pickup_requests where id = p_id and household_id = v.id) then
    raise exception 'pickup not found' using errcode = 'P0002';
  end if;
  return private.pickup_json(p_id, 'household');
end $$;

create or replace function public.my_pickups() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  return coalesce((select jsonb_agg(private.pickup_json(r.id, 'household') order by r.created_at desc)
                   from public.pickup_requests r where r.household_id = v.id), '[]');
end $$;

-- The collector's number, only for a confirmed pickup and close to its window.
create or replace function public.pickup_collector_phone(p_id uuid) returns text
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if r.assigned_org_id is null or not private.phone_open(r.state, r.window_start, r.window_end) then
    raise exception 'the number shows once the pickup is confirmed, close to the arrival time' using errcode = '42501', hint = 'phone_not_yet';
  end if;
  return private.org_contact_phone(r.assigned_org_id);
end $$;

-- "Keep this collector": after enough completed pickups together. A preference only; route and capacity still decide.
create or replace function public.set_keep_collector(p_org uuid, p_keep boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  if not p_keep then
    update public.household_collector_prefs set keep = false where household_id = v.id and org_id = p_org;
    return;
  end if;
  if (select count(*) from public.pickup_requests where household_id = v.id and assigned_org_id = p_org and state = 'completed')
     < private.setting('keep_after_completed') then
    raise exception 'you can keep a collector after % completed pickups together', private.setting('keep_after_completed')::int using errcode = '55000';
  end if;
  update public.household_collector_prefs set keep = false where household_id = v.id and keep and org_id <> p_org;
  insert into public.household_collector_prefs (household_id, org_id, keep) values (v.id, p_org, true)
  on conflict (household_id, org_id) do update set keep = true, avoid_until = null;
end $$;

create or replace function public.request_different_collector(p_id uuid, p_reason text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests; v_req uuid; v_new uuid;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if r.state not in ('assigned', 'confirmed') or r.assigned_org_id is null then
    raise exception 'a different collector can be asked for before the collector sets off' using errcode = '55000';
  end if;
  if p_reason is null or p_reason not in ('timing', 'behaviour', 'weighing', 'language', 'other') then
    raise exception 'choose a reason' using errcode = '22023';
  end if;
  insert into public.reassignment_requests (request_id, household_id, from_org_id, reason, note) values (p_id, v.id, r.assigned_org_id, p_reason, left(p_note, 300))
  returning id into v_req;
  insert into public.household_collector_prefs (household_id, org_id, keep, avoid_until)
  values (v.id, r.assigned_org_id, false, now() + make_interval(days => private.setting('avoid_days')::int))
  on conflict (household_id, org_id) do update set keep = false, avoid_until = excluded.avoid_until;
  update public.household_profiles set preferred_collector_org_id = null where id = v.id and preferred_collector_org_id = r.assigned_org_id;
  perform private.pickup_move(p_id, 'requested', 'household', 'different collector: ' || p_reason);
  v_new := private.reassign(p_id, 'household_request', r.assigned_org_id);
  update public.reassignment_requests set to_org_id = v_new where id = v_req;
  return private.pickup_json(p_id, 'household');
end $$;

create or replace function public.mark_no_show(p_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if r.state not in ('assigned', 'confirmed', 'en_route') then raise exception 'this pickup cannot be marked as missed' using errcode = '55000'; end if;
  if now() < r.window_start then raise exception 'you can report this once the arrival window has started' using errcode = '55000'; end if;
  perform private.handle_no_show(p_id, 'household', coalesce(p_note, 'collector did not come'));
  return private.pickup_json(p_id, 'household');
end $$;

create or replace function public.household_pickup_action(p_id uuid, p_action text, p_note text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if p_action = 'cancel' then
    perform private.pickup_move(p_id, 'cancelled', 'household', p_note);
  elsif p_action = 'confirm' then
    if r.state <> 'weighed' then raise exception 'the collector has not weighed yet' using errcode = '55000'; end if;
    if r.paid_paise is null then raise exception 'the collector has not recorded the payment yet' using errcode = '55000'; end if;
    perform private.pickup_move(p_id, 'completed', 'household', p_note);
    insert into public.pickup_receipts (request_id, org_id, receipt_no, items, total_paise, paid_paise, payment_mode, payment_ref)
    values (p_id, r.assigned_org_id, 'H' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(left(replace(p_id::text, '-', ''), 6)),
            (private.pickup_json(p_id, 'household') -> 'items'), private.pickup_total(p_id), r.paid_paise, r.payment_mode, r.payment_ref);
  elsif p_action = 'dispute' then
    perform private.pickup_move(p_id, 'disputed', 'household', p_note);
    perform private.open_dispute(r.assigned_org_id, 'pickup', p_id, 'counterparty', v.display_name, null, null, coalesce(p_note, ''));
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  return p_action;
end $$;

create or replace function public.review_pickup(p_id uuid, p_rating int, p_comment text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id and state = 'completed';
  if not found then raise exception 'you can review a pickup after it is completed' using errcode = '55000'; end if;
  insert into public.reviews (request_id, org_id, rating, comment) values (r.id, r.assigned_org_id, p_rating, left(p_comment, 300));
end $$;

-- ── Invites ─────────────────────────────────────────────────────────────────
create or replace function public.create_invite() returns jsonb
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); v_token text; v_exp timestamptz;
begin
  perform private.require_feature('home');
  if not exists (select 1 from public.collector_profiles where org_id = v_org and accepts_home_pickups) then
    raise exception 'turn on household pickups first' using errcode = '55000';
  end if;
  if (select count(*) from public.collector_invites where org_id = v_org and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many invite links today' using errcode = '54000';
  end if;
  v_token := rtrim(translate(encode(gen_random_bytes(18), 'base64'), '+/', '-_'), '=');
  v_exp := now() + make_interval(days => private.setting('invite_valid_days')::int);
  insert into public.collector_invites (org_id, token, expires_at, created_by) values (v_org, v_token, v_exp, auth.uid());
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end $$;

-- Who invited you: shown on the join screen. Public fields only.
create or replace function public.invite_preview(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare i public.collector_invites;
begin
  perform private.require_feature('home');
  select * into i from public.collector_invites where token = p_token;
  if not found or i.expires_at < now() then raise exception 'this invite link has expired' using errcode = 'P0002'; end if;
  return private.collector_identity(i.org_id) - 'confirmed_receipts' || jsonb_build_object('used', i.used_by is not null);
end $$;

create or replace function public.redeem_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; i public.collector_invites;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into i from public.collector_invites where token = p_token for update;
  if not found or i.expires_at < now() then raise exception 'this invite link has expired' using errcode = 'P0002'; end if;
  if i.used_by is not null and i.used_by <> v.id then raise exception 'this invite link was already used' using errcode = '55000'; end if;
  update public.collector_invites set used_by = v.id, used_at = coalesce(used_at, now()) where id = i.id;
  update public.household_profiles set preferred_collector_org_id = i.org_id where id = v.id;
  update public.household_collector_prefs set avoid_until = null where household_id = v.id and org_id = i.org_id;
  return private.collector_identity(i.org_id);
end $$;

-- ── Collector ───────────────────────────────────────────────────────────────
create or replace function public.list_service_zones() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'city', z.city, 'pincodes', to_jsonb(z.pincodes)) order by z.city, z.name), '[]')
  from public.service_zones z where z.active
$$;

create or replace function public.collector_home_setup(p_payload jsonb) returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); v_pid text; p text;
begin
  perform private.require_feature('home');
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then raise exception 'your role cannot change this' using errcode = '42501'; end if;
  insert into public.collector_profiles (org_id, display_name, photo_path, partner_id, accepts_home_pickups)
  values (v_org, p_payload ->> 'display_name', p_payload ->> 'photo_path', 'TLF-' || upper(left(encode(gen_random_bytes(4), 'hex'), 6)),
          coalesce((p_payload ->> 'accepts')::boolean, false))
  on conflict (org_id) do update set display_name = excluded.display_name, photo_path = coalesce(excluded.photo_path, collector_profiles.photo_path),
    accepts_home_pickups = excluded.accepts_home_pickups
  returning partner_id into v_pid;
  update public.collector_service_zones set active = false where org_id = v_org;
  for p in select jsonb_array_elements_text(coalesce(p_payload -> 'pincodes', '[]')) loop
    insert into public.collector_service_zones (org_id, pincode, active) values (v_org, p, true)
    on conflict (org_id, pincode) do update set active = true;
  end loop;
  if p_payload ? 'zone_ids' then
    update public.collector_zones set active = false where org_id = v_org;
    insert into public.collector_zones (org_id, zone_id, active)
    select v_org, z.id, true from public.service_zones z
    where z.active and z.id::text in (select jsonb_array_elements_text(p_payload -> 'zone_ids'))
    on conflict (org_id, zone_id) do update set active = true;
  end if;
  return v_pid;
end $$;

create or replace function public.collector_home_me() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  perform private.require_feature('home');
  return jsonb_build_object(
    'profile', private.collector_identity(v_org) || coalesce((select jsonb_build_object('accepts', accepts_home_pickups) from public.collector_profiles where org_id = v_org), '{}'),
    'pincodes', coalesce((select jsonb_agg(pincode order by pincode) from public.collector_service_zones where org_id = v_org and active), '[]'),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name) order by z.name) from public.collector_zones cz
                join public.service_zones z on z.id = cz.zone_id where cz.org_id = v_org and cz.active), '[]'),
    'verified', exists (select 1 from public.verifications v where v.org_id = v_org and v.status = 'approved'),
    'drives', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'society_name', d.society_name, 'pincode', d.pincode, 'locality', d.locality,
                'starts_at', d.starts_at, 'ends_at', d.ends_at) order by d.starts_at) from public.society_drives d where d.org_id = v_org and d.cancelled_at is null and d.ends_at > now()), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('rating', w.rating, 'comment', w.comment, 'at', w.created_at) order by w.created_at desc)
                from public.reviews w where w.org_id = v_org), '[]'));
end $$;

-- Today's route (or another day's): my stops in time order, with only what each stop needs.
create or replace function public.my_route(p_date date default null) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_day date := coalesce(p_date, private.ist_today());
begin
  perform private.require_feature('home');
  return coalesce((select jsonb_agg(private.pickup_json(r.id, 'collector') order by r.window_start, r.created_at)
                   from public.pickup_requests r
                   where r.assigned_org_id = v_org and (r.window_start at time zone 'Asia/Kolkata')::date = v_day
                     and r.state not in ('cancelled', 'no_show')), '[]');
end $$;

create or replace function public.my_assigned_pickups() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  perform private.require_feature('home');
  return coalesce((select jsonb_agg(private.pickup_json(r.id, 'collector') order by r.window_start desc nulls last, r.created_at desc)
                   from public.pickup_requests r where r.assigned_org_id = v_org), '[]');
end $$;

create or replace function public.stop_household_phone(p_id uuid) returns text
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); r public.pickup_requests;
begin
  perform private.require_feature('home');
  select * into r from public.pickup_requests where id = p_id and assigned_org_id = v_org;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if not private.phone_open(r.state, r.window_start, r.window_end) then
    raise exception 'the number shows once you accept the stop, close to the arrival time' using errcode = '42501', hint = 'phone_not_yet';
  end if;
  return (select u.phone from public.household_profiles h join public.users u on u.id = h.user_id where h.id = r.household_id);
end $$;

-- Accept or decline an assigned stop. A decline is flagged and the stop goes to someone else.
create or replace function public.collector_respond(p_id uuid, p_accept boolean, p_reason text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); r public.pickup_requests;
begin
  perform private.require_feature('home');
  select * into r from public.pickup_requests where id = p_id and assigned_org_id = v_org for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if r.state <> 'assigned' then raise exception 'this stop is not waiting for your answer' using errcode = '55000'; end if;
  if p_accept then
    update public.pickup_requests set confirmed_at = now() where id = p_id;
    perform private.pickup_move(p_id, 'confirmed', 'collector', null);
    return 'confirmed';
  end if;
  insert into public.collector_flags (org_id, request_id, kind, note) values (v_org, p_id, 'decline', left(p_reason, 300));
  perform private.pickup_move(p_id, 'requested', 'collector', coalesce('declined: ' || p_reason, 'declined'));
  perform private.reassign(p_id, 'decline', v_org);
  return 'declined';
end $$;

create or replace function public.collector_pickup_action(p_id uuid, p_action text, p_payload jsonb default '{}') returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); r public.pickup_requests; item jsonb;
begin
  perform private.require_feature('home');
  select * into r from public.pickup_requests where id = p_id and assigned_org_id = v_org for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;

  if p_action = 'start' then
    perform private.pickup_move(p_id, 'en_route', 'collector', null);
  elsif p_action = 'cancel' then
    -- Pulling out after accepting counts like a decline.
    if r.state <> 'confirmed' then raise exception 'only an accepted stop can be given up' using errcode = '55000'; end if;
    insert into public.collector_flags (org_id, request_id, kind, note) values (v_org, p_id, 'decline', left(p_payload ->> 'note', 300));
    perform private.pickup_move(p_id, 'requested', 'collector', coalesce('gave up: ' || (p_payload ->> 'note'), 'gave up'));
    perform private.reassign(p_id, 'collector_cancel', v_org);
  elsif p_action = 'household_absent' then
    -- Nobody home: cancelled, not counted against the collector.
    if r.state not in ('confirmed', 'en_route') or now() < r.window_start then
      raise exception 'you can report this during the arrival window' using errcode = '55000';
    end if;
    perform private.pickup_move(p_id, 'cancelled', 'collector', 'household not home');
  elsif p_action = 'verify_code' then
    if r.state <> 'en_route' then raise exception 'tap "On my way" first' using errcode = '55000'; end if;
    if r.code_attempts >= 5 then raise exception 'too many wrong codes; ask the household to check the app' using errcode = '54000'; end if;
    if r.verify_code <> (p_payload ->> 'code') then
      update public.pickup_requests set code_attempts = code_attempts + 1 where id = p_id;
      return 'wrong_code';
    end if;
    update public.pickup_requests set code_verified_at = now() where id = p_id;
  elsif p_action = 'submit_weights' then
    if r.state <> 'en_route' or r.code_verified_at is null then raise exception 'verify the household code before weighing' using errcode = '55000'; end if;
    for item in select * from jsonb_array_elements(p_payload -> 'items') loop
      update public.pickup_items set actual_kg = round((item ->> 'actual_kg')::numeric, 1), rate_paise = (item ->> 'rate_paise')::int,
        deduction_paise = coalesce((item ->> 'deduction_paise')::int, 0), deduction_reason = item ->> 'deduction_reason'
       where id = (item ->> 'id')::uuid and request_id = p_id;
    end loop;
    if exists (select 1 from public.pickup_items where request_id = p_id and (actual_kg is null or rate_paise is null)) then
      raise exception 'weigh every item' using errcode = '22023';
    end if;
    perform private.pickup_move(p_id, 'weighed', 'collector', null);
  elsif p_action = 'record_payment' then
    if r.state <> 'weighed' then raise exception 'weigh the items first' using errcode = '55000'; end if;
    if coalesce(p_payload ->> 'mode', '') not in ('cash', 'upi') then raise exception 'choose cash or UPI' using errcode = '22023'; end if;
    update public.pickup_requests set paid_paise = private.pickup_total(p_id), payment_mode = p_payload ->> 'mode', payment_ref = p_payload ->> 'ref' where id = p_id;
    insert into public.pickup_events (request_id, from_state, to_state, actor, note, org_id) values (p_id, r.state, r.state, 'collector', 'payment recorded', v_org);
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  return p_action;
end $$;

-- ── Notifications on status changes (assignment notices are sent by the functions above) ──
create or replace function private.on_pickup_event() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare r public.pickup_requests; v_user uuid;
begin
  if new.from_state is not distinct from new.to_state then return new; end if;
  select * into r from public.pickup_requests where id = new.request_id;
  select user_id into v_user from public.household_profiles where id = r.household_id;
  if new.to_state in ('confirmed', 'en_route', 'weighed', 'cancelled') and new.actor = 'collector' then
    perform private.notify_user(v_user, 'pickup_update', jsonb_build_object('state', new.to_state, 'pickup_id', r.id), 'pickup:' || r.id || ':' || new.to_state || ':' || new.id);
  end if;
  if new.to_state = 'assigned' and r.assigned_org_id is not null then
    perform private.notify_org(r.assigned_org_id, 'pickup_update', jsonb_build_object('state', 'assigned', 'locality', r.locality, 'pickup_id', r.id)
      || private.fmt_slot(r.window_start, r.window_end), 'pickup:' || r.id || ':assigned:' || new.id);
  end if;
  if new.to_state in ('completed', 'disputed', 'cancelled', 'requested', 'no_show') and new.actor = 'household' and new.org_id is not null then
    perform private.notify_org(new.org_id, 'pickup_update', jsonb_build_object('state', new.to_state, 'locality', r.locality, 'pickup_id', r.id),
      'pickup:' || r.id || ':' || new.to_state || ':' || new.id);
  end if;
  return new;
end $$;

-- ── Every few minutes (called by the notification dispatcher) ───────────────
-- 1. replace collectors who have not accepted in time; 2. mark no-shows after the window;
-- 3. send reminders; 4. place waitlisted requests or tell the household a slot has opened.
create or replace function private.run_assignment_sweep() returns int
language plpgsql security definer set search_path = public, private as $$
declare r record; n int := 0; w record;
begin
  if not coalesce((select enabled from public.feature_flags where key = 'home'), false) then return 0; end if;

  for r in select id, assigned_org_id from public.pickup_requests
           where state = 'assigned' and society_drive_id is null
             and window_start - make_interval(mins => private.setting('confirm_before_minutes')::int) <= now()
             and assigned_at <= now() - make_interval(mins => private.setting('confirm_min_minutes')::int)
           for update skip locked loop
    insert into public.collector_flags (org_id, request_id, kind) values (r.assigned_org_id, r.id, 'not_confirmed');
    perform private.pickup_move(r.id, 'requested', 'system', 'not accepted in time');
    perform private.reassign(r.id, 'not_confirmed', r.assigned_org_id);
    n := n + 1;
  end loop;

  for r in select id from public.pickup_requests
           where state = 'confirmed' and window_end + make_interval(mins => private.setting('no_show_grace_minutes')::int) < now()
           for update skip locked loop
    perform private.handle_no_show(r.id, 'system', 'collector did not set off');
    n := n + 1;
  end loop;

  for r in select id, window_start from public.pickup_requests
           where state in ('assigned', 'confirmed') and window_start > now()
             and window_start <= now() + make_interval(mins => private.setting('reminder_before_minutes')::int) loop
    perform private.notify_household(r.id, 'pickup_reminder', null, 'reminder:' || r.id || ':' || r.window_start);
  end loop;

  for r in select p.id, p.pincode, p.slot_id, p.slot_date, p.window_start from public.pickup_requests p
           where p.state = 'requested' and p.waitlisted_at is not null order by p.waitlisted_at for update skip locked loop
    if r.window_start > now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int)
       and private.assign_to_slot(r.id, r.slot_id, r.slot_date, 'waitlist', null, private.removed_orgs(r.id)) is not null then
      n := n + 1;
      continue;
    end if;
    select i.* into w from private.slot_instances(r.pincode, now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int),
                                                  private.setting('booking_days_ahead')::int) i
    where private.slot_taken(i.slot_id, i.slot_date) < i.capacity
      and exists (select 1 from public.collector_profiles c where private.collector_can_take(c.org_id, r.pincode, i.w_start, i.w_end))
    limit 1;
    if w.slot_id is not null then
      perform private.notify_household(r.id, 'waitlist_slot_open',
        jsonb_build_object('slot_id', w.slot_id, 'slot_date', w.slot_date, 'collector', null) || private.fmt_slot(w.w_start, w.w_end),
        'slot-open:' || r.id || ':' || w.slot_id || ':' || w.slot_date);
    end if;
  end loop;
  return n;
end $$;

create or replace function private.enqueue_scheduled_notifications() returns int
language plpgsql security definer set search_path = public, private as $$
declare before int; after int;
begin
  perform private.run_assignment_sweep();
  select count(*) into before from public.notifications;
  perform private.notify_org(r.org_id, 'requirement_expiring', jsonb_build_object('requirement_id', r.id, 'expires_at', r.expires_at),
                             'req-expiring:' || r.id || ':' || r.expires_at::date)
  from public.buyer_requirements r where r.status = 'open' and r.expires_at between now() and now() + interval '24 hours';
  perform private.notify_org(s.org_id, 'subscription_renewal', jsonb_build_object('plan_code', s.plan_code, 'ends_at', s.current_period_end),
                             'renewal:' || s.id || ':' || s.current_period_end::date)
  from public.subscriptions s where s.status in ('pilot', 'active', 'past_due') and s.current_period_end between now() and now() + interval '3 days';
  perform private.notify_org(x.org_id, 'dues_reminder', jsonb_build_object('count', x.n, 'due_paise', x.due),
                             'dues:' || x.org_id || ':' || to_char(now() at time zone 'Asia/Kolkata', 'IYYY-IW'))
  from (select b.org_id, count(*) as n, sum(b.due_paise) as due from public.settlement_balances b
        where b.side = 'receivable' and b.state = 'overdue' group by b.org_id) x;
  select count(*) into after from public.notifications;
  return after - before;
end $$;

do $$
declare f text;
begin
  foreach f in array array['household_setup(jsonb)', 'household_me()', 'available_slots(uuid)', 'book_slot(uuid, jsonb)', 'move_to_slot(uuid, uuid, date)',
    'request_pickup(uuid, jsonb)', 'get_pickup(uuid)', 'my_pickups()', 'pickup_collector_phone(uuid)', 'set_keep_collector(uuid, boolean)',
    'request_different_collector(uuid, text, text)', 'mark_no_show(uuid, text)', 'household_pickup_action(uuid, text, text)', 'review_pickup(uuid, int, text)',
    'create_invite()', 'redeem_invite(text)', 'list_service_zones()', 'collector_home_setup(jsonb)', 'collector_home_me()', 'my_route(date)',
    'my_assigned_pickups()', 'stop_household_phone(uuid)', 'collector_respond(uuid, boolean, text)', 'collector_pickup_action(uuid, text, jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.invite_preview(text) from public;
  grant execute on function public.invite_preview(text) to anon, authenticated;
  revoke execute on all functions in schema private from public;
end $$;
