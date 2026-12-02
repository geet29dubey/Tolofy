-- Trust RPCs.

create or replace function private.dispute_thread(p_type text, p_subject uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'status', d.status, 'resolution', d.resolution, 'resolution_note', d.resolution_note,
    'disputed_kg', d.disputed_kg, 'disputed_paise', d.disputed_paise,
    'events', coalesce((select jsonb_agg(jsonb_build_object('actor', e.actor, 'kind', e.kind, 'note', e.note,
      'has_evidence', e.evidence_path is not null, 'at', e.created_at) order by e.created_at) from public.dispute_events e where e.dispute_id = d.id), '[]'))
  from public.disputes d where d.subject_type = p_type and d.subject_id = p_subject
  order by d.created_at desc limit 1
$$;

-- ── Receipts: counterparty side ─────────────────────────────────────────────
create or replace function public.acknowledge_receipt(p_token text, p_action text, p_note text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v_r public.receipts; v_e public.ledger_entries;
begin
  if p_action not in ('confirmed', 'disputed') then raise exception 'invalid action' using errcode = '22023'; end if;
  select * into v_r from public.receipts where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'receipt not found' using errcode = 'P0002'; end if;
  select * into v_e from public.ledger_entries where id = v_r.current_entry_id;
  insert into public.receipt_acknowledgements (receipt_id, entry_id, action, note)
  values (v_r.id, v_r.current_entry_id, p_action::public.receipt_party_status, left(p_note, 500));
  update public.receipts set counterparty_status = p_action::public.receipt_party_status where id = v_r.id;
  if p_action = 'disputed' then
    perform private.open_dispute(v_r.org_id, 'receipt', v_r.id, 'counterparty', v_e.counterparty_name, null, null, coalesce(p_note, ''));
  end if;
  insert into public.audit_logs (actor_kind, org_id, action, table_name, row_id, detail)
  values ('system', v_r.org_id, 'receipt.' || p_action, 'receipts', v_r.id, jsonb_build_object('via', 'public_link'));
  return p_action;
end $$;

-- Counterparty adds evidence or withdraws, holding only the link.
create or replace function public.counterparty_dispute_action(p_token text, p_action text, p_note text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v_type text; v_subject uuid; v_d uuid;
begin
  select 'receipt', id into v_type, v_subject from public.receipts where token = p_token and length(p_token) >= 32;
  if v_subject is null then
    select 'weighment', id into v_type, v_subject from public.weighment_observations where share_token = p_token and length(p_token) >= 32;
  end if;
  if v_subject is null then raise exception 'link not found' using errcode = 'P0002'; end if;
  select id into v_d from public.disputes where subject_type = v_type and subject_id = v_subject and status not in ('resolved', 'withdrawn');
  if v_d is null then raise exception 'no open dispute' using errcode = 'P0002'; end if;
  if p_action = 'evidence' then
    perform private.dispute_step(v_d, 'evidence_added', 'counterparty', 'evidence', p_note, null);
  elsif p_action = 'withdraw' then
    perform private.dispute_step(v_d, 'withdrawn', 'counterparty', 'withdrawn', p_note, null);
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  return p_action;
end $$;

-- Public receipt now carries the dispute thread (notes only; evidence files stay private).
create or replace function public.get_public_receipt(p_token text) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'token', r.token, 'business_name', o.name, 'direction', e.direction, 'counterparty_name', e.counterparty_name,
    'grade_code', g.code, 'grade_name_en', g.name_en, 'grade_name_hi', g.name_hi,
    'weight_kg', e.weight_kg, 'net_weight_kg', e.net_weight_kg, 'rate_paise', e.rate_paise, 'net_paise', e.net_paise,
    'deductions', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'reason', d.reason_code, 'value', d.value))
                            from public.ledger_deductions d where d.entry_id = e.id), '[]'),
    'payment_mode', e.payment_mode, 'payment_ref', e.payment_ref, 'occurred_at', e.occurred_at, 'version', e.version, 'sample', e.sample,
    'counterparty_status', r.counterparty_status,
    'dispute', private.dispute_thread('receipt', r.id))
  from public.receipts r
  join public.ledger_entries e on e.id = r.current_entry_id
  join public.organizations o on o.id = r.org_id
  join public.material_grades g on g.id = e.grade_id
  where r.token = p_token and length(p_token) >= 32
$$;

