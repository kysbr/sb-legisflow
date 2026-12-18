import Link from "next/link";
import { Suspense } from "react";
import { NavLink } from "@/components/nav-link";
import { Seal } from "@/components/seal";
import { t } from "@/lib/i18n";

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
        <p className="mx-auto max-w-6xl px-4 py-1.5">
          Republic of the Philippines · Province of {t.org.province}
        </p>
      </div>
      <header className="z-30 border-b-2 sm:sticky sm:top-0 border-highlight bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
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
          <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto">
            {/* The highlight needs the current URL; plain links show until it is known. */}
            <Suspense fallback={<NavItems highlight={false} />}>
              <NavItems highlight />
            </Suspense>
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {children}
      </main>

      <footer className="border-t-4 border-highlight bg-navy text-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm sm:grid-cols-[1fr_auto]">
          <div className="flex gap-4">
            <Seal className="size-14 ring-white/20" />
            <div className="space-y-1">
              <p className="font-semibold">{t.org.body} ng Del Gallego</p>
              <p className="text-white/80">{t.org.lgu}, {t.org.province}</p>
              <p className="max-w-prose pt-2 text-white/75">{t.public.disclaimer}</p>
            </div>
          </div>
          <ul className="space-y-2 sm:text-right">
            <li><Link href="/about" className="underline-offset-4 hover:underline">About and contact</Link></li>
            <li><Link href="/privacy" className="underline-offset-4 hover:underline">{t.public.privacy}</Link></li>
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
    "rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-navy/80 hover:bg-accent hover:text-navy";
  return nav.map((item) =>
    highlight ? (
      <NavLink
        key={item.href}
        href={item.href}
        exact={item.exact}
        className={className}
        activeClassName="text-primary shadow-[inset_0_-3px_0_var(--highlight)] rounded-b-none"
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
