import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FlagBadge, FLAGS } from "@/components/flag-badge";
import { StatusBadge } from "@/components/status-badge";
import { inputClass, selectClass } from "@/components/form";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { daysLeftLabel, formatDate } from "@/lib/format";
import { getMyCommittees } from "@/lib/members";
import { queryRegistry } from "@/lib/registry";
import { STAGES } from "@/lib/status";
import type { Flag } from "@/lib/types";

export const metadata: Metadata = { title: "Matter tracker" };

const CLOSED = { label: "Closed", codes: ["CLS" as const] };

export default function MembersMattersPage({ searchParams }: PageProps<"/members/matters">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Matter tracker</h1>
        <p className="text-muted-foreground">Where every matter stands, what is next, and when it is due.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading matters…</p>}>
        <Tracker searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Tracker({ searchParams }: { searchParams: PageProps<"/members/matters">["searchParams"] }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 200) : "");
  const q = one("q");
  const stage = one("stage");
  const flag = one("flag");
  const onlyMine = one("mine") === "1";
  const showFinished = one("finished") === "1";

  const user = await getCurrentUser();
  if (!user) return null;
  const [mine, all, { committees }] = await Promise.all([
    getMyCommittees(user.id),
    queryRegistry({ q: q || undefined, flag: flag || undefined, sort: "target", dir: "asc" }),
    getLookups(),
  ]);
  const myIds = new Set(mine.map((m) => m.committee.id));
  const committee = byId(committees);
  const stageCodes = [...STAGES, CLOSED].find((s) => s.label === stage)?.codes;

  const rows = all.filter((m) =>
    (showFinished || flag === "finished" || m.flag !== null) &&
    (!stageCodes || stageCodes.includes(m.status_code)) &&
    (!onlyMine || (m.lead_committee_id && myIds.has(m.lead_committee_id)) || m.co_committee_ids.some((c) => myIds.has(c))),
  );

  return (
    <>
      <form className="grid gap-3 rounded-xl border bg-card shadow-xs p-4 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label="Filter matters">
        <label className="space-y-1 sm:col-span-2">
          <span className="text-sm font-medium">Search</span>
          <input name="q" type="search" defaultValue={q} placeholder="LTN, subject or source" className={inputClass} />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Stage</span>
          <select name="stage" defaultValue={stage} className={selectClass}>
            <option value="">All</option>
            {[...STAGES, CLOSED].map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Flag</span>
          <select name="flag" defaultValue={flag} className={selectClass}>
            <option value="">All</option>
            {(Object.keys(FLAGS) as Flag[]).map((k) => <option key={k} value={k}>{FLAGS[k].label}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="mine" value="1" defaultChecked={onlyMine} disabled={myIds.size === 0} className="size-5 accent-primary" />
            Only my committees
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="finished" value="1" defaultChecked={showFinished} className="size-5 accent-primary" />
            Include finished matters
          </label>
          <div className="flex gap-2 sm:ml-auto">
            <button type="submit" className={cn(buttonVariants(), "h-11 px-4")}>Apply</button>
            <Link href="/members/matters" className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>Clear</Link>
          </div>
        </div>
      </form>

      <p className="text-sm text-muted-foreground" role="status">{rows.length} {rows.length === 1 ? "matter" : "matters"}</p>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">No matters match.</p>
      ) : (
        <>
          {/* Phones: cards. Larger screens: a table. */}
          <ul className="space-y-3 md:hidden">
            {rows.map((m) => (
              <li key={m.id} className="space-y-2 rounded-xl border bg-card shadow-xs p-4">
                <Link href={`/members/matters/${m.ltn}`} className="block text-primary underline-offset-4 hover:underline">
                  <span className="block font-mono text-sm">{m.ltn}</span>
                  <span className="font-medium">{m.subject}</span>
                </Link>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusBadge code={m.status_code} audience="member" />
                  <FlagBadge flag={m.flag} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {m.lead_committee_id ? committee.get(m.lead_committee_id)?.name : "No committee yet"}
                  {m.target_date && ` · target ${formatDate(m.target_date)}`}
                </p>
                {m.next_action && <p className="text-sm">Next: {m.next_action}</p>}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Matter</th>
                  <th scope="col" className="px-3 py-2 font-medium">Lead committee</th>
                  <th scope="col" className="px-3 py-2 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2 font-medium">Next action</th>
                  <th scope="col" className="px-3 py-2 font-medium">Target</th>
                  <th scope="col" className="px-3 py-2 font-medium">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((m) => (
                  <tr key={m.id} className="align-top">
                    <td className="px-3 py-3">
                      <Link href={`/members/matters/${m.ltn}`} className="text-primary underline-offset-4 hover:underline">
                        <span className="block font-mono text-xs">{m.ltn}</span>
                        <span className="font-medium">{m.subject}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">{m.lead_committee_id ? committee.get(m.lead_committee_id)?.name : "—"}</td>
                    <td className="px-3 py-3"><StatusBadge code={m.status_code} audience="member" /></td>
                    <td className="px-3 py-3">{m.next_action ?? "—"}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatDate(m.target_date)}</td>
                    <td className="px-3 py-3">
                      <FlagBadge flag={m.flag} />
                      {m.flag && m.days_left != null && <span className="block text-xs text-muted-foreground">{daysLeftLabel(m.days_left)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
