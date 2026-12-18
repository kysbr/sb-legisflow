import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EVENT_TYPES, getEvent, manilaParts } from "@/lib/events";
import { formatInvitees } from "@/lib/invitees";
import { EventForm } from "../../event-form";
import { getEventFormOptions } from "../../form-options";

export const metadata: Metadata = { title: "Edit event" };

export default function EditEventPage({ params }: PageProps<"/console/calendar/[id]/edit">) {
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-navy">Edit or reschedule</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditEvent params={params} />
      </Suspense>
    </div>
  );
}

async function EditEvent({ params }: { params: PageProps<"/console/calendar/[id]/edit">["params"] }) {
  const { id } = await params;
  const [event, options] = await Promise.all([getEvent(id), getEventFormOptions()]);
  if (!event) notFound();
  if (event.status === "cancelled") {
    return (
      <p className="rounded-lg border bg-muted p-4">
        This event was cancelled and cannot be changed. <Link href="/console/calendar/new" className="text-primary underline underline-offset-4">Schedule a new one</Link> instead.
      </p>
    );
  }

  const start = manilaParts(event.starts_at);
  // Matters already linked stay selectable even if they have since closed.
  const matters = [
    ...event.matters.filter((m) => !options.matters.some((o) => o.id === m.id)),
    ...options.matters,
  ];
  return (
    <EventForm
      values={{
        id: event.id,
        type: event.type,
        title: event.title,
        committee_id: event.committee_id ?? "",
        date: start.date,
        start_time: start.time,
        end_time: manilaParts(event.ends_at).time,
        venue: event.venue ?? "",
        online_link: event.online_link ?? "",
        agenda: event.agenda ?? "",
        matter_ids: event.matters.map((m) => m.id),
        user_ids: event.invites.filter((i) => i.user_id).map((i) => i.user_id as string),
        externals: formatInvitees(event.invites.filter((i) => !i.user_id).map((i) => ({ name: i.external_name, email: i.external_email }))),
      }}
      types={EVENT_TYPES}
      committees={options.committees}
      people={options.people}
      matters={matters}
      committeeMembers={options.committeeMembers}
      cancelHref={`/console/calendar/${event.id}`}
    />
  );
}
