-- SB LegisFlow 360: functions and triggers.
-- LTN and ACT numbering, status history, audit log, publish guard, and the
-- few actions members may take (acknowledge a routing, answer an invite).

-- ---------------------------------------------------------------------------
-- Who is calling
-- ---------------------------------------------------------------------------

-- The caller's role, or null if they are not an active user.
create function public.app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select u.role from public.users u where u.id = auth.uid() and u.active
$$;

create function public.is_active_user()
returns boolean
language sql
stable
set search_path = ''
as $$ select public.app_role() is not null $$;

create function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(public.app_role() = 'admin', false) $$;

-- Admin or staff: the Secretary Console roles.
create function public.is_console_user()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(public.app_role() in ('admin', 'staff'), false) $$;

-- True for server-side work done with the service role key (seeding, cron jobs),
-- never for a browser session.
create function public.is_backend()
returns boolean
language sql
stable
set search_path = ''
as $$ select auth.uid() is null and current_user not in ('anon', 'authenticated') $$;

create function public.can_read_matter(p_matter_id uuid, p_access public.access_level)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.app_role() is null then false
    when public.app_role() = 'admin' then true
    when p_access in ('public', 'internal') then true
    else exists (
      select 1 from public.access_grants g
      where g.matter_id = p_matter_id and g.user_id = auth.uid()
    )
  end
$$;

create function public.can_read_matter_id(p_matter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.can_read_matter(m.id, m.access_level) from public.matters m where m.id = p_matter_id),
    false
  )
$$;

create function public.can_read_document(
  p_document_id uuid,
  p_matter_id uuid,
  p_access public.access_level
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.app_role() is null then false
    when public.app_role() = 'admin' then true
    when p_access = 'restricted' then exists (
      select 1 from public.access_grants g
      where g.document_id = p_document_id and g.user_id = auth.uid()
    )
    when p_matter_id is null then true
    else public.can_read_matter_id(p_matter_id)
  end
$$;

-- ---------------------------------------------------------------------------
-- Numbering: LTN-YYYY-TYPE[-ORIGIN]-NNN and ACT-YYYY-NNNN
-- ---------------------------------------------------------------------------

-- Takes the next number in a per-year sequence. The row lock held by the upsert
-- makes concurrent registrations wait, so two matters never get the same number.
create function public.next_number(p_scope text, p_year int)
returns int
language sql
security definer
set search_path = ''
as $$
  insert into public.number_counters as c (scope, year, last_value)
  values (p_scope, p_year, 1)
  on conflict (scope, year) do update set last_value = c.last_value + 1
  returning last_value
$$;

revoke execute on function public.next_number(text, int) from public, anon, authenticated;

create function public.manila_year(p_at timestamptz)
returns int
language sql
immutable
set search_path = ''
as $$ select extract(year from (p_at at time zone 'Asia/Manila'))::int $$;

create function public.matters_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  needs_origin boolean;
  yr int;
  seq int;
begin
  select t.requires_origin into needs_origin
  from public.matter_types t where t.code = new.type and t.active;
  if needs_origin is null then
    raise exception 'Unknown or inactive matter type %', new.type using errcode = '22023';
  end if;
  if needs_origin and new.origin_barangay_code is null then
    raise exception 'Matter type % needs an origin barangay', new.type using errcode = '22023';
  end if;
  if not needs_origin then
    new.origin_barangay_code := null;
  end if;

  yr := public.manila_year(new.date_received);
  -- Sequence is per year and per type; barangay ordinances count per barangay
  -- (LTN-2026-BO-MAG2-003 is the 3rd from Magais II in 2026).
  seq := public.next_number('LTN-' || new.type || coalesce('-' || new.origin_barangay_code, ''), yr);
  new.ltn := 'LTN-' || yr || '-' || new.type
    || coalesce('-' || new.origin_barangay_code, '')
    || '-' || lpad(seq::text, 3, '0');

  new.created_by := coalesce(auth.uid(), new.created_by);
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

create trigger matters_before_insert
  before insert on public.matters
  for each row execute function public.matters_before_insert();

-- The LTN stays with a matter for life, so the parts it is built from are fixed.
create function public.matters_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.ltn is distinct from old.ltn
     or new.type is distinct from old.type
     or new.origin_barangay_code is distinct from old.origin_barangay_code
     or public.manila_year(new.date_received) <> public.manila_year(old.date_received) then
    raise exception 'The LTN, matter type, origin and year received cannot be changed (%).', old.ltn
      using errcode = '42501';
  end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

create trigger matters_before_update
  before update on public.matters
  for each row execute function public.matters_before_update();

create function public.actions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  yr int := public.manila_year(now());
begin
  new.act_no := 'ACT-' || yr || '-' || lpad(public.next_number('ACT', yr)::text, 4, '0');
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;

create trigger actions_before_insert
  before insert on public.actions
  for each row execute function public.actions_before_insert();

create function public.actions_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.act_no is distinct from old.act_no or new.matter_id is distinct from old.matter_id then
    raise exception 'An action''s number and matter cannot be changed (%).', old.act_no
      using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger actions_before_update
  before update on public.actions
  for each row execute function public.actions_before_update();

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Status history
-- ---------------------------------------------------------------------------

create function public.matters_record_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status_code is distinct from old.status_code then
    insert into public.status_history (matter_id, from_code, to_code, changed_by, note)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status_code end,
      new.status_code,
      auth.uid(),
      nullif(current_setting('app.status_note', true), '')
    );
  end if;
  return null;
