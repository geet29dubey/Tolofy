-- Trader write/read paths. Every function checks the paid module on the server;
-- hiding tabs in the app is never the control.

create or replace function private.require_trader(p_roles public.membership_role[] default array['owner', 'manager']::public.membership_role[])
returns uuid language plpgsql stable security definer set search_path = public, private as $$
declare v uuid := private.require_org();
begin
  if not (public.has_module(v, 'trader') or public.has_module(v, 'trader_plus')) then
    raise exception 'Tolofy Trader is not active for this business' using errcode = '42501', hint = 'subscription_required';
  end if;
  if not public.has_org_role(v, p_roles) then
    raise exception 'your role cannot do this' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function private.own_pool(p_pool uuid, p_org uuid) returns public.pools
language plpgsql stable security definer set search_path = public as $$
declare v public.pools;
begin
  select * into v from public.pools where id = p_pool and org_id = p_org;
  if not found then raise exception 'pool not found' using errcode = 'P0002'; end if;
  return v;
end $$;

-- Owners/managers only for market posts and pools (workers keep ledger + weighing).
create or replace function public.post_requirement(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'post_requirement');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not private.org_has_business_role(v_org, array['wholesale_buyer', 'recycler', 'trader', 'aggregator']::public.business_role[]) then
    raise exception 'only buyers, recyclers, traders and aggregators can post requirements' using errcode = '42501';
  end if;
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'your role cannot post requirements' using errcode = '42501';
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

create or replace function public.create_pool(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v_prev jsonb; v_id uuid; v_req public.buyer_requirements;
begin
  v_prev := private.idem_get(p_idempotency_key, 'create_pool');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not private.org_has_business_role(v_org, array['aggregator', 'trader', 'wholesale_buyer']::public.business_role[]) then
    raise exception 'only aggregators and traders can run pools' using errcode = '42501';
  end if;
  if p_payload ->> 'requirement_id' is not null then
    select * into v_req from public.buyer_requirements where id = (p_payload ->> 'requirement_id')::uuid
      and status = 'open' and expires_at > now();
    if not found then raise exception 'requirement is no longer open' using errcode = 'P0002'; end if;
  end if;
  if p_payload ->> 'warehouse_id' is not null and not exists (
    select 1 from public.warehouses w where w.id = (p_payload ->> 'warehouse_id')::uuid and w.org_id = v_org) then
    raise exception 'warehouse not found' using errcode = 'P0002';
  end if;
  insert into public.pools (org_id, requirement_id, grade_id, target_kg, consolidation_date, pincode, area, sample, created_by,
                            buyer_name, buyer_rate_paise, buyer_payment_days, warehouse_id)
  select v_org, v_req.id, coalesce(v_req.grade_id, private.active_grade(p_payload ->> 'grade_code')),
         coalesce((p_payload ->> 'target_kg')::numeric, v_req.target_kg), (p_payload ->> 'consolidation_date')::date,
         o.pincode, o.area, coalesce((p_payload ->> 'sample')::boolean, false), auth.uid(),
         coalesce(p_payload ->> 'buyer_name', (select b.name from public.organizations b where b.id = v_req.org_id)),
         coalesce((p_payload ->> 'buyer_rate_paise')::int, v_req.indicative_rate_paise),
         coalesce((p_payload ->> 'buyer_payment_days')::int, v_req.payment_days), (p_payload ->> 'warehouse_id')::uuid
  from public.organizations o where o.id = v_org
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'create_pool', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.set_pool_economics(p_pool uuid, p_payload jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v public.pools := private.own_pool(p_pool, v_org);
begin
  if v.status <> 'planning' then raise exception 'pool is locked' using errcode = '55000'; end if;
  update public.pools set
    buyer_name = coalesce(p_payload ->> 'buyer_name', buyer_name),
    buyer_rate_paise = coalesce((p_payload ->> 'buyer_rate_paise')::int, buyer_rate_paise),
    buyer_payment_days = coalesce((p_payload ->> 'buyer_payment_days')::int, buyer_payment_days),
    consolidation_date = coalesce((p_payload ->> 'consolidation_date')::date, consolidation_date),
    target_kg = coalesce((p_payload ->> 'target_kg')::numeric, target_kg)
  where id = p_pool;
end $$;

-- Average acquisition cost per kg from the last 90 days of purchases (server ledger), per grade.
create or replace function private.avg_buy_cost(p_org uuid, p_grade uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(round(sum(e.net_paise) / nullif(sum(e.net_weight_kg), 0))::int, 0)
  from public.ledger_entries e
  where e.org_id = p_org and e.grade_id = p_grade and e.direction = 'buy' and not e.voided
    and not exists (select 1 from public.ledger_entries n where n.supersedes_id = e.id)
    and e.occurred_at > now() - interval '90 days'
$$;

create or replace function private.own_stock_available(p_org uuid, p_grade uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(m.delta_kg) from public.stock_movements m where m.org_id = p_org and m.grade_id = p_grade), 0)
       - coalesce((select sum(a.kg) from public.lot_allocations a join public.pools p on p.id = a.pool_id
                   where a.org_id = p_org and a.kind = 'own_stock' and a.grade_id = p_grade and a.released_at is null
                     and p.status in ('planning', 'locked')), 0)
$$;

create or replace function public.pool_candidates(p_pool uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v public.pools := private.own_pool(p_pool, v_org);
begin
  return jsonb_build_object(
    'commitments', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'supplier_name', o.name, 'committed_kg', c.committed_kg, 'rate_paise', c.offered_rate_paise,
        'allocated_kg', coalesce((select sum(a.kg) from public.lot_allocations a where a.commitment_id = c.id and a.released_at is null), 0)))
      from public.pool_commitments c join public.organizations o on o.id = c.org_id
      where c.pool_id = v.id and c.state = 'accepted'), '[]'),
    'own_stock', coalesce((
      select jsonb_agg(jsonb_build_object('grade_code', g.code, 'available_kg', private.own_stock_available(v_org, g.id),
        'avg_cost_paise', private.avg_buy_cost(v_org, g.id)))
      from public.material_grades g
      where private.grade_compatible(g.id, v.grade_id) and private.own_stock_available(v_org, g.id) > 0), '[]'));
