import Link from "next/link";
import { ActionStateBadge } from "@/components/action-state";
import { FlagBadge } from "@/components/flag-badge";
import { actionState, type ActionItem } from "@/lib/action-items";
import { daysLeftLabel, formatDate } from "@/lib/format";
import { PRIORITIES } from "@/lib/types";

/**
 * Action items as a list: number, what, owner, deadline, flag and state.
 * `href` links each number to its page; `extra` adds a control under a row
 * (e.g. the owner's "Mark done").
 */
export function ActionList({
  items,
  name,
  href,
  matterHref,
  extra,
}: {
  items: ActionItem[];
  name: (id: string | null) => string;
  href?: (a: ActionItem) => string;
  /** Show the matter on each row, linked here. */
  matterHref?: (a: ActionItem) => string;
  extra?: (a: ActionItem) => React.ReactNode;
}) {
  return (
    <ul className="divide-y">
      {items.map((a) => {
        const state = actionState(a);
        const priority = a.priority !== "normal" ? PRIORITIES.find((p) => p.value === a.priority)?.label : null;
        return (
          <li key={a.id} className="space-y-1.5 py-3">
            <p>
              {href ? (
                <Link href={href(a)} className="font-mono text-sm font-medium text-primary underline-offset-4 hover:underline">{a.act_no}</Link>
              ) : (
                <span className="font-mono text-sm">{a.act_no}</span>
              )}
              {" · "}
              <span className="font-medium">{a.description}</span>
            </p>
            {matterHref && (
              <p className="text-sm">
                <Link href={matterHref(a)} className="text-primary underline-offset-4 hover:underline">
                  <span className="font-mono">{a.ltn}</span> · {a.subject}
                </Link>
              </p>
            )}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {state === "open" ? <FlagBadge flag={a.flag} /> : <ActionStateBadge state={state} />}
              <span className="text-muted-foreground">
                {name(a.owner_id)} · deadline {formatDate(a.deadline)}
                {state === "open" && a.days_left != null && ` (${daysLeftLabel(a.days_left)})`}
                {priority && ` · ${priority} priority`}
                {state !== "open" && a.completed_at && ` · done ${formatDate(a.completed_at)}`}
              </span>
            </p>
            {extra?.(a)}
          </li>
        );
      })}
    </ul>
  );
}
