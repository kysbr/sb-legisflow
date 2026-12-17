import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StatusCode } from "@/lib/status";

/** The member-facing flow from the plan, and which status codes belong to each step. */
const STEPS: { label: string; codes: StatusCode[] }[] = [
  { label: "Received", codes: ["REC", "VAL", "RTR"] },
  { label: "Referred", codes: ["REF", "ACK"] },
  { label: "Committee study", codes: ["REV", "STD"] },
  { label: "Hearing", codes: ["HEA"] },
  { label: "Committee report", codes: ["REP"] },
  { label: "Session", codes: ["SES"] },
  { label: "Approved", codes: ["APP"] },
  { label: "Signature", codes: ["SIG"] },
  { label: "Mayoral action", codes: ["MAY"] },
  { label: "Released", codes: ["REL"] },
  { label: "Archived", codes: ["ARC"] },
];

/**
 * Where a matter is in the flow. Steps can be skipped (not every matter needs a
 * hearing), so everything before the current step counts as passed.
 */
export function StatusStepper({ status }: { status: StatusCode }) {
  if (status === "CLS") {
    return (
      <p className="rounded-md border bg-muted px-3 py-2 text-sm">
        This matter is <strong>closed</strong>. It left the flow without going further.
      </p>
    );
  }
  const current = STEPS.findIndex((s) => s.codes.includes(status));
  return (
    <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Progress">
      {STEPS.map((step, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li key={step.label} className="flex min-w-24 flex-1 flex-col items-center gap-1.5 text-center">
            <span
              className={cn(
                "grid size-7 place-items-center rounded-full border-2 text-xs font-semibold",
                state === "done" && "border-primary bg-primary text-primary-foreground",
                state === "current" && "border-highlight bg-highlight text-highlight-foreground",
                state === "todo" && "border-border bg-background text-muted-foreground",
              )}
            >
              {state === "done" ? <Check className="size-4" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("text-xs leading-tight", state === "current" ? "font-semibold" : "text-muted-foreground")}>
              {step.label}
              {state === "current" && <span className="sr-only"> (current step)</span>}
              {state === "done" && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
