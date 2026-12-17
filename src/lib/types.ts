/** Row shapes the app reads from the database (mirrors supabase/migrations). */
import type { StatusCode } from "@/lib/status";
import type { Role } from "@/lib/auth";

export type AccessLevel = "public" | "internal" | "restricted";
export type Priority = "low" | "normal" | "high" | "urgent";
export type RequiredAction = "review" | "study" | "comment" | "hearing" | "committee_report" | "recommend";
export type Flag = "red" | "orange" | "yellow" | "green" | "black";

export type Person = { id: string; name: string; role: Role; position: string | null; active: boolean };
export type Committee = { id: string; name: string; chair_id: string | null };
export type MatterType = { code: string; name: string; requires_origin: boolean };
export type Barangay = { code: string; name: string };

export type Matter = {
  id: string;
  ltn: string;
  type: string;
  subject: string;
  summary: string | null;
  source: string;
  contact_person: string | null;
  origin_barangay_code: string | null;
  date_received: string;
  received_by: string | null;
  attachments_count: number;
  completeness: Record<string, boolean>;
  missing_items: string | null;
  lead_committee_id: string | null;
  co_committee_ids: string[];
  required_action: RequiredAction | null;
  status_code: StatusCode;
  next_action: string | null;
  responsible_user_id: string | null;
  target_date: string | null;
  priority: Priority;
  access_level: AccessLevel;
  waiting_external: boolean;
  created_at: string;
  updated_at: string;
};

export const REQUIRED_ACTIONS: { value: RequiredAction; label: string }[] = [
  { value: "review", label: "Review" },
  { value: "study", label: "Study" },
  { value: "comment", label: "Provide comments" },
  { value: "hearing", label: "Conduct hearing" },
  { value: "committee_report", label: "Prepare committee report" },
  { value: "recommend", label: "Recommend action" },
];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export const ACCESS_LEVELS: { value: AccessLevel; label: string; hint: string }[] = [
  { value: "internal", label: "Internal", hint: "All signed-in SB members and staff" },
  { value: "restricted", label: "Restricted", hint: "Only the SB Secretary and people named later" },
  { value: "public", label: "Public", hint: "May later appear on the public site once published" },
];

/** The completeness checklist from the Upload step. */
export const COMPLETENESS: { key: string; label: string }[] = [
  { key: "complete", label: "Document is complete" },
  { key: "signed", label: "Signed" },
  { key: "attachments", label: "All attachments included" },
  { key: "dated", label: "Dated" },
  { key: "source_identified", label: "Source identified" },
  { key: "readable", label: "Readable" },
];
