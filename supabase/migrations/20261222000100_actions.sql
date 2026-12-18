-- Actions and deadlines (Phase 3).
--
-- Every action item (ACT-YYYY-NNNN) sits under one matter and has an owner and
-- a deadline. The Secretary and staff add and edit them. The owner marks one
-- done, with a short note on what was done; an SB member does this through
-- complete_my_action(). Only the SB Secretary verifies a finished action, and
-- once verified only the Secretary can change it.
--
-- Flags follow the matter flags: red overdue, orange due within 3 days, yellow
-- within 7, black waiting on an external office, green on track, and none once
-- the action is done.

alter table public.actions
  add column completed_by uuid references public.users (id),
  add column completion_note text;

create index actions_open_deadline_idx on public.actions (deadline) where completed_at is null;

-- ---------------------------------------------------------------------------
-- Flags
-- ---------------------------------------------------------------------------

create function public.action_flag(p_deadline date, p_waiting_external boolean, p_completed_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_completed_at is not null then null
    when p_deadline is not null and p_deadline < public.manila_today() then 'red'
    when p_deadline is not null and p_deadline <= public.manila_today() + 3 then 'orange'
    when p_deadline is not null and p_deadline <= public.manila_today() + 7 then 'yellow'
    when p_waiting_external then 'black'
    else 'green'
  end
$$;

-- One row per action the caller may see, with its flag and its matter.
create view public.action_overview
with (security_invoker = true)
as
select
  a.id, a.act_no, a.matter_id, a.description, a.owner_id, a.deadline, a.priority,
  a.depends_on_action_id, a.dependency, a.waiting_external, a.delay_reason,
  a.proof_document_id, a.completed_at, a.completed_by, a.completion_note,
  a.verified_by, a.verified_at, a.created_by, a.created_at, a.updated_at,
  m.ltn, m.subject, m.status_code,
  public.action_flag(a.deadline, a.waiting_external, a.completed_at) as flag,
  case when a.deadline is not null and a.completed_at is null then a.deadline - public.manila_today() end as days_left
from public.actions a
join public.matters m on m.id = a.matter_id;

grant select on public.action_overview to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Rules on every insert and update
-- ---------------------------------------------------------------------------

-- Owner active, dependency on another action of the same matter, no loops.
create function public.check_action(a public.actions)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if a.owner_id is not null and not exists (select 1 from public.users where id = a.owner_id and active) then
    raise exception 'The owner must be an active user.' using errcode = '23514';
  end if;
  if a.depends_on_action_id is null then
    return;
  end if;
  if a.depends_on_action_id = a.id then
    raise exception 'An action cannot depend on itself.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.actions where id = a.depends_on_action_id and matter_id = a.matter_id) then
    raise exception 'An action can only depend on another action of the same matter.' using errcode = '23514';
  end if;
  if exists (
    with recursive chain(id, depth) as (
      select a.depends_on_action_id, 1
      union all
      select x.depends_on_action_id, c.depth + 1
      from chain c join public.actions x on x.id = c.id
      where x.depends_on_action_id is not null and c.depth < 100
    )
    select 1 from chain where id = a.id
  ) then
    raise exception 'These actions would wait on each other in a loop.' using errcode = '23514';
  end if;
end;
$$;

-- The update trigger runs as the signed-in user, so they may call it; it only
-- raises errors and changes nothing.
revoke execute on function public.check_action(public.actions) from public, anon;
grant execute on function public.check_action(public.actions) to authenticated;

create or replace function public.actions_before_insert()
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
  -- A new action starts open; it is finished and verified through updates.
  new.completed_at := null;
  new.completed_by := null;
  new.completion_note := null;
  new.verified_at := null;
  new.verified_by := null;
  perform public.check_action(new);
  return new;
end;
$$;

create or replace function public.actions_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  admin boolean := public.is_admin() or auth.uid() is null; -- null: service role or seed
begin
  if new.act_no is distinct from old.act_no or new.matter_id is distinct from old.matter_id then
    raise exception 'An action''s number and matter cannot be changed (%).', old.act_no
      using errcode = '42501';
  end if;
  if new.created_by is distinct from old.created_by then
    new.created_by := old.created_by;
  end if;

  if old.verified_at is not null and not admin then
    raise exception 'This action was verified by the SB Secretary. Only the Secretary can change it.'
      using errcode = '42501';
  end if;

  -- Done / reopened. Who and when are recorded by the database.
  if old.completed_at is null and new.completed_at is not null then
    new.completed_at := now();
    new.completed_by := auth.uid();
  elsif old.completed_at is not null and new.completed_at is null then
    new.completed_by := null;
    new.completion_note := null;
    new.verified_at := null;
    new.verified_by := null;
  else
    new.completed_at := old.completed_at;
    new.completed_by := old.completed_by;
  end if;

  -- Verified / unverified: the SB Secretary only.
  if new.verified_at is distinct from old.verified_at or new.verified_by is distinct from old.verified_by then
    if not admin then
      raise exception 'Only the SB Secretary can verify an action.' using errcode = '42501';
    end if;
    if new.verified_at is not null and old.verified_at is null then
      if new.completed_at is null then
        raise exception 'Mark the action done before verifying it.' using errcode = '23514';
      end if;
      new.verified_at := now();
      new.verified_by := auth.uid();
    elsif new.verified_at is null then
      new.verified_by := null;
    else
      new.verified_at := old.verified_at;
      new.verified_by := old.verified_by;
    end if;
  end if;

  if new.owner_id is distinct from old.owner_id or new.depends_on_action_id is distinct from old.depends_on_action_id then
    perform public.check_action(new);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- The owner marks their own action done
-- ---------------------------------------------------------------------------

create function public.complete_my_action(p_action_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.actions;
begin
  select * into a from public.actions where id = p_action_id for update;
  if a.id is null or a.owner_id is distinct from auth.uid() or not public.is_active_user() then
    raise exception 'Only the owner of an action can mark it done here.' using errcode = '42501';
  end if;
  if a.completed_at is not null then
    raise exception 'This action is already marked done.' using errcode = '23514';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Say briefly what was done.' using errcode = '23514';
  end if;
  update public.actions
  set completed_at = now(), completion_note = trim(p_note)
  where id = p_action_id;
end;
$$;

revoke execute on function public.complete_my_action(uuid, text) from public, anon;
grant execute on function public.complete_my_action(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Notices: a new owner hears about the action; the Secretary hears when
-- someone else marks one done, so it can be verified.
-- ---------------------------------------------------------------------------

create function public.notify_action()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.matters;
begin
  select * into m from public.matters where id = new.matter_id;

  if new.owner_id is not null and new.completed_at is null
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id)
     and new.owner_id is distinct from auth.uid() then
    insert into public.notifications (user_id, type, matter_id, body, data)
    values (new.owner_id, 'action_assigned', m.id, new.act_no || ': ' || new.description,
      jsonb_build_object('action_id', new.id, 'act_no', new.act_no, 'description', new.description,
        'deadline', new.deadline, 'ltn', m.ltn));
  end if;

  if tg_op = 'UPDATE' and old.completed_at is null and new.completed_at is not null then
    insert into public.notifications (user_id, type, matter_id, body, data)
    select u.id, 'action_done', m.id, new.act_no || ': ' || new.description,
      jsonb_build_object('action_id', new.id, 'act_no', new.act_no, 'description', new.description,
        'note', new.completion_note, 'by', (select name from public.users where id = new.completed_by), 'ltn', m.ltn)
    from public.users u
    where u.role = 'admin' and u.active and u.id is distinct from new.completed_by;
  end if;
  return null;
end;
$$;

revoke execute on function public.notify_action() from public, anon, authenticated;

create trigger actions_notify
  after insert or update on public.actions
  for each row execute function public.notify_action();
