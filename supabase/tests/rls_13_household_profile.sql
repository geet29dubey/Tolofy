-- Household profile: name, materials, addresses (edit, add, remove, busy), payment preference and UPI ID,
-- and who can see the UPI ID. Uses pincode 403001 so other files' collectors never qualify.
\set ON_ERROR_STOP on
update public.feature_flags set enabled = true where key = 'home';
insert into auth.users (id, phone) values
  ('e1300000-0000-0000-0000-000000000001', '+919871300001'),  -- household
  ('e1300000-0000-0000-0000-000000000002', '+919871300002'),  -- another household
  ('e1300000-0000-0000-0000-000000000011', '+919871300011');  -- collector
insert into public.service_zones (name, city, pincodes) values ('Panaji (test)', 'Goa', '{403001}');
insert into public.slots (zone_id, weekday, start_time, end_time, capacity)
select z.id, d, '10:00', '12:00', 10 from public.service_zones z, generate_series(1, 7) d where z.name = 'Panaji (test)';
select ((now() at time zone 'Asia/Kolkata')::date + 1) as d1 \gset
select s.id as s1 from public.slots s join public.service_zones z on z.id = s.zone_id
 where z.name = 'Panaji (test)' and s.weekday = extract(isodow from :'d1'::date) \gset

set role authenticated;
select tests.as_user('e1300000-0000-0000-0000-000000000011');
select public.complete_onboarding(gen_random_uuid(), 'Goa Kabadi (sample)', '403001', 'Panaji', array['collector']::public.business_role[], array['gatta']) as org \gset
select public.collector_home_setup('{"display_name":"Gopal","accepts":true,"pincodes":["403001"]}');
reset role;
insert into public.verifications (org_id, kind, status) values (:'org', 'id_proof', 'approved');
set role authenticated;

select tests.as_user('e1300000-0000-0000-0000-000000000001');
select public.household_setup('{"display_name":"Naik family","address":"4 Fontainhas","pincode":"403001","locality":"Panaji"}');
select (public.household_me() -> 'addresses' -> 0 ->> 'id') as a1 \gset
select set_config('tests.a1', :'a1', false);

-- Name, materials, payment preference.
select public.household_update_profile('{"display_name":"Naik ghar","materials":["paper"],"payout_mode":"either","upi_id":" Naik.Family@okaxis "}');
select tests.eq((public.household_me() ->> 'display_name' = 'Naik ghar')::int, 1, 'household can change their name');
select tests.eq((public.household_me() ->> 'upi_id' = 'naik.family@okaxis')::int, 1, 'UPI ID is saved trimmed and lower-case, and shown back to its owner');
select tests.eq((select (upi_id_encrypted is not null)::int from public.household_profiles where display_name = 'Naik ghar'), 1, 'UPI ID is stored encrypted');
select public.household_update_profile('{"display_name":"Naik family"}');
select tests.eq((public.household_me() ->> 'upi_id' = 'naik.family@okaxis' and public.household_me() -> 'materials' = '["paper"]')::int, 1,
  'keys left out of an update stay as they were');
do $$ begin
  perform public.household_update_profile('{"upi_id":"not a upi"}');
  raise exception 'FAIL: bad UPI saved';
exception when sqlstate '22023' then raise notice 'ok - a malformed UPI ID is refused';
end $$;
do $$ begin
  perform public.household_update_profile('{"display_name":"x"}');
  raise exception 'FAIL: one-letter name saved';
exception when sqlstate '22023' then raise notice 'ok - a too-short name is refused';
end $$;
do $$ begin
  perform public.household_update_profile('{"payout_mode":"upi","upi_id":null}');
  raise exception 'FAIL: UPI-only without a UPI ID';
exception when sqlstate '22023' then raise notice 'ok - "UPI only" needs a UPI ID';
end $$;

