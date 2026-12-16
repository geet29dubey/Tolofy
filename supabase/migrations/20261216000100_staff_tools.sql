-- Staff tools in the app: review ID checks, set up areas and pickup times, and check why a pincode has no slots.
-- Staff are listed in public.staff_members. Add the first one once, in the SQL editor:
--   insert into public.staff_members (user_id, note) select id, 'founder' from public.users where phone = '+91XXXXXXXXXX';
-- After that, staff can add other staff from the app.

create table public.staff_members (
  user_id uuid primary key references public.users (id) on delete cascade,
  note text,
  added_by uuid references public.users (id),
  created_at timestamptz not null default now()
);
alter table public.staff_members enable row level security;
alter table public.staff_members force row level security;
revoke all on public.staff_members from anon, authenticated;

-- Whether the caller is Tolofy staff. Public because storage policies (run as the caller) need it; it reveals only that.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_members where user_id = auth.uid());
$$;

create or replace function private.require_staff() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'only Tolofy staff can do this' using errcode = '42501'; end if;
end $$;

-- Staff can open ID photos through signed URLs.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $p$
      create policy staff_read_verification_docs on storage.objects for select to authenticated
      using (bucket_id = 'verification-docs' and public.is_staff())
    $p$;
  end if;
end $$;

-- ── ID checks ───────────────────────────────────────────────────────────────
create or replace function public.admin_verifications() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(x order by x ->> 'submitted_at') from (
      select jsonb_build_object('id', v.id, 'org_id', v.org_id, 'business', o.name, 'area', o.area, 'pincode', o.pincode,
        'phone', (select u.phone from public.users u where u.id = coalesce(v.submitted_by, o.created_by)),
        'collector_name', (select c.display_name from public.collector_profiles c where c.org_id = v.org_id),
        'id_type', v.id_type, 'front_path', v.document_path, 'back_path', v.back_path, 'submitted_at', v.created_at,
        'earlier_rejections', (select count(*) from public.verifications e where e.org_id = v.org_id and e.status = 'rejected')) x
      from public.verifications v join public.organizations o on o.id = v.org_id
      where v.status = 'submitted' and v.kind = 'id_proof') q), '[]'),
    'recent', coalesce((select jsonb_agg(x order by x ->> 'reviewed_at' desc) from (
      select jsonb_build_object('id', v.id, 'business', o.name, 'status', v.status, 'id_type', v.id_type, 'review_note', v.review_note,
        'reviewed_at', v.reviewed_at) x
      from public.verifications v join public.organizations o on o.id = v.org_id
      where v.status <> 'submitted' and v.kind = 'id_proof' and v.reviewed_at is not null
      order by v.reviewed_at desc limit 30) q), '[]'));
end $$;

create or replace function public.admin_review_verification(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  perform private.review_verification(p_id, p_approve, p_note);
end $$;

-- ── Areas and times ─────────────────────────────────────────────────────────
create or replace function public.admin_zones() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'city', z.city, 'pincodes', to_jsonb(z.pincodes), 'active', z.active,
      'collectors', (select count(*) from public.collector_zones cz where cz.zone_id = z.id and cz.active),
      'slots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'weekday', s.weekday, 'start', to_char(s.start_time, 'HH24:MI'),
                 'end', to_char(s.end_time, 'HH24:MI'), 'capacity', s.capacity, 'active', s.active) order by s.weekday, s.start_time)
               from public.slots s where s.zone_id = z.id), '[]')) order by z.city, z.name)
    from public.service_zones z), '[]');
end $$;

