import Link from "next/link";
import { ChevronLeft, ChevronRight, MapPin, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_CLASSES } from "@/lib/status";
import {
  EVENT_STATUSES, RSVPS, eventTypeLabel, manilaDay, type EventRow, type EventStatus, type Rsvp,
} from "@/lib/events";

const dayFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
const monthFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "long", year: "numeric" });

export function timeRange(e: Pick<EventRow, "starts_at" | "ends_at">): string {
  return e.ends_at ? `${timeFmt.format(new Date(e.starts_at))} – ${timeFmt.format(new Date(e.ends_at))}` : timeFmt.format(new Date(e.starts_at));
}

export function longDay(iso: string): string {
  return dayFmt.format(new Date(iso));
}

function Tone({ tone, children, className }: { tone: keyof typeof TONE_CLASSES; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap", TONE_CLASSES[tone], className)}>
      {children}
    </span>
  );
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  if (status === "scheduled") return null; // the normal case needs no badge
  return <Tone tone={EVENT_STATUSES[status].tone}>{EVENT_STATUSES[status].label}</Tone>;
}

export function RsvpBadge({ response }: { response: Rsvp }) {
  return <Tone tone={RSVPS[response].tone}>{RSVPS[response].label}</Tone>;
}

/** Events grouped by Manila day. `extra` adds something under an event, such as RSVP buttons. */
export function EventList({
  events,
  basePath,
  empty,
  extra,
}: {
  events: EventRow[];
  basePath: string;
  empty: string;
  extra?: (e: EventRow) => React.ReactNode;
}) {
  if (events.length === 0) {
    return <p className="border-y border-dashed border-rule py-6 text-muted-foreground">{empty}</p>;
  }
  const days = new Map<string, EventRow[]>();
  for (const e of events) {
    const d = manilaDay(e.starts_at);
    days.set(d, [...(days.get(d) ?? []), e]);
  }
  return (
    <div className="space-y-5">
      {[...days.entries()].map(([day, list]) => (
        <section key={day} aria-label={longDay(list[0].starts_at)} className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">{longDay(list[0].starts_at)}</h3>
          <ul className="divide-y rounded-sm border border-rule bg-card">
            {list.map((e) => (
              <li key={e.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-sm">{timeRange(e)}</span>
                  <span className="text-sm text-muted-foreground">{eventTypeLabel(e.type)}</span>
                  <EventStatusBadge status={e.status} />
                </div>
                <Link
                  href={`${basePath}/${e.id}`}
                  className={cn("block font-semibold text-primary underline-offset-4 hover:underline", e.status === "cancelled" && "line-through")}
                >
                  {e.title}
                </Link>
                {(e.venue || e.online_link) && (
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    {e.venue && <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-4" />{e.venue}</span>}
                    {e.online_link && <span className="inline-flex items-center gap-1"><Video aria-hidden="true" className="size-4" />Online</span>}
                  </p>
                )}
                {extra?.(e)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** "December 2026" with previous/next links. */
export function MonthNav({ month, hrefFor }: { month: string; hrefFor: (month: string) => string }) {
  const [y, m] = month.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const link = "inline-flex size-10 items-center justify-center rounded-md border bg-card hover:bg-muted";
  return (
    <div className="flex items-center gap-2">
      <Link href={hrefFor(prev)} className={link} aria-label="Previous month"><ChevronLeft aria-hidden="true" /></Link>
      <h2 className="min-w-40 text-center text-lg font-semibold" aria-live="polite">{monthFmt.format(new Date(`${month}-01T00:00:00Z`))}</h2>
      <Link href={hrefFor(next)} className={link} aria-label="Next month"><ChevronRight aria-hidden="true" /></Link>
    </div>
  );
}

/** A Sunday-first month grid. On phones the list view is shown instead. */
export function MonthGrid({ month, events, basePath, today }: { month: string; events: EventRow[]; basePath: string; today: string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const byDay = new Map<string, EventRow[]>();
  for (const e of events) {
    const d = manilaDay(e.starts_at);
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }

  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <thead>
        <tr>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <th key={d} scope="col" className="pb-2 text-left font-medium text-muted-foreground">{d}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <tr key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((day, i) => (
              <td key={i} className={cn("h-28 border align-top", !day && "bg-muted/40")}>
                {day && (
                  <div className="space-y-1 p-1.5">
                    <span className={cn("inline-grid size-7 place-items-center rounded-full text-sm", day === today && "bg-primary font-semibold text-primary-foreground")}>
                      {Number(day.slice(8))}
                    </span>
                    {(byDay.get(day) ?? []).map((e) => (
                      <Link
                        key={e.id}
                        href={`${basePath}/${e.id}`}
                        className={cn(
                          "block truncate rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary hover:bg-primary/20",
                          e.status === "cancelled" && "bg-muted text-muted-foreground line-through",
                        )}
                        title={e.title}
                      >
                        {timeRange({ starts_at: e.starts_at, ends_at: null })} {e.title}
                      </Link>
                    ))}
                  </div>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** List / Month tabs as plain links. */
export function ViewTabs({ view, listHref, monthHref }: { view: "list" | "month"; listHref: string; monthHref: string }) {
  const tab = "inline-flex h-10 items-center rounded-md px-4 text-sm font-medium";
  return (
    <nav aria-label="Calendar view" className="inline-flex gap-1 rounded-sm border bg-muted p-1">
      <Link href={listHref} aria-current={view === "list" ? "page" : undefined}
        className={cn(tab, view === "list" ? "bg-background ring-1 ring-rule" : "text-muted-foreground hover:text-foreground")}>List</Link>
      <Link href={monthHref} aria-current={view === "month" ? "page" : undefined}
        className={cn(tab, view === "month" ? "bg-background ring-1 ring-rule" : "text-muted-foreground hover:text-foreground")}>Month</Link>
    </nav>
  );
}
