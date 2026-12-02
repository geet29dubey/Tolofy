-- Cross-tenant negative tests: user A must never read or change B's data.
-- Runs on the local harness (run-local.sh). Every failure raises and stops the run.
\set ON_ERROR_STOP on

create schema if not exists tests;
create or replace function tests.eq(actual bigint, expected bigint, msg text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL: % (expected %, got %)', msg, expected, actual; end if;
  raise notice 'ok - %', msg;
end $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, phone) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '+919800000001'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', '+919800000002');

-- ── User A onboards ─────────────────────────────────────────────────────────
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);
select public.record_consents('test-v1', true, false, false);
select public.complete_onboarding('11111111-1111-1111-1111-111111111111', 'Sharma Kabadi (sample)', '110092', 'Shahdara',
  array['collector']::public.business_role[], array['gatta', 'akhbaar', 'e_waste_never']);
-- idempotent replay returns the same org and creates nothing new
select tests.eq((select count(*) from public.organizations), 1, 'A sees exactly one org');
select tests.eq(
  (select count(*) from public.organizations o
    where o.id = public.complete_onboarding('11111111-1111-1111-1111-111111111111', 'dup', '110092', 'x',
                                             array['collector']::public.business_role[], array['gatta'])),
  1, 'replay with same idempotency key returns the same org');
select tests.eq((select count(*) from public.organizations), 1, 'replay did not create a second org');
select tests.eq((select count(*) from public.material_capabilities), 6, 'A has collect/buy/sell on 2 valid grades only');
select tests.eq((select count(*) from public.module_entitlements where module in ('collector','market')), 2, 'free modules granted');
select tests.eq((select count(*) from public.current_consents where granted), 1, 'only privacy notice granted; optional consents off');
reset role;

-- ── User B onboards ─────────────────────────────────────────────────────────
set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', false);
select public.record_consents('test-v1', true, true, false);
-- B deliberately reuses A's idempotency key: must not return A's org
select public.complete_onboarding('11111111-1111-1111-1111-111111111111', 'Verma Traders (sample)', '201301', 'Noida',
  array['aggregator', 'trader']::public.business_role[], array['pet_clear']);

select tests.eq((select count(*) from public.organizations), 1, 'B sees only its own org');
select tests.eq((select count(*) from public.organizations where name like 'Sharma%'), 0, 'B cannot read A org');
select tests.eq((select count(*) from public.memberships), 1, 'B sees only its own membership');
select tests.eq((select count(*) from public.organization_roles), 2, 'B sees only its own roles');
select tests.eq((select count(*) from public.material_capabilities), 3, 'B sees only its own capabilities');
select tests.eq((select count(*) from public.consents), 3, 'B sees only its own consents');
select tests.eq((select count(*) from public.users), 1, 'B sees only its own user row');
select tests.eq((select count(*) from public.module_entitlements), 2, 'B sees only its own entitlements');
reset role;

-- Capture A's org id as superuser for the write attacks below.
select id as a_org from public.organizations where name like 'Sharma%' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', false);

-- B tries to rename A's org: RLS filters the row, so nothing changes.
update public.organizations set name = 'hacked' where id = :'a_org';
reset role;
select tests.eq((select count(*) from public.organizations where name = 'hacked'), 0, 'B cannot update A org');
select set_config('tests.a_org', :'a_org', false);
set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', false);

do $$ begin
  insert into public.organization_roles (org_id, role) values (current_setting('tests.a_org')::uuid, 'recycler');
  raise exception 'FAIL: B inserted a role into A org';
exception when insufficient_privilege then raise notice 'ok - B cannot add roles to A org';
end $$;

do $$ begin
  insert into public.material_capabilities (org_id, grade_id, capability)
  select current_setting('tests.a_org')::uuid, id, 'sell' from public.material_grades limit 1;
  raise exception 'FAIL: B inserted a capability into A org';
exception when insufficient_privilege then raise notice 'ok - B cannot add capabilities to A org';
end $$;

do $$ begin
  insert into public.verifications (org_id, kind) values (current_setting('tests.a_org')::uuid, 'gst');
  raise exception 'FAIL: B submitted a verification for A org';
exception when insufficient_privilege then raise notice 'ok - B cannot submit verifications for A org';
end $$;

do $$ begin
  insert into public.memberships (org_id, user_id, role)
  values (current_setting('tests.a_org')::uuid, 'bbbbbbbb-0000-0000-0000-00000000000b', 'owner');
  raise exception 'FAIL: B joined A org';
exception when insufficient_privilege then raise notice 'ok - B cannot add itself to A org';
end $$;

do $$ begin
  insert into public.consents (user_id, purpose, granted, notice_version)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'marketing', true, 'forged');
  raise exception 'FAIL: B forged a consent for A';
exception when insufficient_privilege then raise notice 'ok - B cannot write consents directly';
end $$;

do $$ begin
  perform count(*) from public.audit_logs;
  raise exception 'FAIL: B read audit_logs';
exception when insufficient_privilege then raise notice 'ok - users cannot read audit_logs';
end $$;

do $$ begin
  perform count(*) from public.idempotency_keys;
  raise exception 'FAIL: B read idempotency_keys';
exception when insufficient_privilege then raise notice 'ok - users cannot read idempotency_keys';
end $$;

update public.users set preferred_language = 'en' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select tests.eq(public.has_org_role(current_setting('tests.a_org')::uuid, array['owner']::public.membership_role[])::int, 0,
  'B is not an owner of A org');
reset role;
select tests.eq((select count(*) from public.users where preferred_language = 'en'), 0, 'B cannot change A user row');
select tests.eq((select count(*) from public.organizations where name like 'Verma%'), 1, 'B reusing A key created its own org');

-- ── A worker inside A's org cannot edit the org ──────────────────────────────
insert into auth.users (id, phone) values ('cccccccc-0000-0000-0000-00000000000c', '+919800000003');
insert into public.users (id, phone) values ('cccccccc-0000-0000-0000-00000000000c', '+919800000003');
insert into public.memberships (org_id, user_id, role) values (:'a_org', 'cccccccc-0000-0000-0000-00000000000c', 'worker');
set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', false);
select tests.eq((select count(*) from public.organizations), 1, 'worker can read own org');
update public.organizations set name = 'worker edit' where id = :'a_org';
reset role;
select tests.eq((select count(*) from public.organizations where name = 'worker edit'), 0, 'worker cannot edit org');

-- ── Anonymous users get nothing ─────────────────────────────────────────────
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform count(*) from public.materials;
  raise exception 'FAIL: anon read materials';
exception when insufficient_privilege then raise notice 'ok - anon cannot read tables';
end $$;
do $$ begin
  perform public.complete_onboarding(gen_random_uuid(), 'x', '110001', 'x', array['collector']::public.business_role[], '{}');
  raise exception 'FAIL: anon called complete_onboarding';
exception when insufficient_privilege then raise notice 'ok - anon cannot call onboarding RPC';
end $$;
reset role;

-- ── RLS is on for every public table ────────────────────────────────────────
select tests.eq((select count(*) from pg_tables t join pg_class c on c.relname = t.tablename and c.relnamespace = 'public'::regnamespace
                 where t.schemaname = 'public' and not c.relrowsecurity), 0, 'every public table has RLS enabled');

\echo 'ALL RLS TESTS PASSED'
