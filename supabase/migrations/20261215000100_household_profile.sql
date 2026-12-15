-- Household profile: edit name and materials, manage addresses, and say how they like to be paid.
-- The UPI ID is encrypted at rest and shown only to the collector assigned to a pickup, only once they are
-- at the door (en route or weighed), so they can pay by UPI.

alter table public.household_profiles
  add column payout_mode text not null default 'either' check (payout_mode in ('cash', 'upi', 'either')),
  add column upi_id_encrypted bytea;

-- Name, materials and payment preference. Keys left out of the payload stay as they are;
-- "upi_id": null clears the UPI ID.
create or replace function public.household_update_profile(p_payload jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; v_mats text[]; bad text; v_upi text; v_mode text;
begin
  perform private.require_feature('home');
  v := private.my_household();
  if p_payload ? 'display_name' and length(trim(coalesce(p_payload ->> 'display_name', ''))) not between 2 and 60 then
    raise exception 'enter a name of 2 to 60 letters' using errcode = '22023';
  end if;
  if p_payload ? 'materials' then
    v_mats := coalesce(array(select jsonb_array_elements_text(p_payload -> 'materials')), '{}');
    select m into bad from unnest(v_mats) m
    where not exists (select 1 from public.materials x where x.code = m and x.status = 'active' and 'household' = any (x.allowed_modes)) limit 1;
    if bad is not null then raise exception '% cannot be picked up from homes', bad using errcode = '22023'; end if;
  end if;
  v_mode := coalesce(p_payload ->> 'payout_mode', v.payout_mode);
  if v_mode not in ('cash', 'upi', 'either') then raise exception 'choose cash, UPI or either' using errcode = '22023'; end if;
  if p_payload ? 'upi_id' then
    v_upi := nullif(lower(trim(coalesce(p_payload ->> 'upi_id', ''))), '');
    if v_upi is not null and v_upi !~ '^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,63}$' then
      raise exception 'enter a UPI ID like name@bank' using errcode = '22023';
    end if;
  end if;
  if v_mode = 'upi' and (case when p_payload ? 'upi_id' then v_upi else public.dec(v.upi_id_encrypted) end) is null then
    raise exception 'add your UPI ID to be paid by UPI' using errcode = '22023';
  end if;
  update public.household_profiles set
    display_name = case when p_payload ? 'display_name' then trim(p_payload ->> 'display_name') else display_name end,
    materials = case when p_payload ? 'materials' then v_mats else materials end,
    payout_mode = v_mode,
    upi_id_encrypted = case when p_payload ? 'upi_id' then case when v_upi is null then null else private.enc(v_upi) end else upi_id_encrypted end,
    updated_at = now()
  where id = v.id;
end $$;

-- An address with a pickup in progress cannot change or go away until that pickup is done or cancelled.
create or replace function private.address_busy(p_address uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pickup_requests r where r.address_id = p_address
                  and r.state in ('requested', 'assigned', 'confirmed', 'en_route', 'weighed', 'disputed'));
$$;

-- Adds an address (p_id null) or edits one of the household's own. Returns its id.
create or replace function public.household_save_address(p_id uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles; v_lat numeric; v_lng numeric; v_id uuid; v_addr text; v_label text;
begin
  perform private.require_feature('home');
  v := private.my_household();
  v_addr := trim(coalesce(p_payload ->> 'address', ''));
  v_label := nullif(trim(coalesce(p_payload ->> 'label', '')), '');
  if length(v_addr) not between 5 and 300 then raise exception 'enter the full address' using errcode = '22023'; end if;
  if coalesce(p_payload ->> 'pincode', '') !~ '^[1-9][0-9]{5}$' then raise exception 'enter a 6-digit pincode' using errcode = '22023'; end if;
  if length(trim(coalesce(p_payload ->> 'locality', ''))) not between 2 and 80 then raise exception 'enter the area or locality' using errcode = '22023'; end if;
  if v_label is not null and length(v_label) > 30 then raise exception 'keep the label short' using errcode = '22023'; end if;
  v_lat := round((p_payload ->> 'lat')::numeric, 3);
  v_lng := round((p_payload ->> 'lng')::numeric, 3);
  if (v_lat is null) <> (v_lng is null) or v_lat not between 6 and 38 or v_lng not between 68 and 98 then
    raise exception 'the map pin must be in India' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.household_addresses where household_id = v.id and deleted_at is null) >= 5 then
      raise exception 'you can keep up to 5 addresses' using errcode = '22023';
    end if;
    insert into public.household_addresses (household_id, label, address_encrypted, pincode, locality, pin_lat, pin_lng)
    values (v.id, coalesce(v_label, 'Home'), private.enc(v_addr), p_payload ->> 'pincode', trim(p_payload ->> 'locality'), v_lat, v_lng)
    returning id into v_id;
    return v_id;
  end if;
  if not exists (select 1 from public.household_addresses where id = p_id and household_id = v.id and deleted_at is null) then
    raise exception 'address not found' using errcode = 'P0002';
  end if;
  if private.address_busy(p_id) then
    raise exception 'this address has a pickup in progress; change it after the pickup' using errcode = '55000', hint = 'address_busy';
  end if;
  update public.household_addresses set label = coalesce(v_label, label), address_encrypted = private.enc(v_addr), pincode = p_payload ->> 'pincode',
    locality = trim(p_payload ->> 'locality'), pin_lat = v_lat, pin_lng = v_lng, updated_at = now()
  where id = p_id;
  return p_id;
end $$;

-- Removes an address (kept for past receipts). The last address cannot be removed.
create or replace function public.household_remove_address(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  if not exists (select 1 from public.household_addresses where id = p_id and household_id = v.id and deleted_at is null) then
    raise exception 'address not found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.household_addresses where household_id = v.id and deleted_at is null) <= 1 then
    raise exception 'keep at least one address' using errcode = '55000';
  end if;
  if private.address_busy(p_id) then
    raise exception 'this address has a pickup in progress; remove it after the pickup' using errcode = '55000', hint = 'address_busy';
  end if;
  update public.household_addresses set deleted_at = now(), updated_at = now() where id = p_id;
end $$;

-- household_me also returns the payment preference and the household's own UPI ID.
create or replace function public.household_me() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v public.household_profiles;
begin
  perform private.require_feature('home');
  v := private.my_household();
  return jsonb_build_object('id', v.id, 'display_name', v.display_name, 'repeat_reminder_days', v.repeat_reminder_days, 'materials', to_jsonb(v.materials),
    'payout_mode', v.payout_mode, 'upi_id', public.dec(v.upi_id_encrypted),
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'address', public.dec(a.address_encrypted),
                 'pincode', a.pincode, 'locality', a.locality, 'busy', private.address_busy(a.id),
                 'pin', case when a.pin_lat is not null then jsonb_build_object('lat', a.pin_lat, 'lng', a.pin_lng) end)
                 order by a.created_at) from public.household_addresses a where a.household_id = v.id and a.deleted_at is null), '[]'),
    'my_kabadiwala', case when v.preferred_collector_org_id is not null then private.collector_identity(v.preferred_collector_org_id) end,
    'kept_collector', (select private.collector_identity(p.org_id) from public.household_collector_prefs p where p.household_id = v.id and p.keep));
end $$;

-- How the household at this stop likes to be paid; the UPI ID only while the collector is at the door.
create or replace function public.stop_payment_details(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); r public.pickup_requests; h public.household_profiles;
begin
  perform private.require_feature('home');
  select * into r from public.pickup_requests where id = p_id and assigned_org_id = v_org;
  if not found then raise exception 'pickup not found' using errcode = 'P0002'; end if;
  select * into h from public.household_profiles where id = r.household_id;
  return jsonb_build_object('payout_mode', h.payout_mode,
    'upi_id', case when r.state in ('en_route', 'weighed') and h.payout_mode in ('upi', 'either') then public.dec(h.upi_id_encrypted) end);
end $$;

revoke all on function private.address_busy(uuid) from public;
do $$
declare f text;
begin
  foreach f in array array['household_update_profile(jsonb)', 'household_save_address(uuid, jsonb)', 'household_remove_address(uuid)',
    'household_me()', 'stop_payment_details(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