end $$;

create or replace function public.reserve_lot(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_trader(); v_prev jsonb; v public.pools; v_id uuid; v_c public.pool_commitments;
  v_kg numeric(12, 1) := round((p_payload ->> 'kg')::numeric, 1); v_grade uuid; v_left numeric;
begin
  v_prev := private.idem_get(p_idempotency_key, 'reserve_lot');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  v := private.own_pool((p_payload ->> 'pool_id')::uuid, v_org);
  if v.status <> 'planning' then raise exception 'pool is locked' using errcode = '55000'; end if;
  if v_kg is null or v_kg <= 0 then raise exception 'kg must be positive' using errcode = '22023'; end if;
  perform 1 from public.pools where id = v.id for update; -- serialise reservations on this pool
  if v_kg + coalesce((select sum(kg) from public.lot_allocations where pool_id = v.id and released_at is null), 0) > v.target_kg then
    raise exception 'this would overfill the load (target % kg)', v.target_kg using errcode = '22023';
  end if;

  if p_payload ->> 'kind' = 'commitment' then
    select * into v_c from public.pool_commitments where id = (p_payload ->> 'commitment_id')::uuid and pool_id = v.id for update;
    if not found or v_c.state <> 'accepted' then raise exception 'commitment is not accepted' using errcode = '55000'; end if;
    v_left := v_c.committed_kg - coalesce((select sum(kg) from public.lot_allocations where commitment_id = v_c.id and released_at is null), 0);
    if v_kg > v_left then raise exception 'only % kg left on this commitment', v_left using errcode = '22023'; end if;
    insert into public.lot_allocations (pool_id, org_id, kind, commitment_id, supplier_name, grade_id, kg, rate_paise)
    select v.id, v_org, 'commitment', v_c.id, o.name, v.grade_id, v_kg, v_c.offered_rate_paise from public.organizations o where o.id = v_c.org_id
    returning id into v_id;
  elsif p_payload ->> 'kind' = 'own_stock' then
    v_grade := private.active_grade(p_payload ->> 'grade_code');
    if not private.grade_compatible(v_grade, v.grade_id) then raise exception 'material does not match the pool' using errcode = '22023'; end if;
    perform pg_advisory_xact_lock(hashtext(v_org::text || v_grade::text));
    v_left := private.own_stock_available(v_org, v_grade);
    if v_kg > v_left then raise exception 'only % kg in stock', v_left using errcode = '22023'; end if;
    insert into public.lot_allocations (pool_id, org_id, kind, supplier_name, grade_id, kg, rate_paise)
    values (v.id, v_org, 'own_stock', coalesce(p_payload ->> 'label', 'Own stock'), v_grade, v_kg,
            coalesce((p_payload ->> 'rate_paise')::int, private.avg_buy_cost(v_org, v_grade)))
    returning id into v_id;
  else
    raise exception 'kind must be commitment or own_stock' using errcode = '22023';
  end if;
  perform private.idem_put(p_idempotency_key, 'reserve_lot', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.release_lot(p_allocation uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader();
begin
  update public.lot_allocations a set released_at = now()
   from public.pools p
   where a.id = p_allocation and a.org_id = v_org and p.id = a.pool_id and p.status = 'planning' and a.released_at is null;
  if not found then raise exception 'allocation not found or pool locked' using errcode = 'P0002'; end if;
end $$;

create or replace function public.lock_pool(p_pool uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v public.pools := private.own_pool(p_pool, v_org);
begin
  if v.status <> 'planning' then raise exception 'pool is not planning' using errcode = '55000'; end if;
  if not exists (select 1 from public.lot_allocations where pool_id = v.id and released_at is null) then
    raise exception 'reserve at least one lot before locking' using errcode = '22023';
  end if;
  update public.pools set status = 'locked', locked_at = now() where id = v.id;
end $$;

-- Dispatch only after the buyer has reconfirmed demand (and, for a market requirement, it is still open).
create or replace function public.create_manifest(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v_prev jsonb; v public.pools; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'create_manifest');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  v := private.own_pool((p_payload ->> 'pool_id')::uuid, v_org);
  if v.status <> 'locked' then raise exception 'lock the pool before dispatch' using errcode = '55000'; end if;
  if coalesce((p_payload ->> 'buyer_reconfirmed')::boolean, false) is not true then
    raise exception 'reconfirm the buyer''s demand before dispatch' using errcode = '22023';
  end if;
  if v.requirement_id is not null and not exists (
    select 1 from public.buyer_requirements r where r.id = v.requirement_id and r.status = 'open' and r.expires_at > now()) then
    raise exception 'the buyer requirement has closed; ask the buyer to reconfirm it' using errcode = '55000';
  end if;
  insert into public.manifests (pool_id, org_id, vehicle_no, driver_name, buyer_reconfirmed_at, buyer_reconfirm_note, created_by)
  values (v.id, v_org, upper(p_payload ->> 'vehicle_no'), p_payload ->> 'driver_name', now(), p_payload ->> 'buyer_reconfirm_note', auth.uid())
  returning id into v_id;
  update public.pools set status = 'dispatched' where id = v.id;
  perform private.idem_put(p_idempotency_key, 'create_manifest', jsonb_build_object('id', v_id));
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id) values (auth.uid(), v_org, 'pool.dispatched', 'manifests', v_id);
  return v_id;
end $$;

-- Workers can weigh. A second reading for the same step must be an explicit correction (new version).
create or replace function public.record_weighment(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_trader(array['owner', 'manager', 'worker']::public.membership_role[]);
  v_prev jsonb; v_id uuid; v_m public.manifests; v_old public.weighment_observations; v_step public.weigh_step := (p_payload ->> 'step')::public.weigh_step;
begin
  v_prev := private.idem_get(p_idempotency_key, 'record_weighment');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  select * into v_m from public.manifests where id = (p_payload ->> 'manifest_id')::uuid and org_id = v_org;
  if not found then raise exception 'manifest not found' using errcode = 'P0002'; end if;
  if p_payload ->> 'supersedes_id' is not null then
    select * into v_old from public.weighment_observations w
     where w.id = (p_payload ->> 'supersedes_id')::uuid and w.manifest_id = v_m.id and w.step = v_step
       and not exists (select 1 from public.weighment_observations n where n.supersedes_id = w.id) for update;
    if not found then raise exception 'can only correct the latest reading for this step' using errcode = '55000'; end if;
  elsif exists (select 1 from public.weighment_observations w where w.manifest_id = v_m.id and w.step = v_step) then
    raise exception 'this step already has a weight; record a correction instead' using errcode = '23505';
  end if;
  insert into public.weighment_observations (org_id, manifest_id, step, kg, source, ticket_no, evidence_path, party, observed_at, version, supersedes_id, recorded_by)
  values (v_org, v_m.id, v_step, round((p_payload ->> 'kg')::numeric, 1), coalesce(p_payload ->> 'source', 'manual'), p_payload ->> 'ticket_no',
          p_payload ->> 'evidence_path', coalesce(p_payload ->> 'party', 'self'), coalesce((p_payload ->> 'observed_at')::timestamptz, now()),
          coalesce(v_old.version + 1, 1), v_old.id, auth.uid())
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'record_weighment', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.record_exception(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v_prev jsonb; v_id uuid; v_old public.reconciliation_exceptions;
begin
  v_prev := private.idem_get(p_idempotency_key, 'record_exception');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not exists (select 1 from public.manifests where id = (p_payload ->> 'manifest_id')::uuid and org_id = v_org) then
    raise exception 'manifest not found' using errcode = 'P0002';
  end if;
  if p_payload ->> 'supersedes_id' is not null then
    select * into v_old from public.reconciliation_exceptions x where x.id = (p_payload ->> 'supersedes_id')::uuid and x.org_id = v_org
      and not exists (select 1 from public.reconciliation_exceptions n where n.supersedes_id = x.id);
    if not found then raise exception 'can only correct the latest version' using errcode = '55000'; end if;
  end if;
  insert into public.reconciliation_exceptions (org_id, manifest_id, from_step, to_step, diff_kg, classification, note, evidence_path,
                                                recovered_paise, version, supersedes_id, recorded_by)
  values (v_org, (p_payload ->> 'manifest_id')::uuid, (p_payload ->> 'from_step')::public.weigh_step, (p_payload ->> 'to_step')::public.weigh_step,
          (p_payload ->> 'diff_kg')::numeric, p_payload ->> 'classification', p_payload ->> 'note', p_payload ->> 'evidence_path',
          coalesce((p_payload ->> 'recovered_paise')::bigint, 0), coalesce(v_old.version + 1, 1), v_old.id, auth.uid())
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'record_exception', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.set_buyer_deduction(p_manifest uuid, p_paise bigint) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader();
begin
  update public.manifests set buyer_deduction_paise = p_paise where id = p_manifest and org_id = v_org;
  if not found then raise exception 'manifest not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.add_load_cost(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v_prev jsonb; v_id uuid; v public.pools;
begin
  v_prev := private.idem_get(p_idempotency_key, 'add_load_cost');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  v := private.own_pool((p_payload ->> 'pool_id')::uuid, v_org);
  insert into public.load_costs (org_id, pool_id, kind, amount_paise, projected, note)
  values (v_org, v.id, p_payload ->> 'kind', (p_payload ->> 'amount_paise')::bigint, coalesce((p_payload ->> 'projected')::boolean, false), p_payload ->> 'note')
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'add_load_cost', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.close_pool(p_pool uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v public.pools := private.own_pool(p_pool, v_org);
begin
  if v.status <> 'dispatched' or not exists (
    select 1 from public.weighment_observations w join public.manifests m on m.id = w.manifest_id where m.pool_id = v.id and w.step = 'accepted') then
    raise exception 'record the accepted weight before closing' using errcode = '55000';
  end if;
  update public.pools set status = 'closed' where id = v.id;
end $$;

create or replace function public.my_pools() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(array['owner', 'manager', 'worker']::public.membership_role[]);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'grade_code', g.code, 'target_kg', p.target_kg, 'status', p.status, 'consolidation_date', p.consolidation_date,
      'buyer_name', p.buyer_name, 'buyer_rate_paise', p.buyer_rate_paise, 'buyer_payment_days', p.buyer_payment_days,
      'requirement_id', p.requirement_id, 'sample', p.sample,
      'reserved_kg', coalesce((select sum(a.kg) from public.lot_allocations a where a.pool_id = p.id and a.released_at is null), 0),
      'committed_kg', coalesce((select sum(c.committed_kg) from public.pool_commitments c where c.pool_id = p.id and c.state = 'accepted'), 0),
      'invited_count', (select count(*) from public.pool_commitments c where c.pool_id = p.id),
      'manifest_id', (select m.id from public.manifests m where m.pool_id = p.id)) order by p.created_at desc)
    from public.pools p join public.material_grades g on g.id = p.grade_id where p.org_id = v_org), '[]');
end $$;

-- Everything needed for the reconciliation stepper and profit view, including every version.
create or replace function public.load_detail(p_pool uuid) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(array['owner', 'manager', 'worker']::public.membership_role[]); v public.pools := private.own_pool(p_pool, v_org);
begin
  return jsonb_build_object(
    'pool', (select to_jsonb(x) from (select p.id, g.code as grade_code, p.target_kg, p.status, p.consolidation_date, p.buyer_name,
             p.buyer_rate_paise, p.buyer_payment_days, p.sample from public.pools p join public.material_grades g on g.id = p.grade_id where p.id = v.id) x),
    'allocations', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'supplier_name', a.supplier_name, 'kg', a.kg,
                    'rate_paise', a.rate_paise, 'grade_code', g.code) order by a.created_at)
                    from public.lot_allocations a join public.material_grades g on g.id = a.grade_id where a.pool_id = v.id and a.released_at is null), '[]'),
    'manifest', (select to_jsonb(m) - 'created_by' from public.manifests m where m.pool_id = v.id),
    'observations', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'step', w.step, 'kg', w.kg, 'source', w.source, 'ticket_no', w.ticket_no,
                    'evidence_path', w.evidence_path, 'party', w.party, 'observed_at', w.observed_at, 'version', w.version, 'supersedes_id', w.supersedes_id)
                    order by w.created_at) from public.weighment_observations w join public.manifests m on m.id = w.manifest_id where m.pool_id = v.id), '[]'),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'from_step', x.from_step, 'to_step', x.to_step, 'diff_kg', x.diff_kg,
                    'classification', x.classification, 'note', x.note, 'evidence_path', x.evidence_path, 'recovered_paise', x.recovered_paise,
                    'version', x.version, 'supersedes_id', x.supersedes_id, 'created_at', x.created_at) order by x.created_at)
                    from public.reconciliation_exceptions x join public.manifests m on m.id = x.manifest_id where m.pool_id = v.id), '[]'),
    'costs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'amount_paise', c.amount_paise, 'projected', c.projected, 'note', c.note)
                    order by c.created_at) from public.load_costs c where c.pool_id = v.id), '[]'));
