import { cn } from "@/lib/utils";
import type { Flag } from "@/lib/types";

/** Traffic-light flags: a coloured dot plus words, never colour alone. */
export const FLAGS: Record<Flag, { label: string; dot: string; text: string }> = {
  red: { label: "Overdue", dot: "bg-red-600", text: "text-red-800" },
  orange: { label: "Due within 3 days", dot: "bg-orange-500", text: "text-orange-800" },
  yellow: { label: "Due within 7 days", dot: "bg-yellow-400 ring-1 ring-yellow-600", text: "text-yellow-900" },
  green: { label: "On track", dot: "bg-emerald-600", text: "text-emerald-800" },
  black: { label: "Waiting on external office", dot: "bg-zinc-900", text: "text-zinc-900" },
};

export function FlagBadge({ flag, className }: { flag: Flag | null; className?: string }) {
  if (!flag) return <span className="text-sm text-muted-foreground">Finished</span>;
  const f = FLAGS[flag];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap", f.text, className)}>
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", f.dot)} />
      {f.label}
    </span>
  );
}
