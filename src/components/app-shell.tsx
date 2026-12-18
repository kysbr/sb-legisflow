import Link from "next/link";
import { Bell } from "lucide-react";
import { NavLink } from "@/components/nav-link";
import { Seal } from "@/components/seal";
import { signOut } from "@/app/login/actions";
import type { CurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";

type NavItem = { href: string; label: string; exact?: boolean };

/**
 * Signed-in layout shared by the Secretary Console and the Members Portal:
 * a white sidebar on wide screens and a scrollable top bar on phones, both
 * capped with the gold rule used across the site. Surfaces are separated by
 * thin rules, not shadows.
 */
export function AppShell({
  title,
  nav,
  user,
  switchTo,
  unread,
  children,
}: {
  title: string;
  nav: NavItem[];
  user: CurrentUser;
  /** A link to the other signed-in interface, for roles that may use both. */
  switchTo?: { href: string; label: string };
  /** Unread notifications, for the bell. */
  unread?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background md:flex-row">
      <aside className="flex flex-col border-t-4 border-b border-t-highlight border-b-rule bg-sidebar text-sidebar-foreground print:hidden md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0 md:border-r-rule">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-3">
          <Seal className="size-10" />
          <Link href="/" className="leading-tight">
            <span className="block font-serif text-base font-semibold text-navy">{t.org.system}</span>
            <span className="block text-xs text-muted-foreground">{title}</span>
          </Link>
          {unread !== undefined && (
            <Link
              href="/members/notifications"
              className="relative ml-auto grid size-10 place-items-center rounded-sm text-navy hover:bg-sidebar-accent"
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <Bell aria-hidden="true" className="size-5" />
              {unread > 0 && (
                <span aria-hidden="true" className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-sm bg-highlight px-1 text-xs font-semibold text-highlight-foreground">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          )}
        </div>
        <nav
          aria-label={title}
          className="flex overflow-x-auto px-2 md:flex-1 md:flex-col md:gap-0.5 md:overflow-visible md:px-0 md:py-3"
        >
          {nav.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              exact={item.exact}
              className="border-b-[3px] border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-sidebar-foreground/80 hover:text-navy md:border-b-0 md:border-l-[3px] md:hover:border-rule"
              activeClassName="border-sidebar-primary font-semibold text-navy md:border-sidebar-primary md:hover:border-sidebar-primary"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-3 border-t border-sidebar-border px-4 py-3 md:block md:space-y-2">
          <p className="min-w-0 text-sm leading-tight">
            <span className="sr-only">{t.auth.signedInAs} </span>
            <span className="block truncate font-semibold text-navy">{user.name}</span>
            <span className="block text-xs text-muted-foreground">{t.roles[user.role]}</span>
          </p>
          <div className="flex shrink-0 items-center gap-3 text-sm">
            {switchTo && (
              <Link href={switchTo.href} className="font-medium text-primary underline underline-offset-4 hover:opacity-90">
                {switchTo.label}
              </Link>
            )}
            <form action={signOut}>
              <button type="submit" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
                {t.auth.signOut}
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main id="main" className="w-full max-w-6xl min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        {children}
      </main>
    </div>
  );
}
