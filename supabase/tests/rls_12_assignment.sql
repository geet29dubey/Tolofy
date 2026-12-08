-- Assignment: eligibility, capacity, scoring (route fit, reliability, fairness, preference, tie-breaks),
-- statuses, reassignment on no-show / decline / "different collector", waitlist, phone masking, invites, audit.
-- Uses pincode 560001 so earlier test files' collectors never qualify.
\set ON_ERROR_STOP on
create or replace function tests.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
grant execute on function tests.as_user(uuid) to authenticated, anon;
update public.feature_flags set enabled = true where key = 'home';

insert into auth.users (id, phone) values
  ('e1200000-0000-0000-0000-000000000001', '+919870000001'),  -- H1 household, MG Road
  ('e1200000-0000-0000-0000-000000000002', '+919870000002'),  -- H2 household, ~150 m from H1
  ('e1200000-0000-0000-0000-000000000003', '+919870000003'),  -- H3 household, ~6 km away, same pincode
  ('e1200000-0000-0000-0000-000000000004', '+919870000004'),  -- H4 household, joins by invite
  ('e1200000-0000-0000-0000-000000000011', '+919870000011'),  -- collector P (verified, pincode)
  ('e1200000-0000-0000-0000-000000000012', '+919870000012'),  -- collector Q (verified, zone)
  ('e1200000-0000-0000-0000-000000000013', '+919870000013'),  -- collector U (not verified)
  ('e1200000-0000-0000-0000-000000000014', '+919870000014'),  -- collector N (verified, not taking pickups)
  ('e1200000-0000-0000-0000-000000000015', '+919870000015'),  -- collector O (verified, other pincode)
  ('e1200000-0000-0000-0000-000000000016', '+919870000016');  -- collector R (verified, added later)

reset role;
insert into public.service_zones (name, city, pincodes) values ('MG Road (test)', 'Bengaluru', '{560001}');
insert into public.slots (zone_id, weekday, start_time, end_time, capacity)
select z.id, d, t.s, t.e, t.c from public.service_zones z, generate_series(1, 7) d,
  (values ('10:00'::time, '12:00'::time, 3), ('14:00'::time, '16:00'::time, 20)) t(s, e, c) where z.name = 'MG Road (test)';
select ((now() at time zone 'Asia/Kolkata')::date + 1) as d1 \gset
select s.id as s1 from public.slots s join public.service_zones z on z.id = s.zone_id
 where z.name = 'MG Road (test)' and s.weekday = extract(isodow from :'d1'::date) and s.start_time = '10:00' \gset
select s.id as s2 from public.slots s join public.service_zones z on z.id = s.zone_id
 where z.name = 'MG Road (test)' and s.weekday = extract(isodow from :'d1'::date) and s.start_time = '14:00' \gset
update public.assignment_settings set value = 2 where key = 'max_stops_per_slot';
update public.assignment_settings set value = 2 where key = 'fairness_new_pickups';

set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select public.household_setup('{"display_name":"Rao family","address":"12 Brigade Rd","pincode":"560001","locality":"MG Road","lat":12.9716,"lng":77.5946,"materials":["paper","plastic"]}');
select tests.eq(((public.household_me() -> 'addresses' -> 0 -> 'pin' ->> 'lat')::numeric = 12.972)::int, 1, 'the address pin is stored rounded to about 100 m');
select tests.eq(jsonb_array_length(public.household_me() -> 'materials'), 2, 'household keeps a rough list of materials');
do $$ begin
  perform public.household_setup('{"display_name":"x","materials":["e_waste"]}');
  raise exception 'FAIL: e-waste listed';
exception when sqlstate '22023' then raise notice 'ok - restricted materials cannot be listed';
end $$;
do $$ begin
  perform public.household_setup('{"display_name":"x","address":"y","pincode":"560001","lat":51.5,"lng":0.1}');
  raise exception 'FAIL: pin outside India';
