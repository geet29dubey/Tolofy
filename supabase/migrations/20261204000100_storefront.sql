-- Phase 3: QR storefront and opt-in public rates; account deletion requests.

create table public.storefronts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{3,59}$'),
  published boolean not null default false,
  display_name text not null check (length(trim(display_name)) between 2 and 80),
  show_materials boolean not null default true,
  grade_codes text[] not null default '{}',
  zones text[] not null default '{}' check (cardinality(zones) <= 20),
  pickup_days smallint[] not null default '{}' check (pickup_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  show_phone boolean not null default false,
  phone_enc bytea,
  note text check (length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Rates a business has chosen to show. Private rates never live here.
create table public.rate_quotes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  grade_id uuid not null references public.material_grades (id),
  rate_paise int not null check (rate_paise >= 0),
  visibility text not null default 'storefront' check (visibility in ('storefront')),
  valid_from timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, grade_id, visibility)
);

do $$
declare t text;
begin
  foreach t in array array['storefronts', 'rate_quotes'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

create policy storefronts_member on public.storefronts for select to authenticated using (public.is_org_member(org_id));
create policy rate_quotes_member on public.rate_quotes for select to authenticated using (public.is_org_member(org_id));

create or replace function public.upsert_storefront(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_org();
  v_prev jsonb;
  v_id uuid;
  v_codes text[];
  r record;
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'only an owner or manager can change the storefront' using errcode = '42501';
  end if;
  v_prev := private.idem_get(p_idempotency_key, 'upsert_storefront');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;

  -- Only active, tradeable grades can be listed.
  select coalesce(array_agg(g.code), '{}') into v_codes
    from public.material_grades g join public.materials m on m.id = g.material_id
   where g.code in (select jsonb_array_elements_text(coalesce(p_payload -> 'grade_codes', '[]')))
     and g.status = 'active' and m.status = 'active';

  insert into public.storefronts (org_id, slug, published, display_name, show_materials, grade_codes, zones, pickup_days,
                                  show_phone, phone_enc, note)
  values (v_org, lower(p_payload ->> 'slug'), coalesce((p_payload ->> 'published')::boolean, false), p_payload ->> 'display_name',
          coalesce((p_payload ->> 'show_materials')::boolean, true), v_codes,
          coalesce(array(select jsonb_array_elements_text(p_payload -> 'zones')), '{}'),
          coalesce(array(select (jsonb_array_elements_text(p_payload -> 'pickup_days'))::smallint), '{}'),
          coalesce((p_payload ->> 'show_phone')::boolean, false), private.enc(p_payload ->> 'phone'), p_payload ->> 'note')
  on conflict (org_id) do update set
    slug = excluded.slug, published = excluded.published, display_name = excluded.display_name,
    show_materials = excluded.show_materials, grade_codes = excluded.grade_codes, zones = excluded.zones,
    pickup_days = excluded.pickup_days, show_phone = excluded.show_phone, phone_enc = excluded.phone_enc, note = excluded.note
  returning id into v_id;

  -- Public rates: replace the set. Turning rates off removes them from the server entirely.
  delete from public.rate_quotes where org_id = v_org and visibility = 'storefront';
  if coalesce((p_payload ->> 'show_rates')::boolean, false) then
    for r in select key, value from jsonb_each_text(coalesce(p_payload -> 'rates', '{}')) loop
      insert into public.rate_quotes (org_id, grade_id, rate_paise)
      select v_org, g.id, r.value::int from public.material_grades g where g.code = r.key and g.code = any (v_codes);
    end loop;
  end if;

  perform private.idem_put(p_idempotency_key, 'upsert_storefront', jsonb_build_object('id', v_id));
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id, detail)
  values (auth.uid(), v_org, 'storefront.saved', 'storefronts', v_id, jsonb_build_object('published', (p_payload ->> 'published')::boolean));
  return v_id;
end $$;

-- Public view of a storefront: only when published, and only the fields the owner opted in to.
create or replace function public.get_public_storefront(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug', s.slug,
    'display_name', s.display_name,
    'area', o.area,
    'zones', to_jsonb(s.zones),
    'pickup_days', to_jsonb(s.pickup_days),
    'note', s.note,
    'materials', case when s.show_materials then coalesce((
        select jsonb_agg(jsonb_build_object('code', g.code, 'name_en', g.name_en, 'name_hi', g.name_hi) order by g.code)
        from public.material_grades g where g.code = any (s.grade_codes)), '[]') else '[]' end,
    'rates', coalesce((
        select jsonb_object_agg(g.code, q.rate_paise)
        from public.rate_quotes q join public.material_grades g on g.id = q.grade_id
        where q.org_id = s.org_id and q.visibility = 'storefront'), '{}'),
    'rates_updated_at', (select max(q.updated_at) from public.rate_quotes q where q.org_id = s.org_id),
    'phone', case when s.show_phone then public.dec(s.phone_enc) end)
  from public.storefronts s join public.organizations o on o.id = s.org_id
  where s.slug = lower(p_slug) and s.published and o.deleted_at is null
$$;

-- Users can ask for their account to be deleted; an admin process completes it after an SMS check.
create or replace function public.request_account_deletion() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz := now();
begin
  update public.users set deletion_requested_at = v where id = auth.uid();
  insert into public.audit_logs (actor_id, action, table_name, row_id) values (auth.uid(), 'account.deletion_requested', 'users', auth.uid());
  return v;
end $$;

revoke all on function public.upsert_storefront(uuid, jsonb) from public;
revoke all on function public.get_public_storefront(text) from public;
revoke all on function public.request_account_deletion() from public;
grant execute on function public.upsert_storefront(uuid, jsonb) to authenticated;
grant execute on function public.get_public_storefront(text) to anon, authenticated;
grant execute on function public.request_account_deletion() to authenticated;
