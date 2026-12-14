import Link from "next/link";
import { NavLink } from "@/components/nav-link";
import { Seal } from "@/components/seal";
import { t } from "@/lib/i18n";

type NavItem = { href: string; label: string; exact?: boolean };

/**
 * Signed-in layout shared by the Secretary Console and the Members Portal:
 * a navy sidebar on wide screens, a scrollable top bar on phones.
 */
export function AppShell({
  title,
  nav,
  children,
}: {
  title: string;
  nav: NavItem[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-3">
          <Seal className="size-9" />
          <Link href="/" className="leading-tight">
            <span className="block text-sm font-semibold">{t.org.system}</span>
            <span className="block text-xs opacity-80">{title}</span>
          </Link>
        </div>
        <nav
          aria-label={title}
          className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible"
        >
          {nav.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              exact={item.exact}
              className="rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap hover:bg-sidebar-accent"
              activeClassName="bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main id="main" className="w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
        {children}
      </main>
    </div>
  );
}
