-- Tolofy Home: feature flag, blocked items, matching, address reveal, code check, lifecycle, isolation.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('d7000000-0000-0000-0000-000000000001', '+919860000001'),  -- H: household
  ('d7000000-0000-0000-0000-000000000002', '+919860000002'),  -- A: collector, zone 110092
  ('d7000000-0000-0000-0000-000000000003', '+919860000003'),  -- D: collector, zone 110092 (H's kabadiwala)
  ('d7000000-0000-0000-0000-000000000004', '+919860000004'),  -- B: collector, zone 110092, not taking pickups
  ('d7000000-0000-0000-0000-000000000005', '+919860000005');  -- H2: other household

set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.household_setup('{"display_name":"Sharma family"}');
  raise exception 'FAIL: Home worked while switched off';
exception when insufficient_privilege then raise notice 'ok - Home is off on the server until the flag is on';
end $$;
reset role;
update public.feature_flags set enabled = true where key = 'home';

set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_setup('{"display_name":"Sharma family","address":"Flat 12, Green Apartments, Gali 4","pincode":"110092","locality":"Shahdara"}');
select tests.as_user('d7000000-0000-0000-0000-000000000005');
select public.household_setup('{"display_name":"Other family","address":"House 7","pincode":"110092","locality":"Shahdara"}');

select tests.as_user('d7000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'A Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta','akhbaar']);
select public.collector_home_setup('{"display_name":"Ajay (A Kabadi)","accepts":true,"pincodes":["110092","110051"]}');
select tests.as_user('d7000000-0000-0000-0000-000000000003');
select public.complete_onboarding(gen_random_uuid(), 'D Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta','akhbaar']);
select public.collector_home_setup('{"display_name":"Deepak","accepts":true,"pincodes":["110092"]}') as d_pid \gset
select tests.as_user('d7000000-0000-0000-0000-000000000004');
select public.complete_onboarding(gen_random_uuid(), 'B Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta','akhbaar']);
select public.collector_home_setup('{"display_name":"Bablu","accepts":false,"pincodes":["110092"]}');

-- Household books; restricted items are refused by the server.
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.set_my_kabadiwala(:'d_pid');
select (public.household_me() -> 'addresses' -> 0 ->> 'id') as addr \gset
select set_config('tests.addr', :'addr', false);
do $$
declare bad text;
begin
  foreach bad in array array['e_waste', 'batteries', 'hazardous', 'biomedical'] loop
    begin
      perform public.request_pickup(gen_random_uuid(), jsonb_build_object('address_id', current_setting('tests.addr'),
        'items', jsonb_build_array(jsonb_build_object('grade_code', bad, 'est_kg', 2)), 'window_start', now() + interval '1 day', 'window_end', now() + interval '1 day 3 hours'));
      raise exception 'FAIL: % accepted for home pickup', bad;
    exception when sqlstate '22023' then null;
    end;
  end loop;
  raise notice 'ok - e-waste, batteries, hazardous and medical waste are refused by the server';
end $$;
select public.request_pickup('70000000-0000-0000-0000-000000000001', jsonb_build_object('address_id', :'addr',
  'items', '[{"grade_code":"gatta","est_kg":20},{"grade_code":"akhbaar","est_kg":10}]'::jsonb,
  'window_start', now() + interval '1 day', 'window_end', now() + interval '1 day 3 hours')) as pk \gset
select set_config('tests.pk', :'pk', false);

-- Matching: the household's kabadiwala sees it first; a collector not taking pickups never does.
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.list_open_pickups()), 0, 'other collectors wait while the preferred collector has first look');
select tests.as_user('d7000000-0000-0000-0000-000000000003');
select tests.eq(jsonb_array_length(public.list_open_pickups()), 1, 'preferred collector sees the request');
reset role;
update public.pickup_requests set preferred_until = now() - interval '1 minute';
set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000004');
select tests.eq(jsonb_array_length(public.list_open_pickups()), 0, 'collector not taking pickups sees nothing');
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.list_open_pickups()), 1, 'after the first-look window it opens to eligible collectors');
select tests.eq((select count(*) from jsonb_object_keys(public.list_open_pickups() -> 0) k where k in ('address', 'household_name', 'household_phone')), 0,
  'open requests show no name, phone or exact address');
