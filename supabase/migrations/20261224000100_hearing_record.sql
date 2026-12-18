-- Hearing record
--
-- - The SB Secretary or legislative staff record what happened at a hearing
--   or session: who was present, anyone else who attended (walk-ins and
--   resource persons not on the invite list) and the committee's
--   recommendation. Saving the record marks the event held.
-- - Members read the record on the event page. They see the names of those
--   present, never the email addresses of outside guests.
-- - Minutes, submissions and the notice stay ordinary event files.

alter table public.events add column others_present text;

-- ---------------------------------------------------------------------------
-- save_hearing_record(p)
--   p = { event_id, present_ids: [invite id, ...], others_present, recommendation }
-- Invites listed in present_ids are marked present, the rest absent.
-- ---------------------------------------------------------------------------

create function public.save_hearing_record(p jsonb)
returns public.events
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p ->> 'event_id')::uuid;
  v_present uuid[] := array(select jsonb_array_elements_text(coalesce(p -> 'present_ids', '[]'))::uuid);
  e public.events;
begin
  if not public.is_console_user() then
    raise exception 'Only the SB Secretary and legislative staff can record a hearing' using errcode = '42501';
  end if;

  select * into e from public.events where id = v_id;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if e.status = 'cancelled' then
    raise exception 'This event was cancelled, so there is nothing to record' using errcode = '42501';
  end if;
  if e.starts_at > now() then
    raise exception 'This event has not started yet. Record it once it has been held.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_present) x
    where not exists (select 1 from public.event_invites i where i.id = x and i.event_id = v_id)
  ) then
    raise exception 'Someone marked present is not on this event''s invite list' using errcode = '22023';
  end if;

  update public.event_invites
  set attended = (id = any (v_present))
  where event_id = v_id and attended is distinct from (id = any (v_present));

  update public.events set
    others_present = nullif(trim(p ->> 'others_present'), ''),
    recommendation = nullif(trim(p ->> 'recommendation'), ''),
    status = 'done'
  where id = v_id
  returning * into e;

  return e;
end;
$$;

revoke execute on function public.save_hearing_record(jsonb) from public, anon;
grant execute on function public.save_hearing_record(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- hearing_attendance(event_id)
-- Who was present, for anyone who can open the event. Members can't read
-- other people's invites, so this returns names only.
-- ---------------------------------------------------------------------------

create function public.hearing_attendance(p_event_id uuid)
returns table (name text, title text, is_guest boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(u.name, i.external_name, 'Guest'), u.position, i.user_id is null
  from public.event_invites i
  left join public.users u on u.id = i.user_id
  where i.event_id = p_event_id
    and i.attended
    and public.is_active_user()
  order by i.user_id is null, coalesce(u.name, i.external_name);
$$;

revoke execute on function public.hearing_attendance(uuid) from public, anon;
grant execute on function public.hearing_attendance(uuid) to authenticated;
