-- Market: requirements, offers, listings, matching order, expiry, pools and invitations.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('a4000000-0000-0000-0000-000000000001', '+919810000001'),  -- M: recycler, Delhi
  ('a4000000-0000-0000-0000-000000000002', '+919810000002'),  -- A: collector, Delhi (gatta, akhbaar)
  ('a4000000-0000-0000-0000-000000000003', '+919810000003'),  -- B: collector, Delhi (gatta)
  ('a4000000-0000-0000-0000-000000000004', '+919810000004'),  -- Z: collector, Mumbai (gatta)
  ('a4000000-0000-0000-0000-000000000005', '+919810000005'),  -- P: collector, Delhi (PET only)
  ('a4000000-0000-0000-0000-000000000006', '+919810000006');  -- G: aggregator, Delhi

create or replace function tests.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
grant execute on function tests.as_user(uuid) to authenticated, anon;

set role authenticated;
select tests.as_user('a4000000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'Delhi Paper Mill (sample)', '110020', 'Okhla', array['recycler']::public.business_role[], array['gatta']);
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'A Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta','akhbaar']);
select tests.as_user('a4000000-0000-0000-0000-000000000003');
select public.complete_onboarding(gen_random_uuid(), 'B Kabadi (sample)', '110051', 'Laxmi Nagar', array['collector']::public.business_role[], array['gatta']);
select tests.as_user('a4000000-0000-0000-0000-000000000004');
select public.complete_onboarding(gen_random_uuid(), 'Z Kabadi (sample)', '400070', 'Kurla', array['collector']::public.business_role[], array['gatta']);
select tests.as_user('a4000000-0000-0000-0000-000000000005');
select public.complete_onboarding(gen_random_uuid(), 'P Kabadi (sample)', '110045', 'Dwarka', array['collector']::public.business_role[], array['pet_clear']);
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select public.complete_onboarding(gen_random_uuid(), 'G Aggregators (sample)', '110093', 'Nand Nagri', array['aggregator']::public.business_role[], array['gatta','akhbaar']);

-- Collectors cannot post requirements.
select tests.as_user('a4000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.post_requirement(gen_random_uuid(), '{"grade_code":"gatta","min_lot_kg":100,"max_lot_kg":200,"target_kg":100,
    "acceptance_terms":"dry","freight_terms":"buyer_pays","payment_days":7,"delivery_pincode":"110092","delivery_area":"x"}');
  raise exception 'FAIL: collector posted a requirement';
exception when insufficient_privilege then raise notice 'ok - collectors cannot post requirements';
end $$;

-- M posts a gatta requirement.
select tests.as_user('a4000000-0000-0000-0000-000000000001');
select public.post_requirement('40000000-0000-0000-0000-000000000001', '{"grade_code":"gatta","min_lot_kg":1000,"max_lot_kg":10000,
  "target_kg":10000,"indicative_rate_paise":1050,"acceptance_terms":"Dry, no plastic","max_moisture_pct":10,"freight_terms":"buyer_pays",
  "payment_days":15,"delivery_pincode":"110020","delivery_area":"Okhla","sample":true}');
select id as req from public.buyer_requirements \gset
select set_config('tests.req', :'req', false);
do $$ begin
  perform public.post_requirement(gen_random_uuid(), '{"grade_code":"e_waste","min_lot_kg":1,"max_lot_kg":2,"target_kg":1,
    "acceptance_terms":"any","freight_terms":"buyer_pays","payment_days":7,"delivery_pincode":"110020","delivery_area":"x"}');
  raise exception 'FAIL: restricted material posted';
exception when sqlstate '22023' then raise notice 'ok - restricted materials cannot be posted';
end $$;
select tests.eq((select extract(day from expires_at - now())::int from public.buyer_requirements), 6, 'requirement expires in 7 days');

-- Who sees it: nearby collectors with the material; not far away, not without the material.
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.list_market_requirements()), 1, 'nearby collector with gatta sees the requirement');
select tests.eq((select count(*) from public.buyer_requirements), 0, 'but cannot read the requirement table directly');
select tests.as_user('a4000000-0000-0000-0000-000000000004');
select tests.eq(jsonb_array_length(public.list_market_requirements()), 0, 'collector in another region does not see it');
select tests.as_user('a4000000-0000-0000-0000-000000000005');
select tests.eq(jsonb_array_length(public.list_market_requirements()), 0, 'collector without the material does not see it');