end;
$$;

create trigger matters_record_status
  after insert or update of status_code on public.matters
  for each row execute function public.matters_record_status();

-- Change a matter's status with a note. Runs as the caller, so row-level
-- security decides who may do it (admin, or staff on matters assigned to them).
create function public.change_matter_status(
  p_matter_id uuid,
  p_to public.status_code,
  p_note text default null
)
returns public.matters
language plpgsql
set search_path = ''
as $$
declare
  result public.matters;
begin
  perform set_config('app.status_note', coalesce(p_note, ''), true);
  update public.matters set status_code = p_to
  where id = p_matter_id
  returning * into result;
  perform set_config('app.status_note', '', true);
  if result.id is null then
    raise exception 'Matter not found, or you may not change its status' using errcode = '42501';
  end if;
  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Publishing guard
-- ---------------------------------------------------------------------------

-- Only the admin publishes, and only a final, public file with a complete QC
-- checklist. A published file cannot be swapped out; unpublish it first.
create function public.documents_guard()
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
         or new.qc_checklist is distinct from old.qc_checklist);
begin
  if (publishing or changing_publication) and not (public.is_admin() or public.is_backend()) then
    raise exception 'Only the SB Secretary can publish or unpublish documents' using errcode = '42501';
  end if;

  if publishing then
    if not new.is_final or new.access_level <> 'public' or new.file_path is null then
      raise exception 'Only a final file with access level Public can be published' using errcode = '22023';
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

  if tg_op = 'UPDATE' and old.published_at is not null and new.published_at is not null
     and (new.file_path is distinct from old.file_path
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

create trigger documents_guard
  before insert or update on public.documents
  for each row execute function public.documents_guard();

-- ---------------------------------------------------------------------------
-- Member actions
-- ---------------------------------------------------------------------------

-- Acknowledge receipt of a routing sent to me or to a committee I sit on.
-- Records who and when; it does not change the matter's official status.
create function public.acknowledge_routing(p_routing_id uuid)
returns public.routings
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.routings;
begin
  select * into r from public.routings where id = p_routing_id for update;
  -- coalesce: a committee routing has no user, and that null must count as "no".
  if r.id is null or not public.is_active_user() or not (
    coalesce(r.routed_to_user_id = auth.uid(), false)
    or exists (
      select 1 from public.committee_members cm
      where cm.committee_id = r.routed_to_committee_id and cm.user_id = auth.uid()
    )
  ) then
    raise exception 'Routing not found, or it was not sent to you' using errcode = '42501';
  end if;

  if r.acknowledged_at is null then
    update public.routings
    set acknowledged_by = auth.uid(), acknowledged_at = now()
    where id = p_routing_id
    returning * into r;
  end if;
  return r;
end;
$$;

-- Accept, decline or mark tentative an invite sent to me.
create function public.respond_to_invite(p_invite_id uuid, p_response public.invite_response)
returns public.event_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.event_invites;
begin
  if p_response = 'pending' then
    raise exception 'Choose accepted, declined or tentative' using errcode = '22023';
  end if;
  update public.event_invites
  set response = p_response, responded_at = now()
  where id = p_invite_id and user_id = auth.uid() and public.is_active_user()
  returning * into i;
  if i.id is null then
    raise exception 'Invite not found, or it was not sent to you' using errcode = '42501';
  end if;
  return i;
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------

create function public.write_audit(
  p_action text,
  p_entity text,
  p_entity_id text,
  p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb))
