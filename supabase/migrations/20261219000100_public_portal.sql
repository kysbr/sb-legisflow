-- SB LegisFlow 360: what the Public Portal may read.
--
-- Until now the public (anon) could select every column of a published
-- document, including internal ones such as file_path, uploaded_by and the
-- QC checklist. From here the public reads documents through
-- public_documents, which lists only published public finals, only the
-- columns the site shows, and works out each document's legal status.
-- Anon keeps column-level access to just those columns, because the view
-- runs with the caller's rights (security_invoker), so row-level security
-- still applies underneath it.

revoke select on public.documents from anon;
grant select (
  id, doc_id, title, doc_type, number, series_year, committee_id, subject_category,
  keywords, summary, date_approved, published_at, public_file_path,
  supersedes_document_id, relation, is_final, access_level, search
) on public.documents to anon;

create view public.public_documents
with (security_invoker = true)
as
select
  d.id,
  d.doc_id,
  d.title,
  d.doc_type,
  d.number,
  d.series_year,
  d.committee_id,
  d.subject_category,
  d.keywords,
  d.summary,
  d.date_approved,
  d.published_at,
  d.public_file_path,
  d.supersedes_document_id,
  d.relation,
  d.search,
  -- Enacted (ordinances), Approved (resolutions), or Amended / Repealed once
  -- a later published document says so. Repealed wins over amended.
  case
    when exists (
      select 1 from public.documents s
      where s.supersedes_document_id = d.id and s.relation = 'repeals'
        and s.is_final and s.access_level = 'public' and s.published_at is not null
    ) then 'repealed'
    when exists (
      select 1 from public.documents s
      where s.supersedes_document_id = d.id and s.relation = 'amends'
        and s.is_final and s.access_level = 'public' and s.published_at is not null
    ) then 'amended'
    when d.doc_type in ('ordinance', 'barangay_ordinance') then 'enacted'
    when d.doc_type = 'resolution' then 'approved'
    else 'published'
  end as legal_status
from public.documents d
where d.is_final and d.access_level = 'public' and d.published_at is not null;

comment on view public.public_documents is
  'Published public documents as the Public Portal shows them. Signed-in users see the same rows here: the public site never shows internal documents, whoever is viewing.';

grant select on public.public_documents to anon, authenticated, service_role;

-- The About page lists the Vice Mayor and SB members by name and position.
-- Anon sees only those four columns, and only active officials: never
-- emails, staff accounts or former members.
grant select (id, name, position, role) on public.users to anon;
create policy "public reads officials" on public.users for select to anon
  using (active and role in ('presiding_officer', 'member'));
