import Link from "next/link";
import { Suspense } from "react";
import { AcknowledgeButton } from "@/components/acknowledge-button";
import { CompleteMyActionForm } from "@/components/action-forms";
import { ActionList } from "@/components/action-list";
import { listActions } from "@/lib/action-items";
import { longDay, timeRange } from "@/components/calendar";
import { FlagBadge } from "@/components/flag-badge";
import { StatusBadge } from "@/components/status-badge";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { getMyInvites } from "@/lib/events";
import { daysLeftLabel, formatDate, formatDateTime } from "@/lib/format";
import { getAwaitingAcknowledgment, getCommitteeMatters, getMyCommittees, getRecentlyUpdated, type MatterCard } from "@/lib/members";
import { REQUIRED_ACTIONS } from "@/lib/types";

export default function MembersHomePage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const user = await getCurrentUser();
  if (!user) return null;
  const mine = await getMyCommittees(user.id);
  const committeeIds = mine.map((m) => m.committee.id);
  const [myActions, awaiting, invites, committeeMatters, recent, { committees, people }] = await Promise.all([
    listActions({ ownerId: user.id, view: "open" }),
    getAwaitingAcknowledgment(user.id, committeeIds),
    getMyInvites(user.id),
    getCommitteeMatters(committeeIds),
    getRecentlyUpdated(6),
    getLookups(),
  ]);
  const committee = byId(committees);
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Former user" : "No owner");
  const pendingInvites = invites.filter((i) => i.response === "pending" && i.event.status !== "cancelled");
  // Due this week: overdue, due within 3 days, or within 7 days.
  const due = committeeMatters.filter((m) => m.flag === "red" || m.flag === "orange" || m.flag === "yellow");

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold text-navy">Welcome, {user.name}</h1>
        <p className="text-muted-foreground">
          {mine.length > 0
            ? `Your committees: ${mine.map((m) => m.committee.name).join(", ")}.`
            : "You are not on a committee. You can still follow every matter in the tracker."}
        </p>
      </div>

      {/* Sections flow down two columns, so short ones don't leave gaps. */}
      <div className="gap-x-12 lg:columns-2 [&>section]:mb-10 [&>section]:break-inside-avoid">
        {myActions.length > 0 && (
          <Card title="Your action items" count={myActions.length} href="/members/matters">
            <ActionList
              items={myActions.slice(0, 5)}
              name={name}
              matterHref={(a) => `/members/matters/${a.ltn}`}
              extra={(a) => <CompleteMyActionForm id={a.id} ltn={a.ltn} />}
            />
          </Card>
        )}

        <Card title="Waiting for your acknowledgment" count={awaiting.length} href="/members/matters?mine=1">
          {awaiting.length === 0 ? <Empty>Nothing to acknowledge.</Empty> : (
            <ul className="divide-y">
              {awaiting.slice(0, 5).map((r) => (
                <li key={r.id} className="space-y-2 py-3">
                  <MatterLink ltn={r.matter.ltn} subject={r.matter.subject} />
                  <p className="text-sm text-muted-foreground">
                    {REQUIRED_ACTIONS.find((a) => a.value === r.required_action)?.label ?? "Action"} ·{" "}
                    {r.routed_to_committee_id ? `to ${committee.get(r.routed_to_committee_id)?.name ?? "your committee"}` : "to you"} ·
                    routed {formatDateTime(r.routed_at)}{r.target_date && ` · target ${formatDate(r.target_date)}`}
                  </p>
                  <AcknowledgeButton routingId={r.id} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Invitations to answer" count={pendingInvites.length} href="/members/calendar">
          {pendingInvites.length === 0 ? <Empty>No invitations waiting for an answer.</Empty> : (
            <ul className="divide-y">
              {pendingInvites.slice(0, 5).map((i) => (
                <li key={i.id} className="py-3">
                  <Link href={`/members/calendar/${i.event.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{i.event.title}</Link>
                  <p className="text-sm text-muted-foreground">{longDay(i.event.starts_at)} · {timeRange(i.event)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Your committees' items due this week" count={due.length} href="/members/committees">
          {mine.length === 0 ? <Empty>You are not on a committee.</Empty> : due.length === 0 ? <Empty>Nothing due in the next 7 days.</Empty> : (
            <MatterRows matters={due.slice(0, 6)} />
          )}
        </Card>

        <Card title="Recently updated" href="/members/matters">
          {recent.length === 0 ? <Empty>No matters yet.</Empty> : <MatterRows matters={recent} showUpdated />}
        </Card>
      </div>
    </div>
  );
}

function Card({ title, count, href, children }: { title: string; count?: number; href: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-t-2 border-navy pt-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-navy">
          {title}
          {count ? <span className="ml-2 rounded-sm bg-highlight px-1.5 py-0.5 font-sans text-sm tabular-nums text-highlight-foreground">{count}</span> : null}
        </h2>
        <Link href={href} className="shrink-0 text-sm font-medium whitespace-nowrap text-primary underline underline-offset-4 hover:text-navy">
          See all
        </Link>
      </div>
      {children}
    </section>
  );
}

function MatterLink({ ltn, subject }: { ltn: string; subject: string }) {
  return (
    <Link href={`/members/matters/${ltn}`} className="block text-primary underline-offset-4 hover:underline">
      <span className="font-mono text-sm">{ltn}</span> · <span className="font-medium">{subject}</span>
    </Link>
  );
}

function MatterRows({ matters, showUpdated }: { matters: MatterCard[]; showUpdated?: boolean }) {
  return (
    <ul className="divide-y">
      {matters.map((m) => (
        <li key={m.id} className="space-y-1.5 py-3">
          <MatterLink ltn={m.ltn} subject={m.subject} />
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <StatusBadge code={m.status_code} audience="member" />
            <FlagBadge flag={m.flag ?? null} />
            {m.flag && m.days_left != null && <span className="text-muted-foreground">{daysLeftLabel(m.days_left)}</span>}
            {showUpdated && <span className="text-muted-foreground">updated {formatDateTime(m.updated_at)}</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}
