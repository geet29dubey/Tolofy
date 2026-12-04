-- Accepting an offer. Tolofy never holds money or stock: accepting only tells both
-- sides they have a deal to settle at weighing, and shares each side's phone number
-- with the other so they can fix collection. Numbers are never shown before that.

alter table public.offers add column accepted_at timestamptz;
alter table public.offers add column decided_by uuid;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'pool_invitation', 'requirement_expiring', 'dispute_raised', 'dues_reminder', 'pickup_update', 'subscription_renewal', 'offer_accepted'));

-- The number a business is reached on: its owner's login number.
create or replace function private.org_contact_phone(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(u.phone, '') from public.memberships m join public.users u on u.id = m.user_id
  where m.org_id = p_org and m.deleted_at is null and u.deleted_at is null
  order by (m.role = 'owner') desc, m.created_at limit 1
$$;

-- The buyer accepts one offer made on its own requirement.
create or replace function public.accept_offer(p_offer uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); f public.offers; r public.buyer_requirements;
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'only an owner or manager can accept offers' using errcode = '42501';
  end if;
  select * into f from public.offers where id = p_offer for update;
  if found then select * into r from public.buyer_requirements where id = f.requirement_id; end if;
  if not found or r.org_id is distinct from v_org then raise exception 'offer not found' using errcode = 'P0002'; end if;
  if f.status = 'accepted' then return; end if; -- tapping twice is harmless
  if f.status <> 'open' or f.expires_at <= now() then raise exception 'this offer is no longer open' using errcode = 'P0002'; end if;

  update public.offers set status = 'accepted', accepted_at = now(), decided_by = auth.uid(), updated_at = now() where id = f.id;
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
  values (auth.uid(), v_org, 'offer.accepted', 'offers', f.id);
  perform private.notify_org(f.org_id, 'offer_accepted',
    jsonb_build_object('buyer', (select o.name from public.organizations o where o.id = v_org), 'kg', f.qty_kg, 'rate_paise', f.net_rate_paise),
    'offer_accepted:' || f.id);
end $$;

-- The buyer says no to one offer. The seller sees "Declined"; nothing else changes.
create or replace function public.decline_offer(p_offer uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); f public.offers;
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'only an owner or manager can decline offers' using errcode = '42501';
  end if;
  select f2.* into f from public.offers f2 join public.buyer_requirements r on r.id = f2.requirement_id
   where f2.id = p_offer and r.org_id = v_org for update of f2;
  if not found then raise exception 'offer not found' using errcode = 'P0002'; end if;
  if f.status = 'declined' then return; end if;
  if f.status <> 'open' then raise exception 'this offer is no longer open' using errcode = 'P0002'; end if;
  update public.offers set status = 'declined', decided_by = auth.uid(), updated_at = now() where id = f.id;
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
  values (auth.uid(), v_org, 'offer.declined', 'offers', f.id);
end $$;

-- Buyer side: offers I accepted, with the seller's number. Pass a requirement to narrow it.
create or replace function public.my_accepted_offers(p_requirement uuid default null) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'requirement_id', f.requirement_id, 'seller_org_id', f.org_id, 'seller_name', o.name, 'seller_phone', private.org_contact_phone(f.org_id),
    'area', f.area, 'grade_code', g.code, 'qty_kg', f.qty_kg, 'net_rate_paise', f.net_rate_paise, 'collection_date', f.collection_date,
    'accepted_at', f.accepted_at, 'verified_trades', private.verified_trades(f.org_id), 'sample', f.sample) order by f.accepted_at desc), '[]')
  from public.offers f
  join public.buyer_requirements r on r.id = f.requirement_id
  join public.organizations o on o.id = f.org_id
  join public.material_grades g on g.id = f.grade_id
  where r.org_id = public.current_org() and f.status = 'accepted' and (p_requirement is null or r.id = p_requirement)
$$;

-- Seller side: same as before, plus the buyer's number and delivery area once the offer is accepted.
create or replace function public.my_offers() returns jsonb
language sql stable security definer set search_path = public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'requirement_id', f.requirement_id, 'grade_code', g.code, 'qty_kg', f.qty_kg, 'net_rate_paise', f.net_rate_paise,
    'collection_date', f.collection_date,
    'status', case when f.status = 'open' and f.expires_at <= now() then 'expired' else f.status::text end,
    'expires_at', f.expires_at, 'buyer_name', bo.name,
    'buyer_phone', case when f.status = 'accepted' then private.org_contact_phone(r.org_id) end,
    'buyer_area', case when f.status = 'accepted' then r.delivery_area end,
    'sample', f.sample) order by f.created_at desc), '[]')
  from public.offers f
  join public.material_grades g on g.id = f.grade_id
  left join public.buyer_requirements r on r.id = f.requirement_id
  left join public.organizations bo on bo.id = r.org_id
  where f.org_id = public.current_org()
$$;

-- Accepted offers on my own requirement can be invited into a load too.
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
    where f.org_id = v_invitee and private.grade_compatible(f.grade_id, v_pool.grade_id)
      and ((f.status = 'open' and f.expires_at > now()) or f.status = 'accepted')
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

revoke all on function private.org_contact_phone(uuid) from public;
revoke all on function public.accept_offer(uuid) from public, anon;
revoke all on function public.decline_offer(uuid) from public, anon;
revoke all on function public.my_accepted_offers(uuid) from public, anon;
revoke all on function public.my_offers() from public, anon;
revoke all on function public.invite_to_pool(uuid, jsonb) from public, anon;
grant execute on function public.accept_offer(uuid) to authenticated;
grant execute on function public.decline_offer(uuid) to authenticated;
grant execute on function public.my_accepted_offers(uuid) to authenticated;
grant execute on function public.my_offers() to authenticated;
grant execute on function public.invite_to_pool(uuid, jsonb) to authenticated;
