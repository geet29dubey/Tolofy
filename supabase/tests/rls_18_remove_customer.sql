-- Removing a customer in the app: soft delete, synced, listed for other devices, undone by saving again.
\set ON_ERROR_STOP on
insert into auth.users (id, phone) values ('e1800000-0000-0000-0000-000000000001', '+919871800001'),
                                          ('e1800000-0000-0000-0000-000000000002', '+919871800002');
set role authenticated;
select tests.as_user('e1800000-0000-0000-0000-000000000001');
select public.complete_onboarding(gen_random_uuid(), 'Patel Kabadi (sample)', '380001', 'Lal Darwaja', array['collector']::public.business_role[], array['gatta']);
select public.upsert_customer(gen_random_uuid(), '{"client_id":"18000000-0000-0000-0000-0000000000c1","name":"Mehul","kind":"supplier"}');
select public.upsert_customer(gen_random_uuid(), '{"client_id":"18000000-0000-0000-0000-0000000000c2","name":"Kiran","kind":"buyer"}');
select public.remove_customer('18000000-0000-0000-0000-0000000000a1', '{"client_id":"18000000-0000-0000-0000-0000000000c1"}');
select public.remove_customer('18000000-0000-0000-0000-0000000000a1', '{}'::jsonb);  -- replay
select public.remove_customer(gen_random_uuid(), '{"client_id":"18000000-0000-0000-0000-0000000000ff"}');  -- unknown: no error

select tests.eq(jsonb_array_length(public.my_ledger_download() -> 'customers'), 1, 'a removed customer is not downloaded');
select tests.eq((public.my_ledger_download() -> 'removed_customers' ? '18000000-0000-0000-0000-0000000000c1')::int, 1, 'it is listed as removed so other phones drop it');
select tests.eq((select count(*) from public.private_customers where deleted_at is not null), 1, 'kept on the server (soft delete)');

select public.upsert_customer(gen_random_uuid(), '{"client_id":"18000000-0000-0000-0000-0000000000c1","name":"Mehul","kind":"supplier"}');
select tests.eq(jsonb_array_length(public.my_ledger_download() -> 'customers'), 2, 'saving them again brings them back');

select tests.as_user('e1800000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'Other (sample)', '380002', 'Shahibaug', array['collector']::public.business_role[], array['gatta']);
select public.remove_customer(gen_random_uuid(), '{"client_id":"18000000-0000-0000-0000-0000000000c2"}');
reset role;
select tests.eq((select count(*) from public.private_customers where client_id = '18000000-0000-0000-0000-0000000000c2' and deleted_at is null), 1,
  'another business cannot remove these customers');
\echo ALL REMOVE CUSTOMER TESTS PASSED
