import Link from "next/link";
import { MapStory, type StoryStep } from "@/components/map-story";
import { DocList, EmptyNote, SearchBox } from "@/components/public-docs";
import { getPublicIndex, getRecentDocs, PUBLIC_TYPES } from "@/lib/public-docs";
import { OFFICE } from "@/lib/office";
import { t } from "@/lib/i18n";

export default async function PublicHome() {
  const [recent, index] = await Promise.all([getRecentDocs(6), getPublicIndex()]);
  const subjects = index.categories.filter((c) => c.count > 0);

  const steps: StoryStep[] = [
    {
      stop: "ph",
      content: (
        <div className="space-y-5">
          <h1 className="text-3xl leading-tight font-semibold text-navy sm:text-5xl">
            {t.org.body} ng Del Gallego
          </h1>
          <p className="text-lg text-muted-foreground">{t.public.tagline}, Del Gallego, Camarines Sur.</p>
          <SearchBox />
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Browse by type">
            {PUBLIC_TYPES.map((type) => (
              <li key={type.value}>
                <Link href={`/browse?type=${type.value}`} className="font-semibold text-primary underline underline-offset-4 hover:text-navy">
                  {type.label}
                </Link>{" "}
                <span className="font-mono text-muted-foreground">{index.typeCounts[type.value] ?? 0}</span>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      stop: "cs",
      content: (
        <Caption title="Camarines Sur, at the Quezon border">
          Del Gallego is on the western edge of Camarines Sur, next to Quezon province.
        </Caption>
      ),
    },
    {
      stop: "dg",
      content: (
        <Caption title="32 barangays between the hills and Ragay Gulf">
          The gold line is the municipal boundary as mapped in OpenStreetMap.
        </Caption>
      ),
    },
    {
      stop: "hall",
      content: (
        <Caption title="The Municipal Hall, Poblacion">
          {OFFICE.name}. {OFFICE.hours}. Certified true copies of ordinances and resolutions are issued here.
        </Caption>
      ),
    },
    {
      stop: "free",
      content: (
        <Caption title="Look around">
          Drag to move. Right-drag, or use two fingers, to tilt. Tap a barangay for the records that mention it.
        </Caption>
      ),
    },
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
  return (
    <div className="space-y-2">
      <h2 className="text-2xl leading-snug font-semibold text-navy">{title}</h2>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}
