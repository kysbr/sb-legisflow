import { CheckCircle2, Circle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/action-items";

const STATES: Record<ActionState, { label: string; icon: typeof Circle; className: string }> = {
  open: { label: "Open", icon: Circle, className: "bg-slate-100 text-slate-800 border-slate-300" },
  done: { label: "Done, waiting for verification", icon: Clock, className: "bg-amber-50 text-amber-900 border-amber-300" },
  verified: { label: "Verified", icon: CheckCircle2, className: "bg-emerald-50 text-emerald-900 border-emerald-300" },
};

/** Where an action item stands: open, done (waiting for the Secretary), or verified. */
export function ActionStateBadge({ state, className }: { state: ActionState; className?: string }) {
  const s = STATES[state];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap", s.className, className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {s.label}
    </span>
  );
}
