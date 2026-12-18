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
 * a navy sidebar on wide screens, a scrollable top bar on phones.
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
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="flex flex-col bg-sidebar print:hidden text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-3">
          <Seal className="size-9" />
          <Link href="/" className="leading-tight">
            <span className="block text-sm font-semibold">{t.org.system}</span>
            <span className="block text-xs opacity-80">{title}</span>
          </Link>
          {unread !== undefined && (
            <Link
              href="/members/notifications"
              className="relative ml-auto grid size-10 place-items-center rounded-md hover:bg-sidebar-accent"
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <Bell aria-hidden="true" className="size-5" />
              {unread > 0 && (
                <span aria-hidden="true" className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-full bg-highlight px-1 text-xs font-semibold text-highlight-foreground">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          )}
        </div>
        <nav
          aria-label={title}
          className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-1 md:flex-col md:overflow-visible"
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
        <div className="flex items-center justify-between gap-3 border-t border-sidebar-border px-4 py-3 md:block md:space-y-2">
          <p className="min-w-0 text-sm leading-tight">
            <span className="sr-only">{t.auth.signedInAs} </span>
            <span className="block truncate font-medium">{user.name}</span>
            <span className="block text-xs opacity-80">{t.roles[user.role]}</span>
          </p>
          <div className="flex shrink-0 items-center gap-3 text-sm">
            {switchTo && (
              <Link href={switchTo.href} className="underline underline-offset-4 hover:opacity-90">
                {switchTo.label}
              </Link>
            )}
            <form action={signOut}>
              <button type="submit" className="underline underline-offset-4 hover:opacity-90">
                {t.auth.signOut}
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main id="main" className="w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
        {children}
      </main>
    </div>
  );
}
