-- Hardening: structural checks over the whole schema, so a future migration cannot quietly weaken it.
\set ON_ERROR_STOP on

-- Every SECURITY DEFINER function pins search_path (prevents search-path hijacking).
select tests.eq((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname in ('public', 'private') and p.prosecdef
                   and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0,
  'every SECURITY DEFINER function sets search_path');

-- Anonymous visitors may call only the public-link functions.
create temp table anon_ok(name text);
insert into anon_ok values ('get_public_receipt'), ('acknowledge_receipt'), ('get_public_storefront'), ('counterparty_dispute_action'),
  ('get_public_weighment'), ('acknowledge_weighment'), ('get_shared_reputation'), ('invite_preview');
select tests.eq((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
                   and p.proname not in (select name from anon_ok)
                   and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')), 0,
  'anon can execute only the public-link functions');
select tests.eq((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'private' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0,
  'private functions are not executable by app roles');
select tests.eq((select count(*) from pg_namespace where nspname = 'private' and has_schema_privilege('anon', oid, 'usage')), 0, 'anon has no access to the private schema');

-- No table is writable by app roles directly; writes go through functions.
select tests.eq((select count(*) from information_schema.role_table_grants
                 where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                   and table_name not in ('users', 'organizations', 'organization_roles', 'material_capabilities', 'verifications',
                                          'household_profiles', 'household_addresses')), 0,
  'only a short, reviewed list of tables accepts direct writes (all behind RLS)');
select tests.eq((select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'
                 and table_name <> 'feature_flags'), 0, 'anon has no table grants except reading feature flags');

-- Every public table has RLS on and forced.
select tests.eq((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)), 0,
  'RLS enabled and forced on every table');
-- Views run with the caller's rights, so RLS applies through them.
select tests.eq((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind = 'v' and not coalesce('security_invoker=true' = any (c.reloptions), false)), 0,
  'every view uses security_invoker');

\echo 'ALL HARDENING TESTS PASSED'
