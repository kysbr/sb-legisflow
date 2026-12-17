import { CONSOLE_ROLES, getCurrentUser } from "@/lib/auth";
import { byId, getLookups } from "@/lib/data";
import { queryRegistry, readFilters } from "@/lib/registry";
import { STATUS } from "@/lib/status";
import { manilaToday } from "@/lib/format";
import { FLAGS } from "@/components/flag-badge";

/** CSV of the registry with the same filters as the screen. Opens cleanly in Excel. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !CONSOLE_ROLES.includes(user.role)) {
    return new Response("Not allowed", { status: 403 });
  }

  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const [rows, { committees, people }] = await Promise.all([queryRegistry(readFilters(sp)), getLookups()]);
  const committee = byId(committees);
  const person = byId(people);

  const header = [
    "LTN", "Type", "Subject", "Source", "Origin barangay", "Date received", "Lead committee",
    "Co-referral committees", "Status code", "Status", "Next action", "Responsible", "Target date",
    "Flag", "Priority", "Access level", "Waiting external",
  ];
  const lines = rows.map((m) => [
    m.ltn, m.type, m.subject, m.source, m.origin_barangay_code ?? "",
    new Date(m.date_received).toLocaleString("en-PH", { timeZone: "Asia/Manila" }),
    m.lead_committee_id ? committee.get(m.lead_committee_id)?.name ?? "" : "",
    m.co_committee_ids.map((id) => committee.get(id)?.name ?? "").join("; "),
    m.status_code, STATUS[m.status_code].label, m.next_action ?? "",
    m.responsible_user_id ? person.get(m.responsible_user_id)?.name ?? "" : "",
    m.target_date ?? "", m.flag ? FLAGS[m.flag].label : "Finished", m.priority, m.access_level,
    m.waiting_external ? "Yes" : "No",
  ]);

  // BOM so Excel reads the file as UTF-8 (ñ in names and places).
  const csv = "﻿" + [header, ...lines].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="legislative-registry-${manilaToday()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Quotes a cell, and stops spreadsheet formulas from running if a value starts with = + - or @. */
function cell(v: string): string {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}
