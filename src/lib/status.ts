/**
 * The fixed list of matter status codes (no free-text statuses).
 * The database enum in the next step mirrors this list exactly.
 * Ask the SB Secretary before adding, removing or renaming a code.
 */
export const STATUS_CODES = [
  "REC",
  "VAL",
  "RTR",
  "REF",
  "ACK",
  "REV",
  "STD",
  "HEA",
  "REP",
  "SES",
  "APP",
  "SIG",
  "MAY",
  "REL",
  "ARC",
  "CLS",
] as const;

export type StatusCode = (typeof STATUS_CODES)[number];

type Tone = "neutral" | "info" | "warning" | "progress" | "success" | "done";

export const STATUS: Record<
  StatusCode,
  { label: string; memberLabel: string; tone: Tone }
> = {
  REC: { label: "Received", memberLabel: "Received", tone: "neutral" },
  VAL: { label: "For Validation", memberLabel: "Received", tone: "neutral" },
  RTR: { label: "Returned for Completion", memberLabel: "Returned", tone: "warning" },
  REF: { label: "Referred", memberLabel: "Referred to committee", tone: "info" },
  ACK: { label: "Acknowledged", memberLabel: "Referred to committee", tone: "info" },
  REV: { label: "Under Review", memberLabel: "Committee study", tone: "progress" },
  STD: { label: "Under Study", memberLabel: "Committee study", tone: "progress" },
  HEA: { label: "For Committee Hearing", memberLabel: "Hearing", tone: "progress" },
  REP: { label: "Committee Report", memberLabel: "Committee report", tone: "progress" },
  SES: { label: "For Session", memberLabel: "Session", tone: "progress" },
  APP: { label: "Approved", memberLabel: "Approved", tone: "success" },
  SIG: { label: "For Signature/Attestation", memberLabel: "Signature", tone: "success" },
  MAY: { label: "For Mayoral Action", memberLabel: "Mayoral action", tone: "success" },
  REL: { label: "Released", memberLabel: "Released", tone: "done" },
  ARC: { label: "Archived", memberLabel: "Archived", tone: "done" },
  CLS: { label: "Closed", memberLabel: "Closed", tone: "done" },
};

/** Badge colours per tone. Every pair meets WCAG AA contrast; text always accompanies colour. */
export const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-800 border-slate-300",
  info: "bg-blue-50 text-blue-900 border-blue-300",
  warning: "bg-amber-50 text-amber-900 border-amber-400",
  progress: "bg-indigo-50 text-indigo-900 border-indigo-300",
  success: "bg-emerald-50 text-emerald-900 border-emerald-300",
  done: "bg-zinc-100 text-zinc-700 border-zinc-300",
};

/** The member-facing flow from the plan, and which status codes belong to each step. */
export const STAGES: { label: string; codes: StatusCode[] }[] = [
  { label: "Received", codes: ["REC", "VAL", "RTR"] },
  { label: "Referred", codes: ["REF", "ACK"] },
  { label: "Committee study", codes: ["REV", "STD"] },
  { label: "Hearing", codes: ["HEA"] },
  { label: "Committee report", codes: ["REP"] },
  { label: "Session", codes: ["SES"] },
  { label: "Approved", codes: ["APP"] },
  { label: "Signature", codes: ["SIG"] },
  { label: "Mayoral action", codes: ["MAY"] },
  { label: "Released", codes: ["REL"] },
  { label: "Archived", codes: ["ARC"] },
];
