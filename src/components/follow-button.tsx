import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { setFollow } from "@/app/members/notifications/actions";

/** Follow or unfollow a matter. Says why you follow it when it is automatic. */
export async function FollowButton({ matterId, ltn }: { matterId: string; ltn: string }) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.rpc("my_follow_state", { p_matter_id: matterId });
  const state = (data as { following: boolean; automatic: boolean }[] | null)?.[0];
  if (!state) return null;
  return (
    <form action={setFollow} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="matter_id" value={matterId} />
      <input type="hidden" name="ltn" value={ltn} />
      <input type="hidden" name="follow" value={state.following ? "0" : "1"} />
      <Button type="submit" variant="outline" className="h-9 gap-2" aria-pressed={state.following}>
        {state.following ? <><BellOff aria-hidden="true" /> Unfollow</> : <><Bell aria-hidden="true" /> Follow</>}
      </Button>
      <span className="text-sm text-muted-foreground">
        {state.following
          ? state.automatic ? "You follow this because of your committee or assignment." : "You follow this matter."
          : "Follow to get a notice when its status changes."}
      </span>
    </form>
  );
}
