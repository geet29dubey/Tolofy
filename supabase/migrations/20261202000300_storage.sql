-- Private buckets. Objects are stored under '<org_id>/...' and read via signed URLs.
-- Guarded so the migration also applies to a plain Postgres used in local RLS tests.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('verification-docs', 'verification-docs', false)
      on conflict (id) do nothing;
    insert into storage.buckets (id, name, public) values ('org-media', 'org-media', false)
      on conflict (id) do nothing;

    execute $p$
      create policy org_objects_read on storage.objects for select to authenticated
      using (bucket_id in ('verification-docs', 'org-media')
             and public.is_org_member(((storage.foldername(name))[1])::uuid))
    $p$;
    execute $p$
      create policy org_objects_write on storage.objects for insert to authenticated
      with check (bucket_id in ('verification-docs', 'org-media')
                  and public.has_org_role(((storage.foldername(name))[1])::uuid,
                                          array['owner', 'manager']::public.membership_role[]))
    $p$;
  end if;
end $$;
