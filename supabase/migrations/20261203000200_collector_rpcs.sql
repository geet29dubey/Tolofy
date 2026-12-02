-- Write path for the offline sync queue. Each RPC:
--   * resolves the caller's organisation (no org id is trusted from the client),
--   * is idempotent on (user, idempotency key) and on (org, client_id),
--   * does all its writes in one transaction (the function call).

create or replace function public.current_org() returns uuid
language sql stable security definer set search_path = public as $$
  select m.org_id from public.memberships m
  where m.user_id = auth.uid() and m.deleted_at is null
  order by (m.role = 'owner') desc, m.created_at
  limit 1
$$;

create or replace function private.require_org() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.current_org();
begin
  if v is null then raise exception 'no organisation for this user' using errcode = '42501'; end if;
  return v;
end $$;

-- Returns the stored result if this key was already applied, else null.
create or replace function private.idem_get(p_key uuid, p_op text) returns jsonb
language sql stable security definer set search_path = public as $$
  select result from public.idempotency_keys where user_id = auth.uid() and key = p_key and operation = p_op
$$;
create or replace function private.idem_put(p_key uuid, p_op text, p_result jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.idempotency_keys (user_id, key, operation, result) values (auth.uid(), p_key, p_op, p_result)
  on conflict do nothing
$$;

-- ── Customers ───────────────────────────────────────────────────────────────
create or replace function public.upsert_customer(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_id uuid; v_prev jsonb;
begin
  v_prev := private.idem_get(p_idempotency_key, 'upsert_customer');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  insert into public.private_customers (org_id, client_id, name, phone_enc, kind, notes)
  values (v_org, (p_payload ->> 'client_id')::uuid, p_payload ->> 'name', private.enc(p_payload ->> 'phone'),
          coalesce(p_payload ->> 'kind', 'both'), p_payload ->> 'notes')
  on conflict (org_id, client_id) do update
    set name = excluded.name, phone_enc = excluded.phone_enc, kind = excluded.kind, notes = excluded.notes
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'upsert_customer', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- ── Ledger entry + deductions + stock + obligation + receipt, atomically ─────
create or replace function public.sync_ledger_entry(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  v_org uuid := private.require_org();
  v_prev jsonb;
  v_id uuid;
  v_old public.ledger_entries;
  v_grade uuid;
  v_dir public.trade_direction := (p_payload ->> 'direction')::public.trade_direction;
  v_weight numeric(12, 1) := round((p_payload ->> 'weight_kg')::numeric, 1);
  v_rate int := (p_payload ->> 'rate_paise')::int;
  v_wded numeric(12, 1);
  v_aded numeric;
  v_net_w numeric(12, 1);
  v_net bigint;
  v_paid bigint := coalesce((p_payload ->> 'paid_paise')::bigint, 0);
  v_customer uuid;
  v_root uuid;
  v_token text := p_payload ->> 'receipt_token';
  d jsonb;
begin
  v_prev := private.idem_get(p_idempotency_key, 'sync_ledger_entry');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  select id into v_id from public.ledger_entries where org_id = v_org and client_id = (p_payload ->> 'client_id')::uuid;
  if found then return v_id; end if;

  -- Only active grades of active materials can be traded.
  select g.id into v_grade from public.material_grades g join public.materials m on m.id = g.material_id
   where g.code = p_payload ->> 'grade_code' and g.status = 'active' and m.status = 'active';
  if v_grade is null then
    raise exception 'grade % is not tradeable', p_payload ->> 'grade_code' using errcode = '22023';
  end if;
  if v_weight is null or v_weight <= 0 then raise exception 'weight must be positive' using errcode = '22023'; end if;
  if v_rate is null or v_rate < 0 then raise exception 'rate must not be negative' using errcode = '22023'; end if;

  select coalesce(sum((x ->> 'value')::numeric) filter (where x ->> 'kind' = 'weight'), 0) / 10,
         coalesce(sum((x ->> 'value')::numeric) filter (where x ->> 'kind' = 'amount'), 0)
    into v_wded, v_aded
    from jsonb_array_elements(coalesce(p_payload -> 'deductions', '[]')) x;
  v_net_w := greatest(0, v_weight - v_wded);
  v_net := greatest(0, round(v_net_w * v_rate) - v_aded);

  if p_payload ->> 'customer_client_id' is not null then
    select id into v_customer from public.private_customers
     where org_id = v_org and client_id = (p_payload ->> 'customer_client_id')::uuid;
  end if;

  if p_payload ->> 'supersedes_client_id' is not null then
    select * into v_old from public.ledger_entries
     where org_id = v_org and client_id = (p_payload ->> 'supersedes_client_id')::uuid for update;
    if not found then raise exception 'corrected entry not found' using errcode = '23503'; end if;
  end if;
  v_root := coalesce(v_old.chain_root_id, (p_payload ->> 'client_id')::uuid);

  insert into public.ledger_entries (org_id, client_id, direction, customer_id, counterparty_name, counterparty_phone_enc,
    grade_id, weight_kg, rate_paise, net_weight_kg, net_paise, payment_mode, paid_paise, payment_ref, channel, occurred_at,
    due_date, notes, version, supersedes_id, chain_root_id, voided, sample, created_by)
  values (v_org, (p_payload ->> 'client_id')::uuid, v_dir, v_customer, p_payload ->> 'counterparty_name',
    private.enc(p_payload ->> 'counterparty_phone'), v_grade, v_weight, v_rate, v_net_w, v_net,
    (p_payload ->> 'payment_mode')::public.payment_mode, v_paid, p_payload ->> 'payment_ref',
    (p_payload ->> 'channel')::public.trade_channel, (p_payload ->> 'occurred_at')::timestamptz,
    (p_payload ->> 'due_date')::date, p_payload ->> 'notes', coalesce((p_payload ->> 'version')::int, 1), v_old.id, v_root,
    coalesce((p_payload ->> 'voided')::boolean, false), coalesce((p_payload ->> 'sample')::boolean, false), auth.uid())
  returning id into v_id;

  for d in select * from jsonb_array_elements(coalesce(p_payload -> 'deductions', '[]')) loop
    insert into public.ledger_deductions (entry_id, org_id, kind, reason_code, value)
    values (v_id, v_org, d ->> 'kind', d ->> 'reason',
            case when d ->> 'kind' = 'weight' then (d ->> 'value')::numeric / 10 else (d ->> 'value')::numeric end);
  end loop;

  -- Stock: reverse the old version's movement, then apply this one.
  if v_old.id is not null then
    insert into public.stock_movements (org_id, grade_id, delta_kg, reason, entry_id)
    values (v_org, v_old.grade_id,
            case when v_old.direction = 'buy' then -v_old.net_weight_kg else v_old.weight_kg end, 'correction_reversal', v_old.id);
  end if;
  insert into public.stock_movements (org_id, grade_id, delta_kg, reason, entry_id)
  values (v_org, v_grade, case when v_dir = 'buy' then v_net_w else -v_weight end,
          case when v_dir = 'buy' then 'purchase' else 'sale' end, v_id);

  -- Dues: one obligation per chain.
  insert into public.obligations (org_id, chain_root_id, current_entry_id, customer_id, side, amount_paise, paid_at_entry_paise, due_date)
  values (v_org, v_root, v_id, v_customer, case when v_dir = 'sell' then 'receivable' else 'payable' end, v_net, v_paid,
          (p_payload ->> 'due_date')::date)
  on conflict (chain_root_id) do update
    set current_entry_id = excluded.current_entry_id, customer_id = excluded.customer_id, side = excluded.side,
        amount_paise = excluded.amount_paise, paid_at_entry_paise = excluded.paid_at_entry_paise, due_date = excluded.due_date;

  -- Receipt: a correction needs the counterparty to confirm again.
  insert into public.receipts (org_id, token, chain_root_id, current_entry_id)
  values (v_org, v_token, v_root, v_id)
  on conflict (chain_root_id) do update
    set current_entry_id = excluded.current_entry_id, counterparty_status = 'pending';

  perform private.idem_put(p_idempotency_key, 'sync_ledger_entry', jsonb_build_object('id', v_id));
  insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
  values (auth.uid(), v_org, case when v_old.id is null then 'ledger.created' else 'ledger.corrected' end, 'ledger_entries', v_id);
  return v_id;
end $$;

-- ── Payments (partial allowed) ──────────────────────────────────────────────
create or replace function public.record_payment(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_id uuid; v_ob uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'record_payment');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  select o.id into v_ob from public.obligations o
    join public.ledger_entries e on e.chain_root_id = o.chain_root_id
   where e.org_id = v_org and e.client_id = (p_payload ->> 'entry_client_id')::uuid;
  if v_ob is null then raise exception 'entry not found for payment' using errcode = '23503'; end if;
  insert into public.payments (org_id, client_id, obligation_id, amount_paise, mode, reference, paid_at, created_by)
  values (v_org, (p_payload ->> 'client_id')::uuid, v_ob, (p_payload ->> 'amount_paise')::bigint, p_payload ->> 'mode',
          p_payload ->> 'ref', (p_payload ->> 'paid_at')::timestamptz, auth.uid())
  on conflict (org_id, client_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.payments where org_id = v_org and client_id = (p_payload ->> 'client_id')::uuid;
  end if;
  perform private.idem_put(p_idempotency_key, 'record_payment', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- ── Receipt status for my own receipts (pulled by the sync engine) ──────────
create or replace function public.my_receipt_statuses(p_tokens text[]) returns table (token text, status text)
language sql stable security definer set search_path = public as $$
  select r.token, case r.counterparty_status when 'pending' then 'private' else r.counterparty_status::text end
  from public.receipts r where r.org_id = public.current_org() and r.token = any (p_tokens)
$$;

-- ── Public receipt link (counterparty, no login) ────────────────────────────
-- Holding the 128-bit token is the permission. Returns only what is printed on
-- the receipt: never the customer list, phone numbers or other entries.
create or replace function public.get_public_receipt(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'token', r.token,
    'business_name', o.name,
    'direction', e.direction,
    'counterparty_name', e.counterparty_name,
    'grade_code', g.code, 'grade_name_en', g.name_en, 'grade_name_hi', g.name_hi,
    'weight_kg', e.weight_kg, 'net_weight_kg', e.net_weight_kg,
    'rate_paise', e.rate_paise, 'net_paise', e.net_paise,
    'deductions', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'reason', d.reason_code, 'value', d.value))
                            from public.ledger_deductions d where d.entry_id = e.id), '[]'),
    'payment_mode', e.payment_mode, 'payment_ref', e.payment_ref,
    'occurred_at', e.occurred_at, 'version', e.version, 'sample', e.sample,
    'counterparty_status', r.counterparty_status)
  from public.receipts r
  join public.ledger_entries e on e.id = r.current_entry_id
  join public.organizations o on o.id = r.org_id
  join public.material_grades g on g.id = e.grade_id
  where r.token = p_token and length(p_token) >= 32
$$;

create or replace function public.acknowledge_receipt(p_token text, p_action text, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_r public.receipts;
begin
  if p_action not in ('confirmed', 'disputed') then raise exception 'invalid action' using errcode = '22023'; end if;
  select * into v_r from public.receipts where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'receipt not found' using errcode = 'P0002'; end if;
  insert into public.receipt_acknowledgements (receipt_id, entry_id, action, note)
  values (v_r.id, v_r.current_entry_id, p_action::public.receipt_party_status, left(p_note, 500));
  update public.receipts set counterparty_status = p_action::public.receipt_party_status where id = v_r.id;
  insert into public.audit_logs (actor_kind, org_id, action, table_name, row_id, detail)
  values ('system', v_r.org_id, 'receipt.' || p_action, 'receipts', v_r.id, jsonb_build_object('via', 'public_link'));
  return p_action;
end $$;

-- ── Grants ──────────────────────────────────────────────────────────────────
revoke all on function public.current_org() from public;
revoke all on function public.upsert_customer(uuid, jsonb) from public;
revoke all on function public.sync_ledger_entry(uuid, jsonb) from public;
revoke all on function public.record_payment(uuid, jsonb) from public;
revoke all on function public.my_receipt_statuses(text[]) from public;
revoke all on function public.get_public_receipt(text) from public;
revoke all on function public.acknowledge_receipt(text, text, text) from public;
grant execute on function public.current_org() to authenticated;
grant execute on function public.upsert_customer(uuid, jsonb) to authenticated;
grant execute on function public.sync_ledger_entry(uuid, jsonb) to authenticated;
grant execute on function public.record_payment(uuid, jsonb) to authenticated;
grant execute on function public.my_receipt_statuses(text[]) to authenticated;
grant execute on function public.get_public_receipt(text) to anon, authenticated;
grant execute on function public.acknowledge_receipt(text, text, text) to anon, authenticated;
