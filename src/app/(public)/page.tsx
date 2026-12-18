import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DelGallegoMap } from "@/components/del-gallego-map";
import { DocList, EmptyNote, SearchBox } from "@/components/public-docs";
import { getPublicIndex, getRecentDocs, PUBLIC_TYPES } from "@/lib/public-docs";
import { t } from "@/lib/i18n";

export default async function PublicHome() {
  const [recent, index] = await Promise.all([getRecentDocs(6), getPublicIndex()]);
  const topCategories = index.categories.filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 8);

  return (
    <div className="space-y-10">
      <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" aria-labelledby="welcome">
        <div className="space-y-5 lg:pt-6">
          <p className="inline-flex items-center gap-2 rounded-full bg-highlight/25 px-3 py-1 text-sm font-semibold text-navy ring-1 ring-highlight/60">
            <span aria-hidden="true" className="size-2 rounded-full bg-highlight ring-2 ring-white" />
            Official legislative records
          </p>
          <h1 id="welcome" className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">{t.public.tagline}</h1>
          <p className="max-w-prose text-lg text-muted-foreground">
            Search and read enacted ordinances, approved resolutions and other public records of the
            Sangguniang Bayan of Del Gallego, Camarines Sur.
          </p>
          <SearchBox />
          <ul className="flex flex-wrap gap-2" aria-label="Browse by type">
            {PUBLIC_TYPES.map((type) => (
              <li key={type.value}>
                <Link
                  href={`/browse?type=${type.value}`}
                  className="inline-flex h-10 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium text-navy hover:border-primary hover:bg-accent"
                >
                  {type.label}
                  <span className="rounded-full bg-secondary px-2 text-xs font-semibold text-primary">{index.typeCounts[type.value] ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div id="del-gallego-map" className="space-y-2">
          <h2 className="sr-only">Map of Del Gallego</h2>
          <DelGallegoMap className="h-[22rem] sm:h-[28rem] lg:h-[32rem]" />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="recent">
        <div className="flex items-end justify-between gap-3">
          <SectionTitle id="recent">Recently published</SectionTitle>
          {recent.length > 0 && (
            <Link href="/browse" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
              See all {index.total} <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
        {recent.length ? (
          <DocList docs={recent} />
        ) : (
          <EmptyNote>No documents have been published yet. Please check back soon.</EmptyNote>
        )}
      </section>

      {topCategories.length > 0 && (
        <section className="space-y-3" aria-labelledby="topics">
          <div className="flex items-end justify-between gap-3">
            <SectionTitle id="topics">Browse by subject</SectionTitle>
            <Link href="/categories" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
              All subjects <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {topCategories.map((c) => (
              <li key={c.code}>
                <Link
                  href={`/browse?category=${c.code}`}
                  className="flex h-full items-center justify-between gap-3 rounded-xl border bg-card p-4 font-medium text-navy shadow-xs hover:border-primary hover:bg-accent"
                >
                  {c.name}
                  <span className="rounded-full bg-secondary px-2 text-xs font-semibold text-primary">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-xl font-bold tracking-tight text-navy">
      <span aria-hidden="true" className="h-6 w-1.5 rounded-full bg-highlight" />
      {children}
    </h2>
  );
}
