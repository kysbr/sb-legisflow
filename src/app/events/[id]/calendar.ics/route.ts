import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getEvent } from "@/lib/events";
import { buildIcs, icsFileName } from "@/lib/ics";

/** "Add to my calendar": the event as an .ics file, for signed-in users only. */
export async function GET(request: Request, ctx: RouteContext<"/events/[id]/calendar.ics">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(new URL(request.url).pathname)}`, request.url));
  }
  const event = await getEvent(id);
  if (!event) return new NextResponse("Event not found.", { status: 404 });

  const origin = new URL(request.url).origin;
  const ics = buildIcs({
    id: event.id,
    title: event.title,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    venue: event.venue,
    onlineLink: event.online_link,
    agenda: event.agenda,
    status: event.status,
    sequence: event.sequence,
    notes: event.matters.length ? [`Matters: ${event.matters.map((m) => `${m.ltn} (${m.subject})`).join("; ")}`] : [],
    url: `${origin}/members/calendar/${event.id}`,
  });
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsFileName(event.title, event.starts_at)}"`,
      "Cache-Control": "no-store",
    },
  });
}
