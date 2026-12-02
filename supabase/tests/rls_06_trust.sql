-- Trust: receipt disputes, two-sided weighments, settlements, consented reputation, suppressed aggregates.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('c6000000-0000-0000-0000-000000000001', '+919840000001'),  -- K: collector
  ('c6000000-0000-0000-0000-000000000002', '+919840000002'),  -- R: other business
  ('c6000000-0000-0000-0000-000000000003', '+919840000003');  -- T: trader

set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'K Kabadi (sample)', '560001', 'Shivajinagar', array['collector']::public.business_role[], array['gatta']);
select public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'buy', 'counterparty_name', 'Ramesh',
  'grade_code', 'gatta', 'weight_kg', 40, 'rate_paise', 900, 'payment_mode', 'cash', 'paid_paise', 36000, 'channel', 'walk_in',
  'occurred_at', now(), 'receipt_token', 'dddddddddddddddddddddddddddddd0001'));
select tests.as_user('c6000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'R Traders (sample)', '560002', 'Chickpet', array['collector']::public.business_role[], array['gatta']);
reset role;

-- ── Receipt dispute: raise → evidence → respond → resolve, full history ─────
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select public.acknowledge_receipt('dddddddddddddddddddddddddddddd0001', 'disputed', 'I gave 42 kg, not 40');
select public.counterparty_dispute_action('dddddddddddddddddddddddddddddd0001', 'evidence', 'My scale showed 42.0');
select tests.eq(((public.get_public_receipt('dddddddddddddddddddddddddddddd0001') -> 'dispute' ->> 'status') = 'evidence_added')::int, 1,
  'counterparty sees the dispute thread on the link');
do $$ begin
  perform public.owner_dispute_action((select gen_random_uuid()), 'respond', 'x');
  raise exception 'FAIL: anon answered as owner';
exception when insufficient_privilege then raise notice 'ok - anon cannot act as the owner';
end $$;
reset role;

set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.my_disputes()), 0, 'another business cannot see the dispute');
select tests.eq((select count(*) from public.disputes), 0, 'or read the disputes table');
select tests.as_user('c6000000-0000-0000-0000-000000000001');
select (public.my_disputes() -> 0 ->> 'id') as dsp \gset
select set_config('tests.dsp', :'dsp', false);
do $$ begin
  perform public.owner_dispute_action(current_setting('tests.dsp')::uuid, 'resolve', 'done', null, 'rejected');
  raise exception 'FAIL: resolved without responding';
exception when sqlstate '55000' then raise notice 'ok - a dispute must be answered before it is resolved';
end $$;
select public.owner_dispute_action(:'dsp', 'respond', 'Weighed on our certified scale; ticket attached', 'org/ticket-1.jpg');
select public.owner_dispute_action(:'dsp', 'resolve', 'Agreed on 41 kg; corrected entry', null, 'corrected');
select tests.eq(jsonb_array_length(public.my_disputes() -> 0 -> 'events'), 4, 'history keeps every step (raised, evidence, response, resolved)');
select tests.eq(((public.my_disputes() -> 0 ->> 'resolution') = 'corrected')::int, 1, 'resolution recorded');
reset role;
set role anon;
do $$ begin
  perform public.counterparty_dispute_action('dddddddddddddddddddddddddddddd0001', 'evidence', 'late');
  raise exception 'FAIL: evidence after resolution';
exception when sqlstate 'P0002' then raise notice 'ok - resolved disputes take no more steps';
end $$;
reset role;

-- ── Two-sided weighment ─────────────────────────────────────────────────────
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select public.complete_onboarding(gen_random_uuid(), 'T Loads (sample)', '560003', 'Yeshwanthpur', array['aggregator']::public.business_role[], array['gatta']);
reset role;
select org_id as t_org from public.memberships where user_id = 'c6000000-0000-0000-0000-000000000003' \gset
select private.activate_plan(:'t_org', 'trader', 'sub_t6', 'pay_t6', 149900, now());
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'buy', 'counterparty_name', 'S',
  'grade_code', 'gatta', 'weight_kg', 1000, 'rate_paise', 900, 'payment_mode', 'cash', 'paid_paise', 900000, 'channel', 'walk_in',
  'occurred_at', now(), 'receipt_token', md5(random()::text)));