-- Addresses.
select public.household_save_address(null, '{"label":"Office","address":"2nd floor, EDC House","pincode":"403001","locality":"Panaji","lat":15.4989,"lng":73.8278}') as a2 \gset
select tests.eq(jsonb_array_length(public.household_me() -> 'addresses'), 2, 'household can add a second address');
select tests.eq(((public.household_me() -> 'addresses' -> 1 -> 'pin' ->> 'lat')::numeric = 15.499)::int, 1, 'a new address pin is rounded to about 100 m');
select public.household_save_address(:'a1', '{"address":"5 Fontainhas, near chapel","pincode":"403001","locality":"Panaji"}');
select tests.eq((public.household_me() -> 'addresses' -> 0 ->> 'address' = '5 Fontainhas, near chapel')::int, 1, 'household can edit an address');
do $$ begin
  perform public.household_save_address(null, '{"address":"x","pincode":"12","locality":"y"}');
  raise exception 'FAIL: bad address saved';
exception when sqlstate '22023' then raise notice 'ok - an incomplete address is refused';
end $$;

-- An address with a pickup in progress is locked; the payment details reach the collector only at the door.
select (public.book_slot(gen_random_uuid(), jsonb_build_object('address_id', :'a1', 'slot_id', :'s1', 'date', :'d1',
  'items', '[{"grade_code":"gatta","est_kg":6}]'::jsonb)) ->> 'id') as p1 \gset
select tests.eq((public.household_me() -> 'addresses' -> 0 ->> 'busy')::boolean::int, 1, 'an address with a pickup in progress is marked busy');
do $$ begin
  perform public.household_save_address(current_setting('tests.a1')::uuid, '{"address":"elsewhere 123","pincode":"403001","locality":"Panaji"}');
  raise exception 'FAIL: busy address edited';
exception when sqlstate '55000' then raise notice 'ok - a busy address cannot be edited';
end $$;
do $$ begin
  perform public.household_remove_address(current_setting('tests.a1')::uuid);
  raise exception 'FAIL: busy address removed';
exception when sqlstate '55000' then raise notice 'ok - a busy address cannot be removed';
end $$;

select tests.as_user('e1300000-0000-0000-0000-000000000011');
select tests.eq((public.stop_payment_details(:'p1') ->> 'payout_mode' = 'either')::int, 1, 'the collector sees how the household likes to be paid');
select tests.eq((public.stop_payment_details(:'p1') ->> 'upi_id' is null)::int, 1, 'but not the UPI ID before they are at the door');
select public.collector_respond(:'p1', true, null);
select public.collector_pickup_action(:'p1', 'start', '{}');
select tests.eq((public.stop_payment_details(:'p1') ->> 'upi_id' = 'naik.family@okaxis')::int, 1, 'on the way to the door: the UPI ID is shown to pay');

select tests.as_user('e1300000-0000-0000-0000-000000000002');
select public.household_setup('{"display_name":"Other family","address":"9 Miramar","pincode":"403001","locality":"Panaji"}');
do $$ begin
  perform public.stop_payment_details(current_setting('tests.a1')::uuid);
  raise exception 'FAIL: non-collector read payment details';
exception when others then raise notice 'ok - only the assigned collector can read payment details';
end $$;
do $$ begin
  perform public.household_save_address(current_setting('tests.a1')::uuid, '{"address":"taking over 1","pincode":"403001","locality":"Panaji"}');
  raise exception 'FAIL: edited another household''s address';
exception when sqlstate 'P0002' then raise notice 'ok - a household cannot edit another household''s address';
end $$;
do $$ begin
  perform public.household_remove_address((public.household_me() -> 'addresses' -> 0 ->> 'id')::uuid);
  raise exception 'FAIL: removed the last address';
exception when sqlstate '55000' then raise notice 'ok - the last address cannot be removed';
end $$;

select tests.as_user('e1300000-0000-0000-0000-000000000001');
select public.household_remove_address(:'a2');
select tests.eq(jsonb_array_length(public.household_me() -> 'addresses'), 1, 'a free address can be removed');
reset role;
select tests.eq((select (deleted_at is not null)::int from public.household_addresses where id = :'a2'), 1, 'removed addresses are kept for past receipts');
set role authenticated;
select tests.as_user('e1300000-0000-0000-0000-000000000011');
select tests.eq((select count(*) from public.household_profiles where upi_id_encrypted is not null), 0,
  'other users (even the assigned collector) cannot read the stored UPI ID directly');
reset role;
\echo ALL HOUSEHOLD PROFILE TESTS PASSED
