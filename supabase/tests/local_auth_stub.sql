-- Minimal stand-in for Supabase's auth schema and roles, so migrations and RLS
-- tests run on a plain Postgres in CI. NOT applied to a real Supabase project.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, phone text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Local-only field encryption key (on Supabase, use Vault secret 'field_encryption_key').
alter database postgres set app.field_key = 'local-test-key-not-secret';
select set_config('app.field_key', 'local-test-key-not-secret', false) is not null as key_set \g /dev/null
