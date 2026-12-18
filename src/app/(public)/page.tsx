import Link from "next/link";
import { MapStory } from "@/components/map-story";
import { DocList, EmptyNote, SearchBox } from "@/components/public-docs";
import { getPublicIndex, getRecentDocs, PUBLIC_TYPES } from "@/lib/public-docs";
import { OFFICE } from "@/lib/office";
import { t } from "@/lib/i18n";

export default async function PublicHome() {
  const [recent, index] = await Promise.all([getRecentDocs(6), getPublicIndex()]);
  const subjects = index.categories.filter((c) => c.count > 0);

  const count = (type: string) => index.typeCounts[type] ?? 0;

  // Five captions, read in order as the map moves from the whole town to the
  // Municipal Hall. Each one says what the site is for at that step.
  const steps = [
    <div key="town" className="space-y-5">
      <h1 className="text-3xl leading-tight font-semibold text-navy sm:text-5xl">{t.org.body} ng Del Gallego</h1>
      <p className="text-lg text-muted-foreground">
        The ordinances and resolutions that govern Del Gallego&apos;s 32 barangays, published for anyone to read.
      </p>
      <SearchBox />
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Browse by type">
        {PUBLIC_TYPES.map((type) => (
          <li key={type.value}>
            <Link href={`/browse?type=${type.value}`} className="font-semibold text-primary underline underline-offset-4 hover:text-navy">
              {type.label}
            </Link>{" "}
            <span className="font-mono text-muted-foreground">{count(type.value)}</span>
          </li>
        ))}
      </ul>
    </div>,
    <Caption key="barangays" title="Rules for every barangay">
      Municipal ordinances apply across the town. Barangay ordinances come to the Sangguniang Bayan for review, and
      the reviewed ones are published here too.{" "}
      <Link href="/browse?type=barangay_ordinance" className="font-semibold text-primary underline underline-offset-4">
        Barangay ordinances ({count("barangay_ordinance")})
      </Link>
    </Caption>,
    <Caption key="process" title="From proposal to published law">
      Each measure is filed, referred to a committee, heard, and voted on in session. Enacted ordinances and approved
      resolutions are then published here, with the full text.
    </Caption>,
    <Caption key="hall" title={OFFICE.name}>
      {OFFICE.address}. {OFFICE.hours}. Certified true copies, which this site does not issue, are requested here.{" "}
      <Link href="/about" className="font-semibold text-primary underline underline-offset-4">
        Contact the office
      </Link>
    </Caption>,
    <Caption key="place" title="Find records by place">
      Drag the map to look around, then tap a barangay, or pick one below, to search the records that mention it.
    </Caption>,
  ];

  return (
    <>
      <MapStory steps={steps} />

      <div className="mx-auto max-w-6xl space-y-section px-4 py-section">
        <section aria-labelledby="recent" className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
          <div className="space-y-5">
            <h2 id="recent" className="text-2xl font-semibold text-navy">Latest records</h2>
            <dl className="border-t border-rule text-sm">
              {PUBLIC_TYPES.map((type) => (
                <div key={type.value} className="flex items-baseline justify-between gap-3 border-b border-rule py-2">
                  <dt>
                    <Link href={`/browse?type=${type.value}`} className="text-primary underline-offset-4 hover:underline">
                      {type.label}
                    </Link>
                  </dt>
                  <dd className="font-mono text-muted-foreground">{index.typeCounts[type.value] ?? 0}</dd>
                </div>
              ))}
            </dl>
            <Link href="/browse" className="inline-block font-semibold text-primary underline underline-offset-4 hover:text-navy">
              All {index.total} records
            </Link>
          </div>
          {recent.length ? (
            <DocList docs={recent} />
          ) : (
            <EmptyNote>No documents have been published yet.</EmptyNote>
          )}
        </section>

        {subjects.length > 0 && (
          <section aria-labelledby="topics" className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
            <h2 id="topics" className="text-2xl font-semibold text-navy">Subjects</h2>
            <ul className="border-t border-rule sm:columns-2 sm:gap-x-10">
              {subjects.map((c) => (
                <li key={c.code} className="break-inside-avoid border-b border-rule">
                  <Link
                    href={`/browse?category=${c.code}`}
                    className="flex items-baseline justify-between gap-3 py-2.5 text-primary underline-offset-4 hover:underline"
                  >
                    {c.name}
                    <span className="font-mono text-sm text-muted-foreground">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

function Caption({ title, children }: { title: string; children: React.ReactNode }) {
  // Captions over the map: a heading and one short paragraph.
  return (
    <div className="space-y-2">
      <h2 className="text-2xl leading-snug font-semibold text-navy">{title}</h2>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}
