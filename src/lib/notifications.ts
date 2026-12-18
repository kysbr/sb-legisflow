import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { STATUS, type StatusCode } from "@/lib/status";

export type Notice = {
  id: string;
  type: string;
  matter_id: string | null;
  event_id: string | null;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  matters: { ltn: string } | null;
};

const TITLES: Record<string, string> = {
  new_referral: "New referral",
  status_changed: "Status changed",
  event_invite: "Invitation",
  event_rescheduled: "Rescheduled",
  event_changed: "Event updated",
  event_cancelled: "Event cancelled",
  action_assigned: "New action item for you",
  action_done: "Action done: please verify",
};

export function noticeTitle(n: Pick<Notice, "type" | "data">): string {
  if (n.type === "deadline_reminder") {
    const stage = String(n.data.stage ?? "");
    const what = n.data.kind === "matter" ? "Target date" : "Action";
    return stage.startsWith("overdue") ? `${what} overdue` : stage === "today" ? `${what} due today` : `${what} due soon`;
  }
  if (n.type === "status_changed" && n.data.to) {
    return `Now: ${STATUS[n.data.to as StatusCode]?.memberLabel ?? String(n.data.to)}`;
  }
  return TITLES[n.type] ?? "Notice";
}

/** Where a notice leads in the Members Portal. */
export function noticeHref(n: Pick<Notice, "matters" | "event_id" | "type" | "data">): string {
  if (n.type === "action_done" && typeof n.data?.action_id === "string") return `/console/actions/${n.data.action_id}`;
  if (n.event_id) return `/members/calendar/${n.event_id}`;
  if (n.matters?.ltn) return `/members/matters/${n.matters.ltn}`;
  return "/members/notifications";
}

export async function getNotifications(limit = 100): Promise<Notice[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("notifications")
    .select("id, type, matter_id, event_id, body, data, read_at, created_at, matters(ltn)")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as Notice[];
}

/** Unread notices for the bell. Read once per request. */
export const getUnreadCount = cache(async (): Promise<number> => {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
});
