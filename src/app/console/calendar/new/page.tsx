import type { Metadata } from "next";
import { Suspense } from "react";
import { EVENT_TYPES } from "@/lib/events";
import { EventForm, type EventFormValues } from "../event-form";
import { getEventFormOptions } from "../form-options";

export const metadata: Metadata = { title: "Schedule an event" };

export default function NewEventPage({ searchParams }: PageProps<"/console/calendar/new">) {
  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Schedule an event</h1>
        <p className="text-muted-foreground">A committee hearing, session or learning session, with the matters taken up and who is invited.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <NewEvent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewEvent({ searchParams }: { searchParams: PageProps<"/console/calendar/new">["searchParams"] }) {
  const sp = await searchParams;
  const ltn = typeof sp.matter === "string" ? sp.matter : undefined;
  const options = await getEventFormOptions();
  const from = ltn ? options.matters.find((m) => m.ltn === ltn) : undefined;

  // Scheduling from a matter: a hearing by its lead committee, inviting the
  // members of the lead and co-referral committees.
  const invite = from
    ? [...new Set([from.lead_committee_id, ...from.co_committee_ids].filter(Boolean).flatMap((c) => options.committeeMembers[c as string] ?? []))]
    : [];
  const values: EventFormValues = {
    type: "committee_hearing",
    title: from ? `Committee hearing: ${from.subject}` : "",
    committee_id: from?.lead_committee_id ?? "",
    date: "",
    start_time: "09:00",
    end_time: "",
    venue: "SB Session Hall, Municipal Building",
    online_link: "",
    agenda: "",
    matter_ids: from ? [from.id] : [],
    user_ids: invite,
    externals: "",
  };

  return (
    <EventForm
      values={values}
      types={EVENT_TYPES}
      committees={options.committees}
      people={options.people}
      matters={options.matters}
      committeeMembers={options.committeeMembers}
      cancelHref={from ? `/console/matters/${from.ltn}` : "/console/calendar"}
    />
  );
}