end $$;

-- ── Team (Trader Plus) ──────────────────────────────────────────────────────
create or replace function private.seat_limit(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select max(pl.max_users) from public.subscriptions s join public.plans pl on pl.id = s.plan_id
                   where s.org_id = p_org and s.status in ('pilot', 'active', 'past_due') and s.current_period_end > now()), 1)
$$;

create or replace function public.invite_member(p_phone text, p_role text) returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); v_token text := encode(gen_random_bytes(24), 'hex'); v_used int;
begin
  if not public.has_org_role(v_org, array['owner']::public.membership_role[]) then raise exception 'only the owner can invite' using errcode = '42501'; end if;
  if not public.has_module(v_org, 'trader_plus') then
    raise exception 'team members need Trader Plus' using errcode = '42501', hint = 'subscription_required';
  end if;
  select (select count(*) from public.memberships where org_id = v_org and deleted_at is null)
       + (select count(*) from public.team_invites where org_id = v_org and accepted_at is null and revoked_at is null and expires_at > now())
    into v_used;
  if v_used >= private.seat_limit(v_org) then raise exception 'all % seats are in use', private.seat_limit(v_org) using errcode = '54000'; end if;
  insert into public.team_invites (org_id, phone, role, token, created_by) values (v_org, p_phone, p_role::public.membership_role, v_token, auth.uid());
  insert into public.audit_logs (actor_id, org_id, action, detail) values (auth.uid(), v_org, 'team.invited', jsonb_build_object('role', p_role));
  return v_token;
