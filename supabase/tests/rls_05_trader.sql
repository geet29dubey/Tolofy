-- Trader: entitlement gating, billing activation, reservations, dispatch, versioned weighments, roles, team.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('b5000000-0000-0000-0000-000000000001', '+919820000001'),  -- T: aggregator owner
  ('b5000000-0000-0000-0000-000000000002', '+919820000002'),  -- C: collector
  ('b5000000-0000-0000-0000-000000000003', '+919820000003'),  -- W: worker invited by T
  ('b5000000-0000-0000-0000-000000000004', '+919820000004'),  -- X: other trader
  ('b5000000-0000-0000-0000-000000000005', '+919820000005');  -- impostor

set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'T Aggregators (sample)', '110093', 'Nand Nagri', array['aggregator']::public.business_role[], array['gatta']);
select tests.as_user('b5000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'C Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta']);
select tests.as_user('b5000000-0000-0000-0000-000000000004');
select public.complete_onboarding(gen_random_uuid(), 'X Traders (sample)', '110094', 'Karawal', array['trader']::public.business_role[], array['gatta']);

select tests.as_user('b5000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.create_pool(gen_random_uuid(), '{"grade_code":"gatta","target_kg":10000,"consolidation_date":"2030-01-01"}');
  raise exception 'FAIL: pool without subscription';
exception when insufficient_privilege then raise notice 'ok - trader functions need an active subscription';
end $$;
reset role;

-- Billing: a verified payment activates the plan; a duplicate webhook does not extend it twice.
select org_id as t_org from public.memberships where user_id = 'b5000000-0000-0000-0000-000000000001' \gset
select org_id as x_org from public.memberships where user_id = 'b5000000-0000-0000-0000-000000000004' \gset
select private.activate_plan(:'t_org', 'trader_pilot', 'plink_1', 'pay_1', 29900, now());
select private.activate_plan(:'t_org', 'trader_pilot', 'plink_1', 'pay_1', 29900, now());
select private.activate_plan(:'x_org', 'trader', 'sub_x', 'pay_x', 149900, now());
select tests.eq((select count(*) from public.billing_payments where org_id = :'t_org'), 1, 'duplicate payment recorded once');
select tests.eq((select extract(day from current_period_end - now())::int from public.subscriptions where org_id = :'t_org'), 29, 'pilot runs 30 days');
select tests.eq((select count(*) from public.module_entitlements where org_id = :'t_org' and module = 'trader'), 1, 'pilot grants Trader');

-- T has 2,000 kg gatta in stock from its own purchases (avg ₹9/kg).
set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'buy', 'counterparty_name', 'Supplier',
  'grade_code', 'gatta', 'weight_kg', 2000, 'rate_paise', 900, 'payment_mode', 'cash', 'paid_paise', 1800000, 'channel', 'walk_in',
  'occurred_at', now(), 'receipt_token', md5(random()::text)));

-- C lists 1,000 kg; T builds a pool and invites C, who commits 800 kg.
select tests.as_user('b5000000-0000-0000-0000-000000000002');
select public.make_offer(gen_random_uuid(), '{"grade_code":"gatta","qty_kg":1000,"net_rate_paise":1000,"collection_date":"2030-01-01"}');
select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.create_pool('50000000-0000-0000-0000-000000000001', '{"grade_code":"gatta","target_kg":10000,"consolidation_date":"2030-01-05",
  "buyer_name":"Mill (sample)","buyer_rate_paise":1050,"buyer_payment_days":15,"sample":true}');
select id as pool from public.pools \gset
select set_config('tests.pool', :'pool', false);
reset role;
select org_id as c_org from public.memberships where user_id = 'b5000000-0000-0000-0000-000000000002' \gset
set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.invite_to_pool(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'org_id', :'c_org', 'invited_kg', 1000, 'offered_rate_paise', 1000));
select tests.as_user('b5000000-0000-0000-0000-000000000002');
select id as inv from public.pool_commitments \gset
select public.respond_to_invitation(:'inv', 'accept', 800);