select public.create_pool(gen_random_uuid(), '{"grade_code":"gatta","target_kg":1000,"consolidation_date":"2030-01-01","buyer_name":"Mill (sample)","buyer_rate_paise":1050,"buyer_payment_days":15}');
select id as pool6 from public.pools \gset
select public.reserve_lot(gen_random_uuid(), jsonb_build_object('pool_id', :'pool6', 'kind', 'own_stock', 'grade_code', 'gatta', 'kg', 1000));
select public.lock_pool(:'pool6');
select public.create_manifest(gen_random_uuid(), jsonb_build_object('pool_id', :'pool6', 'vehicle_no', 'KA01AB1234', 'buyer_reconfirmed', true));
select id as man6 from public.manifests \gset
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man6', 'step', 'dispatch', 'kg', 1000, 'source', 'weighbridge'));
select public.record_weighment(gen_random_uuid(), jsonb_build_object('manifest_id', :'man6', 'step', 'accepted', 'kg', 980, 'party', 'buyer'));
select public.share_weighment((select id from public.weighment_observations where step = 'dispatch')) as wtok \gset
select public.share_weighment((select id from public.weighment_observations where step = 'accepted')) as atok \gset
select set_config('tests.wtok', :'wtok', false);
select tests.eq((public.share_weighment((select id from public.weighment_observations where step = 'dispatch')) = :'wtok')::int, 1, 'sharing twice reuses the same link');
reset role;

set role anon;
select tests.eq((public.get_public_weighment(:'wtok') ->> 'kg')::numeric, 1000, 'counterparty sees the reading on the link');
do $$ begin
  perform public.acknowledge_weighment(current_setting('tests.wtok'), 'disputed', null, 'wrong');
  raise exception 'FAIL: disputed without a reading';
exception when sqlstate '22023' then raise notice 'ok - disputing a weight needs your own reading';
end $$;
select public.acknowledge_weighment(:'wtok', 'disputed', 990, 'Our bridge says 990');
select public.acknowledge_weighment(:'atok', 'confirmed');
reset role;
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select tests.eq((select (disputed_kg * 10)::int from public.disputes where subject_type = 'weighment'), -100, 'weight dispute records the difference (−10 kg)');
select tests.eq((select count(*) from jsonb_array_elements(public.load_detail(:'pool6') -> 'observations') o where o ->> 'counterparty_status' = 'confirmed'), 1,
  'owner sees which readings the other side confirmed');

-- ── Settlements on close ────────────────────────────────────────────────────
select public.close_pool(:'pool6');
select tests.eq((public.my_settlements() -> 0 ->> 'amount_paise')::bigint, 1029000, 'buyer receivable = 980 kg × ₹10.50');
select tests.eq(((public.my_settlements() -> 0 ->> 'state') = 'pending')::int, 1, 'starts pending');
select public.record_settlement_payment('60000000-0000-0000-0000-000000000001', jsonb_build_object('obligation_id', public.my_settlements() -> 0 ->> 'id',
  'amount_paise', 500000, 'reference', 'NEFT-1'));
select public.record_settlement_payment('60000000-0000-0000-0000-000000000001', '{}'); -- replay
select tests.eq(((public.my_settlements() -> 0 ->> 'state') = 'partially_paid')::int, 1, 'partial payment counted once');
reset role;
update public.settlement_obligations set due_date = current_date - 3;
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select tests.eq(((public.my_settlements() -> 0 ->> 'state') = 'overdue')::int, 1, 'overdue after the due date');
select public.set_settlement_dispute((public.my_settlements() -> 0 ->> 'id')::uuid, 21000, 'Buyer short-paid 20 kg');
select tests.eq(((public.my_settlements() -> 0 ->> 'state') = 'disputed')::int, 1, 'disputed amount is kept separate');
select tests.as_user('c6000000-0000-0000-0000-000000000001');
do $$ begin
  perform public.my_settlements();
  raise exception 'FAIL: collector used settlement tools';
exception when insufficient_privilege then raise notice 'ok - settlements are a Trader tool';
end $$;
reset role;

