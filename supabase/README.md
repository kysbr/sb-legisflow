# Database

The migrations in [`migrations/`](migrations/) build the whole Master Legislative Registry. Run them in filename order.

| File | What it creates |
| --- | --- |
| `…0100_schema.sql` | Fixed lists (roles, access levels, status codes), all tables, indexes, full-text search column |
| `…0200_functions.sql` | LTN and ACT numbering, status history, audit log, publish guard, acknowledge/RSVP functions, traffic-light flags |
| `…0300_security.sql` | Row-level security: who can read and change what |
| `…0400_reference_data.sql` | Matter type codes and the 17 subject categories |
| `20261216000100_explicit_grants.sql` | Grants for the service role and the security helper functions. Newer Supabase projects don't grant these automatically |
| `20261217000100_register_matter.sql` | `register_matter()`, which saves a wizard registration in one transaction (matter, LTN, routing slips, status), and in-app notices for new referrals |
| `20261218000100_documents_storage.sql` | The `internal-docs` (private) and `public-docs` (public) buckets, file access rules, and the stricter publish guard (public copy and complete metadata required) |
| `20261219000100_public_portal.sql` | The `public_documents` view the Public Portal reads (safe columns plus each document's legal status: enacted, approved, amended or repealed), and public access to active officials' names and positions |
| `20261220000100_scheduling.sql` | `save_event()` (an event with its matters and invitees in one step), reschedule and cancel rules (new time = rescheduled and everyone answers again; any visible change raises the .ics sequence; cancelled events are final), in-app invite notices, RSVPs closed on cancelled or held events, and event files under `events/{event id}/` |
| `20261221000100_notifications.sql` | Following matters (committee members and the responsible person follow automatically, anyone who can read a matter can follow or stop following), in-app notices to followers on every status change, the email outbox columns and `claim_notification_emails()` the sender uses, the per-user email on/off setting, and which version of an invitation each outside guest was last emailed |
| `20261222000100_actions.sql` | Action item rules: the `action_overview` view with each action's traffic-light flag, owner must be active, dependencies only within the same matter and never in a loop, who marked it done and when recorded by the database, `complete_my_action()` for owners in the Members Portal, verification by the SB Secretary only (a verified action is then locked for staff), and notices to the new owner and to the Secretary when an action is done |
| `20261223000100_reminders.sql` | `queue_deadline_reminders()`, run by the daily job: in-app and email reminders to action owners and to each matter's responsible person 1 to 3 days before the deadline, on the day, the day after and then weekly while overdue, each sent once (a unique reminder key; moving the deadline starts over). Also `scheduled_runs`, so the Secretary's daily digest and the Monday summary go out at most once per day and per week |
| `20261224000100_hearing_record.sql` | The hearing record: `save_hearing_record()` (Secretary and staff mark who was present, note others who attended and the recommendation; only for an event that has started and wasn't cancelled; saving marks it held) and `hearing_attendance()`, which gives members the names of those present without outside guests' emails |

## How the rules are enforced

| Rule | Where |
| --- | --- |
| LTN is generated, never typed | `matters_before_insert` overwrites any typed value with `LTN-YYYY-TYPE[-ORIGIN]-NNN`. NNN restarts each year, per type, and per barangay for BO |
| LTN never changes | `matters_before_update` refuses changes to the LTN, type, origin or year received |
| Every status change is recorded | `matters_record_status` writes `status_history`. Use `change_matter_status(id, code, note)` to attach a note |
| Only the Secretary publishes | `documents_guard` requires the admin role, a final file with access level Public, and all four QC items ticked |
| A published file can't be swapped | `documents_guard` locks the file, finality and access level until the document is unpublished |
| Audit log can't be edited | Triggers refuse UPDATE, DELETE and TRUNCATE on `audit_log` and `status_history`, even for the database owner |
| Files follow their document | A file in `internal-docs` can be read only by people who can read its document row. Only the admin can write to or delete from `public-docs` |
| Public sees only published finals | Anonymous visitors read documents through `public_documents`, which lists only rows where `is_final`, `access_level = 'public'` and `published_at` is set. On the `documents` table itself they may select only the columns that view uses, never `file_path`, uploader or QC fields. They can't read matters at all, and see only the name, position and role of active members and the Vice Mayor |
| Restricted means named users only | Only the admin and users listed in `access_grants` can read restricted matters and documents |
| Members respond, never change status | Members can't update matters. They use `acknowledge_routing(id)` and `respond_to_invite(id, response)` |
| Only the Secretary verifies actions | `actions_before_update` lets only the admin set or clear the verification, only on an action marked done, and refuses staff changes to a verified action. Members can't update actions; an owner marks their own action done with `complete_my_action(id, note)` |

## Roles

New accounts take their role from the Auth user's **app_metadata** `role` (`admin`, `staff`, `presiding_officer`, `member`). Only the service role can set app_metadata. An account created without a role becomes a `member`.

The role is stored twice: in `public.users.role`, which the database rules use, and in the account's app_metadata, which sits inside the signed session token. The app's proxy reads the token copy to keep non-console roles out of `/console` before any page renders. Whenever a role changes, update both. A changed role reaches the token the next time the user signs in.

## Testing

`npm test` runs every migration in PGlite, an in-process Postgres, with a small stand-in for Supabase's `auth` schema. It then checks the rules above as each role. No Docker or live project is needed.