end $$;

-- The invited person signs in with the invited phone number and accepts.
create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v public.team_invites; v_phone text;
begin
  perform public.ensure_user_row();
  select * into v from public.team_invites where token = p_token and accepted_at is null and revoked_at is null and expires_at > now() for update;
  if not found then raise exception 'invite not found or expired' using errcode = 'P0002'; end if;
  select '+' || ltrim(coalesce(u.phone, ''), '+') into v_phone from auth.users u where u.id = auth.uid();
  if v_phone <> v.phone then raise exception 'this invite is for a different phone number' using errcode = '42501'; end if;
  insert into public.memberships (org_id, user_id, role) values (v.org_id, auth.uid(), v.role)
  on conflict (org_id, user_id) do update set role = excluded.role, deleted_at = null;
  update public.team_invites set accepted_by = auth.uid(), accepted_at = now() where id = v.id;
  insert into public.audit_logs (actor_id, org_id, action) values (auth.uid(), v.org_id, 'team.joined');
  return v.org_id;
end $$;

create or replace function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  if not public.has_org_role(v_org, array['owner']::public.membership_role[]) then raise exception 'only the owner can remove' using errcode = '42501'; end if;
  update public.memberships set deleted_at = now() where org_id = v_org and user_id = p_user and role <> 'owner' and deleted_at is null;
  if not found then raise exception 'member not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, org_id, action, row_id) values (auth.uid(), v_org, 'team.removed', p_user);
