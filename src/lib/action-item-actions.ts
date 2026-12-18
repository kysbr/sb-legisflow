"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import { sendQueuedEmailsSoon } from "@/lib/email/after";
import { PRIORITIES } from "@/lib/types";

export type ActionFormState = { error?: string; ok?: string };

const UUID = /^[0-9a-f-]{36}$/i;

async function consoleClient() {
  const user = await getCurrentUser();
  if (!user || !CONSOLE_ROLES.includes(user.role)) return { user: null, supabase: null };
  return { user, supabase: await createClient() };
}

function explain(message: string): string {
  if (/row-level security|permission denied/i.test(message)) return "You can't change this action.";
  return message;
}

function refresh(ltn: string, actionId?: string) {
  const l = encodeURIComponent(ltn);
  revalidatePath(`/console/matters/${l}`);
  revalidatePath(`/members/matters/${l}`);
  revalidatePath("/console/actions");
  revalidatePath("/members");
  if (actionId) revalidatePath(`/console/actions/${actionId}`);
}

/** The editable fields, shared by the add and edit forms. */
function fields(form: FormData) {
  const value = (k: string) => {
    const v = String(form.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  const owner = value("owner_id");
  const dependsOn = value("depends_on_action_id");
  const priority = value("priority");
  return {
    description: value("description"),
    owner_id: owner && UUID.test(owner) ? owner : null,
    deadline: value("deadline"),
    priority: PRIORITIES.some((p) => p.value === priority) ? priority : "normal",
    depends_on_action_id: dependsOn && UUID.test(dependsOn) ? dependsOn : null,
    dependency: value("dependency"),
    waiting_external: form.get("waiting_external") === "on",
  };
}

export async function addAction(_prev: ActionFormState, form: FormData): Promise<ActionFormState> {
  const { supabase } = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can add actions." };
  const f = fields(form);
  if (!f.description) return { error: "Describe what has to be done." };
  if (!f.owner_id) return { error: "Choose who owns this action. Every action needs an owner." };
  if (!f.deadline) return { error: "Set a deadline. Every action needs a deadline." };

  const ltn = String(form.get("ltn"));
  const { error } = await supabase.from("actions").insert({ ...f, matter_id: String(form.get("matter_id")) });
  if (error) return { error: explain(error.message) };

  sendQueuedEmailsSoon();
  refresh(ltn);
  return { ok: "Action added. The owner has been notified." };
}

export async function updateAction(_prev: ActionFormState, form: FormData): Promise<ActionFormState> {
  const { supabase } = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can change actions." };
  const id = String(form.get("id"));
  const f = fields(form);
  if (!f.description) return { error: "Describe what has to be done." };
  if (!f.owner_id) return { error: "Every action needs an owner." };
  if (!f.deadline) return { error: "Every action needs a deadline." };

  const { data: before } = await supabase.from("actions").select("deadline, delay_reason").eq("id", id).maybeSingle();
  const delay = String(form.get("delay_reason") ?? "").trim() || null;
  // Moving a deadline later needs a reason, so the delay is on record.
  if (before?.deadline && f.deadline > before.deadline && !delay) {
    return { error: "You moved the deadline later. Write the reason for the delay." };
  }

  const { data, error } = await supabase.from("actions").update({ ...f, delay_reason: delay }).eq("id", id).select("id");
  if (error) return { error: explain(error.message) };
  if (!data?.length) return { error: explain("row-level security") };

  sendQueuedEmailsSoon();
  refresh(String(form.get("ltn")), id);
  return { ok: "Saved." };
}

/** Console: mark done, with what was done and, if there is one, the proof file. */
export async function completeAction(_prev: ActionFormState, form: FormData): Promise<ActionFormState> {
  const { supabase } = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can do this." };
  const id = String(form.get("id"));
  const note = String(form.get("completion_note") ?? "").trim();
  const proof = String(form.get("proof_document_id") ?? "");
  if (!note) return { error: "Say briefly what was done." };

  const { data, error } = await supabase
    .from("actions")
    .update({ completed_at: new Date().toISOString(), completion_note: note, proof_document_id: UUID.test(proof) ? proof : null })
    .eq("id", id)
    .is("completed_at", null)
    .select("id");
  if (error) return { error: explain(error.message) };
  if (!data?.length) return { error: "This action is already marked done." };

  sendQueuedEmailsSoon();
  refresh(String(form.get("ltn")), id);
  return { ok: "Marked done." };
}

/** SB Secretary: verify a done action, optionally attaching the proof file. */
export async function verifyAction(_prev: ActionFormState, form: FormData): Promise<ActionFormState> {
  const { user, supabase } = await consoleClient();
  if (!supabase || user?.role !== "admin") return { error: "Only the SB Secretary can verify actions." };
  const id = String(form.get("id"));
  const proof = String(form.get("proof_document_id") ?? "");
  const change: Record<string, unknown> = { verified_at: new Date().toISOString() };
  if (UUID.test(proof)) change.proof_document_id = proof;

  const { error } = await supabase.from("actions").update(change).eq("id", id);
  if (error) return { error: explain(error.message) };
  refresh(String(form.get("ltn")), id);
  return { ok: "Verified." };
}

/** Back to open: clears done and verified. Staff can reopen only unverified actions. */
export async function reopenAction(form: FormData): Promise<void> {
  const { supabase } = await consoleClient();
  if (!supabase) return;
  const id = String(form.get("id"));
  await supabase.from("actions").update({ completed_at: null }).eq("id", id);
  refresh(String(form.get("ltn")), id);
  redirect(`/console/actions/${id}`);
}

/** Members Portal: the owner marks their own action done. */
export async function completeMyAction(_prev: ActionFormState, form: FormData): Promise<ActionFormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  if (!user || !supabase) return { error: "Please sign in again." };
  const note = String(form.get("completion_note") ?? "").trim();
  if (!note) return { error: "Say briefly what was done." };
  if (note.length > 2000) return { error: "Keep it under 2,000 characters." };

  const { error } = await supabase.rpc("complete_my_action", { p_action_id: String(form.get("id")), p_note: note });
  if (error) return { error: explain(error.message) };

  sendQueuedEmailsSoon();
  refresh(String(form.get("ltn")));
  return { ok: "Marked done. The SB Secretary will verify it." };
}
