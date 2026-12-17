-- SB LegisFlow 360: file storage and the publish flow.
--   internal-docs (private): every uploaded file, read through short-lived signed links
--                            and only by people who may read the document row.
--   public-docs   (public) : copies of published finals only. Written by the SB Secretary.

-- Where the published copy lives in public-docs. Set on publish, cleared on unpublish.
alter table public.documents add column public_file_path text unique;

-- Same rules as before, plus: a published document needs its public copy and
-- complete metadata (number, series year, date approved), and the public copy
-- is locked while published.
create or replace function public.documents_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  publishing boolean := new.published_at is not null
    and (tg_op = 'INSERT' or old.published_at is null);
  changing_publication boolean := tg_op = 'UPDATE'
    and (new.published_at is distinct from old.published_at
         or new.published_by is distinct from old.published_by
         or new.qc_checklist is distinct from old.qc_checklist
         or new.public_file_path is distinct from old.public_file_path);
begin
  if (publishing or changing_publication or (tg_op = 'INSERT' and new.public_file_path is not null))
     and not (public.is_admin() or public.is_backend()) then
    raise exception 'Only the SB Secretary can publish or unpublish documents' using errcode = '42501';
  end if;

  if publishing then
    if not new.is_final or new.access_level <> 'public' or new.file_path is null then
      raise exception 'Only a final file with access level Public can be published' using errcode = '22023';
    end if;
    if new.public_file_path is null then
      raise exception 'Copy the file to the public bucket before publishing' using errcode = '22023';
    end if;
    if coalesce(trim(new.title), '') = '' or coalesce(trim(new.number), '') = ''
       or new.series_year is null or new.date_approved is null then
      raise exception 'Title, number, series year and date approved are needed before publishing' using errcode = '22023';
    end if;
    if not coalesce(
      (new.qc_checklist ->> 'correct_final')::boolean
      and (new.qc_checklist ->> 'complete')::boolean
      and (new.qc_checklist ->> 'signed_attested')::boolean
      and (new.qc_checklist ->> 'metadata_complete')::boolean,
      false
    ) then
      raise exception 'Every quality-check item must be ticked before publishing' using errcode = '22023';
    end if;
    new.published_by := coalesce(auth.uid(), new.published_by);
  end if;

  if new.published_at is null and new.public_file_path is not null
     and (tg_op = 'INSERT' or old.public_file_path is null) then
    raise exception 'A public copy only exists for a published document' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' and old.published_at is not null and new.published_at is not null
     and (new.file_path is distinct from old.file_path
          or new.public_file_path is distinct from old.public_file_path
          or new.is_final is distinct from old.is_final
          or new.access_level is distinct from old.access_level) then
    raise exception 'A published document''s file, finality and access level are locked; unpublish it first'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and new.matter_id is distinct from old.matter_id then
    raise exception 'A document cannot be moved to another matter' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    new.uploaded_by := coalesce(auth.uid(), new.uploaded_by);
    new.uploaded_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Buckets
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('internal-docs', 'internal-docs', false, 52428800,
   array['application/pdf', 'image/jpeg', 'image/png',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('public-docs', 'public-docs', true, 52428800, array['application/pdf'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Storage access
-- ---------------------------------------------------------------------------

-- A file in internal-docs is readable only by someone who may read its document row,
-- so restricted files stay with the SB Secretary and the people named on them.
-- A file just uploaded, before its document row is saved, is visible to console users
-- only (the upload itself reads the new object back).
create function public.can_read_file(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.file_path = p_path
      and public.can_read_document(d.id, d.matter_id, d.access_level)
  )
  or (
    public.is_console_user()
    and not exists (select 1 from public.documents d where d.file_path = p_path)
  )
$$;

grant execute on function public.can_read_file(text) to authenticated, service_role;

create policy "internal files: readable with their document"
  on storage.objects for select to authenticated
  using (bucket_id = 'internal-docs' and public.can_read_file(name));

-- Uploads go to a folder named after a matter the uploader can read.
create policy "internal files: console uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'internal-docs'
    and public.is_console_user()
    and public.can_read_matter_id(nullif(split_part(name, '/', 1), '')::uuid)
  );

-- Replacing a final that is not yet published.
create policy "internal files: console replaces"
  on storage.objects for update to authenticated
  using (bucket_id = 'internal-docs' and public.is_console_user() and public.can_read_file(name))
  with check (bucket_id = 'internal-docs' and public.is_console_user());

-- Anyone can open a published copy by its URL; only the SB Secretary writes or removes one.
create policy "public files: admin publishes"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'public-docs' and public.is_admin());

create policy "public files: admin reads for unpublishing"
  on storage.objects for select to authenticated
  using (bucket_id = 'public-docs' and public.is_admin());

create policy "public files: admin unpublishes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'public-docs' and public.is_admin());
