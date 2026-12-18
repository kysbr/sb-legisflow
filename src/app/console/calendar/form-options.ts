import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/data";

/** Everything the schedule form offers: committees, people, open matters and who sits where. */
export async function getEventFormOptions() {
  const supabase = await createClient();
  const { committees, people } = await getLookups();
  if (!supabase) return { committees, people: [], matters: [], committeeMembers: {} as Record<string, string[]> };

  const [matters, members] = await Promise.all([
    supabase.from("matters").select("id, ltn, subject, lead_committee_id, co_committee_ids")
      .not("status_code", "in", "(REL,ARC,CLS)").order("ltn", { ascending: false }).limit(1000),
    supabase.from("committee_members").select("committee_id, user_id"),
  ]);
  const committeeMembers: Record<string, string[]> = {};
  for (const r of members.data ?? []) {
    (committeeMembers[r.committee_id as string] ??= []).push(r.user_id as string);
  }
  return {
    committees: committees.map((c) => ({ id: c.id, name: c.name })),
    people: people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, role: p.role, position: p.position })),
    matters: (matters.data ?? []) as { id: string; ltn: string; subject: string; lead_committee_id: string | null; co_committee_ids: string[] }[],
    committeeMembers,
  };
}
