# SB LegisFlow 360

Legislative tracking website for the Sangguniang Bayan of Del Gallego, Camarines Sur. It is one app with three interfaces, and all three read from a single database, the Master Legislative Registry:

| Interface | Path | Who uses it |
| --- | --- | --- |
| Public Portal | `/` | Anyone, no sign-in: search and download published ordinances and resolutions |
| Secretary Console | `/console` | SB Secretary and records staff: register, route, schedule, publish |
| Members Portal | `/members` | Vice Mayor and SB members: track matters, acknowledge, RSVP |

**Stack:** Next.js (App Router) with TypeScript, Tailwind CSS and shadcn/ui, plus Supabase (Postgres, Auth, Storage, row-level security). It is hosted on Vercel.

## Running it locally

Requires Node.js 20 or later.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase project's URL and anon key
npm run dev                  # http://localhost:3000
npm test                     # database tests (runs the migrations in PGlite)
npm run seed                 # load sample data into the Supabase project in .env.local
```

## Sample accounts

`npm run seed` creates nine fictional accounts at `@sb-delgallego.test`. They all use the `SEED_PASSWORD` from `.env.local`. They are for testing only: delete them before the SB starts using the site.

| Email | Role | Lands on |
| --- | --- | --- |
| `secretary@sb-delgallego.test` | SB Secretary (admin) | `/console` |
| `records@sb-delgallego.test` | Legislative staff | `/console` |
| `vicemayor@sb-delgallego.test` | Presiding Officer | `/members` |
| `member.a@` … `member.f@sb-delgallego.test` | SB Members, each chairing one committee | `/members` |

Before a Supabase project is connected, the pages still load. They show no data, and the Console shows a reminder to connect.

## Project layout

```
src/app/(public)/   Public Portal pages
src/app/console/    Secretary Console
src/app/members/    Members Portal
src/components/     Shared UI (app shell, status badge; shadcn/ui in components/ui)
src/lib/status.ts   The fixed list of status codes and their labels
src/lib/i18n.ts     All user-facing labels (English now, Filipino later)
src/lib/supabase/   Supabase clients for server and browser
supabase/           Database migrations (see supabase/README.md)
tests/db/           Database tests
```

## Build progress

The build follows the plan in phases, one small pull request at a time.

- [x] Phase 1.1: Project skeleton, theme and the three interfaces' layouts
- [x] Phase 1.2: Database schema, LTN generator, row-level security, audit log
- [x] Phase 1.3: Seed data, sign-in and roles
- [ ] Phase 1.4: New matter wizard, registry, matter detail
- [ ] Phase 1.5: Document uploads with versions, publish flow
- [ ] Phase 1.6: Public Portal
- [ ] Phase 2: Scheduling, invites and the Members Portal
- [ ] Phase 3: Actions, deadlines, flags, dashboards and reminders

The system supports, but does not replace, legally required signatures, originals and official records.
