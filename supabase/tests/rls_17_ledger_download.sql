-- Downloading a business's own records after signing in again; never another business's.
\set ON_ERROR_STOP on
insert into auth.users (id, phone) values
  ('e1700000-0000-0000-0000-000000000001', '+919871700001'),
  ('e1700000-0000-0000-0000-000000000002', '+919871700002');

set role authenticated;
select tests.as_user('e1700000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'Khan Kabadi (sample)', '411001', 'Camp', array['collector']::public.business_role[], array['gatta']);
select public.upsert_customer('17000000-0000-0000-0000-0000000000c1',
  '{"client_id":"17000000-0000-0000-0000-0000000000c1","name":"Salim","phone":"+919822222222","kind":"supplier"}');
select public.sync_ledger_entry('17000000-0000-0000-0000-0000000000e1', jsonb_build_object(
  'client_id', '17000000-0000-0000-0000-0000000000e1', 'direction', 'buy', 'customer_client_id', '17000000-0000-0000-0000-0000000000c1',
  'counterparty_name', 'Salim', 'counterparty_phone', '+919822222222', 'grade_code', 'gatta', 'weight_kg', 12.5, 'rate_paise', 1000,
  'deductions', '[{"kind":"weight","reason":"moisture","value":5},{"kind":"amount","reason":"freight","value":200}]'::jsonb,
  'payment_mode', 'credit', 'paid_paise', 0, 'channel', 'walk_in', 'occurred_at', '2026-12-10T06:00:00Z',
  'receipt_token', 'k170000000000000000000000000000001', 'version', 1));
-- a correction: version 2 of the same chain
select public.sync_ledger_entry('17000000-0000-0000-0000-0000000000e2', jsonb_build_object(
  'client_id', '17000000-0000-0000-0000-0000000000e2', 'direction', 'buy', 'customer_client_id', '17000000-0000-0000-0000-0000000000c1',
  'counterparty_name', 'Salim', 'grade_code', 'gatta', 'weight_kg', 13, 'rate_paise', 1000, 'deductions', '[]'::jsonb,
  'payment_mode', 'credit', 'paid_paise', 0, 'channel', 'walk_in', 'occurred_at', '2026-12-10T06:00:00Z',
  'receipt_token', 'k170000000000000000000000000000001', 'version', 2, 'supersedes_client_id', '17000000-0000-0000-0000-0000000000e1'));
select public.record_payment('17000000-0000-0000-0000-0000000000a1',
  '{"client_id":"17000000-0000-0000-0000-0000000000a1","entry_client_id":"17000000-0000-0000-0000-0000000000e2","amount_paise":5000,"mode":"cash","paid_at":"2026-12-11T07:00:00Z"}');
select public.upsert_storefront(gen_random_uuid(), '{"slug":"khan-kabadi-x1","published":true,"display_name":"Khan Kabadi",
  "grade_codes":["gatta"],"zones":["Camp"],"pickup_days":[1],"show_rates":true,"rates":{"gatta":1100},"show_phone":false}');

-- The other side confirms the receipt from the link (no login) before the collector signs in again.
reset role;
set role anon;
select public.acknowledge_receipt('k170000000000000000000000000000001', 'confirmed', null);
reset role;
set role authenticated;
select tests.as_user('e1700000-0000-0000-0000-000000000001');
select public.my_ledger_download() as d \gset
select tests.eq(jsonb_array_length(:'d'::jsonb -> 'customers'), 1, 'the customer comes back');
select tests.eq(((:'d'::jsonb -> 'customers' -> 0 ->> 'id') = '17000000-0000-0000-0000-0000000000c1')::int, 1, 'with the id the phone gave it');
select tests.eq(((:'d'::jsonb -> 'customers' -> 0 ->> 'phone') = '+919822222222')::int, 1, 'and its phone number, decrypted');
select tests.eq(jsonb_array_length(:'d'::jsonb -> 'entries'), 2, 'both versions of the entry come back');
select tests.eq(((:'d'::jsonb -> 'entries' -> 0 ->> 'version') = '1')::int, 1, 'older versions first, so corrections can point at them');
select tests.eq((:'d'::jsonb -> 'entries' -> 0 ->> 'weight_tenths')::int, 125, 'weight in tenths of kg');
select tests.eq(((:'d'::jsonb -> 'entries' -> 0 -> 'deductions') @> '[{"kind":"weight","reason":"moisture","value":5},{"kind":"amount","reason":"freight","value":200}]'::jsonb
  and jsonb_array_length(:'d'::jsonb -> 'entries' -> 0 -> 'deductions') = 2)::int, 1,
  'deductions in the app''s units');
select tests.eq(((:'d'::jsonb -> 'entries' -> 0 ->> 'receipt_token') = 'k170000000000000000000000000000001:v1')::int, 1, 'the old version keeps a renamed receipt link');
select tests.eq(((:'d'::jsonb -> 'entries' -> 1 ->> 'receipt_token') = 'k170000000000000000000000000000001')::int, 1, 'the latest version has the receipt link');
select tests.eq(((:'d'::jsonb -> 'entries' -> 1 ->> 'receipt_status') = 'confirmed')::int, 1, 'and shows it was confirmed by the other side');
select tests.eq(((:'d'::jsonb -> 'entries' -> 1 ->> 'supersedes_id') = '17000000-0000-0000-0000-0000000000e1')::int, 1, 'the correction points at the old version');
select tests.eq(((:'d'::jsonb -> 'entries' -> 1 ->> 'customer_id') = '17000000-0000-0000-0000-0000000000c1')::int, 1, 'entries keep their customer');
select tests.eq(jsonb_array_length(:'d'::jsonb -> 'payments'), 1, 'the payment comes back');
select tests.eq(((:'d'::jsonb -> 'payments' -> 0 ->> 'entry_id') = '17000000-0000-0000-0000-0000000000e2')::int, 1, 'attached to the entry');
select tests.eq(((:'d'::jsonb -> 'storefront' ->> 'slug') = 'khan-kabadi-x1')::int, 1, 'the storefront comes back');
select tests.eq((:'d'::jsonb -> 'storefront' -> 'rates' ->> 'gatta')::int, 1100, 'with its rates');

-- Another business gets only its own (nothing).
select tests.as_user('e1700000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'Other Kabadi (sample)', '411002', 'Kothrud', array['collector']::public.business_role[], array['gatta']);
select tests.eq(jsonb_array_length(public.my_ledger_download() -> 'entries') + jsonb_array_length(public.my_ledger_download() -> 'customers'), 0,
  'another business never gets these records');
reset role;
do $$ begin
  set local role anon;
  perform public.my_ledger_download();
  raise exception 'FAIL: anon downloaded records';
exception when insufficient_privilege then raise notice 'ok - signed-out callers cannot download';
end $$;
reset role;
\echo ALL LEDGER DOWNLOAD TESTS PASSED