-- ── Weighments: share for the other side's confirmation ─────────────────────
create or replace function public.share_weighment(p_observation uuid) returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_trader(array['owner', 'manager', 'worker']::public.membership_role[]); v_token text;
begin
  update public.weighment_observations set share_token = coalesce(share_token, encode(gen_random_bytes(16), 'hex'))
   where id = p_observation and org_id = v_org
  returning share_token into v_token;
  if v_token is null then raise exception 'weighment not found' using errcode = 'P0002'; end if;
  return v_token;
end $$;

create or replace function public.get_public_weighment(p_token text) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'token', w.share_token, 'business_name', o.name, 'step', w.step, 'kg', w.kg, 'source', w.source, 'ticket_no', w.ticket_no,
    'observed_at', w.observed_at, 'version', w.version, 'grade_code', g.code, 'grade_name_en', g.name_en, 'grade_name_hi', g.name_hi,
    'vehicle_no', m.vehicle_no, 'sample', p.sample,
    'superseded_by_kg', (select n.kg from public.weighment_observations n where n.supersedes_id = w.id),
    'counterparty_status', w.counterparty_status, 'counterparty_kg', w.counterparty_kg,
    'dispute', private.dispute_thread('weighment', w.id))
  from public.weighment_observations w
  join public.manifests m on m.id = w.manifest_id join public.pools p on p.id = m.pool_id
  join public.organizations o on o.id = w.org_id join public.material_grades g on g.id = p.grade_id
  where w.share_token = p_token and length(p_token) >= 32
$$;

-- The other side confirms, or disputes with its own reading.
create or replace function public.acknowledge_weighment(p_token text, p_action text, p_their_kg numeric default null, p_note text default null) returns text
language plpgsql security definer set search_path = public, private as $$
declare v public.weighment_observations;
begin
  if p_action not in ('confirmed', 'disputed') then raise exception 'invalid action' using errcode = '22023'; end if;
  select * into v from public.weighment_observations where share_token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'weighment not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.weighment_observations n where n.supersedes_id = v.id) then
    raise exception 'this reading has been corrected; ask for the new link' using errcode = '55000';
  end if;
  if p_action = 'disputed' and (p_their_kg is null or p_their_kg < 0) then
    raise exception 'enter your own weight to dispute' using errcode = '22023';
  end if;
  update public.weighment_observations set counterparty_status = p_action::public.receipt_party_status,
    counterparty_kg = round(p_their_kg, 1), counterparty_note = left(p_note, 500), counterparty_at = now() where id = v.id;
  if p_action = 'disputed' then
    perform private.open_dispute(v.org_id, 'weighment', v.id, 'counterparty', null, round(p_their_kg - v.kg, 1), null,
      coalesce(p_note, '') || ' (their reading ' || round(p_their_kg, 1) || ' kg)');
  end if;
  return p_action;
end $$;

-- load_detail now includes each reading's two-sided status.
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
                    'evidence_path', w.evidence_path, 'party', w.party, 'observed_at', w.observed_at, 'version', w.version, 'supersedes_id', w.supersedes_id,
                    'share_token', w.share_token, 'counterparty_status', w.counterparty_status, 'counterparty_kg', w.counterparty_kg)
                    order by w.created_at) from public.weighment_observations w join public.manifests m on m.id = w.manifest_id where m.pool_id = v.id), '[]'),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'from_step', x.from_step, 'to_step', x.to_step, 'diff_kg', x.diff_kg,
                    'classification', x.classification, 'note', x.note, 'evidence_path', x.evidence_path, 'recovered_paise', x.recovered_paise,
                    'version', x.version, 'supersedes_id', x.supersedes_id, 'created_at', x.created_at) order by x.created_at)
                    from public.reconciliation_exceptions x join public.manifests m on m.id = x.manifest_id where m.pool_id = v.id), '[]'),
    'costs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'amount_paise', c.amount_paise, 'projected', c.projected, 'note', c.note)
                    order by c.created_at) from public.load_costs c where c.pool_id = v.id), '[]'));
end $$;

-- ── Owner side of disputes ──────────────────────────────────────────────────
create or replace function public.my_disputes() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', d.id, 'subject_type', d.subject_type, 'subject_id', d.subject_id, 'raised_by', d.raised_by, 'counterparty_name', d.counterparty_name,
    'status', d.status, 'disputed_kg', d.disputed_kg, 'disputed_paise', d.disputed_paise, 'reason', d.reason, 'resolution', d.resolution,
    'resolution_note', d.resolution_note, 'created_at', d.created_at,
    'receipt_token', (select r.token from public.receipts r where d.subject_type = 'receipt' and r.id = d.subject_id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('actor', e.actor, 'kind', e.kind, 'note', e.note, 'evidence_path', e.evidence_path, 'at', e.created_at)
              order by e.created_at) from public.dispute_events e where e.dispute_id = d.id), '[]'))
    order by (d.status in ('resolved', 'withdrawn')), d.created_at desc)
    from public.disputes d where d.org_id = v_org), '[]');
