import "server-only";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DONE_CODES, groupCodes, monthStart } from "@/lib/board-groups";
import { STATUS_CODES, type StatusCode } from "@/lib/status";
import type { Flag, Matter } from "@/lib/types";

export type RegistryFilters = {
  q?: string;
  status?: string;
  committee?: string;
  type?: string;
  year?: string;
  flag?: string;
  /** A Command Board group, e.g. "review". */
  group?: string;
  sort?: string;
  dir?: string;
};

export type RegistryRow = Matter & { flag: Flag | null; days_left: number | null };

const SORTS = {
  received: "date_received",
  ltn: "ltn",
  target: "target_date",
  status: "status_code",
  subject: "subject",
} as const;

export type SortKey = keyof typeof SORTS;

export function readFilters(sp: Record<string, string | string[] | undefined>): RegistryFilters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  return {
    q: one("q"), status: one("status"), committee: one("committee"), type: one("type"),
    year: one("year"), flag: one("flag"), group: one("group"), sort: one("sort"), dir: one("dir"),
  };
}

/** The registry as the signed-in user may see it, filtered and sorted. */
export async function queryRegistry(f: RegistryFilters): Promise<RegistryRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const sortKey: SortKey = f.sort && f.sort in SORTS ? (f.sort as SortKey) : "received";
  let query = supabase
    .from("matters")
    .select("*")
    .order(SORTS[sortKey], { ascending: f.dir === "asc", nullsFirst: false })
    .order("ltn", { ascending: false })
    .limit(2000);

  if (f.status && STATUS_CODES.includes(f.status as StatusCode)) query = query.eq("status_code", f.status);
  const codes = f.group ? groupCodes(f.group) : null;
  if (codes) query = query.in("status_code", codes as string[]);
  if (f.group === "completed") {
    await io();
    // As on the board: only matters finished this month.
    const { data: done } = await supabase
      .from("status_history").select("matter_id").in("to_code", DONE_CODES as string[]).gte("changed_at", monthStart(new Date())).limit(10000);
    query = query.in("id", [...new Set((done ?? []).map((r) => r.matter_id as string))]);
  }
  if (f.committee) query = query.or(`lead_committee_id.eq.${uuidOrNone(f.committee)},co_committee_ids.cs.{${uuidOrNone(f.committee)}}`);
  if (f.type && /^[A-Z]{2,4}$/.test(f.type)) query = query.eq("type", f.type);
  if (f.year && /^\d{4}$/.test(f.year)) {
    query = query
      .gte("date_received", `${f.year}-01-01T00:00:00+08:00`)
      .lt("date_received", `${Number(f.year) + 1}-01-01T00:00:00+08:00`);
  }
  if (f.q) {
    // Strip characters that have meaning in PostgREST filter syntax.
    const term = f.q.replace(/[,()*%\\]/g, " ").trim();
    if (term) query = query.or(`ltn.ilike.*${term}*,subject.ilike.*${term}*,source.ilike.*${term}*`);
  }

  const { data: matters } = await query;
  if (!matters?.length) return [];

  const { data: flags } = await supabase
    .from("matter_flags")
    .select("matter_id, flag, days_left")
    .in("matter_id", matters.map((m) => m.id));
  const flagOf = new Map((flags ?? []).map((x) => [x.matter_id as string, x]));

  const rows = (matters as Matter[]).map((m) => ({
    ...m,
    flag: (flagOf.get(m.id)?.flag ?? null) as Flag | null,
    days_left: (flagOf.get(m.id)?.days_left ?? null) as number | null,
  }));
  if (!f.flag) return rows;
  return rows.filter((r) => (f.flag === "finished" ? r.flag === null : r.flag === f.flag));
}

function uuidOrNone(v: string): string {
  return /^[0-9a-f-]{36}$/i.test(v) ? v : "00000000-0000-0000-0000-000000000000";
}
