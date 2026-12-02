-- Market write and read paths. Other businesses' data is only ever returned
-- through these functions, with market fields only (never rates from ledgers,
-- customers, margins or stock levels).

create or replace function private.grade_compatible(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a = b or exists (
    select 1 from public.material_grades x join public.material_grades y on x.pooling_group = y.pooling_group
    where x.id = a and y.id = b and x.pooling_group is not null)
$$;

create or replace function private.active_grade(p_code text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select g.id into v from public.material_grades g join public.materials m on m.id = g.material_id
   where g.code = p_code and g.status = 'active' and m.status = 'active' and 'market' = any (m.allowed_modes);
  if v is null then raise exception 'grade % is not open for the market', p_code using errcode = '22023'; end if;
  return v;
end $$;

create or replace function private.org_can(p_org uuid, p_grade uuid, p_cap public.material_capability) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.material_capabilities c
                 where c.org_id = p_org and c.capability = p_cap and private.grade_compatible(c.grade_id, p_grade))
$$;

-- ── Buyer requirements ──────────────────────────────────────────────────────
create or replace function public.post_requirement(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'post_requirement');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not private.org_has_business_role(v_org, array['wholesale_buyer', 'recycler', 'trader', 'aggregator']::public.business_role[]) then
    raise exception 'only buyers, recyclers, traders and aggregators can post requirements' using errcode = '42501';
  end if;
  insert into public.buyer_requirements (org_id, grade_id, min_lot_kg, max_lot_kg, target_kg, indicative_rate_paise, acceptance_terms,
    max_moisture_pct, freight_terms, payment_days, delivery_pincode, delivery_area, expires_at, sample, created_by)
  values (v_org, private.active_grade(p_payload ->> 'grade_code'), (p_payload ->> 'min_lot_kg')::numeric, (p_payload ->> 'max_lot_kg')::numeric,
    (p_payload ->> 'target_kg')::numeric, (p_payload ->> 'indicative_rate_paise')::int, p_payload ->> 'acceptance_terms',
    (p_payload ->> 'max_moisture_pct')::numeric, p_payload ->> 'freight_terms', (p_payload ->> 'payment_days')::int,
    p_payload ->> 'delivery_pincode', p_payload ->> 'delivery_area', now() + private.requirement_ttl(),
    coalesce((p_payload ->> 'sample')::boolean, false), auth.uid())
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'post_requirement', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- Reconfirming restarts the 7-day clock; without it the requirement lapses on its own.
create or replace function public.reconfirm_requirement(p_id uuid) returns timestamptz
language plpgsql security definer set search_path = public, private as $$
declare v timestamptz;
begin
  update public.buyer_requirements set confirmed_at = now(), expires_at = now() + private.requirement_ttl()
   where id = p_id and public.is_org_member(org_id) and status = 'open'
  returning expires_at into v;
  if v is null then raise exception 'requirement not found or not open' using errcode = 'P0002'; end if;
  -- Open offers ride along with the requirement.
  update public.offers set expires_at = v where requirement_id = p_id and status = 'open';
  return v;
end $$;

create or replace function public.withdraw_requirement(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.buyer_requirements set status = 'withdrawn' where id = p_id and public.is_org_member(org_id) and status = 'open';
  if not found then raise exception 'requirement not found or not open' using errcode = 'P0002'; end if;
end $$;

-- Requirements a seller can serve: compatible material, eligible, nearby, open and unexpired. Ranked.
create or replace function public.list_market_requirements() returns jsonb
language sql stable security definer set search_path = public, private as $$
  with me as (select o.id, o.pincode from public.organizations o where o.id = public.current_org())
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.rank_rate desc nulls last, x.proximity desc, x.payment_days, x.verified_trades desc, x.expires_at), '[]')
  from (
    select r.id, o.name as buyer_name, o.area as buyer_area, g.code as grade_code, r.min_lot_kg, r.max_lot_kg, r.target_kg,
           r.indicative_rate_paise, r.indicative_rate_paise as rank_rate, r.acceptance_terms, r.max_moisture_pct, r.freight_terms,
           r.payment_days, r.delivery_area, r.expires_at, r.sample,
           private.pincode_prefix(r.delivery_pincode, me.pincode) as proximity,
           private.verified_trades(r.org_id) as verified_trades,
           (select f.id from public.offers f where f.requirement_id = r.id and f.org_id = me.id and f.status = 'open' limit 1) as my_offer_id
    from public.buyer_requirements r
    join public.organizations o on o.id = r.org_id
    join public.material_grades g on g.id = r.grade_id
    cross join me
    where r.status = 'open' and r.expires_at > now() and r.org_id <> me.id
      and (private.org_can(me.id, r.grade_id, 'sell') or private.org_can(me.id, r.grade_id, 'collect'))
      and private.pincode_prefix(r.delivery_pincode, me.pincode) >= private.market_min_pincode_prefix()
  ) x
