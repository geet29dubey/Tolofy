-- Home RPCs. Households never see a collector's private data; collectors see a
-- household's exact address and phone only after accepting the pickup.

create or replace function private.my_household() returns public.household_profiles
language plpgsql stable security definer set search_path = public as $$
declare v public.household_profiles;
begin
  select * into v from public.household_profiles where user_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'set up your household first' using errcode = 'P0002'; end if;
  return v;
end $$;

create or replace function private.pickup_move(p_id uuid, p_to public.pickup_state, p_actor text, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_from public.pickup_state;
begin
  select state into v_from from public.pickup_requests where id = p_id for update;
  if not private.pickup_can(v_from, p_to) then
    raise exception 'a pickup cannot go from % to %', v_from, p_to using errcode = '55000';
  end if;
  update public.pickup_requests set state = p_to where id = p_id;
  insert into public.pickup_events (request_id, from_state, to_state, actor, note) values (p_id, v_from, p_to, p_actor, left(p_note, 300));
end $$;

create or replace function private.pickup_total(p_id uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(0, round(coalesce(actual_kg, 0) * coalesce(rate_paise, 0)) - deduction_paise)), 0)::bigint
  from public.pickup_items where request_id = p_id
$$;

create or replace function private.collector_eligible(p_org uuid, p_request uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from public.collector_profiles c where c.org_id = p_org and c.accepts_home_pickups)
     and exists (select 1 from public.pickup_requests r join public.collector_service_zones z on z.pincode = r.pincode and z.org_id = p_org and z.active
                 where r.id = p_request)
     and exists (select 1 from public.pickup_items i where i.request_id = p_request and private.org_can(p_org, i.grade_id, 'collect'))
$$;

create or replace function private.collector_identity(p_org uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('org_id', c.org_id, 'display_name', c.display_name, 'partner_id', c.partner_id, 'photo_path', c.photo_path,
    'verified', coalesce((select jsonb_agg(v.kind) from public.verifications v where v.org_id = c.org_id and v.status = 'approved'), '[]'),
    'confirmed_receipts', (select count(*) from public.receipts r where r.org_id = c.org_id and r.counterparty_status = 'confirmed'),
    'rating', (select round(avg(rating), 1) from public.reviews w where w.org_id = c.org_id),
    'reviews', (select count(*) from public.reviews w where w.org_id = c.org_id))
  from public.collector_profiles c where c.org_id = p_org
$$;

-- ── Household ───────────────────────────────────────────────────────────────
create or replace function public.household_setup(p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_id uuid; v_addr uuid;
begin
  perform private.require_feature('home');
  perform public.ensure_user_row();
  insert into public.household_profiles (user_id, display_name) values (auth.uid(), p_payload ->> 'display_name')
  on conflict (user_id) do update set display_name = excluded.display_name, deleted_at = null
  returning id into v_id;
  if p_payload ->> 'address' is not null then
    insert into public.household_addresses (household_id, label, address_encrypted, pincode, locality)
    values (v_id, coalesce(p_payload ->> 'label', 'Home'), private.enc(p_payload ->> 'address'), p_payload ->> 'pincode', p_payload ->> 'locality')
    returning id into v_addr;
  end if;
  return v_id;
end $$;

create or replace function public.household_me() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  return jsonb_build_object('id', v.id, 'display_name', v.display_name, 'repeat_reminder_days', v.repeat_reminder_days,
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'address', public.dec(a.address_encrypted),
                 'pincode', a.pincode, 'locality', a.locality) order by a.created_at) from public.household_addresses a
                 where a.household_id = v.id and a.deleted_at is null), '[]'),
    'my_kabadiwala', case when v.preferred_collector_org_id is not null then private.collector_identity(v.preferred_collector_org_id) end);
end $$;

