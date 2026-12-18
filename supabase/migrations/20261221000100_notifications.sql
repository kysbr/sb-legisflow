-- SB LegisFlow 360: following matters, status-change notices and email.
--
-- Following: members of a matter's lead and co-referral committees and its
-- responsible person follow it automatically. Anyone can press Follow on any
-- matter they can see, and anyone can unfollow, including automatic followers.
--
-- Email: every notification row is an email waiting to be sent. The app's
-- sender claims a batch (claim_notification_emails), sends it, and marks each
-- row sent, pending again (to retry) or failed. Outside guests of an event
-- get an email whenever the event's .ics sequence moves past the last one
-- they were sent (event_invites.emailed_sequence).

-- ---------------------------------------------------------------------------
-- Follows
-- ---------------------------------------------------------------------------

-- following = true: followed by choice; false: unfollowed (overrides automatic).
create table public.matter_follows (
  matter_id uuid not null references public.matters (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  following boolean not null,
  updated_at timestamptz not null default now(),
  primary key (matter_id, user_id)
);

alter table public.matter_follows enable row level security;
grant select on public.matter_follows to authenticated;
grant all on public.matter_follows to service_role;
create policy "own follows" on public.matter_follows for select to authenticated
  using (user_id = auth.uid());

-- Everyone who follows a matter: automatic followers plus followers by choice,
-- minus those who unfollowed. Active users only.
create function public.matter_followers(p_matter_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select lead_committee_id, co_committee_ids, responsible_user_id
    from public.matters where id = p_matter_id
  ),
  auto as (
    select cm.user_id from public.committee_members cm, m
    where cm.committee_id = m.lead_committee_id or cm.committee_id = any (m.co_committee_ids)
    union
    select responsible_user_id from m where responsible_user_id is not null
  ),
  chosen as (
    select user_id from public.matter_follows where matter_id = p_matter_id and following
  ),
  dropped as (
    select user_id from public.matter_follows where matter_id = p_matter_id and not following
  )
  select u.id from public.users u
  where u.active
    and u.id in (select user_id from auto union select user_id from chosen)
    and u.id not in (select user_id from dropped)
$$;

revoke execute on function public.matter_followers(uuid) from public, anon, authenticated;
grant execute on function public.matter_followers(uuid) to service_role;

-- Whether the signed-in user follows a matter, and whether that is automatic.
create function public.my_follow_state(p_matter_id uuid)
returns table (following boolean, automatic boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() in (select public.matter_followers(p_matter_id)),
    exists (
      select 1 from public.matters m
      where m.id = p_matter_id and (
        m.responsible_user_id = auth.uid()
        or exists (
          select 1 from public.committee_members cm
          where cm.user_id = auth.uid()
            and (cm.committee_id = m.lead_committee_id or cm.committee_id = any (m.co_committee_ids))
        )
      )
    )
  where public.can_read_matter_id(p_matter_id)
$$;

create function public.set_follow(p_matter_id uuid, p_follow boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_user() or not public.can_read_matter_id(p_matter_id) then
    raise exception 'Matter not found' using errcode = '42501';
  end if;
  insert into public.matter_follows (matter_id, user_id, following)
  values (p_matter_id, auth.uid(), p_follow)
  on conflict (matter_id, user_id) do update set following = excluded.following, updated_at = now();
end;
$$;

revoke execute on function public.my_follow_state(uuid) from public, anon;
revoke execute on function public.set_follow(uuid, boolean) from public, anon;
grant execute on function public.my_follow_state(uuid) to authenticated;
grant execute on function public.set_follow(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Status-change notices
-- ---------------------------------------------------------------------------

alter table public.notifications add column data jsonb not null default '{}'::jsonb;

-- Followers hear about every status change except their own. The first
-- statuses a matter gets when it is registered are skipped: the referral
-- notice already covers those.
create function public.notify_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.matters;
begin
  if new.from_code is null then
    return null;
  end if;
  select * into m from public.matters where id = new.matter_id;
  if m.created_at = now() then -- same transaction as the registration
    return null;
  end if;
  insert into public.notifications (user_id, type, matter_id, body, data)
  select f, 'status_changed', m.id, m.ltn || ': ' || m.subject,
    jsonb_build_object('from', new.from_code, 'to', new.to_code, 'note', new.note)
  from public.matter_followers(m.id) f
  where f is distinct from new.changed_by;
  return null;
end;
$$;

revoke execute on function public.notify_status_change() from public, anon, authenticated;

create trigger status_history_notify
  after insert on public.status_history
  for each row execute function public.notify_status_change();

-- ---------------------------------------------------------------------------
-- Email bookkeeping
-- ---------------------------------------------------------------------------

alter table public.notifications
  add column email_status text not null default 'pending'
    check (email_status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  add column email_attempts int not null default 0,
  add column email_error text,
  add column emailed_at timestamptz;

-- Notices from before email existed are not sent now.
update public.notifications set email_status = 'skipped';

create index notifications_email_pending_idx on public.notifications (created_at) where email_status = 'pending';
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- Hands the sender up to p_limit pending emails and marks them as being sent,
-- so two senders running at once never send the same one. Rows stuck in
-- 'sending' for 15 minutes (a sender that died) are handed out again.
create function public.claim_notification_emails(p_limit int default 50)
returns setof public.notifications
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
  set email_status = 'sending', email_attempts = n.email_attempts + 1, emailed_at = now()
  where n.id in (
    select id from public.notifications
    where email_status = 'pending'
       or (email_status = 'sending' and emailed_at < now() - interval '15 minutes')
    order by created_at
    limit p_limit
    for update skip locked
  )
  returning n.*
$$;

revoke execute on function public.claim_notification_emails(int) from public, anon, authenticated;
grant execute on function public.claim_notification_emails(int) to service_role;

-- Outside guests: the event sequence they were last emailed about.
alter table public.event_invites add column emailed_sequence int;
update public.event_invites i set emailed_sequence = e.sequence
from public.events e where e.id = i.event_id and i.user_id is null;

-- Each person decides whether notices also come by email.
alter table public.users add column email_notifications boolean not null default true;

create function public.set_email_notifications(p_on boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.users set email_notifications = p_on where id = auth.uid() and active
$$;

revoke execute on function public.set_email_notifications(boolean) from public, anon;
grant execute on function public.set_email_notifications(boolean) to authenticated;
