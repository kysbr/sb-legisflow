import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocList, EmptyNote } from "@/components/public-docs";
import { inputClass, selectClass } from "@/components/form";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getPublicIndex,
  LEGAL_STATUSES,
  PAGE_SIZE,
  PUBLIC_TYPES,
  readPublicFilters,
  searchPublicDocs,
  type PublicFilters,
} from "@/lib/public-docs";

export const metadata: Metadata = {
  title: "Browse documents",
  description: "Search and filter the ordinances and resolutions of the Sangguniang Bayan of Del Gallego.",
};

export default function BrowsePage({ searchParams }: PageProps<"/browse">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Browse documents</h1>
        <p className="text-muted-foreground">
          Enacted ordinances, approved resolutions and other records published by the Sangguniang Bayan.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading documents…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/browse">["searchParams"] }) {
  const f = readPublicFilters(await searchParams);
  const [{ rows, total, page }, index] = await Promise.all([searchPublicDocs(f), getPublicIndex()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Object.entries(f).some(([k, v]) => k !== "page" && v);

  return (
    <>
      <form className="grid gap-3 rounded-xl border bg-card shadow-xs p-4 sm:grid-cols-2 lg:grid-cols-3" role="search" aria-label="Filter documents">
        <label className="space-y-1 sm:col-span-2 lg:col-span-3">
          <span className="text-sm font-medium">Search</span>
          <input
            name="q"
            type="search"
            defaultValue={f.q}
            placeholder="Words in the title, keywords or summary, or a number such as ORD-2026-003"
            className={inputClass}
          />
        </label>
        <Filter name="type" label="Type" value={f.type} options={PUBLIC_TYPES.map((t) => [t.value, t.label])} />
        <Filter name="year" label="Year (series)" value={f.year} options={index.years.map((y) => [String(y), String(y)])} />
        <Filter name="status" label="Status" value={f.status} options={LEGAL_STATUSES.map((s) => [s.value, s.label])} />
        <Filter name="category" label="Subject" value={f.category} options={index.categories.map((c) => [c.code, c.name])} />
        <Filter name="committee" label="Committee" value={f.committee} options={index.committees.map((c) => [c.id, c.name])} />
        <div className="flex items-end gap-2">
          <button type="submit" className={cn(buttonVariants(), "h-11 px-4")}>Apply filters</button>
          {filtered && <Link href="/browse" className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>Clear</Link>}
        </div>
      </form>

      <p className="text-sm text-muted-foreground" role="status">
        {total === 0
          ? "No documents found"
          : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total} ${total === 1 ? "document" : "documents"}`}
      </p>

      {rows.length ? (
        <DocList docs={rows} />
      ) : (
        <EmptyNote>
          {filtered
            ? "No published documents match these filters. Try fewer filters or different words."
            : "No documents have been published yet. Please check back soon."}
        </EmptyNote>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={pageHref(f, page - 1)} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>Previous</Link>
          ) : <span />}
          <span className="text-sm text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? (
            <Link href={pageHref(f, page + 1)} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>Next</Link>
          ) : <span />}
        </nav>
      )}
    </>
  );
}

function pageHref(f: PublicFilters, page: number): string {
  const params = new URLSearchParams(
    Object.entries({ ...f, page: String(page) }).filter((e): e is [string, string] => Boolean(e[1])),
  );
  return `/browse?${params}`;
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