select tests.as_user('b5000000-0000-0000-0000-000000000001');
select tests.eq((public.pool_candidates(:'pool') -> 'own_stock' -> 0 ->> 'available_kg')::numeric, 2000, 'own stock available for pooling');
select tests.eq((public.pool_candidates(:'pool') -> 'own_stock' -> 0 ->> 'avg_cost_paise')::int, 900, 'avg cost from own purchases');
do $$ begin
  perform public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'kind', 'own_stock', 'grade_code', 'gatta', 'kg', 2500));
  raise exception 'FAIL: reserved more than stock';
exception when sqlstate '22023' then raise notice 'ok - cannot reserve more than stock on hand';
end $$;
select public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'kind', 'own_stock', 'grade_code', 'gatta', 'kg', 1500));
do $$ begin
  perform public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'kind', 'commitment',
    'commitment_id', (select id from public.pool_commitments limit 1), 'kg', 900));
  raise exception 'FAIL: reserved more than committed';
exception when sqlstate '22023' then raise notice 'ok - cannot reserve more than the supplier committed';
end $$;
select public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'kind', 'commitment', 'commitment_id', :'inv', 'kg', 800));
do $$ begin
  perform public.set_pool_economics(current_setting('tests.pool')::uuid, '{"target_kg": 2500}');
  perform public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'kind', 'own_stock', 'grade_code', 'gatta', 'kg', 300));
  raise exception 'FAIL: overfilled the load';
exception when sqlstate '22023' then raise notice 'ok - reservations cannot overfill the load target';
end $$;
select tests.eq((public.my_pools() -> 0 ->> 'reserved_kg')::numeric, 2300, 'pool progress = reserved lots (1,500 own + 800 committed)');
select tests.eq((public.pool_candidates(:'pool') -> 'own_stock' -> 0 ->> 'available_kg')::numeric, 500, 'reserved stock is not offered twice');

do $$ begin
  perform public.create_manifest(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'vehicle_no', 'DL1LA1234', 'buyer_reconfirmed', true));
  raise exception 'FAIL: dispatched an unlocked pool';
exception when sqlstate '55000' then raise notice 'ok - pool must be locked before dispatch';
end $$;
select public.lock_pool(:'pool');
do $$ begin
  perform public.release_lot((select id from public.lot_allocations limit 1));
  raise exception 'FAIL: released after lock';
exception when sqlstate 'P0002' then raise notice 'ok - reservations freeze at lock';
end $$;
do $$ begin
  perform public.create_manifest(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'vehicle_no', 'DL1LA1234', 'buyer_reconfirmed', false));
  raise exception 'FAIL: dispatched without reconfirmation';
exception when sqlstate '22023' then raise notice 'ok - dispatch needs the buyer''s demand reconfirmed';
end $$;
select public.create_manifest(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'vehicle_no', 'dl1la1234', 'buyer_reconfirmed', true, 'buyer_reconfirm_note', 'Called mill'));
select id as man from public.manifests \gset
select set_config('tests.man', :'man', false);
select tests.eq((select (status = 'dispatched')::int from public.pools), 1, 'pool is dispatched');
reset role;

-- W joins T as a worker via an invite once T has Trader Plus.
set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.invite_member('+919820000003', 'worker');
  raise exception 'FAIL: team without Plus';
exception when insufficient_privilege then raise notice 'ok - team needs Trader Plus';
end $$;
reset role;
select private.activate_plan(:'t_org', 'trader_plus', 'sub_t', 'pay_2', 299900, now());
set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.invite_member('+919820000003', 'worker') as token \gset
select set_config('tests.token', :'token', false);
select tests.as_user('b5000000-0000-0000-0000-000000000005');
do $$ begin
  perform public.accept_invite(current_setting('tests.token'));
  raise exception 'FAIL: wrong phone accepted invite';
exception when insufficient_privilege then raise notice 'ok - invite only works for the invited phone';
end $$;
select tests.as_user('b5000000-0000-0000-0000-000000000003');
select public.accept_invite(:'token');
do $$ begin
  perform public.remove_member('b5000000-0000-0000-0000-000000000001');
  raise exception 'FAIL: worker removed owner';
exception when insufficient_privilege then raise notice 'ok - workers cannot manage the team';
end $$;

