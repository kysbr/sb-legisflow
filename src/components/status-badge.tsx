import { cn } from "@/lib/utils";
import { STATUS, TONE_CLASSES, type StatusCode } from "@/lib/status";

/** Status shown as a coloured badge that always carries its text label. */
export function StatusBadge({
  code,
  audience = "staff",
  className,
}: {
  code: StatusCode;
  audience?: "staff" | "member";
  className?: string;
}) {
  const s = STATUS[code];
  const label = audience === "member" ? s.memberLabel : s.label;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap",
        TONE_CLASSES[s.tone],
        className,
      )}
    >
      {audience === "staff" && (
        <span className="font-mono text-xs opacity-80">{code}</span>
      )}
      {label}
    </span>
  );
}
