import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CompleteActionForm, EditActionForm, VerifyActionForm } from "@/components/action-forms";
import { ActionStateBadge } from "@/components/action-state";
import { FlagBadge } from "@/components/flag-badge";
import { Button } from "@/components/ui/button";
import { reopenAction } from "@/lib/action-item-actions";
import { actionState, getAction, getMatterActions } from "@/lib/action-items";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { versionLabel } from "@/lib/document-names";
import { daysLeftLabel, formatDate, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { PRIORITIES } from "@/lib/types";

export const metadata: Metadata = { title: "Action" };

export default function ActionPage({ params }: PageProps<"/console/actions/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <ActionDetail params={params} />
    </Suspense>
  );
}

async function matterDocuments(matterId: string) {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("documents").select("id, title, file_name, is_final, version")
    .eq("matter_id", matterId).order("uploaded_at", { ascending: false });
  return (data ?? []).map((d) => ({ id: d.id as string, label: `${d.title} (${d.file_name ?? versionLabel(d.is_final, d.version)})` }));
}

async function ActionDetail({ params }: { params: PageProps<"/console/actions/[id]">["params"] }) {
  const { id } = await params;
  const [a, user, { people }] = await Promise.all([getAction(id), getCurrentUser(), getLookups()]);
  if (!a || !user) notFound();
  const [siblings, documents] = await Promise.all([getMatterActions(a.matter_id), matterDocuments(a.matter_id)]);

  const person = byId(people);
  const name = (uid: string | null) => (uid ? person.get(uid)?.name ?? "Former user" : "—");
  const state = actionState(a);
  const isAdmin = user.role === "admin";
  const canEdit = state !== "verified" || isAdmin;
  const others = siblings.filter((s) => s.id !== a.id).map((s) => ({ id: s.id, label: `${s.act_no} · ${s.description}` }));
  const waitsFor = siblings.find((s) => s.id === a.depends_on_action_id);
  const proof = documents.find((d) => d.id === a.proof_document_id);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/console/actions" className="text-primary underline underline-offset-4">Actions &amp; deadlines</Link>
        <span aria-hidden="true"> / </span>
        <span className="font-mono">{a.act_no}</span>
      </nav>

      <header className="space-y-3">
        <p className="font-mono text-sm text-muted-foreground">{a.act_no}</p>
        <h1 className="text-2xl font-bold tracking-tight text-navy">{a.description}</h1>
        <p>
          <Link href={`/console/matters/${a.ltn}`} className="text-primary underline underline-offset-4">
            <span className="font-mono">{a.ltn}</span> · {a.subject}
          </Link>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ActionStateBadge state={state} />
          {state === "open" && <FlagBadge flag={a.flag} />}
          {state === "open" && a.days_left != null && <span className="text-sm text-muted-foreground">{daysLeftLabel(a.days_left)}</span>}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Section title="Details">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Item label="Owner">{name(a.owner_id)}</Item>
              <Item label="Deadline">{formatDate(a.deadline)}</Item>
              <Item label="Priority">{PRIORITIES.find((p) => p.value === a.priority)?.label}</Item>
              <Item label="Waiting on an external office">{a.waiting_external ? "Yes" : "No"}</Item>
              {waitsFor && (
                <Item label="Waits for">
                  <Link href={`/console/actions/${waitsFor.id}`} className="text-primary underline underline-offset-4">{waitsFor.act_no}</Link>
                  {" · "}{waitsFor.description} ({waitsFor.completed_at ? "done" : "not done yet"})
                </Item>
              )}
              {a.dependency && <Item label="Other dependency">{a.dependency}</Item>}
              {a.delay_reason && <Item label="Reason for delay" wide>{a.delay_reason}</Item>}
              <Item label="Added">{formatDateTime(a.created_at)} by {name(a.created_by)}</Item>
            </dl>
          </Section>

          {state !== "open" && (
            <Section title="Completion">
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <Item label="Marked done">{formatDateTime(a.completed_at)} by {name(a.completed_by)}</Item>
                <Item label="Verified">{a.verified_at ? `${formatDateTime(a.verified_at)} by ${name(a.verified_by)}` : "Not yet"}</Item>
                {a.completion_note && <Item label="What was done" wide>{a.completion_note}</Item>}
                <Item label="Proof" wide>
                  {proof ? (
                    <a href={`/console/documents/${proof.id}/file`} target="_blank" rel="noopener" className="text-primary underline underline-offset-4">{proof.label}</a>
                  ) : "None attached"}
                </Item>
              </dl>
            </Section>
          )}

          {canEdit && (
            <Section title="Edit">
              <EditActionForm
                people={people}
                others={others}
                ltn={a.ltn}
                values={{
                  id: a.id, description: a.description, owner_id: a.owner_id, deadline: a.deadline, priority: a.priority,
                  depends_on_action_id: a.depends_on_action_id, dependency: a.dependency, waiting_external: a.waiting_external,
                  delay_reason: a.delay_reason,
                }}
              />
            </Section>
          )}
        </div>

        <aside className="space-y-6">
          {state === "open" && (
            <Section title="Mark done">
              {waitsFor && !waitsFor.completed_at && (
                <p className="text-sm text-amber-900">It waits for {waitsFor.act_no}, which is not done yet.</p>
              )}
              <CompleteActionForm id={a.id} ltn={a.ltn} documents={documents} />
            </Section>
          )}
          {state === "done" && (
            <Section title="Verify">
              {isAdmin ? (
                <VerifyActionForm id={a.id} ltn={a.ltn} documents={documents} hasProof={Boolean(a.proof_document_id)} />
              ) : (
                <p className="text-sm text-muted-foreground">The SB Secretary will check and verify it.</p>
              )}
            </Section>
          )}
          {state !== "open" && canEdit && (
            <form action={reopenAction} className="space-y-2">
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="ltn" value={a.ltn} />
              <p className="text-sm text-muted-foreground">Not really done? Reopening clears the completion{state === "verified" ? " and the verification" : ""}.</p>
              <Button type="submit" variant="outline" className="h-11 w-full">Reopen</Button>
            </form>
          )}
          {state === "verified" && !isAdmin && (
            <p className="rounded-md border bg-muted px-3 py-2 text-sm">Verified by the SB Secretary. Only the Secretary can change it now.</p>
          )}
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

function Item({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