end $$;

create or replace function public.list_team() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'seats', private.seat_limit(v_org),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'phone', u.phone, 'joined_at', m.created_at) order by m.created_at)
                from public.memberships m join public.users u on u.id = m.user_id where m.org_id = v_org and m.deleted_at is null), '[]'),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'phone', i.phone, 'role', i.role, 'expires_at', i.expires_at) order by i.created_at)
                from public.team_invites i where i.org_id = v_org and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()), '[]'));
end $$;

-- ── Subscription ────────────────────────────────────────────────────────────
create or replace function public.my_subscription() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'subscription', (select jsonb_build_object('plan_code', s.plan_code, 'status', s.status, 'current_period_end', s.current_period_end,
                     'cancel_at_period_end', s.cancel_at_period_end)
                     from public.subscriptions s where s.org_id = public.current_org() order by s.created_at desc limit 1),
    'pilot_used', exists (select 1 from public.subscriptions s where s.org_id = public.current_org() and s.plan_code = 'trader_pilot'),
    'entitlements', coalesce((select jsonb_agg(e.module) from public.module_entitlements e
                     where e.org_id = public.current_org() and (e.valid_until is null or e.valid_until > now())), '[]'),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'price_paise', p.price_paise,
                     'billing_interval', p.billing_interval, 'duration_days', p.duration_days, 'max_users', p.max_users,
                     'max_warehouses', p.max_warehouses) order by p.price_paise) from public.plans p where p.active), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('plan_code', b.plan_code, 'amount_paise', b.amount_paise, 'paid_at', b.paid_at,
                     'invoice_url', b.invoice_url) order by b.paid_at desc) from public.billing_payments b where b.org_id = public.current_org()), '[]'))
