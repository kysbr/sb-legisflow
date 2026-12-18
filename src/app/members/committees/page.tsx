import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EventList } from "@/components/calendar";
import { FlagBadge } from "@/components/flag-badge";
import { StatusBadge } from "@/components/status-badge";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { upcomingEvents } from "@/lib/events";
import { daysLeftLabel, formatDate } from "@/lib/format";
import { getCommitteeMatters, getCommitteeRoster, getMyCommittees, type MatterCard } from "@/lib/members";

export const metadata: Metadata = { title: "My committees" };

const SEATS: Record<string, string> = { chair: "Chair", vice_chair: "Vice chair", member: "Member" };

export default function MembersCommitteesPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">My committees</h1>
        <p className="text-muted-foreground">Each committee&apos;s open matters, upcoming hearings and overdue items.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Committees />
      </Suspense>
    </div>
  );
}

async function Committees() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [mine, { committees, people }] = await Promise.all([getMyCommittees(user.id), getLookups()]);
  // Not on any committee (the Vice Mayor or SB Office): show every committee.
  const shown = mine.length > 0
    ? mine.map((m) => ({ ...m.committee, seat: m.role }))
    : committees.map((c) => ({ ...c, seat: null as string | null }));
  const ids = shown.map((c) => c.id);
  const [matters, roster, events] = await Promise.all([getCommitteeMatters(ids), getCommitteeRoster(ids), upcomingEvents(200)]);
  const person = byId(people);

  if (shown.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">No committees have been set up yet.</p>;
  }

  return (
    <div className="space-y-8">
      {mine.length === 0 && (
        <p className="rounded-md border bg-muted px-3 py-2 text-sm">You are not on a committee, so every committee is shown.</p>
      )}
      {shown.map((c) => {
        const own = matters.filter((m) => m.lead_committee_id === c.id || m.co_committee_ids?.includes(c.id));
        const overdue = own.filter((m) => m.flag === "red");
        const hearings = events.filter((e) => e.committee_id === c.id);
        const seats = (roster.get(c.id) ?? []).sort((a, b) => Object.keys(SEATS).indexOf(a.member_role) - Object.keys(SEATS).indexOf(b.member_role));
        return (
          <section key={c.id} aria-labelledby={`c-${c.id}`} className="space-y-4 rounded-xl border bg-card shadow-xs p-4">
            <header className="space-y-1">
              <h2 id={`c-${c.id}`} className="text-xl font-semibold">Committee on {c.name}</h2>
              <p className="text-sm text-muted-foreground">
                {c.seat && <>You are {SEATS[c.seat]?.toLowerCase() ?? c.seat}. </>}
                {seats.map((s) => `${person.get(s.user_id)?.name ?? "—"}${s.member_role !== "member" ? ` (${SEATS[s.member_role]})` : ""}`).join(", ") || "No members listed."}
              </p>
            </header>

            {overdue.length > 0 && (
              <div className="rounded-md border-2 border-red-300 bg-red-50 p-3">
                <h3 className="font-semibold text-red-900">Overdue ({overdue.length})</h3>
                <Rows matters={overdue} />
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-semibold">Open matters ({own.length})</h3>
                {own.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : <Rows matters={own} />}
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Upcoming hearings</h3>
                <EventList events={hearings} basePath="/members/calendar" empty="None scheduled." />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Rows({ matters }: { matters: MatterCard[] }) {
  return (
    <ul className="divide-y">
      {matters.map((m) => (
        <li key={m.id} className="space-y-1 py-2">
          <Link href={`/members/matters/${m.ltn}`} className="block text-primary underline-offset-4 hover:underline">
            <span className="font-mono text-sm">{m.ltn}</span> · <span className="font-medium">{m.subject}</span>
          </Link>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <StatusBadge code={m.status_code} audience="member" />
            <FlagBadge flag={m.flag ?? null} />
            <span className="text-muted-foreground">
              {m.target_date ? `target ${formatDate(m.target_date)}` : "no target date"}
              {m.flag && m.days_left != null && ` · ${daysLeftLabel(m.days_left)}`}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}
