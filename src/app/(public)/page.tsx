import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DocList, EmptyNote, SearchBox } from "@/components/public-docs";
import { getPublicIndex, getRecentDocs, PUBLIC_TYPES } from "@/lib/public-docs";
import { t } from "@/lib/i18n";

export default async function PublicHome() {
  const [recent, index] = await Promise.all([getRecentDocs(6), getPublicIndex()]);
  const topCategories = index.categories.filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 8);

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-primary sm:text-4xl">{t.public.tagline}</h1>
        <SearchBox />
        <ul className="flex flex-wrap gap-2" aria-label="Browse by type">
          {PUBLIC_TYPES.map((type) => (
            <li key={type.value}>
              <Link
                href={`/browse?type=${type.value}`}
                className="inline-flex h-10 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium hover:bg-muted"
              >
                {type.label}
                <span className="text-muted-foreground">{index.typeCounts[type.value] ?? 0}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" aria-labelledby="recent">
        <div className="flex items-end justify-between gap-3">
          <h2 id="recent" className="text-xl font-semibold tracking-tight">Recently published</h2>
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
            <h2 id="topics" className="text-xl font-semibold tracking-tight">Browse by subject</h2>
            <Link href="/categories" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
              All subjects <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {topCategories.map((c) => (
              <li key={c.code}>
                <Link
                  href={`/browse?category=${c.code}`}
                  className="flex h-full items-center justify-between gap-3 rounded-lg border bg-card p-4 font-medium hover:bg-muted"
                >
                  {c.name}
                  <span className="text-sm text-muted-foreground">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
