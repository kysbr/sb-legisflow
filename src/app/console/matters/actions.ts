"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import { STATUS_CODES, type StatusCode } from "@/lib/status";

export type FormState = { error?: string; ok?: string };

async function consoleClient() {
  const user = await getCurrentUser();
  if (!user || !CONSOLE_ROLES.includes(user.role)) return null;
  return createClient();
}

/** Turns database errors into sentences a Secretary can act on. */
function explain(message: string): string {
  if (/row-level security|may not change|permission denied/i.test(message)) {
    return "You can't change this matter. Staff can only update matters assigned to them.";
  }
  return message;
}

/** The New Matter wizard's final step: saves everything in one transaction. */
export async function registerMatter(payload: Record<string, unknown>): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can register matters." };

  // datetime-local gives Manila wall-clock time without an offset.
  const received = typeof payload.date_received === "string" && payload.date_received
    ? `${payload.date_received}:00+08:00`
    : null;

  const { data, error } = await supabase.rpc("register_matter", {
    p: { ...payload, date_received: received },
  });
  if (error || !data) return { error: explain(error?.message ?? "The matter could not be saved.") };

  revalidatePath("/console", "layout");
  redirect(`/console/matters/${data.ltn}/slip?new=1`);
}

export async function changeStatus(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can change a status." };

  const matterId = String(form.get("matter_id"));
  const ltn = String(form.get("ltn"));
  const to = String(form.get("status_code")) as StatusCode;
  const note = String(form.get("note") ?? "").trim();
  if (!STATUS_CODES.includes(to)) return { error: "Choose a status from the list." };

  const { error } = await supabase.rpc("change_matter_status", {
    p_matter_id: matterId,
    p_to: to,
    p_note: note || null,
  });
  if (error) return { error: explain(error.message) };

  revalidatePath(`/console/matters/${ltn}`);
  return { ok: "Status changed." };
}

export async function updateTracking(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can update a matter." };

  const ltn = String(form.get("ltn"));
  const value = (k: string) => {
    const v = String(form.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  const { data, error } = await supabase
    .from("matters")
    .update({
      next_action: value("next_action"),
      target_date: value("target_date"),
      priority: value("priority") ?? "normal",
      responsible_user_id: value("responsible_user_id"),
      waiting_external: form.get("waiting_external") === "on",
    })
    .eq("id", String(form.get("matter_id")))
    .select("id");
  if (error) return { error: explain(error.message) };
  if (!data?.length) return { error: explain("row-level security") };

  revalidatePath(`/console/matters/${ltn}`);
  return { ok: "Saved." };
}

export async function addComment(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Please sign in again." };

  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write a comment first." };
  const { error } = await supabase
    .from("comments")
    .insert({ matter_id: String(form.get("matter_id")), user_id: user.id, body });
  if (error) return { error: explain(error.message) };

  revalidatePath(`/console/matters/${String(form.get("ltn"))}`);
  return { ok: "Comment added." };
}
