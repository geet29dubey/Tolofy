-- What already exists for the signed-in number, so the app can restore it after sign-in on a new device
-- (or after signing out) instead of asking for the business name, pincode, area and materials again.
create or replace function public.my_account() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_business jsonb;
  v_household boolean;
  v_consents jsonb;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;

  select jsonb_build_object(
           'privacy_notice_at', max(recorded_at) filter (where purpose = 'privacy_notice' and granted),
           'whatsapp_updates', coalesce(bool_or(granted) filter (where purpose = 'whatsapp_updates'), false),
           'marketing', coalesce(bool_or(granted) filter (where purpose = 'marketing'), false))
    into v_consents
  from (select distinct on (purpose) purpose, granted, recorded_at
          from public.consents where user_id = v_uid order by purpose, recorded_at desc) c;

  select m.org_id into v_org
  from public.memberships m join public.organizations o on o.id = m.org_id and o.deleted_at is null
  where m.user_id = v_uid and m.deleted_at is null
  order by (m.role = 'owner') desc, m.created_at
  limit 1;

  if v_org is not null then
    select jsonb_build_object(
             'org_id', o.id, 'name', o.name, 'pincode', o.pincode, 'area', o.area,
             'roles', coalesce((select jsonb_agg(r.role order by r.role) from public.organization_roles r where r.org_id = o.id), '[]'),
             'grade_codes', coalesce((select jsonb_agg(distinct g.code) from public.material_capabilities c
                                        join public.material_grades g on g.id = c.grade_id where c.org_id = o.id), '[]'),
             'entitlements', coalesce((select jsonb_agg(distinct e.module) from public.module_entitlements e
                                        where e.org_id = o.id and (e.valid_until is null or e.valid_until > now())), '[]'))
      into v_business
    from public.organizations o where o.id = v_org;
  end if;

  select exists (select 1 from public.household_profiles h
                   join public.household_addresses a on a.household_id = h.id and a.deleted_at is null
                  where h.user_id = v_uid and h.deleted_at is null)
    into v_household;

  return jsonb_build_object('consents', v_consents, 'business', v_business, 'household', v_household);
end $$;

revoke all on function public.my_account() from public, anon;
grant execute on function public.my_account() to authenticated;
