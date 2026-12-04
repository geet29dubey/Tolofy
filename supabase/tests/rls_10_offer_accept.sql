-- Accepting offers: only the requirement's buyer can accept or decline; phone numbers are
-- shared between exactly those two businesses, and only after acceptance.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('aa000000-0000-0000-0000-000000000001', '919830000001'),  -- T: trader (buyer), Delhi
  ('aa000000-0000-0000-0000-000000000002', '919830000002'),  -- A: collector, Delhi
  ('aa000000-0000-0000-0000-000000000003', '919830000003'),  -- B: collector, Delhi
  ('aa000000-0000-0000-0000-000000000004', '919830000004');  -- R: other buyer (recycler), Delhi

create or replace function tests.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
grant execute on function tests.as_user(uuid) to authenticated, anon;

set role authenticated;
select tests.as_user('aa000000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'T Traders (sample)', '110020', 'Okhla', array['trader']::public.business_role[], array['gatta']);
select tests.as_user('aa000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'A Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta']);
select tests.as_user('aa000000-0000-0000-0000-000000000003');
select public.complete_onboarding(gen_random_uuid(), 'B Kabadi (sample)', '110051', 'Laxmi Nagar', array['collector']::public.business_role[], array['gatta']);
select tests.as_user('aa000000-0000-0000-0000-000000000004');
select public.complete_onboarding(gen_random_uuid(), 'R Recyclers (sample)', '110030', 'Mehrauli', array['recycler']::public.business_role[], array['gatta']);

-- T posts a requirement; A and B offer.
select tests.as_user('aa000000-0000-0000-0000-000000000001');
select public.post_requirement(gen_random_uuid(), '{"grade_code":"gatta","min_lot_kg":100,"max_lot_kg":5000,"target_kg":5000,
  "acceptance_terms":"Dry","freight_terms":"buyer_pays","payment_days":7,"delivery_pincode":"110020","delivery_area":"Okhla"}');
select public.my_requirements() -> 0 ->> 'id' as req \gset
select set_config('tests.req', :'req', false);
select tests.as_user('aa000000-0000-0000-0000-000000000002');
select public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', :'req', 'grade_code', 'gatta', 'qty_kg', 500,
  'net_rate_paise', 900, 'collection_date', (current_date + 1)::text)) as offer_a \gset
select set_config('tests.offer_a', :'offer_a', false);
select tests.as_user('aa000000-0000-0000-0000-000000000003');
select public.make_offer(gen_random_uuid(), jsonb_build_object('requirement_id', :'req', 'grade_code', 'gatta', 'qty_kg', 300,
  'net_rate_paise', 950, 'collection_date', (current_date + 1)::text)) as offer_b \gset
select set_config('tests.offer_b', :'offer_b', false);

-- Before acceptance nobody sees a number.
select tests.as_user('aa000000-0000-0000-0000-000000000002');
select tests.eq((public.my_offers() -> 0 ->> 'buyer_phone' is null)::int, 1, 'seller sees no buyer number before acceptance');
select tests.as_user('aa000000-0000-0000-0000-000000000001');
select tests.eq(jsonb_array_length(public.my_accepted_offers()), 0, 'buyer has no contacts before accepting');

