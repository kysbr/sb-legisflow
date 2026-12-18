"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import { isEventType } from "@/lib/events";
import { parseInvitees } from "@/lib/invitees";
import { sendQueuedEmailsSoon } from "@/lib/email/after";
import { eventFileName, isDocumentType } from "@/lib/document-names";

export type FormState = { error?: string; ok?: string };

async function consoleClient() {
  const user = await getCurrentUser();
  if (!user || !CONSOLE_ROLES.includes(user.role)) return null;
  return createClient();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates or edits an event, its linked matters and its invitees. */
export async function saveEvent(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can schedule events." };

  const text = (k: string) => String(form.get(k) ?? "").trim();
  const id = text("id");
  const type = text("type");
  const title = text("title");
  const date = text("date");
  const start = text("start_time");
  const end = text("end_time");
  const link = text("online_link");

  if (!isEventType(type)) return { error: "Choose the kind of event." };
  if (!title) return { error: "Give the event a title." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) return { error: "Set the date and start time." };
  if (end && !/^\d{2}:\d{2}$/.test(end)) return { error: "Check the end time." };
  if (end && end <= start) return { error: "The end time must be after the start time." };
  if (!text("venue") && !link) return { error: "Give a venue, an online link, or both." };
  if (link && !/^https?:\/\/\S+$/i.test(link)) return { error: "The online link must start with https://" };

  const externals = parseInvitees(text("externals"));
  if (typeof externals === "string") return { error: externals };

  const ids = (k: string) => form.getAll(k).map(String).filter((v) => UUID.test(v));
  const committee = text("committee_id");
  const { data, error } = await supabase.rpc("save_event", {
    p: {
      id: UUID.test(id) ? id : null,
      type,
      title,
      // Inputs are Manila wall-clock time.
      starts_at: `${date}T${start}:00+08:00`,
      ends_at: end ? `${date}T${end}:00+08:00` : null,
      venue: text("venue"),
      online_link: link,
      agenda: text("agenda"),
      committee_id: UUID.test(committee) ? committee : null,
      matter_ids: ids("matter_ids"),
      user_ids: ids("user_ids"),
      externals,
    },
  });
  if (error || !data) return { error: error?.message ?? "The event could not be saved." };

  sendQueuedEmailsSoon();
  revalidatePath("/console", "layout");
  revalidatePath("/members", "layout");
  redirect(`/console/calendar/${data}?saved=1`);
}

/** Cancel an event, or record that it was held. */
export async function setEventStatus(form: FormData): Promise<void> {
  const supabase = await consoleClient();
  if (!supabase) return;
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!UUID.test(id) || !["cancelled", "done"].includes(status)) return;
  await supabase.from("events").update({ status }).eq("id", id);
  sendQueuedEmailsSoon();
  revalidatePath("/console", "layout");
  revalidatePath("/members", "layout");
}

export type EventUploadPlan = { error: string } | { path: string; token: string; fileName: string };

async function planEventFile(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  eventId: string,
  docType: string,
  ext: string,
): Promise<{ error: string } | { path: string; fileName: string }> {
  if (!UUID.test(eventId)) return { error: "Event not found." };
  if (!isDocumentType(docType)) return { error: "Choose a document type." };
  const { data: event } = await supabase.from("events").select("id, starts_at").eq("id", eventId).maybeSingle();
  if (!event) return { error: "Event not found." };
  const { count } = await supabase
    .from("documents").select("id", { count: "exact", head: true })
    .eq("event_id", eventId).eq("doc_type", docType);
  const fileName = eventFileName(event.starts_at as string, docType, (count ?? 0) + 1, ext);
  return { path: `events/${eventId}/${fileName}`, fileName };
}

/** A one-time link the browser uploads an event file to. */
export async function prepareEventUpload(input: { eventId: string; docType: string; ext: string }): Promise<EventUploadPlan> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can upload files." };
  const plan = await planEventFile(supabase, input.eventId, input.docType, input.ext);
  if ("error" in plan) return plan;
  const { data, error } = await supabase.storage.from("internal-docs").createSignedUploadUrl(plan.path);
  if (error || !data) return { error: `The upload could not start: ${error?.message ?? "unknown error"}` };
  return { ...plan, token: data.token };
}

/** Saves the event file's record once it has arrived in storage. */
export async function recordEventUpload(input: {
  eventId: string; docType: string; ext: string; path: string; title: string;
}): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can upload files." };
  const title = input.title.trim();
  if (!title) return { error: "Give the file a title." };

  const plan = await planEventFile(supabase, input.eventId, input.docType, input.ext);
  if ("error" in plan) return plan;
  if (plan.path !== input.path) return { error: "Another file was uploaded at the same time. Please upload again." };
  const { data: arrived } = await supabase.storage.from("internal-docs").exists(plan.path);
  if (!arrived) return { error: "The file did not finish uploading. Please try again." };

  const { error } = await supabase.from("documents").insert({
    event_id: input.eventId,
    title,
    doc_type: input.docType,
    access_level: "internal",
    file_path: plan.path,
    file_name: plan.fileName,
  });
  if (error) return { error: error.message };
  revalidatePath(`/console/calendar/${input.eventId}`);
  revalidatePath(`/members/calendar/${input.eventId}`);
  return { ok: `Saved as ${plan.fileName}.` };
}

/** Who was present, others who attended and the recommendation. Marks the event held. */
export async function saveHearingRecord(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await consoleClient();
  if (!supabase) return { error: "Only the SB Secretary and legislative staff can record a hearing." };
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Event not found." };

  const { error } = await supabase.rpc("save_hearing_record", {
    p: {
      event_id: id,
      present_ids: form.getAll("present").map(String).filter((v) => UUID.test(v)),
      others_present: String(form.get("others_present") ?? ""),
      recommendation: String(form.get("recommendation") ?? ""),
    },
  });
  if (error) return { error: error.message };
  revalidatePath("/console", "layout");
  revalidatePath("/members", "layout");
  return { ok: "Record saved. The event is marked held." };
}