end $$;

create or replace function public.owner_dispute_action(p_dispute uuid, p_action text, p_note text default null, p_evidence text default null, p_resolution text default null)
returns text language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then raise exception 'your role cannot answer disputes' using errcode = '42501'; end if;
  if not exists (select 1 from public.disputes where id = p_dispute and org_id = v_org) then raise exception 'dispute not found' using errcode = 'P0002'; end if;
  if p_action = 'respond' then
    perform private.dispute_step(p_dispute, 'responded', 'owner', 'response', p_note, p_evidence);
  elsif p_action = 'evidence' then
    perform private.dispute_step(p_dispute, 'evidence_added', 'owner', 'evidence', p_note, p_evidence);
  elsif p_action = 'resolve' then
    if p_resolution not in ('accepted', 'rejected', 'corrected') then raise exception 'resolution must be accepted, rejected or corrected' using errcode = '22023'; end if;
    perform private.dispute_step(p_dispute, 'resolved', 'owner', 'resolved', p_note, p_evidence);
    update public.disputes set resolution = p_resolution, resolution_note = left(p_note, 500) where id = p_dispute;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id) values (auth.uid(), v_org, 'dispute.' || p_action, 'disputes', p_dispute);
  return p_action;
end $$;

-- ── Settlements ─────────────────────────────────────────────────────────────
-- Closing a load creates what is owed: the buyer's receivable and each supplier's payable.
create or replace function public.close_pool(p_pool uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_trader(); v public.pools := private.own_pool(p_pool, v_org);
  v_acc public.weighment_observations; v_receipt numeric; v_reserved numeric;
begin
  select w.* into v_acc from public.weighment_observations w join public.manifests m on m.id = w.manifest_id
   where m.pool_id = v.id and w.step = 'accepted' and not exists (select 1 from public.weighment_observations n where n.supersedes_id = w.id);
  if v.status <> 'dispatched' or v_acc.id is null then
    raise exception 'record the accepted weight before closing' using errcode = '55000';
  end if;
  update public.pools set status = 'closed' where id = v.id;

  insert into public.settlement_obligations (org_id, pool_id, party_name, side, amount_paise, due_date)
  select v_org, v.id, coalesce(v.buyer_name, 'Buyer'), 'receivable',
         greatest(0, round(v_acc.kg * coalesce(v.buyer_rate_paise, 0)) - (select buyer_deduction_paise from public.manifests where pool_id = v.id)),
         (v_acc.observed_at at time zone 'Asia/Kolkata')::date + coalesce(v.buyer_payment_days, 0)
  on conflict do nothing;

  select w.kg into v_receipt from public.weighment_observations w join public.manifests m on m.id = w.manifest_id
   where m.pool_id = v.id and w.step = 'supplier_receipt' and not exists (select 1 from public.weighment_observations n where n.supersedes_id = w.id);
  select sum(kg) into v_reserved from public.lot_allocations where pool_id = v.id and released_at is null;
  insert into public.settlement_obligations (org_id, pool_id, party_name, party_org_id, side, amount_paise, due_date)
  select v_org, v.id, a.supplier_name, c.org_id, 'payable',
         round(sum(a.kg * a.rate_paise) * coalesce(v_receipt / nullif(v_reserved, 0), 1)),
         (now() at time zone 'Asia/Kolkata')::date
  from public.lot_allocations a join public.pool_commitments c on c.id = a.commitment_id
  where a.pool_id = v.id and a.released_at is null and a.kind = 'commitment'
  group by a.supplier_name, c.org_id
  on conflict do nothing;
end $$;

create or replace function public.my_settlements() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(array['owner', 'manager', 'worker']::public.membership_role[]);
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', b.id, 'pool_id', b.pool_id, 'grade_code', g.code, 'party_name', b.party_name, 'side', b.side, 'amount_paise', b.amount_paise,
    'paid_paise', b.paid_paise, 'due_paise', b.due_paise, 'due_date', b.due_date, 'disputed_paise', b.disputed_paise, 'dispute_note', b.dispute_note,
    'state', b.state, 'sample', p.sample,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount_paise', s.amount_paise, 'reference', s.reference, 'paid_at', s.paid_at) order by s.paid_at)
                from public.settlement_payments s where s.obligation_id = b.id), '[]'))
    order by (b.state = 'paid'), b.due_date)
    from public.settlement_balances b join public.pools p on p.id = b.pool_id join public.material_grades g on g.id = p.grade_id
    where b.org_id = v_org), '[]');
