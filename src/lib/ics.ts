/**
 * Calendar files (.ics, RFC 5545) for hearings and sessions. One event per
 * file. The UID stays the same for the life of the event and SEQUENCE rises
 * with each change, so calendar apps update the entry instead of adding a
 * second one. No imports, so it can be unit-tested directly.
 */

export type IcsEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  venue: string | null;
  onlineLink: string | null;
  agenda: string | null;
  status: string;
  sequence: number;
  /** Extra lines for the description, e.g. linked LTNs. */
  notes?: string[];
  url?: string;
};

const DOMAIN = "sb-legisflow";

/** 20261222T010000Z */
export function icsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escapes text values: backslash, semicolon, comma and newlines. */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets, never splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  const limit = () => (parts.length === 0 ? 75 : 74); // continuation lines start with a space
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > limit()) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(e: IcsEvent, now: Date = new Date()): string {
  // An event without an end time is shown as two hours long.
  const end = e.endsAt ?? new Date(new Date(e.startsAt).getTime() + 2 * 3600_000).toISOString();
  const location = [e.venue, e.onlineLink].filter(Boolean).join(" · ");
  const description = [
    e.agenda ? `Agenda:\n${e.agenda}` : null,
    e.onlineLink ? `Online: ${e.onlineLink}` : null,
    ...(e.notes ?? []),
  ].filter(Boolean).join("\n\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sangguniang Bayan of Del Gallego//SB LegisFlow 360//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@${DOMAIN}`,
    `SEQUENCE:${e.sequence}`,
    `DTSTAMP:${icsDate(now.toISOString())}`,
    `DTSTART:${icsDate(e.startsAt)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(e.status === "cancelled" ? `CANCELLED: ${e.title}` : e.title)}`,
    location && `LOCATION:${icsText(location)}`,
    description && `DESCRIPTION:${icsText(description)}`,
    e.url && `URL:${e.url}`,
    `STATUS:${e.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter((l): l is string => Boolean(l));

  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** "2026-12-22_Public-hearing-single-use-plastics.ics" */
export function icsFileName(title: string, startsAt: string): string {
  const day = new Date(new Date(startsAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10);
  const slug = title.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
  return `${day}_${slug || "event"}.ics`;
}
