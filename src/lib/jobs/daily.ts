import "server-only";
import { getBoard } from "@/lib/board";
import { BOARD_GROUPS, isoWeek, manilaDate, manilaMidnight, manilaWeekday } from "@/lib/board-groups";
import { processOutbox, appUrl, reminderItem } from "@/lib/email/outbox";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { dueLabel, renderEmail } from "@/lib/email/templates";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * The daily job (Vercel cron, 6 AM Manila):
 *   1. queue today's deadline reminders as notices
 *   2. send queued emails (the reminders and anything left from yesterday)
 *   3. email the SB Secretary one digest of the reminders that went out
 *   4. on Monday, email the weekly summary to the SB Secretary and the Vice
 *      Mayor (on Tuesday or Wednesday if Monday's run did not send it)
 * Steps 3 and 4 claim a row in scheduled_runs first, so they happen at most
 * once per day and once per week even if the job runs twice.
 */

type Db = NonNullable<ReturnType<typeof createServiceClient>>;
type Person = { id: string; name: string; email: string | null; role: string; email_notifications: boolean };

export type DailyResult = {
  reminders: number;
  emails: { sent: number; failed: number; skipped: number };
  digest: number;
  summary: number;
};

const dayFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const pause = () => new Promise((r) => setTimeout(r, 600));

/** Claims a once-per-period run. False if it already ran. */
async function claim(db: Db, job: string, period: string): Promise<boolean> {
  const { error } = await db.from("scheduled_runs").insert({ job, period });
  return !error;
}

async function release(db: Db, job: string, period: string) {
  await db.from("scheduled_runs").delete().eq("job", job).eq("period", period);
}

async function recipients(db: Db, roles: string[]): Promise<Person[]> {
  const { data } = await db.from("users").select("id, name, email, role, email_notifications").in("role", roles).eq("active", true);
  return ((data ?? []) as Person[]).filter((p) => p.email && p.email_notifications);
}

async function sendDigest(db: Db, today: string): Promise<number> {
  const { data } = await db
    .from("notifications")
    .select("user_id, data")
    .eq("type", "deadline_reminder")
    .gte("created_at", manilaMidnight(today))
    .limit(1000);
  const rows = data ?? [];
  if (rows.length === 0) return 0;
  if (!(await claim(db, "daily_digest", today))) return 0;

  const { data: owners } = await db.from("users").select("id, name").in("id", [...new Set(rows.map((r) => r.user_id as string))]);
  const ownerName = new Map((owners ?? []).map((o) => [o.id as string, o.name as string]));
  const items = rows
    .map((r) => ({ ...reminderItem(r.data as Record<string, unknown>), owner: ownerName.get(r.user_id as string) ?? "Unknown" }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  let sent = 0;
  for (const admin of await recipients(db, ["admin"])) {
    const mail = renderEmail({
      kind: "daily_digest", name: admin.name, link: `${appUrl()}/console/actions`,
      dateLabel: dayFmt.format(new Date(`${today}T12:00:00+08:00`)), items,
    });
    if ((await sendEmail({ to: admin.email!, ...mail })).ok) sent++;
    await pause();
  }
  if (sent === 0) await release(db, "daily_digest", today); // try again on the next run
  return sent;
}

async function sendWeeklySummary(db: Db, today: string): Promise<number> {
  const week = isoWeek(today);
  if (!(await claim(db, "weekly_summary", week))) return 0;

  const { count: awaiting } = await db.from("actions").select("id", { count: "exact", head: true })
    .not("completed_at", "is", null).is("verified_at", null);
  const people = await recipients(db, ["admin", "presiding_officer"]);
  const { data: all } = await db.from("users").select("id, name");
  const nameOf = new Map((all ?? []).map((u) => [u.id as string, u.name as string]));
  const name = (id: string | null) => (id ? nameOf.get(id) ?? "Former user" : "no one assigned");

  let sent = 0;
  for (const p of people) {
    const isAdmin = p.role === "admin";
    // The Vice Mayor does not see restricted matters in the app, so not here either.
    const board = await getBoard({ db, hideRestricted: !isAdmin });
    if (!board) continue;
    const mail = renderEmail({
      kind: "weekly_summary",
      name: p.name,
      link: `${appUrl()}${isAdmin ? "/console" : "/members/board"}`,
      weekLabel: `week of ${dayFmt.format(new Date(`${today}T12:00:00+08:00`))}`,
      open: board.open,
      counts: BOARD_GROUPS.map((g) => ({ label: g.label, count: board.counts[g.key] })),
      overdue: [
        ...board.overdueMatters.map((m) => `${m.ltn} ${m.subject} · ${dueLabel(m.days_left ?? 0)} · ${name(m.responsible_user_id)}`),
        ...board.overdueActions.map((a) => `${a.act_no} ${a.description} (${a.ltn}) · ${dueLabel(a.days_left ?? 0)} · ${name(a.owner_id)}`),
      ].slice(0, 25),
      events: board.events.map((e) => `${shortFmt.format(new Date(e.starts_at))} · ${e.title}${e.venue ? ` · ${e.venue}` : ""}`),
      waiting: [
        ...board.waitingMatters.map((m) => `${m.ltn} ${m.subject}`),
        ...board.waitingActions.map((a) => `${a.act_no} ${a.description}${a.dependency ? ` (${a.dependency})` : ""}`),
      ].slice(0, 25),
      awaitingVerification: isAdmin ? awaiting ?? 0 : 0,
    });
    if ((await sendEmail({ to: p.email!, ...mail })).ok) sent++;
    await pause();
  }
  if (sent === 0 && people.length > 0) await release(db, "weekly_summary", week);
  return sent;
}

/** `summaryNow` sends this week's summary today even if it is not Monday (still once a week). */
export async function runDaily({ summaryNow = false }: { summaryNow?: boolean } = {}): Promise<DailyResult> {
  const now = new Date();
  const result: DailyResult = { reminders: 0, emails: { sent: 0, failed: 0, skipped: 0 }, digest: 0, summary: 0 };
  const db = createServiceClient();
  if (!db) return result;

  const { data: queued, error } = await db.rpc("queue_deadline_reminders");
  if (error) throw new Error(`Could not queue reminders: ${error.message}`);
  result.reminders = (queued as number) ?? 0;

  if (!emailConfigured()) return result; // notices still appear in the app
  result.emails = await processOutbox();
  const today = manilaDate(now);
  result.digest = await sendDigest(db, today);
  // Monday; Tuesday or Wednesday only to catch up on a missed Monday run.
  if (summaryNow || manilaWeekday(now) <= 2) result.summary = await sendWeeklySummary(db, today);
  return result;
}