end $$;

create or replace function public.record_settlement_payment(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader(); v_prev jsonb; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'record_settlement_payment');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  if not exists (select 1 from public.settlement_obligations where id = (p_payload ->> 'obligation_id')::uuid and org_id = v_org) then
    raise exception 'settlement not found' using errcode = 'P0002';
  end if;
  insert into public.settlement_payments (org_id, obligation_id, client_id, amount_paise, reference, paid_at, created_by)
  values (v_org, (p_payload ->> 'obligation_id')::uuid, p_idempotency_key, (p_payload ->> 'amount_paise')::bigint, p_payload ->> 'reference',
          coalesce((p_payload ->> 'paid_at')::timestamptz, now()), auth.uid())
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'record_settlement_payment', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- Disputed amounts are kept separate from what is due; they are not written off.
create or replace function public.set_settlement_dispute(p_obligation uuid, p_disputed_paise bigint, p_note text) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_trader();
begin
  update public.settlement_obligations set disputed_paise = p_disputed_paise, dispute_note = left(p_note, 500)
   where id = p_obligation and org_id = v_org and p_disputed_paise <= amount_paise;
  if not found then raise exception 'settlement not found or amount too large' using errcode = 'P0002'; end if;
  if p_disputed_paise > 0 then
    perform private.open_dispute(v_org, 'settlement', p_obligation, 'owner', null, null, p_disputed_paise, p_note);
  end if;
end $$;

-- ── Reputation ──────────────────────────────────────────────────────────────
create or replace function private.reputation_card(p_org uuid, p_days int) returns jsonb
language sql stable security definer set search_path = public as $$
  with since as (select now() - make_interval(days => p_days) as t)
  select jsonb_build_object(
    'period_days', p_days,
    -- Two-sided: the counterparty confirmed these.
    'confirmed_receipts', (select count(*) from public.receipts r, since where r.org_id = p_org and r.counterparty_status = 'confirmed' and r.updated_at > since.t),
    'confirmed_weighments', (select count(*) from public.weighment_observations w, since where w.org_id = p_org and w.counterparty_status = 'confirmed' and w.created_at > since.t),
    -- One-sided: recorded by this business only. Shown separately, never as verified.
    'self_reported_entries', (select count(*) from public.ledger_entries e, since where e.org_id = p_org and not e.sample and not e.voided and e.occurred_at > since.t
                              and not exists (select 1 from public.receipts r where r.chain_root_id = e.chain_root_id and r.counterparty_status = 'confirmed')),
    'settlements_due', (select count(*) from public.settlement_balances b, since where b.org_id = p_org and b.side = 'payable' and b.created_at > since.t),
    'settlements_on_time', (select count(*) from public.settlement_balances b, since where b.org_id = p_org and b.side = 'payable' and b.created_at > since.t
                            and b.state = 'paid' and (b.last_paid_at at time zone 'Asia/Kolkata')::date <= b.due_date),
    'disputes_total', (select count(*) from public.disputes d, since where d.org_id = p_org and d.created_at > since.t),
    'disputes_resolved', (select count(*) from public.disputes d, since where d.org_id = p_org and d.created_at > since.t and d.status = 'resolved'),
    'loads', (select count(*) from public.pools p, since where p.org_id = p_org and p.status = 'closed' and p.created_at > since.t),
    'avg_load_variance_pct', (
      select round(avg(abs(l.kg - f.kg) / nullif(f.kg, 0) * 100), 1)
      from public.pools p join public.manifests m on m.pool_id = p.id, since,
      lateral (select w.kg from public.weighment_observations w where w.manifest_id = m.id and not exists (select 1 from public.weighment_observations n where n.supersedes_id = w.id)
               order by array_position(enum_range(null::public.weigh_step), w.step) limit 1) f,
      lateral (select w.kg from public.weighment_observations w where w.manifest_id = m.id and not exists (select 1 from public.weighment_observations n where n.supersedes_id = w.id)
               order by array_position(enum_range(null::public.weigh_step), w.step) desc limit 1) l
      where p.org_id = p_org and p.status = 'closed' and p.created_at > since.t))
$$;