$$;

create or replace function public.my_requirements() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'grade_code', g.code, 'min_lot_kg', r.min_lot_kg, 'max_lot_kg', r.max_lot_kg, 'target_kg', r.target_kg,
    'indicative_rate_paise', r.indicative_rate_paise, 'acceptance_terms', r.acceptance_terms, 'max_moisture_pct', r.max_moisture_pct,
    'freight_terms', r.freight_terms, 'payment_days', r.payment_days, 'delivery_area', r.delivery_area,
    'status', case when r.status = 'open' and r.expires_at <= now() then 'expired' else r.status::text end,
    'expires_at', r.expires_at, 'sample', r.sample,
    'offer_count', (select count(*) from public.offers f where f.requirement_id = r.id and f.status = 'open'))
    order by r.created_at desc), '[]')
  from public.buyer_requirements r join public.material_grades g on g.id = r.grade_id
  where r.org_id = public.current_org()
$$;

-- ── Offers and listings ─────────────────────────────────────────────────────
create or replace function public.make_offer(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_org(); v_prev jsonb; v_id uuid; v_grade uuid; v_req public.buyer_requirements; v_exp timestamptz;
begin
  v_prev := private.idem_get(p_idempotency_key, 'make_offer');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  v_grade := private.active_grade(p_payload ->> 'grade_code');
  if not private.org_can(v_org, v_grade, 'sell') then
    raise exception 'your business does not sell this material' using errcode = '42501';
  end if;
  if p_payload ->> 'requirement_id' is not null then
    select * into v_req from public.buyer_requirements where id = (p_payload ->> 'requirement_id')::uuid;
    if not found or v_req.status <> 'open' or v_req.expires_at <= now() then
      raise exception 'requirement is no longer open' using errcode = 'P0002';
    end if;
    if v_req.org_id = v_org then raise exception 'cannot offer on your own requirement' using errcode = '22023'; end if;
    if not private.grade_compatible(v_grade, v_req.grade_id) then raise exception 'material does not match' using errcode = '22023'; end if;
    v_exp := v_req.expires_at;
  else
    v_exp := now() + private.requirement_ttl();
  end if;

  insert into public.offers (org_id, requirement_id, grade_id, qty_kg, net_rate_paise, collection_date, pincode, area, expires_at, sample, created_by)
  select v_org, v_req.id, v_grade, (p_payload ->> 'qty_kg')::numeric, (p_payload ->> 'net_rate_paise')::int,
         (p_payload ->> 'collection_date')::date, o.pincode, o.area, v_exp, coalesce((p_payload ->> 'sample')::boolean, false), auth.uid()
  from public.organizations o where o.id = v_org
  returning id into v_id;

  if v_req.id is null then
    insert into public.stock_visibility_grants (org_id, grantee_org_id, grade_id, qty_kg, source, source_id)
    values (v_org, null, v_grade, (p_payload ->> 'qty_kg')::numeric, 'listing', v_id);
  end if;
  perform private.idem_put(p_idempotency_key, 'make_offer', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.withdraw_offer(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.offers set status = 'withdrawn' where id = p_id and public.is_org_member(org_id) and status = 'open';
  if not found then raise exception 'offer not found or not open' using errcode = 'P0002'; end if;
  update public.stock_visibility_grants set revoked_at = now() where source = 'listing' and source_id = p_id and revoked_at is null;
end $$;

create or replace function public.my_offers() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'requirement_id', f.requirement_id, 'grade_code', g.code, 'qty_kg', f.qty_kg, 'net_rate_paise', f.net_rate_paise,
    'collection_date', f.collection_date,
    'status', case when f.status = 'open' and f.expires_at <= now() then 'expired' else f.status::text end,
    'expires_at', f.expires_at, 'buyer_name', (select o.name from public.buyer_requirements r join public.organizations o on o.id = r.org_id where r.id = f.requirement_id),
    'sample', f.sample) order by f.created_at desc), '[]')
  from public.offers f join public.material_grades g on g.id = f.grade_id
  where f.org_id = public.current_org()
$$;

