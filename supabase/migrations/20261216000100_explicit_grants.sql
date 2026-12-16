-- SB LegisFlow 360: explicit grants.
-- Newer Supabase projects no longer grant API roles access to new tables and
-- functions automatically, so every grant the app needs is spelled out here.

-- The service role (server-side scripts, seeding, cron jobs) has full access.
-- It bypasses row-level security; its key must never reach a browser.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- Helpers used inside row-level security policies, views and generated columns.
grant usage on schema public to anon, authenticated;
grant execute on function
  public.app_role(),
  public.is_active_user(),
  public.is_admin(),
  public.is_console_user(),
  public.is_backend(),
  public.can_read_matter(uuid, public.access_level),
  public.can_read_matter_id(uuid),
  public.can_read_document(uuid, uuid, public.access_level),
  public.keywords_text(text[]),
  public.manila_year(timestamptz),
  public.manila_today(),
  public.matter_flag(public.status_code, date, boolean)
to anon, authenticated;
