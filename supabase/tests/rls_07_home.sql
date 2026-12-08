-- Tolofy Home: feature flag, blocked items, booking, address reveal, code check, lifecycle, isolation.
-- Assignment scoring, reassignment and phone masking are in rls_12_assignment.sql.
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

-- Zone and slots (Tolofy staff set these up). Collectors need an approved verification.
reset role;
insert into public.service_zones (name, city, pincodes) values ('Shahdara (test)', 'Delhi', '{110092}');
insert into public.slots (zone_id, weekday, start_time, end_time, capacity)
select z.id, d, '10:00', '12:00', 20 from public.service_zones z, generate_series(1, 7) d where z.name = 'Shahdara (test)';
insert into public.verifications (org_id, kind, status)
select o.id, 'id_proof', 'approved' from public.organizations o where o.name in ('A Kabadi (sample)', 'D Kabadi (sample)', 'B Kabadi (sample)');
select ((now() at time zone 'Asia/Kolkata')::date + 1) as d1 \gset
select s.id as s1 from public.slots s join public.service_zones z on z.id = s.zone_id
where z.name = 'Shahdara (test)' and s.weekday = extract(isodow from :'d1'::date) \gset
select set_config('tests.s1', :'s1', false), set_config('tests.d1', :'d1', false);
set role authenticated;

-- Household books a slot; restricted items are refused by the server.
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.set_my_kabadiwala(:'d_pid');
do $$
declare bad text;
begin
  foreach bad in array array['e_waste', 'batteries', 'hazardous', 'biomedical'] loop
    begin
      perform public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', current_setting('tests.s1'), 'date', current_setting('tests.d1'),
        'items', jsonb_build_array(jsonb_build_object('grade_code', bad, 'est_kg', 2))));
      raise exception 'FAIL: % accepted for home pickup', bad;
    exception when sqlstate '22023' then null;
    end;
  end loop;
  raise notice 'ok - e-waste, batteries, hazardous and medical waste are refused by the server';
end $$;
do $$ begin
  perform public.request_pickup(gen_random_uuid(), '{"items":[{"grade_code":"gatta","est_kg":2}]}');
  raise exception 'FAIL: booked without a slot';
exception when sqlstate '22023' then raise notice 'ok - outside society drives, a pickup needs a slot';
end $$;
select (public.book_slot('70000000-0000-0000-0000-000000000001', jsonb_build_object('slot_id', :'s1', 'date', :'d1',
  'items', '[{"grade_code":"gatta","est_kg":20},{"grade_code":"akhbaar","est_kg":10}]'::jsonb)) ->> 'id') as pk \gset
select set_config('tests.pk', :'pk', false);
select tests.eq(((public.get_pickup(:'pk') ->> 'state') = 'assigned')::int, 1, 'booking assigns a collector straight away');
select tests.eq(((public.book_slot('70000000-0000-0000-0000-000000000001', '{}') ->> 'id') = :'pk')::int, 1, 'booking is idempotent');
select tests.eq(((public.get_pickup(:'pk') -> 'collector' ->> 'display_name') = 'Deepak')::int, 1, 'the household''s kabadiwala is preferred when both are free');
select tests.eq(((public.get_pickup(:'pk') -> 'collector' ->> 'partner_id') like 'TLF-%')::int, 1, 'household sees the collector partner ID before the visit');
select tests.eq((length(public.get_pickup(:'pk') ->> 'verify_code') = 4)::int, 1, 'household gets a 4-digit code');
select (public.get_pickup(:'pk') ->> 'verify_code') as code \gset
do $$ begin
  perform count(*) from public.pickup_requests;
  raise exception 'FAIL: read pickup_requests directly';
exception when insufficient_privilege then raise notice 'ok - nobody reads the requests table directly; only through the functions';
end $$;
select tests.as_user('d7000000-0000-0000-0000-000000000005');
select tests.eq(jsonb_array_length(public.my_pickups()), 0, 'other households see nothing');

