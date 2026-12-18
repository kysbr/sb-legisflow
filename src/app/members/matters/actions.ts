"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

/**
 * "Acknowledge receipt": records who received a routing and when, so the SB
 * Secretary can tell routed from received. It does not change the matter's
 * status; the Secretary does that.
 */
export async function acknowledgeRouting(form: FormData): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return;
  const id = String(form.get("routing_id"));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await supabase.rpc("acknowledge_routing", { p_routing_id: id });
  revalidatePath("/members", "layout");
  revalidatePath("/console/matters", "layout");
}
