/** Dates are always shown in Philippine time, whatever the viewer's device says. */
const TZ = "Asia/Manila";

const dateFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, year: "numeric", month: "short", day: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-PH", {
  timeZone: TZ, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

/** "Sep 30, 2026". Accepts a date (YYYY-MM-DD) or a timestamp. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // A bare date means that calendar day in Manila, not midnight UTC.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+08:00`) : new Date(value);
  return dateFmt.format(d);
}

/** "Sep 30, 2026, 9:15 AM". */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return dateTimeFmt.format(new Date(value));
}

/** Today's date in Manila as YYYY-MM-DD. */
export function manilaToday(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
}

/** Current Manila date and time for a datetime-local input: "2026-12-17T09:30". */
export function manilaNowForInput(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 16);
}

/** "2 days overdue", "due today", "due in 5 days". */
export function daysLeftLabel(days: number | null | undefined): string {
  if (days == null) return "";
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "due today";
  return `due in ${days} day${days === 1 ? "" : "s"}`;
}
