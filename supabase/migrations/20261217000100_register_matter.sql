-- SB LegisFlow 360: the New Matter wizard in one transaction, and referral notifications.

-- Registers a matter from the 4-step wizard (Register, Upload, Assign, Route).
-- Either everything is saved or nothing is: the matter and its LTN, the routing
-- slips, and the status change to Referred (or Returned for Completion).
create function public.register_matter(p jsonb)
returns public.matters
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.matters;
  checklist jsonb := coalesce(p -> 'completeness', '{}'::jsonb);
  is_complete boolean;
  co uuid[];
  action public.required_action;
  committee_names text;
begin
  if not public.is_console_user() then
    raise exception 'Only the SB Secretary and legislative staff can register matters' using errcode = '42501';
  end if;
  if coalesce(trim(p ->> 'subject'), '') = '' or coalesce(trim(p ->> 'source'), '') = '' then
    raise exception 'Subject and source are required' using errcode = '22023';
  end if;

  is_complete := coalesce(
    (checklist ->> 'complete')::boolean
    and (checklist ->> 'signed')::boolean
    and (checklist ->> 'attachments')::boolean
    and (checklist ->> 'dated')::boolean
    and (checklist ->> 'source_identified')::boolean
    and (checklist ->> 'readable')::boolean,
    false
  );
  if not is_complete and coalesce(trim(p ->> 'missing_items'), '') = '' then
    raise exception 'Note what is missing before returning the matter for completion' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}')
  into co
  from jsonb_array_elements_text(coalesce(p -> 'co_committee_ids', '[]'::jsonb)) x
  where x::uuid is distinct from nullif(p ->> 'lead_committee_id', '')::uuid;

  action := coalesce(nullif(p ->> 'required_action', '')::public.required_action, 'review');

  insert into public.matters (
    type, subject, summary, source, contact_person, origin_barangay_code,
    date_received, received_by, attachments_count, completeness, missing_items,
    lead_committee_id, co_committee_ids, required_action, next_action,
    responsible_user_id, target_date, priority, access_level, status_code
  ) values (
    p ->> 'type',
    trim(p ->> 'subject'),
    nullif(trim(p ->> 'summary'), ''),
    trim(p ->> 'source'),
    nullif(trim(p ->> 'contact_person'), ''),
    nullif(p ->> 'origin_barangay_code', ''),
    coalesce(nullif(p ->> 'date_received', '')::timestamptz, now()),
    coalesce(nullif(p ->> 'received_by', '')::uuid, auth.uid()),
    coalesce(nullif(p ->> 'attachments_count', '')::int, 0),
    checklist,
    case when is_complete then null else trim(p ->> 'missing_items') end,
    nullif(p ->> 'lead_committee_id', '')::uuid,
    co,
    case when is_complete then action end,
    nullif(trim(p ->> 'next_action'), ''),
    nullif(p ->> 'responsible_user_id', '')::uuid,
    nullif(p ->> 'target_date', '')::date,
    coalesce(nullif(p ->> 'priority', '')::public.priority, 'normal'),
    coalesce(nullif(p ->> 'access_level', '')::public.access_level, 'internal'),
    'REC'
  )
  returning * into m;

  if not is_complete then
    perform set_config('app.status_note', 'Returned for completion. Missing: ' || m.missing_items, true);
    update public.matters set status_code = 'RTR' where id = m.id returning * into m;
  elsif m.lead_committee_id is not null then
    insert into public.routings (matter_id, routed_to_committee_id, required_action, target_date, routed_by)
    select m.id, c, action, m.target_date, auth.uid()
    from unnest(array[m.lead_committee_id] || m.co_committee_ids) c;

    select string_agg(name, ', ' order by name) into committee_names
    from public.committees where id = any (array[m.lead_committee_id] || m.co_committee_ids);
    perform set_config('app.status_note', 'Routed to ' || committee_names, true);
    update public.matters set status_code = 'REF' where id = m.id returning * into m;
  end if;
  perform set_config('app.status_note', '', true);

  return m;
end;
$$;

revoke execute on function public.register_matter(jsonb) from public, anon;
grant execute on function public.register_matter(jsonb) to authenticated, service_role;

-- In-app notice for everyone a matter is routed to: the named user, or every
-- member of the committee. Email notices come with the Members Portal.
create function public.notify_routing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, matter_id, body)
  select distinct u.id, 'new_referral', new.matter_id,
    (select m.ltn || ': ' || m.subject from public.matters m where m.id = new.matter_id)
  from public.users u
  where u.active
    and (
      u.id = new.routed_to_user_id
      or u.id in (
        select cm.user_id from public.committee_members cm
        where cm.committee_id = new.routed_to_committee_id
      )
    );
  return null;
end;
$$;

revoke execute on function public.notify_routing() from public, anon, authenticated;

create trigger routings_notify
  after insert on public.routings
  for each row execute function public.notify_routing();
