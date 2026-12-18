import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { BOARD_ROLES, CONSOLE_ROLES, MEMBER_PORTAL_ROLES, requireRole } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getUnreadCount } from "@/lib/notifications";

export const metadata: Metadata = { title: t.members.title };

// Every Members Portal screen depends on who is signed in.
export const instant = false;

const baseNav = [
  { href: "/members", label: t.members.nav.home, exact: true },
  { href: "/members/matters", label: t.members.nav.matters },
  { href: "/members/calendar", label: t.members.nav.calendar },
  { href: "/members/committees", label: t.members.nav.committees },
  { href: "/members/notifications", label: t.members.nav.notifications },
];

export default async function MembersLayout({ children }: LayoutProps<"/members">) {
  const user = await requireRole(MEMBER_PORTAL_ROLES, "/members");
  const unread = await getUnreadCount();
  // The management view is for the Vice Mayor (and the SB Secretary).
  const nav = BOARD_ROLES.includes(user.role)
    ? [...baseNav.slice(0, 1), { href: "/members/board", label: t.members.nav.board }, ...baseNav.slice(1)]
    : baseNav;
  return (
    <AppShell
      title={t.members.title}
      nav={nav}
      user={user}
      unread={unread}
      switchTo={
        CONSOLE_ROLES.includes(user.role)
          ? { href: "/console", label: t.console.title }
          : undefined
      }
    >
      {children}
    </AppShell>
  );
}
