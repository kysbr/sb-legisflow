import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { STATUS, type StatusCode } from "@/lib/status";
import { emailConfigured, sendEmail } from "./send";
import { renderEmail, type EmailEvent, type EmailInput, type ReminderItem } from "./templates";

/**
 * Sends queued emails: notices to SB members and staff (one per notification
 * row) and invitations or updates to outside guests of events. It runs right
 * after the action that queued them, and once a day as a safety net
 * (/api/cron/email). Without RESEND_API_KEY nothing is sent and notices wait.
 */

const MAX_ATTEMPTS = 3;
const MAX_AGE_MS = 3 * 24 * 3600_000; // older notices are not emailed late
const PAUSE_MS = 600; // Resend allows about 2 emails a second

type Result = { sent: number; failed: number; skipped: number };

export function appUrl(): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

const whenFmt = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

type Db = NonNullable<ReturnType<typeof createServiceClient>>;
type EventRecord = {
  id: string; title: string; starts_at: string; ends_at: string | null; venue: string | null; online_link: string | null;
  agenda: string | null; status: string; sequence: number;
};

async function loadEvents(db: Db, ids: string[]): Promise<Map<string, EmailEvent>> {
  if (ids.length === 0) return new Map();
  const [events, links] = await Promise.all([
    db.from("events").select("id, title, starts_at, ends_at, venue, online_link, agenda, status, sequence").in("id", ids),
    db.from("event_matters").select("event_id, matters(ltn, subject)").in("event_id", ids),
  ]);
  const matters = new Map<string, { ltn: string; subject: string }[]>();
  for (const l of links.data ?? []) {
    const m = l.matters as unknown as { ltn: string; subject: string } | null;
    if (m) matters.set(l.event_id as string, [...(matters.get(l.event_id as string) ?? []), m]);
  }
  return new Map(((events.data ?? []) as EventRecord[]).map((e) => [e.id, {
    id: e.id, title: e.title, startsAt: e.starts_at, endsAt: e.ends_at, venue: e.venue, onlineLink: e.online_link,
    agenda: e.agenda, status: e.status, sequence: e.sequence,
    when: whenFmt.format(new Date(e.starts_at)),
    matters: matters.get(e.id) ?? [],
    url: `${appUrl()}/members/calendar/${e.id}`,
  }]));
}

const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));
const dayFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "long", day: "numeric", year: "numeric" });
/** "Mon, January 5, 2027" from a yyyy-mm-dd date, or null. */
const dateLabel = (d: unknown) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? dayFmt.format(new Date(`${d}T12:00:00+08:00`)) : null);
/** A queued reminder notice's data, ready for the email. */
export function reminderItem(d: Record<string, unknown>): ReminderItem {
  const stage = String(d.stage ?? "");
  return {
    kind: d.kind === "matter" ? "matter" : "action",
    stage: stage.startsWith("overdue") ? "overdue" : stage === "today" ? "today" : "soon",
    daysLeft: Number(d.days_left ?? 0),
    deadline: dateLabel(d.deadline) ?? String(d.deadline),
    ltn: String(d.ltn ?? ""),
    subject: String(d.subject ?? ""),
    actNo: d.act_no ? String(d.act_no) : undefined,
    description: d.description ? String(d.description) : undefined,
    nextAction: (d.next_action as string | null) ?? null,
  };
}

const label = (code: unknown) => STATUS[code as StatusCode]?.memberLabel ?? String(code);

