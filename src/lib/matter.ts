import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StatusCode } from "@/lib/status";
import type { Flag, Matter, RequiredAction } from "@/lib/types";

export type MatterDetail = {
  matter: Matter;
  flag: Flag | null;
  daysLeft: number | null;
  history: { id: number; from_code: StatusCode | null; to_code: StatusCode; changed_by: string | null; changed_at: string; note: string | null }[];
  routings: {
    id: string; routed_to_user_id: string | null; routed_to_committee_id: string | null; required_action: RequiredAction;
    target_date: string | null; routed_by: string | null; routed_at: string; acknowledged_by: string | null; acknowledged_at: string | null;
  }[];
  documents: { id: string; title: string; doc_type: string; version: number; is_final: boolean; access_level: string; file_name: string | null; uploaded_at: string; published_at: string | null }[];
  events: { id: string; type: string; title: string; starts_at: string; venue: string | null; status: string }[];
  actions: { id: string; act_no: string; description: string; owner_id: string | null; deadline: string | null; completed_at: string | null }[];
  comments: { id: string; user_id: string; body: string; created_at: string }[];
  audit: { id: number; user_id: string | null; action: string; entity: string; created_at: string; details: Record<string, unknown> }[];
};

/** Everything under one LTN, as the signed-in user may see it. Null if not found or not allowed. */
export async function getMatterDetail(ltn: string): Promise<MatterDetail | null> {
  const supabase = await createClient();
  if (!supabase || !/^LTN-\d{4}-[A-Z0-9-]+$/.test(ltn)) return null;

  const { data: matter } = await supabase.from("matters").select("*").eq("ltn", ltn).maybeSingle();
  if (!matter) return null;
  const id = matter.id as string;

  const [flag, history, routings, documents, eventLinks, actions, comments, audit] = await Promise.all([
    supabase.from("matter_flags").select("flag, days_left").eq("matter_id", id).maybeSingle(),
    supabase.from("status_history").select("id, from_code, to_code, changed_by, changed_at, note").eq("matter_id", id).order("id", { ascending: false }),
    supabase.from("routings").select("*").eq("matter_id", id).order("routed_at"),
    supabase.from("documents")
      .select("id, title, doc_type, version, is_final, access_level, file_name, uploaded_at, published_at")
      .eq("matter_id", id).order("uploaded_at", { ascending: false }),
    supabase.from("event_matters").select("events(id, type, title, starts_at, venue, status)").eq("matter_id", id),
    supabase.from("actions").select("id, act_no, description, owner_id, deadline, completed_at").eq("matter_id", id).order("act_no"),
    supabase.from("comments").select("id, user_id, body, created_at").eq("matter_id", id).order("created_at"),
    // Row-level security returns rows only to the SB Secretary.
    supabase.from("audit_log").select("id, user_id, action, entity, created_at, details")
      .or(`and(entity.eq.matters,entity_id.eq.${id}),details->>matter_id.eq.${id}`)
      .order("id", { ascending: false }).limit(100),
  ]);

  const events = (eventLinks.data ?? [])
    .map((r) => r.events as unknown as MatterDetail["events"][number] | null)
    .filter((e): e is MatterDetail["events"][number] => Boolean(e))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return {
    matter: matter as Matter,
    flag: (flag.data?.flag ?? null) as Flag | null,
    daysLeft: (flag.data?.days_left ?? null) as number | null,
    history: (history.data ?? []) as MatterDetail["history"],
    routings: (routings.data ?? []) as MatterDetail["routings"],
    documents: (documents.data ?? []) as MatterDetail["documents"],
    events,
    actions: (actions.data ?? []) as MatterDetail["actions"],
    comments: (comments.data ?? []) as MatterDetail["comments"],
    audit: (audit.data ?? []) as MatterDetail["audit"],
  };
}
