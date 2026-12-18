import { Check, HelpCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Rsvp } from "@/lib/events";
import { respondToInvite } from "@/app/members/calendar/actions";

const CHOICES = [
  { value: "accepted", label: "Accept", Icon: Check, on: "border-emerald-600 bg-emerald-600 text-white" },
  { value: "tentative", label: "Tentative", Icon: HelpCircle, on: "border-amber-500 bg-amber-500 text-amber-950" },
  { value: "declined", label: "Decline", Icon: X, on: "border-zinc-600 bg-zinc-600 text-white" },
] as const;

/** Three buttons; the current answer is shown pressed. Works without JavaScript. */
export function RsvpButtons({ inviteId, response, label }: { inviteId: string; response: Rsvp; label: string }) {
  return (
    <form action={respondToInvite} className="flex flex-wrap gap-2" aria-label={`Your answer: ${label}`}>
      <input type="hidden" name="invite_id" value={inviteId} />
      {CHOICES.map(({ value, label: text, Icon, on }) => {
        const pressed = response === value;
        return (
          <button
            key={value}
            type="submit"
            name="response"
            value={value}
            aria-pressed={pressed}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              pressed ? on : "bg-background hover:bg-muted",
            )}
          >
            <Icon aria-hidden="true" className="size-4" /> {text}
          </button>
        );
      })}
    </form>
  );
}
