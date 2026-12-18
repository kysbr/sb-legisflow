import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StatusCode } from "@/lib/status";
import type { Flag, RequiredAction } from "@/lib/types";

/**
 * Members Portal reads. They run as the signed-in user, so row-level security
 * decides what each person sees: internal matters for every member, restricted
 * ones only for the people named on them.
 */

export type MatterCard = {
  id: string;
  ltn: string;
  subject: string;
  status_code: StatusCode;
  target_date: string | null;
  next_action: string | null;
  lead_committee_id: string | null;
  co_committee_ids?: string[];
  updated_at: string;
  flag?: Flag | null;
  days_left?: number | null;
};

export type PendingRouting = {
  id: string;
  required_action: RequiredAction;
  routed_at: string;
  target_date: string | null;
  routed_to_user_id: string | null;
  routed_to_committee_id: string | null;
  matter: Pick<MatterCard, "id" | "ltn" | "subject" | "status_code">;
};

const CARD = "id, ltn, subject, status_code, target_date, next_action, lead_committee_id, updated_at";

/** The committees this user sits on, with their seat. */
export async function getMyCommittees(userId: string) {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("committee_members")
    .select("member_role, committees(id, name, chair_id, active)")
    .eq("user_id", userId);
  return (data ?? [])
    .map((r) => ({ role: r.member_role as string, committee: r.committees as unknown as { id: string; name: string; chair_id: string | null; active: boolean } | null }))
    .filter((r): r is { role: string; committee: { id: string; name: string; chair_id: string | null; active: boolean } } => Boolean(r.committee?.active))
    .sort((a, b) => a.committee.name.localeCompare(b.committee.name));
}

/** Routings sent to this user, or to one of their committees, that nobody has acknowledged yet. */
export async function getAwaitingAcknowledgment(userId: string, committeeIds: string[]): Promise<PendingRouting[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const to = [`routed_to_user_id.eq.${userId}`];
  if (committeeIds.length) to.push(`routed_to_committee_id.in.(${committeeIds.join(",")})`);
  const { data } = await supabase
    .from("routings")
    .select("id, required_action, routed_at, target_date, routed_to_user_id, routed_to_committee_id, matters!inner(id, ltn, subject, status_code)")
    .is("acknowledged_at", null)
    .or(to.join(","))
    .not("matters.status_code", "in", "(REL,ARC,CLS)")
    .order("routed_at", { ascending: false })
    .limit(50);
  return (data ?? []).map((r) => ({ ...r, matter: r.matters as unknown as PendingRouting["matter"] })) as PendingRouting[];
}

/** Flags for a set of matters. */
async function withFlags(rows: MatterCard[]): Promise<MatterCard[]> {
  const supabase = await createClient();
  if (!supabase || rows.length === 0) return rows;
  const { data } = await supabase.from("matter_flags").select("matter_id, flag, days_left").in("matter_id", rows.map((r) => r.id));
  const by = new Map((data ?? []).map((f) => [f.matter_id as string, f]));
  return rows.map((r) => ({ ...r, flag: (by.get(r.id)?.flag ?? null) as Flag | null, days_left: (by.get(r.id)?.days_left ?? null) as number | null }));
}

/** Open matters led or co-referred by these committees. */
export async function getCommitteeMatters(committeeIds: string[]): Promise<MatterCard[]> {
  const supabase = await createClient();
  if (!supabase || committeeIds.length === 0) return [];
  const list = committeeIds.join(",");
  const { data } = await supabase
    .from("matters")
    .select(`${CARD}, co_committee_ids`)
    .or(`lead_committee_id.in.(${list}),co_committee_ids.ov.{${list}}`)
    .not("status_code", "in", "(REL,ARC,CLS)")
    .order("target_date", { ascending: true, nullsFirst: false })
    .limit(500);
  return withFlags((data ?? []) as MatterCard[]);
}

/** The most recently changed matters this user can see. */
export async function getRecentlyUpdated(limit = 6): Promise<MatterCard[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.from("matters").select(CARD).order("updated_at", { ascending: false }).limit(limit);
  return withFlags((data ?? []) as MatterCard[]);
}

/** Committee members with their seats, for the committee page. */
export async function getCommitteeRoster(committeeIds: string[]) {
  const supabase = await createClient();
  if (!supabase || committeeIds.length === 0) return new Map<string, { user_id: string; member_role: string }[]>();
  const { data } = await supabase.from("committee_members").select("committee_id, user_id, member_role").in("committee_id", committeeIds);
  const by = new Map<string, { user_id: string; member_role: string }[]>();
  for (const r of data ?? []) {
    by.set(r.committee_id as string, [...(by.get(r.committee_id as string) ?? []), { user_id: r.user_id as string, member_role: r.member_role as string }]);
  }
  return by;
}
