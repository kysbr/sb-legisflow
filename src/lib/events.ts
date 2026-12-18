import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Hearings and sessions. Every read runs as the signed-in user, so row-level
 * security decides what each person sees (members see their own invite only).
 */

export const EVENT_TYPES = [
  { value: "committee_hearing", label: "Committee hearing" },
  { value: "regular_session", label: "Regular session" },
  { value: "special_session", label: "Special session" },
  { value: "learning_session", label: "Learning session" },
] as const;

export const EVENT_STATUSES = {
  scheduled: { label: "Scheduled", tone: "info" },
  rescheduled: { label: "Rescheduled", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "done" },
  done: { label: "Held", tone: "success" },
} as const;

export const RSVPS = {
  pending: { label: "No answer yet", tone: "neutral" },
  accepted: { label: "Accepted", tone: "success" },
  tentative: { label: "Tentative", tone: "warning" },
  declined: { label: "Declined", tone: "done" },
} as const;

export type EventType = (typeof EVENT_TYPES)[number]["value"];
export type EventStatus = keyof typeof EVENT_STATUSES;
export type Rsvp = keyof typeof RSVPS;

export type EventRow = {
  id: string;
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  online_link: string | null;
  status: EventStatus;
  committee_id: string | null;
};

export type EventDetail = EventRow & {
  agenda: string | null;
  sequence: number;
  created_by: string | null;
  updated_at: string;
  recommendation: string | null;
  others_present: string | null;
  matters: { id: string; ltn: string; subject: string }[];
  invites: {
    id: string; user_id: string | null; external_name: string | null; external_email: string | null;
    response: Rsvp; responded_at: string | null; attended: boolean | null;
  }[];
  files: { id: string; title: string; doc_type: string; file_name: string | null; uploaded_at: string }[];
};

const ROW = "id, type, title, starts_at, ends_at, venue, online_link, status, committee_id";

export function eventTypeLabel(v: string): string {
  return EVENT_TYPES.find((t) => t.value === v)?.label ?? v;
}

export function isEventType(v: string): v is EventType {
  return EVENT_TYPES.some((t) => t.value === v);
}

/** Events that start in [from, to), earliest first. */
export async function listEvents(from: string, to: string): Promise<EventRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("events").select(ROW)
    .gte("starts_at", from).lt("starts_at", to)
    .order("starts_at").limit(500);
  return (data ?? []) as EventRow[];
}

/** Upcoming events (from the start of today in Manila), earliest first. */
export async function upcomingEvents(limit = 100): Promise<EventRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("events").select(ROW)
    .gte("starts_at", startOfManilaDay())
    .order("starts_at").limit(limit);
  return (data ?? []) as EventRow[];
}

export async function getEvent(id: string): Promise<EventDetail | null> {
  const supabase = await createClient();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: event } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (!event) return null;

  const [links, invites, files] = await Promise.all([
    supabase.from("event_matters").select("matters(id, ltn, subject)").eq("event_id", id),
    supabase.from("event_invites")
      .select("id, user_id, external_name, external_email, response, responded_at, attended")
      .eq("event_id", id).order("created_at"),
    supabase.from("documents")
      .select("id, title, doc_type, file_name, uploaded_at")
      .eq("event_id", id).order("uploaded_at"),
  ]);

  return {
    ...(event as EventDetail),
    matters: (links.data ?? [])
      .map((l) => l.matters as unknown as EventDetail["matters"][number] | null)
      .filter((m): m is EventDetail["matters"][number] => Boolean(m))
      .sort((a, b) => a.ltn.localeCompare(b.ltn)),
    invites: (invites.data ?? []) as EventDetail["invites"],
    files: (files.data ?? []) as EventDetail["files"],
  };
}

export type Attendee = { name: string; title: string | null; is_guest: boolean };

/** Who was marked present, by name only, for anyone who can open the event. */
export async function getAttendance(eventId: string): Promise<Attendee[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.rpc("hearing_attendance", { p_event_id: eventId });
  return (data ?? []) as Attendee[];
}

/** The signed-in user's invites to events that have not ended, with the event. */
export async function getMyInvites(userId: string) {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("event_invites")
    .select(`id, response, responded_at, events!inner(${ROW})`)
    .eq("user_id", userId)
    .gte("events.starts_at", startOfManilaDay());
  return (data ?? [])
    .map((r) => ({
      id: r.id as string,
      response: r.response as Rsvp,
      responded_at: r.responded_at as string | null,
      event: r.events as unknown as EventRow,
    }))
    .sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));
}

/** Midnight today in Manila, as an ISO timestamp. */
export function startOfManilaDay(): string {
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  return `${today}T00:00:00+08:00`;
}

/** "2026-12" for the current Manila month, or the given one if valid. */
export function readMonth(v: string | undefined): string {
  if (v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return v;
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7);
}

/** Manila start of the month and of the next month, as ISO timestamps. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${month}-01T00:00:00+08:00`, to: `${next}-01T00:00:00+08:00` };
}

/** Manila wall-clock date and time of a timestamp, for form inputs. */
export function manilaParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const s = new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

/** Manila calendar day (YYYY-MM-DD) of a timestamp. */
export function manilaDay(iso: string): string {
  return manilaParts(iso).date;
}