exception when sqlstate '22023' then raise notice 'ok - a pin outside India is refused';
end $$;
select tests.as_user('e1200000-0000-0000-0000-000000000002');
select public.household_setup('{"display_name":"Iyer family","address":"3 Church St","pincode":"560001","locality":"MG Road","lat":12.9728,"lng":77.5950}');
select tests.as_user('e1200000-0000-0000-0000-000000000003');
select public.household_setup('{"display_name":"Shetty family","address":"8 Old Airport Rd","pincode":"560001","locality":"Domlur","lat":12.9600,"lng":77.6450}');

-- No collectors yet → no slots.
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq(jsonb_array_length(public.available_slots()), 0, 'no slots without a verified collector with room');

-- Collectors.
select tests.as_user('e1200000-0000-0000-0000-000000000011');
select public.complete_onboarding(gen_random_uuid(), 'P Kabadi (sample)', '560001', 'MG Road', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_p \gset
select public.collector_home_setup('{"display_name":"Prakash","accepts":true,"pincodes":["560001"]}');
select tests.as_user('e1200000-0000-0000-0000-000000000012');
select public.complete_onboarding(gen_random_uuid(), 'Q Kabadi (sample)', '560001', 'MG Road', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_q \gset
select public.collector_home_setup(jsonb_build_object('display_name', 'Qadir', 'accepts', true, 'pincodes', '[]'::jsonb,
  'zone_ids', (select jsonb_agg(z ->> 'id') from jsonb_array_elements(public.list_service_zones()) z where z ->> 'name' = 'MG Road (test)')));
select tests.eq(jsonb_array_length(public.collector_home_me() -> 'zones'), 1, 'a collector can serve a whole zone');
select tests.as_user('e1200000-0000-0000-0000-000000000013');
select public.complete_onboarding(gen_random_uuid(), 'U Kabadi (sample)', '560001', 'MG Road', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_u \gset
select public.collector_home_setup('{"display_name":"Umesh","accepts":true,"pincodes":["560001"]}');
select tests.as_user('e1200000-0000-0000-0000-000000000014');
select public.complete_onboarding(gen_random_uuid(), 'N Kabadi (sample)', '560001', 'MG Road', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_n \gset
select public.collector_home_setup('{"display_name":"Naveen","accepts":false,"pincodes":["560001"]}');
select tests.as_user('e1200000-0000-0000-0000-000000000015');
select public.complete_onboarding(gen_random_uuid(), 'O Kabadi (sample)', '560002', 'Other', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_o \gset
select public.collector_home_setup('{"display_name":"Om","accepts":true,"pincodes":["560002"]}');
reset role;
insert into public.verifications (org_id, kind, status) values (:'org_p', 'id_proof', 'approved'), (:'org_q', 'id_proof', 'approved'),
  (:'org_u', 'id_proof', 'submitted'), (:'org_n', 'id_proof', 'approved'), (:'org_o', 'id_proof', 'approved');
-- X = the collector that wins a tie on org id; Y = the other.
select least(:'org_p'::uuid, :'org_q'::uuid) as x, greatest(:'org_p'::uuid, :'org_q'::uuid) as y \gset
select case when :'x' = :'org_p' then 'e1200000-0000-0000-0000-000000000011' else 'e1200000-0000-0000-0000-000000000012' end as ux,
       case when :'y' = :'org_p' then 'e1200000-0000-0000-0000-000000000011' else 'e1200000-0000-0000-0000-000000000012' end as uy \gset
select set_config('tests.s1', :'s1', false), set_config('tests.d1', :'d1', false), set_config('tests.y', :'y', false);
set role authenticated;

select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq((select count(*) from jsonb_array_elements(public.available_slots()) s where s ->> 'slot_id' in (:'s1', :'s2') and s ->> 'date' = :'d1'), 2,
  'slots appear once a verified collector with room serves the zone');
select tests.eq((select count(*) from jsonb_object_keys(public.available_slots() -> 0) k where k like '%collector%' or k like '%org%'), 0,
  'households see slots, never a list of collectors');

-- ── Eligibility and tie-break on org id ──────────────────────────────────────
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s1', 'date', :'d1', 'items', '[{"grade_code":"gatta","est_kg":8}]'::jsonb)) ->> 'id') as p1 \gset
select set_config('tests.p1', :'p1', false);
reset role;
select tests.eq((select count(*) from private.assignment_candidates(:'p1', :'s1', :'d1')), 2, 'only active, verified collectors serving the pincode or zone qualify');
select tests.eq((select count(*) from private.assignment_candidates(:'p1', :'s1', :'d1') where org_id in (:'org_u', :'org_n', :'org_o')), 0,
  'unverified, not-taking-pickups and other-area collectors are left out');
select tests.eq((select (assigned_org_id = :'x')::int from public.pickup_requests where id = :'p1'), 1, 'equal scores and history: the lower org id wins');
select tests.eq((select jsonb_array_length(candidates) from public.assignment_log where request_id = :'p1'), 2, 'the audit log keeps every candidate''s scores');
select tests.eq((select (weights ->> 'weight_route')::numeric from public.assignment_log where request_id = :'p1'), 0.40, 'and the weights used');

-- ── Route fit: a stop next to X's existing stop goes to X ───────────────────
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000002');
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s1', 'date', :'d1', 'items', '[{"grade_code":"akhbaar","est_kg":5}]'::jsonb)) ->> 'id') as p2 \gset
reset role;
select tests.eq((select (assigned_org_id = :'x')::int from public.pickup_requests where id = :'p2'), 1, 'route fit: the nearby stop goes to the collector already there');
select tests.eq((select ((scores ->> 'route_fit')::numeric > 0.9)::int from public.assignment_log where request_id = :'p2'), 1, 'route fit is high for a stop ~150 m away');

-- ── Capacity: X is full (max 2 stops per slot), so the next one goes to Y; then the slot is full ──
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000003');
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s1', 'date', :'d1', 'items', '[{"grade_code":"gatta","est_kg":3}]'::jsonb)) ->> 'id') as p3 \gset
reset role;
select tests.eq((select (assigned_org_id = :'y')::int from public.pickup_requests where id = :'p3'), 1, 'a collector at max stops is skipped');
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
do $$ begin
  perform public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', current_setting('tests.s1'), 'date', current_setting('tests.d1'), 'items', '[{"grade_code":"gatta","est_kg":3}]'::jsonb));
  raise exception 'FAIL: booked a full slot';
exception when sqlstate '55000' then raise notice 'ok - a full slot cannot be booked';
end $$;
select tests.eq((select count(*) from jsonb_array_elements(public.available_slots()) s where s ->> 'slot_id' = :'s1' and s ->> 'date' = :'d1'), 0, 'and is no longer offered');

-- ── Fairness, preference, tie-breaks (scored on a request in the afternoon slot) ──
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s2', 'date', :'d1', 'items', '[{"grade_code":"gatta","est_kg":4}]'::jsonb)) ->> 'id') as p4 \gset
reset role;
select tests.eq((select fairness from private.assignment_candidates(:'p4', :'s2', :'d1') where org_id = :'x'), 1, 'a collector with no completed pickups gets the full fairness boost');
-- Two completed pickups with X for H1 (history fixtures).
insert into public.pickup_requests (household_id, address_id, pincode, locality, window_start, window_end, state, assigned_org_id)
select h.id, a.id, '560001', 'MG Road', now() - interval '10 days', now() - interval '10 days' + interval '2 hours', 'completed', :'x'
from public.household_profiles h join public.household_addresses a on a.household_id = h.id, generate_series(1, 2)
where h.user_id = 'e1200000-0000-0000-0000-000000000001';
select tests.eq((select fairness from private.assignment_candidates(:'p4', :'s2', :'d1') where org_id = :'x'), 0, 'no boost once a collector has the threshold of completed pickups');
select tests.eq((select (org_id = :'y')::int from private.assignment_candidates(:'p4', :'s2', :'d1') limit 1), 1, 'fairness: the newer collector ranks first');

set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
do $$ begin
  perform public.set_keep_collector(current_setting('tests.y')::uuid, true);
  raise exception 'FAIL: kept without history';
exception when sqlstate '55000' then raise notice 'ok - "keep" is refused without 2 completed pickups with that collector';
end $$;
select public.set_keep_collector(:'x', true);
select tests.eq(((public.household_me() -> 'kept_collector' ->> 'org_id') = :'x')::int, 1, 'household keeps X after 2 completed pickups');
reset role;
select tests.eq((select preference from private.assignment_candidates(:'p4', :'s2', :'d1') where org_id = :'x'), 1, 'preference bonus for the kept collector');
update public.assignment_settings set value = 0.2 where key = 'weight_preference';
select tests.eq((select (org_id = :'x')::int from private.assignment_candidates(:'p4', :'s2', :'d1') limit 1), 1, 'preference: the kept collector ranks first when it outweighs fairness');
update public.assignment_settings set value = 0.6 where key = 'preference_min_route_fit';
select tests.eq((select preference from private.assignment_candidates(:'p4', :'s2', :'d1') where org_id = :'x'), 0, 'preference is honoured only when the route allows');
update public.assignment_settings set value = 0.4 where key = 'preference_min_route_fit';
update public.assignment_settings set value = 0.15 where key = 'weight_preference';

-- Tie-breaks independent of org id: equal scores → least recently assigned first.
update public.assignment_settings set value = 0 where key in ('weight_fairness', 'weight_preference');
update public.assignment_log set created_at = now() - interval '2 hours' where org_id = :'y';
select tests.eq((select (org_id = :'y')::int from private.assignment_candidates(:'p4', :'s2', :'d1') limit 1), 1, 'tie: least recently assigned first (Y)');
update public.assignment_log set created_at = now() - interval '3 hours' where org_id = :'x';
select tests.eq((select (org_id = :'x')::int from private.assignment_candidates(:'p4', :'s2', :'d1') limit 1), 1, 'tie: least recently assigned first (X)');
update public.assignment_settings set value = 0.15 where key in ('weight_fairness', 'weight_preference');
update public.assignment_settings set value = 2 where key = 'fairness_new_pickups';

-- Reliability: a no-show in the last 30 days lowers it.
insert into public.collector_flags (org_id, request_id, kind) values (:'y', :'p3', 'no_show');
select tests.eq((select (reliability < 1)::int from private.assignment_candidates(:'p4', :'s2', :'d1') where org_id = :'y'), 1, 'reliability drops after a no-show');
delete from public.collector_flags where org_id = :'y';

-- ── Phone stays masked until confirmed and close to the window ───────────────
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq((position('9870000011' in public.get_pickup(:'p1')::text) + position('9870000012' in public.get_pickup(:'p1')::text)), 0,
  'pickup data never contains the collector''s number');
select tests.eq(((public.get_pickup(:'p1') -> 'collector' ->> 'phone_masked') like '+91 ••••• •••__')::int, 1, 'household sees a masked number');
do $$ begin
  perform public.pickup_collector_phone(current_setting('tests.p1')::uuid);
  raise exception 'FAIL: phone before confirmation';
exception when insufficient_privilege then raise notice 'ok - no number while the pickup is only assigned';
end $$;
select tests.as_user(:'ux');
select public.collector_respond(:'p1', true);
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq(((public.get_pickup(:'p1') ->> 'phone_available')::boolean)::int, 0, 'confirmed for tomorrow: still masked');
reset role;
update public.pickup_requests set window_start = now() - interval '5 minutes', window_end = now() + interval '2 hours' where id = :'p1';
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq((public.pickup_collector_phone(:'p1') like '+9198700000%')::int, 1, 'confirmed and within the window: the number shows');
select tests.as_user(:'ux');
select tests.eq((public.stop_household_phone(:'p1') = '+919870000001')::int, 1, 'and the collector can call the household');
select tests.as_user(:'uy');
do $$ begin
  perform public.stop_household_phone(current_setting('tests.p1')::uuid);
  raise exception 'FAIL: other collector got phone';
exception when sqlstate 'P0002' then raise notice 'ok - another collector cannot get the household''s number';
end $$;

-- ── Isolation ────────────────────────────────────────────────────────────────
select tests.as_user('e1200000-0000-0000-0000-000000000002');
do $$ begin
  perform public.get_pickup(current_setting('tests.p1')::uuid);
  raise exception 'FAIL: read another household''s pickup';
exception when sqlstate 'P0002' then raise notice 'ok - a household cannot read another household''s pickup';
end $$;
do $$ begin
  perform public.pickup_collector_phone(current_setting('tests.p1')::uuid);
  raise exception 'FAIL: phone of another household''s collector';
exception when sqlstate 'P0002' then raise notice 'ok - or its collector''s number';
end $$;
select tests.eq((select count(*) from public.users where phone like '+9198700000%' and id <> auth.uid()), 0, 'nobody reads other people''s phone numbers from users');
do $$ begin
  perform count(*) from public.assignment_log;
  raise exception 'FAIL: read the audit log';
exception when insufficient_privilege then raise notice 'ok - the assignment audit log is for Tolofy staff only';
end $$;
do $$ begin
  perform count(*) from public.reassignment_requests;
  raise exception 'FAIL: read reassignment requests';
exception when insufficient_privilege then raise notice 'ok - reassignment requests are not readable directly';
end $$;
select tests.as_user(:'uy');
select tests.eq(jsonb_array_length(public.my_route(:'d1')), 1, 'a collector''s route has only its own stops');

-- ── Status rules ─────────────────────────────────────────────────────────────
select tests.as_user('e1200000-0000-0000-0000-000000000001');
do $$ begin
  perform public.household_pickup_action(current_setting('tests.p1')::uuid, 'confirm');
  raise exception 'FAIL: confirmed -> completed';
exception when sqlstate '55000' then raise notice 'ok - invalid status changes are refused';
end $$;
reset role;
select tests.eq((select count(*) from public.pickup_transitions), 19, 'one table holds every allowed status change');
do $$ begin
  perform private.pickup_move(current_setting('tests.p1')::uuid, 'completed', 'system');
  raise exception 'FAIL: skipped to completed';
exception when sqlstate '55000' then raise notice 'ok - even internal code cannot skip steps';
end $$;

-- ── No-show → flagged and reassigned (same slot while there is time) ──────────
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000016');
select public.complete_onboarding(gen_random_uuid(), 'R Kabadi (sample)', '560001', 'MG Road', array['collector']::public.business_role[], array['gatta','akhbaar','pet_clear']) as org_r \gset
select public.collector_home_setup('{"display_name":"Ravi","accepts":true,"pincodes":["560001"]}');
reset role;
insert into public.verifications (org_id, kind, status) values (:'org_r', 'id_proof', 'approved');
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select public.mark_no_show(:'p1', 'Nobody came');
reset role;
select tests.eq((select count(*) from public.collector_flags where org_id = :'x' and request_id = :'p1' and kind = 'no_show'), 1, 'no-show flags the collector');
select tests.eq((select (state = 'assigned' and assigned_org_id not in (:'x'))::int from public.pickup_requests where id = :'p1'), 1, 'no-show: reassigned to another collector');
select tests.eq((select count(*) from public.assignment_log where request_id = :'p1' and action = 'reassigned' and reason = 'no_show'), 1, 'reassignment logged with its reason');
select tests.eq((select count(*) from public.notifications n join public.users u on u.id = n.user_id where u.phone = '+919870000001'
                 and n.kind in ('pickup_no_show', 'pickup_reassigned') and n.params ->> 'pickup_id' = :'p1'), 2, 'household told about the no-show and the new collector');
select tests.eq((select count(*) from public.pickup_events where request_id = :'p1' and to_state = 'no_show'), 1, 'the no-show is in the pickup history');
select assigned_org_id as second_org from public.pickup_requests where id = :'p1' \gset

-- ── "Request a different collector" → someone else, and that collector is avoided ──
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
do $$ begin
  perform public.request_different_collector(current_setting('tests.p1')::uuid, 'nope');
  raise exception 'FAIL: bad reason';
exception when sqlstate '22023' then raise notice 'ok - a reason is required';
end $$;
select public.request_different_collector(:'p1', 'language', 'Prefer Kannada');
reset role;
select tests.eq((select (assigned_org_id is null or assigned_org_id not in (:'x', :'second_org'))::int from public.pickup_requests where id = :'p1'), 1,
  'different collector: never one already taken off this pickup');
select tests.eq((select count(*) from public.household_collector_prefs p join public.household_profiles h on h.id = p.household_id
                 where h.user_id = 'e1200000-0000-0000-0000-000000000001' and p.org_id = :'second_org' and p.avoid_until > now()), 1,
  'and that collector is not assigned to this household for a while');
select tests.eq((select count(*) from public.reassignment_requests where request_id = :'p1' and reason = 'language'), 1, 'the request is recorded');

-- ── Decline → nobody left → waitlist → a new collector joins → placed by the sweep ──
select assigned_org_id as third_org from public.pickup_requests where id = :'p1' \gset
select case when :'third_org' = :'org_p' then 'e1200000-0000-0000-0000-000000000011' when :'third_org' = :'org_q' then 'e1200000-0000-0000-0000-000000000012'
            else 'e1200000-0000-0000-0000-000000000016' end as u3 \gset
set role authenticated;
select tests.as_user(:'u3');
select public.collector_respond(:'p1', false, 'Too far today');
reset role;
select tests.eq((select count(*) from public.collector_flags where org_id = :'third_org' and kind = 'decline'), 1, 'a decline is flagged');
select tests.eq((select (state = 'requested' and waitlisted_at is not null)::int from public.pickup_requests where id = :'p1'), 1, 'nobody left: the request waits on the waitlist');
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000001');
select tests.eq(((public.get_pickup(:'p1') ->> 'waitlisted')::boolean)::int, 1, 'the household sees it is on the waitlist');
reset role;
update public.verifications set status = 'approved' where org_id = :'org_u';
update public.pickup_requests set window_start = (select w_start from private.slot_occurrence(:'s2', :'d1', '560001')),
  window_end = (select w_end from private.slot_occurrence(:'s2', :'d1', '560001')), slot_id = :'s2', slot_date = :'d1' where id = :'p1';
select private.run_assignment_sweep();
select tests.eq((select (state = 'assigned' and assigned_org_id = :'org_u')::int from public.pickup_requests where id = :'p1'), 1,
  'waitlist: placed automatically when a qualifying collector appears');

-- ── Sweep: reminder, not accepted in time, automatic no-show ─────────────────
update public.pickup_requests set window_start = now() + interval '1 hour', window_end = now() + interval '3 hours' where id = :'p3';
select private.run_assignment_sweep();
select tests.eq((select count(*) from public.notifications n join public.users u on u.id = n.user_id where u.phone = '+919870000003' and n.kind = 'pickup_reminder'), 1,
  'reminder with the arrival window before the visit');
update public.pickup_requests set window_start = now() + interval '30 minutes', window_end = now() + interval '150 minutes', assigned_at = now() - interval '1 hour' where id = :'p3';
select private.run_assignment_sweep();
select tests.eq((select count(*) from public.collector_flags where request_id = :'p3' and kind = 'not_confirmed'), 1, 'a collector who never accepted is replaced and flagged');
update public.pickup_requests set state = 'confirmed', window_start = now() - interval '4 hours', window_end = now() - interval '2 hours' where id = :'p2';
select private.run_assignment_sweep();
select tests.eq((select count(*) from public.collector_flags where request_id = :'p2' and kind = 'no_show'), 1, 'confirmed but never set off: marked as a no-show automatically');
select tests.eq((select (state in ('assigned', 'requested'))::int from public.pickup_requests where id = :'p2'), 1, 'and sent for reassignment');

-- ── Invite link → household linked as preferred ──────────────────────────────
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000011');
select (public.create_invite() ->> 'token') as tok \gset
select set_config('tests.tok', :'tok', false);
reset role;
set role anon;
select tests.eq(((public.invite_preview(:'tok') ->> 'display_name') = 'Prakash')::int, 1, 'the join screen shows who invited you');
reset role;
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000004');
select public.household_setup('{"display_name":"Das family","address":"5 Residency Rd","pincode":"560001","locality":"MG Road","lat":12.9700,"lng":77.6000}');
select public.redeem_invite(:'tok');
select tests.eq(((public.household_me() -> 'my_kabadiwala' ->> 'org_id') = :'org_p')::int, 1, 'invite links the household to that collector as preferred');
select (public.book_slot(gen_random_uuid(), jsonb_build_object('slot_id', :'s2', 'date', :'d1', 'items', '[{"grade_code":"gatta","est_kg":4}]'::jsonb)) ->> 'id') as p5 \gset
reset role;
select tests.eq((select preference from private.assignment_candidates(:'p5', :'s2', :'d1') where org_id = :'org_p'), 1, 'the inviting collector gets the preference bonus (capacity still applies)');
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000002');
do $$ begin
  perform public.redeem_invite(current_setting('tests.tok'));
  raise exception 'FAIL: reused invite';
exception when sqlstate '55000' then raise notice 'ok - an invite link works once';
end $$;
reset role;
update public.collector_invites set expires_at = now() - interval '1 minute' where token = :'tok';
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000004');
do $$ begin
  perform public.redeem_invite(current_setting('tests.tok'));
  raise exception 'FAIL: expired invite';
exception when sqlstate 'P0002' then raise notice 'ok - expired invite links are refused';
end $$;
reset role;

-- Waitlisted with a slot that has passed: told when another slot opens, and can move to it.
update public.pickup_requests set state = 'requested', assigned_org_id = null, waitlisted_at = now(),
  window_start = now() - interval '1 day', window_end = now() - interval '22 hours' where id = :'p5';
select private.run_assignment_sweep();
select tests.eq((select count(*) from public.notifications n join public.users u on u.id = n.user_id
                 where u.phone = '+919870000004' and n.kind = 'waitlist_slot_open' and n.params ->> 'pickup_id' = :'p5'), 1, 'waitlist: household told when a slot opens');
select (n.params ->> 'slot_id') as open_slot, (n.params ->> 'slot_date') as open_date from public.notifications n join public.users u on u.id = n.user_id
 where u.phone = '+919870000004' and n.kind = 'waitlist_slot_open' \gset
set role authenticated;
select tests.as_user('e1200000-0000-0000-0000-000000000004');
select tests.eq(((public.move_to_slot(:'p5', :'open_slot', :'open_date') ->> 'state') = 'assigned')::int, 1, 'and moving to it assigns a collector');
reset role;

update public.assignment_settings set value = 6 where key = 'max_stops_per_slot';
update public.assignment_settings set value = 20 where key = 'fairness_new_pickups';
\echo 'ALL ASSIGNMENT TESTS PASSED'