$$;

revoke execute on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

-- Generic row audit: inserts and deletes keep the row, updates keep only what changed.
create function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_j jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_j jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_j jsonb := coalesce(new_j, old_j);
  changes jsonb;
  act text := lower(tg_op);
  ent_id text := coalesce(
    row_j ->> 'id',
    concat_ws(':', row_j ->> 'committee_id', row_j ->> 'event_id', row_j ->> 'matter_id', row_j ->> 'user_id')
  );
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, jsonb_build_object('from', old_j -> k, 'to', new_j -> k)), '{}'::jsonb)
    into changes
    from jsonb_object_keys(new_j) k
    where k not in ('updated_at', 'search') and (old_j -> k) is distinct from (new_j -> k);
    if changes = '{}'::jsonb then
      return null;
    end if;
    if tg_table_name = 'matters' and changes ? 'status_code' then
      act := 'status_change';
    elsif tg_table_name = 'documents' and changes ? 'published_at' then
      act := case when new.published_at is null then 'unpublish' else 'publish' end;
    elsif tg_table_name = 'routings' and changes ? 'acknowledged_at' then
      act := 'acknowledge';
    elsif tg_table_name = 'event_invites' and changes ? 'response' then
      act := 'rsvp';
    end if;
  else
    changes := row_j - 'search';
    if tg_table_name = 'documents' and tg_op = 'INSERT' then
      act := case when new.published_at is not null then 'publish' else 'upload' end;
    end if;
  end if;

  perform public.write_audit(act, tg_table_name, ent_id, changes);
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'users', 'committees', 'committee_members', 'matters', 'access_grants',
    'routings', 'documents', 'actions', 'events', 'event_matters',
    'event_invites', 'comments', 'matter_types', 'barangays', 'subject_categories'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_row()',
      t || '_audit', t
    );
  end loop;
end;
$$;

-- Called by the app right after a successful sign-in.
create function public.record_sign_in()
returns void
language sql
security definer
set search_path = ''
as $$
  select public.write_audit('sign_in', 'users', auth.uid()::text, '{}'::jsonb)
  where public.is_active_user()
$$;

-- The audit log and status history are permanent records.
create function public.refuse_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is a permanent record and cannot be changed or deleted', tg_table_name
    using errcode = '42501';
end;
$$;

create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.refuse_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.refuse_change();
create trigger status_history_no_update before update or delete on public.status_history
  for each row execute function public.refuse_change();
create trigger status_history_no_truncate before truncate on public.status_history
  for each statement execute function public.refuse_change();

-- ---------------------------------------------------------------------------
-- New accounts
-- ---------------------------------------------------------------------------

-- When the admin creates an Auth account, add the matching users row. The role
-- comes from app_metadata, which only the service role can set.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, name, role, position)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'member'),
    new.raw_user_meta_data ->> 'position'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Traffic-light flags (computed, never stored)
-- ---------------------------------------------------------------------------

create function public.manila_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Manila')::date $$;

-- red: past target date; orange: due within 3 days; yellow: within 7 days;
-- black: waiting on an external office; green: on track.
-- Null for matters that are finished (Released, Archived, Closed).
create function public.matter_flag(
  p_status public.status_code,
  p_target date,
  p_waiting_external boolean
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_status in ('REL', 'ARC', 'CLS') then null
    when p_target is not null and p_target < public.manila_today() then 'red'
    when p_target is not null and p_target <= public.manila_today() + 3 then 'orange'
    when p_target is not null and p_target <= public.manila_today() + 7 then 'yellow'
    when p_waiting_external then 'black'
    else 'green'
  end
$$;

create view public.matter_flags
with (security_invoker = true)
as
select
  m.id as matter_id,
  m.ltn,
  m.status_code,
  m.target_date,
  m.waiting_external,
  public.matter_flag(m.status_code, m.target_date, m.waiting_external) as flag,
  case when m.target_date is not null then m.target_date - public.manila_today() end as days_left
from public.matters m;
