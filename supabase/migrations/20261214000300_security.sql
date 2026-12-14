-- SB LegisFlow 360: row-level security.
-- The database enforces who sees what; the UI only mirrors these rules.
--   anon (public site)  : published final public documents and reference lists only
--   member / presiding  : public + internal matters, restricted ones only if named
--   staff               : the same, plus register; update matters assigned to them
--   admin (SB Secretary): everything

-- Start from nothing, then grant table by table.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'matter_types', 'barangays', 'subject_categories', 'users', 'committees',
    'committee_members', 'matters', 'access_grants', 'status_history', 'routings',
    'documents', 'actions', 'events', 'event_matters', 'event_invites', 'comments',
    'notifications', 'audit_log', 'number_counters'
  ] loop
    -- Not FORCE: the security-definer helpers above run as the table owner and
    -- must see every row to decide access.
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reference lists: readable by everyone (the public site filters by them)
-- ---------------------------------------------------------------------------

grant select on public.matter_types, public.barangays, public.subject_categories, public.committees
  to anon, authenticated;
grant insert, update on public.matter_types, public.barangays, public.subject_categories, public.committees
  to authenticated;

create policy "everyone reads" on public.matter_types for select to anon, authenticated using (true);
create policy "admin writes" on public.matter_types for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.matter_types for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "everyone reads" on public.barangays for select to anon, authenticated using (true);
create policy "admin writes" on public.barangays for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.barangays for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "everyone reads" on public.subject_categories for select to anon, authenticated using (true);
create policy "admin writes" on public.subject_categories for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.subject_categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "everyone reads" on public.committees for select to anon, authenticated using (true);
create policy "admin writes" on public.committees for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.committees for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

-- Signed-in users see each other (names for routing and invites). The public
-- About page will get its own view with names and positions only.
grant select, insert, update on public.users to authenticated;
create policy "active users read" on public.users for select to authenticated
  using (public.is_active_user());
create policy "admin adds" on public.users for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.users for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.committee_members to authenticated;
create policy "active users read" on public.committee_members for select to authenticated
  using (public.is_active_user());
create policy "admin adds" on public.committee_members for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.committee_members for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin removes" on public.committee_members for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- The registry
-- ---------------------------------------------------------------------------

grant select, insert, update on public.matters to authenticated;
create policy "read by access level" on public.matters for select to authenticated
  using (public.can_read_matter(id, access_level));
create policy "console registers" on public.matters for insert to authenticated
  with check (public.is_console_user());
create policy "admin or assigned staff update" on public.matters for update to authenticated
  using (public.is_admin() or (public.is_console_user() and responsible_user_id = auth.uid()))
  with check (public.is_admin() or (public.is_console_user() and responsible_user_id = auth.uid()));

grant select, insert, delete on public.access_grants to authenticated;
create policy "admin or grantee reads" on public.access_grants for select to authenticated
  using (public.is_admin() or user_id = auth.uid());
create policy "admin grants" on public.access_grants for insert to authenticated with check (public.is_admin());
create policy "admin revokes" on public.access_grants for delete to authenticated using (public.is_admin());

-- Written only by trigger.
grant select on public.status_history to authenticated;
create policy "read with matter" on public.status_history for select to authenticated
  using (public.can_read_matter_id(matter_id));

grant select, insert, update on public.routings to authenticated;
create policy "read with matter" on public.routings for select to authenticated
  using (public.can_read_matter_id(matter_id));
create policy "console routes" on public.routings for insert to authenticated
  with check (public.is_console_user() and public.can_read_matter_id(matter_id));
create policy "console updates" on public.routings for update to authenticated
  using (public.is_console_user()) with check (public.is_console_user());

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------

grant select on public.documents to anon;
grant select, insert, update on public.documents to authenticated;

-- The public site sees a document only once it is final, public and published.
create policy "public reads published" on public.documents for select to anon, authenticated
  using (is_final and access_level = 'public' and published_at is not null);
