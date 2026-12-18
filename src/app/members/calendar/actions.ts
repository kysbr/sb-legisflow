"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

/** Accept, decline or mark tentative. The database checks the invite is yours and the event is still on. */
export async function respondToInvite(form: FormData): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return;
  const id = String(form.get("invite_id"));
  const response = String(form.get("response"));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["accepted", "declined", "tentative"].includes(response)) return;
  await supabase.rpc("respond_to_invite", { p_invite_id: id, p_response: response });
  revalidatePath("/members", "layout");
  revalidatePath("/console/calendar", "layout");
}