$$;

-- Called only by the billing service (service role) after a verified Razorpay webhook.
create or replace function private.activate_plan(p_org uuid, p_plan_code text, p_provider_ref text, p_payment_id text, p_amount_paise int, p_paid_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare v_plan public.plans; v_start timestamptz; v_end timestamptz; v_live public.subscriptions;
begin
  select * into v_plan from public.plans where code = p_plan_code and active;
  if not found then raise exception 'unknown plan %', p_plan_code; end if;
  insert into public.billing_payments (org_id, plan_code, amount_paise, provider_payment_id, paid_at)
  values (p_org, p_plan_code, p_amount_paise, p_payment_id, p_paid_at)
  on conflict (provider_payment_id) do nothing;
  if not found then return; end if; -- duplicate delivery: already applied

  select * into v_live from public.subscriptions where org_id = p_org and status in ('pilot', 'active', 'past_due') for update;
  v_start := greatest(p_paid_at, coalesce(case when v_live.plan_code = p_plan_code then v_live.current_period_end end, p_paid_at));
  v_end := v_start + case when v_plan.billing_interval = 'one_time' then make_interval(days => coalesce(v_plan.duration_days, 30)) else interval '1 month' end;
  if v_live.id is not null and v_live.plan_code <> p_plan_code then
    update public.subscriptions set status = 'cancelled' where id = v_live.id;
    v_live := null;
  end if;
  if v_live.id is null then
    insert into public.subscriptions (org_id, plan_id, plan_code, status, current_period_start, current_period_end, provider, provider_ref)
    values (p_org, v_plan.id, p_plan_code, case when p_plan_code = 'trader_pilot' then 'pilot'::public.subscription_status else 'active' end,
            p_paid_at, v_end, 'razorpay', p_provider_ref);
  else
    update public.subscriptions set current_period_end = v_end, status = case when p_plan_code = 'trader_pilot' then 'pilot'::public.subscription_status else 'active' end
     where id = v_live.id;
  end if;
  delete from public.module_entitlements where org_id = p_org and source = 'subscription';
  insert into public.module_entitlements (org_id, module, source, valid_until)
  select p_org, m, 'subscription', v_end from unnest(v_plan.modules) m;
  insert into public.audit_logs (actor_kind, org_id, action, detail)
  values ('system', p_org, 'billing.plan_activated', jsonb_build_object('plan', p_plan_code, 'until', v_end));
end $$;
revoke all on function private.activate_plan(uuid, text, text, text, int, timestamptz) from public;

do $$
declare f text;
begin
  foreach f in array array['set_pool_economics(uuid, jsonb)', 'pool_candidates(uuid)', 'reserve_lot(uuid, jsonb)', 'release_lot(uuid)',
    'lock_pool(uuid)', 'create_manifest(uuid, jsonb)', 'record_weighment(uuid, jsonb)', 'record_exception(uuid, jsonb)',
    'set_buyer_deduction(uuid, bigint)', 'add_load_cost(uuid, jsonb)', 'close_pool(uuid)', 'my_pools()', 'load_detail(uuid)',
    'invite_member(text, text)', 'accept_invite(text)', 'remove_member(uuid)', 'list_team()', 'my_subscription()']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
