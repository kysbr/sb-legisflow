/**
 * Command Board groups and quarters. Plain functions with no imports, so they
 * can be unit-tested.
 *
 * Mapping agreed with the SB Secretary's office (PR 11): validated matters
 * wait for routing; returned matters and those with the Mayor wait on someone
 * outside the SB, so they are "For follow-up".
 */

export const BOARD_GROUPS = [
  { key: "received", label: "Received", codes: ["REC"] },
  { key: "routing", label: "For routing", codes: ["VAL"] },
  { key: "review", label: "Under committee review", codes: ["REF", "ACK", "REV", "STD"] },
  { key: "hearing", label: "For hearing", codes: ["HEA"] },
  { key: "report", label: "For committee report", codes: ["REP"] },
  { key: "session", label: "For session", codes: ["SES"] },
  { key: "signature", label: "For signature", codes: ["APP", "SIG"] },
  { key: "followup", label: "For follow-up", codes: ["RTR", "MAY"] },
  { key: "completed", label: "Completed this month", codes: ["REL", "ARC", "CLS"] },
] as const;

export type BoardGroupKey = (typeof BOARD_GROUPS)[number]["key"];
export const DONE_CODES: readonly string[] = ["REL", "ARC", "CLS"];

export function groupOf(code: string): BoardGroupKey | null {
  return BOARD_GROUPS.find((g) => (g.codes as readonly string[]).includes(code))?.key ?? null;
}

export function groupCodes(key: string): readonly string[] | null {
  return BOARD_GROUPS.find((g) => g.key === key)?.codes ?? null;
}

/**
 * Counts per group. Open groups count every matter now in them; "completed"
 * counts only matters finished this month (their ids in `completedThisMonth`).
 */
export function countGroups(statuses: { id: string; status_code: string }[], completedThisMonth: Set<string>): Record<BoardGroupKey, number> {
  const counts = Object.fromEntries(BOARD_GROUPS.map((g) => [g.key, 0])) as Record<BoardGroupKey, number>;
  for (const m of statuses) {
    const g = groupOf(m.status_code);
    if (!g) continue;
    if (g === "completed" && !completedThisMonth.has(m.id)) continue;
    counts[g]++;
  }
  return counts;
}

// ---------------------------------------------------------------------------
// Manila calendar helpers
// ---------------------------------------------------------------------------

const MANILA_MS = 8 * 3600_000;

/** yyyy-mm-dd in Manila for an instant. */
export function manilaDate(at: Date): string {
  return new Date(at.getTime() + MANILA_MS).toISOString().slice(0, 10);
}

/** Midnight in Manila at the start of a yyyy-mm-dd date, as an ISO instant. */
export function manilaMidnight(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00+08:00`)).toISOString();
}

/** Day of the week in Manila: Monday 0 … Sunday 6. */
export function manilaWeekday(at: Date): number {
  return (new Date(`${manilaDate(at)}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** ISO 8601 week of a yyyy-mm-dd date, e.g. "2026-W51". */
export function isoWeek(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3); // Thursday decides the year
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  jan4.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + 3); // Thursday of week 1
  const week = 1 + Math.round((d.getTime() - jan4.getTime()) / (7 * 86400_000));
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function monthStart(at: Date): string {
  return manilaMidnight(`${manilaDate(at).slice(0, 7)}-01`);
}

/** Monday 00:00 to next Monday 00:00 (Manila) of the week containing `at`. */
export function weekRange(at: Date): { from: string; to: string } {
  const today = manilaDate(at);
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(Date.parse(`${today}T00:00:00Z`) - dow * 86400_000).toISOString().slice(0, 10);
  const next = new Date(Date.parse(`${monday}T00:00:00Z`) + 7 * 86400_000).toISOString().slice(0, 10);
  return { from: manilaMidnight(monday), to: manilaMidnight(next) };
}

export type Quarter = { year: number; q: 1 | 2 | 3 | 4; label: string; from: string; to: string };

export function quarterOf(year: number, q: number): Quarter {
  const startMonth = (q - 1) * 3 + 1;
  const endYear = q === 4 ? year + 1 : year;
  const endMonth = q === 4 ? 1 : startMonth + 3;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year, q: q as Quarter["q"], label: `Q${q} ${year}`,
    from: manilaMidnight(`${year}-${pad(startMonth)}-01`),
    to: manilaMidnight(`${endYear}-${pad(endMonth)}-01`),
  };
}

/** The quarter containing `at` and the `count - 1` before it, newest first. */
export function recentQuarters(at: Date, count = 4): Quarter[] {
  const [y, m] = manilaDate(at).split("-").map(Number);
  let year = y;
  let q = Math.floor((m - 1) / 3) + 1;
  const out: Quarter[] = [];
  for (let i = 0; i < count; i++) {
    out.push(quarterOf(year, q));
    q--;
    if (q === 0) { q = 4; year--; }
  }
  return out;
}

/** Whole days between two instants, rounded to one decimal; null when empty. */
export function averageDays(pairs: { from: string; to: string }[]): number | null {
  if (pairs.length === 0) return null;
  const total = pairs.reduce((s, p) => s + (Date.parse(p.to) - Date.parse(p.from)) / 86400_000, 0);
  return Math.round((total / pairs.length) * 10) / 10;
}