-- W weighs; a second reading must be a correction; old versions stay.
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man', 'step', 'dispatch', 'kg', 2290, 'source', 'weighbridge', 'ticket_no', 'WB-1'));
do $$ begin
  perform public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', current_setting('tests.man'), 'step', 'dispatch', 'kg', 2280));
  raise exception 'FAIL: overwrote a weighment';
exception when unique_violation then raise notice 'ok - a second reading needs to be a correction';
end $$;
select id as w1 from public.weighment_observations \gset
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man', 'step', 'dispatch', 'kg', 2280, 'source', 'weighbridge', 'supersedes_id', :'w1'));
do $$ begin
  perform public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', current_setting('tests.man'), 'step', 'dispatch', 'kg', 2270,
    'supersedes_id', (select id from public.weighment_observations where version = 1)));
  raise exception 'FAIL: corrected an old version';
exception when sqlstate '55000' then raise notice 'ok - only the latest reading can be corrected';
end $$;
select tests.eq((select count(*) from public.weighment_observations), 2, 'both versions are kept');
do $$ begin
  perform public.add_load_cost(gen_random_uuid(), jsonb_build_object('pool_id', current_setting('tests.pool'), 'kind', 'freight', 'amount_paise', 100000));
  raise exception 'FAIL: worker added cost';
exception when insufficient_privilege then raise notice 'ok - workers cannot change costs';
end $$;

select tests.as_user('b5000000-0000-0000-0000-000000000001');
select public.add_load_cost(gen_random_uuid(), jsonb_build_object('pool_id', :'pool', 'kind', 'freight', 'amount_paise', 120000, 'projected', false));
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man', 'step', 'buyer_received', 'kg', 2250, 'party', 'buyer'));
select public.record_exception(gen_random_uuid(), jsonb_build_object('manifest_id', :'man', 'from_step', 'dispatch', 'to_step', 'buyer_received',
  'diff_kg', -30, 'classification', 'transit', 'note', 'Tarpaulin torn', 'evidence_path', 'org/photo.jpg'));
do $$ begin
  perform public.close_pool(current_setting('tests.pool')::uuid);
  raise exception 'FAIL: closed without accepted weight';
exception when sqlstate '55000' then raise notice 'ok - cannot close before the accepted weight';
end $$;
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man', 'step', 'accepted', 'kg', 2200, 'party', 'buyer'));
select tests.eq(jsonb_array_length(public.load_detail(:'pool') -> 'observations'), 4, 'load detail returns every version');
select tests.eq(jsonb_array_length(public.load_detail(:'pool') -> 'allocations'), 2, 'and the reserved lots');
select public.close_pool(:'pool');
select tests.eq((jsonb_array_length((public.list_team()) -> 'members')), 2, 'team lists owner and worker');
select tests.eq(((public.my_subscription()) -> 'subscription' ->> 'plan_code' = 'trader_plus')::int, 1, 'subscription shows Plus');

-- Other businesses see none of it.
select tests.as_user('b5000000-0000-0000-0000-000000000004');
do $$ begin
  perform public.load_detail(current_setting('tests.pool')::uuid);
  raise exception 'FAIL: other trader read load';
exception when sqlstate 'P0002' then raise notice 'ok - another trader cannot read the load';
end $$;
select tests.eq((select count(*) from public.weighment_observations) + (select count(*) from public.lot_allocations)
              + (select count(*) from public.manifests) + (select count(*) from public.load_costs), 0, 'nor its weights, lots, manifest or costs');
select tests.as_user('b5000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.my_pools();
  raise exception 'FAIL: collector used trader functions';
exception when insufficient_privilege then raise notice 'ok - collectors without Trader cannot use pool tools';
end $$;
reset role;

-- When the subscription lapses, Trader stops working.
update public.module_entitlements set valid_until = now() - interval '1 minute' where org_id = :'t_org';
set role authenticated;
select tests.as_user('b5000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.my_pools();
  raise exception 'FAIL: lapsed subscription still works';
exception when insufficient_privilege then raise notice 'ok - lapsed subscription locks Trader';
end $$;
reset role;

\echo 'ALL TRADER TESTS PASSED'