-- Creates (p_id null) or edits an area: name, city, pincodes, active.
create or replace function public.admin_save_zone(p_id uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_pins text[]; bad text; v_id uuid;
begin
  perform private.require_staff();
  if length(trim(coalesce(p_payload ->> 'name', ''))) not between 2 and 60 then raise exception 'name the area' using errcode = '22023'; end if;
  if length(trim(coalesce(p_payload ->> 'city', ''))) < 2 then raise exception 'enter the city' using errcode = '22023'; end if;
  v_pins := array(select distinct trim(x) from jsonb_array_elements_text(coalesce(p_payload -> 'pincodes', '[]')) x where trim(x) <> '');
  if cardinality(v_pins) = 0 then raise exception 'add at least one pincode' using errcode = '22023'; end if;
  select x into bad from unnest(v_pins) x where x !~ '^[1-9][0-9]{5}$' limit 1;
  if bad is not null then raise exception '% is not a 6-digit pincode', bad using errcode = '22023'; end if;
  if p_id is null then
    insert into public.service_zones (name, city, pincodes, active)
    values (trim(p_payload ->> 'name'), trim(p_payload ->> 'city'), v_pins, coalesce((p_payload ->> 'active')::boolean, true))
    returning id into v_id;
    return v_id;
  end if;
  update public.service_zones set name = trim(p_payload ->> 'name'), city = trim(p_payload ->> 'city'), pincodes = v_pins,
    active = coalesce((p_payload ->> 'active')::boolean, active)
  where id = p_id;
  if not found then raise exception 'area not found' using errcode = 'P0002'; end if;
  return p_id;
exception when unique_violation then
  raise exception 'an area with this name already exists' using errcode = '23505';
end $$;

-- Adds the same time window on several weekdays (ISO 1 = Monday … 7 = Sunday, IST). An existing slot at that
-- start time is updated and switched back on. Returns how many were saved.
create or replace function public.admin_add_slots(p_zone uuid, p_payload jsonb) returns int
language plpgsql security definer set search_path = public, private as $$
declare v_days int[]; v_start time; v_end time; v_cap int; n int;
begin
  perform private.require_staff();
  if not exists (select 1 from public.service_zones where id = p_zone) then raise exception 'area not found' using errcode = 'P0002'; end if;
  v_days := array(select distinct x::int from jsonb_array_elements_text(coalesce(p_payload -> 'weekdays', '[]')) x);
  if cardinality(v_days) = 0 or exists (select 1 from unnest(v_days) d where d not between 1 and 7) then
    raise exception 'pick at least one day' using errcode = '22023';
  end if;
  begin
    v_start := (p_payload ->> 'start')::time;
    v_end := (p_payload ->> 'end')::time;
  exception when others then
    raise exception 'enter times like 10:00' using errcode = '22023';
  end;
  if v_start is null or v_end is null or v_end <= v_start then raise exception 'the end time must be after the start time' using errcode = '22023'; end if;
  v_cap := coalesce((p_payload ->> 'capacity')::int, 20);
  if v_cap not between 1 and 500 then raise exception 'capacity must be between 1 and 500' using errcode = '22023'; end if;
  insert into public.slots (zone_id, weekday, start_time, end_time, capacity, active)
  select p_zone, d, v_start, v_end, v_cap, true from unnest(v_days) d
  on conflict (zone_id, weekday, start_time) do update set end_time = excluded.end_time, capacity = excluded.capacity, active = true;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_set_slot_active(p_slot uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  update public.slots set active = p_active where id = p_slot;
  if not found then raise exception 'slot not found' using errcode = 'P0002'; end if;
end $$;

-- ── Why does this pincode have no slots? ────────────────────────────────────
-- Areas covering the pincode, the next week's slots with how many collectors could take each, and every
-- collector linked to the pincode with each condition that holds or fails.
create or replace function public.admin_coverage(p_pincode text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_from timestamptz; v_zones jsonb; v_slots jsonb; v_cols jsonb; problems text[] := '{}';
begin
  perform private.require_staff();
  if coalesce(p_pincode, '') !~ '^[1-9][0-9]{5}$' then raise exception 'enter a 6-digit pincode' using errcode = '22023'; end if;
  v_from := now() + make_interval(mins => private.setting('booking_min_lead_minutes')::int);

  v_zones := coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'city', z.city, 'active', z.active,
      'active_slots', (select count(*) from public.slots s where s.zone_id = z.id and s.active)))
    from public.service_zones z where p_pincode = any (z.pincodes)), '[]');

  v_slots := coalesce((select jsonb_agg(jsonb_build_object('slot_id', i.slot_id, 'date', i.slot_date, 'window_start', i.w_start, 'window_end', i.w_end,
      'capacity', i.capacity, 'taken', private.slot_taken(i.slot_id, i.slot_date),
      'eligible', (select count(*) from public.collector_profiles c where private.collector_can_take(c.org_id, p_pincode, i.w_start, i.w_end)))
      order by i.w_start)
    from private.slot_instances(p_pincode, v_from, private.setting('booking_days_ahead')::int) i), '[]');

  v_cols := coalesce((select jsonb_agg(jsonb_build_object('org_id', c.org_id, 'name', c.display_name, 'business', o.name,
      'accepts', c.accepts_home_pickups,
      'verified', exists (select 1 from public.verifications v where v.org_id = c.org_id and v.status = 'approved'),
      'id_pending', exists (select 1 from public.verifications v where v.org_id = c.org_id and v.status = 'submitted'),
      'serves', exists (select 1 from public.collector_service_zones z where z.org_id = c.org_id and z.active and z.pincode = p_pincode)
             or exists (select 1 from public.collector_zones cz join public.service_zones s on s.id = cz.zone_id
                        where cz.org_id = c.org_id and cz.active and s.active and p_pincode = any (s.pincodes)),
      'business_pincode', o.pincode) order by c.display_name)
    from public.collector_profiles c join public.organizations o on o.id = c.org_id and o.deleted_at is null
    where o.pincode = p_pincode
       or exists (select 1 from public.collector_service_zones z where z.org_id = c.org_id and z.pincode = p_pincode)
       or exists (select 1 from public.collector_zones cz join public.service_zones s on s.id = cz.zone_id
                  where cz.org_id = c.org_id and p_pincode = any (s.pincodes))), '[]');

  if jsonb_array_length(v_zones) = 0 then problems := array_append(problems, 'no_area');
  elsif not exists (select 1 from jsonb_array_elements(v_zones) z where (z ->> 'active')::boolean and (z ->> 'active_slots')::int > 0) then
    problems := array_append(problems, 'no_times');
  elsif jsonb_array_length(v_slots) = 0 then problems := array_append(problems, 'no_times_soon');
  end if;
  if jsonb_array_length(v_cols) = 0 then problems := array_append(problems, 'no_collectors');
  else
    if not exists (select 1 from jsonb_array_elements(v_cols) c where (c ->> 'serves')::boolean) then problems := array_append(problems, 'none_serving'); end if;
    if not exists (select 1 from jsonb_array_elements(v_cols) c where (c ->> 'verified')::boolean) then problems := array_append(problems, 'none_verified'); end if;
    if not exists (select 1 from jsonb_array_elements(v_cols) c where (c ->> 'accepts')::boolean) then problems := array_append(problems, 'none_accepting'); end if;
  end if;
  if jsonb_array_length(v_slots) > 0 and not exists (select 1 from jsonb_array_elements(v_slots) s where (s ->> 'eligible')::int > 0) then
    problems := array_append(problems, 'no_eligible');
  end if;
  return jsonb_build_object('pincode', p_pincode, 'problems', to_jsonb(problems), 'zones', v_zones, 'slots', v_slots, 'collectors', v_cols);