do $$ begin
  perform count(*) from public.pickup_requests;
  raise exception 'FAIL: read pickup_requests directly';
exception when insufficient_privilege then raise notice 'ok - nobody reads the requests table directly; only through the functions';
end $$;

-- A accepts; only then does A see the address. D can no longer take it.
select public.collector_pickup_action(:'pk', 'accept');
select tests.eq(((public.my_assigned_pickups() -> 0 ->> 'address') = 'Flat 12, Green Apartments, Gali 4')::int, 1, 'address revealed to the collector after acceptance');
select tests.eq(((public.my_assigned_pickups() -> 0 ->> 'household_phone') = '+919860000001')::int, 1, 'with the household phone');
select tests.eq((select count(*) from jsonb_object_keys(public.my_assigned_pickups() -> 0) k where k = 'verify_code'), 0, 'the collector never sees the code');
select tests.as_user('d7000000-0000-0000-0000-000000000003');
do $$ begin
  perform public.collector_pickup_action(current_setting('tests.pk')::uuid, 'accept');
  raise exception 'FAIL: second collector accepted';
exception when sqlstate '55000' then raise notice 'ok - a pickup can be accepted once';
end $$;
select tests.eq(jsonb_array_length(public.my_assigned_pickups()), 0, 'and the other collector sees none of its details');

select tests.as_user('d7000000-0000-0000-0000-000000000001');
select (public.my_pickups() -> 0 ->> 'verify_code') as code \gset
select tests.eq((length(:'code') = 4)::int, 1, 'household gets a 4-digit code');
select tests.eq(((public.my_pickups() -> 0 -> 'collector' ->> 'partner_id') like 'TLF-%')::int, 1, 'household sees the collector partner ID before the visit');
select tests.as_user('d7000000-0000-0000-0000-000000000005');
select tests.eq(jsonb_array_length(public.my_pickups()), 0, 'other households see nothing');