-- "My Kabadiwala": from a storefront slug or a partner ID. No exclusivity: just who is asked first.
create or replace function public.set_my_kabadiwala(p_ref text) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; v_org uuid;
begin
  perform private.require_feature('home');
  v := private.my_household();
  if p_ref is null then
    update public.household_profiles set preferred_collector_org_id = null where id = v.id;
    return;
  end if;
  select org_id into v_org from public.collector_profiles where partner_id = upper(p_ref);
  if v_org is null then select org_id into v_org from public.storefronts where slug = lower(p_ref) and published; end if;
  if v_org is null then raise exception 'collector not found' using errcode = 'P0002'; end if;
  update public.household_profiles set preferred_collector_org_id = v_org where id = v.id;
end $$;

create or replace function public.list_society_drives(p_pincode text) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'society_name', d.society_name, 'locality', d.locality, 'starts_at', d.starts_at,
    'ends_at', d.ends_at, 'collector', private.collector_identity(d.org_id)) order by d.starts_at), '[]')
  from public.society_drives d
  where d.pincode = p_pincode and d.cancelled_at is null and d.ends_at > now() and d.starts_at < now() + interval '14 days'
    and (select enabled from public.feature_flags where key = 'home')
$$;

-- Only ordinary dry recyclables can be booked. Batteries, e-waste, hazardous and medical are refused here, not only hidden in the app.
create or replace function public.request_pickup(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v public.household_profiles; v_prev jsonb; v_id uuid; v_addr public.household_addresses; v_drive public.society_drives;
  v_pref uuid; item jsonb; v_grade uuid;
begin
  perform private.require_feature('home');
  v := private.my_household();
  v_prev := private.idem_get(p_idempotency_key, 'request_pickup');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  select * into v_addr from public.household_addresses where id = (p_payload ->> 'address_id')::uuid and household_id = v.id and deleted_at is null;
  if not found then raise exception 'address not found' using errcode = 'P0002'; end if;
  if jsonb_array_length(coalesce(p_payload -> 'items', '[]')) = 0 then raise exception 'add at least one item' using errcode = '22023'; end if;

  if p_payload ->> 'society_drive_id' is not null then
    select * into v_drive from public.society_drives where id = (p_payload ->> 'society_drive_id')::uuid and cancelled_at is null and ends_at > now();
    if not found then raise exception 'this society drive is not open' using errcode = 'P0002'; end if;
    v_pref := v_drive.org_id;
  else
    v_pref := v.preferred_collector_org_id;
  end if;

  insert into public.pickup_requests (household_id, address_id, pincode, locality, window_start, window_end, society_drive_id, preferred_org_id, preferred_until, notes)
  values (v.id, v_addr.id, v_addr.pincode, coalesce(v_addr.locality, ''), (p_payload ->> 'window_start')::timestamptz, (p_payload ->> 'window_end')::timestamptz,
          v_drive.id, v_pref, case when v_drive.id is not null then v_drive.ends_at when v_pref is not null then now() + interval '2 hours' end,
          left(p_payload ->> 'notes', 300))
  returning id into v_id;

  for item in select * from jsonb_array_elements(p_payload -> 'items') loop
    select g.id into v_grade from public.material_grades g join public.materials m on m.id = g.material_id
     join public.eligibility_rules er on er.material_id = m.id and er.active
     where g.code = item ->> 'grade_code' and g.status = 'active' and m.status = 'active'
       and 'household' = any (m.allowed_modes) and (er.rule ->> 'household_allowed')::boolean;
    if v_grade is null then
      raise exception '% cannot be picked up from homes', item ->> 'grade_code' using errcode = '22023';
    end if;
    insert into public.pickup_items (request_id, grade_id, est_kg, photo_path) values (v_id, v_grade, (item ->> 'est_kg')::numeric, item ->> 'photo_path');
  end loop;
  insert into public.pickup_events (request_id, to_state, actor) values (v_id, 'requested', 'household');
  perform private.idem_put(p_idempotency_key, 'request_pickup', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function private.pickup_json(p_id uuid, p_for text) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'id', r.id, 'state', r.state, 'pincode', r.pincode, 'locality', r.locality, 'window_start', r.window_start, 'window_end', r.window_end,
    'scheduled_for', r.scheduled_for, 'notes', r.notes, 'created_at', r.created_at, 'code_verified', r.code_verified_at is not null,
    'society_drive', (select jsonb_build_object('society_name', d.society_name, 'starts_at', d.starts_at, 'ends_at', d.ends_at) from public.society_drives d where d.id = r.society_drive_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'grade_code', g.code, 'est_kg', i.est_kg, 'actual_kg', i.actual_kg, 'rate_paise', i.rate_paise,
              'deduction_paise', i.deduction_paise, 'deduction_reason', i.deduction_reason) order by i.created_at)
              from public.pickup_items i join public.material_grades g on g.id = i.grade_id where i.request_id = r.id), '[]'),
    'total_paise', private.pickup_total(r.id), 'paid_paise', r.paid_paise, 'payment_mode', r.payment_mode, 'payment_ref', r.payment_ref,
    'receipt', (select to_jsonb(x) - 'id' - 'org_id' - 'request_id' - 'updated_at' from public.pickup_receipts x where x.request_id = r.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('to', e.to_state, 'actor', e.actor, 'note', e.note, 'at', e.created_at) order by e.created_at)
              from public.pickup_events e where e.request_id = r.id), '[]'),
    'dispute', private.dispute_thread('pickup', r.id))
  || case when p_for = 'household' then jsonb_build_object(
        'verify_code', case when r.state in ('accepted', 'scheduled', 'missed') then r.verify_code end,
        'collector', case when r.assigned_org_id is not null then private.collector_identity(r.assigned_org_id) end,
        'reviewed', exists (select 1 from public.reviews w where w.request_id = r.id))
      else jsonb_build_object(
        'household_name', h.display_name, 'household_phone', u.phone, 'address', public.dec(a.address_encrypted))
      end
  from public.pickup_requests r join public.household_profiles h on h.id = r.household_id
  join public.users u on u.id = h.user_id join public.household_addresses a on a.id = r.address_id
  where r.id = p_id
