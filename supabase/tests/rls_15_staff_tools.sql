-- Staff tools: only staff can use them; ID review; areas and times; the "why no slots" check; staff list.
-- Uses pincode 302001 (Jaipur) so other files' areas never cover it.
\set ON_ERROR_STOP on
update public.feature_flags set enabled = true where key = 'home';
insert into auth.users (id, phone) values
  ('e1500000-0000-0000-0000-000000000001', '+919871500001'),  -- staff
  ('e1500000-0000-0000-0000-000000000002', '+919871500002'),  -- collector
  ('e1500000-0000-0000-0000-000000000003', '+919871500003'),  -- household
  ('e1500000-0000-0000-0000-000000000004', '+919871500004');  -- second staff, added in the app

set role authenticated;
select tests.as_user('e1500000-0000-0000-0000-000000000001');
select public.ensure_user_row();
select tests.as_user('e1500000-0000-0000-0000-000000000004');
select public.ensure_user_row();
select tests.as_user('e1500000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'Jaipur Kabadi (sample)', '302001', 'Johari Bazar', array['collector']::public.business_role[], array['gatta']) as org \gset
select public.collector_home_setup('{"display_name":"Jagdish","accepts":true,"pincodes":["302001"]}');
select public.submit_verification(jsonb_build_object('id_type', 'pan', 'front_path', :'org' || '/id-proof/pan.jpg')) as v1 \gset
select set_config('tests.v1', :'v1', false);
select tests.as_user('e1500000-0000-0000-0000-000000000003');
select public.household_setup('{"display_name":"Jain family","address":"7 Hawa Mahal Rd","pincode":"302001","locality":"Johari Bazar"}');

-- Not staff yet: everything is refused.
select tests.eq(public.is_staff()::int, 0, 'an ordinary user is not staff');
do $$ begin
  perform public.admin_verifications();
  raise exception 'FAIL: non-staff read the ID queue';
exception when sqlstate '42501' then raise notice 'ok - only staff see the ID queue';
end $$;
do $$ begin
  perform public.admin_review_verification(current_setting('tests.v1')::uuid, true, null);
  raise exception 'FAIL: non-staff approved an ID';
exception when sqlstate '42501' then raise notice 'ok - only staff can approve IDs';
end $$;
do $$ begin
  perform public.admin_save_zone(null, '{"name":"x","city":"y","pincodes":["302001"]}');
  raise exception 'FAIL: non-staff created an area';
exception when sqlstate '42501' then raise notice 'ok - only staff can create areas';
end $$;
do $$ begin
  insert into public.staff_members (user_id) values (auth.uid());
  raise exception 'FAIL: made self staff';
exception when insufficient_privilege then raise notice 'ok - nobody can make themselves staff';
end $$;
select tests.eq(jsonb_array_length(public.available_slots()), 0, 'no area yet: the household sees no times');

reset role;
insert into public.staff_members (user_id, note) values ('e1500000-0000-0000-0000-000000000001', 'test');
set role authenticated;
select tests.as_user('e1500000-0000-0000-0000-000000000001');
select tests.eq(public.is_staff()::int, 1, 'a listed user is staff');

-- Why no slots: no area, collector not verified.
select tests.eq((public.admin_coverage('302001') -> 'problems' ? 'no_area')::int, 1, 'the check says the pincode is in no area');
select tests.eq((public.admin_coverage('302001') -> 'problems' ? 'none_verified')::int, 1, 'and that no collector there is verified');
select tests.eq((public.admin_coverage('302001') -> 'collectors' -> 0 ->> 'id_pending')::boolean::int, 1, 'and that one has an ID waiting');

-- ID review in the app.
select tests.eq((select count(*) from jsonb_array_elements(public.admin_verifications() -> 'pending') x where x ->> 'id' = :'v1'), 1, 'the ID waits in the queue');
select tests.eq((select (x ->> 'phone' = '+919871500002')::int from jsonb_array_elements(public.admin_verifications() -> 'pending') x where x ->> 'id' = :'v1'), 1,
  'staff see who sent it');
do $$ begin
  perform public.admin_review_verification(current_setting('tests.v1')::uuid, false, '  ');
  raise exception 'FAIL: rejected without a reason';
exception when sqlstate '22023' then raise notice 'ok - rejecting in the app needs a reason';
end $$;
select public.admin_review_verification(:'v1', true, null);
select tests.eq((select count(*) from jsonb_array_elements(public.admin_verifications() -> 'recent') x where x ->> 'id' = :'v1' and x ->> 'status' = 'approved'), 1,
  'the approval shows under recent');

-- Areas and times.
do $$ begin
  perform public.admin_save_zone(null, '{"name":"Old City","city":"Jaipur","pincodes":["302001","30200"]}');
  raise exception 'FAIL: bad pincode';
exception when sqlstate '22023' then raise notice 'ok - a bad pincode in an area is refused';
end $$;
select public.admin_save_zone(null, '{"name":"Old City (test)","city":"Jaipur","pincodes":["302001"," 302002 "]}') as z \gset
select tests.eq((public.admin_coverage('302001') -> 'problems' ? 'no_times')::int, 1, 'area without times is reported');
do $$ begin
  perform public.admin_add_slots((select id from public.service_zones where name = 'Old City (test)'), '{"weekdays":[1],"start":"12:00","end":"10:00"}');
  raise exception 'FAIL: end before start';
exception when sqlstate '22023' then raise notice 'ok - end time must be after start time';
end $$;
select tests.eq(public.admin_add_slots(:'z', '{"weekdays":[1,2,3,4,5,6,7],"start":"10:00","end":"12:00","capacity":15}'), 7, 'times added on all seven days');
select tests.eq(public.admin_add_slots(:'z', '{"weekdays":[1],"start":"10:00","end":"13:00","capacity":10}'), 1, 'saving the same start time updates it');
select tests.eq((select count(*) from public.slots where zone_id = :'z'), 7, 'no duplicate slots');
select tests.eq((select count(*) from jsonb_array_elements(public.admin_zones()) z where z ->> 'name' = 'Old City (test)'
                 and jsonb_array_length(z -> 'slots') = 7 and z -> 'pincodes' ? '302002'), 1, 'the area lists its pincodes and times');

-- Now the household sees times, and the check is clear.
select tests.eq(jsonb_array_length(public.admin_coverage('302001') -> 'problems'), 0, 'with an area, times and a verified collector, no problems');
select tests.eq(((public.admin_coverage('302001') -> 'slots' -> 0 ->> 'eligible')::int >= 1)::int, 1, 'each upcoming time shows how many collectors can take it');
select tests.as_user('e1500000-0000-0000-0000-000000000003');
select tests.eq((jsonb_array_length(public.available_slots()) > 0)::int, 1, 'the household now sees times');
select tests.as_user('e1500000-0000-0000-0000-000000000001');
reset role;
select set_config('tests.anyslot', (select id::text from public.slots where zone_id = :'z' limit 1), false);
set role authenticated;
select tests.as_user('e1500000-0000-0000-0000-000000000001');
select public.admin_set_slot_active(current_setting('tests.anyslot')::uuid, false);
select tests.eq((select count(*) from jsonb_array_elements(public.admin_zones()) z, jsonb_array_elements(z -> 'slots') s
                 where z ->> 'name' = 'Old City (test)' and not (s ->> 'active')::boolean), 1, 'a time can be switched off');

-- Staff list.
select public.admin_add_staff('98715 00004', 'ops');
select tests.eq(jsonb_array_length(public.admin_staff()), 2, 'staff can add staff by mobile number');
do $$ begin
  perform public.admin_add_staff('9000000000', null);
  raise exception 'FAIL: unknown number added';
exception when sqlstate 'P0002' then raise notice 'ok - only numbers that have signed in can be added';
end $$;
do $$ begin
  perform public.admin_remove_staff(auth.uid());
  raise exception 'FAIL: removed self';
exception when sqlstate '55000' then raise notice 'ok - staff cannot remove themselves';
end $$;
select public.admin_remove_staff('e1500000-0000-0000-0000-000000000004');
select tests.eq(jsonb_array_length(public.admin_staff()), 1, 'staff can remove other staff');
reset role;
\echo ALL STAFF TOOL TESTS PASSED
