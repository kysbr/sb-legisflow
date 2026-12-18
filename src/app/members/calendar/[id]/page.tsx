import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarPlus, FileText, MapPin, Video } from "lucide-react";
import { EventStatusBadge, RsvpBadge, longDay, timeRange } from "@/components/calendar";
import { RsvpButtons } from "@/components/rsvp-buttons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { documentTypeLabel } from "@/lib/document-names";
import { RSVPS, eventTypeLabel, getAttendance, getEvent, type Attendee } from "@/lib/events";

export const metadata: Metadata = { title: "Hearing or session" };

export default function MemberEventPage({ params }: PageProps<"/members/calendar/[id]">) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/members/calendar" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Calendar & invites
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <MemberEvent params={params} />
      </Suspense>
    </div>
  );
}

async function MemberEvent({ params }: Pick<PageProps<"/members/calendar/[id]">, "params">) {
  const { id } = await params;
  const [user, event, { committees }] = await Promise.all([getCurrentUser(), getEvent(id), getLookups()]);
  if (!event || !user) notFound();

  // Row-level security returns only this user's own invite.
  const mine = event.invites.find((i) => i.user_id === user.id);
  const committee = event.committee_id ? byId(committees).get(event.committee_id)?.name : null;
  const open = event.status === "scheduled" || event.status === "rescheduled";

  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{eventTypeLabel(event.type)}</span>
          {committee && <span>Committee on {committee}</span>}
          <EventStatusBadge status={event.status} />
        </p>
        <h1 className={cn("text-2xl font-semibold text-navy", event.status === "cancelled" && "line-through")}>{event.title}</h1>
        <p className="text-lg">{longDay(event.starts_at)} · {timeRange(event)}</p>
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          {event.venue && <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden="true" className="size-4" />{event.venue}</span>}
          {event.online_link && open && (
            <a href={event.online_link} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4">
              <Video aria-hidden="true" className="size-4" />Join online
            </a>
          )}
        </p>
      </header>

      {event.status === "cancelled" && (
        <p role="note" className="rounded-sm border-2 border-zinc-400 bg-zinc-100 p-4 font-medium">This event has been cancelled.</p>
      )}
      {event.status === "rescheduled" && mine?.response === "pending" && (
        <p role="note" className="rounded-sm border-2 border-amber-400 bg-amber-50 p-4">
          This event was moved to a new date or time. Please answer again.
        </p>
      )}

      {mine && (
        <section aria-labelledby="answer" className="space-y-3 rounded-sm border border-rule bg-card p-4">
          <h2 id="answer" className="flex flex-wrap items-center gap-3 font-semibold">
            Your answer <RsvpBadge response={mine.response} />
          </h2>
          {open ? (
            <RsvpButtons inviteId={mine.id} response={mine.response} label={RSVPS[mine.response].label} />
          ) : (
            <p className="text-sm text-muted-foreground">Answers are closed.</p>
          )}
        </section>
      )}

      <a href={`/events/${event.id}/calendar.ics`} className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2 px-4")}>
        <CalendarPlus aria-hidden="true" /> Add to my calendar
      </a>

      <section aria-labelledby="agenda" className="space-y-2">
        <h2 id="agenda" className="text-lg font-semibold">Agenda</h2>
        {event.agenda ? <p className="whitespace-pre-line">{event.agenda}</p> : <p className="text-muted-foreground">No agenda yet.</p>}
      </section>

      {event.matters.length > 0 && (
        <section aria-labelledby="matters" className="space-y-2">
          <h2 id="matters" className="text-lg font-semibold">Matters taken up</h2>
          <ul className="divide-y rounded-sm border border-rule bg-card">
            {event.matters.map((m) => (
              <li key={m.id} className="p-3"><Link href={`/members/matters/${m.ltn}`} className="text-primary underline-offset-4 hover:underline"><span className="font-mono text-sm">{m.ltn}</span> · {m.subject}</Link></li>
            ))}
          </ul>
        </section>
      )}

      {event.status === "done" && (
        <Suspense fallback={null}>
          <HearingRecord eventId={event.id} othersPresent={event.others_present} recommendation={event.recommendation} />
        </Suspense>
      )}

      {event.files.length > 0 && (
        <section aria-labelledby="files" className="space-y-2">
          <h2 id="files" className="text-lg font-semibold">Files</h2>
          <ul className="divide-y rounded-sm border border-rule bg-card">
            {event.files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <span className="font-medium">{f.title}</span>
                  <span className="block text-sm text-muted-foreground">{documentTypeLabel(f.doc_type)}</span>
                </span>
                <a href={`/files/${f.id}`} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-1.5")}>
                  <FileText aria-hidden="true" /> Open
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

/** What the SB Secretary recorded after the event: read-only here. */
async function HearingRecord({ eventId, othersPresent, recommendation }: { eventId: string; othersPresent: string | null; recommendation: string | null }) {
  const present = await getAttendance(eventId);
  const members = present.filter((p) => !p.is_guest);
  const guests = present.filter((p) => p.is_guest);
  return (
    <section aria-labelledby="record" className="space-y-4">
      <h2 id="record" className="text-lg font-semibold">Hearing record</h2>
      <div className="space-y-1">
        <h3 className="text-sm font-medium text-muted-foreground">Recommendation</h3>
        {recommendation ? <p className="max-w-measure whitespace-pre-line">{recommendation}</p> : <p className="text-muted-foreground">None recorded.</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <People title={`Members present (${members.length})`} people={members} empty="No attendance recorded." />
        <div className="space-y-1">
          <People title="Guests present" people={guests} empty="" />
          {othersPresent && (
            <p className="whitespace-pre-line text-sm">{othersPresent}</p>
          )}
          {guests.length === 0 && !othersPresent && <p className="text-sm text-muted-foreground">None recorded.</p>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Recorded by the Office of the SB Secretary. Ask the office if something is wrong.</p>
    </section>
  );
}

function People({ title, people, empty }: { title: string; people: Attendee[]; empty: string }) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      {people.length === 0 ? (empty && <p className="text-sm text-muted-foreground">{empty}</p>) : (
        <ul className="divide-y divide-rule border-y border-rule text-sm">
          {people.map((p, i) => (
            <li key={i} className="py-1.5">{p.name}{p.title && <span className="text-muted-foreground"> · {p.title}</span>}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
