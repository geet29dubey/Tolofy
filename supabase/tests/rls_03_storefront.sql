-- Storefront: opt-in fields, publish/unpublish, roles, isolation.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('f0000000-0000-0000-0000-00000000000f', '+919800000006'),
  ('f1000000-0000-0000-0000-00000000000f', '+919800000007');

set role authenticated;
select set_config('request.jwt.claim.sub', 'f0000000-0000-0000-0000-00000000000f', false);
select public.complete_onboarding(gen_random_uuid(), 'Gupta Kabadi (sample)', '302001', 'Jaipur', array['collector']::public.business_role[], array['gatta']);
select public.upsert_storefront('20000000-0000-0000-0000-000000000001', '{
  "slug":"gupta-kabadi-ab12","published":true,"display_name":"Gupta Kabadi","show_materials":true,
  "grade_codes":["gatta","akhbaar","e_waste"],"zones":["Malviya Nagar","Bapu Nagar"],"pickup_days":[1,4],
  "show_rates":false,"rates":{"gatta":900},"show_phone":false,"phone":"+919800000006"}');
reset role;

set role anon;
select tests.eq((select jsonb_array_length(public.get_public_storefront('gupta-kabadi-ab12') -> 'materials')), 2,
  'restricted materials are dropped from the storefront');
select tests.eq((select count(*) from jsonb_object_keys(public.get_public_storefront('gupta-kabadi-ab12') -> 'rates')), 0,
  'rates stay private unless opted in');
select tests.eq((select count(*) from (select public.get_public_storefront('gupta-kabadi-ab12') ->> 'phone' as ph) x where ph is not null), 0,
  'phone stays private unless opted in');
select tests.eq((select count(*) from jsonb_object_keys(public.get_public_storefront('GUPTA-KABADI-AB12'))), 10, 'slug is case-insensitive');
do $$ begin
  perform count(*) from public.storefronts;
  raise exception 'FAIL: anon listed storefronts';
exception when insufficient_privilege then raise notice 'ok - anon cannot list storefronts';
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', 'f0000000-0000-0000-0000-00000000000f', false);
select public.upsert_storefront('20000000-0000-0000-0000-000000000002', '{
  "slug":"gupta-kabadi-ab12","published":true,"display_name":"Gupta Kabadi","show_materials":true,
  "grade_codes":["gatta"],"zones":[],"pickup_days":[],"show_rates":true,"rates":{"gatta":900,"copper":52000},
  "show_phone":true,"phone":"+919800000006"}');
reset role;
set role anon;
select tests.eq((public.get_public_storefront('gupta-kabadi-ab12') -> 'rates' ->> 'gatta')::int, 900, 'opted-in rate is public');
select tests.eq((select count(*) from jsonb_object_keys(public.get_public_storefront('gupta-kabadi-ab12') -> 'rates')), 1,
  'only rates for listed grades are published');
select tests.eq((select count(*) from (select public.get_public_storefront('gupta-kabadi-ab12') ->> 'phone' as ph) x where ph = '+919800000006'), 1,
  'opted-in phone is shown');
reset role;

-- Unpublish: the public page disappears and rates are withdrawn.
set role authenticated;
select set_config('request.jwt.claim.sub', 'f0000000-0000-0000-0000-00000000000f', false);
select public.upsert_storefront('20000000-0000-0000-0000-000000000003', '{
  "slug":"gupta-kabadi-ab12","published":false,"display_name":"Gupta Kabadi","show_rates":false}');
select tests.eq((select count(*) from public.rate_quotes), 0, 'turning rates off removes them from the server');
reset role;
set role anon;
select tests.eq((select count(*) from (select public.get_public_storefront('gupta-kabadi-ab12') as j) x where j is not null), 0,
  'unpublished storefront is not visible');
reset role;

-- Another business cannot see or take over the storefront; a worker cannot change it.
set role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-00000000000f', false);
select public.complete_onboarding(gen_random_uuid(), 'Other (sample)', '302002', 'Jaipur', array['collector']::public.business_role[], array['gatta']);
select tests.eq((select count(*) from public.storefronts), 0, 'other business cannot read the storefront row');
do $$ begin
  perform public.upsert_storefront(gen_random_uuid(), '{"slug":"gupta-kabadi-ab12","published":true,"display_name":"Fake"}');
  raise exception 'FAIL: slug taken over';
exception when unique_violation then raise notice 'ok - another business cannot claim the slug';
end $$;
reset role;

insert into auth.users (id, phone) values ('f2000000-0000-0000-0000-00000000000f', '+919800000008');
insert into public.users (id, phone) values ('f2000000-0000-0000-0000-00000000000f', '+919800000008');
insert into public.memberships (org_id, user_id, role)
select id, 'f2000000-0000-0000-0000-00000000000f', 'worker' from public.organizations where name like 'Gupta%';
set role authenticated;
select set_config('request.jwt.claim.sub', 'f2000000-0000-0000-0000-00000000000f', false);
do $$ begin
  perform public.upsert_storefront(gen_random_uuid(), '{"slug":"gupta-kabadi-ab12","published":true,"display_name":"Worker edit"}');
  raise exception 'FAIL: worker changed storefront';
exception when insufficient_privilege then raise notice 'ok - workers cannot change the storefront';
end $$;
select public.request_account_deletion();
reset role;
select tests.eq((select count(*) from public.users where id = 'f2000000-0000-0000-0000-00000000000f' and deletion_requested_at is not null), 1,
  'users can request account deletion');

\echo 'ALL STOREFRONT TESTS PASSED'
