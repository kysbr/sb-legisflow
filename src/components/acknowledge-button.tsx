import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acknowledgeRouting } from "@/app/members/matters/actions";

/** One button: "I have received this matter." Works without JavaScript. */
export function AcknowledgeButton({ routingId, label = "Acknowledge receipt" }: { routingId: string; label?: string }) {
  return (
    <form action={acknowledgeRouting}>
      <input type="hidden" name="routing_id" value={routingId} />
      <Button type="submit" variant="secondary" className="h-9 gap-2 border border-primary/15 font-semibold text-primary"><CheckCheck aria-hidden="true" /> {label}</Button>
    </form>
  );
}
