import type { Metadata } from "next";
import { Suspense } from "react";
import { Calendar } from "@/components/calendar-view";
import { EventList } from "@/components/calendar";
import { RsvpButtons } from "@/components/rsvp-buttons";
import { getCurrentUser } from "@/lib/auth";
import { RSVPS, getMyInvites } from "@/lib/events";

export const metadata: Metadata = { title: "Calendar & invites" };

export default function MembersCalendarPage({ searchParams }: PageProps<"/members/calendar">) {
  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-navy">Calendar & invites</h1>
        <p className="text-muted-foreground">Hearings and sessions. Answer your invitations so the SB Office knows who is coming.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading your invitations…</p>}>
        <MyInvites />
      </Suspense>
      <section aria-labelledby="all-events" className="space-y-4">
        <h2 id="all-events" className="text-lg font-semibold">All hearings and sessions</h2>
        <Suspense fallback={<p className="text-muted-foreground">Loading the calendar…</p>}>
          <Calendar searchParams={searchParams} basePath="/members/calendar" />
        </Suspense>
      </section>
    </div>
  );
}

async function MyInvites() {
  const user = await getCurrentUser();
  if (!user) return null;
  const invites = (await getMyInvites(user.id)).filter((i) => i.event.status !== "cancelled");
  const byEvent = new Map(invites.map((i) => [i.event.id, i]));
  const waiting = invites.filter((i) => i.response === "pending").length;

  return (
    <section aria-labelledby="my-invites" className="space-y-3">
      <h2 id="my-invites" className="text-lg font-semibold">
        Your invitations
        {waiting > 0 && <span className="ml-2 rounded-full bg-highlight px-2 py-0.5 text-sm text-highlight-foreground">{waiting} to answer</span>}
      </h2>
      <EventList
        events={invites.map((i) => i.event)}
        basePath="/members/calendar"
        empty="You have no upcoming invitations."
        extra={(e) => {
          const i = byEvent.get(e.id)!;
          return <RsvpButtons inviteId={i.id} response={i.response} label={RSVPS[i.response].label} />;
        }}
      />
    </section>
  );
}
