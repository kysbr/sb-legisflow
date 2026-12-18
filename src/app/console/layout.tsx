import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { CONSOLE_ROLES, requireRole } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getUnreadCount } from "@/lib/notifications";

export const metadata: Metadata = { title: t.console.title };

// Every Console screen depends on who is signed in; there is no shared static shell.
export const instant = false;

const nav = [
  { href: "/console", label: t.console.nav.dashboard, exact: true },
  { href: "/console/matters/new", label: t.console.nav.newMatter },
  { href: "/console/registry", label: t.console.nav.registry },
  { href: "/console/calendar", label: t.console.nav.calendar },
  { href: "/console/documents", label: t.console.nav.documents },
  { href: "/console/actions", label: t.console.nav.actions },
  { href: "/console/settings", label: t.console.nav.settings },
];

export default async function ConsoleLayout({ children }: LayoutProps<"/console">) {
  const user = await requireRole(CONSOLE_ROLES, "/console");
  const unread = await getUnreadCount();
  return (
    <AppShell
      title={t.console.title}
      nav={nav}
      user={user}
      unread={unread}
      switchTo={{ href: "/members", label: t.members.title }}
    >
      {children}
    </AppShell>
  );
}
