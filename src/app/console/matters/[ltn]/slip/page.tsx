import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Seal } from "@/components/seal";
import { buttonVariants } from "@/components/ui/button";
import { byId, getLookups } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/format";
import { getMatterDetail } from "@/lib/matter";
import { STATUS } from "@/lib/status";
import { COMPLETENESS, PRIORITIES, REQUIRED_ACTIONS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { PrintButton } from "./print-button";

export async function generateMetadata({ params }: PageProps<"/console/matters/[ltn]/slip">): Promise<Metadata> {
  return { title: `Routing slip ${(await params).ltn}` };
}

export default function SlipPage(props: PageProps<"/console/matters/[ltn]/slip">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
      <Slip {...props} />
    </Suspense>
  );
}

async function Slip({ params, searchParams }: PageProps<"/console/matters/[ltn]/slip">) {
  const [{ ltn }, sp] = await Promise.all([params, searchParams]);
  const [detail, { committees, people, types, barangays }] = await Promise.all([
    getMatterDetail(decodeURIComponent(ltn)),
    getLookups(),
  ]);
  if (!detail) notFound();
  const { matter: m, routings } = detail;
  const committee = byId(committees);
  const person = byId(people);
  const isNew = sp.new === "1";
  const returned = m.status_code === "RTR";

  return (
    <div className="max-w-3xl space-y-6">
      {isNew && (
        <div role="status" className={cn(
          "rounded-sm border p-4 print:hidden",
          returned ? "border-amber-400 bg-amber-50 text-amber-900" : "border-emerald-300 bg-emerald-50 text-emerald-900",
        )}>
          <p className="font-semibold">Registered as <span className="font-mono">{m.ltn}</span></p>
          <p className="text-sm">
            {returned
              ? "Recorded as Returned for Completion. Give the source the list of missing items below."
              : routings.length
                ? "Routed, and the committee members have been notified in the Members Portal."
                : "Saved as Received. It has not been routed to a committee yet."}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-3 print:hidden">
        <PrintButton />
        <Link href={`/console/matters/${m.ltn}`} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>Open matter</Link>
        <Link href="/console/matters/new" className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>Register another</Link>
      </div>

      <article className="space-y-5 rounded-sm border bg-white p-6 text-black print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div className="flex items-center gap-3">
            <Seal className="print:border-black print:bg-white print:text-black" />
            <div className="leading-tight">
              <p className="text-sm">Republic of the Philippines · {t.org.province}</p>
              <p className="font-semibold">{t.org.body} ng Del Gallego</p>
              <p className="text-sm">Office of the SB Secretary</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold tracking-wide">ROUTING SLIP</p>
            <p className="font-mono text-base font-semibold">{m.ltn}</p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <Row label="Subject" wide>{m.subject}</Row>
          <Row label="Type">{types.find((x) => x.code === m.type)?.name ?? m.type}</Row>
          <Row label="Source">
            {m.source}
            {m.origin_barangay_code && ` (${barangays.find((b) => b.code === m.origin_barangay_code)?.name ?? m.origin_barangay_code})`}
          </Row>
          <Row label="Date received">{formatDateTime(m.date_received)}</Row>
          <Row label="Received by">{m.received_by ? person.get(m.received_by)?.name : "—"}</Row>
          <Row label="Attachments">{m.attachments_count}</Row>
          <Row label="Status">{STATUS[m.status_code].label}</Row>
          <Row label="Priority">{PRIORITIES.find((p) => p.value === m.priority)?.label}</Row>
          <Row label="Target date">{formatDate(m.target_date)}</Row>
          <Row label="Responsible">{m.responsible_user_id ? person.get(m.responsible_user_id)?.name : "—"}</Row>
        </dl>

        {returned ? (
          <section className="space-y-2">
            <h2 className="font-semibold">Returned for completion</h2>
            <p className="text-sm">Missing: {m.missing_items}</p>
            <p className="text-sm">
              Not satisfied: {COMPLETENESS.filter((c) => m.completeness?.[c.key] === false).map((c) => c.label).join(", ") || "—"}
            </p>
          </section>
        ) : (
          <table className="w-full border-collapse text-sm">
            <caption className="mb-2 text-left font-semibold">Routed to</caption>
            <thead>
              <tr className="border-y border-black text-left">
                <th scope="col" className="py-1 pr-2">Committee / person</th>
                <th scope="col" className="py-1 pr-2">Action required</th>
                <th scope="col" className="py-1 pr-2">Target</th>
                <th scope="col" className="py-1 pr-2">Received by (signature)</th>
                <th scope="col" className="py-1">Date / time</th>
              </tr>
            </thead>
            <tbody>
              {routings.map((r, i) => (
                <tr key={r.id} className="border-b border-black/40">
                  <td className="py-3 pr-2">
                    {r.routed_to_committee_id ? committee.get(r.routed_to_committee_id)?.name : person.get(r.routed_to_user_id ?? "")?.name}
                    {i === 0 && routings.length > 1 && <span className="block text-xs">Lead</span>}
                  </td>
                  <td className="py-3 pr-2">{REQUIRED_ACTIONS.find((a) => a.value === r.required_action)?.label}</td>
                  <td className="py-3 pr-2">{formatDate(r.target_date)}</td>
                  <td className="py-3 pr-2">
                    {r.acknowledged_at ? `Acknowledged online by ${person.get(r.acknowledged_by ?? "")?.name}` : ""}
                  </td>
                  <td className="py-3">{r.acknowledged_at ? formatDateTime(r.acknowledged_at) : ""}</td>
                </tr>
              ))}
              {routings.length === 0 && (
                <tr><td colSpan={5} className="py-3">Not routed yet.</td></tr>
              )}
            </tbody>
          </table>
        )}

        <footer className="flex justify-between gap-6 pt-6 text-sm">
          <div className="w-56 border-t border-black pt-1 text-center">SB Secretary</div>
          <p className="max-w-xs text-right text-xs">
            Printed from {t.org.system}. This slip supports, but does not replace, the official records of the SB Office.
          </p>
        </footer>
      </article>
    </div>
  );
}

function Row({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-xs uppercase tracking-wide text-neutral-600">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
