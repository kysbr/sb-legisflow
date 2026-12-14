import { cn } from "@/lib/utils";

/**
 * Placeholder mark for the SB. Replace with the official municipal seal
 * once the SB Office provides an approved image file.
 */
export function Seal({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full border-2 border-highlight bg-primary text-xs font-bold tracking-tight text-primary-foreground",
        className,
      )}
    >
      SB
    </span>
  );
}
