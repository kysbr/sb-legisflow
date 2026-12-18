import { EventList, MonthGrid, MonthNav, ViewTabs } from "@/components/calendar";
import { listEvents, monthRange, readMonth, upcomingEvents } from "@/lib/events";
import { manilaToday } from "@/lib/format";

/** List of upcoming events, or a month grid. Shared with the Members Portal. */
export async function Calendar({
  searchParams,
  basePath,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  basePath: string;
}) {
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : "list";
  const month = readMonth(typeof sp.month === "string" ? sp.month : undefined);

  if (view === "list") {
    const events = await upcomingEvents();
    return (
      <>
        <ViewTabs view="list" listHref={basePath} monthHref={`${basePath}?view=month`} />
        <EventList events={events} basePath={basePath} empty="Nothing scheduled from today on." />
      </>
    );
  }

  const { from, to } = monthRange(month);
  const events = await listEvents(from, to);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewTabs view="month" listHref={basePath} monthHref={`${basePath}?view=month`} />
        <MonthNav month={month} hrefFor={(m) => `${basePath}?view=month&month=${m}`} />
      </div>
      <div className="hidden sm:block">
        <MonthGrid month={month} events={events} basePath={basePath} today={manilaToday()} />
      </div>
      <div className="sm:hidden">
        <EventList events={events} basePath={basePath} empty="Nothing scheduled this month." />
      </div>
    </>
  );
}