-- D (assigned) sees the stop without the address until accepting; A sees nothing of it.
select tests.as_user('d7000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.my_assigned_pickups()), 0, 'a collector who was not assigned sees none of its details');
do $$ begin
  perform public.collector_respond(current_setting('tests.pk')::uuid, true);
  raise exception 'FAIL: another collector accepted';
exception when sqlstate 'P0002' then raise notice 'ok - only the assigned collector can accept';
end $$;
select tests.as_user('d7000000-0000-0000-0000-000000000003');
select tests.eq(((public.my_route(:'d1') -> 0 ->> 'address') is null)::int, 1, 'no exact address before accepting');
select tests.eq((select count(*) from jsonb_object_keys(public.my_route(:'d1') -> 0) k where k in ('verify_code', 'household_phone')), 0, 'the collector never sees the code or the raw phone');
select public.collector_respond(:'pk', true);
select tests.eq(((public.my_route(:'d1') -> 0 ->> 'address') = 'Flat 12, Green Apartments, Gali 4')::int, 1, 'address revealed once the collector accepts');

-- At the door: on my way → code → weigh → payment; wrong order is refused.
do $$ begin
  perform public.collector_pickup_action(current_setting('tests.pk')::uuid, 'submit_weights', '{"items":[]}');
  raise exception 'FAIL: weighed before setting off';
exception when sqlstate '55000' then raise notice 'ok - cannot weigh before "on my way" and the code';
end $$;
select public.collector_pickup_action(:'pk', 'start');
select tests.eq((public.collector_pickup_action(:'pk', 'verify_code', '{"code":"xxxx"}') = 'wrong_code')::int, 1, 'a wrong code is refused');
select public.collector_pickup_action(:'pk', 'verify_code', jsonb_build_object('code', :'code'));
select public.collector_pickup_action(:'pk', 'submit_weights', jsonb_build_object('items', jsonb_build_array(
  jsonb_build_object('id', public.my_assigned_pickups() -> 0 -> 'items' -> 0 ->> 'id', 'actual_kg', 20.5, 'rate_paise', 900),
  jsonb_build_object('id', public.my_assigned_pickups() -> 0 -> 'items' -> 1 ->> 'id', 'actual_kg', 10, 'rate_paise', 1400, 'deduction_paise', 500, 'deduction_reason', 'moisture'))));
select tests.eq((public.my_assigned_pickups() -> 0 ->> 'total_paise')::bigint, 31950, 'total = 20.5 × ₹9 + 10 × ₹14 − ₹5');

select tests.as_user('d7000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.household_pickup_action(current_setting('tests.pk')::uuid, 'confirm');
  raise exception 'FAIL: confirmed before payment';
exception when sqlstate '55000' then raise notice 'ok - the household confirms after the collector records the payment';
end $$;
select tests.as_user('d7000000-0000-0000-0000-000000000003');
select public.collector_pickup_action(:'pk', 'record_payment', '{"mode":"upi","ref":"UPI-777"}');
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_pickup_action(:'pk', 'confirm');
select tests.eq(((public.get_pickup(:'pk') ->> 'state') = 'completed')::int, 1, 'completed after the household confirms');
select tests.eq((public.get_pickup(:'pk') -> 'receipt' ->> 'total_paise')::bigint, 31950, 'receipt issued for the agreed total');
select tests.eq(jsonb_array_length(public.get_pickup(:'pk') -> 'events'), 7, 'every step is recorded');
do $$ begin
  perform public.household_pickup_action(current_setting('tests.pk')::uuid, 'cancel');
  raise exception 'FAIL: cancelled a completed pickup';
exception when sqlstate '55000' then raise notice 'ok - completed pickups cannot change';
end $$;
select public.review_pickup(:'pk', 5, 'On time, fair weighing');
select tests.as_user('d7000000-0000-0000-0000-000000000003');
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
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s1', 'date', :'d1', 'items', '[{"grade_code":"gatta","est_kg":5}]'::jsonb)) ->> 'id') as pk2 \gset
select (public.get_pickup(:'pk2') ->> 'verify_code') as code2 \gset
select tests.as_user('d7000000-0000-0000-0000-000000000003');
select public.collector_respond(:'pk2', true);
select public.collector_pickup_action(:'pk2', 'start');
select public.collector_pickup_action(:'pk2', 'verify_code', jsonb_build_object('code', :'code2'));
select public.collector_pickup_action(:'pk2', 'submit_weights', jsonb_build_object('items', jsonb_build_array(
  jsonb_build_object('id', (select i ->> 'id' from jsonb_array_elements(public.my_assigned_pickups()) p, jsonb_array_elements(p -> 'items') i where p ->> 'id' = :'pk2'), 'actual_kg', 3, 'rate_paise', 900))));
select tests.as_user('d7000000-0000-0000-0000-000000000001');
select public.household_pickup_action(:'pk2', 'dispute', 'It was at least 5 kg');
select tests.as_user('d7000000-0000-0000-0000-000000000003');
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
