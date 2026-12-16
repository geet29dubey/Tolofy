-- Restoring an account after signing in again: each person sees only their own business and household.
\set ON_ERROR_STOP on
insert into auth.users (id, phone) values
  ('e1600000-0000-0000-0000-000000000001', '+919871600001'),  -- business owner
  ('e1600000-0000-0000-0000-000000000002', '+919871600002'),  -- household
  ('e1600000-0000-0000-0000-000000000003', '+919871600003');  -- brand new

set role authenticated;
select tests.as_user('e1600000-0000-0000-0000-000000000001');
select public.record_consents('2026-12-v1', true, true, false);
select public.complete_onboarding(gen_random_uuid(), 'Sharma Kabadi (sample)', '226010', 'Gomti Nagar', array['collector']::public.business_role[], array['gatta']) as org \gset
select public.my_account() as a \gset
select tests.eq(((:'a'::jsonb -> 'business' ->> 'org_id') = :'org')::int, 1, 'the owner gets their business back');
select tests.eq(((:'a'::jsonb -> 'business' ->> 'name') = 'Sharma Kabadi (sample)')::int, 1, 'with its name');
select tests.eq(((:'a'::jsonb -> 'business' ->> 'pincode') || '/' || (:'a'::jsonb -> 'business' ->> 'area') = '226010/Gomti Nagar')::int, 1, 'pincode and area');
select tests.eq(((:'a'::jsonb -> 'business' -> 'roles') = '["collector"]'::jsonb)::int, 1, 'roles');
select tests.eq(((:'a'::jsonb -> 'business' -> 'grade_codes') = '["gatta"]'::jsonb)::int, 1, 'materials');
select tests.eq((:'a'::jsonb -> 'business' -> 'entitlements' ? 'collector')::int, 1, 'free modules');
select tests.eq((:'a'::jsonb -> 'consents' ->> 'privacy_notice_at' is not null)::int, 1, 'the privacy notice was accepted before');
select tests.eq(((:'a'::jsonb -> 'consents' ->> 'whatsapp_updates') = 'true')::int, 1, 'WhatsApp choice kept');
select tests.eq(((:'a'::jsonb -> 'consents' ->> 'marketing') = 'false')::int, 1, 'marketing choice kept');
select tests.eq(((:'a'::jsonb ->> 'household') = 'false')::int, 1, 'no household profile');

select tests.as_user('e1600000-0000-0000-0000-000000000002');
select tests.eq((public.my_account() -> 'business' = 'null'::jsonb)::int, 1, 'someone else never gets that business');
reset role;
update public.feature_flags set enabled = true where key = 'home';
set role authenticated;
select public.household_setup('{"display_name":"Verma family","address":"3 Park Rd","pincode":"226010","locality":"Gomti Nagar"}');
select tests.eq(((public.my_account() ->> 'household') = 'true')::int, 1, 'a household gets their home account back');

select tests.as_user('e1600000-0000-0000-0000-000000000003');
select tests.eq(((public.my_account() ->> 'household') || (public.my_account() -> 'business')::text || coalesce(public.my_account() -> 'consents' ->> 'privacy_notice_at', 'none')
  = 'falsenullnone')::int, 1, 'a new number gets nothing to restore');

reset role;
do $$ begin
  set local role anon;
  perform public.my_account();
  raise exception 'FAIL: anon called my_account';
exception when insufficient_privilege then raise notice 'ok - signed-out callers cannot use it';
end $$;
reset role;
\echo ALL MY ACCOUNT TESTS PASSED