-- Only the requirement's buyer can accept: not the seller, not another buyer.
select tests.as_user('aa000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.accept_offer(current_setting('tests.offer_a')::uuid);
  raise exception 'FAIL: seller accepted its own offer';
exception when sqlstate 'P0002' then raise notice 'ok - a seller cannot accept its own offer';
end $$;
select tests.as_user('aa000000-0000-0000-0000-000000000004');
do $$ begin
  perform public.accept_offer(current_setting('tests.offer_a')::uuid);
  raise exception 'FAIL: another buyer accepted the offer';
exception when sqlstate 'P0002' then raise notice 'ok - another buyer cannot accept the offer';
end $$;
do $$ begin
  perform public.decline_offer(current_setting('tests.offer_b')::uuid);
  raise exception 'FAIL: another buyer declined the offer';
exception when sqlstate 'P0002' then raise notice 'ok - another buyer cannot decline the offer';
end $$;
select tests.eq(jsonb_array_length(public.my_accepted_offers()), 0, 'another buyer sees no contacts');

-- T accepts A (twice: harmless) and declines B.
select tests.as_user('aa000000-0000-0000-0000-000000000001');
select public.accept_offer(current_setting('tests.offer_a')::uuid);
select public.accept_offer(current_setting('tests.offer_a')::uuid);
select public.decline_offer(current_setting('tests.offer_b')::uuid);
select tests.eq(jsonb_array_length(public.my_accepted_offers()), 1, 'buyer sees the accepted offer');
select tests.eq((public.my_accepted_offers() -> 0 ->> 'seller_phone' = '919830000002')::int, 1, 'with the seller''s number');
select tests.eq(jsonb_array_length(public.my_accepted_offers(current_setting('tests.req')::uuid)), 1, 'filtered by requirement');
select tests.eq(jsonb_array_length(public.match_offers(current_setting('tests.req')::uuid, true)), 0, 'decided offers leave the open list');
do $$ begin
  perform public.accept_offer(current_setting('tests.offer_b')::uuid);
  raise exception 'FAIL: accepted a declined offer';
exception when sqlstate 'P0002' then raise notice 'ok - a declined offer cannot be accepted';
end $$;

-- Seller A sees the buyer's number; seller B only sees "declined", no number.
select tests.as_user('aa000000-0000-0000-0000-000000000002');
select tests.eq((public.my_offers() -> 0 ->> 'status' = 'accepted')::int, 1, 'seller sees the offer accepted');
select tests.eq((public.my_offers() -> 0 ->> 'buyer_phone' = '919830000001')::int, 1, 'and the buyer''s number');
select tests.eq((public.my_offers() -> 0 ->> 'buyer_area' = 'Okhla')::int, 1, 'and where to deliver');
do $$ begin
  perform public.withdraw_offer(current_setting('tests.offer_a')::uuid);
  raise exception 'FAIL: withdrew an accepted offer via withdraw_offer';
exception when sqlstate 'P0002' then raise notice 'ok - withdraw only applies to open offers';
end $$;
select tests.as_user('aa000000-0000-0000-0000-000000000003');
select tests.eq((public.my_offers() -> 0 ->> 'status' = 'declined')::int, 1, 'declined seller sees it declined');
select tests.eq((public.my_offers() -> 0 ->> 'buyer_phone' is null)::int, 1, 'and gets no number');
reset role;

-- A is notified once, with the buyer's name and the deal.
select tests.eq((select count(*) from public.notifications n join public.memberships m on m.user_id = n.user_id
  join public.organizations o on o.id = m.org_id where o.name = 'A Kabadi (sample)' and n.kind = 'offer_accepted'), 1, 'seller notified once');
select tests.eq((select count(*) from public.notifications n join public.memberships m on m.user_id = n.user_id
  join public.organizations o on o.id = m.org_id where o.name = 'B Kabadi (sample)'), 0, 'declined seller is not notified');
select tests.eq((select count(*) from public.audit_logs where action in ('offer.accepted', 'offer.declined')), 2, 'both decisions audited');

-- Accepted sellers can be invited into the trader's load.
select org_id as t_org from public.memberships where user_id = 'aa000000-0000-0000-0000-000000000001' \gset
select org_id as a_org from public.memberships where user_id = 'aa000000-0000-0000-0000-000000000002' \gset
select org_id as b_org from public.memberships where user_id = 'aa000000-0000-0000-0000-000000000003' \gset
select private.activate_plan(:'t_org', 'trader_pilot', 'plink_t', 'pay_t', 29900, now());
set role authenticated;
select tests.as_user('aa000000-0000-0000-0000-000000000001');
select public.create_pool(gen_random_uuid(), '{"grade_code":"gatta","target_kg":5000,"consolidation_date":"2030-01-05"}') as pool \gset
select public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'org_id', :'a_org', 'invited_kg', 500, 'offered_rate_paise', 900));
select set_config('tests.pool', :'pool', false);
select set_config('tests.b_org', :'b_org', false);
do $$ begin
  perform public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'org_id', current_setting('tests.b_org'),
    'invited_kg', 300, 'offered_rate_paise', 950));
  raise exception 'FAIL: invited a declined seller';
exception when insufficient_privilege then raise notice 'ok - a declined seller cannot be invited from that offer';
end $$;
select tests.eq((select count(*) from public.pool_commitments), 1, 'accepted seller invited into the load');
reset role;

\echo 'ALL OFFER ACCEPTANCE TESTS PASSED'
