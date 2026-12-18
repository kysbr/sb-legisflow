import Link from "next/link";
import { Suspense } from "react";
import { Clock, MapPin, Search } from "lucide-react";
import { NavLink } from "@/components/nav-link";
import { Seal } from "@/components/seal";
import { t } from "@/lib/i18n";
import { OFFICE } from "@/lib/office";

const nav = [
  { href: "/", label: t.public.nav.home, exact: true },
  { href: "/browse", label: t.public.nav.browse },
  { href: "/categories", label: t.public.nav.categories },
  { href: "/about", label: t.public.nav.about },
];

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="bg-navy text-xs text-white/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2">
          <p>Republic of the Philippines · Province of {t.org.province}</p>
          <p className="hidden items-center gap-1.5 md:flex">
            <Clock aria-hidden="true" className="size-3.5 text-highlight" />
            Office hours: {OFFICE.hours}
          </p>
        </div>
      </div>
      <header className="z-30 border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-6">
          <Link href="/" className="flex items-center gap-3">
            <Seal preload className="size-12" />
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-navy">
                {t.org.body} ng Del Gallego
              </span>
              <span className="block text-sm text-muted-foreground">
                {t.org.lgu}, {t.org.province}
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto">
              {/* The highlight needs the current URL; plain links show until it is known. */}
              <Suspense fallback={<NavItems highlight={false} />}>
                <NavItems highlight />
              </Suspense>
            </nav>
            <Link
              href="/browse"
              className="ml-auto hidden h-10 shrink-0 items-center gap-2 rounded-full bg-navy px-4 text-sm font-semibold text-white hover:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:inline-flex"
            >
              <Search aria-hidden="true" className="size-4" />
              Search records
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {children}
      </main>

      <footer className="mt-16 border-t-4 border-highlight bg-navy text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-[1.6fr_1fr_1fr]">
          <div className="flex gap-4">
            <Seal className="size-14 shrink-0 ring-white/20" />
            <div className="space-y-1">
              <p className="font-semibold">{t.org.body} ng Del Gallego</p>
              <p className="text-white/80">{t.org.lgu}, {t.org.province}</p>
              <p className="max-w-prose pt-2 text-white/70">{t.public.disclaimer}</p>
            </div>
          </div>
          <div className="space-y-3">
            <p className="font-semibold text-highlight">Records</p>
            <ul className="space-y-2 text-white/85">
              <li><Link href="/browse" className="underline-offset-4 hover:underline">Browse all records</Link></li>
              <li><Link href="/categories" className="underline-offset-4 hover:underline">Subjects</Link></li>
              <li><Link href="/about" className="underline-offset-4 hover:underline">About and contact</Link></li>
              <li><Link href="/privacy" className="underline-offset-4 hover:underline">{t.public.privacy}</Link></li>
            </ul>
          </div>
          <div className="space-y-3">
            <p className="font-semibold text-highlight">{OFFICE.name}</p>
            <ul className="space-y-2 text-white/85">
              <li className="flex gap-2"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-white/60" />{OFFICE.address}</li>
              <li className="flex gap-2"><Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-white/60" />{OFFICE.hours}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <ul className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-4 text-xs text-white/70">
            <li><Link href="/members" className="underline-offset-4 hover:underline">{t.members.title}</Link></li>
            <li><Link href="/console" className="underline-offset-4 hover:underline">{t.console.title}</Link></li>
          </ul>
        </div>
      </footer>
    </>
  );
}

function NavItems({ highlight }: { highlight: boolean }) {
  const className =
    "rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-navy/75 hover:bg-accent hover:text-navy";
  return nav.map((item) =>
    highlight ? (
      <NavLink
        key={item.href}
        href={item.href}
        exact={item.exact}
        className={className}
        activeClassName="bg-secondary text-primary ring-1 ring-highlight"
      >
        {item.label}
      </NavLink>
    ) : (
      <Link key={item.href} href={item.href} className={className}>
        {item.label}
      </Link>
    ),
  );
}
