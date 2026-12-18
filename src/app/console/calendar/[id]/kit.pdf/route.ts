import { NextResponse } from "next/server";
import { io } from "next/cache";
import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { longDay, timeRange } from "@/components/calendar";
import { FLAGS } from "@/components/flag-badge";
import { byId, getLookups } from "@/lib/data";
import { defaultDocumentType, documentTypeLabel, fileExtension } from "@/lib/document-names";
import { EVENT_STATUSES, RSVPS, eventTypeLabel, getEvent, manilaDay } from "@/lib/events";
import { daysLeftLabel, formatDate, formatDateTime } from "@/lib/format";
import { getMatterDetail } from "@/lib/matter";
import { STATUS } from "@/lib/status";
import { PRIORITIES, REQUIRED_ACTIONS } from "@/lib/types";
import { buildHearingKit, type KitAttachment, type KitMatter } from "@/lib/hearing-kit";

export const maxDuration = 60;

// Files merged into the kit, in this order. Each matter's latest draft goes after the agenda papers.
const BEFORE_DRAFTS = ["hearing_notice", "attachment"];
const AFTER_DRAFTS = ["stakeholder_submission", "committee_report", "hearing_minutes"];
const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** The Committee Hearing Kit for one event, as one PDF. Console users only. */
export async function GET(request: Request, ctx: RouteContext<"/console/calendar/[id]/kit.pdf">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(new URL(request.url).pathname)}`, request.url));
  }
  if (!CONSOLE_ROLES.includes(user.role)) return new NextResponse("Only the SB Secretary and legislative staff can download the kit.", { status: 403 });

  const supabase = await createClient();
  const [event, { people, committees }] = await Promise.all([getEvent(id), getLookups()]);
  if (!supabase || !event) return new NextResponse("Event not found.", { status: 404 });

  const person = byId(people);
  const committee = byId(committees);
  const name = (uid: string | null) => (uid ? person.get(uid)?.name ?? "Former user" : "—");
  const committeeName = event.committee_id ? committee.get(event.committee_id)?.name : null;
  const label = <T extends { value: string; label: string }>(list: readonly T[], v: string | null) => list.find((x) => x.value === v)?.label ?? "—";

  const details = (await Promise.all(event.matters.map((m) => getMatterDetail(m.ltn)))).filter((d) => d !== null);

  const matters: KitMatter[] = details.map(({ matter: m, flag, daysLeft, routings, actions }) => ({
    ltn: m.ltn,
    subject: m.subject,
    facts: [
      ["Status", STATUS[m.status_code]?.label ?? m.status_code],
      ["Received", formatDate(m.date_received)],
      ["Source", m.source],
      ["Lead committee", m.lead_committee_id ? committee.get(m.lead_committee_id)?.name ?? "—" : "Not assigned"],
      ["Co-referral", m.co_committee_ids.map((c) => committee.get(c)?.name).filter(Boolean).join(", ") || "None"],
      ["Required action", label(REQUIRED_ACTIONS, m.required_action)],
      ["Next step", m.next_action ?? "—"],
      ["Responsible", name(m.responsible_user_id)],
      ["Target date", m.target_date ? `${formatDate(m.target_date)}${daysLeft != null ? ` (${daysLeftLabel(daysLeft)})` : ""}` : "None set"],
      ["Priority", label(PRIORITIES, m.priority)],
      ["Flag", flag ? FLAGS[flag].label : "Finished"],
    ],
    summary: m.summary,
    routings: routings.map((r) => ({
      to: r.routed_to_committee_id ? committee.get(r.routed_to_committee_id)?.name ?? "Committee" : name(r.routed_to_user_id),
      action: label(REQUIRED_ACTIONS, r.required_action),
      routedAt: formatDate(r.routed_at),
      acknowledged: r.acknowledged_at ? `${name(r.acknowledged_by)}, ${formatDate(r.acknowledged_at)}` : "Not yet",
    })),
    actions: actions.map((a) => ({
      actNo: a.act_no,
      description: a.description,
      owner: name(a.owner_id),
      deadline: formatDate(a.deadline),
      state: a.verified_at ? "Verified" : a.completed_at ? "Done" : "Open",
    })),
  }));

  // The files, with their storage paths. Row-level security still applies.
  const { data: eventDocs } = await supabase
    .from("documents").select("id, title, doc_type, file_path, file_name, uploaded_at")
    .eq("event_id", event.id).order("uploaded_at");
  const drafts = await Promise.all(details.map(async ({ matter: m }) => {
    const { data } = await supabase
      .from("documents").select("id, title, doc_type, file_path, file_name, uploaded_at, version, is_final")
      .eq("matter_id", m.id).eq("doc_type", defaultDocumentType(m.type))
      .order("is_final").order("version", { ascending: false }).limit(1);
    return data?.[0] ? { ...data[0], kind: `${m.ltn} latest draft` } : null;
  }));

  type Doc = { title: string; doc_type: string; file_path: string | null; file_name: string | null; kind?: string };
  const pick = (types: string[]) => types.flatMap((t) => (eventDocs ?? []).filter((d) => d.doc_type === t)) as Doc[];
  const files: Doc[] = [...pick(BEFORE_DRAFTS), ...(drafts.filter(Boolean) as Doc[]), ...pick(AFTER_DRAFTS)];

  const attachments: KitAttachment[] = await Promise.all(files.map(async (d) => {
    const ext = fileExtension(d.file_name ?? d.file_path ?? "") ?? "";
    const base = { title: d.title, kind: d.kind ?? documentTypeLabel(d.doc_type), fileName: d.file_name ?? "", ext };
    if (!d.file_path || !["pdf", "png", "jpg"].includes(ext)) return { ...base, bytes: null };
    const { data } = await supabase.storage.from("internal-docs").download(d.file_path);
    if (!data || data.size > MAX_FILE_BYTES) return { ...base, bytes: null };
    return { ...base, bytes: new Uint8Array(await data.arrayBuffer()) };
  }));

  const members = event.invites.filter((i) => i.user_id);
  const guests = event.invites.filter((i) => !i.user_id);
  const recorded = event.invites.some((i) => i.attended !== null) || event.status === "done";

  await io(); // the "prepared" time is read per request
  const bytes = await buildHearingKit({
    letterhead: ["Republic of the Philippines", "Province of Camarines Sur", "Municipality of Del Gallego", "SANGGUNIANG BAYAN"],
    title: event.title,
    facts: [
      ["Date", longDay(event.starts_at)],
      ["Time", timeRange(event)],
      ["Kind", eventTypeLabel(event.type)],
      ["Committee", committeeName ? `Committee on ${committeeName}` : "—"],
      ["Venue", event.venue ?? "—"],
      ...(event.online_link ? [["Online", event.online_link] as [string, string]] : []),
      ...(event.status !== "scheduled" ? [["Status", EVENT_STATUSES[event.status].label] as [string, string]] : []),
    ],
    agenda: event.agenda,
    invitees: [
      ...members.map((i) => ({
        name: name(i.user_id),
        note: person.get(i.user_id as string)?.position ?? "",
        rsvp: RSVPS[i.response].label,
        present: recorded ? Boolean(i.attended) : null,
      })),
      ...guests.map((g) => ({
        name: g.external_name ?? "Guest",
        note: "Guest",
        rsvp: RSVPS[g.response].label,
        present: recorded ? Boolean(g.attended) : null,
      })),
    ],
    record: recorded ? { othersPresent: event.others_present, recommendation: event.recommendation } : null,
    matters,
    attachments,
    seal: await loadSeal(request),
    generated: formatDateTime(new Date().toISOString()),
  });

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${manilaDay(event.starts_at)}_Hearing_Kit.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

async function loadSeal(request: Request): Promise<Uint8Array | null> {
  try {
    const res = await fetch(new URL("/brand/del-gallego-seal.png", request.url));
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
