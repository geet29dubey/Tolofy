-- Household rate list: Kabadiwala's published rates, and a local range only with enough real data.
\set ON_ERROR_STOP on

insert into auth.users (id, phone) values
  ('ab000000-0000-0000-0000-000000000001', '919870000001'),  -- H: household, 110092
  ('ab000000-0000-0000-0000-000000000002', '919870000002'),  -- K: collector, H's kabadiwala
  ('ab000000-0000-0000-0000-000000000003', '919870000003');  -- M: household in Mumbai

create or replace function tests.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
grant execute on function tests.as_user(uuid) to authenticated, anon;
update public.feature_flags set enabled = true where key = 'home';

set role authenticated;
select tests.as_user('ab000000-0000-0000-0000-000000000002');
select public.complete_onboarding(gen_random_uuid(), 'K Kabadi (sample)', '110092', 'Shahdara', array['collector']::public.business_role[], array['gatta','akhbaar']);
select public.collector_home_setup('{"display_name":"Kamal","accepts":true,"pincodes":["110092"]}') as k_pid \gset
select tests.as_user('ab000000-0000-0000-0000-000000000001');
select public.household_setup('{"display_name":"Verma family","address":"Flat 3","pincode":"110092","locality":"Shahdara"}');
select tests.as_user('ab000000-0000-0000-0000-000000000003');
select public.household_setup('{"display_name":"Patil family","address":"Room 9","pincode":"400070","locality":"Kurla"}');

-- No kabadiwala, no data: every household grade listed, nothing filled in.
select tests.as_user('ab000000-0000-0000-0000-000000000001');
select tests.eq((jsonb_array_length(public.household_rate_list()) > 0)::int, 1, 'household grades are listed');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x
  where x -> 'local' <> 'null'::jsonb or x -> 'kabadiwala_rate_paise' <> 'null'::jsonb), 0, 'no rates without data');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x
  where x ->> 'grade_code' in ('e_waste', 'batteries')), 0, 'restricted materials never appear');

-- Kabadiwala publishes rates on a storefront: they appear for H.
select public.set_my_kabadiwala(:'k_pid');
select tests.as_user('ab000000-0000-0000-0000-000000000002');
select public.upsert_storefront(gen_random_uuid(), '{"slug":"kamal-kabadi-ab12","published":true,"display_name":"Kamal Kabadi",
  "grade_codes":["gatta","akhbaar"],"show_rates":true,"rates":{"gatta":1100,"akhbaar":1400}}');
select tests.as_user('ab000000-0000-0000-0000-000000000001');
select tests.eq((select (x ->> 'kabadiwala_rate_paise')::int from jsonb_array_elements(public.household_rate_list()) x where x ->> 'grade_code' = 'gatta'),
  1100, 'my kabadiwala''s published rate is shown');
reset role;

-- An unpublished storefront hides the rates.
update public.storefronts set published = false;
set role authenticated;
select tests.as_user('ab000000-0000-0000-0000-000000000001');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x where x -> 'kabadiwala_rate_paise' <> 'null'::jsonb),
  0, 'unpublished storefront rates are not shown');
reset role;
update public.storefronts set published = true;

-- Local range: 12 real buys last month from 5 Delhi businesses, plus 12 from a single Mumbai business.
do $$
declare i int; o uuid; u uuid := 'ab000000-0000-0000-0000-000000000002'; last_month timestamptz := date_trunc('month', now()) - interval '10 days';
begin
  for i in 1..5 loop
    insert into public.organizations (name, pincode, area, created_by) values ('Delhi Kabadi ' || i, '1100' || (10 + i), 'x', u) returning id into o;
    insert into public.ledger_entries (org_id, client_id, direction, counterparty_name, grade_id, weight_kg, rate_paise, net_weight_kg, net_paise,
      payment_mode, channel, occurred_at, chain_root_id, created_by)
    select o, gen_random_uuid(), 'buy', 'x', (select id from public.material_grades where code = 'akhbaar'), 10, r, 10, r * 10, 'cash', 'walk_in',
           last_month, gen_random_uuid(), u
    from unnest(case when i <= 2 then array[1200, 1300, 1400] else array[1500, 1600] end) r;
  end loop;
  insert into public.organizations (name, pincode, area, created_by) values ('Mumbai Kabadi', '400070', 'x', u) returning id into o;
  insert into public.ledger_entries (org_id, client_id, direction, counterparty_name, grade_id, weight_kg, rate_paise, net_weight_kg, net_paise,
    payment_mode, channel, occurred_at, chain_root_id, created_by, sample)
  select o, gen_random_uuid(), 'buy', 'x', (select id from public.material_grades where code = 'akhbaar'), 10, 9900, 10, 99000, 'cash', 'walk_in',
         last_month, gen_random_uuid(), u, false from generate_series(1, 12);
end $$;

set role authenticated;
select tests.as_user('ab000000-0000-0000-0000-000000000001');
select tests.eq((select (x -> 'local' ->> 'median_paise')::int from jsonb_array_elements(public.household_rate_list()) x where x ->> 'grade_code' = 'akhbaar'),
  1400, 'local median from real Delhi buys only');
select tests.eq((select (x -> 'local' ->> 'high_paise')::int from jsonb_array_elements(public.household_rate_list()) x where x ->> 'grade_code' = 'akhbaar'),
  1600, 'with a high end');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x where x ->> 'grade_code' = 'gatta' and x -> 'local' <> 'null'::jsonb),
  0, 'grades without enough data show no local range');
select tests.as_user('ab000000-0000-0000-0000-000000000003');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x where x -> 'local' <> 'null'::jsonb),
  0, 'Mumbai household never sees Delhi rates, and one Mumbai business is too few to show');
select tests.eq((select count(*) from jsonb_array_elements(public.household_rate_list()) x where x -> 'kabadiwala_rate_paise' <> 'null'::jsonb),
  0, 'and no kabadiwala rates it did not choose');

-- Businesses (not households) cannot call it.
select tests.as_user('ab000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.household_rate_list();
  raise exception 'FAIL: a business read the household rate list';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok - only households can read their rate list';
end $$;
reset role;

\echo 'ALL HOUSEHOLD RATE TESTS PASSED'
