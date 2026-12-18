"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

export type CommentState = { error?: string; ok?: string };

/** Adds a comment to a matter's thread, as the signed-in user. Comments cannot be edited or deleted. */
export async function addComment(_prev: CommentState, form: FormData): Promise<CommentState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Please sign in again." };

  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write a comment first." };
  if (body.length > 5000) return { error: "Keep comments under 5,000 characters." };
  const { error } = await supabase
    .from("comments")
    .insert({ matter_id: String(form.get("matter_id")), user_id: user.id, body });
  if (error) return { error: /row-level security|permission denied/i.test(error.message) ? "You can't comment on this matter." : error.message };

  const ltn = encodeURIComponent(String(form.get("ltn")));
  revalidatePath(`/console/matters/${ltn}`);
  revalidatePath(`/members/matters/${ltn}`);
  return { ok: "Comment added." };
}
