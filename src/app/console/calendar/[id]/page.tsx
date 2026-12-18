import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { ArrowLeft, CalendarPlus, FileDown, FileText, MapPin, Pencil, Video } from "lucide-react";
import { EventStatusBadge, RsvpBadge, longDay, timeRange } from "@/components/calendar";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { byId, getLookups } from "@/lib/data";
import { documentTypeLabel } from "@/lib/document-names";
import { RSVPS, eventTypeLabel, getEvent, manilaDay, type Rsvp } from "@/lib/events";
import { formatDateTime, manilaToday } from "@/lib/format";
import { setEventStatus } from "../actions";
import { EventUploadForm } from "./event-upload-form";
import { HearingRecordForm } from "./hearing-record-form";

export const metadata: Metadata = { title: "Event" };

export default function ConsoleEventPage({ params, searchParams }: PageProps<"/console/calendar/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/console/calendar" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Calendar
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading the event…</p>}>
        <EventDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EventDetail({ params, searchParams }: Pick<PageProps<"/console/calendar/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  const [event, { people, committees }] = await Promise.all([getEvent(id), getLookups()]);
  if (!event) notFound();

  const person = byId(people);
  const committee = event.committee_id ? byId(committees).get(event.committee_id)?.name : null;
  const members = event.invites.filter((i) => i.user_id);
  const guests = event.invites.filter((i) => !i.user_id);
  const counts = Object.fromEntries((Object.keys(RSVPS) as Rsvp[]).map((r) => [r, members.filter((i) => i.response === r).length]));
  const open = event.status !== "cancelled";
  await io(); // "today" is read per request
  const started = manilaDay(event.starts_at) <= manilaToday();

  return (
    <div className="space-y-6">
      {sp.saved && (
        <p role="status" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Saved. Invitees see it in their Members Portal calendar.
        </p>
      )}

      <header className="space-y-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{eventTypeLabel(event.type)}</span>
          {committee && <span>Committee on {committee}</span>}
          <EventStatusBadge status={event.status} />
        </p>
        <h1 className={cn("text-2xl font-semibold text-navy", !open && "line-through")}>{event.title}</h1>
        <p className="text-lg">{longDay(event.starts_at)} · {timeRange(event)}</p>
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          {event.venue && <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden="true" className="size-4" />{event.venue}</span>}
          {event.online_link && (
            <a href={event.online_link} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4">
              <Video aria-hidden="true" className="size-4" />Join online
            </a>
          )}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {open && (
          <Link href={`/console/calendar/${event.id}/edit`} className={cn(buttonVariants(), "h-11 gap-2 px-4")}>
            <Pencil aria-hidden="true" /> Edit or reschedule
          </Link>
        )}
        <a href={`/console/calendar/${event.id}/kit.pdf`} className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2 px-4")}>
          <FileDown aria-hidden="true" /> Download hearing kit
        </a>
        <a href={`/events/${event.id}/calendar.ics`} className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2 px-4")}>
          <CalendarPlus aria-hidden="true" /> Add to my calendar
        </a>
      </div>
      <p className="max-w-measure text-sm text-muted-foreground">
        The hearing kit is one PDF: a cover, the agenda, a summary of each matter, the attendance sheet, and the PDF files below with each
        matter&apos;s latest draft. Word files are listed but not merged.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Section title="Agenda">
            {event.agenda ? <p className="whitespace-pre-line">{event.agenda}</p> : <Empty>No agenda yet.</Empty>}
          </Section>

          <Section title="Matters taken up">
            {event.matters.length === 0 ? <Empty>None linked.</Empty> : (
              <ul className="divide-y">
                {event.matters.map((m) => (
                  <li key={m.id} className="py-2">
                    <Link href={`/console/matters/${m.ltn}`} className="font-mono text-sm text-primary underline underline-offset-4">{m.ltn}</Link>
                    <span> · {m.subject}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {open && (
            <Section title="Hearing record">
              {started ? (
                <HearingRecordForm
                  eventId={event.id}
                  invitees={event.invites.map((i) => ({
                    id: i.id,
                    name: i.user_id ? person.get(i.user_id)?.name ?? "Former user" : i.external_name ?? i.external_email ?? "Guest",
                    note: i.user_id ? RSVPS[i.response].label : "Outside guest",
                    attended: i.attended,
                  }))}
                  othersPresent={event.others_present}
                  recommendation={event.recommendation}
                  held={event.status === "done"}
                />
              ) : (
                <Empty>Record who attended and the recommendation once the event has been held. Saving the record marks it held.</Empty>
              )}
            </Section>
          )}

          <Section title="Files">
            {event.files.length === 0 ? <Empty>No files yet. Upload the notice, minutes or submissions here.</Empty> : (
              <ul className="divide-y">
                {event.files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium">{f.title}</span>
                      <span className="block text-sm text-muted-foreground">{documentTypeLabel(f.doc_type)} · {formatDateTime(f.uploaded_at)}</span>
                    </span>
                    <a href={`/files/${f.id}`} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-1.5")}>
                      <FileText aria-hidden="true" /> Open
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {open && <EventUploadForm eventId={event.id} />}
          </Section>
        </div>

        <aside className="space-y-6">
          <Section title="Responses">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {(Object.keys(RSVPS) as Rsvp[]).map((r) => (
                <div key={r} className="rounded-md bg-muted px-3 py-2">
                  <dt className="text-muted-foreground">{RSVPS[r].label}</dt>
                  <dd className="text-xl font-semibold">{counts[r]}</dd>
                </div>
              ))}
            </dl>
            {members.length === 0 ? <Empty>No one with an account is invited.</Empty> : (
              <ul className="divide-y">
                {members.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {person.get(i.user_id as string)?.name ?? "Former user"}
                      {i.responded_at && <span className="block text-xs text-muted-foreground">{formatDateTime(i.responded_at)}</span>}
                    </span>
                    <RsvpBadge response={i.response} />
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {guests.length > 0 && (
            <Section title="Outside guests">
              <ul className="space-y-2 text-sm">
                {guests.map((g) => (
                  <li key={g.id}>
                    {g.external_name && <span className="block font-medium">{g.external_name}</span>}
                    <span className="text-muted-foreground">{g.external_email}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Email invitations to guests come in a later update. For now, send them the calendar file.</p>
            </Section>
          )}

          {open && (
            <details className="rounded-sm border border-rule bg-card p-4">
              <summary className="cursor-pointer font-semibold">Cancel this event</summary>
              <form action={setEventStatus} className="mt-3 space-y-3">
                <input type="hidden" name="id" value={event.id} />
                <input type="hidden" name="status" value="cancelled" />
                <p className="text-sm text-muted-foreground">Invitees are told it is cancelled. A cancelled event cannot be changed again; schedule a new one if needed.</p>
                <Button type="submit" variant="destructive" className="h-11 w-full">Cancel the event</Button>
              </form>
            </details>
          )}
          <p className="text-xs text-muted-foreground">
            Last changed {formatDateTime(event.updated_at)}{event.sequence > 0 ? ` · updated ${event.sequence} time${event.sequence === 1 ? "" : "s"}` : ""}.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-sm border border-rule bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
