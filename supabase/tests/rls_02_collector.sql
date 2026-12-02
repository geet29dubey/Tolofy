-- Collector core: tenant isolation, idempotent atomic writes, corrections, public receipts.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('dddddddd-0000-0000-0000-00000000000d', '+919800000004'),
  ('eeeeeeee-0000-0000-0000-00000000000e', '+919800000005');

-- D onboards and records a credit purchase with a freight deduction (receipt reference: ₹424).
set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', false);
select public.complete_onboarding(gen_random_uuid(), 'Ali Scrap (sample)', '400070', 'Kurla',
  array['collector']::public.business_role[], array['gatta']);
select public.upsert_customer('00000000-0000-0000-0000-0000000000c1',
  '{"client_id":"00000000-0000-0000-0000-0000000000c1","name":"Ramesh","phone":"+919811111111","kind":"supplier"}');

select public.sync_ledger_entry('00000000-0000-0000-0000-0000000000e1', jsonb_build_object(
  'client_id', '00000000-0000-0000-0000-0000000000e1', 'direction', 'buy',
  'customer_client_id', '00000000-0000-0000-0000-0000000000c1', 'counterparty_name', 'Ramesh',
  'counterparty_phone', '+919811111111', 'grade_code', 'gatta', 'weight_kg', 38.5, 'rate_paise', 1200,
  'deductions', '[{"kind":"amount","reason":"freight","value":3800}]'::jsonb, 'payment_mode', 'credit',
  'paid_paise', 0, 'channel', 'walk_in', 'occurred_at', '2026-12-02T06:00:00Z',
  'receipt_token', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01', 'sample', true));
-- replay (same key) and duplicate client_id (new key) both return the same row
select public.sync_ledger_entry('00000000-0000-0000-0000-0000000000e1', '{}'::jsonb);
select public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object('client_id', '00000000-0000-0000-0000-0000000000e1'));

select tests.eq((select count(*) from public.ledger_entries), 1, 'replays do not duplicate entries');
select tests.eq((select net_paise from public.ledger_entries), 42400, 'server computes net ₹424 (38.5 × ₹12 − ₹38)');
select tests.eq((select due_paise from public.obligation_balances), 42400, 'credit purchase creates a payable of ₹424');
select tests.eq((select (on_hand_kg * 10)::bigint from public.stock_on_hand), 385, 'stock +38.5 kg');
select tests.eq((select count(*) from public.private_customers where public.dec(phone_enc) = '+919811111111'), 1,
  'customer phone is stored encrypted and readable by its owner');
select tests.eq((select count(*) from public.private_customers where phone_enc::text like '%9811111111%'), 0,
  'customer phone is not stored in plain text');

-- partial payment, replayed
select public.record_payment('00000000-0000-0000-0000-0000000000a1',
  '{"client_id":"00000000-0000-0000-0000-0000000000a1","entry_client_id":"00000000-0000-0000-0000-0000000000e1","amount_paise":20000,"mode":"upi","ref":"UPI9","paid_at":"2026-12-02T07:00:00Z"}');
select public.record_payment('00000000-0000-0000-0000-0000000000a1', '{}'::jsonb);
select tests.eq((select due_paise from public.obligation_balances), 22400, 'partial payment counted once');

-- correction: 38.5 → 38.0 kg; old stock reversed, payment kept, receipt back to pending
select public.sync_ledger_entry('00000000-0000-0000-0000-0000000000e2', jsonb_build_object(
  'client_id', '00000000-0000-0000-0000-0000000000e2', 'direction', 'buy', 'counterparty_name', 'Ramesh',
  'grade_code', 'gatta', 'weight_kg', 38.0, 'rate_paise', 1200, 'deductions', '[{"kind":"amount","reason":"freight","value":3800}]'::jsonb,
  'payment_mode', 'credit', 'paid_paise', 0, 'channel', 'walk_in', 'occurred_at', '2026-12-02T06:00:00Z', 'version', 2,
  'supersedes_client_id', '00000000-0000-0000-0000-0000000000e1', 'receipt_token', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01'));
select tests.eq((select count(*) from public.ledger_entries), 2, 'correction keeps the old version');
select tests.eq((select (on_hand_kg * 10)::bigint from public.stock_on_hand), 380, 'stock reflects only the corrected weight');
select tests.eq((select due_paise from public.obligation_balances), 41800 - 20000, 'payment survives the correction');
select tests.eq((select count(*) from public.stock_movements), 3, 'stock movements are append-only (buy, reversal, buy)');

do $$ begin
  perform public.sync_ledger_entry(gen_random_uuid(), jsonb_build_object(
    'client_id', gen_random_uuid(), 'direction', 'buy', 'counterparty_name', 'x', 'grade_code', 'e_waste',
    'weight_kg', 5, 'rate_paise', 100, 'payment_mode', 'cash', 'channel', 'walk_in', 'occurred_at', now(),
    'receipt_token', md5(random()::text)));
  raise exception 'FAIL: restricted material accepted';
exception when sqlstate '22023' then raise notice 'ok - restricted materials are rejected';
end $$;

do $$ begin
  insert into public.ledger_entries (org_id, client_id, direction, counterparty_name, grade_id, weight_kg, rate_paise,
    net_weight_kg, net_paise, payment_mode, channel, occurred_at, chain_root_id, created_by)
  select public.current_org(), gen_random_uuid(), 'buy', 'x', id, 1, 1, 1, 1, 'cash', 'walk_in', now(), gen_random_uuid(), auth.uid()
  from public.material_grades limit 1;
  raise exception 'FAIL: direct insert bypassed the RPC';
exception when insufficient_privilege then raise notice 'ok - ledger is written only through RPCs';
end $$;
reset role;

-- E is another business and must see none of D's data.
set role authenticated;
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-00000000000e', false);
select public.complete_onboarding(gen_random_uuid(), 'Other Traders (sample)', '400001', 'Fort',
  array['aggregator']::public.business_role[], array['gatta']);
select tests.eq((select count(*) from public.private_customers), 0, 'E cannot read D customers');
select tests.eq((select count(*) from public.ledger_entries), 0, 'E cannot read D ledger (rates, margins)');
select tests.eq((select count(*) from public.ledger_deductions), 0, 'E cannot read D deductions');
select tests.eq((select count(*) from public.stock_on_hand), 0, 'E cannot read D stock');
select tests.eq((select count(*) from public.obligation_balances), 0, 'E cannot read D dues');
select tests.eq((select count(*) from public.payments), 0, 'E cannot read D payments');
select tests.eq((select count(*) from public.receipts), 0, 'E cannot list D receipts');
select tests.eq((select count(*) from public.my_receipt_statuses(array['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01'])), 0,
  'E cannot pull D receipt status even with the token');
do $$ begin
  perform public.record_payment(gen_random_uuid(), jsonb_build_object('client_id', gen_random_uuid(),
    'entry_client_id', '00000000-0000-0000-0000-0000000000e2', 'amount_paise', 100, 'mode', 'cash', 'paid_at', now()));
  raise exception 'FAIL: E paid against D entry';
exception when sqlstate '23503' then raise notice 'ok - E cannot record payments on D entries';
end $$;
-- E reusing D's client ids creates E's own rows, never touches D's
select public.upsert_customer(gen_random_uuid(), '{"client_id":"00000000-0000-0000-0000-0000000000c1","name":"Mine"}');
reset role;
select tests.eq((select count(*) from public.private_customers where name = 'Ramesh'), 1, 'D customer untouched by E');

-- Counterparty (anonymous) uses the receipt link.
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select tests.eq((select (public.get_public_receipt('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01') ->> 'net_paise')::bigint), 41800,
  'public link shows the latest version');
select tests.eq((select count(*) from jsonb_object_keys(public.get_public_receipt('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01')) k
                 where k like '%phone%'), 0, 'public receipt never includes phone numbers');
select tests.eq((select count(*) from (select public.get_public_receipt('short')) x where x.get_public_receipt is not null), 0,
  'short or guessed tokens return nothing');
select public.acknowledge_receipt('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01', 'confirmed');
do $$ begin
  perform count(*) from public.receipts;
  raise exception 'FAIL: anon listed receipts';
exception when insufficient_privilege then raise notice 'ok - anon cannot list receipts';
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', false);
select tests.eq((select count(*) from public.my_receipt_statuses(array['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa01']) where status = 'confirmed'), 1,
  'D sees the counterparty confirmation');
reset role;

\echo 'ALL COLLECTOR TESTS PASSED'