$$;

create or replace function public.my_pickups() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  return coalesce((select jsonb_agg(private.pickup_json(r.id, 'household') order by r.created_at desc)
                   from public.pickup_requests r where r.household_id = v.id), '[]');
end $$;

create or replace function public.household_pickup_action(p_id uuid, p_action text, p_note text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; r public.pickup_requests; v_total bigint;
begin
  perform private.require_feature('home');
  v := private.my_household();
  select * into r from public.pickup_requests where id = p_id and household_id = v.id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  if p_action = 'cancel' then
    perform private.pickup_move(p_id, 'cancelled', 'household', p_note);
  elsif p_action = 'accept_weights' then
    perform private.pickup_move(p_id, 'customer_accepted', 'household', p_note);
  elsif p_action = 'decline_weights' then
    perform private.pickup_move(p_id, 'rejected', 'household', p_note);
  elsif p_action = 'confirm_payment' then
    if r.paid_paise is null then raise exception 'the collector has not recorded the payment yet' using errcode = '55000'; end if;
    perform private.pickup_move(p_id, 'payment_confirmed', 'household', p_note);
    v_total := private.pickup_total(p_id);
    insert into public.pickup_receipts (request_id, org_id, receipt_no, items, total_paise, paid_paise, payment_mode, payment_ref)
    values (p_id, r.assigned_org_id, 'H' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(left(replace(p_id::text, '-', ''), 6)),
            (private.pickup_json(p_id, 'household') -> 'items'), v_total, r.paid_paise, r.payment_mode, r.payment_ref);
    perform private.pickup_move(p_id, 'closed', 'system', null);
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
  select * into r from public.pickup_requests where id = p_id and household_id = v.id and state = 'closed';
  if not found then raise exception 'you can review a pickup after it is closed' using errcode = '55000'; end if;
  insert into public.reviews (request_id, org_id, rating, comment) values (r.id, r.assigned_org_id, p_rating, left(p_comment, 300));
end $$;

create or replace function public.set_repeat_reminder(p_days int) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  update public.household_profiles set repeat_reminder_days = p_days where id = v.id;
end $$;

-- Either side can report an incident; it goes to Tolofy's safety review (service role), not to the other party.
create or replace function public.report_incident(p_id uuid, p_category text, p_note text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_role text; v_id uuid;
begin
  perform private.require_feature('home');
  if exists (select 1 from public.pickup_requests r join public.household_profiles h on h.id = r.household_id where r.id = p_id and h.user_id = auth.uid()) then
    v_role := 'household';
  elsif exists (select 1 from public.pickup_requests r where r.id = p_id and public.is_org_member(r.assigned_org_id)) then
    v_role := 'collector';
  else
    raise exception 'pickup not found' using errcode = 'P0002';
  end if;
  insert into public.pickup_incidents (request_id, reporter, reporter_user_id, category, note) values (p_id, v_role, auth.uid(), p_category, p_note)
  returning id into v_id;
  insert into public.audit_logs (actor_id, action, table_name, row_id, detail) values (auth.uid(), 'pickup.incident', 'pickup_incidents', v_id, jsonb_build_object('category', p_category));
  return v_id;
end $$;

-- ── Collector ───────────────────────────────────────────────────────────────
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
    'drives', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'society_name', d.society_name, 'pincode', d.pincode, 'locality', d.locality,
                'starts_at', d.starts_at, 'ends_at', d.ends_at) order by d.starts_at) from public.society_drives d where d.org_id = v_org and d.cancelled_at is null and d.ends_at > now()), '[]'),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('rating', w.rating, 'comment', w.comment, 'at', w.created_at) order by w.created_at desc)
                from public.reviews w where w.org_id = v_org), '[]'));