-- ── Reputation: only with consent, revocable ────────────────────────────────
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select tests.eq((public.my_reputation() ->> 'confirmed_weighments')::int, 1, 'card counts two-sided confirmations');
select tests.eq((public.my_reputation() ->> 'loads')::int, 1, 'and closed loads');
select public.share_reputation(180, 7) as rtok \gset
select (public.my_reputation() -> 'shares' -> 0 ->> 'id') as rid \gset
reset role;
set role anon;
select tests.eq(((public.get_shared_reputation(:'rtok') ->> 'business_name') like 'T Loads%')::int, 1, 'shared card opens with the link');
select tests.eq((select count(*) from (select public.get_shared_reputation('0000000000000000000000000000000000') as j) x where j is not null), 0, 'a guessed link shows nothing');
reset role;
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.revoke_reputation((select id from public.reputation_snapshots limit 1));
  raise exception 'FAIL: other business saw the share';
exception when sqlstate 'P0002' then raise notice 'ok - another business cannot touch the share';
end $$;
select tests.as_user('c6000000-0000-0000-0000-000000000003');
select public.revoke_reputation(:'rid');
reset role;
set role anon;
select tests.eq((select count(*) from (select public.get_shared_reputation(:'rtok') as j) x where j is not null), 0, 'revoked card no longer opens');
reset role;

-- ── Aggregate rates: ≥10 observations from ≥5 organisations, completed months, no samples ──
do $$
declare i int; j int; u uuid; region text;
begin
  for i in 1..10 loop
    u := gen_random_uuid();
    insert into auth.users (id, phone) values (u, '+91985000' || lpad(i::text, 4, '0'));
    perform set_config('request.jwt.claim.sub', u::text, false);
    -- orgs 1–6 in region 41 (two each), orgs 7–10 in region 42 (three each)
    region := case when i <= 6 then '411001' else '421001' end;
    perform public.complete_onboarding(gen_random_uuid(), 'Agg ' || i || ' (sample)', region, 'Area', array['collector']::public.business_role[], array['akhbaar']);
    for j in 1..(case when i <= 6 then 2 else 3 end) loop
      perform public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'sell', 'counterparty_name', 'B',
        'grade_code', 'akhbaar', 'weight_kg', 100, 'rate_paise', 1400 + i * 10 + j, 'payment_mode', 'cash', 'paid_paise', 0, 'channel', 'walk_in',
        'occurred_at', (date_trunc('month', now()) - interval '15 days')::text, 'receipt_token', md5(random()::text)));
    end loop;
    -- current-month and sample entries must never count
    perform public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'sell', 'counterparty_name', 'B',
      'grade_code', 'akhbaar', 'weight_kg', 100, 'rate_paise', 9999, 'payment_mode', 'cash', 'paid_paise', 0, 'channel', 'walk_in',
      'occurred_at', now()::text, 'receipt_token', md5(random()::text)));
    perform public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(), 'direction', 'sell', 'counterparty_name', 'B',
      'grade_code', 'akhbaar', 'weight_kg', 100, 'rate_paise', 1, 'payment_mode', 'cash', 'paid_paise', 0, 'channel', 'walk_in', 'sample', true,
      'occurred_at', (date_trunc('month', now()) - interval '15 days')::text, 'receipt_token', md5(random()::text)));
  end loop;
end $$;
set role authenticated;
select tests.as_user('c6000000-0000-0000-0000-000000000002');
select tests.eq(jsonb_array_length(public.market_rate_aggregates('akhbaar')), 2, 'one cell per region for the completed month');
select tests.eq((select (c ->> 'n')::int from jsonb_array_elements(public.market_rate_aggregates('akhbaar')) c where c ->> 'region' = '41'), 12,
  'region with 12 observations from 6 businesses is shown');
select tests.eq((select ((c ->> 'median_paise')::int between 1400 and 1500)::int from jsonb_array_elements(public.market_rate_aggregates('akhbaar')) c where c ->> 'region' = '41'), 1,
  'current-month and sample rates are excluded from the median');
select tests.eq((select ((c ->> 'suppressed')::boolean and c ->> 'n' is null and c ->> 'median_paise' is null)::int
                 from jsonb_array_elements(public.market_rate_aggregates('akhbaar')) c where c ->> 'region' = '42'), 1,
  'region with 12 observations from only 4 businesses is hidden, counts included');
reset role;

\echo 'ALL TRUST TESTS PASSED'