-- Ranked offers on one of my requirements. Filter order: material → eligibility → location → capacity →
-- minimum quantity → availability. Rank: net rate, convenience, verified record.
create or replace function public.match_offers(p_requirement uuid, p_include_small boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_req public.buyer_requirements;
begin
  select * into v_req from public.buyer_requirements where id = p_requirement and public.is_org_member(org_id);
  if not found then raise exception 'requirement not found' using errcode = 'P0002'; end if;
  return (
    select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.net_rate_paise nulls last, x.proximity desc, x.verified_trades desc, x.created_at), '[]')
    from (
      select f.id, o.name as seller_name, f.area, g.code as grade_code, f.qty_kg, f.net_rate_paise, f.collection_date, f.created_at, f.sample,
             private.pincode_prefix(f.pincode, v_req.delivery_pincode) as proximity,
             private.verified_trades(f.org_id) as verified_trades,
             f.qty_kg >= v_req.min_lot_kg as meets_min_lot
      from public.offers f
      join public.organizations o on o.id = f.org_id
      join public.material_grades g on g.id = f.grade_id
      where f.requirement_id = v_req.id                                                        -- offered on this requirement
        and private.grade_compatible(f.grade_id, v_req.grade_id)                               -- 1 material
        and private.org_can(f.org_id, f.grade_id, 'sell')                                      -- 2 eligibility
        and private.pincode_prefix(f.pincode, v_req.delivery_pincode) >= private.market_min_pincode_prefix() -- 3 location
        and f.qty_kg <= v_req.max_lot_kg                                                       -- 4 capacity
        and (p_include_small or f.qty_kg >= v_req.min_lot_kg)                                  -- 5 minimum quantity
        and f.status = 'open' and f.expires_at > now() and f.collection_date <= v_req.expires_at::date -- 6 availability
    ) x);
end $$;

-- Published stock listings near me, for businesses that buy.
create or replace function public.list_market_listings() returns jsonb
language sql stable security definer set search_path = public, private as $$
  with me as (select o.id, o.pincode from public.organizations o where o.id = public.current_org())
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.proximity desc, x.verified_trades desc, x.created_at desc), '[]')
  from (
    select f.id, f.org_id as seller_org_id, o.name as seller_name, f.area, g.code as grade_code, f.qty_kg, f.net_rate_paise, f.collection_date,
           f.expires_at, f.sample, f.created_at, private.pincode_prefix(f.pincode, me.pincode) as proximity,
           private.verified_trades(f.org_id) as verified_trades
    from public.offers f join public.organizations o on o.id = f.org_id join public.material_grades g on g.id = f.grade_id
    join public.stock_visibility_grants v on v.source = 'listing' and v.source_id = f.id and v.revoked_at is null
    cross join me
    where f.requirement_id is null and f.status = 'open' and f.expires_at > now() and f.org_id <> me.id
      and private.org_has_business_role(me.id, array['aggregator', 'trader', 'wholesale_buyer', 'recycler']::public.business_role[])
      and private.pincode_prefix(f.pincode, me.pincode) >= private.market_min_pincode_prefix()
  ) x
$$;

