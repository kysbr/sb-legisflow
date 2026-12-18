-- SB LegisFlow 360: scheduling hearings and sessions, invites and RSVPs.
--
-- - save_event() creates or edits an event with its linked matters and
--   invitees in one step.
-- - Moving an event to another date or time marks it rescheduled and asks
--   everyone to answer again. Any change people should see in their calendar
--   app (time, place, link, title, agenda, cancellation) raises the .ics
--   SEQUENCE so calendar apps replace the old entry.
-- - A cancelled event is final: schedule a new one instead.
-- - Invitees get an in-app notice when invited and when the event changes.
-- - Files for an event go in internal-docs under events/{event id}/.

-- ---------------------------------------------------------------------------
-- Reschedule and cancel rules
-- ---------------------------------------------------------------------------

create function public.events_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  time_changed boolean := new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at;
  visible_change boolean := time_changed
    or new.venue is distinct from old.venue
    or new.online_link is distinct from old.online_link
    or new.title is distinct from old.title
    or new.agenda is distinct from old.agenda
    or new.status is distinct from old.status;
begin
  if old.status = 'cancelled' then
    raise exception 'This event was cancelled and cannot be changed. Schedule a new one instead.'
      using errcode = '42501';
  end if;
  if time_changed and new.status = old.status and old.status in ('scheduled', 'rescheduled') then
    new.status := 'rescheduled';
  end if;
  -- Only the database sets the sequence.
  new.sequence := old.sequence + case when visible_change then 1 else 0 end;
  return new;
end;
$$;

create trigger events_before_update
  before update on public.events
  for each row execute function public.events_before_update();

-- A new date or time: earlier answers no longer hold, so everyone answers again,
-- and every invitee with an account is told about the change.
create function public.events_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  time_changed boolean := new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at;
  kind text;
begin
  if time_changed and new.status <> 'cancelled' then
    update public.event_invites
    set response = 'pending', responded_at = null
    where event_id = new.id and response <> 'pending';
  end if;

  kind := case
    when new.status = 'cancelled' and old.status <> 'cancelled' then 'event_cancelled'
    when time_changed then 'event_rescheduled'
    when new.venue is distinct from old.venue or new.online_link is distinct from old.online_link then 'event_changed'
  end;
  if kind is not null then
    insert into public.notifications (user_id, type, event_id, body)
    select i.user_id, kind, new.id, new.title
    from public.event_invites i
    join public.users u on u.id = i.user_id and u.active
    where i.event_id = new.id;
  end if;
  return null;
end;
$$;

create trigger events_after_update
  after update on public.events
  for each row execute function public.events_after_update();

create function public.notify_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, event_id, body)
  select new.user_id, 'event_invite', new.event_id, e.title
  from public.events e
  join public.users u on u.id = new.user_id and u.active
  where e.id = new.event_id and e.status <> 'cancelled';
  return null;
end;
$$;

create trigger event_invites_notify
  after insert on public.event_invites
  for each row when (new.user_id is not null)
  execute function public.notify_invite();

revoke execute on function public.events_before_update() from public, anon, authenticated;
revoke execute on function public.events_after_update() from public, anon, authenticated;
revoke execute on function public.notify_invite() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RSVPs only for events that are still on
-- ---------------------------------------------------------------------------

create or replace function public.respond_to_invite(p_invite_id uuid, p_response public.invite_response)
returns public.event_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.event_invites;
  st public.event_status;
begin
  if p_response = 'pending' then
    raise exception 'Choose accepted, declined or tentative' using errcode = '22023';
  end if;
  select e.status into st
  from public.event_invites x join public.events e on e.id = x.event_id
  where x.id = p_invite_id and x.user_id = auth.uid();
  if st in ('cancelled', 'done') then
    raise exception 'This event is %; answers are closed', st using errcode = '42501';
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
-- Create or edit an event with its matters and invitees
-- ---------------------------------------------------------------------------

-- p: { id?, type, title, starts_at, ends_at?, venue?, online_link?, agenda?,
--      committee_id?, matter_ids: [uuid], user_ids: [uuid],
--      externals: [{ name, email }] }
-- Runs as the caller, so row-level security still applies to every row.
create function public.save_event(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_matters uuid[] := array(select jsonb_array_elements_text(coalesce(p -> 'matter_ids', '[]'))::uuid);
  v_users uuid[] := array(select jsonb_array_elements_text(coalesce(p -> 'user_ids', '[]'))::uuid);
  v_ext jsonb := coalesce(p -> 'externals', '[]');
  v_emails text[] := array(select lower(trim(x ->> 'email')) from jsonb_array_elements(coalesce(p -> 'externals', '[]')) x);
begin
  if not public.is_console_user() then
    raise exception 'Only the SB Secretary and legislative staff can schedule events' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Check the email addresses of the outside invitees' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.events (type, title, starts_at, ends_at, venue, online_link, agenda, committee_id, created_by)
    values (
      (p ->> 'type')::public.event_type, p ->> 'title', (p ->> 'starts_at')::timestamptz,
      nullif(p ->> 'ends_at', '')::timestamptz, nullif(p ->> 'venue', ''), nullif(p ->> 'online_link', ''),
      nullif(p ->> 'agenda', ''), nullif(p ->> 'committee_id', '')::uuid, auth.uid()
    )
    returning id into v_id;
  else
    update public.events set
      type = (p ->> 'type')::public.event_type,
      title = p ->> 'title',
      starts_at = (p ->> 'starts_at')::timestamptz,
      ends_at = nullif(p ->> 'ends_at', '')::timestamptz,
      venue = nullif(p ->> 'venue', ''),
      online_link = nullif(p ->> 'online_link', ''),
      agenda = nullif(p ->> 'agenda', ''),
      committee_id = nullif(p ->> 'committee_id', '')::uuid
    where id = v_id;
    if not found then
      raise exception 'Event not found' using errcode = 'P0002';
    end if;
  end if;

  delete from public.event_matters where event_id = v_id and matter_id <> all (v_matters);
  insert into public.event_matters (event_id, matter_id)
  select v_id, m from unnest(v_matters) m
  on conflict do nothing;

  delete from public.event_invites
  where event_id = v_id and user_id is not null and user_id <> all (v_users);
  insert into public.event_invites (event_id, user_id)
  select v_id, u from unnest(v_users) u
  on conflict (event_id, user_id) where user_id is not null do nothing;

  delete from public.event_invites
  where event_id = v_id and user_id is null and lower(external_email) <> all (v_emails);
  insert into public.event_invites (event_id, external_name, external_email)
  select v_id, nullif(trim(x ->> 'name'), ''), lower(trim(x ->> 'email'))
  from jsonb_array_elements(v_ext) x
  on conflict (event_id, lower(external_email)) where external_email is not null
  do update set external_name = excluded.external_name;

  return v_id;
end;
$$;

revoke execute on function public.save_event(jsonb) from public, anon;
grant execute on function public.save_event(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Event files
-- ---------------------------------------------------------------------------

-- Console users upload into a matter's folder ({matter id}/...) or an event's
-- folder (events/{event id}/...). Any other path is refused.
drop policy "internal files: console uploads" on storage.objects;
create policy "internal files: console uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'internal-docs'
    and public.is_console_user()
    and case
      when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.can_read_matter_id(split_part(name, '/', 1)::uuid)
      when split_part(name, '/', 1) = 'events'
        and split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then exists (select 1 from public.events e where e.id = split_part(name, '/', 2)::uuid)
      else false
    end
  );

create index documents_event_idx on public.documents (event_id) where event_id is not null;
