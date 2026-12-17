/**
 * Runs the Supabase migrations in PGlite (Postgres in-process) with a small
 * stand-in for Supabase's auth schema and API roles, so the schema, triggers
 * and row-level security can be tested without Docker or a live project.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = join(import.meta.dirname, "..", "..", "supabase", "migrations");

// The parts of Supabase that the migrations rely on. Like newer Supabase
// projects, API roles get no automatic access to new tables or functions,
// so the migrations' own grants are what the tests exercise.
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
alter default privileges in schema public revoke execute on functions from public;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid default auth.uid(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
`;

export type Who = { role: "anon" | "authenticated" | "service_role"; userId?: string } | "postgres";

export class TestDb {
  readonly pg: PGlite;

  private constructor(pg: PGlite) {
    this.pg = pg;
  }

  static async create(): Promise<TestDb> {
    const pg = new PGlite();
    await pg.exec(SUPABASE_STUB);
    for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
      try {
        await pg.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
      } catch (e) {
        throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
      }
    }
    return new TestDb(pg);
  }

  /** Runs one statement as the given caller, the way PostgREST would. */
  async as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec("begin");
    try {
      if (who !== "postgres") {
        await this.pg.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who.userId ?? ""]);
        await this.pg.exec(`set local role ${who.role}`);
      }
      const res = await this.pg.query<T>(sql, params);
      await this.pg.exec("commit");
      return res.rows;
    } catch (e) {
      await this.pg.exec("rollback");
      throw e;
    }
  }

  /** Creates an Auth account; the trigger adds the matching public.users row. */
  async createUser(name: string, role: string, email = `${name.toLowerCase().replace(/\W+/g, ".")}@example.test`) {
    const [row] = await this.as<{ id: string }>(
      "postgres",
      `insert into auth.users (email, raw_user_meta_data, raw_app_meta_data)
       values ($1, jsonb_build_object('name', $2::text), jsonb_build_object('role', $3::text))
       returning id`,
      [email, name, role],
    );
    return row.id;
  }
}

export const user = (userId: string): Who => ({ role: "authenticated", userId });
export const anon: Who = { role: "anon" };
export const serviceRole: Who = { role: "service_role" };
