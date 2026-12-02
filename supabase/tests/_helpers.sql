-- Assertion helpers shared by the SQL test files.
create schema if not exists tests;
create or replace function tests.eq(actual numeric, expected numeric, msg text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception 'FAIL: % (expected %, got %)', msg, expected, actual; end if;
  raise notice 'ok - %', msg;
end $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

