import Link from "next/link";
import { longDay, timeRange } from "@/components/calendar";
import { StatusBadge } from "@/components/status-badge";
import { BOARD_GROUPS } from "@/lib/board-groups";
import type { Board, QuarterIndicators } from "@/lib/board";
import { eventTypeLabel } from "@/lib/events";
import { daysLeftLabel, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Portal = "console" | "members";

/**
 * The Command Board. The Secretary's copy links each count to the registry;
 * the Vice Mayor's copy in the Members Portal is read-only.
 */
export function CommandBoard({ board, portal, name }: { board: Board; portal: Portal; name: (id: string | null) => string }) {
  const matterHref = (ltn: string) => `/${portal}/matters/${ltn}`;
  const actionHref = (a: { id: string; ltn: string }) => (portal === "console" ? `/console/actions/${a.id}` : matterHref(a.ltn));

  return (
    <div className="space-y-6">
      <section aria-labelledby="counts" className="space-y-3">
        <h2 id="counts" className="text-lg font-semibold">
          Matters by stage <span className="font-normal text-muted-foreground">· {board.open} open</span>
        </h2>
        {/* One ruled table of counts, not a grid of separate cards. */}
        <ul className="grid grid-cols-2 border-t border-l border-rule sm:grid-cols-3 lg:grid-cols-5">
          {BOARD_GROUPS.map((g) => {
            const inner = (
              <>
                <span className="block text-3xl font-semibold tabular-nums">{board.counts[g.key]}</span>
                <span className="block text-sm font-medium">{g.label}</span>
                <span className="block text-xs text-muted-foreground">{g.codes.join(" · ")}</span>
              </>
            );
            const box = "block h-full p-3";
            return (
              <li key={g.key} className="border-r border-b border-rule">
                {portal === "console" ? (
                  <Link href={`/console/registry?group=${g.key}`} className={cn(box, "hover:bg-accent focus-visible:bg-accent focus-visible:outline-none")}>{inner}</Link>
                ) : (
                  <div className={box}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <Panel title="Overdue" count={board.overdueMatters.length + board.overdueActions.length} tone="red">
          {board.overdueMatters.length + board.overdueActions.length === 0 ? (
            <Empty>Nothing is overdue.</Empty>
          ) : (
            <ul className="divide-y">
              {board.overdueMatters.map((m) => (
                <li key={m.id} className="space-y-1 py-2.5">
                  <Link href={matterHref(m.ltn)} className="block text-primary underline-offset-4 hover:underline">
                    <span className="font-mono text-sm">{m.ltn}</span> · <span className="font-medium">{m.subject}</span>
                  </Link>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <StatusBadge code={m.status_code} audience={portal === "members" ? "member" : undefined} />
                    <span className="font-medium text-red-800">{daysLeftLabel(m.days_left)}</span>
                    <span className="text-muted-foreground">target {formatDate(m.target_date)} · {name(m.responsible_user_id)}</span>
                  </p>
                </li>
              ))}
              {board.overdueActions.map((a) => (
                <li key={a.id} className="space-y-1 py-2.5">
                  <Link href={actionHref(a)} className="block text-primary underline-offset-4 hover:underline">
                    <span className="font-mono text-sm">{a.act_no}</span> · <span className="font-medium">{a.description}</span>
                  </Link>
                  <p className="text-sm">
                    <span className="font-medium text-red-800">{daysLeftLabel(a.days_left)}</span>
                    <span className="text-muted-foreground"> · {name(a.owner_id)} · <span className="font-mono">{a.ltn}</span></span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="This week's hearings and sessions" count={board.events.length}>
          {board.events.length === 0 ? (
            <Empty>Nothing scheduled this week.</Empty>
          ) : (
            <ul className="divide-y">
              {board.events.map((e) => (
                <li key={e.id} className="py-2.5">
                  <Link href={`/${portal}/calendar/${e.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{e.title}</Link>
                  <p className="text-sm text-muted-foreground">
                    {eventTypeLabel(e.type)} · {longDay(e.starts_at)} · {timeRange(e)}{e.venue && ` · ${e.venue}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Waiting on other offices" count={board.waitingMatters.length + board.waitingActions.length} className="lg:col-span-2">
          {board.waitingMatters.length + board.waitingActions.length === 0 ? (
            <Empty>Nothing is waiting on another office.</Empty>
          ) : (
            <ul className="divide-y">
              {board.waitingMatters.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={matterHref(m.ltn)} className="text-primary underline-offset-4 hover:underline">
                    <span className="font-mono text-sm">{m.ltn}</span> · <span className="font-medium">{m.subject}</span>
                  </Link>
                  <span className="flex items-center gap-3 text-sm">
                    <StatusBadge code={m.status_code} audience={portal === "members" ? "member" : undefined} />
                    {m.target_date && <span className="text-muted-foreground">target {formatDate(m.target_date)}</span>}
                  </span>
                </li>
              ))}
              {board.waitingActions.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={actionHref(a)} className="text-primary underline-offset-4 hover:underline">
                    <span className="font-mono text-sm">{a.act_no}</span> · <span className="font-medium">{a.description}</span>
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    {a.dependency ?? "External office"} · deadline {formatDate(a.deadline)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

/** Quarterly indicators, current quarter first. */
export function QuarterTable({ quarters }: { quarters: QuarterIndicators[] }) {
  return (
    <section aria-labelledby="quarters" className="space-y-3">
      <h2 id="quarters" className="text-lg font-semibold">Quarterly indicators</h2>
      <div className="overflow-x-auto rounded-sm border border-rule bg-card">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Ordinances enacted, resolutions adopted, hearings held and average processing time per quarter</caption>
          <thead className="border-b bg-muted/50">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Quarter</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Ordinances enacted</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Resolutions adopted</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Hearings held</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Average days, received to approved</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {quarters.map((q, i) => (
              <tr key={q.label}>
                <th scope="row" className="px-3 py-2 font-medium">{q.label}{i === 0 && <span className="font-normal text-muted-foreground"> (so far)</span>}</th>
                <td className="px-3 py-2 text-right tabular-nums">{q.ordinances}</td>
                <td className="px-3 py-2 text-right tabular-nums">{q.resolutions}</td>
                <td className="px-3 py-2 text-right tabular-nums">{q.hearings}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {q.avgDays == null ? "—" : `${q.avgDays} days`}
                  {q.approved > 0 && <span className="block text-xs text-muted-foreground">from {q.approved} approved</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        An ordinance counts as enacted, and a resolution as adopted, in the quarter the SB first approved it (status APP).
        Hearings held are committee hearings that took place and were not cancelled.
      </p>
    </section>
  );
}

function Panel({ title, count, tone, className, children }: { title: string; count: number; tone?: "red"; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("space-y-2 border-t-2 border-navy pt-3", tone === "red" && count > 0 && "border-red-700", className)} aria-label={title}>
      <h2 className="font-semibold">
        {title}
        {count > 0 && (
          <span className={cn("ml-2 rounded-sm px-2 py-0.5 text-sm", tone === "red" ? "bg-red-100 text-red-900" : "bg-muted")}>{count}</span>
        )}
      </h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}
