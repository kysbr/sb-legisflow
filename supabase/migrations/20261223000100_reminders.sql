-- Deadline reminders, the Secretary's daily digest and the Monday summary (Phase 3).
--
-- Once a day the app calls queue_deadline_reminders(). It adds an in-app
-- notice (type deadline_reminder), which the email sender then emails:
--   * action items remind their owner; matters remind their responsible person
--   * "soon" once when the deadline is 1 to 3 days away, "today" on the day,
--     "overdue" the day after and then once a week while still open
-- Each notice carries a reminder_key (what, which deadline, which stage), and
-- a unique index makes sure the same reminder is never queued twice, even if
-- the job runs more than once a day. Moving a deadline starts over.

create unique index notifications_reminder_key_idx
  on public.notifications ((data->>'reminder_key'))
  where type = 'deadline_reminder';

-- Which stage a deadline is in today, or null for none.
-- Overdue stages are numbered by week: overdue-0 from the day after, overdue-1
-- from a week after that, and so on.
create function public.reminder_stage(p_deadline date)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_deadline is null then null
    when p_deadline - public.manila_today() between 1 and 3 then 'soon'
    when p_deadline = public.manila_today() then 'today'
    when p_deadline < public.manila_today() then
      'overdue-' || ((public.manila_today() - p_deadline - 1) / 7)
  end
$$;

create function public.queue_deadline_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  added int;
  more int;
begin
  with due as (
    select a.id, a.act_no, a.description, a.deadline, a.owner_id, m.id as matter_id, m.ltn, m.subject,
      public.reminder_stage(a.deadline) as stage
    from public.actions a
    join public.matters m on m.id = a.matter_id
    join public.users u on u.id = a.owner_id and u.active
    where a.completed_at is null and a.deadline is not null
  )
  insert into public.notifications (user_id, type, matter_id, body, data)
  select owner_id, 'deadline_reminder', matter_id, act_no || ': ' || description,
    jsonb_build_object(
      'reminder_key', 'action:' || id || ':' || deadline || ':' || stage,
      'kind', 'action', 'stage', stage, 'deadline', deadline,
      'days_left', deadline - public.manila_today(),
      'action_id', id, 'act_no', act_no, 'description', description, 'ltn', ltn, 'subject', subject)
  from due
  where stage is not null
  on conflict ((data->>'reminder_key')) where type = 'deadline_reminder' do nothing;
  get diagnostics added = row_count;

  with due as (
    select m.id, m.ltn, m.subject, m.target_date, m.responsible_user_id, m.next_action,
      public.reminder_stage(m.target_date) as stage
    from public.matters m
    join public.users u on u.id = m.responsible_user_id and u.active
    where m.status_code not in ('REL', 'ARC', 'CLS') and m.target_date is not null
  )
  insert into public.notifications (user_id, type, matter_id, body, data)
  select responsible_user_id, 'deadline_reminder', id, ltn || ': ' || subject,
    jsonb_build_object(
      'reminder_key', 'matter:' || id || ':' || target_date || ':' || stage,
      'kind', 'matter', 'stage', stage, 'deadline', target_date,
      'days_left', target_date - public.manila_today(),
      'next_action', next_action, 'ltn', ltn, 'subject', subject)
  from due
  where stage is not null
  on conflict ((data->>'reminder_key')) where type = 'deadline_reminder' do nothing;
  get diagnostics more = row_count;

  return added + more;
end;
$$;

revoke execute on function public.queue_deadline_reminders() from public, anon, authenticated;
grant execute on function public.queue_deadline_reminders() to service_role;
revoke execute on function public.reminder_stage(date) from public, anon;
grant execute on function public.reminder_stage(date) to authenticated, service_role;

-- Jobs that must run once per period (the daily digest per day, the summary
-- per week). Inserting the row claims the run; a second insert fails.
create table public.scheduled_runs (
  job text not null,
  period text not null,
  ran_at timestamptz not null default now(),
  primary key (job, period)
);

alter table public.scheduled_runs enable row level security;
grant select, insert, delete on public.scheduled_runs to service_role;