end $$;

create or replace function public.create_society_drive(p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_id uuid;
begin
  perform private.require_feature('home');
  if not exists (select 1 from public.collector_profiles where org_id = v_org and accepts_home_pickups) then
    raise exception 'turn on household pickups first' using errcode = '55000';
  end if;
  insert into public.society_drives (org_id, society_name, pincode, locality, starts_at, ends_at)
  values (v_org, p_payload ->> 'society_name', p_payload ->> 'pincode', p_payload ->> 'locality', (p_payload ->> 'starts_at')::timestamptz, (p_payload ->> 'ends_at')::timestamptz)
  returning id into v_id;
  return v_id;
end $$;

-- Open requests near me: locality, items and timing only. No name, phone or exact address.
create or replace function public.list_open_pickups() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  perform private.require_feature('home');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'pincode', r.pincode, 'locality', r.locality, 'window_start', r.window_start,
      'window_end', r.window_end, 'created_at', r.created_at, 'preferred', r.preferred_org_id = v_org,
      'society_drive', (select d.society_name from public.society_drives d where d.id = r.society_drive_id),
      'items', (select jsonb_agg(jsonb_build_object('grade_code', g.code, 'est_kg', i.est_kg)) from public.pickup_items i join public.material_grades g on g.id = i.grade_id where i.request_id = r.id))
      order by (r.preferred_org_id = v_org) desc, r.created_at)
    from public.pickup_requests r
    where r.state = 'requested' and private.collector_eligible(v_org, r.id)
      and (r.preferred_org_id is null or r.preferred_org_id = v_org or r.preferred_until < now())), '[]');
end $$;

create or replace function public.my_assigned_pickups() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  perform private.require_feature('home');
  return coalesce((select jsonb_agg(private.pickup_json(r.id, 'collector') order by r.created_at desc)
                   from public.pickup_requests r where r.assigned_org_id = v_org), '[]');