end $$;

-- ── Staff list ──────────────────────────────────────────────────────────────
create or replace function public.admin_staff() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'phone', u.phone, 'note', m.note, 'added_at', m.created_at) order by m.created_at)
    from public.staff_members m join public.users u on u.id = m.user_id), '[]');
end $$;

-- Adds a staff member by the mobile number they signed in with.
create or replace function public.admin_add_staff(p_phone text, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_user uuid; v_phone text;
begin
  perform private.require_staff();
  v_phone := '+91' || right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  if v_phone !~ '^\+91[6-9][0-9]{9}$' then raise exception 'enter a 10-digit mobile number' using errcode = '22023'; end if;
  select id into v_user from public.users where phone = v_phone and deleted_at is null;
  if v_user is null then raise exception 'this number has not signed in to Tolofy yet' using errcode = 'P0002'; end if;
  insert into public.staff_members (user_id, note, added_by) values (v_user, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  on conflict (user_id) do nothing;
end $$;

create or replace function public.admin_remove_staff(p_user uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.require_staff();
  if p_user = auth.uid() then raise exception 'you cannot remove yourself' using errcode = '55000'; end if;
  delete from public.staff_members where user_id = p_user;
end $$;

revoke all on function private.require_staff() from public;
do $$
declare f text;
begin
  foreach f in array array['is_staff()', 'admin_verifications()', 'admin_review_verification(uuid, boolean, text)', 'admin_zones()',
    'admin_save_zone(uuid, jsonb)', 'admin_add_slots(uuid, jsonb)', 'admin_set_slot_active(uuid, boolean)', 'admin_coverage(text)',
    'admin_staff()', 'admin_add_staff(text, text)', 'admin_remove_staff(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
