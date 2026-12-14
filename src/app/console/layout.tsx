import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.console.title };

const nav = [
  { href: "/console", label: t.console.nav.dashboard, exact: true },
  { href: "/console/matters/new", label: t.console.nav.newMatter },
  { href: "/console/registry", label: t.console.nav.registry },
  { href: "/console/calendar", label: t.console.nav.calendar },
  { href: "/console/documents", label: t.console.nav.documents },
  { href: "/console/actions", label: t.console.nav.actions },
  { href: "/console/settings", label: t.console.nav.settings },
];

export default function ConsoleLayout({ children }: LayoutProps<"/console">) {
  return (
    <AppShell title={t.console.title} nav={nav}>
      {children}
    </AppShell>
  );
}
