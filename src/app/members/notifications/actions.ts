"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

export async function markAllRead(): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/", "layout");
}

export async function setEmailNotifications(form: FormData): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return;
  await supabase.rpc("set_email_notifications", { p_on: form.get("on") === "1" });
  revalidatePath("/members/notifications");
}

/** Follow or unfollow a matter: status changes then come (or stop coming) as notices. */
export async function setFollow(form: FormData): Promise<void> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return;
  const id = String(form.get("matter_id"));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await supabase.rpc("set_follow", { p_matter_id: id, p_follow: form.get("follow") === "1" });
  const ltn = encodeURIComponent(String(form.get("ltn")));
  revalidatePath(`/members/matters/${ltn}`);
  revalidatePath(`/console/matters/${ltn}`);
}
