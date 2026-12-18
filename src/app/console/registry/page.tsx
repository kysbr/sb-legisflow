import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowUp, Download } from "lucide-react";
import { FlagBadge, FLAGS } from "@/components/flag-badge";
import { StatusBadge } from "@/components/status-badge";
import { selectClass, inputClass } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { byId, getLookups } from "@/lib/data";
import { daysLeftLabel, formatDate } from "@/lib/format";
import { BOARD_GROUPS } from "@/lib/board-groups";
import { queryRegistry, readFilters, type RegistryFilters, type SortKey } from "@/lib/registry";
import { STATUS, STATUS_CODES } from "@/lib/status";
import type { Flag } from "@/lib/types";

export const metadata: Metadata = { title: "Legislative Registry" };

export default function RegistryPage({ searchParams }: PageProps<"/console/registry">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-navy">Legislative Registry</h1>
          <p className="text-muted-foreground">Every matter under its Legislative Tracking Number.</p>
        </div>
        <Link href="/console/matters/new" className={cn(buttonVariants(), "h-11 px-4")}>New matter</Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading the registry…</p>}>
        <Registry searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Registry({ searchParams }: { searchParams: PageProps<"/console/registry">["searchParams"] }) {
  const f = readFilters(await searchParams);
  const [rows, { committees, types }] = await Promise.all([queryRegistry(f), getLookups()]);
  const committee = byId(committees);
  const group = BOARD_GROUPS.find((g) => g.key === f.group);
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: 5 }, (_, i) => String(thisYear + 1 - i));
  const exportHref = `/console/registry/export?${new URLSearchParams(
    Object.entries(f).filter((e): e is [string, string] => Boolean(e[1])),
  )}`;

  return (
    <>
      <form className="grid gap-3 rounded-xl border bg-card shadow-xs p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
        <label className="space-y-1 sm:col-span-2">
          <span className="text-sm font-medium">Search</span>
          <input name="q" defaultValue={f.q} placeholder="LTN, subject or source" className={inputClass} />
        </label>
        <Filter name="status" label="Status" value={f.status}
          options={STATUS_CODES.map((c) => [c, `${c} · ${STATUS[c].label}`])} />
        <Filter name="committee" label="Committee" value={f.committee} options={committees.map((c) => [c.id, c.name])} />
        <Filter name="type" label="Type" value={f.type} options={types.map((t) => [t.code, `${t.code} · ${t.name}`])} />
        <Filter name="year" label="Year received" value={f.year} options={years.map((y) => [y, y])} />
        <Filter name="flag" label="Flag" value={f.flag}
          options={[...(Object.keys(FLAGS) as Flag[]).map((k) => [k, FLAGS[k].label] as [string, string]), ["finished", "Finished"]]} />
        {group && <input type="hidden" name="group" value={group.key} />}
        {f.sort && <input type="hidden" name="sort" value={f.sort} />}
        {f.dir && <input type="hidden" name="dir" value={f.dir} />}
        <div className="flex items-end gap-2 lg:col-span-5">
          <Button type="submit" className="h-11">Apply filters</Button>
          <Link href="/console/registry" className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>Clear</Link>
        </div>
      </form>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status">
          {rows.length} {rows.length === 1 ? "matter" : "matters"}
          {group && (
            <>
              {" "}in <span className="font-medium text-foreground">{group.label}</span> ({group.codes.join(", ")}) ·{" "}
              <Link href="/console/registry" className="text-primary underline underline-offset-4">show all</Link>
            </>
          )}
        </p>
        <a href={exportHref} download className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2")}>
          <Download aria-hidden="true" /> Export CSV
        </a>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">No matters match these filters.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <caption className="sr-only">Legislative Registry</caption>
            <thead className="bg-muted">
              <tr>
                <SortHeader f={f} k="ltn">LTN</SortHeader>
                <SortHeader f={f} k="subject">Subject</SortHeader>
                <th scope="col" className="px-3 py-2 font-medium">Lead committee</th>
                <SortHeader f={f} k="status">Status</SortHeader>
                <th scope="col" className="px-3 py-2 font-medium">Next action</th>
                <SortHeader f={f} k="target">Target date</SortHeader>
                <th scope="col" className="px-3 py-2 font-medium">Flag</th>
                <SortHeader f={f} k="received">Received</SortHeader>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="border-t align-top hover:bg-muted/50">
                  <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
                    <Link href={`/console/matters/${m.ltn}`} className="text-primary underline underline-offset-4">{m.ltn}</Link>
                  </td>
                  <td className="max-w-80 px-3 py-2">{m.subject}</td>
                  <td className="px-3 py-2">{m.lead_committee_id ? committee.get(m.lead_committee_id)?.name : "—"}</td>
                  <td className="px-3 py-2"><StatusBadge code={m.status_code} /></td>
                  <td className="max-w-56 px-3 py-2 text-muted-foreground">{m.next_action ?? "—"}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {formatDate(m.target_date)}
                    {m.flag && m.days_left != null && (
                      <span className="block text-xs text-muted-foreground">{daysLeftLabel(m.days_left)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2"><FlagBadge flag={m.flag} /></td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(m.date_received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Filter({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="space-y-1">
      <span className="text-sm font-medium">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={selectClass}>
        <option value="">All</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function SortHeader({ f, k, children }: { f: RegistryFilters; k: SortKey; children: React.ReactNode }) {
  const active = (f.sort ?? "received") === k;
  const asc = active && f.dir === "asc";
  const params = new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => Boolean(e[1])));
  params.set("sort", k);
  params.set("dir", active && !asc ? "asc" : "desc");
  return (
    <th scope="col" aria-sort={active ? (asc ? "ascending" : "descending") : "none"} className="px-3 py-2 font-medium">
      <Link href={`?${params}`} className="inline-flex items-center gap-1 hover:underline">
        {children}
        {active && (asc ? <ArrowUp className="size-3.5" aria-hidden="true" /> : <ArrowDown className="size-3.5" aria-hidden="true" />)}
      </Link>
    </th>
  );
}
