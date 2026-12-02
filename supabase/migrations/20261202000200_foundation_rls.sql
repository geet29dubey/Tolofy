-- Row Level Security for the foundation tables, plus the onboarding RPCs.
-- Default is deny: a table with RLS on and no matching policy returns nothing.

-- ── Membership helpers (SECURITY DEFINER avoids recursive RLS on memberships) ─
create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = auth.uid() and m.deleted_at is null
  );
$$;

create or replace function public.has_org_role(p_org uuid, p_roles public.membership_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = auth.uid() and m.deleted_at is null and m.role = any (p_roles)
  );
$$;

create or replace function public.has_module(p_org uuid, p_module public.module_key) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.module_entitlements e
    where e.org_id = p_org and e.module = p_module and (e.valid_until is null or e.valid_until > now())
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.has_org_role(uuid, public.membership_role[]) from public;
revoke all on function public.has_module(uuid, public.module_key) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, public.membership_role[]) to authenticated;
grant execute on function public.has_module(uuid, public.module_key) to authenticated;

-- ── Enable RLS everywhere ───────────────────────────────────────────────────
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Table privileges: RLS decides rows; grants decide verbs. anon gets nothing.
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
grant update (preferred_language, deletion_requested_at) on public.users to authenticated;
grant update (name, pincode, area, photo_path) on public.organizations to authenticated;
grant insert, delete on public.organization_roles to authenticated;
grant insert, delete on public.material_capabilities to authenticated;
grant insert on public.verifications to authenticated;
grant insert, update on public.household_profiles, public.household_addresses to authenticated;
revoke select on public.audit_logs, public.idempotency_keys from authenticated;

-- users: own row only
create policy users_self_select on public.users for select to authenticated using (id = auth.uid());
create policy users_self_update on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- organizations: members read; owner/manager edit; creation via complete_onboarding()
create policy orgs_member_select on public.organizations for select to authenticated
  using (deleted_at is null and public.is_org_member(id));
create policy orgs_manager_update on public.organizations for update to authenticated
  using (public.has_org_role(id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_org_role(id, array['owner', 'manager']::public.membership_role[]));

-- memberships: members see their team; changes go through the team API (Phase 5)
create policy memberships_member_select on public.memberships for select to authenticated
  using (public.is_org_member(org_id));

-- organization_roles / material_capabilities: members read; owner/manager write
create policy org_roles_select on public.organization_roles for select to authenticated using (public.is_org_member(org_id));
create policy org_roles_insert on public.organization_roles for insert to authenticated
  with check (public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));
create policy org_roles_delete on public.organization_roles for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));

create policy capabilities_select on public.material_capabilities for select to authenticated using (public.is_org_member(org_id));
create policy capabilities_insert on public.material_capabilities for insert to authenticated
  with check (public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));
create policy capabilities_delete on public.material_capabilities for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));

-- verifications: members read their own org's; owner/manager submit; review is admin-only (service role)
create policy verifications_select on public.verifications for select to authenticated using (public.is_org_member(org_id));
create policy verifications_insert on public.verifications for insert to authenticated
  with check (status = 'submitted' and reviewed_by is null
              and public.has_org_role(org_id, array['owner', 'manager']::public.membership_role[]));

-- households: the household user only
create policy household_self on public.household_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy household_address_self on public.household_addresses for all to authenticated
  using (exists (select 1 from public.household_profiles h where h.id = household_id and h.user_id = auth.uid()))
  with check (exists (select 1 from public.household_profiles h where h.id = household_id and h.user_id = auth.uid()));

-- catalogue + plans: readable by any signed-in user; written by service role only
create policy materials_read on public.materials for select to authenticated using (true);
create policy grades_read on public.material_grades for select to authenticated using (true);
create policy eligibility_read on public.eligibility_rules for select to authenticated using (active);
create policy quality_read on public.quality_specs for select to authenticated using (true);
create policy plans_read on public.plans for select to authenticated using (active);

-- consents: own rows, insert via record_consents(); append-only (no update/delete grants)
create policy consents_self_select on public.consents for select to authenticated using (user_id = auth.uid());

-- subscriptions / entitlements: members read; written by billing webhooks (service role)
create policy subscriptions_select on public.subscriptions for select to authenticated using (public.is_org_member(org_id));
create policy entitlements_select on public.module_entitlements for select to authenticated using (public.is_org_member(org_id));

-- audit_logs and idempotency_keys: no user policies at all (service role / definer functions only)

-- ── RPCs ────────────────────────────────────────────────────────────────────
create or replace function public.ensure_user_row() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  insert into public.users (id, phone)
  select u.id, coalesce(u.phone, '') from auth.users u where u.id = auth.uid()
  on conflict (id) do nothing;
end $$;

create or replace function public.record_consents(
  p_notice_version text,
  p_privacy_notice boolean,
  p_whatsapp_updates boolean,
  p_marketing boolean
) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.ensure_user_row();
  insert into public.consents (user_id, purpose, granted, notice_version) values
    (auth.uid(), 'privacy_notice', p_privacy_notice, p_notice_version),
    (auth.uid(), 'whatsapp_updates', p_whatsapp_updates, p_notice_version),
    (auth.uid(), 'marketing', p_marketing, p_notice_version);
end $$;

create or replace function public.complete_onboarding(
  p_idempotency_key uuid,
  p_name text,
  p_pincode text,
  p_area text,
  p_roles public.business_role[],
  p_grade_codes text[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
  v_prev jsonb;
begin
  perform public.ensure_user_row();

  select result into v_prev from public.idempotency_keys
   where key = p_idempotency_key and user_id = auth.uid() and operation = 'complete_onboarding';
  if found then return (v_prev ->> 'org_id')::uuid; end if;

  if coalesce(array_length(p_roles, 1), 0) = 0 then
    raise exception 'at least one role is required' using errcode = '22023';
  end if;

  insert into public.organizations (name, pincode, area, created_by)
  values (trim(p_name), p_pincode, trim(p_area), auth.uid())
  returning id into v_org;

  insert into public.memberships (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  insert into public.organization_roles (org_id, role) select v_org, unnest(p_roles);

  -- Default capabilities for chosen active grades: collect, buy, sell.
  insert into public.material_capabilities (org_id, grade_id, capability)
  select v_org, g.id, c.cap
  from public.material_grades g
  join public.materials m on m.id = g.material_id
  cross join unnest(array['collect', 'buy', 'sell']::public.material_capability[]) as c(cap)
  where g.code = any (p_grade_codes) and g.status = 'active' and m.status = 'active';

  -- Collector and Market tools are free forever.
  insert into public.module_entitlements (org_id, module, source)
  values (v_org, 'collector', 'free'), (v_org, 'market', 'free');

  insert into public.idempotency_keys (key, user_id, operation, result)
  values (p_idempotency_key, auth.uid(), 'complete_onboarding', jsonb_build_object('org_id', v_org));

  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
  values (auth.uid(), v_org, 'org.created', 'organizations', v_org);

  return v_org;
end $$;

revoke all on function public.ensure_user_row() from public;
revoke all on function public.record_consents(text, boolean, boolean, boolean) from public;
revoke all on function public.complete_onboarding(uuid, text, text, text, public.business_role[], text[]) from public;
grant execute on function public.ensure_user_row() to authenticated;
grant execute on function public.record_consents(text, boolean, boolean, boolean) to authenticated;
grant execute on function public.complete_onboarding(uuid, text, text, text, public.business_role[], text[]) to authenticated;