end $$;

create or replace function public.collector_pickup_action(p_id uuid, p_action text, p_payload jsonb default '{}') returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); r public.pickup_requests; item jsonb;
begin
  perform private.require_feature('home');
  select * into r from public.pickup_requests where id = p_id for update;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;

  if p_action = 'accept' then
    if r.state <> 'requested' or not private.collector_eligible(v_org, p_id)
       or (r.preferred_org_id is not null and r.preferred_org_id <> v_org and r.preferred_until > now()) then
      raise exception 'this pickup is not available to you' using errcode = '55000';
    end if;
    update public.pickup_requests set assigned_org_id = v_org,
      verify_code = lpad(((get_byte(gen_random_bytes(2), 0) * 256 + get_byte(gen_random_bytes(2), 1)) % 10000)::text, 4, '0') where id = p_id;
    perform private.pickup_move(p_id, 'accepted', 'collector', null);
    return 'accepted';
  end if;

  if r.assigned_org_id is distinct from v_org then raise exception 'pickup not found' using errcode = 'P0002'; end if;

  if p_action = 'schedule' then
    update public.pickup_requests set scheduled_for = (p_payload ->> 'scheduled_for')::timestamptz where id = p_id;
    perform private.pickup_move(p_id, 'scheduled', 'collector', null);
  elsif p_action = 'missed' then
    perform private.pickup_move(p_id, 'missed', 'collector', p_payload ->> 'note');
  elsif p_action = 'cancel' then
    perform private.pickup_move(p_id, 'cancelled', 'collector', p_payload ->> 'note');
  elsif p_action = 'verify_code' then
    if r.state <> 'scheduled' then raise exception 'schedule the pickup first' using errcode = '55000'; end if;
    if r.code_attempts >= 5 then raise exception 'too many wrong codes; ask the household to check the app' using errcode = '54000'; end if;
    if r.verify_code <> (p_payload ->> 'code') then
      update public.pickup_requests set code_attempts = code_attempts + 1 where id = p_id;
      return 'wrong_code';
    end if;
    update public.pickup_requests set code_verified_at = now() where id = p_id;
  elsif p_action = 'submit_weights' then
    if r.code_verified_at is null then raise exception 'verify the household code before weighing' using errcode = '55000'; end if;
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
    if r.state <> 'customer_accepted' then raise exception 'the household has not accepted the weights yet' using errcode = '55000'; end if;
    update public.pickup_requests set paid_paise = private.pickup_total(p_id), payment_mode = p_payload ->> 'mode', payment_ref = p_payload ->> 'ref' where id = p_id;
    insert into public.pickup_events (request_id, from_state, to_state, actor, note) values (p_id, r.state, r.state, 'collector', 'payment recorded');
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  return p_action;
end $$;

do $$
declare f text;
begin
  foreach f in array array['household_setup(jsonb)', 'household_me()', 'set_my_kabadiwala(text)', 'list_society_drives(text)', 'request_pickup(uuid, jsonb)',
    'my_pickups()', 'household_pickup_action(uuid, text, text)', 'review_pickup(uuid, int, text)', 'set_repeat_reminder(int)', 'report_incident(uuid, text, text)',
    'collector_home_setup(jsonb)', 'collector_home_me()', 'create_society_drive(jsonb)', 'list_open_pickups()', 'my_assigned_pickups()',
    'collector_pickup_action(uuid, text, jsonb)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Collector profile photos: readable by signed-in users (shown to households before a visit), writable by the owning business.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('collector-photos', 'collector-photos', false) on conflict (id) do nothing;
    execute $p$ create policy collector_photos_read on storage.objects for select to authenticated using (bucket_id = 'collector-photos') $p$;
    execute $p$ create policy collector_photos_write on storage.objects for insert to authenticated
      with check (bucket_id = 'collector-photos' and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner', 'manager']::public.membership_role[])) $p$;
  end if;
end $$;