create or replace function public.my_reputation(p_days int default 180) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  return private.reputation_card(v_org, p_days) || jsonb_build_object('shares', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'token', s.token, 'expires_at', s.expires_at, 'revoked_at', s.revoked_at, 'created_at', s.created_at)
      order by s.created_at desc) from public.reputation_snapshots s where s.org_id = v_org), '[]'));
end $$;

-- Sharing is an explicit act by an owner/manager; the shared card is frozen at that moment.
create or replace function public.share_reputation(p_days int default 180, p_valid_days int default 30) returns text
language plpgsql security definer set search_path = public, extensions, private as $$
declare v_org uuid := private.require_org(); v_token text := encode(gen_random_bytes(16), 'hex');
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then raise exception 'your role cannot share this' using errcode = '42501'; end if;
  if p_valid_days not between 1 and 90 then raise exception 'share for 1 to 90 days' using errcode = '22023'; end if;
  insert into public.reputation_snapshots (org_id, token, period_days, card, consented_by, expires_at)
  values (v_org, v_token, p_days, private.reputation_card(v_org, p_days), auth.uid(), now() + make_interval(days => p_valid_days));
  insert into public.audit_logs (actor_id, org_id, action) values (auth.uid(), v_org, 'reputation.shared');
  return v_token;
end $$;

create or replace function public.revoke_reputation(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  update public.reputation_snapshots set revoked_at = now() where id = p_id and org_id = v_org and revoked_at is null;
  if not found then raise exception 'share not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.get_shared_reputation(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select s.card || jsonb_build_object('business_name', o.name, 'area', o.area, 'shared_at', s.created_at, 'expires_at', s.expires_at)
  from public.reputation_snapshots s join public.organizations o on o.id = s.org_id
  where s.token = p_token and length(p_token) >= 32 and s.revoked_at is null and s.expires_at > now()
$$;

-- ── Aggregate market rates ──────────────────────────────────────────────────
-- Completed months only (no real-time), no sample data, current versions only.
-- A cell is shown only with at least 10 observations from at least 5 organisations.
create or replace function private.rate_min_obs() returns int language sql immutable as $$ select 10 $$;
create or replace function private.rate_min_orgs() returns int language sql immutable as $$ select 5 $$;

create or replace function public.market_rate_aggregates(p_grade text, p_months int default 6) returns jsonb
language sql stable security definer set search_path = public, private as $$
  with obs as (
    select date_trunc('month', e.occurred_at at time zone 'Asia/Kolkata')::date as month, left(o.pincode, 2) as region,
           e.direction, e.org_id, e.rate_paise
    from public.ledger_entries e
    join public.organizations o on o.id = e.org_id
    join public.material_grades g on g.id = e.grade_id
    where g.code = p_grade and not e.sample and not e.voided
      and not exists (select 1 from public.ledger_entries n where n.supersedes_id = e.id)
      and e.occurred_at < date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
      and e.occurred_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => least(greatest(p_months, 1), 24))) at time zone 'Asia/Kolkata'
  ), cells as (
    select month, region, direction, count(*) as n, count(distinct org_id) as orgs,
           percentile_disc(0.1) within group (order by rate_paise) as p10,
           percentile_disc(0.5) within group (order by rate_paise) as median,
           percentile_disc(0.9) within group (order by rate_paise) as p90
    from obs group by month, region, direction
  )
  select coalesce(jsonb_agg(
    case when n >= private.rate_min_obs() and orgs >= private.rate_min_orgs()
      then jsonb_build_object('month', month, 'region', region, 'direction', direction, 'n', n, 'orgs', orgs,
                              'p10_paise', p10, 'median_paise', median, 'p90_paise', p90, 'suppressed', false)
      -- Suppressed: not even the exact counts are returned.
      else jsonb_build_object('month', month, 'region', region, 'direction', direction, 'suppressed', true)
    end order by month desc, region, direction), '[]')
  from cells
$$;

do $$
declare f text;
begin
  foreach f in array array['counterparty_dispute_action(text, text, text)', 'get_public_weighment(text)', 'acknowledge_weighment(text, text, numeric, text)',
                           'get_shared_reputation(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['share_weighment(uuid)', 'my_disputes()', 'owner_dispute_action(uuid, text, text, text, text)', 'my_settlements()',
                           'record_settlement_payment(uuid, jsonb)', 'set_settlement_dispute(uuid, bigint, text)', 'my_reputation(int)',
                           'share_reputation(int, int)', 'revoke_reputation(uuid)', 'market_rate_aggregates(text, int)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
