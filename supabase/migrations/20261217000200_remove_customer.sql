-- Removing a customer from the app. Soft delete: past entries keep their link and their receipts; the customer
-- just stops appearing in lists and pickers. Saving the customer again (same id) brings them back.
create or replace function public.remove_customer(p_idempotency_key uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_prev jsonb; v_id uuid;
begin
  v_prev := private.idem_get(p_idempotency_key, 'remove_customer');
  if v_prev is not null then return (v_prev ->> 'id')::uuid; end if;
  update public.private_customers set deleted_at = coalesce(deleted_at, now())
   where org_id = v_org and client_id = (p_payload ->> 'client_id')::uuid
  returning id into v_id;
  -- Already gone (or never reached the server): nothing to do, and not an error.
  perform private.idem_put(p_idempotency_key, 'remove_customer', jsonb_build_object('id', v_id));
  if v_id is not null then
    insert into public.audit_logs (actor_id, org_id, action, table_name, row_id)
    values (auth.uid(), v_org, 'customer.removed', 'private_customers', v_id);
  end if;
  return v_id;
end $$;
revoke all on function public.remove_customer(uuid, jsonb) from public, anon;
grant execute on function public.remove_customer(uuid, jsonb) to authenticated;

-- Saving a removed customer again brings them back.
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
    set name = excluded.name, phone_enc = excluded.phone_enc, kind = excluded.kind, notes = excluded.notes, deleted_at = null
  returning id into v_id;
  perform private.idem_put(p_idempotency_key, 'upsert_customer', jsonb_build_object('id', v_id));
  return v_id;
end $$;

-- The download also lists removed customers.
create or replace function public.my_ledger_download() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  return jsonb_build_object(
    -- Customers removed in the app (or deleted on the server) so other devices drop them too.
    'removed_customers', coalesce((select jsonb_agg(c.client_id) from public.private_customers c
                                    where c.org_id = v_org and c.deleted_at is not null), '[]'),
    'customers', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.client_id, 'name', c.name, 'phone', public.dec(c.phone_enc), 'kind', c.kind,
                                          'notes', c.notes, 'created_at', c.created_at, 'updated_at', c.updated_at) order by c.created_at)
      from public.private_customers c where c.org_id = v_org and c.deleted_at is null), '[]'),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.client_id, 'direction', e.direction, 'customer_id', c.client_id,
               'counterparty_name', e.counterparty_name, 'counterparty_phone', public.dec(e.counterparty_phone_enc),
               'grade_code', g.code, 'weight_tenths', round(e.weight_kg * 10), 'rate_paise', e.rate_paise,
               'deductions', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'reason', d.reason_code,
                                         'value', case when d.kind = 'weight' then round(d.value * 10) else round(d.value) end) order by d.created_at, d.kind desc, d.reason_code, d.value)
                                       from public.ledger_deductions d where d.entry_id = e.id), '[]'),
               'payment_mode', e.payment_mode, 'paid_paise', e.paid_paise, 'payment_ref', e.payment_ref, 'channel', e.channel,
               'occurred_at', e.occurred_at, 'due_date', e.due_date, 'notes', e.notes, 'version', e.version,
               'supersedes_id', o.client_id, 'voided', e.voided, 'sample', e.sample, 'created_at', e.created_at,
               -- One receipt link per chain; older versions keep the renamed token the app gives them.
               'receipt_token', case when r.current_entry_id = e.id then r.token else r.token || ':v' || e.version end,
               'receipt_status', case when r.current_entry_id <> e.id or r.counterparty_status = 'pending' then 'private'
                                      else r.counterparty_status::text end)
             order by e.version, e.created_at)
      from public.ledger_entries e
      join public.material_grades g on g.id = e.grade_id
      left join public.private_customers c on c.id = e.customer_id
      left join public.ledger_entries o on o.id = e.supersedes_id
      left join public.receipts r on r.chain_root_id = e.chain_root_id
      where e.org_id = v_org), '[]'),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.client_id, 'entry_id', ce.client_id, 'amount_paise', p.amount_paise,
                                          'mode', p.mode, 'ref', p.reference, 'paid_at', p.paid_at, 'created_at', p.created_at) order by p.paid_at)
      from public.payments p
      join public.obligations ob on ob.id = p.obligation_id
      join public.ledger_entries ce on ce.id = ob.current_entry_id
      where p.org_id = v_org), '[]'),
    'storefront', (
      select jsonb_build_object('id', s.id, 'slug', s.slug, 'published', s.published, 'display_name', s.display_name,
               'show_materials', s.show_materials, 'grade_codes', to_jsonb(s.grade_codes), 'zones', to_jsonb(s.zones),
               'pickup_days', to_jsonb(s.pickup_days),
               'rates', coalesce((select jsonb_object_agg(g.code, q.rate_paise) from public.rate_quotes q
                                   join public.material_grades g on g.id = q.grade_id where q.org_id = v_org and q.visibility = 'storefront'), '{}'),
               'show_phone', s.show_phone, 'phone', public.dec(s.phone_enc), 'note', s.note, 'updated_at', s.updated_at)
      from public.storefronts s where s.org_id = v_org));
end $$;

