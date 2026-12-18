import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StatusCode } from "@/lib/status";
import type { Flag, Priority } from "@/lib/types";

/**
 * Action items (ACT-YYYY-NNNN) under a matter, read through the
 * action_overview view so each row carries its flag and its matter. Row-level
 * security decides which ones the signed-in user sees.
 */

export type ActionItem = {
  id: string;
  act_no: string;
  matter_id: string;
  description: string;
  owner_id: string | null;
  deadline: string | null;
  priority: Priority;
  depends_on_action_id: string | null;
  dependency: string | null;
  waiting_external: boolean;
  delay_reason: string | null;
  proof_document_id: string | null;
  completed_at: string | null;
  completed_by: string | null;
  completion_note: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_by: string | null;
  created_at: string;
  ltn: string;
  subject: string;
  status_code: StatusCode;
  flag: Flag | null;
  days_left: number | null;
};

export type ActionState = "open" | "done" | "verified";

export function actionState(a: Pick<ActionItem, "completed_at" | "verified_at">): ActionState {
  return a.verified_at ? "verified" : a.completed_at ? "done" : "open";
}

export const ACTION_VIEWS = [
  { value: "open", label: "Open" },
  { value: "review", label: "Waiting for verification" },
  { value: "verified", label: "Verified" },
  { value: "all", label: "All" },
] as const;
export type ActionView = (typeof ACTION_VIEWS)[number]["value"];

export type ActionFilter = { view?: ActionView; ownerId?: string; flag?: Flag; matterId?: string; limit?: number };

const FLAG_ORDER: Record<string, number> = { red: 0, orange: 1, yellow: 2, black: 3, green: 4 };

/** Open items first by urgency, then by deadline (no deadline last). */
export function byUrgency(a: ActionItem, b: ActionItem): number {
  const fa = a.flag ? FLAG_ORDER[a.flag] : 9;
  const fb = b.flag ? FLAG_ORDER[b.flag] : 9;
  if (fa !== fb) return fa - fb;
  if (a.deadline !== b.deadline) return a.deadline === null ? 1 : b.deadline === null ? -1 : a.deadline.localeCompare(b.deadline);
  return a.act_no.localeCompare(b.act_no);
}

export async function listActions(filter: ActionFilter = {}): Promise<ActionItem[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  let q = supabase.from("action_overview").select("*");
  switch (filter.view ?? "open") {
    case "open": q = q.is("completed_at", null); break;
    case "review": q = q.not("completed_at", "is", null).is("verified_at", null); break;
    case "verified": q = q.not("verified_at", "is", null); break;
  }
  if (filter.ownerId) q = q.eq("owner_id", filter.ownerId);
  if (filter.flag) q = q.eq("flag", filter.flag);
  if (filter.matterId) q = q.eq("matter_id", filter.matterId);
  const { data } = await q.order("deadline", { ascending: true, nullsFirst: false }).limit(filter.limit ?? 500);
  return ((data ?? []) as ActionItem[]).sort(byUrgency);
}

export async function getAction(id: string): Promise<ActionItem | null> {
  const supabase = await createClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("action_overview").select("*").eq("id", id).maybeSingle();
  return (data as ActionItem | null) ?? null;
}

/** All actions of one matter, in number order. */
export async function getMatterActions(matterId: string): Promise<ActionItem[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.from("action_overview").select("*").eq("matter_id", matterId).order("act_no");
  return (data ?? []) as ActionItem[];
}
