import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Calendar } from "@/components/calendar-view";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar & scheduling" };

export default function ConsoleCalendarPage({ searchParams }: PageProps<"/console/calendar">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-navy">Calendar & scheduling</h1>
          <p className="text-muted-foreground">Committee hearings, sessions and learning sessions, with invitations and RSVPs.</p>
        </div>
        <Link href="/console/calendar/new" className={cn(buttonVariants(), "h-11 gap-2 px-4")}>
          <Plus aria-hidden="true" /> Schedule event
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading the calendar…</p>}>
        <Calendar searchParams={searchParams} basePath="/console/calendar" />
      </Suspense>
    </div>
  );
}
