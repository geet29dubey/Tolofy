-- ID proof for collectors: the business uploads photos of an ID, Tolofy staff review it.
-- Photos sit in the private 'verification-docs' bucket under '<org_id>/id-proof/…' and are read only via
-- short-lived signed URLs. Aadhaar must be the masked version (only the last 4 digits visible).
-- An approval can be withdrawn later by reviewing the same row again as rejected.

alter table public.verifications
  add column id_type text check (id_type in ('aadhaar_masked', 'pan', 'voter_id', 'driving_licence')),
  add column back_path text,
  add column review_note text,
  add column submitted_by uuid references public.users (id);

create index verifications_org_kind_idx on public.verifications (org_id, kind, created_at desc);

-- The latest row per kind for the caller's business.
create or replace function public.my_verifications() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare v_org uuid := private.require_org();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'status', v.status, 'id_type', v.id_type,
            'submitted_at', v.created_at, 'reviewed_at', v.reviewed_at, 'review_note', v.review_note) order by v.kind)
    from (select distinct on (kind) * from public.verifications where org_id = v_org order by kind, created_at desc) v), '[]');
end $$;

-- Sends an ID for review. Photos must already be uploaded to this business's id-proof folder.
create or replace function public.submit_verification(p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare v_org uuid := private.require_org(); v_front text; v_back text; v_type text; v_last text; v_id uuid;
begin
  if not public.has_org_role(v_org, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'only the owner or a manager can send ID proof' using errcode = '42501';
  end if;
  v_type := p_payload ->> 'id_type';
  if v_type is null or v_type not in ('aadhaar_masked', 'pan', 'voter_id', 'driving_licence') then
    raise exception 'choose the kind of ID' using errcode = '22023';
  end if;
  v_front := p_payload ->> 'front_path';
  v_back := nullif(p_payload ->> 'back_path', '');
  if v_front is null or v_front not like v_org::text || '/id-proof/%' or (v_back is not null and v_back not like v_org::text || '/id-proof/%') then
    raise exception 'add a photo of the ID' using errcode = '22023';
  end if;
  select status into v_last from public.verifications where org_id = v_org and kind = 'id_proof' order by created_at desc limit 1;
  if v_last = 'submitted' then raise exception 'your ID is already being checked' using errcode = '55000'; end if;
  if v_last = 'approved' then raise exception 'your ID is already verified' using errcode = '55000'; end if;
  insert into public.verifications (org_id, kind, status, id_type, document_path, back_path, submitted_by)
  values (v_org, 'id_proof', 'submitted', v_type, v_front, v_back, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- For Tolofy staff in the SQL editor:  select private.review_verification('<id>', true, null);
-- or with a reason the business will see:  select private.review_verification('<id>', false, 'Photo is blurred');
create or replace function private.review_verification(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not p_approve and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'say why, so the business can fix it' using errcode = '22023';
  end if;
  update public.verifications set status = case when p_approve then 'approved' else 'rejected' end,
    review_note = nullif(trim(coalesce(p_note, '')), ''), reviewed_at = now(), reviewed_by = auth.uid(), updated_at = now()
  where id = p_id;
  if not found then raise exception 'verification not found' using errcode = 'P0002'; end if;
end $$;

-- Staff queue: what is waiting, oldest first, with the storage paths to open in the dashboard.
create or replace view private.pending_verifications as
  select v.id, o.name as business, v.id_type, v.document_path, v.back_path, v.created_at
  from public.verifications v join public.organizations o on o.id = v.org_id
  where v.status = 'submitted' order by v.created_at;

revoke all on function private.review_verification(uuid, boolean, text) from public;
revoke all on private.pending_verifications from public;
revoke all on function public.my_verifications() from public, anon;
grant execute on function public.my_verifications() to authenticated;
revoke all on function public.submit_verification(jsonb) from public, anon;
grant execute on function public.submit_verification(jsonb) to authenticated;
