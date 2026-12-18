import type { Metadata } from "next";
import { Suspense } from "react";
import { Bell, CalendarDays, FileText, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getNotifications, noticeTitle } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { markAllRead, setEmailNotifications } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default function MembersNotificationsPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Notifications</h1>
        <p className="text-muted-foreground">New referrals, invitations and their changes, and status changes on matters you follow.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Notices />
      </Suspense>
    </div>
  );
}

async function Notices() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return null;
  const [notices, { data: me }] = await Promise.all([
    getNotifications(100),
    supabase.from("users").select("email_notifications").eq("id", user.id).maybeSingle(),
  ]);
  const unread = notices.filter((n) => !n.read_at).length;
  const emailOn = me?.email_notifications ?? true;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status">{unread ? `${unread} unread` : "All read"}</p>
        {unread > 0 && (
          <form action={markAllRead}>
            <Button type="submit" variant="outline" className="h-10">Mark all as read</Button>
          </form>
        )}
      </div>

      {notices.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">No notifications yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-xs">
          {notices.map((n) => {
            const Icon = n.event_id ? CalendarDays : n.matter_id ? FileText : Bell;
            return (
              <li key={n.id}>
                <a
                  href={`/members/notifications/${n.id}/open`}
                  className={cn("flex gap-3 p-4 hover:bg-muted/60", !n.read_at && "bg-primary/5")}
                >
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn(!n.read_at && "font-semibold")}>{noticeTitle(n)}</span>
                      {!n.read_at && <span className="rounded-full bg-highlight px-2 text-xs font-medium text-highlight-foreground">New</span>}
                    </span>
                    {n.body && <span className="block truncate text-primary">{n.body}</span>}
                    {n.type === "status_changed" && typeof n.data.note === "string" && n.data.note && (
                      <span className="block text-sm text-muted-foreground">{n.data.note}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">{formatDateTime(n.created_at)}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="email-pref" className="space-y-2 rounded-xl border bg-card shadow-xs p-4">
        <h2 id="email-pref" className="flex items-center gap-2 font-semibold"><Mail aria-hidden="true" className="size-5" /> Email</h2>
        <p className="text-sm">
          {emailOn
            ? `These notices are also sent to ${user.email}. Invitations come with a calendar file.`
            : "You get these notices here only, not by email."}
        </p>
        <form action={setEmailNotifications}>
          <input type="hidden" name="on" value={emailOn ? "0" : "1"} />
          <Button type="submit" variant="outline" className="h-10">{emailOn ? "Stop emails" : "Send me emails"}</Button>
        </form>
      </section>
    </>
  );
}