-- Offers: A 1,500 kg @ ₹10.00; B 600 kg @ ₹9.50 (below minimum lot).
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', current_setting('tests.req'), 'grade_code', 'gatta',
  'qty_kg', 1500, 'net_rate_paise', 1000, 'collection_date', (current_date + 2)::text));
select tests.as_user('a4000000-0000-0000-0000-000000000003');
select public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', current_setting('tests.req'), 'grade_code', 'gatta',
  'qty_kg', 600, 'net_rate_paise', 950, 'collection_date', (current_date + 1)::text));
do $$ begin
  perform public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', current_setting('tests.req'), 'grade_code', 'akhbaar',
    'qty_kg', 600, 'net_rate_paise', 950, 'collection_date', current_date::text));
  raise exception 'FAIL: offered a material the business does not sell';
exception when insufficient_privilege then raise notice 'ok - cannot offer a material you do not sell';
end $$;
select tests.eq((select count(*) from public.offers), 1, 'B sees only its own offer');
do $$ begin
  perform public.match_offers(current_setting('tests.req')::uuid);
  raise exception 'FAIL: seller ran matching on a buyer requirement';
exception when sqlstate 'P0002' then raise notice 'ok - only the buyer can see ranked offers';
end $$;

select tests.as_user('a4000000-0000-0000-0000-000000000001');
select tests.eq(jsonb_array_length(public.match_offers(current_setting('tests.req')::uuid)), 1, 'offers below the minimum lot are filtered out');
select tests.eq((public.match_offers(current_setting('tests.req')::uuid, true) -> 0 ->> 'net_rate_paise')::int, 950,
  'with small lots included, the lowest net rate ranks first');
select tests.eq((public.match_offers(current_setting('tests.req')::uuid, true) -> 0 ->> 'meets_min_lot')::boolean::int, 0, 'and it is flagged as below the minimum lot');
select tests.eq((select count(*) from public.offers), 2, 'buyer can read offers made on its requirement');
reset role;

-- Expiry: after 7 days without reconfirmation the requirement disappears and stops taking offers.
update public.buyer_requirements set expires_at = now() - interval '1 minute';
set role authenticated;
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.list_market_requirements()), 0, 'expired requirement is hidden');
do $$ begin
  perform public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', current_setting('tests.req'), 'grade_code', 'gatta',
    'qty_kg', 2000, 'net_rate_paise', 1000, 'collection_date', current_date::text));
  raise exception 'FAIL: offer on expired requirement';
exception when sqlstate 'P0002' then raise notice 'ok - expired requirements take no offers';
end $$;
do $$ begin
  perform public.reconfirm_requirement(current_setting('tests.req')::uuid);
  raise exception 'FAIL: seller reconfirmed buyer requirement';
exception when sqlstate 'P0002' then raise notice 'ok - only the buyer can reconfirm';
end $$;
select tests.as_user('a4000000-0000-0000-0000-000000000001');
select tests.eq((select (my -> 0 ->> 'status' = 'expired')::int from (select public.my_requirements() as my) x), 1, 'buyer sees it as expired');
select public.reconfirm_requirement(current_setting('tests.req')::uuid);
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.list_market_requirements()), 1, 'reconfirming reopens it for another 7 days');

-- Listings: A publishes 800 kg akhbaar. Buyers nearby see it; collectors do not; withdrawing revokes it.
select public.make_offer(gen_random_uuid(), jsonb_build_object('grade_code', 'akhbaar', 'qty_kg', 800, 'collection_date', (current_date + 3)::text));
select id as listing from public.offers where requirement_id is null \gset
select set_config('tests.listing', :'listing', false);
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select tests.eq(jsonb_array_length(public.list_market_listings()), 1, 'aggregator nearby sees the published listing');
select tests.eq((select count(*) from public.offers), 0, 'aggregator still cannot read the offers table');
select tests.as_user('a4000000-0000-0000-0000-000000000003');
select tests.eq(jsonb_array_length(public.list_market_listings()), 0, 'other collectors do not see listings');
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.withdraw_offer(current_setting('tests.listing')::uuid);
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select tests.eq(jsonb_array_length(public.list_market_listings()), 0, 'withdrawn listing is no longer visible');