export async function processOutbox(): Promise<Result> {
  const result: Result = { sent: 0, failed: 0, skipped: 0 };
  const db = createServiceClient();
  if (!db || !emailConfigured()) return result;

  // 1. Notices to people with accounts.
  const { data: batch } = await db.rpc("claim_notification_emails", { p_limit: 50 });
  const notices = (batch ?? []) as {
    id: string; user_id: string; type: string; matter_id: string | null; event_id: string | null;
    data: Record<string, unknown>; created_at: string; email_attempts: number;
  }[];
  if (notices.length) {
    const [users, matters, events] = await Promise.all([
      db.from("users").select("id, name, email, active, email_notifications, role").in("id", [...new Set(notices.map((n) => n.user_id))]),
      db.from("matters").select("id, ltn, subject").in("id", [...new Set(notices.map((n) => n.matter_id).filter(Boolean))] as string[]),
      loadEvents(db, [...new Set(notices.map((n) => n.event_id).filter(Boolean))] as string[]),
    ]);
    const userOf = new Map((users.data ?? []).map((u) => [u.id as string, u]));
    const matterOf = new Map((matters.data ?? []).map((m) => [m.id as string, m]));

    for (const n of notices) {
      const mark = (email_status: string, email_error: string | null = null) =>
        db.from("notifications").update({ email_status, email_error }).eq("id", n.id);
      const u = userOf.get(n.user_id);
      const m = n.matter_id ? matterOf.get(n.matter_id) : undefined;
      const e = n.event_id ? events.get(n.event_id) : undefined;

      let input: EmailInput | null = null;
      if (n.type === "new_referral" && m) {
        input = { kind: "new_referral", name: u?.name, appUrl: appUrl(), ltn: m.ltn, subject: m.subject };
      } else if (n.type === "status_changed" && m) {
        input = { kind: "status_changed", name: u?.name, appUrl: appUrl(), ltn: m.ltn, subject: m.subject,
          from: label(n.data.from), to: label(n.data.to), note: (n.data.note as string | null) ?? null };
      } else if (n.type === "action_assigned" && m) {
        input = { kind: "action_assigned", name: u?.name, appUrl: appUrl(), ltn: m.ltn, subject: m.subject,
          actNo: String(n.data.act_no), description: String(n.data.description), deadline: dateLabel(n.data.deadline) };
      } else if (n.type === "action_done" && m) {
        input = { kind: "action_done", name: u?.name, appUrl: appUrl(), ltn: m.ltn, subject: m.subject,
          actNo: String(n.data.act_no), description: String(n.data.description), actionId: String(n.data.action_id),
          by: (n.data.by as string | null) ?? null, note: (n.data.note as string | null) ?? null };
      } else if (n.type === "deadline_reminder" && m) {
        const item = reminderItem(n.data);
        const isConsole = u?.role === "admin" || u?.role === "staff";
        const link = item.kind === "action" && isConsole
          ? `${appUrl()}/console/actions/${String(n.data.action_id)}`
          : `${appUrl()}/${isConsole ? "console" : "members"}/matters/${m.ltn}`;
        input = { kind: "deadline_reminder", name: u?.name, link, item };
      } else if (["event_invite", "event_rescheduled", "event_changed", "event_cancelled"].includes(n.type) && e) {
        input = { kind: n.type as "event_invite", name: u?.name ?? null, appUrl: appUrl(), event: e };
      }

      if (!input || !u?.active || !u.email_notifications || !u.email || Date.now() - Date.parse(n.created_at) > MAX_AGE_MS) {
        await mark("skipped");
        result.skipped++;
        continue;
      }
      const sent = await sendEmail({ to: u.email, ...renderEmail(input) });
      if (sent.ok) {
        await mark("sent");
        result.sent++;
      } else {
        await mark(n.email_attempts >= MAX_ATTEMPTS ? "failed" : "pending", sent.error);
        result.failed++;
      }
      await pause();
    }
  }

  // 2. Outside guests: send when the event changed since their last email.
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data: guests } = await db
    .from("event_invites")
    .select("id, external_name, external_email, emailed_sequence, events!inner(id, sequence, status, starts_at)")
    .is("user_id", null)
    .not("external_email", "is", null)
    .gte("events.starts_at", since)
    .limit(200);
  const due = (guests ?? []).filter((g) => {
    const ev = g.events as unknown as { sequence: number };
    return g.emailed_sequence !== ev.sequence;
  });
  if (due.length) {
    const events = await loadEvents(db, [...new Set(due.map((g) => (g.events as unknown as { id: string }).id))]);
    for (const g of due) {
      const ev = g.events as unknown as { id: string; sequence: number; status: string };
      // Claim: only one sender moves the sequence forward.
      const claim = db.from("event_invites").update({ emailed_sequence: ev.sequence }).eq("id", g.id);
      const { data: claimed } = await (g.emailed_sequence === null
        ? claim.is("emailed_sequence", null)
        : claim.eq("emailed_sequence", g.emailed_sequence)
      ).select("id");
      if (!claimed?.length) continue;

      const e = events.get(ev.id);
      // A guest added after the event was cancelled needs no email.
      if (!e || (g.emailed_sequence === null && ev.status === "cancelled")) {
        result.skipped++;
        continue;
      }
      const kind = ev.status === "cancelled" ? "event_cancelled" : g.emailed_sequence === null ? "event_invite" : "event_changed";
      const sent = await sendEmail({
        to: g.external_email as string,
        ...renderEmail({ kind, name: (g.external_name as string | null) || null, appUrl: null, event: { ...e, url: undefined } }),
      });
      if (sent.ok) result.sent++;
      else {
        // Put it back so the next run tries again.
        await db.from("event_invites").update({ emailed_sequence: g.emailed_sequence }).eq("id", g.id);
        result.failed++;
      }
      await pause();
    }
  }
  return result;
}
