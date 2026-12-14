import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.members.title };

const nav = [
  { href: "/members", label: t.members.nav.home, exact: true },
  { href: "/members/matters", label: t.members.nav.matters },
  { href: "/members/calendar", label: t.members.nav.calendar },
  { href: "/members/committees", label: t.members.nav.committees },
  { href: "/members/notifications", label: t.members.nav.notifications },
];

export default function MembersLayout({ children }: LayoutProps<"/members">) {
  return (
    <AppShell title={t.members.title} nav={nav}>
      {children}
    </AppShell>
  );
}
