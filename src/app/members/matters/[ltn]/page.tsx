import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FileText } from "lucide-react";
import { AcknowledgeButton } from "@/components/acknowledge-button";
import { CompleteMyActionForm } from "@/components/action-forms";
import { ActionList } from "@/components/action-list";
import { CommentForm } from "@/components/comment-form";
import { FlagBadge } from "@/components/flag-badge";
import { FollowButton } from "@/components/follow-button";
import { StatusBadge } from "@/components/status-badge";
import { StatusStepper } from "@/components/status-stepper";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { documentTypeLabel, versionLabel } from "@/lib/document-names";
import { EVENT_STATUSES } from "@/lib/events";
import { daysLeftLabel, formatDate, formatDateTime } from "@/lib/format";
import { getMatterDetail } from "@/lib/matter";
import { getMyCommittees } from "@/lib/members";
import { STATUS } from "@/lib/status";
import { REQUIRED_ACTIONS } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/members/matters/[ltn]">): Promise<Metadata> {
  return { title: decodeURIComponent((await params).ltn) };
}

export default function MemberMatterPage({ params }: PageProps<"/members/matters/[ltn]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <MatterProgress params={params} />
    </Suspense>
  );
}

async function MatterProgress({ params }: { params: PageProps<"/members/matters/[ltn]">["params"] }) {
  const { ltn } = await params;
  const user = await getCurrentUser();
  if (!user) notFound();
  const [detail, mine, { committees, people }] = await Promise.all([
    getMatterDetail(decodeURIComponent(ltn)),
    getMyCommittees(user.id),
    getLookups(),
  ]);
  if (!detail) notFound();

  const { matter: m } = detail;
  const committee = byId(committees);
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Former user" : "System");
  const myCommittees = new Set(mine.map((c) => c.committee.id));
  const isMine = (r: (typeof detail.routings)[number]) =>
    r.routed_to_user_id === user.id || (r.routed_to_committee_id !== null && myCommittees.has(r.routed_to_committee_id));
  const last = detail.history[0];
  const files = detail.documents;

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/members/matters" className="text-primary underline underline-offset-4">Matter tracker</Link>
        <span aria-hidden="true"> / </span>
        <span className="font-mono">{m.ltn}</span>
      </nav>

      <header className="space-y-3">
        <p className="font-mono text-sm text-muted-foreground">{m.ltn}</p>
        <h1 className="text-2xl font-bold tracking-tight text-navy">{m.subject}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <StatusBadge code={m.status_code} audience="member" />
          <FlagBadge flag={detail.flag} />
          {detail.flag && detail.daysLeft != null && <span className="text-sm text-muted-foreground">{daysLeftLabel(detail.daysLeft)}</span>}
        </div>
      </header>

      <FollowButton matterId={m.id} ltn={m.ltn} />

      <section aria-label="Progress" className="rounded-xl border bg-card shadow-xs p-4">
        <StatusStepper status={m.status_code} />
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="space-y-1 rounded-xl border bg-card shadow-xs p-4">
          <h2 className="text-sm font-medium text-muted-foreground">Last action</h2>
          {last ? (
            <>
              <p className="font-medium">{STATUS[last.to_code].memberLabel} · {formatDate(last.changed_at)}</p>
              {last.note && <p className="text-sm">{last.note}</p>}
            </>
          ) : <p>—</p>}
        </section>
        <section className="space-y-1 rounded-xl border bg-card shadow-xs p-4">
          <h2 className="text-sm font-medium text-muted-foreground">Next action</h2>
          <p className="font-medium">{m.next_action ?? "To be decided by the SB Office"}</p>
          <p className="text-sm text-muted-foreground">
            {m.target_date ? `Target ${formatDate(m.target_date)}` : "No target date"}
            {m.responsible_user_id && ` · ${name(m.responsible_user_id)}`}
          </p>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Section title="Referrals">
            {detail.routings.length === 0 ? <Empty>Not referred yet.</Empty> : (
              <ul className="divide-y">
                {detail.routings.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">
                        {r.routed_to_committee_id ? `Committee on ${committee.get(r.routed_to_committee_id)?.name ?? "—"}` : name(r.routed_to_user_id)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {REQUIRED_ACTIONS.find((a) => a.value === r.required_action)?.label} · routed {formatDate(r.routed_at)}
                        {r.target_date && ` · target ${formatDate(r.target_date)}`}
                      </p>
                    </div>
                    {r.acknowledged_at ? (
                      <p className="text-sm text-emerald-800">
                        Received by {name(r.acknowledged_by)}
                        <span className="block text-xs">{formatDateTime(r.acknowledged_at)}</span>
                      </p>
                    ) : isMine(r) ? (
                      <AcknowledgeButton routingId={r.id} />
                    ) : (
                      <p className="text-sm font-medium text-amber-800">Not yet acknowledged</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Actions and deadlines">
            {detail.actions.length === 0 ? <Empty>No action items.</Empty> : (
              <ActionList
                items={detail.actions}
                name={name}
                extra={(a) => (a.owner_id === user.id && !a.completed_at ? <CompleteMyActionForm id={a.id} ltn={m.ltn} /> : null)}
              />
            )}
          </Section>

          <Section title="Hearings and sessions">
            {detail.events.length === 0 ? <Empty>None scheduled.</Empty> : (
              <ul className="divide-y">
                {detail.events.map((e) => (
                  <li key={e.id} className="py-2">
                    <Link href={`/members/calendar/${e.id}`} className={cn("font-medium text-primary underline-offset-4 hover:underline", e.status === "cancelled" && "line-through")}>
                      {e.title}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(e.starts_at)}{e.venue && ` · ${e.venue}`}
                      {e.status !== "scheduled" && ` · ${EVENT_STATUSES[e.status as keyof typeof EVENT_STATUSES]?.label ?? e.status}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Comments">
            <div className="space-y-4">
              {detail.comments.length === 0 ? <Empty>No comments yet. Questions and notes for the committee and the SB Office go here.</Empty> : (
                <ul className="space-y-3">
                  {detail.comments.map((c) => (
                    <li key={c.id} className="rounded-md bg-muted px-3 py-2">
                      <p className="text-sm font-medium">
                        {name(c.user_id)} <span className="font-normal text-muted-foreground">· {formatDateTime(c.created_at)}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              <CommentForm matterId={m.id} ltn={m.ltn} />
            </div>
          </Section>
        </div>

        <aside className="space-y-6">
          <Section title="Documents">
            {files.length === 0 ? <Empty>No files yet.</Empty> : (
              <ul className="divide-y">
                {files.map((d) => (
                  <li key={d.id} className="space-y-1.5 py-2">
                    <p className="font-medium">{d.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {documentTypeLabel(d.doc_type)} · {d.is_final ? "Final" : versionLabel(false, d.version).replace("_", " ")} · {formatDate(d.uploaded_at)}
                    </p>
                    <a href={`/files/${d.id}`} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-1.5")}>
                      <FileText aria-hidden="true" /> Open
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Details">
            <dl className="space-y-2 text-sm">
              <div><dt className="text-muted-foreground">Lead committee</dt><dd>{m.lead_committee_id ? committee.get(m.lead_committee_id)?.name : "Not assigned"}</dd></div>
              <div><dt className="text-muted-foreground">Co-referral</dt><dd>{m.co_committee_ids.map((id) => committee.get(id)?.name).join(", ") || "None"}</dd></div>
              <div><dt className="text-muted-foreground">Source</dt><dd>{m.source}</dd></div>
              <div><dt className="text-muted-foreground">Received</dt><dd>{formatDate(m.date_received)}</dd></div>
              {m.summary && <div><dt className="text-muted-foreground">Summary</dt><dd className="whitespace-pre-line">{m.summary}</dd></div>}
            </dl>
          </Section>
          <p className="text-xs text-muted-foreground">
            Only the SB Office changes a matter&apos;s status. Ask them in the comments if something looks wrong.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card shadow-xs p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