-- ── Pools and invitations ───────────────────────────────────────────────────
create or replace function public.create_pool(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'create_pool');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not private.org_has_business_role(v_org, array['aggregator', 'trader', 'wholesale_buyer']::public.business_role[]) then
    raise exception 'only aggregators and traders can run pools' using errcode = '42501';
  end if;
  insert into public.pools (org_id, requirement_id, grade_id, target_kg, consolidation_date, pincode, area, sample, created_by)
  select v_org, (p_payload ->> 'requirement_id')::uuid, private.active_grade(p_payload ->> 'grade_code'), (p_payload ->> 'target_kg')::numeric,
         (p_payload ->> 'consolidation_date')::date, o.pincode, o.area, coalesce((p_payload ->> 'sample')::boolean, false), auth.uid()
  from public.organizations o where o.id = v_org
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'create_pool', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- An organiser can only invite a business that has made itself known for this material:
-- an open listing, or an open offer on one of the organiser's requirements. No cold invites.
create or replace function public.invite_to_pool(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_pool public.pools; v_invitee uuid := (p_payload ->> 'org_id')::uuid; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'invite_to_pool');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  select * into v_pool from public.pools where id = (p_payload ->> 'pool_id')::uuid and org_id = v_org;
  if not found or v_pool.status <> 'planning' then raise exception 'pool not found or not open' using errcode = 'P0002'; end if;
  if v_invitee = v_org then raise exception 'cannot invite yourself' using errcode = '22023'; end if;
  if not exists (
    select 1 from public.offers f
    where f.org_id = v_invitee and f.status = 'open' and f.expires_at > now() and private.grade_compatible(f.grade_id, v_pool.grade_id)
      and (f.requirement_id is null or exists (select 1 from public.buyer_requirements r where r.id = f.requirement_id and r.org_id = v_org))
  ) then
    raise exception 'this business has not listed or offered this material to you' using errcode = '42501';
  end if;
  insert into public.pool_commitments (pool_id, org_id, invited_kg, offered_rate_paise, freight_paise_per_kg, expected_deduction_pct)
  values (v_pool.id, v_invitee, (p_payload ->> 'invited_kg')::numeric, (p_payload ->> 'offered_rate_paise')::int,
          coalesce((p_payload ->> 'freight_paise_per_kg')::int, 0), coalesce((p_payload ->> 'expected_deduction_pct')::numeric, 0))
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'invite_to_pool', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.my_pool_invitations() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'pool_id', p.id, 'organiser_name', o.name, 'organiser_area', o.area, 'grade_code', g.code,
    'state', c.state, 'invited_kg', c.invited_kg, 'committed_kg', c.committed_kg, 'offered_rate_paise', c.offered_rate_paise,
    'freight_paise_per_kg', c.freight_paise_per_kg, 'expected_deduction_pct', c.expected_deduction_pct,
    'consolidation_date', p.consolidation_date, 'pool_status', p.status, 'target_kg', p.target_kg,
    'pool_committed_kg', (select coalesce(sum(x.committed_kg), 0) from public.pool_commitments x where x.pool_id = p.id and x.state = 'accepted'),
    'verified_trades', private.verified_trades(p.org_id), 'sample', p.sample, 'created_at', c.created_at)
    order by c.created_at desc), '[]')
  from public.pool_commitments c join public.pools p on p.id = c.pool_id
  join public.organizations o on o.id = p.org_id join public.material_grades g on g.id = p.grade_id
  where c.org_id = public.current_org()
$$;

-- Accept, decline or withdraw freely while the pool is still planning. No fee, no penalty, no exclusivity.
create or replace function public.respond_to_invitation(p_commitment uuid, p_action text, p_kg numeric default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_c public.pool_commitments; v_pool public.pools;
begin
  select * into v_c from public.pool_commitments where id = p_commitment and public.is_org_member(org_id) for update;
  if not found then raise exception 'invitation not found' using errcode = 'P0002'; end if;
  select * into v_pool from public.pools where id = v_c.pool_id;
  if v_pool.status <> 'planning' then raise exception 'this pool is no longer taking changes' using errcode = '55000'; end if;

  if p_action = 'accept' then
    if v_c.state not in ('invited', 'accepted', 'withdrawn', 'declined') then raise exception 'cannot accept now' using errcode = '55000'; end if;
    if p_kg is null or p_kg <= 0 or p_kg > v_c.invited_kg then
      raise exception 'commit between 0.1 and % kg', v_c.invited_kg using errcode = '22023';
    end if;
    update public.pool_commitments set state = 'accepted', committed_kg = round(p_kg, 1), responded_at = now() where id = v_c.id;
    insert into public.stock_visibility_grants (org_id, grantee_org_id, grade_id, qty_kg, source, source_id)
    values (v_c.org_id, v_pool.org_id, v_pool.grade_id, round(p_kg, 1), 'pool_commitment', v_c.id)
    on conflict (source, source_id) do update set qty_kg = excluded.qty_kg, revoked_at = null;
  elsif p_action in ('decline', 'withdraw') then
    update public.pool_commitments
       set state = case when p_action = 'decline' then 'declined'::public.commitment_state else 'withdrawn'::public.commitment_state end,
           committed_kg = null, responded_at = now()
     where id = v_c.id;
    update public.stock_visibility_grants set revoked_at = now() where source = 'pool_commitment' and source_id = v_c.id and revoked_at is null;
  else
    raise exception 'unknown action %', p_action using errcode = '22023';
  end if;
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
  values (auth.uid(), v_c.org_id, 'pool_invitation.' || p_action, 'pool_commitments', v_c.id);
  return p_action;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'post_requirement(uuid, jsonb)', 'reconfirm_requirement(uuid)', 'withdraw_requirement(uuid)', 'list_market_requirements()',
    'my_requirements()', 'make_offer(uuid, jsonb)', 'withdraw_offer(uuid)', 'my_offers()', 'match_offers(uuid, boolean)',
    'list_market_listings()', 'create_pool(uuid, jsonb)', 'invite_to_pool(uuid, jsonb)', 'my_pool_invitations()',
    'respond_to_invitation(uuid, text, numeric)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
