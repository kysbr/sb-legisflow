import "server-only";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionItem } from "@/lib/action-items";
import {
  DONE_CODES, averageDays, countGroups, monthStart, recentQuarters, weekRange, type BoardGroupKey, type Quarter,
} from "@/lib/board-groups";
import type { EventRow } from "@/lib/events";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StatusCode } from "@/lib/status";

/**
 * The Command Board: counts per status group, what is overdue, this week's
 * events, and what waits on other offices. Read as the signed-in user, so the
 * Vice Mayor's copy counts only the matters they may see.
 */

export type BoardMatter = {
  id: string; ltn: string; subject: string; status_code: StatusCode; target_date: string | null;
  responsible_user_id: string | null; waiting_external: boolean; days_left: number | null;
};

export type Board = {
  counts: Record<BoardGroupKey, number>;
  open: number;
  overdueMatters: BoardMatter[];
  overdueActions: ActionItem[];
  waitingMatters: BoardMatter[];
  waitingActions: ActionItem[];
  events: EventRow[];
};

/**
 * `db` lets the daily job read with the service role; `hideRestricted` then
 * leaves out restricted matters for readers who may not see them.
 */
export async function getBoard(opts: { db?: SupabaseClient; hideRestricted?: boolean } = {}): Promise<Board | null> {
  const supabase = opts.db ?? (await createClient());
  if (!supabase) return null;
  await io(); // "now" is read per request
  const now = new Date();
  const week = weekRange(now);

  const [matters, flags, finished, actions, events] = await Promise.all([
    supabase.from("matters").select("id, ltn, subject, status_code, target_date, responsible_user_id, waiting_external, access_level").limit(10000),
    supabase.from("matter_flags").select("matter_id, flag, days_left").not("flag", "is", null).limit(10000),
    supabase.from("status_history").select("matter_id").in("to_code", DONE_CODES as string[]).gte("changed_at", monthStart(now)).limit(10000),
    supabase.from("action_overview").select("*").is("completed_at", null).or("flag.eq.red,waiting_external.eq.true").limit(1000),
    supabase.from("events").select("id, type, title, starts_at, ends_at, venue, online_link, status, committee_id")
      .gte("starts_at", week.from).lt("starts_at", week.to).order("starts_at").limit(500),
  ]);

  const flagOf = new Map((flags.data ?? []).map((f) => [f.matter_id as string, f as { flag: string; days_left: number | null }]));
  const visible = ((matters.data ?? []) as (Omit<BoardMatter, "days_left"> & { access_level: string })[])
    .filter((m) => !opts.hideRestricted || m.access_level !== "restricted");
  const allowed = new Set(visible.map((m) => m.id));
  const rows = visible.map((m) => ({ ...m, days_left: flagOf.get(m.id)?.days_left ?? null }));
  const finishedIds = new Set((finished.data ?? []).map((r) => r.matter_id as string));
  const openRows = rows.filter((m) => !DONE_CODES.includes(m.status_code));
  const acts = ((actions.data ?? []) as ActionItem[]).filter((a) => allowed.has(a.matter_id));
  const byDeadline = (a: { days_left: number | null }, b: { days_left: number | null }) => (a.days_left ?? 0) - (b.days_left ?? 0);

  return {
    counts: countGroups(rows, finishedIds),
    open: openRows.length,
    overdueMatters: openRows.filter((m) => flagOf.get(m.id)?.flag === "red").sort(byDeadline),
    overdueActions: acts.filter((a) => a.flag === "red").sort(byDeadline),
    // Overdue items are already listed above, so these are the ones still in time.
    waitingMatters: openRows.filter((m) => m.waiting_external && flagOf.get(m.id)?.flag !== "red").sort((a, b) => a.ltn.localeCompare(b.ltn)),
    waitingActions: acts.filter((a) => a.waiting_external && a.flag !== "red"),
    events: ((events.data ?? []) as EventRow[]).filter((e) => e.status !== "cancelled"),
  };
}

export type QuarterIndicators = Quarter & {
  ordinances: number;
  resolutions: number;
  hearings: number;
  /** Average days from receipt to the first Approved, for matters approved in the quarter. */
  avgDays: number | null;
  approved: number;
};

/**
 * The Vice Mayor's quarterly indicators for the current quarter and the three
 * before it. An ordinance counts as enacted, and a resolution as adopted, in
 * the quarter it first reached APP (Approved).
 */
export async function getQuarterIndicators(count = 4): Promise<QuarterIndicators[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  await io();
  const now = new Date();
  const quarters = recentQuarters(now, count);
  const oldest = quarters[quarters.length - 1].from;
  const nowIso = now.toISOString();

  const [approvals, hearings] = await Promise.all([
    // Every APP ever, so a matter approved a second time is counted only once.
    supabase.from("status_history").select("matter_id, changed_at, matters(type, date_received)").eq("to_code", "APP").order("changed_at").limit(10000),
    supabase.from("events").select("starts_at").eq("type", "committee_hearing").neq("status", "cancelled")
      .gte("starts_at", oldest).lt("starts_at", nowIso).limit(10000),
  ]);

  const first = new Map<string, { at: string; type: string; received: string }>();
  for (const r of approvals.data ?? []) {
    const m = r.matters as unknown as { type: string; date_received: string } | null;
    if (!m || first.has(r.matter_id as string)) continue;
    first.set(r.matter_id as string, { at: r.changed_at as string, type: m.type, received: m.date_received });
  }
  const approved = [...first.values()];
  const inQ = (iso: string, q: Quarter) => iso >= q.from && iso < q.to;
  const at = (iso: string) => new Date(iso).toISOString();

  return quarters.map((q) => {
    const here = approved.filter((a) => inQ(at(a.at), q));
    return {
      ...q,
      ordinances: here.filter((a) => a.type === "ORD").length,
      resolutions: here.filter((a) => a.type === "RES").length,
      hearings: (hearings.data ?? []).filter((h) => inQ(at(h.starts_at as string), q)).length,
      avgDays: averageDays(here.map((a) => ({ from: a.received, to: a.at }))),
      approved: here.length,
    };
  });
}
