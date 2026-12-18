import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarPlus, Printer } from "lucide-react";
import { FlagBadge } from "@/components/flag-badge";
import { FollowButton } from "@/components/follow-button";
import { StatusBadge } from "@/components/status-badge";
import { StatusStepper } from "@/components/status-stepper";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { daysLeftLabel, formatDate, formatDateTime } from "@/lib/format";
import { getMatterDetail } from "@/lib/matter";
import { EVENT_STATUSES } from "@/lib/events";
import { STATUS } from "@/lib/status";
import { ACCESS_LEVELS, COMPLETENESS, PRIORITIES, REQUIRED_ACTIONS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChangeStatusForm, TrackingForm } from "./forms";
import { CommentForm } from "@/components/comment-form";
import { UploadForm } from "./upload-form";
import { documentTypeLabel, versionLabel } from "@/lib/document-names";

export async function generateMetadata({ params }: PageProps<"/console/matters/[ltn]">): Promise<Metadata> {
  return { title: (await params).ltn };
}

export default function MatterPage({ params }: PageProps<"/console/matters/[ltn]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <MatterDetailView params={params} />
    </Suspense>
  );
}

async function MatterDetailView({ params }: { params: PageProps<"/console/matters/[ltn]">["params"] }) {
  const { ltn } = await params;
  const [detail, user, { committees, people, types, barangays }] = await Promise.all([
    getMatterDetail(decodeURIComponent(ltn)),
    getCurrentUser(),
    getLookups(),
  ]);
  if (!detail || !user) notFound();

  const { matter: m } = detail;
  const committee = byId(committees);
  const person = byId(people);
  const name = (id: string | null) => (id ? person.get(id)?.name ?? "Unknown user" : "System");
  const canEdit = user.role === "admin" || (user.role === "staff" && m.responsible_user_id === user.id);
  const ids = { matterId: m.id, ltn: m.ltn };
  const missing = COMPLETENESS.filter((c) => m.completeness?.[c.key] === false);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/console/registry" className="text-primary underline underline-offset-4">Registry</Link>
        <span aria-hidden="true"> / </span>
        <span className="font-mono">{m.ltn}</span>
      </nav>

      <header className="space-y-3">
        <p className="font-mono text-sm text-muted-foreground">{m.ltn}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{m.subject}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <StatusBadge code={m.status_code} />
          <FlagBadge flag={detail.flag} />
          {detail.flag && detail.daysLeft != null && (
            <span className="text-sm text-muted-foreground">{daysLeftLabel(detail.daysLeft)}</span>
          )}
          <Link href={`/console/matters/${m.ltn}/slip`} className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-2")}>
            <Printer aria-hidden="true" /> Routing slip
          </Link>
        </div>
      </header>

      <FollowButton matterId={m.id} ltn={m.ltn} />

      <section aria-label="Progress" className="rounded-lg border bg-card p-4">
        <StatusStepper status={m.status_code} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Section title="Details">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Item label="Type">{types.find((t) => t.code === m.type)?.name ?? m.type}</Item>
              <Item label="Source">{m.source}</Item>
              {m.origin_barangay_code && (
                <Item label="Barangay of origin">
                  {barangays.find((b) => b.code === m.origin_barangay_code)?.name ?? m.origin_barangay_code}
                </Item>
              )}
              <Item label="Received">{formatDateTime(m.date_received)} by {name(m.received_by)}</Item>
              <Item label="Lead committee">{m.lead_committee_id ? committee.get(m.lead_committee_id)?.name : "Not assigned"}</Item>
              <Item label="Co-referral">{m.co_committee_ids.map((id) => committee.get(id)?.name).join(", ") || "None"}</Item>
              <Item label="Required action">{REQUIRED_ACTIONS.find((a) => a.value === m.required_action)?.label ?? "—"}</Item>
              <Item label="Responsible">{m.responsible_user_id ? name(m.responsible_user_id) : "None"}</Item>
              <Item label="Next action">{m.next_action ?? "—"}</Item>
              <Item label="Target date">{formatDate(m.target_date)}</Item>
              <Item label="Priority">{PRIORITIES.find((p) => p.value === m.priority)?.label}</Item>
              <Item label="Access level">{ACCESS_LEVELS.find((a) => a.value === m.access_level)?.label}</Item>
              <Item label="Attachments">{m.attachments_count}</Item>
              {m.contact_person && <Item label="Contact person">{m.contact_person}</Item>}
              {m.summary && <Item label="Summary" wide>{m.summary}</Item>}
              {m.missing_items && (
                <Item label="Missing for completion" wide>
                  {m.missing_items}
                  {missing.length > 0 && (
                    <span className="block text-sm text-muted-foreground">Not ticked: {missing.map((c) => c.label).join(", ")}</span>
                  )}
                </Item>
              )}
            </dl>
          </Section>

          <Section title="Routing">
            {detail.routings.length === 0 ? (
              <Empty>Not routed yet.</Empty>
            ) : (
              <ul className="divide-y">
                {detail.routings.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium">
                        {r.routed_to_committee_id ? committee.get(r.routed_to_committee_id)?.name : name(r.routed_to_user_id)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {REQUIRED_ACTIONS.find((a) => a.value === r.required_action)?.label} · routed {formatDateTime(r.routed_at)}
                        {r.target_date && ` · target ${formatDate(r.target_date)}`}
                      </p>
                    </div>
                    {r.acknowledged_at ? (
                      <p className="text-sm text-emerald-800">
                        Acknowledged by {name(r.acknowledged_by)}
                        <span className="block text-xs">{formatDateTime(r.acknowledged_at)}</span>
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-amber-800">Not yet acknowledged</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Status history">
            <ol className="space-y-3">
              {detail.history.map((h) => (
                <li key={h.id} className="border-l-2 border-primary/40 pl-3">
                  <p className="flex flex-wrap items-center gap-2">
                    {h.from_code && <><StatusBadge code={h.from_code} className="opacity-70" /><span aria-label="to">→</span></>}
                    <StatusBadge code={h.to_code} />
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDateTime(h.changed_at)} · {name(h.changed_by)}
                  </p>
                  {h.note && <p className="mt-1 text-sm">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Section>

          <Section title="Documents">
            {detail.documents.length === 0 ? (
              <Empty>No files yet.</Empty>
            ) : (
              <ul className="divide-y">
                {detail.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="font-medium">{d.title}</p>
                      <p className="text-sm text-muted-foreground">
                        <span className="font-mono text-xs">{d.file_name ?? versionLabel(d.is_final, d.version)}</span> ·{" "}
                        {documentTypeLabel(d.doc_type)} · {d.access_level} · uploaded {formatDate(d.uploaded_at)}
                      </p>
                      {d.published_at && (
                        <p className="text-sm font-medium text-emerald-800">On the public site since {formatDate(d.published_at)}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <a href={`/console/documents/${d.id}/file`} target="_blank" rel="noopener" className="underline underline-offset-4">Open</a>
                      {d.is_final && !d.published_at && user.role === "admin" && (
                        <Link href={`/console/documents/${d.id}/publish`} className="font-medium text-primary underline underline-offset-4">
                          Publish…
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Hearings and sessions">
            {detail.events.length === 0 ? (
              <Empty>None linked.</Empty>
            ) : (
              <ul className="divide-y">
                {detail.events.map((e) => (
                  <li key={e.id} className="py-2">
                    <Link href={`/console/calendar/${e.id}`} className={cn("font-medium text-primary underline-offset-4 hover:underline", e.status === "cancelled" && "line-through")}>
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

          <Section title="Actions and deadlines">
            {detail.actions.length === 0 ? (
              <Empty>No action items.</Empty>
            ) : (
              <ul className="divide-y">
                {detail.actions.map((a) => (
                  <li key={a.id} className="py-2">
                    <p><span className="font-mono text-xs">{a.act_no}</span> · {a.description}</p>
                    <p className="text-sm text-muted-foreground">
                      {name(a.owner_id)} · deadline {formatDate(a.deadline)}
                      {a.completed_at ? ` · done ${formatDate(a.completed_at)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Comments">
            <div className="space-y-4">
              {detail.comments.length === 0 ? (
                <Empty>No comments yet.</Empty>
              ) : (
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
              <CommentForm {...ids} />
            </div>
          </Section>

          {user.role === "admin" && (
            <Section title="Audit trail">
              {detail.audit.length === 0 ? (
                <Empty>No entries.</Empty>
              ) : (
                <ul className="space-y-1 text-sm">
                  {detail.audit.map((a) => (
                    <li key={a.id}>
                      <span className="text-muted-foreground">{formatDateTime(a.created_at)}</span> · {name(a.user_id)} ·{" "}
                      <span className="font-medium">{a.action.replace("_", " ")}</span>
                      {a.action === "status_change" && typeof a.details?.status_code === "object" && a.details.status_code !== null && (
                        <> {String((a.details.status_code as { from?: string }).from)} → {String((a.details.status_code as { to?: string }).to)}</>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
        </div>

        <aside className="space-y-6">
          {canEdit ? (
            <>
              <Section title="Change status">
                <ChangeStatusForm current={m.status_code} {...ids} />
              </Section>
              <Section title="Tracking">
                <TrackingForm
                  {...ids}
                  people={people}
                  values={{
                    next_action: m.next_action, target_date: m.target_date, priority: m.priority,
                    responsible_user_id: m.responsible_user_id, waiting_external: m.waiting_external,
                  }}
                />
              </Section>
            </>
          ) : (
            <p className="rounded-md border bg-muted px-3 py-2 text-sm">
              This matter is assigned to {m.responsible_user_id ? name(m.responsible_user_id) : "no one"}. Only the SB Secretary or the
              assigned staff member can change it.
            </p>
          )}
          <Section title="Upload file or new version">
            <UploadForm matterId={m.id} matterType={m.type} subject={m.subject} />
          </Section>
          <Link href={`/console/calendar/new?matter=${m.ltn}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full gap-2")}>
            <CalendarPlus aria-hidden="true" /> Schedule hearing
          </Link>
          <Section title="Coming in a later step">
            <ul className="list-inside list-disc text-sm text-muted-foreground">
              <li>Add action</li>
            </ul>
          </Section>
          <p className="text-xs text-muted-foreground">
            Current status: {m.status_code} · {STATUS[m.status_code].label}. Last updated {formatDateTime(m.updated_at)}.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
