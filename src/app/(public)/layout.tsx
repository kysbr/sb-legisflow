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
      <header className="border-b-4 border-highlight bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="flex items-center gap-3">
            <Seal />
            <span className="leading-tight">
              <span className="block font-semibold">
                {t.org.body} ng Del Gallego
              </span>
              <span className="block text-sm opacity-85">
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

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>

      <footer className="border-t bg-muted">
        <div className="mx-auto max-w-5xl space-y-2 px-4 py-6 text-sm text-muted-foreground">
          <p>{t.public.disclaimer}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacy" className="underline underline-offset-4">
              {t.public.privacy}
            </Link>
            <Link href="/members" className="underline underline-offset-4">
              {t.members.title}
            </Link>
            <Link href="/console" className="underline underline-offset-4">
              {t.console.title}
            </Link>
          </p>
        </div>
      </footer>
    </>
  );
}

function NavItems({ highlight }: { highlight: boolean }) {
  const className = "rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap hover:bg-white/10";
  return nav.map((item) =>
    highlight ? (
      <NavLink
        key={item.href}
        href={item.href}
        exact={item.exact}
        className={className}
        activeClassName="bg-white/15 underline underline-offset-4"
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