-- At the door: schedule → code → weigh. Wrong order is refused.
select tests.as_user('d7000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.collector_pickup_action(current_setting('tests.pk')::uuid, 'submit_weights', '{"items":[]}');
  raise exception 'FAIL: weighed before scheduling';
exception when sqlstate '55000' then raise notice 'ok - cannot weigh before scheduling';
end $$;
select public.collector_pickup_action(:'pk', 'schedule', jsonb_build_object('scheduled_for', now() + interval '1 day'));
do $$ begin
  perform public.collector_pickup_action(current_setting('tests.pk')::uuid, 'submit_weights', '{"items":[]}');
  raise exception 'FAIL: weighed without code';
exception when sqlstate '55000' then raise notice 'ok - the household code is needed before weighing';
end $$;
select tests.eq((public.collector_pickup_action(:'pk', 'verify_code', '{"code":"xxxx"}') = 'wrong_code')::int, 1, 'a wrong code is refused');
select public.collector_pickup_action(:'pk', 'verify_code', jsonb_build_object('code', :'code'));
select public.collector_pickup_action(:'pk', 'submit_weights', jsonb_build_object('items', jsonb_build_array(
  jsonb_build_object('id', public.my_assigned_pickups() -> 0 -> 'items' -> 0 ->> 'id', 'actual_kg', 20.5, 'rate_paise', 900),
  jsonb_build_object('id', public.my_assigned_pickups() -> 0 -> 'items' -> 1 ->> 'id', 'actual_kg', 10, 'rate_paise', 1400, 'deduction_paise', 500, 'deduction_reason', 'moisture'))));
select tests.eq((public.my_assigned_pickups() -> 0 ->> 'total_paise')::bigint, 31950, 'total = 20.5 × ₹9 + 10 × ₹14 − ₹5');
do $$ begin
  perform public.collector_pickup_action(current_setting('tests.pk')::uuid, 'record_payment', '{"mode":"cash"}');
  raise exception 'FAIL: paid before household accepted';
exception when sqlstate '55000' then raise notice 'ok - payment comes after the household accepts the weights';
end $$;

select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_pickup_action(:'pk', 'accept_weights');
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select public.collector_pickup_action(:'pk', 'record_payment', '{"mode":"upi","ref":"UPI-777"}');
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_pickup_action(:'pk', 'confirm_payment');
select tests.eq(((public.my_pickups() -> 0 ->> 'state') = 'closed')::int, 1, 'closed after the household confirms payment');
select tests.eq((public.my_pickups() -> 0 -> 'receipt' ->> 'total_paise')::bigint, 31950, 'receipt issued for the agreed total');
select tests.eq(jsonb_array_length(public.my_pickups() -> 0 -> 'events'), 8, 'every state change is recorded');
do $$ begin
  perform public.household_pickup_action(current_setting('tests.pk')::uuid, 'cancel');
  raise exception 'FAIL: cancelled a closed pickup';
exception when sqlstate '55000' then raise notice 'ok - closed pickups cannot change';
end $$;
select public.review_pickup(:'pk', 5, 'On time, fair weighing');
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select tests.eq(((public.collector_home_me() -> 'profile' ->> 'rating')::numeric = 5)::int, 1, 'collector sees its rating');
select public.report_incident(:'pk', 'other', 'Gate was locked on arrival');
select tests.as_user('d7000000-0000-0000-0000-000000000005');
do $$ begin
  perform public.report_incident(current_setting('tests.pk')::uuid, 'safety', 'not mine');
  raise exception 'FAIL: stranger reported incident';
exception when sqlstate 'P0002' then raise notice 'ok - only the two parties can report an incident';
end $$;

-- A second pickup ends in a dispute that reaches the collector's Disputes.
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.request_pickup(gen_random_uuid(), jsonb_build_object('address_id', :'addr', 'items', '[{"grade_code":"gatta","est_kg":5}]'::jsonb,
  'window_start', now() + interval '2 day', 'window_end', now() + interval '2 day 2 hours')) as pk2 \gset
reset role;
update public.pickup_requests set preferred_until = now() - interval '1 minute' where id = :'pk2';
set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select public.collector_pickup_action(:'pk2', 'accept');
select public.collector_pickup_action(:'pk2', 'schedule', jsonb_build_object('scheduled_for', now() + interval '2 day'));
reset role;
select verify_code as code2 from public.pickup_requests where id = :'pk2' \gset
set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select public.collector_pickup_action(:'pk2', 'verify_code', jsonb_build_object('code', :'code2'));
select public.collector_pickup_action(:'pk2', 'submit_weights', jsonb_build_object('items', jsonb_build_array(
  jsonb_build_object('id', (select i ->> 'id' from jsonb_array_elements(public.my_assigned_pickups()) p, jsonb_array_elements(p -> 'items') i where p ->> 'id' = :'pk2'), 'actual_kg', 3, 'rate_paise', 900))));
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_pickup_action(:'pk2', 'dispute', 'It was at least 5 kg');
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select tests.eq((select count(*) from jsonb_array_elements(public.my_disputes()) d where d ->> 'subject_type' = 'pickup' and d ->> 'counterparty_name' = 'Sharma family'), 1,
  'household dispute reaches the collector');
reset role;

update public.feature_flags set enabled = false where key = 'home';
set role authenticated;
select tests.as_user('d7000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.my_pickups();
  raise exception 'FAIL: Home still on';
exception when insufficient_privilege then raise notice 'ok - switching the flag off stops Home immediately';
end $$;
reset role;

\echo 'ALL HOME TESTS PASSED'
