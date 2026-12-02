-- Phase 8 hardening: no function is callable unless explicitly granted.
-- Postgres grants EXECUTE to PUBLIC by default; remove that for our schemas.

revoke execute on all functions in schema private from public;
alter default privileges in schema private revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public;
revoke execute on function public.set_updated_at() from public;
-- Trigger functions run as the table owner; no role needs to call them directly.