create policy "read by access level" on public.documents for select to authenticated
  using (public.can_read_document(id, matter_id, access_level));
create policy "console uploads" on public.documents for insert to authenticated
  with check (
    public.is_console_user()
    and (matter_id is null or public.can_read_matter_id(matter_id))
  );
-- Staff may edit metadata; publishing itself is admin-only (documents_guard).
create policy "console updates" on public.documents for update to authenticated
  using (public.is_console_user() and public.can_read_document(id, matter_id, access_level))
  with check (public.is_console_user());

-- ---------------------------------------------------------------------------
-- Actions, calendar, comments
-- ---------------------------------------------------------------------------

grant select, insert, update on public.actions to authenticated;
create policy "read with matter" on public.actions for select to authenticated
  using (public.can_read_matter_id(matter_id));
create policy "console adds" on public.actions for insert to authenticated
  with check (public.is_console_user() and public.can_read_matter_id(matter_id));
create policy "console updates" on public.actions for update to authenticated
  using (public.is_console_user()) with check (public.is_console_user());

grant select, insert, update on public.events to authenticated;
create policy "active users read" on public.events for select to authenticated
  using (public.is_active_user());
create policy "console schedules" on public.events for insert to authenticated
  with check (public.is_console_user());
create policy "console updates" on public.events for update to authenticated
  using (public.is_console_user()) with check (public.is_console_user());

grant select, insert, delete on public.event_matters to authenticated;
create policy "read with matter" on public.event_matters for select to authenticated
  using (public.is_active_user() and public.can_read_matter_id(matter_id));
create policy "console links" on public.event_matters for insert to authenticated
  with check (public.is_console_user());
create policy "console unlinks" on public.event_matters for delete to authenticated
  using (public.is_console_user());

-- External invitees' emails are personal data: only the console and the invitee see a row.
grant select, insert, update, delete on public.event_invites to authenticated;
create policy "console or invitee reads" on public.event_invites for select to authenticated
  using (public.is_console_user() or (user_id = auth.uid() and public.is_active_user()));
create policy "console invites" on public.event_invites for insert to authenticated
  with check (public.is_console_user());
create policy "console updates" on public.event_invites for update to authenticated
  using (public.is_console_user()) with check (public.is_console_user());
create policy "console removes" on public.event_invites for delete to authenticated
  using (public.is_console_user());

-- Comments are part of the record: no edits or deletes.
grant select, insert on public.comments to authenticated;
create policy "read with matter" on public.comments for select to authenticated
  using (public.can_read_matter_id(matter_id));
create policy "write as myself" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_matter_id(matter_id));

-- ---------------------------------------------------------------------------
-- Notifications and audit
-- ---------------------------------------------------------------------------

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark own read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Only the admin reads the audit log; nobody writes to it except the triggers.
grant select on public.audit_log to authenticated;
create policy "admin reads" on public.audit_log for select to authenticated using (public.is_admin());

-- number_counters: no access from the API at all.

grant select on public.matter_flags to authenticated;

-- ---------------------------------------------------------------------------
-- Function access
-- ---------------------------------------------------------------------------

revoke execute on function public.change_matter_status(uuid, public.status_code, text) from public, anon;
revoke execute on function public.acknowledge_routing(uuid) from public, anon;
revoke execute on function public.respond_to_invite(uuid, public.invite_response) from public, anon;
revoke execute on function public.record_sign_in() from public, anon;
grant execute on function public.change_matter_status(uuid, public.status_code, text) to authenticated;
grant execute on function public.acknowledge_routing(uuid) to authenticated;
grant execute on function public.respond_to_invite(uuid, public.invite_response) to authenticated;
grant execute on function public.record_sign_in() to authenticated;

-- Trigger functions are never called directly.
revoke execute on function public.matters_before_insert() from public, anon, authenticated;
revoke execute on function public.actions_before_insert() from public, anon, authenticated;
revoke execute on function public.matters_record_status() from public, anon, authenticated;
revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
