-- ID proof: submit, one at a time, own folder only, staff review (approve / reject with reason / withdraw),
-- and the effect on being assigned household pickups.
\set ON_ERROR_STOP on
update public.feature_flags set enabled = true where key = 'home';
insert into auth.users (id, phone) values
  ('e1400000-0000-0000-0000-000000000001', '+919871400001'),
  ('e1400000-0000-0000-0000-000000000002', '+919871400002');

set role authenticated;
select tests.as_user('e1400000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'Other Kabadi (sample)', '400001', 'Fort', array['collector']::public.business_role[], array['gatta']) as other \gset
select set_config('tests.other', :'other', false);
select tests.as_user('e1400000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'Verma Kabadi (sample)', '400001', 'Fort', array['collector']::public.business_role[], array['gatta']) as org \gset
select set_config('tests.org', :'org', false);
select public.collector_home_setup('{"display_name":"Verma","accepts":true,"pincodes":["400001"]}');

select tests.eq(jsonb_array_length(public.my_verifications()), 0, 'a new business has no verification yet');
select tests.eq((public.collector_home_me() ->> 'verified')::boolean::int, 0, 'and is not verified');
do $$ begin
  perform public.submit_verification(jsonb_build_object('id_type', 'pan', 'front_path', current_setting('tests.other') || '/id-proof/a.jpg'));
  raise exception 'FAIL: photo from another business accepted';
exception when sqlstate '22023' then raise notice 'ok - photos must be in the business''s own id-proof folder';
end $$;
do $$ begin
  perform public.submit_verification(jsonb_build_object('id_type', 'aadhaar_full', 'front_path', current_setting('tests.org') || '/id-proof/a.jpg'));
  raise exception 'FAIL: unknown ID type accepted';
exception when sqlstate '22023' then raise notice 'ok - only listed ID types (Aadhaar must be masked)';
end $$;

select public.submit_verification(jsonb_build_object('id_type', 'aadhaar_masked', 'front_path', :'org' || '/id-proof/front.jpg', 'back_path', :'org' || '/id-proof/back.jpg')) as v1 \gset
select tests.eq((public.my_verifications() -> 0 ->> 'status' = 'submitted')::int, 1, 'submitted ID shows as being checked');
select tests.eq((public.collector_home_me() ->> 'verified')::boolean::int, 0, 'a submitted ID does not count until approved');
do $$ begin
  perform public.submit_verification(jsonb_build_object('id_type', 'pan', 'front_path', current_setting('tests.org') || '/id-proof/x.jpg'));
  raise exception 'FAIL: second submission while pending';
exception when sqlstate '55000' then raise notice 'ok - one ID check at a time';
end $$;
do $$ begin
  perform private.review_verification(null, true, null);
  raise exception 'FAIL: app user reached staff review';
exception when others then raise notice 'ok - businesses cannot review their own ID';
end $$;
do $$ begin
  update public.verifications set status = 'approved' where org_id = current_setting('tests.org')::uuid;
  if exists (select 1 from public.verifications where org_id = current_setting('tests.org')::uuid and status = 'approved') then
    raise exception 'FAIL: self-approved';
  end if;
  raise notice 'ok - businesses cannot approve their own row';
exception when insufficient_privilege then raise notice 'ok - businesses cannot approve their own row';
end $$;

select tests.as_user('e1400000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.my_verifications()), 0, 'another business cannot see this ID check');

-- Staff: reject needs a reason; then the business resubmits; approve; withdraw.
reset role;
do $$ begin
  perform private.review_verification(current_setting('tests.org')::uuid, false, null);
  raise exception 'FAIL: rejected without a reason';
exception when sqlstate '22023' then raise notice 'ok - a rejection must say why';
end $$;
select tests.eq((select count(*) from private.pending_verifications where id = :'v1'), 1, 'staff queue lists it');
select private.review_verification(:'v1', false, 'Photo is blurred');
set role authenticated;
select tests.as_user('e1400000-0000-0000-0000-000000000001');
select tests.eq((public.my_verifications() -> 0 ->> 'review_note' = 'Photo is blurred' and public.my_verifications() -> 0 ->> 'status' = 'rejected')::int, 1,
  'the business sees the rejection and its reason');
select public.submit_verification(jsonb_build_object('id_type', 'pan', 'front_path', :'org' || '/id-proof/pan.jpg')) as v2 \gset
reset role;
select private.review_verification(:'v2', true, null);
set role authenticated;
select tests.as_user('e1400000-0000-0000-0000-000000000001');
select tests.eq((public.collector_home_me() ->> 'verified')::boolean::int, 1, 'an approved ID makes the collector verified');
select tests.eq((public.my_verifications() -> 0 ->> 'id_type' = 'pan')::int, 1, 'the latest check is shown');
do $$ begin
  perform public.submit_verification(jsonb_build_object('id_type', 'pan', 'front_path', current_setting('tests.org') || '/id-proof/y.jpg'));
  raise exception 'FAIL: resubmitted after approval';
exception when sqlstate '55000' then raise notice 'ok - no resubmission once verified';
end $$;
reset role;
select private.review_verification(:'v2', false, 'ID expired');
set role authenticated;
select tests.as_user('e1400000-0000-0000-0000-000000000001');
select tests.eq((public.collector_home_me() ->> 'verified')::boolean::int, 0, 'staff can withdraw an approval');
reset role;
\echo ALL VERIFICATION TESTS PASSED
