# Database

The migrations in [`migrations/`](migrations/) build the whole Master Legislative Registry. Run them in filename order.

| File | What it creates |
| --- | --- |
| `…0100_schema.sql` | Fixed lists (roles, access levels, status codes), all tables, indexes, full-text search column |
| `…0200_functions.sql` | LTN and ACT numbering, status history, audit log, publish guard, acknowledge/RSVP functions, traffic-light flags |
| `…0300_security.sql` | Row-level security: who can read and change what |
| `…0400_reference_data.sql` | Matter type codes and the 17 subject categories |

## How the rules are enforced

| Rule | Where |
| --- | --- |
| LTN is generated, never typed | `matters_before_insert` overwrites any typed value with `LTN-YYYY-TYPE[-ORIGIN]-NNN`. NNN restarts each year, per type, and per barangay for BO |
| LTN never changes | `matters_before_update` refuses changes to the LTN, type, origin or year received |
| Every status change is recorded | `matters_record_status` writes `status_history`. Use `change_matter_status(id, code, note)` to attach a note |
| Only the Secretary publishes | `documents_guard` requires the admin role, a final file with access level Public, and all four QC items ticked |
| A published file can't be swapped | `documents_guard` locks the file, finality and access level until the document is unpublished |
| Audit log can't be edited | Triggers refuse UPDATE, DELETE and TRUNCATE on `audit_log` and `status_history`, even for the database owner |
| Public sees only published finals | Anonymous visitors can read `documents` only where `is_final`, `access_level = 'public'` and `published_at` is set. They can't read matters at all |
| Restricted means named users only | Only the admin and users listed in `access_grants` can read restricted matters and documents |
| Members respond, never change status | Members can't update matters. They use `acknowledge_routing(id)` and `respond_to_invite(id, response)` |

## Roles

New accounts take their role from the Auth user's **app_metadata** `role` (`admin`, `staff`, `presiding_officer`, `member`). Only the service role can set app_metadata. An account created without a role becomes a `member`.

## Testing

`npm test` runs every migration in PGlite, an in-process Postgres, with a small stand-in for Supabase's `auth` schema. It then checks the rules above as each role. No Docker or live project is needed.