-- Pools: G may only invite businesses that listed or offered this material to G.
reset role;
insert into public.module_entitlements (org_id, module, source, valid_until)
select org_id, 'trader', 'admin_grant', now() + interval '30 days' from public.memberships where user_id = 'a4000000-0000-0000-0000-000000000006';
set role authenticated;
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select public.create_pool('40000000-0000-0000-0000-0000000000a1', jsonb_build_object('grade_code', 'gatta', 'target_kg', 10000,
  'consolidation_date', (current_date + 5)::text, 'sample', true));
select id as pool from public.pools \gset
select set_config('tests.pool', :'pool', false);
select tests.eq((select count(*) from public.memberships), 1, 'organiser cannot read other businesses memberships');
reset role;
select org_id as a_org from public.memberships where user_id = 'a4000000-0000-0000-0000-000000000002' \gset
select set_config('tests.a_org', :'a_org', false);
select org_id as z_org from public.memberships where user_id = 'a4000000-0000-0000-0000-000000000004' \gset
select set_config('tests.z_org', :'z_org', false);
set role authenticated;
select tests.as_user('a4000000-0000-0000-0000-000000000006');
do $$ begin
  perform public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'org_id', current_setting('tests.a_org'),
    'invited_kg', 500, 'offered_rate_paise', 1000));
  raise exception 'FAIL: cold invite';
exception when insufficient_privilege then raise notice 'ok - no invite without a listing or offer to the organiser';
end $$;
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.make_offer(gen_random_uuid(), jsonb_build_object('grade_code', 'gatta', 'qty_kg', 500, 'net_rate_paise', 980, 'collection_date', (current_date + 2)::text));
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'org_id', current_setting('tests.a_org'),
  'invited_kg', 500, 'offered_rate_paise', 1000, 'freight_paise_per_kg', 50, 'expected_deduction_pct', 2));
do $$ begin
  perform public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'org_id', current_setting('tests.z_org'),
    'invited_kg', 500, 'offered_rate_paise', 1000));
  raise exception 'FAIL: invited a business with no listing';
exception when insufficient_privilege then raise notice 'ok - cannot invite a business that has not listed';
end $$;

select tests.as_user('a4000000-0000-0000-0000-000000000003');
select tests.eq(jsonb_array_length(public.my_pool_invitations()), 0, 'other collectors do not see the invitation');
select tests.eq((select count(*) from public.pools), 0, 'or the pool');
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select id as inv from public.pool_commitments \gset
select set_config('tests.inv', :'inv', false);
select tests.eq(jsonb_array_length(public.my_pool_invitations()), 1, 'invitee sees the invitation');
do $$ begin
  perform public.respond_to_invitation(current_setting('tests.inv')::uuid, 'accept', 600);
  raise exception 'FAIL: committed more than invited';
exception when sqlstate '22023' then raise notice 'ok - cannot commit more than invited';
end $$;
select public.respond_to_invitation(current_setting('tests.inv')::uuid, 'accept', 400);
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select tests.eq((select count(*) from public.stock_visibility_grants where source = 'pool_commitment' and revoked_at is null), 1,
  'accepting shares exactly that stock with the organiser');
select tests.eq((select (qty_kg * 10)::int from public.stock_visibility_grants where source = 'pool_commitment'), 4000, 'for the committed 400 kg');
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.respond_to_invitation(current_setting('tests.inv')::uuid, 'withdraw');
select tests.as_user('a4000000-0000-0000-0000-000000000006');
select tests.eq((select count(*) from public.stock_visibility_grants where source = 'pool_commitment' and revoked_at is null), 0,
  'withdrawing revokes visibility, with no penalty');
select tests.as_user('a4000000-0000-0000-0000-000000000002');
select public.respond_to_invitation(current_setting('tests.inv')::uuid, 'accept', 450);
reset role;
update public.pools set status = 'locked';
set role authenticated;
select tests.as_user('a4000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.respond_to_invitation(current_setting('tests.inv')::uuid, 'withdraw');
  raise exception 'FAIL: changed a locked pool';
exception when sqlstate '55000' then raise notice 'ok - commitments freeze once the organiser locks the pool';
end $$;
reset role;

\echo 'ALL MARKET TESTS PASSED'
