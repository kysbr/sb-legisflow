import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BookOpenText,
  Building2,
  CalendarDays,
  FileCheck2,
  FileText,
  Landmark,
  LayoutGrid,
  MapPinned,
  ScrollText,
  Search,
  Stamp,
  Tags,
} from "lucide-react";
import { DelGallegoMap } from "@/components/del-gallego-map";
import { DocList, EmptyNote, SearchBox } from "@/components/public-docs";
import { dms, TOWN_CENTRE } from "@/lib/del-gallego";
import { getPublicIndex, getRecentDocs } from "@/lib/public-docs";
import { t } from "@/lib/i18n";

/** Del Gallego has 32 barangays (the map shows the three Poblacion zones as one point). */
const BARANGAY_COUNT = 32;
const FOUNDED = 1937;

export default async function PublicHome() {
  const [recent, index] = await Promise.all([getRecentDocs(6), getPublicIndex()]);
  const topCategories = index.categories.filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 8);
  const count = (type: string) => index.typeCounts[type] ?? 0;

  const services = [
    { href: "/browse?type=ordinance", icon: ScrollText, label: "Ordinances", note: `${count("ordinance")} published` },
    { href: "/browse?type=resolution", icon: FileCheck2, label: "Resolutions", note: `${count("resolution")} published` },
    { href: "/browse?type=barangay_ordinance", icon: Landmark, label: "Barangay ordinances", note: `${count("barangay_ordinance")} reviewed` },
    { href: "/categories", icon: LayoutGrid, label: "Subjects", note: "Browse by topic" },
    { href: "/about", icon: Building2, label: "About the SB", note: "Office and contact" },
  ];

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* Hero: a photo card with the search on top, as on a travel site. */}
      <div>
        <section aria-labelledby="welcome" className="relative isolate overflow-hidden rounded-[1.75rem] bg-navy">
          <Image
            src="/brand/hero-river.jpg"
            alt=""
            fill
            preload
            sizes="(min-width: 1152px) 1152px, 100vw"
            className="-z-10 object-cover"
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-navy/65 sm:bg-transparent sm:bg-gradient-to-r sm:from-navy/85 sm:via-navy/45 sm:to-transparent" />
          <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-1/3 bg-gradient-to-b from-navy/35 to-transparent" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-navy/60 to-transparent" />
          <div className="max-w-2xl space-y-6 px-6 pt-12 pb-24 sm:px-12 sm:pt-16 sm:pb-32 lg:pt-20 lg:pb-36">
            <p className="inline-flex items-center gap-2 rounded-full bg-highlight px-3 py-1 text-sm font-semibold text-highlight-foreground">
              <Stamp aria-hidden="true" className="size-4" />
              Bayan ng Del Gallego · Est. {FOUNDED}
            </p>
            <h1 id="welcome" className="text-4xl leading-[1.05] font-bold tracking-tight text-white sm:text-6xl">
              {t.org.body} ng Del Gallego
            </h1>
            <p className="max-w-xl text-lg text-white/85">
              Search and read the enacted ordinances, approved resolutions and other public records of the
              municipal legislature of Del Gallego, Camarines Sur.
            </p>
            <SearchBox tone="hero" />
            <div className="flex flex-wrap gap-3">
              <a
                href="#explore"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-highlight/60 focus-visible:outline-none"
              >
                Explore the town in 3D <ArrowDown aria-hidden="true" className="size-4" />
              </a>
              <Link
                href="/browse"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-navy hover:bg-white/90 focus-visible:ring-3 focus-visible:ring-highlight/60 focus-visible:outline-none"
              >
                Browse all records <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Quick links, overlapping the hero like a government portal's service bar. */}
        <nav aria-label="Records and information" className="relative z-10 mx-3 -mt-14 sm:mx-8">
          <ul className="grid grid-cols-2 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 shadow-navy/10 ring-border sm:grid-cols-3 lg:grid-cols-5">
            {services.map(({ href, icon: Icon, label, note }) => (
              <li key={href} className="border-r border-b border-border last:col-span-2 last:border-r-0 sm:last:col-span-1">
                <Link
                  href={href}
                  className="group flex h-full flex-col items-center gap-2 px-3 py-5 text-center hover:bg-accent focus-visible:bg-accent focus-visible:outline-none sm:py-6"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary ring-2 ring-transparent transition group-hover:bg-highlight group-hover:text-navy group-hover:ring-highlight/40">
                    <Icon aria-hidden="true" className="size-6" />
                  </span>
                  <span className="font-semibold text-navy">{label}</span>
                  <span className="text-xs text-muted-foreground">{note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Why this site: words and figures on the left, three feature cards on the right. */}
      <section aria-labelledby="about-records" className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center">
        <div className="space-y-6">
          <SectionKicker>Open legislative records</SectionKicker>
          <h2 id="about-records" className="max-w-lg text-3xl font-bold tracking-tight text-navy">
            Every public record of the Sangguniang Bayan, in one place
          </h2>
          <p className="max-w-prose text-muted-foreground">
            Ordinances and resolutions are published here once the Sangguniang Bayan acts on them, so residents,
            businesses and barangay officials can read the rules that govern Del Gallego without a trip to the
            Municipal Hall.
          </p>
          <dl className="grid grid-cols-2 gap-6 pt-2 sm:grid-cols-4">
            <Stat icon={FileText} value={index.total.toLocaleString("en-PH")} label="Records published" />
            <Stat icon={Tags} value={String(index.categories.length)} label="Subjects" />
            <Stat icon={MapPinned} value={String(BARANGAY_COUNT)} label="Barangays" />
            <Stat icon={CalendarDays} value={String(FOUNDED)} label="Year founded" />
          </dl>
        </div>
        <ul className="space-y-4">
          <Feature icon={Search} title="Search in seconds">
            Type a word, a number or a year to find an ordinance or resolution.
          </Feature>
          <Feature icon={BookOpenText} title="Read the full text">
            Open each record online, or download its copy to keep.
          </Feature>
          <Feature icon={Stamp} title="Certified copies on request">
            Certified true copies come from the Office of the SB Secretary at the Municipal Hall.
          </Feature>
        </ul>
      </section>

      {/* The 3D map. */}
      <section
        id="explore"
        aria-labelledby="explore-title"
        className="scroll-mt-24 space-y-6 rounded-[1.75rem] bg-navy p-4 text-white sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 px-2 sm:px-0">
          <div className="space-y-2">
            <p className="font-mono text-xs tracking-wider text-highlight uppercase">
              Del Gallego, Camarines Sur · {dms(TOWN_CENTRE.lat, TOWN_CENTRE.lng)}
            </p>
            <h2 id="explore-title" className="text-3xl font-bold tracking-tight">
              Explore Del Gallego in 3D
            </h2>
          </div>
          <p className="max-w-md text-white/75">
            Fly in from Earth to the town, tilt the hills, and tap a barangay to find the records about it.
          </p>
        </div>
        <DelGallegoMap className="h-[26rem] sm:h-[32rem] lg:h-[38rem]" />
      </section>

      {/* Recently published, on a soft panel. */}
      <section aria-labelledby="recent" className="space-y-6 rounded-[1.75rem] bg-muted p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <SectionKicker>Latest</SectionKicker>
            <h2 id="recent" className="text-2xl font-bold tracking-tight text-navy">Recently published</h2>
          </div>
          <p className="max-w-md text-muted-foreground">
            The newest ordinances and resolutions released by the Office of the SB Secretary.
          </p>
        </div>
        {recent.length ? (
          <DocList docs={recent} />
        ) : (
          <EmptyNote>No documents have been published yet. Please check back soon.</EmptyNote>
        )}
        {recent.length > 0 && (
          <Link
            href="/browse"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            See all {index.total} records <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </section>

      {topCategories.length > 0 && (
        <section className="space-y-6" aria-labelledby="topics">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <SectionKicker>Subjects</SectionKicker>
              <h2 id="topics" className="text-2xl font-bold tracking-tight text-navy">Browse by subject</h2>
            </div>
            <Link href="/categories" className="inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              All subjects <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {topCategories.map((c) => (
              <li key={c.code}>
                <Link
                  href={`/browse?category=${c.code}`}
                  className="group flex h-full items-center justify-between gap-3 rounded-2xl border bg-card p-5 font-semibold text-navy shadow-xs transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                >
                  {c.name}
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-primary group-hover:bg-highlight group-hover:text-navy">
                    {c.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SectionKicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold tracking-wide text-primary uppercase">
      <span aria-hidden="true" className="h-1 w-6 rounded-full bg-highlight" />
      {children}
    </p>
  );
}

function Stat({ icon: Icon, value, label }: { icon: React.ElementType; value: string; label: string }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="order-1 mb-1 grid size-11 place-items-center rounded-full bg-navy text-highlight">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      {/* dt comes first for screen readers; the number shows first on screen. */}
      <dt className="order-3 text-sm text-muted-foreground">{label}</dt>
      <dd className="order-2 text-2xl font-bold text-navy">{value}</dd>
    </div>
  );
}

function Feature({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4 rounded-2xl bg-secondary p-4 ring-1 ring-primary/10">
      <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white text-primary shadow-xs">
        <Icon aria-hidden="true" className="size-7" />
      </span>
      <div className="space-y-1">
        <h3 className="font-bold text-navy">{title}</h3>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}
